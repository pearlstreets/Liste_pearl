// État de la section Muscu : fiche, programme, journal des séances et séance en cours. Tout est gardé sur
// l'appareil (lib/menus/storage.js), chaque changement est écrit tout de suite. Fiche, programme et
// journal sont aussi sauvegardés sur le compte ; la fiche est la même que le membre principal du foyer
// des menus (fiche « Moi ») : une modification d'un côté est relue de l'autre.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { useMenus } from '../MenusContext';
import useT from '../useT';
import {
  loadMuscu,
  saveMuscu,
  loadMuscuProgram,
  saveMuscuProgram,
  loadMuscuLog,
  addMuscuSession,
  removeMuscuSession,
  loadMuscuActive,
  saveMuscuActive,
  accorderFicheMoi,
  onMenusLocalWrite,
} from '../../../lib/menus/storage';
import { principalMember, moiFromAccount } from '../../../lib/menus/needs';
import { onMenusRemoteChange, lireMoiDuCompte } from '../../../services/menusSync';
import {
  cleanMuscu,
  muscuComplete,
  trainingWeekdays,
  setHourLang,
  waterOf,
  applyKcalAdvice,
  undoKcalAdvice,
} from '../../../lib/menus/muscu';
import { skipDay, unskipDay, moveDay, unmoveDay } from '../../../lib/menus/muscuMoves';
import {
  addEau,
  setPoids,
  ecouterSuivi,
  lireSuivi,
  modifierSuivi,
  suiviEnMemoire,
  ficheMuscuAvecSuivi,
} from '../../../lib/menus/suivi';
import { prenomDe } from '../../../lib/menus/personnes';
import {
  ownedAt,
  nearestLoad,
  gymBarKg,
  gymSnap,
  recoveryStatus,
  bestTrainingHours,
  weekdayOf,
} from '../../../lib/menus/muscuSetup';
import {
  buildProgram,
  cleanProgram,
  cleanSession,
  dateKey,
  newRecords,
  startSession,
  nextDay,
} from '../../../lib/menus/muscuTraining';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { progressiveProgram } from '../../../lib/menus/muscuMontee';

const Ctx = createContext(null);

/**
 * personneId : autre personne suivie du foyer (null = personne principale, clés d'avant). membre : sa fiche du
 * foyer (reprise à la première ouverture). lecture : sans abonnement, rien ne s'écrit ni ne change.
 * Le fournisseur est remonté (key) quand la personne change : chaque personne a sa fiche, son programme, son
 * journal et sa séance en cours.
 */
