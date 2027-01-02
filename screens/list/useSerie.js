// Série de jours affichée par Ma Liste : lue après le premier affichage, puis à chaque retour sur l'écran ou dans
// l'app (minuit passé, repas ou séance faits entre-temps). Le dernier résultat reste affiché pendant la relecture.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, InteractionManager } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { lireSerie, noterCoches, oublierSerie } from '../../lib/serieJoursStockage';

const PREMIERE_LECTURE_MS = 1500;

export default function useSerie() {
  const [serie, setSerie] = useState(null);
  const vivant = useRef(true);
  const pret = useRef(false);
  const demande = useRef(0);
  const relire = useCallback(() => {
    if (!pret.current) return;
    const n = ++demande.current;
    lireSerie().then((r) => { if (r && vivant.current && n === demande.current) setSerie(r); });
  }, []);

  useEffect(() => {
    vivant.current = true;
    let minuteur = null;
    const tache = InteractionManager.runAfterInteractions(() => {
      minuteur = setTimeout(() => { pret.current = true; relire(); }, PREMIERE_LECTURE_MS);
    });
    const sub = AppState.addEventListener('change', (etat) => { if (etat === 'active') relire(); });
    return () => {
      vivant.current = false;
      if (tache && tache.cancel) tache.cancel();
      clearTimeout(minuteur);
      if (sub && sub.remove) sub.remove();
    };
  }, [relire]);

  useFocusEffect(useCallback(() => {
    const tache = InteractionManager.runAfterInteractions(relire);
    return () => { if (tache && tache.cancel) tache.cancel(); };
  }, [relire]));

  // [{ n, quand }] : articles cochés ou décochés à la main.
  const noter = useCallback((changements) => { noterCoches(changements).then(relire); }, [relire]);
  // Autre compte ou déconnexion : rien du précédent ne reste affiché.
  const recommencer = useCallback(() => { oublierSerie(); setSerie(null); relire(); }, [relire]);
  return { serie, noter, recommencer };
}
