// Personnes suivies du foyer : qui est suivi, qui est affiché (choix partagé entre Aujourd'hui, le tableau de
// suivi et Muscu), ce que permet l'abonnement. Données : lib/menus/personnes.js, MENUS_PERSONNES.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter, Linking } from 'react-native';
import { useMenus } from '../MenusContext';
import { loadPersonnes, onMenusLocalWrite } from '../../../lib/menus/storage';
import { onMenusRemoteChange } from '../../../services/menusSync';
import { usePearlOne, LIMITE_PERSONNES, URL_ABONNEMENT } from '../../../services/pearlOne';
import {
  cleanPersonnes,
  defaultPersonnes,
  entreePersonne,
  etatPersonnes,
  prenomDe,
} from '../../../lib/menus/personnes';
import { cleanMembers } from '../../../lib/menus/needs';

// Événement : le suivi d'une personne vient d'être réinitialisé ({ id }), les écrans relisent.
export const PERSONNE_REINIT = 'MENUS_PERSONNE_REINIT';

// Personne affichée (null = personne principale), commune à tous les écrans de la session.
let actifId = null;
const ecoutes = new Set();
export const personneActive = () => actifId;
export function choisirPersonne(id) {
  const n = typeof id === 'string' && id ? id : null;
  if (n === actifId) return;
  actifId = n;
  for (const fn of [...ecoutes]) {
    try {
      fn(actifId);
    } catch {
      // un écouteur en erreur n'arrête pas les autres
    }
  }
}
/** Réservé aux tests. */
export const _reinitialiserPersonneActive = () => {
  actifId = null;
  ecoutes.clear();
};

/** Ouvre la page d'abonnement Pearl One. Ne lève jamais. */
export function ouvrirAbonnement() {
  try {
    const p = Linking.openURL(URL_ABONNEMENT);
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // rien à faire : le bouton reste disponible
  }
}

/** Personnes du foyer (le mode simple garde les personnes en réserve : elles restent suivables). */
export const membresDuProfil = (profile) =>
  cleanMembers(
    profile && Array.isArray(profile.members) && profile.members.length
      ? profile.members
      : profile && profile.dormant
  );

/**
 * { pret, etat, suivis, active, personneId (null = principale), principale, prenom, lecture, limite,
 *   membre (Pearl One), peutAjouter, candidats, choisir(id), recharger }.
 * `prenom` : prénom de la personne affichée (vide pour « Moi » sans prénom).
 */
export default function usePersonnes() {
  const m = useMenus();
  const { membre, pret: aboPret } = usePearlOne();
  const [bundle, setBundle] = useState(defaultPersonnes);
  const [lu, setLu] = useState(false);
  const [id, setId] = useState(actifId);

  const recharger = useCallback(
    () =>
      loadPersonnes()
        .then((b) => {
          setBundle(cleanPersonnes(b));
          setLu(true);
        })
        .catch(() => setLu(true)),
    []
  );

  useEffect(() => {
    recharger();
    const fn = (x) => setId(x);
    ecoutes.add(fn);
    setId(actifId);
    const offLocal = onMenusLocalWrite((names) => {
      if (names.includes('personnes')) recharger();
    });
    const offRemote = onMenusRemoteChange(({ keys }) => {
      if (keys.includes('personnes')) recharger();
    });
    const sub = DeviceEventEmitter.addListener(PERSONNE_REINIT, () => {
      if (actifId) choisirPersonne(null);
      recharger();
    });
    return () => {
      ecoutes.delete(fn);
      offLocal();
      offRemote();
      sub.remove();
    };
  }, [recharger]);

  const members = useMemo(() => membresDuProfil(m && m.profile), [m && m.profile]);
  // Abonnement pas encore connu : aucune personne n'est mise en lecture seule le temps de le savoir.
  const limite = !aboPret
    ? LIMITE_PERSONNES.pearlOne
    : membre
      ? LIMITE_PERSONNES.pearlOne
      : LIMITE_PERSONNES.gratuit;
  const etat = useMemo(() => etatPersonnes(members, bundle, limite), [members, bundle, limite]);
  const active = entreePersonne(etat, id);
  const personneId = active ? active.id : null;
  const choisir = useCallback((x) => choisirPersonne(x), []);

  return {
    pret: lu && aboPret,
    etat,
    suivis: etat.suivis,
    active,
    personneId,
    principale: !personneId,
    prenom: prenomDe(active && active.membre),
    lecture: !!(active && active.lecture),
    limite,
    membre,
    peutAjouter: aboPret && lu && etat.peutAjouter,
    limiteAtteinte: etat.limiteAtteinte,
    candidats: etat.candidats,
    members,
    choisir,
    recharger,
  };
}
