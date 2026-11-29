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
import { cleanMuscu, muscuComplete } from '../../../lib/menus/muscu';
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

  /** Nouveau programme d'après la fiche (séances, lieu, niveau, objectif). */
  const regenerate = useCallback(
    (over = {}) => {
      const p = { ...profile, ...over };
      return setProgram(
        buildProgram({ days: p.trainDays || 3, place: p.place, level: p.level, goal: p.goal })
      );
    },
    [profile, setProgram]
  );

  const setActive = useCallback((s) => {
    const next = s ? cleanSession(s) : null;
    setActiveState(next);
    saveMuscuActive(next);
    return next;
  }, []);

  /** Démarre une séance (journée du programme, ou null pour une séance libre). */
  const start = useCallback(
    (day) => setActive(startSession(log, day === undefined ? nextDay(program, log) : day)),
    [log, program, setActive]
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
    ]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useMuscu = () => useContext(Ctx);
