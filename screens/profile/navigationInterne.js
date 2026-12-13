// Liens du Profil vers les autres onglets : un lien typé (onglet + paramètres)
// passé à allerA (app/onglets.js), à la place de l'ancien allerVers (navigate
// puis évènement 350 ms après). Les anciens évènements restent émis en secours :
// l'écran visé qui ne lit pas encore les paramètres s'ouvre comme avant.
//  - Mes commandes : Acheter, segment Panier, vue « commandes » (+ OUVRIR_MES_COMMANDES,
//    rejoué par AcheterScreen si le Panier n'était pas encore monté).
//  - Favoris : Acheter (+ OUVRIR_FAVORIS, gardé par AcheterScreen avant son montage).
//  - Partage de listes : Ma liste, ouvrir « partage » (+ OUVRIR_DEMANDES_PARTAGE,
//    émis un peu après : Ma liste ne garde pas la demande avant son montage).
//  - Retour au Panier après une nouvelle adresse : ancien nom 'cart' (Acheter > Panier).
// Aucune fonction ne lève.
import { allerA, ROUTE_ACHETER, SEGMENT_PANIER } from '../../app/onglets';

export const EVT_OUVRIR_MES_COMMANDES = 'OUVRIR_MES_COMMANDES';
export const EVT_OUVRIR_FAVORIS = 'OUVRIR_FAVORIS';
export const EVT_OUVRIR_DEMANDES_PARTAGE = 'OUVRIR_DEMANDES_PARTAGE';
// Émis par un autre écran (Panier par exemple) pour ouvrir le gestionnaire d'adresses.
export const EVT_OUVRIR_ADRESSES = 'OUVRIR_ADRESSES';
export const ROUTE_MA_LISTE = 'myList';
// Ma liste peut ne pas être montée : son écouteur se branche après la navigation.
export const DELAI_SECOURS_PARTAGE = 350;

function emetteurParDefaut() {
  try {
    return require('react-native').DeviceEventEmitter;
  } catch {
    return null;
  }
}

function emettre(emetteur, evenement) {
  try {
    const e = emetteur || emetteurParDefaut();
    if (e && typeof e.emit === 'function') e.emit(evenement);
    return true;
  } catch {
    return false;
  }
}

/** Lien typé de chaque destination : { nom, params, evenement, differe }. */
export function lienVers(cible, maintenant = Date.now()) {
  switch (cible) {
    case 'commandes':
      return { nom: ROUTE_ACHETER, params: { segment: SEGMENT_PANIER, vue: 'commandes', n: maintenant }, evenement: EVT_OUVRIR_MES_COMMANDES, differe: false };
    case 'favoris':
      return { nom: ROUTE_ACHETER, params: undefined, evenement: EVT_OUVRIR_FAVORIS, differe: false };
    case 'partage':
      return { nom: ROUTE_MA_LISTE, params: { ouvrir: 'partage', n: maintenant }, evenement: EVT_OUVRIR_DEMANDES_PARTAGE, differe: true };
    case 'panier':
      return { nom: 'cart', params: undefined, evenement: null, differe: false };
    default:
      return null;
  }
}

/**
 * Ouvre la destination. Renvoie { ok, annuler } : `ok` faux si la navigation a
 * échoué (l'appelant affiche un message), `annuler` arrête l'évènement différé.
 */
export function ouvrirLien(navigation, cible, { emetteur, planifier = setTimeout, deplanifier = clearTimeout } = {}) {
  const lien = lienVers(cible);
  const rien = () => {};
  if (!lien || !navigation) return { ok: false, annuler: rien };
  const ok = allerA(navigation, lien.nom, lien.params);
  if (!ok || !lien.evenement) return { ok, annuler: rien };
  if (!lien.differe) {
    emettre(emetteur, lien.evenement);
    return { ok, annuler: rien };
  }
  let minuteur = null;
  try {
    minuteur = planifier(() => {
      minuteur = null;
      emettre(emetteur, lien.evenement);
    }, DELAI_SECOURS_PARTAGE);
  } catch {
    emettre(emetteur, lien.evenement);
  }
  return {
    ok,
    annuler: () => {
      if (minuteur != null) {
        try { deplanifier(minuteur); } catch {}
        minuteur = null;
      }
    },
  };
}
