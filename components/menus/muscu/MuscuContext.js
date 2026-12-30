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
  removeMuscuSessionsPeriode,
  loadMuscuActive,
  saveMuscuActive,
  accorderFicheMoi,
  onMenusLocalWrite,
} from '../../../lib/menus/storage';
import { principalMember, moiFromAccount } from '../../../lib/menus/needs';
import { onMenusRemoteChange, lireMoiDuCompte } from '../../../services/menusSync';
import {
  champsActivite,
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
  effacerJours,
  ecouterSuivi,
  lireSuivi,
  modifierSuivi,
  suiviEnMemoire,
  ficheMuscuAvecSuivi,
} from '../../../lib/menus/suivi';
import { persoDe } from '../../../lib/menus/muscuAnim';
import { AnimPersoContext } from './AnimPerso';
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
  activiteDe,
} from '../../../lib/menus/muscuTraining';
import { deplacementsApres, joursActifs, manque, programmeDe } from '../../../lib/menus/muscuComposer';
import {
  exerciseById,
  setCustomExercises,
  cleanCustomExercise,
  CUSTOM_MAX,
  CUSTOM_PREFIX,
} from '../../../lib/menus/muscuExercises';
import { progressiveProgram } from '../../../lib/menus/muscuMontee';
import { withSnapshot, restoreSnapshot } from '../../../lib/menus/muscuProgramme';
import { activiteAffichee, programmeActivite } from '../../../lib/menus/muscuActivite';
import { buildModele, modeleById } from '../../../lib/menus/muscuModeles';
import { appliquerCommande } from '../../../lib/menus/muscuCommandes';
import { DEFAULT_WEEKDAYS } from '../../../lib/menus/muscuSetup';
import { ecrireSeance, supprimerSeance } from '../../../services/sante';

const Ctx = createContext(null);

// Au delà de 3 h entre le début et la fin, la séance a sans doute été laissée ouverte.
export const SEANCE_OUBLIEE_MS = 3 * 3600 * 1000;
// Temps compté par série faite, en plus de son repos.
const SERIE_MS = 45 * 1000;

/**
 * Heure de fin enregistrée d'une séance. Une séance oubliée ouverte (plus de 3 h) n'est pas comptée en
 * horloge murale : sa durée est estimée à partir des séries faites (45 s plus le repos de l'exercice par
 * série), au moins 1 min et au plus 3 h. Sinon : `now`.
 */
