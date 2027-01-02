// État des avis d'une recette : lecture, pages suivantes, « Utile », feuille de rédaction.
// Erreur ou hors ligne : `pret` reste faux, la fiche n'affiche rien des avis.
import { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import {
  basculerUtile,
  bloquerAuteur,
  envoyerAvis,
  estConnecte,
  lireAvis,
  signalerAvis,
  supprimerAvis,
} from '../../../services/avisRecettes';
import {
  appliquerUtile,
  fusionnerPages,
  recetteNotable,
  remettreAvis,
  sansAvis,
} from '../../../lib/menus/avis';
import { noterPartage } from '../../../services/partageApp';

const demanderConnexion = () => {
  try {
    DeviceEventEmitter.emit('OPEN_AUTH');
  } catch {}
};

export default function useAvisRecette(recipeId) {
  const actif = recetteNotable(recipeId);
  const [resume, setResume] = useState(null);
  const [plusEnCours, setPlusEnCours] = useState(false);
  const [feuille, setFeuille] = useState(false);
  const [menu, setMenu] = useState(null); // « … » d'un avis : { avis, motifs }
  const vivant = useRef(true);
  const idCourant = useRef(recipeId);
  idCourant.current = recipeId;

  const charger = useCallback(
    async (force) => {
      if (!actif) return;
      const id = recipeId;
      try {
        const r = await lireAvis(id, { force });
        if (vivant.current && idCourant.current === id) setResume(r);
      } catch {
        if (vivant.current && idCourant.current === id) setResume(null);
      }
    },
    [actif, recipeId]
  );

  useEffect(() => {
    vivant.current = true;
    setResume(null);
    setMenu(null);
    charger(false);
    return () => {
      vivant.current = false;
    };
  }, [charger]);

  const voirPlus = useCallback(async () => {
    if (!resume || !resume.pageSuivante || plusEnCours) return;
    setPlusEnCours(true);
    try {
      const r = await lireAvis(recipeId, { page: resume.pageSuivante });
      if (vivant.current)
        setResume((x) =>
          x ? { ...x, avis: fusionnerPages(x.avis, r.avis), pageSuivante: r.pageSuivante } : x
        );
    } catch {
      /* le bouton reste, un nouvel appui réessaie */
    } finally {
      if (vivant.current) setPlusEnCours(false);
    }
  }, [resume, plusEnCours, recipeId]);

  const ouvrirFeuille = useCallback(async () => {
    if (!(await estConnecte())) {
      demanderConnexion();
      return;
    }
    setFeuille(true);
    charger(true); // mon avis à jour (connexion faite depuis l'ouverture de la fiche)
  }, [charger]);

  const fermerFeuille = useCallback(() => setFeuille(false), []);

  // Rend '' si tout va bien, sinon le code d'erreur (la feuille affiche le message).
  const publier = useCallback(
    async (note, texte) => {
      try {
        const r = await envoyerAvis(recipeId, note, texte);
        if (vivant.current) {
          setResume(r);
          setFeuille(false);
        }
        return '';
      } catch (e) {
        if (e.code === 'auth') {
          if (vivant.current) setFeuille(false);
          demanderConnexion();
        }
        return e.code || 'network';
      }
    },
    [recipeId]
  );

  const retirer = useCallback(async () => {
    try {
      const r = await supprimerAvis(recipeId);
      if (vivant.current) {
        setResume(r);
        setFeuille(false);
      }
      return '';
    } catch (e) {
      return e.code || 'network';
    }
  }, [recipeId]);

  const utile = useCallback(
    async (avisId) => {
      if (!(await estConnecte())) {
        demanderConnexion();
        return;
      }
      try {
        const r = await basculerUtile(recipeId, avisId);
        if (vivant.current)
          setResume((x) =>
            x ? { ...x, avis: appliquerUtile(x.avis, avisId, r.jeTrouveUtile, r.utile) } : x
          );
      } catch (e) {
        if (e.code === 'auth') demanderConnexion();
      }
    },
    [recipeId]
  );

  const ouvrirMenu = useCallback(async (a) => {
    if (!(await estConnecte())) demanderConnexion();
    else if (vivant.current) setMenu({ avis: a, motifs: false });
  }, []);
  const choisirMotif = useCallback((a) => setMenu({ avis: a, motifs: true }), []);
  const fermerMenu = useCallback(() => setMenu(null), []);

  // L'avis disparaît tout de suite ; envoi échoué : il revient à sa place. Rend '' ou le code d'erreur.
  const retirerPuis = useCallback(
    async (a, envoyer) => {
      const rang = resume ? resume.avis.findIndex((x) => x.id === a.id) : 0;
      const ici = () => vivant.current && idCourant.current === recipeId;
      setResume((x) => (x ? { ...x, avis: sansAvis(x.avis, [a.id]) } : x));
      try {
        await envoyer();
        return '';
      } catch (e) {
        if (ici()) setResume((x) => (x ? { ...x, avis: remettreAvis(x.avis, a, rang) } : x));
        if (e.code === 'auth') demanderConnexion();
        return e.code || 'network';
      }
    },
    [recipeId, resume]
  );

  const signaler = useCallback(
    async (a, motif) => {
      const code = await retirerPuis(a, () => signalerAvis(recipeId, a.id, motif));
      if (!code) noterPartage('avis_signale');
      return code;
    },
    [recipeId, retirerPuis]
  );

  const bloquer = useCallback(
    async (a) => {
      const code = await retirerPuis(a, () => bloquerAuteur(a.id));
      if (!code) {
        // Avis relus sans cette personne ; hors ligne, la liste affichée reste.
        lireAvis(recipeId, { force: true })
          .then((r) => vivant.current && idCourant.current === recipeId && setResume(r))
          .catch(() => {});
      }
      return code;
    },
    [recipeId, retirerPuis]
  );

  return {
    pret: actif && !!resume,
    resume,
    plusEnCours,
    voirPlus,
    feuille,
    ouvrirFeuille,
    fermerFeuille,
    publier,
    retirer,
    utile,
    menu,
    ouvrirMenu,
    choisirMotif,
    fermerMenu,
    signaler,
    bloquer,
    recharger: () => charger(true),
  };
}
