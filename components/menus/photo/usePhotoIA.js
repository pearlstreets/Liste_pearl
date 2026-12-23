// Déroulé d'une photo Pearl One : accord (une fois), choix (appareil ou galerie), envoi, résultat. Ne lève jamais.
// etat : { phase:'repos' } | { phase:'envoi' } | { phase:'ok', donnees } | { phase:'refus', reponse } (image ni repas ni frigo) | { phase:'erreur', raison }
// raison : permission | trop_lourde | non_connecte | pearl_one_requis | quota | budget | indisponible | image_invalide | reseau | erreur
// Après une erreur réseau ou serveur, la photo est gardée : reessayer() la renvoie sans la reprendre.
// Elle est effacée au succès, au refus, à reinitialiser() et au démontage.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import {
  choisirPhoto,
  analyserPhoto,
  oublierPhoto,
  accordPhotoIA,
  enregistrerAccordPhotoIA,
} from '../../../services/photoIA';
import { estPearlOne } from '../../../services/pearlOne';
import useT from '../useT';

// Erreurs passagères : la même photo peut être renvoyée.
const RAISONS_REESSAI = ['reseau', 'indisponible', 'erreur'];

export default function usePhotoIA(mode, langue) {
  const t = useT();
  const [etat, setEtat] = useState({ phase: 'repos' });
  const jeton = useRef(0);
  const vivant = useRef(true);
  const gardee = useRef(null); // photo gardée après une erreur passagère

  const lacher = useCallback(() => {
    const p = gardee.current;
    gardee.current = null;
    if (p && p.uri) oublierPhoto(p.uri);
  }, []);

  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
      jeton.current += 1;
      lacher();
    };
  }, [lacher]);

  /** Accord explicite avant le premier envoi ; mémorisé. Refus ou fermeture = false. */
  const demanderAccord = useCallback(async () => {
    if (await accordPhotoIA()) return true;
    const ok = await new Promise((resolve) => {
      try {
        Alert.alert(
          t('photo.accordTitre', 'Analyse de votre photo'),
          t(
            'photo.accordTexte',
            "Pour reconnaître les aliments, votre photo est envoyée à notre service d'analyse par intelligence artificielle (OpenAI). Elle n'est pas conservée après l'analyse."
          ),
          [
            { text: t('photo.accordAnnuler', 'Annuler'), style: 'cancel', onPress: () => resolve(false) },
            { text: t('photo.accordAccepter', 'Accepter'), onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) }
        );
      } catch {
        resolve(false);
      }
    });
    if (ok) await enregistrerAccordPhotoIA();
    return ok;
  }, [t]);

  /** Envoie la photo et met à jour l'état ; garde la photo si l'erreur est passagère. */
  const envoyer = useCallback(
    async (photo, actuel) => {
      let garder = false;
      try {
        setEtat({ phase: 'envoi' });
        const r = await analyserPhoto({ ...photo, mode, langue });
        if (!actuel()) return;
        if (r.ok && r.donnees && r.donnees.refus === true)
          setEtat({ phase: 'refus', reponse: r.donnees.reponse || '' });
        else if (r.ok) setEtat({ phase: 'ok', donnees: r.donnees });
        else {
          garder = RAISONS_REESSAI.includes(r.raison);
          setEtat({ phase: 'erreur', raison: r.raison });
          // abonnement terminé côté serveur : l'écran suit
          if (r.raison === 'pearl_one_requis') estPearlOne({ forcer: true }).catch(() => null);
        }
      } catch {
        if (actuel()) {
          garder = true;
          setEtat({ phase: 'erreur', raison: 'erreur' });
        }
      } finally {
        if (garder && actuel()) gardee.current = photo;
        else if (photo && photo.uri) oublierPhoto(photo.uri);
      }
    },
    [mode, langue]
  );

  const lancer = useCallback(
    async (source) => {
      const mon = ++jeton.current;
      const actuel = () => vivant.current && jeton.current === mon;
      lacher();
      try {
        // rien n'est choisi ni envoyé sans accord
        if (!(await demanderAccord())) return;
        if (!actuel()) return;
        const photo = await choisirPhoto(source);
        if (!actuel()) {
          if (photo && photo.uri) oublierPhoto(photo.uri);
          return;
        }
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
        await envoyer(photo, actuel);
      } catch {
        if (actuel()) setEtat({ phase: 'erreur', raison: 'erreur' });
      }
    },
    [demanderAccord, envoyer, lacher]
  );

  const reinitialiser = useCallback(() => {
    jeton.current += 1; // une analyse en route est ignorée
    lacher();
    setEtat({ phase: 'repos' });
  }, [lacher]);

  /** Renvoie la photo gardée après une erreur passagère ; sans photo gardée, revient au choix. */
  const reessayer = useCallback(async () => {
    const photo = gardee.current;
    if (!photo) {
      reinitialiser();
      return;
    }
    gardee.current = null;
    const mon = ++jeton.current;
    const actuel = () => vivant.current && jeton.current === mon;
    await envoyer(photo, actuel);
  }, [envoyer, reinitialiser]);

  return { etat, lancer, reinitialiser, reessayer };
}
