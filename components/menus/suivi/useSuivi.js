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
import { lireCache, synchroniser, ecouterSante } from '../../../services/sante';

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
  const actifRef = useRef(actif);
  actifRef.current = actif;
  const [suivi, setSuivi] = useState(() => suiviEnMemoire(pid) || defaultSuivi());
  const [ext, setExt] = useState({ muscu: null, log: [], sante: {} });
  const [pret, setPret] = useState(!!suiviEnMemoire(pid));

  // Autre personne affichée : rien de la précédente ne reste à l'écran le temps de la lecture.
  useEffect(() => {
    setSuivi(suiviEnMemoire(pid) || defaultSuivi());
    setExt({ muscu: null, log: [], sante: {} });
    setPret(!!suiviEnMemoire(pid));
    return ecouterSuivi((v) => setSuivi(v), pid);
  }, [pid]);

  const recharger = useCallback(async () => {
    const pour = pid;
    try {
      // Santé connectée : personne principale seulement (la montre et la balance sont les siennes).
      const [, muscu, log, sante] = await Promise.all([
        lireSuivi(pour),
        loadMuscu(pour).catch(() => null),
        loadMuscuLog(pour).catch(() => []),
        pour ? Promise.resolve({}) : lireCache().catch(() => ({})),
      ]);
      if (pidRef.current !== pour) return;
      setExt({ muscu: muscu || null, log: Array.isArray(log) ? log : [], sante: sante || {} });
      // Lecture au premier plan : recharger() tourne quand l'écran s'ouvre et quand l'app redevient active.
      if (!pour && actifRef.current) synchroniser().catch(() => {});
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

  // Nouvelles valeurs de la santé connectée (lecture terminée) : l'écran se remplit tout seul.
  useEffect(() => {
    if (pid) return undefined;
    return ecouterSante((sante) => setExt((e) => ({ ...e, sante: sante || {} })));
  }, [pid]);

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
