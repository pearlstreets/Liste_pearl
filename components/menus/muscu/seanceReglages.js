// Réglages de l'écran de séance (échauffement, compteur automatique, notes par exercice) : lus une fois,
// écrits après chaque changement (notes : une fois la saisie posée, aussi sur le compte). Rien ne lève : stockage
// indisponible = réglages par défaut, la séance continue.
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  cleanReglages,
  defaultReglages,
  reglagesKey,
  withNote,
} from '../../../lib/menus/muscuSeanceReglages';
import { notesDe, poserNoteExo, reprendreLocales } from '../../../lib/menus/notesExos';
import { loadNotesExos, updateNotesExos } from '../../../lib/menus/storage';

const ecrire = (key, reglages, notes) => {
  try {
    Promise.resolve(AsyncStorage.setItem(key, JSON.stringify({ ...reglages, notes }))).catch(
      () => {}
    );
  } catch {}
};

export function useSeanceReglages(pid) {
  const key = reglagesKey(pid);
  const [reg, setReg] = useState(defaultReglages);
  const ref = useRef(reg);
  const timer = useRef(null);
  // Notes tapées, à écrire sur le compte : { exercice: texte }.
  const aNoter = useRef({});
  // Notes gardées ici seulement tant que le compte ne les a pas reprises : une note effacée ailleurs ne
  // revient jamais de ce téléphone.
  const resteLocal = useRef({});
  useEffect(() => {
    let vivant = true;
    Promise.resolve()
      .then(() => Promise.all([AsyncStorage.getItem(key), loadNotesExos().catch(() => null)]))
      .then(([raw, compte]) => {
        if (!vivant) return;
        let v = null;
        try {
          v = raw ? JSON.parse(raw) : null;
        } catch {
          v = null;
        }
        const lu = cleanReglages(v);
        ref.current = { ...lu, notes: notesDe(compte, pid, lu.notes) };
        setReg(ref.current);
        // Notes écrites avant leur sauvegarde : reprises une fois sur le compte.
        resteLocal.current = lu.notes;
        if (Object.keys(lu.notes).length)
          updateNotesExos((n) => reprendreLocales(n, pid, lu.notes))
            .then((r) => {
              if (!r || !r.ok) return;
              if (resteLocal.current === lu.notes) resteLocal.current = {};
              ecrire(key, ref.current, resteLocal.current);
            })
            .catch(() => {});
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [key, pid]);
  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const tapees = aNoter.current;
    aNoter.current = {};
    const reste = { ...resteLocal.current, ...tapees };
    resteLocal.current = reste;
    ecrire(key, ref.current, reste);
    if (!Object.keys(tapees).length) return;
    updateNotesExos((n) =>
      Object.entries(tapees).reduce((acc, [exId, texte]) => poserNoteExo(acc, pid, exId, texte), n)
    )
      .then((r) => {
        if (!r || !r.ok) return;
        if (resteLocal.current === reste) resteLocal.current = {};
        ecrire(key, ref.current, resteLocal.current);
      })
      .catch(() => {});
  }, [key, pid]);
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
    (exId, text) => {
      if (exId) aNoter.current[exId] = text;
      apply(withNote(ref.current, exId, text), true);
    },
    [apply]
  );
  return { ...reg, setWarmup, setAutoReps, setNote };
}