export function MuscuProvider({
  children,
  onOpenRecipe,
  personneId = null,
  membre = null,
  lecture = false,
}) {
  const t = useT();
  const m = useMenus();
  const pid = personneId || null;
  const lecRef = useRef(lecture);
  lecRef.current = lecture;
  // Écritures de la personne affichée.
  const sv = useMemo(
    () => ({
      muscu: (v) => saveMuscu(v, pid),
      program: (v) => saveMuscuProgram(v, pid),
      active: (v) => saveMuscuActive(v, pid),
    }),
    [pid]
  );
  const [ready, setReady] = useState(false);
  // Fiche telle qu'elle est stockée (écritures) ; `profile` = la même vue avec les pesées et l'eau du suivi,
  // source unique de ces deux valeurs (« Aujourd'hui » et Muscu y écrivent).
  const [ficheBrute, setProfile] = useState(cleanMuscu(null));
  const [suivi, setSuivi] = useState(() => suiviEnMemoire(pid));
  const suiviRef = useRef(suivi);
  suiviRef.current = suivi;
  useEffect(() => {
    let vivant = true;
    lireSuivi(pid).then(
      (v) => {
        if (vivant) setSuivi(v);
      },
      () => {}
    );
    const off = ecouterSuivi((v) => setSuivi(v), pid);
    return () => {
      vivant = false;
      off();
    };
  }, [pid]);
  const profile = useMemo(() => ficheMuscuAvecSuivi(ficheBrute, suivi), [ficheBrute, suivi]);
  const [program, setProgramState] = useState(null);
  const [log, setLog] = useState([]);
  const [active, setActiveState] = useState(null);
  // Dernières valeurs connues, lues par les actions appelées dans le même instant qu'un changement (la
  // dernière série validée puis la fin de séance tout de suite, par exemple).
  const profileRef = useRef(ficheBrute);
  const activeRef = useRef(active);
  const logRef = useRef(log);
  // Jour en cours ('AAAA-MM-JJ') : suit minuit et le retour au premier plan (semaine, aujourd'hui, stats).
  const [today, setToday] = useState(() => dateKey(Date.now()));
  useEffect(() => {
    const check = () =>
      setToday((cur) => (cur === dateKey(Date.now()) ? cur : dateKey(Date.now())));
    const id = setInterval(check, 60000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') check();
    });
    return () => {
      clearInterval(id);
      if (sub && sub.remove) sub.remove();
    };
  }, []);

  // Écritures refusées (lecture passagèrement impossible, stockage plein) : la dernière valeur de chaque clé
  // est réessayée un peu plus tard et au retour au premier plan, jamais une plus ancienne par-dessus.
  const pending = useRef({});
  const seqs = useRef({});
  const retryRef = useRef({ timer: null, tries: 0 });
  // Écritures toujours refusées après 6 essais : bandeau « Sauvegarde impossible » (MuscuScreen).
  const [saveFailed, setSaveFailed] = useState(false);
  const persist = useCallback((k, fn, v) => {
    const seq = (seqs.current[k] || 0) + 1;
    seqs.current[k] = seq;
    if (lecRef.current) return;
    Promise.resolve(fn(v))
      .catch(() => false)
      .then((ok) => {
        if (seqs.current[k] !== seq) return;
        if (ok) {
          delete pending.current[k];
          if (!Object.keys(pending.current).length) {
            retryRef.current.tries = 0;
            setSaveFailed(false);
          }
          return;
        }
        pending.current[k] = { fn, v };
        const rt = retryRef.current;
        if (rt.timer) return;
        if (rt.tries >= 6) {
          setSaveFailed(true);
          return;
        }
        rt.tries += 1;
        rt.timer = setTimeout(() => {
          rt.timer = null;
          for (const [kk, x] of Object.entries(pending.current)) persist(kk, x.fn, x.v);
        }, 2000 * rt.tries);
      });
  }, []);
  /** « Réessayer » du bandeau : toutes les écritures en attente repartent (6 nouveaux essais). */
  const retrySave = useCallback(() => {
    const rt = retryRef.current;
    clearTimeout(rt.timer);
    rt.timer = null;
    rt.tries = 0;
    for (const [kk, x] of Object.entries(pending.current)) persist(kk, x.fn, x.v);
  }, [persist]);

  // Verres d'eau : affichés tout de suite, la fiche est écrite une fois les appuis finis (pas à chaque appui).
  const waterTimer = useRef(null);
  const flushWater = useCallback(() => {
    if (!waterTimer.current) return;
    clearTimeout(waterTimer.current);
    waterTimer.current = null;
    persist('muscu', sv.muscu, profileRef.current);
  }, [persist, sv]);

  useEffect(() => {
    const rt = retryRef.current;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') flushWater();
      retryRef.current.tries = 0;
      for (const [kk, x] of Object.entries(pending.current)) persist(kk, x.fn, x.v);
    });
    return () => {
      if (sub && sub.remove) sub.remove();
      clearTimeout(rt.timer);
      flushWater();
    };
  }, [persist, flushWater]);

  useEffect(() => {
    let vivant = true;
    // Fiche « Moi » accordée avec le foyer (et le compte pour le sexe et l'âge vides) avant la lecture.
    // (Autre personne : sa fiche vient de MENUS_PERSONNES, reprise du membre du foyer à la première ouverture.)
    (pid ? Promise.resolve(null) : lireMoiDuCompte())
      .then(async (compte) => {
        if (!pid) await accorderFicheMoi({ compte });
        return Promise.all([
          loadMuscu(pid),
          loadMuscuProgram(pid),
          loadMuscuLog(pid),
          loadMuscuActive(pid),
          compte,
        ]);
      })
      .then(([p, pr, l, a, compte]) => {
        if (!vivant) return;
        let next = cleanMuscu(p);
        // Première ouverture : reprise de la personne principale du foyer, puis du compte.
        if (!muscuComplete(next)) {
          const moi = pid
            ? membre
            : principalMember(m.profile && (m.profile.members || m.profile.dormant));
          const duCompte = moiFromAccount(compte) || {};
          next = cleanMuscu({
            ...next,
            sex: next.sex || (moi && moi.sex) || duCompte.sex || null,
            age: next.age ?? (moi && moi.age) ?? duCompte.age ?? null,
            heightCm: next.heightCm ?? (moi && moi.heightCm) ?? null,
            weightKg: next.weightKg ?? (moi && moi.weightKg) ?? null,
          });
        }
        profileRef.current = next;
        setProfile(next);
        setProgramState(cleanProgram(pr));
        logRef.current = Array.isArray(l) ? l : [];
        setLog(logRef.current);
        let act = cleanSession(a);
        // Séance déjà au journal (app fermée juste après l'enregistrement) : elle n'est plus en cours.
        if (act && logRef.current.some((x) => x.id === act.id)) {
          act = null;
          persist('active', sv.active, null);
        }
        activeRef.current = act;
        setActiveState(act);
        setReady(true);
      })
      .catch(() => {
        if (vivant) setReady(true);
      });
    return () => {
      vivant = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fiche « Moi » modifiée depuis les menus (ou accordée) : sexe, âge, taille, poids et objectif relus.
  // Les écritures de la Muscu elle-même (source 'muscu') sont ignorées : la mémoire est déjà à jour.
  useEffect(() => {
    let vivant = true;
    const relireFiche = (entiere) =>
      loadMuscu(pid).then(
        (p) => {
          if (!vivant || waterTimer.current) return;
          const lu = cleanMuscu(p);
          const cur = profileRef.current;
          const next = entiere
            ? lu
            : cleanMuscu({
                ...cur,
                sex: lu.sex,
                age: lu.age,
                heightCm: lu.heightCm,
                weightKg: lu.weightKg,
                weights: lu.weights,
                goal: lu.goal,
              });
          if (JSON.stringify(next) === JSON.stringify(cur)) return;
          profileRef.current = next;
          setProfile(next);
        },
        () => {}
      );
    const offLocal = onMenusLocalWrite((names, info) => {
      // Autre personne : sa fiche est relue quand le foyer la modifie (source 'profile').
      if (pid) {
        if (names.includes('personnes') && info && info.source === 'profile') relireFiche(false);
        return;
      }
      if (!names.includes('muscu') || (info && info.source === 'muscu')) return;
      relireFiche(false);
    });
    // Sauvegarde du compte : fiche, programme et journal reçus d'un autre appareil.
    const offRemote = onMenusRemoteChange(({ keys }) => {
      // Autre personne : tout vient de MENUS_PERSONNES.
      const fiche = pid ? keys.includes('personnes') : keys.includes('muscu');
      if (fiche) relireFiche(true);
      if (pid ? keys.includes('personnes') : keys.includes('muscuProgram'))
        loadMuscuProgram(pid).then(
          (pr) => {
            if (vivant) setProgramState(cleanProgram(pr));
          },
          () => {}
        );
      if (pid ? keys.includes('personnes') : keys.includes('muscuLog'))
        loadMuscuLog(pid).then(
          (l) => {
            if (!vivant || !Array.isArray(l)) return;
            logRef.current = l;
            setLog(l);
          },
          () => {}
        );
    });
    return () => {
      vivant = false;
      offLocal();
      offRemote();
    };
  }, []);

  // La fiche suivante est calculée d'après la dernière connue, puis écrite une seule fois (hors du rendu).
  const patchProfile = useCallback(
    (p) => {
      if (lecRef.current) return;
      const next = cleanMuscu({ ...profileRef.current, ...p });
      profileRef.current = next;
      setProfile(next);
      // Écriture complète : les verres d'eau en attente partent avec.
      clearTimeout(waterTimer.current);
      waterTimer.current = null;
      persist('muscu', sv.muscu, next);
      // Fiche à jour rendue : un appel qui suit (regenerate) part de la fiche réelle, sans attendre le rendu.
      return next;
    },
    [persist, sv]
  );

  /**
   * +1 ou -1 verre d'eau (25 cl) aujourd'hui, écrit dans le suivi (même valeur que dans « Aujourd'hui »).
   * Base : verres d'une ancienne version restés dans la fiche, si le suivi n'a rien ce jour-là.
   */
  const addWaterGlass = useCallback(
    (delta) => {
      if (lecRef.current) return;
      const d = dateKey(Date.now());
      const base = waterOf(profileRef.current, d);
      modifierSuivi((x) => addEau(x, d, delta, base), pid);
    },
    [pid]
  );

  /** Pesée du jour : écrite dans le suivi (vue aussi dans « Aujourd'hui ») ; la fiche suit ce poids. */
  const addWeighIn = useCallback(
    (kg) => {
      if (lecRef.current) return;
      const d = dateKey(Date.now());
      modifierSuivi((x) => setPoids(x, d, kg), pid);
      patchProfile({ weightKg: kg });
    },
    [pid, patchProfile]
  );

  /** Retire la pesée d'une date, du suivi et de la fiche (pesée d'une ancienne version). */
  const removeWeighIn = useCallback(
    (date) => {
      if (lecRef.current) return;
      modifierSuivi((x) => setPoids(x, date, null), pid);
      const ws = profileRef.current.weights || [];
      if (ws.some((x) => x.date === date))
        patchProfile({ weights: ws.filter((x) => x.date !== date) });
    },
    [pid, patchProfile]
  );

  /** Séance manquée « Passer » (date 'AAAA-MM-JJ'). */
  const skipSession = useCallback(
    (date) => patchProfile({ moves: skipDay(profileRef.current.moves, date, dateKey(Date.now())) }),
    [patchProfile]
  );
  /** Annule « Passer » : la séance passée revient ce jour-là. */
  const unskipSession = useCallback(
    (date) =>
      patchProfile({ moves: unskipDay(profileRef.current.moves, date, dateKey(Date.now())) }),
    [patchProfile]
  );
  /** Séance manquée déplacée du jour `from` au jour `to` (journée du programme `dayId`). */
  const moveSession = useCallback(
    (from, to, dayId) =>
      patchProfile({
        moves: moveDay(profileRef.current.moves, from, to, dayId, dateKey(Date.now())),
      }),
    [patchProfile]
  );
  /** Annule un déplacement : la séance revient au jour `from` (dates 'AAAA-MM-JJ'). */
  const unmoveSession = useCallback(
    (from, to) =>
      patchProfile({
        moves: unmoveDay(profileRef.current.moves, from, to, dateKey(Date.now())),
      }),
    [patchProfile]
  );
  /** Conseil des pesées : appliquer l'ajustement calorique, ou l'annuler. */
  // Conseil calculé sur les pesées du suivi aussi ; seuls les champs de l'ajustement sont écrits.
  const applyKcal = useCallback(() => {
    const vue = ficheMuscuAvecSuivi(profileRef.current, suiviRef.current);
    const n = applyKcalAdvice(vue, dateKey(Date.now()));
    patchProfile({
      kcalOffset: n.kcalOffset,
      kcalOffsetDate: n.kcalOffsetDate,
      kcalUndo: n.kcalUndo,
    });
  }, [patchProfile]);
  const undoKcal = useCallback(
    () => patchProfile(undoKcalAdvice(profileRef.current)),
    [patchProfile]
  );

  const setProgram = useCallback(
    (p) => {
      if (lecRef.current) return null;
      const next = cleanProgram(p);
      setProgramState(next);
      persist('program', sv.program, next);
      return next;
    },
    [persist, sv]
  );

  // Matériel de chaque lieu : la salle a tout, la maison son inventaire.
  const owned = useMemo(
    () => ({ salle: ownedAt('salle'), maison: ownedAt('maison', profile.home) }),
    [profile.home]
  );
  /** Lieu d'une séance ou d'une journée : le sien, sinon d'après la fiche (« mixte » sans précision = maison). */
  const whereOf = useCallback(
    (x) => (x && x.where) || (profile.place === 'salle' ? 'salle' : 'maison'),
    [profile.place]
  );
  /** Matériel (Set) pour une séance, une journée ou un lieu. */
  const ownedFor = useCallback(
    (x) => owned[typeof x === 'string' ? x : whereOf(x)] || owned.salle,
    [owned, whereOf]
  );
  /**
   * Charge réalisable pour un exercice : { kg, perSide, base } ou null (pas de réglage : poids du corps,
   * machine, élastique). À la maison, d'après les haltères, la barre, les disques et les kettlebells.
   */
  const loadFor = useCallback(
    (exId, kg, where, dir) => {
      const ex = exerciseById(exId);
      if (!ex || !['halteres', 'barre', 'kettlebell'].includes(ex.equip)) return null;
      return where === 'salle'
        ? nearestLoad(ex.equip, kg, null, dir, gymBarKg(ex.id))
        : nearestLoad(ex.equip, kg, profile.home, dir);
    },
    [profile.home]
  );
  const snapFor = useCallback(
    (where) => (exId, kg, dir) => {
      if (where === 'salle') {
        // En salle, une barre ne descend pas sous son poids à vide (20 kg, barre EZ de 10 kg pour les
        // isolations) : la charge part de la barre seule.
        return gymSnap(exerciseById(exId), kg);
      }
      const l = loadFor(exId, kg, where, dir);
      return l ? l.kg : kg;
    },
    [loadFor]
  );

  /** Nouveau programme d'après la fiche (séances, lieu, matériel, niveau, objectif, muscles prioritaires). */
  const regenerate = useCallback(
    (over = {}) => {
      const p = { ...profile, ...over };
      // Matériel de la maison changé dans `over` (fiche tout juste envoyée) : inventaire recalculé ici, celui
      // du rendu précédent serait périmé.
      const ow =
        p.home === profile.home
          ? owned
          : { salle: ownedAt('salle'), maison: ownedAt('maison', p.home) };
      return setProgram(
        buildProgram({
          days: p.trainDays || 3,
          place: p.place,
          level: p.level,
          goal: p.goal,
          focus: p.focus,
          gymDays: p.gymDays,
          trainMin: p.trainMin,
          owned: ow,
        })
      );
    },
    [profile, setProgram, owned]
  );

  // Récupération des muscles (recalculée à chaque séance terminée et toutes les 10 minutes).
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 600000);
    return () => clearInterval(id);
  }, []);
  const recovery = useMemo(
    () => recoveryStatus(log, exerciseById, Date.now()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [log, tick]
  );
  const weekdays = useMemo(() => trainingWeekdays(profile), [profile]);
  const isTrainingDay = useCallback(
    (d = new Date()) => weekdays.includes(weekdayOf(d)),
    [weekdays]
  );
  const bestHours = useMemo(() => bestTrainingHours(profile), [profile]);

  // Programme de cette semaine : séries ajustées au volume de la semaine de montée, variantes débloquées,
  // repos et supersets (lib/menus/muscuMontee.js). Le programme enregistré ne change pas.
  const plan = useMemo(
    () =>
      progressiveProgram(program, {
        log,
        profile: {
          level: profile.level,
          focus: profile.focus,
          trainMin: profile.trainMin,
          trainDays: profile.trainDays,
        },
        today,
        ownedFor,
      }),
    [program, log, today, ownedFor, profile.level, profile.focus, profile.trainMin, profile.trainDays]
  );
  /** La séance du programme dans sa version de la semaine (même identifiant), ou telle quelle. */
  const adaptDay = useCallback(
    (d) => (d && plan && plan.program.days.find((x) => x.id === d.id)) || d,
    [plan]
  );

  const setActive = useCallback(
    (s) => {
      if (lecRef.current) return activeRef.current;
      const next = s ? cleanSession(s) : null;
      activeRef.current = next;
      setActiveState(next);
      persist('active', sv.active, next);
      return next;
    },
    [persist, sv]
  );

  /** Démarre une séance (journée du programme, ou null pour une séance libre). */
  const start = useCallback(
    (day) => {
      const d = adaptDay(day === undefined ? nextDay(program, log) : day);
      const where = d ? whereOf(d) : profile.place === 'salle' ? 'salle' : 'maison';
      const s = startSession(
        log,
        d ? { ...d, where } : { where },
        Date.now(),
        snapFor(where),
        profile
      );
      return setActive(d ? s : { ...s, dayId: null, split: null });
    },
    [log, program, setActive, whereOf, snapFor, profile, adaptDay]
  );

  /**
   * Termine la séance en cours : séries faites gardées, records rendus. Séance vide = abandon.
   * La séance est d'abord écrite au journal ; elle ne quitte « en cours » qu'une fois l'écriture réussie
   * (échec : { error: true }, la séance reste ouverte et rien n'est perdu).
   */
  const finish = useCallback(async () => {
    const cur = activeRef.current;
    if (!cur || lecRef.current) return null;
    const session = cleanSession({
      ...cur,
      endedAt: Date.now(),
      exercises: cur.exercises
        .map((x) => ({ ...x, sets: x.sets.filter((s) => s.done && s.reps > 0) }))
        .filter((x) => x.sets.length),
    });
    const prs = newRecords(logRef.current, session);
    if (!session.exercises.length) {
      setActive(null);
      return { session, prs: [], empty: true };
    }
    const r = await addMuscuSession(session, pid);
    if (!r || !r.ok || !Array.isArray(r.value)) return { session, prs, error: true };
    logRef.current = r.value;
    setLog(r.value);
    // Une séance reprise entre-temps (autre id) n'est pas effacée.
    if (!activeRef.current || activeRef.current.id === cur.id) setActive(null);
    return { session, prs, empty: false };
  }, [setActive, pid]);

  const discard = useCallback(() => setActive(null), [setActive]);

  /** Retire une séance du journal. Rend false si rien n'a pu être écrit (la liste reste telle quelle). */
  const removeSession = useCallback(
    async (id) => {
      if (lecRef.current) return false;
      const r = await removeMuscuSession(id, pid);
      if (!r.ok || !Array.isArray(r.value)) return false;
      logRef.current = r.value;
      setLog(r.value);
      return true;
    },
    [pid]
  );

  const exName = useCallback((id) => t(`muscu.ex.${id}.name`), [t]);
  const exTip = useCallback((id) => t(`muscu.ex.${id}.tip`), [t]);
  const muscleName = useCallback((mu) => t(`muscu.muscle_${mu}`), [t]);
  const dayName = useCallback(
    (day) =>
      day && day.name
        ? day.name
        : day && day.split
          ? t(`muscu.split_${day.split.replace(/[A-C2]$/, '')}`) +
            (/[A-C2]$/.test(day.split) ? ` ${day.split.slice(-1).replace('2', 'B')}` : '')
          : t('muscu.freeSession'),
    [t]
  );
  const lang = m.lang || 'fr';
  // Heures affichées à l'usage de la langue (réglé avant le rendu des volets).
  setHourLang(lang);
  const fmt = useCallback(
    (n, d = 1) => Number(n || 0).toLocaleString(lang, { maximumFractionDigits: d }),
    [lang]
  );

  // Prénom affiché quand la séance n'est pas celle de la personne principale.
  const prenom = pid && membre ? prenomDe(membre) : '';
  const value = useMemo(
    () => ({
      ready,
      personneId: pid,
      lecture,
      profile,
      patchProfile,
      program,
      setProgram,
      regenerate,
      log,
      active,
      setActive,
      start,
      finish,
      discard,
      removeSession,
      exName,
      exTip,
      muscleName,
      dayName,
      exerciseById,
      fmt,
      lang,
      t,
      onOpenRecipe,
      owned,
      ownedFor,
      whereOf,
      loadFor,
      snapFor,
      recovery,
      weekdays,
      isTrainingDay,
      bestHours,
      today,
      plan,
      adaptDay,
      saveFailed,
      retrySave,
      addWaterGlass,
      addWeighIn,
      removeWeighIn,
      prenom,
      skipSession,
      unskipSession,
      moveSession,
      unmoveSession,
      applyKcal,
      undoKcal,
    }),
    [
      ready,
      pid,
      lecture,
      profile,
      patchProfile,
      program,
      setProgram,
      regenerate,
      log,
      active,
      setActive,
      start,
      finish,
      discard,
      removeSession,
      exName,
      exTip,
      muscleName,
      dayName,
      fmt,
      lang,
      t,
      onOpenRecipe,
      owned,
      ownedFor,
      whereOf,
      loadFor,
      snapFor,
      recovery,
      weekdays,
      isTrainingDay,
      bestHours,
      today,
      plan,
      adaptDay,
      saveFailed,
      retrySave,
      addWaterGlass,
      addWeighIn,
      removeWeighIn,
      prenom,
      skipSession,
      unskipSession,
      moveSession,
      unmoveSession,
      applyKcal,
      undoKcal,
    ]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useMuscu = () => useContext(Ctx);
