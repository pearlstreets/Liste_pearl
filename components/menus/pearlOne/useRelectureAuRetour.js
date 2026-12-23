// Retour dans l'app après la page d'abonnement du site : statut Pearl One relu, pop-up fermé.
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { lireDroitsPearlOne } from '../../../services/pearlOne';

// Le site confirme le paiement parfois quelques secondes après le retour : relectures espacées.
export const RELECTURES_MS = [0, 4000, 12000];

/**
 * Pop-up ouvert puis app quittée (page d'abonnement du site) : au retour, le statut est relu
 * sur le serveur, sans le cache. `onMembre` est appelé dès que l'abonnement est actif.
 */
export function useRelectureAuRetour(visible, onMembre) {
  const parti = useRef(false);
  const dejaMembre = useRef(false); // déjà abonné à l'ouverture (il compare) : le pop-up ne se ferme pas seul
  const rappel = useRef(onMembre);
  rappel.current = onMembre;
  const minuteries = useRef([]);
  const annuler = useCallback(() => {
    minuteries.current.forEach(clearTimeout);
    minuteries.current = [];
  }, []);
  useEffect(() => annuler, [annuler]);
  useEffect(() => {
    if (visible) {
      parti.current = false;
      dejaMembre.current = false;
      lireDroitsPearlOne()
        .then((d) => {
          if (!parti.current) dejaMembre.current = !!(d && d.membre);
        })
        .catch(() => null);
    }
    const app = AppState.addEventListener('change', (st) => {
      if (st === 'background' || st === 'inactive') {
        if (visible) parti.current = true;
        return;
      }
      if (st !== 'active' || !parti.current) return;
      parti.current = false;
      annuler();
      minuteries.current = RELECTURES_MS.map((ms) =>
        setTimeout(() => {
          lireDroitsPearlOne({ forcer: true })
            .then((d) => {
              if (!d || !d.membre) return;
              annuler();
              if (rappel.current && !dejaMembre.current) rappel.current();
            })
            .catch(() => null);
        }, ms)
      );
    });
    return () => app.remove();
  }, [visible, annuler]);
}
