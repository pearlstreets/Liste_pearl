// Déroulé d'une photo Pearl One : choix (appareil ou galerie), envoi, résultat. Ne lève jamais.
// etat : { phase:'repos' } | { phase:'envoi' } | { phase:'ok', donnees } | { phase:'refus', reponse } (image ni repas ni frigo) | { phase:'erreur', raison }
// raison : permission | trop_lourde | non_connecte | pearl_one_requis | quota | indisponible | image_invalide | reseau | erreur
import { useCallback, useEffect, useRef, useState } from 'react';
import { choisirPhoto, analyserPhoto, oublierPhoto } from '../../../services/photoIA';
import { estPearlOne } from '../../../services/pearlOne';

export default function usePhotoIA(mode, langue) {
  const [etat, setEtat] = useState({ phase: 'repos' });
  const jeton = useRef(0);
  const vivant = useRef(true);
  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
      jeton.current += 1;
    };
  }, []);

  const lancer = useCallback(
    async (source) => {
      const mon = ++jeton.current;
      const actuel = () => vivant.current && jeton.current === mon;
      let photo = null;
      try {
        photo = await choisirPhoto(source);
        if (!actuel()) return;
        if (photo.statut === 'annule') return;
        if (photo.statut !== 'ok') {
          const raison =
            photo.statut === 'refuse'
              ? 'permission'
              : photo.statut === 'trop_lourde'
                ? 'trop_lourde'
                : 'erreur';
          setEtat({ phase: 'erreur', raison });
          return;
        }
        setEtat({ phase: 'envoi' });
        const r = await analyserPhoto({ ...photo, mode, langue });
        if (!actuel()) return;
        if (r.ok && r.donnees && r.donnees.refus === true)
          setEtat({ phase: 'refus', reponse: r.donnees.reponse || '' });
        else if (r.ok) setEtat({ phase: 'ok', donnees: r.donnees });
        else {
          setEtat({ phase: 'erreur', raison: r.raison });
          // abonnement terminé côté serveur : l'écran suit
          if (r.raison === 'pearl_one_requis') estPearlOne({ forcer: true }).catch(() => null);
        }
      } catch {
        if (actuel()) setEtat({ phase: 'erreur', raison: 'erreur' });
      } finally {
        if (photo && photo.uri) oublierPhoto(photo.uri);
      }
    },
    [mode, langue]
  );

  const reinitialiser = useCallback(() => {
    jeton.current += 1; // une analyse en route est ignorée
    setEtat({ phase: 'repos' });
  }, []);

  return { etat, lancer, reinitialiser };
}
