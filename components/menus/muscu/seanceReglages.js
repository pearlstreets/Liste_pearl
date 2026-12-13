// Réglages de l'écran de séance (échauffement, compteur automatique, notes par exercice) : lus une fois,
// écrits sur l'appareil après chaque changement (notes : une fois la saisie posée). Rien ne lève : stockage
// indisponible = réglages par défaut, la séance continue.
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  cleanReglages,
  defaultReglages,
  reglagesKey,
  withNote,
} from '../../../lib/menus/muscuSeanceReglages';

export function useSeanceReglages(pid) {
  const key = reglagesKey(pid);
  const [reg, setReg] = useState(defaultReglages);
  const ref = useRef(reg);
  const timer = useRef(null);
  useEffect(() => {
    let vivant = true;
    Promise.resolve()
      .then(() => AsyncStorage.getItem(key))
      .then((raw) => {
        if (!vivant) return;
        let v = null;
        try {
          v = raw ? JSON.parse(raw) : null;
        } catch {
          v = null;
        }
        ref.current = cleanReglages(v);
        setReg(ref.current);
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [key]);
  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    try {
      Promise.resolve(AsyncStorage.setItem(key, JSON.stringify(ref.current))).catch(() => {});
    } catch {}
  }, [key]);
  // Saisie en cours au départ de l'écran : écrite quand même.
  useEffect(
    () => () => {
      if (timer.current) save();
    },
    [save]
  );
  const apply = useCallback(
    (next, later) => {
      ref.current = next;
      setReg(next);
      if (later) {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(save, 600);
      } else save();
    },
    [save]
  );
  const setWarmup = useCallback((on) => apply({ ...ref.current, warmup: !!on }), [apply]);
  const setAutoReps = useCallback((on) => apply({ ...ref.current, autoReps: !!on }), [apply]);
  const setNote = useCallback(
    (exId, text) => apply(withNote(ref.current, exId, text), true),
    [apply]
  );
  return { ...reg, setWarmup, setAutoReps, setNote };
}
