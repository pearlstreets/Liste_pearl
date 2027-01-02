// Hauteur dont une vue est cachée par le clavier, pour la remonter au-dessus (feuilles du bas posées en
// surimpression, hors Modal). iOS : événements « will » (en même temps que le clavier) ; Android : « did ».
// Si la fenêtre se redimensionne déjà (adjustResize), le recouvrement mesuré vaut 0 : pas de double décalage.
// La poser avec `VueClavier` : sur iPhone la feuille glisse avec le clavier.
// actif = false : aucun écouteur, renvoie 0 (ex. pages Android seulement, iOS ayant déjà son décalage natif).
import { useEffect, useState } from 'react';
import { ecouterClavier } from '../../utils/suivreClavier';

export default function useKeyboardLift(ref, actif = true) {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!actif) {
      setLift(0);
      return undefined;
    }
    return ecouterClavier({
      ouverture: (e) => {
        const top = e && e.endCoordinates ? e.endCoordinates.screenY : NaN;
        const v = ref.current;
        if (!v || !v.measureInWindow || !Number.isFinite(top)) return;
        v.measureInWindow((x, y, w, h) => {
          if (Number.isFinite(y) && Number.isFinite(h)) setLift(Math.max(0, Math.round(y + h - top)));
        });
      },
      fermeture: () => setLift(0),
    });
  }, [ref, actif]);
  return lift;
}
