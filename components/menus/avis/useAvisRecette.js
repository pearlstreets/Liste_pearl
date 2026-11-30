// État des avis d'une recette : lecture, pages suivantes, « Utile », feuille de rédaction.
// Erreur ou hors ligne : `pret` reste faux, la fiche n'affiche rien des avis.
import { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import {
  basculerUtile,
  envoyerAvis,
  estConnecte,
  lireAvis,
  supprimerAvis,
} from '../../../services/avisRecettes';
import { appliquerUtile, fusionnerPages, recetteNotable } from '../../../lib/menus/avis';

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
    recharger: () => charger(true),
  };
}
