// État du suivi pour les écrans : suivi de la personne affichée (lecture et écriture), sa fiche et son journal
// Muscu (lecture seule). Sans personne donnée, c'est la personne principale (MENUS_SUIVI).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  defaultSuivi,
  ecouterSuivi,
  lireSuivi,
  modifierSuivi,
  suiviEnMemoire,
} from '../../../lib/menus/suivi';
import { loadMuscu, loadMuscuLog } from '../../../lib/menus/storage';
import { onMenusRemoteChange } from '../../../services/menusSync';

/**
 * { suivi, ext: { muscu, log }, pret, recharger, modifier(fn) }.
 * actif : relit le stockage (suivi et Muscu) quand l'écran devient visible et au retour dans l'app.
 * personneId : autre personne suivie (null = personne principale). lecture : suivi sans abonnement,
 * `modifier` ne change alors rien.
 */
export default function useSuivi(actif = true, personneId = null, lecture = false) {
  const pid = personneId || null;
  const pidRef = useRef(pid);
  pidRef.current = pid;
  const [suivi, setSuivi] = useState(() => suiviEnMemoire(pid) || defaultSuivi());
  const [ext, setExt] = useState({ muscu: null, log: [] });
  const [pret, setPret] = useState(!!suiviEnMemoire(pid));

  // Autre personne affichée : rien de la précédente ne reste à l'écran le temps de la lecture.
  useEffect(() => {
    setSuivi(suiviEnMemoire(pid) || defaultSuivi());
    setExt({ muscu: null, log: [] });
    setPret(!!suiviEnMemoire(pid));
    return ecouterSuivi((v) => setSuivi(v), pid);
  }, [pid]);

  const recharger = useCallback(async () => {
    const pour = pid;
    try {
      const [, muscu, log] = await Promise.all([
        lireSuivi(pour),
        loadMuscu(pour).catch(() => null),
        loadMuscuLog(pour).catch(() => []),
      ]);
      if (pidRef.current !== pour) return;
      setExt({ muscu: muscu || null, log: Array.isArray(log) ? log : [] });
    } catch {
      /* valeurs par défaut gardées */
    }
    if (pidRef.current === pour) setPret(true);
  }, [pid]);

  useEffect(() => {
    if (!actif) return undefined;
    recharger();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') recharger();
    });
    return () => sub && sub.remove && sub.remove();
  }, [actif, recharger]);

  // Données d'une autre personne reçues du compte : relues.
  useEffect(() => {
    if (!pid) return undefined;
    return onMenusRemoteChange(({ keys }) => {
      if (keys.includes('personnes')) recharger();
    });
  }, [pid, recharger]);

  const modifier = useCallback(
    (fn) =>
      lecture ? Promise.resolve(suiviEnMemoire(pid) || defaultSuivi()) : modifierSuivi(fn, pid),
    [pid, lecture]
  );

  return { suivi, ext, pret, recharger, modifier };
}
