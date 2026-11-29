// État de la section Muscu : fiche, programme, journal des séances et séance en cours. Tout est gardé sur
// l'appareil (lib/menus/storage.js), chaque changement est écrit tout de suite.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
} from '../../../lib/menus/storage';
import { activeMembers } from '../../../lib/menus/needs';
import { cleanMuscu, muscuComplete, trainingWeekdays } from '../../../lib/menus/muscu';
import {
  ownedAt,
  nearestLoad,
  recoveryStatus,
  bestTrainingHours,
  weekdayOf,
} from '../../../lib/menus/muscuSetup';
import {
  buildProgram,
  cleanProgram,
  cleanSession,
  newRecords,
  startSession,
  nextDay,
} from '../../../lib/menus/muscuTraining';
import { exerciseById } from '../../../lib/menus/muscuExercises';

const Ctx = createContext(null);

export function MuscuProvider({ children, onOpenRecipe }) {
  const t = useT();
  const m = useMenus();
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState(cleanMuscu(null));
  const [program, setProgramState] = useState(null);
  const [log, setLog] = useState([]);
  const [active, setActiveState] = useState(null);

  useEffect(() => {
    let vivant = true;
    Promise.all([loadMuscu(), loadMuscuProgram(), loadMuscuLog(), loadMuscuActive()]).then(
      ([p, pr, l, a]) => {
        if (!vivant) return;
        let next = cleanMuscu(p);
        // Première ouverture : reprise de la première personne adulte renseignée du foyer.
        if (!muscuComplete(next)) {
          const adulte = activeMembers(m.profile).find((x) => x.age !== null && x.age >= 18);
          if (adulte)
            next = cleanMuscu({
              ...next,
              sex: next.sex || adulte.sex,
              age: next.age ?? adulte.age,
              heightCm: next.heightCm ?? adulte.heightCm,
              weightKg: next.weightKg ?? adulte.weightKg,
            });
        }
        setProfile(next);
        setProgramState(cleanProgram(pr));
        setLog(Array.isArray(l) ? l : []);
        setActiveState(cleanSession(a));
        setReady(true);
      }
    );
    return () => {
      vivant = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchProfile = useCallback((p) => {
    setProfile((cur) => {
      const next = cleanMuscu({ ...cur, ...p });
      saveMuscu(next);
      return next;
    });
  }, []);

  const setProgram = useCallback((p) => {
    const next = cleanProgram(p);
    setProgramState(next);
    saveMuscuProgram(next);
    return next;
  }, []);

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
      return nearestLoad(ex.equip, kg, where === 'salle' ? null : profile.home, dir);
    },
    [profile.home]
  );
  const snapFor = useCallback(
    (where) => (exId, kg, dir) => {
      if (where === 'salle') return kg;
      const l = loadFor(exId, kg, where, dir);
      return l ? l.kg : kg;
    },
    [loadFor]
  );

  /** Nouveau programme d'après la fiche (séances, lieu, matériel, niveau, objectif, muscles prioritaires). */
  const regenerate = useCallback(
    (over = {}) => {
      const p = { ...profile, ...over };
      return setProgram(
        buildProgram({
          days: p.trainDays || 3,
          place: p.place,
          level: p.level,
          goal: p.goal,
          focus: p.focus,
          gymDays: p.gymDays,
          trainMin: p.trainMin,
          owned,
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

  const setActive = useCallback((s) => {
    const next = s ? cleanSession(s) : null;
    setActiveState(next);
    saveMuscuActive(next);
    return next;
  }, []);

  /** Démarre une séance (journée du programme, ou null pour une séance libre). */
  const start = useCallback(
    (day) => {
      const d = day === undefined ? nextDay(program, log) : day;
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
    [log, program, setActive, whereOf, snapFor, profile]
  );

  /** Termine la séance en cours : séries faites gardées, records rendus. Séance vide = abandon. */
  const finish = useCallback(async () => {
    if (!active) return null;
    const session = cleanSession({
      ...active,
      endedAt: Date.now(),
      exercises: active.exercises
        .map((x) => ({ ...x, sets: x.sets.filter((s) => s.done && s.reps > 0) }))
        .filter((x) => x.sets.length),
    });
    const prs = newRecords(log, session);
    setActive(null);
    if (!session.exercises.length) return { session, prs: [], empty: true };
    const next = await addMuscuSession(session);
    setLog(Array.isArray(next) ? next : [...log, session]);
    return { session, prs, empty: false };
  }, [active, log, setActive]);

  const discard = useCallback(() => setActive(null), [setActive]);

  const removeSession = useCallback(async (id) => {
    const next = await removeMuscuSession(id);
    setLog((cur) => (Array.isArray(next) ? next : cur.filter((x) => x.id !== id)));
  }, []);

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
  const fmt = useCallback(
    (n, d = 1) => Number(n || 0).toLocaleString(lang, { maximumFractionDigits: d }),
    [lang]
  );

  const value = useMemo(
    () => ({
      ready,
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
    }),
    [
      ready,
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
    ]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useMuscu = () => useContext(Ctx);