export function finSeanceBornee(cur, now) {
  const debut = Number(cur && cur.startedAt);
  if (!Number.isFinite(debut) || !Number.isFinite(now) || now - debut <= SEANCE_OUBLIEE_MS)
    return now;
  let estime = 0;
  for (const x of Array.isArray(cur.exercises) ? cur.exercises : []) {
    const repos = Number(x && x.rest) > 0 ? Number(x.rest) * 1000 : 90 * 1000;
    for (const st of Array.isArray(x && x.sets) ? x.sets : [])
      if (st && st.done && st.reps > 0) estime += SERIE_MS + repos;
  }
  return debut + Math.min(SEANCE_OUBLIEE_MS, Math.max(60 * 1000, estime));
}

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
  // Exercices personnels de la personne affichée : enregistrés avant tout rendu qui les lit (un effet
  // passerait après le premier rendu des enfants, qui afficheraient la fiche provisoire). Écriture
  // idempotente d'un registre de module (même liste = même résultat), sans état React : sûre pendant le rendu,
  // même rendue deux fois (mode strict) ou abandonnée.
  useMemo(() => {
    try {
      setCustomExercises(ficheBrute.customEx);
    } catch {
      // liste illisible : les exercices « perso-… » restent lus par leur fiche provisoire
    }
  }, [ficheBrute.customEx]);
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
    // Programme, journal et séance active ne dépendent pas de la fiche : lus pendant SecureStore et l'accord.
    const autres = Promise.all([loadMuscuProgram(pid), loadMuscuLog(pid), loadMuscuActive(pid)]);
    const fiche = (pid ? Promise.resolve(null) : lireMoiDuCompte()).then(async (compte) => {
      if (!pid) await accorderFicheMoi({ compte });
      return [await loadMuscu(pid), compte];
    });
    Promise.all([fiche, autres])
      .then(([[p, compte], [pr, l, a]]) => [p, pr, l, a, compte])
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
        try {
          setCustomExercises(next.customEx);
        } catch {
          // fiche provisoire des exercices « perso-… »
        }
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
                activite: lu.activite,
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
      if (info && info.source === 'muscu') return;
      // Programme changé depuis le Profil (muscu, yoga ou les deux) : relu aussi.
      if (names.includes('muscuProgram'))
        loadMuscuProgram(pid).then(
          (pr) => {
            if (vivant) setProgramState(cleanProgram(pr));
          },
          () => {}
        );
      if (!names.includes('muscu')) return;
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

  // Dernier programme connu (actions enchaînées dans le même instant, « Annuler »).
  const programRef = useRef(program);
  programRef.current = program;
  const setProgram = useCallback(
    (p) => {
      if (lecRef.current) return null;
      const next = cleanProgram(p);
      programRef.current = next;
      setProgramState(next);
      persist('program', sv.program, next);
      return next;
    },
    [persist, sv]
  );

  // « Annuler » du dernier changement réversible (bandeau en bas de Muscu) : { cle, params, at, run }.
  const [undo, setUndo] = useState(null);
  const undoRef = useRef(null);
  const offerUndo = useCallback((cle, run, params = {}) => {
    const u = typeof run === 'function' ? { cle, params, run, at: Date.now() } : null;
    undoRef.current = u;
    setUndo(u);
  }, []);
  const clearUndo = useCallback(() => {
    undoRef.current = null;
    setUndo(null);
  }, []);
  const runUndo = useCallback(() => {
    const u = undoRef.current;
    undoRef.current = null;
    setUndo(null);
    if (u && typeof u.run === 'function') {
      try {
        u.run();
      } catch {
        // rien n'a changé : le programme et la fiche restent tels quels
      }
    }
  }, []);

  /** Jours d'avant (rendus par « Annuler » et « Programmes précédents ») ; lit la fiche à jour (référence). */
  const profilJours = useCallback(
    () => ({
      trainDays: profileRef.current.trainDays,
      trainWeekdays: profileRef.current.trainWeekdays,
      activite: profileRef.current.activite,
      goal: profileRef.current.goal,
    }),
    []
  );

  /**
   * Remplace le programme : l'ancien rejoint les programmes précédents (3 gardés) et « Annuler » le rend tel
   * quel (programme et jours). info : { why, label, profil } ; joursPatch : jours de la fiche à écrire ;
   * ficheAvant : réponses d'avant une fiche déjà réécrite (« Réinitialiser »), rendues elles aussi.
   */
  const replaceProgram = useCallback(
    (next, info = {}, joursPatch = null, cle = 'mp_undoRecree', ficheAvant = null, rendreLieu = null) => {
      if (lecRef.current || !next) return null;
      const before = programRef.current;
      const jours = ficheAvant
        ? { trainDays: ficheAvant.trainDays, trainWeekdays: ficheAvant.trainWeekdays }
        : profilJours();
      const avant =
        joursPatch && joursPatch.moves ? { ...jours, moves: profileRef.current.moves } : jours;
      const out = setProgram(before ? withSnapshot(next, before, { ...info, profil: jours }) : next);
      if (joursPatch) patchProfile(joursPatch);
      if (before)
        offerUndo(cle, () => {
          setProgram(before);
          if (ficheAvant) {
            patchProfile(ficheAvant);
            if (rendreLieu) rendreLieu();
          } else if (joursPatch) patchProfile(avant);
        });
      return out;
    },
    [setProgram, offerUndo, patchProfile, profilJours]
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
    (over = {}, ficheAvant = null, rendreLieu = null) => {
      const p = { ...profile, ...over };
      // Matériel de la maison changé dans `over` (fiche tout juste envoyée) : inventaire recalculé ici, celui
      // du rendu précédent serait périmé.
      const ow =
        p.home === profile.home
          ? owned
          : { salle: ownedAt('salle'), maison: ownedAt('maison', p.home) };
      return replaceProgram(
        buildProgram({
          days: p.trainDays || 3,
          place: p.place,
          level: p.level,
          goal: p.goal,
          focus: p.focus,
          gymDays: p.gymDays,
          trainMin: p.trainMin,
          // Semaine composée à la main (muscu et yoga) : refaite avec l'activité affichée.
          activite: over.activite || activiteAffichee(profile, programRef.current),
          owned: ow,
        }),
        { why: 'regen' },
        null,
        'mp_undoRecree',
        ficheAvant,
        rendreLieu
      );
    },
    [profile, replaceProgram, owned]
  );

  /** Muscu, yoga ou les deux : la fiche et le programme suivent, « Annuler » rend tout comme avant. */
  const changerActivite = useCallback(
    (activite) => {
      if (lecRef.current) return;
      const before = programRef.current;
      const avant = profilJours();
      if (activiteAffichee(profileRef.current, before) === activite) return;
      const fiche = patchProfile(champsActivite(profileRef.current, activite));
      if (!before) return;
      const next = programmeActivite(fiche, before);
      if (!next) return;
      setProgram(next);
      offerUndo('mp_undoRecree', () => {
        setProgram(before);
        patchProfile(avant);
      });
    },
    [patchProfile, profilJours, setProgram, offerUndo]
  );

  /** Programme d'un modèle, adapté à la personne (aperçu : rien n'est écrit). */
  const modeleProgram = useCallback(
    (id) => {
      try {
        return buildModele(id, {
          owned,
          place: profile.place,
          level: profile.level,
          goal: profile.goal,
          focus: profile.focus,
          trainMin: profile.trainMin,
          gymDays: profile.gymDays,
        });
      } catch {
        return null;
      }
    },
    [owned, profile]
  );
  /** « Utiliser ce modèle » : le programme actuel est gardé (Annuler, Programmes précédents). */
  const applyModele = useCallback(
    (id) => {
      const m = modeleById(id);
      const next = modeleProgram(id);
      if (!m || !next) return null;
      const cur = profileRef.current;
      const n = m.days;
      const jours =
        cur.trainDays === n
          ? null
          : {
              trainDays: n,
              trainWeekdays:
                cur.trainWeekdays && cur.trainWeekdays.length !== n
                  ? DEFAULT_WEEKDAYS[n] || null
                  : cur.trainWeekdays,
            };
      return replaceProgram(
        next,
        { why: 'modele', label: id },
        { ...(jours || {}), ...champsActivite(profileRef.current, activiteDe(next) || 'muscu') },
        'mp_undoModele'
      );
    },
    [modeleProgram, replaceProgram]
  );
  /** « Utiliser ma semaine » (composition) : programme et jours suivent, « Annuler » rend tout comme avant. */
  const applyComposition = useCallback(
    (jours) => {
      if (manque(jours)) return null;
      const next = programmeDe(jours, profileRef.current);
      const actifs = joursActifs(jours);
      return replaceProgram(
        next,
        { why: 'compose' },
        {
          trainDays: actifs.length,
          ...champsActivite(profileRef.current, activiteDe(next) || 'muscu'),
          trainWeekdays: actifs,
          moves: deplacementsApres(profileRef.current.moves, jours, next, dateKey(Date.now())),
        },
        'co_undo'
      );
    },
    [replaceProgram]
  );
  /** Restaure un programme précédent (n° dans la liste) ; le programme actuel est gardé à sa place. */
  const restoreProgram = useCallback(
    (index) => {
      if (lecRef.current) return null;
      const before = programRef.current;
      const avant = profilJours();
      const r = restoreSnapshot(before, index, { profil: avant });
      if (!r) return null;
      const out = setProgram(r.program);
      const jours =
        r.profil && r.profil.trainDays ? { trainDays: r.profil.trainDays, trainWeekdays: r.profil.trainWeekdays } : null;
      patchProfile({
        ...(jours || {}),
        ...champsActivite(profileRef.current, activiteDe(r.program) || 'muscu'),
      });
      offerUndo('mp_undoRestaure', () => {
        setProgram(before);
        patchProfile(jours ? avant : { activite: avant.activite, goal: avant.goal });
      });
      return out;
    },
    [setProgram, patchProfile, offerUndo, profilJours]
  );
  /** Modification du programme avec « Annuler » (retrait d'un exercice, d'une séance…). */
  const editProgram = useCallback(
    (next, cle) => {
      const before = programRef.current;
      const out = setProgram(next);
      if (out && before && cle) offerUndo(cle, () => setProgram(before));
      return out;
    },
    [setProgram, offerUndo]
  );

  /** Crée un exercice personnel ({ name, muscle, equip, unit }) ; rend son id, ou null. */
  const createExercise = useCallback(
    (fields) => {
      if (lecRef.current) return null;
      const list = profileRef.current.customEx || [];
      if (list.length >= CUSTOM_MAX) return null;
      const c = cleanCustomExercise({
        ...fields,
        id: `${CUSTOM_PREFIX}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
      });
      if (!c) return null;
      const next = [...list, c];
      setCustomExercises(next);
      patchProfile({ customEx: next });
      return c.id;
    },
    [patchProfile]
  );

  /**
   * Commande rapide de la barre « Demander » (lib/menus/muscuCommandes.js) appliquée tout de suite :
   * rend { cle, params, undo } ou null (rien à changer). undo() remet la fiche et le programme d'avant.
   */
  const runCommand = useCallback(
    (cmd) => {
      if (lecRef.current) return null;
      const cur = profileRef.current;
      const before = programRef.current;
      let r = null;
      try {
        r = appliquerCommande(cmd, {
          profile: cur,
          program: before,
          today: dateKey(Date.now()),
          owned: owned[cur.place === 'salle' ? 'salle' : 'maison'],
        });
      } catch {
        r = null;
      }
      if (!r) return null;
      const keys = Object.keys(r.profil || {});
      const avant = {};
      for (const k of keys) avant[k] = cur[k];
      if (keys.length) patchProfile(r.profil);
      if (r.program) setProgram(withSnapshot(r.program, before, { why: 'commande', profil: profilJours() }));
      const undoFn = () => {
        if (keys.length) patchProfile(avant);
        if (r.program) setProgram(before);
      };
      return { cle: r.cle, params: r.params || {}, undo: undoFn, equip: r.equip, muscles: r.muscles };
    },
    [owned, patchProfile, setProgram, profilJours]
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
          repos: profile.repos,
          override: profile.override,
          reprise: profile.reprise,
        },
        today,
        ownedFor,
      }),
    [
      program,
      log,
      today,
      ownedFor,
      profile.level,
      profile.focus,
      profile.trainMin,
      profile.trainDays,
      profile.repos,
      profile.override,
      profile.reprise,
    ]
  );
  /** Version de la semaine d'un programme quelconque (aperçu d'un modèle : mêmes séries et durée). */
  const planOf = useCallback(
    (p) => {
      try {
        return progressiveProgram(p, {
          log,
          profile: {
            level: profile.level,
            focus: profile.focus,
            trainMin: profile.trainMin,
            trainDays: p && p.days ? p.days.length : profile.trainDays,
            repos: profile.repos,
          },
          today,
          ownedFor,
        });
      } catch {
        return null;
      }
    },
    [log, today, ownedFor, profile.level, profile.focus, profile.trainMin, profile.trainDays, profile.repos]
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
    const oubliee = Date.now() - cur.startedAt > SEANCE_OUBLIEE_MS;
    const session = cleanSession({
      ...cur,
      chrono: undefined, // temps d'une série en cours : jamais au journal
      endedAt: finSeanceBornee(cur, Date.now()),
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
    if (!pid) ecrireSeance(session, { oubliee });
    // Une séance reprise entre-temps (autre id) n'est pas effacée.
    if (!activeRef.current || activeRef.current.id === cur.id) setActive(null);
    return { session, prs, empty: false };
  }, [setActive, pid]);

  const discard = useCallback(() => setActive(null), [setActive]);

  /**
   * Journal relu (ou reçu tout écrit : `value`) après une écriture faite hors du contexte, l'import CSV par
   * exemple : chaque volet (Aujourd'hui, Programme, Progrès, charges proposées) le voit aussitôt. Rend true
   * si le journal est à jour, false sinon (l'ancien reste affiché, rien n'est perdu).
   */
  const reloadLog = useCallback(
    async (value) => {
      try {
        const l = Array.isArray(value) ? value : await loadMuscuLog(pid);
        if (!Array.isArray(l)) return false;
        logRef.current = l;
        setLog(l);
        return true;
      } catch {
        return false;
      }
    },
    [pid]
  );

  /** Retire une séance du journal. Rend false si rien n'a pu être écrit (la liste reste telle quelle). */
  const removeSession = useCallback(
    async (id) => {
      if (lecRef.current) return false;
      const r = await removeMuscuSession(id, pid);
      if (!r.ok || !Array.isArray(r.value)) return false;
      logRef.current = r.value;
      setLog(r.value);
      if (!pid) supprimerSeance(id);
      return true;
    },
    [pid]
  );

  /**
   * « Réinitialiser » une période { debut, fin, annee? } : séances (celle en cours comprise si elle est de la
   * période), pesées, eau, sommeil, humeur et repas cochés. Programme, réglages, photos et mesures gardés.
   * Rend false si les séances n'ont pas pu être retirées (rien d'autre n'est alors effacé).
   */
  const effacerPeriode = useCallback(
    async ({ debut, fin, annee }) => {
      if (lecRef.current) return false;
      const r = await removeMuscuSessionsPeriode(debut, fin, pid, annee);
      if (!r.ok || !Array.isArray(r.value)) return false;
      logRef.current = r.value;
      setLog(r.value);
      if (!pid) r.ids.forEach((id) => supprimerSeance(id));
      const dans = (d) => d >= debut && d <= fin;
      const fiche = profileRef.current;
      const water = Object.fromEntries(Object.entries(fiche.water || {}).filter(([d]) => !dans(d)));
      patchProfile({ weights: (fiche.weights || []).filter((x) => !dans(x.date)), water });
      if (activeRef.current && dans(activeRef.current.date || dateKey(activeRef.current.startedAt)))
        setActive(null);
      await modifierSuivi((x) => effacerJours(x, debut, fin), pid);
      return true;
    },
    [pid, patchProfile, setActive]
  );

  // Exercice personnel : son nom tel que saisi, sans conseil traduit.
  const exName = useCallback(
    (id) => {
      const ex = exerciseById(id);
      if (ex && ex.custom) return ex.name || t('muscu.mp_exPerso', 'Exercice personnel');
      return t(`muscu.ex.${id}.name`);
    },
    [t]
  );
  const exTip = useCallback((id) => {
    const ex = exerciseById(id);
    return ex && ex.custom ? '' : t(`muscu.ex.${id}.tip`);
  }, [t]);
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
      changerActivite,
      log,
      active,
      setActive,
      start,
      finish,
      discard,
      reloadLog,
      removeSession,
      effacerPeriode,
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
      replaceProgram,
      modeleProgram,
      applyModele,
      applyComposition,
      restoreProgram,
      editProgram,
      createExercise,
      runCommand,
      planOf,
      undo,
      offerUndo,
      runUndo,
      clearUndo,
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
      changerActivite,
      log,
      active,
      setActive,
      start,
      finish,
      discard,
      reloadLog,
      removeSession,
      effacerPeriode,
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
      replaceProgram,
      modeleProgram,
      applyModele,
      applyComposition,
      restoreProgram,
      editProgram,
      createExercise,
      runCommand,
      planOf,
      undo,
      offerUndo,
      runUndo,
      clearUndo,
    ]
  );
  return (
    <Ctx.Provider value={value}>
      <AnimPersoContext.Provider value={persoDe(ficheBrute)}>{children}</AnimPersoContext.Provider>
    </Ctx.Provider>
  );
}

export const useMuscu = () => useContext(Ctx);
