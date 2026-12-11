// État du suivi pour les écrans : MENUS_SUIVI (lecture et écriture), fiche et journal Muscu (lecture seule).
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  defaultSuivi,
  ecouterSuivi,
  lireSuivi,
  modifierSuivi,
  suiviEnMemoire,
} from '../../../lib/menus/suivi';
import { loadMuscu, loadMuscuLog } from '../../../lib/menus/storage';

/**
 * { suivi, ext: { muscu, log }, pret, recharger, modifier(fn) }.
 * actif : relit le stockage (suivi et Muscu) quand l'écran devient visible et au retour dans l'app.
 */
export default function useSuivi(actif = true) {
  const [suivi, setSuivi] = useState(() => suiviEnMemoire() || defaultSuivi());
  const [ext, setExt] = useState({ muscu: null, log: [] });
  const [pret, setPret] = useState(!!suiviEnMemoire());

  useEffect(() => ecouterSuivi((v) => setSuivi(v)), []);

  const recharger = useCallback(async () => {
    try {
      const [, muscu, log] = await Promise.all([
        lireSuivi(),
        loadMuscu().catch(() => null),
        loadMuscuLog().catch(() => []),
      ]);
      setExt({ muscu: muscu || null, log: Array.isArray(log) ? log : [] });
    } catch {
      /* valeurs par défaut gardées */
    }
    setPret(true);
  }, []);

  useEffect(() => {
    if (!actif) return undefined;
    recharger();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') recharger();
    });
    return () => sub && sub.remove && sub.remove();
  }, [actif, recharger]);

  const modifier = useCallback((fn) => modifierSuivi(fn), []);

  return { suivi, ext, pret, recharger, modifier };
}
