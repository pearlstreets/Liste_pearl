// Toucher d'une notification de commande (push du serveur, services/pushDirect.js) :
// ouverture de l'onglet Panier (Mes commandes) puis du détail de la commande concernée.
//
// Importé tout en haut d'App.js : l'abonnement est pris AU CHARGEMENT du module,
// pour capter aussi le toucher qui LANCE l'app (même modèle que l'app livreur).
// La destination est gardée en attente, 120 s au plus, jusqu'à ce que la
// navigation soit prête et la session rechargée (isAuth vrai). Un même toucher
// n'est traité qu'une fois, même après un rechargement du JS (changement de
// langue, pliage) : le dernier traité est gardé quelques minutes en stockage.
//
// Les rappels des menus (data.source === 'menus') et le mode cuisine
// (data.cuisine === true) ne passent jamais par ici : services/menuReminders.js
// garde la main sur eux.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { analyserDonneesPush } from '../screens/accueil/liens';

export const CLE_DERNIER_TAP = 'push.dernierTap';
export const DUREE_DERNIER_TAP = 5 * 60 * 1000;
export const DUREE_DESTINATION = 120 * 1000;
export const EVENEMENT_OUVRIR = 'PUSH_OUVRIR_COMMANDE';
// Demande de partage de liste (push ou lien pearl-list://partage) : Ma Liste puis
// la fenêtre « Demandes de partage ».
export const EVENEMENT_PARTAGE = 'PUSH_OUVRIR_PARTAGE';
// Liste d'une personne à ouvrir dans Ma Liste (article confié, courses en cours) : id de son propriétaire.
export const EVENEMENT_LISTE_CONFIEE = 'PUSH_OUVRIR_LISTE_CONFIEE';
// Courses d'une liste partagée, invitation acceptée : la liste concernée (data.owner_id), sinon Ma Liste.
// Types envoyés par le serveur (UserApp/liste_presence.py et liste_invitation_views.py), id dans list_owner_id.
const TYPES_LISTE = [
  'list_presence',
  'list_courses_depart',
  'list_courses_fini',
  'list_courses_ajout',
  'list_invite_joined',
  'list_item_added',
  'list_share_accepted',
];
const ROUTE_PARTAGE = 'partage';
// Réponse de l'assistance (data.type 'assistance', data.ticket_id) : Profil, puis le chat d'aide sur ce ticket.
export const EVENEMENT_ASSISTANCE = 'PUSH_OUVRIR_ASSISTANCE';
const TYPE_ASSISTANCE = 'assistance';
const KEY_ORDER_HISTORY = 'KEY_ORDER_HISTORY';
// Onglets ouverts : commandes dans le Panier, demandes de partage dans Ma Liste.
const ONGLET_COMMANDES = 'cart';
const ONGLET_PARTAGE = 'myList';
const ONGLET_ASSISTANCE = 'profile';
const ROUTES = ['commande', 'suivi', 'plainte'];
// Lien profond (pearl-list://recette/<id>, data.url ou data.screen d'une push) : screens/accueil/liens.js.
const ROUTE_LIEN = 'lien';
// Recette demandée par un lien : gardée pour l'onglet Menus, qui peut la prendre
// (prendreRecetteAOuvrir) ; l'évènement part aussi quand Menus est déjà monté.
export const EVENEMENT_RECETTE = 'PUSH_OUVRIR_RECETTE';
// Segment de l'onglet Menus (même valeur que OUVRIR_SEGMENT de lib/menus/suivi.js).
const OUVRIR_SEGMENT_MENUS = 'MENUS_OUVRIR_SEGMENT';
const SLUG_BOUTIQUES = 'product_purchase';

let notifications; // undefined = pas encore essayé, null = indisponible
let _navRef = null;
let _connecte = false;
let _destination = null; // { route, client_order_id, external_order_id, at }
let _commandeAOuvrir = null; // { route, client_order_id, external_order_id }
let _partageAOuvrir = false;
let _partageAccepte = false;
let _ticketAOuvrir = null; // { id }
let _listeConfiee = null; // { owner, liste, at }
let _recetteAOuvrir = null;
const _vus = new Set();
const _arrets = [];

function native() {
  if (notifications !== undefined) return notifications;
  notifications = null;
  try {
    const m = require('expo-notifications');
    if (m && typeof m.addNotificationResponseReceivedListener === 'function') notifications = m;
  } catch {
    notifications = null;
  }
  return notifications;
}

function emetteur() {
  try {
    return require('react-native').DeviceEventEmitter || null;
  } catch {
    return null;
  }
}

const nonVide = (o) => !!o && typeof o === 'object' && Object.keys(o).length > 0;

/**
 * Données d'une push List : content.data, sinon iOS request.trigger.payload,
 * sinon Android request.trigger.remoteMessage.data. null pour tout le reste
 * (rappels, mode cuisine, autre app). Ne lève jamais.
 */
export function donneesPushListe(requete) {
  try {
    const content = requete && requete.content;
    const trigger = requete && requete.trigger;
    // Première source qui porte app 'liste' : content.data peut arriver réduit.
    const sources = [
      content && content.data,
      trigger && trigger.payload,
      trigger && trigger.remoteMessage && trigger.remoteMessage.data,
    ];
    const data = sources.find(
      (d) => nonVide(d) && (d.app === 'liste' || d.type === 'list_share_request' || d.type === TYPE_ASSISTANCE)
    );
    if (!data || data.source === 'menus' || data.cuisine === true) return null;
    return data;
  } catch {
    return null;
  }
}

async function dejaTraite(cle) {
  try {
    const brut = await AsyncStorage.getItem(CLE_DERNIER_TAP);
    const dernier = brut ? JSON.parse(brut) : null;
    if (dernier && dernier.cle === cle && Date.now() - dernier.at < DUREE_DERNIER_TAP) return true;
    await AsyncStorage.setItem(CLE_DERNIER_TAP, JSON.stringify({ cle, at: Date.now() }));
  } catch {
    /* stockage illisible : traité */
  }
  return false;
}

/** Réponse à une notification (écouteur ou dernière réponse au lancement). */
export async function traiterReponse(reponse) {
  try {
    const nat = native();
    const notification = reponse && reponse.notification;
    const requete = notification && notification.request;
    if (!requete) return;
    const action = reponse.actionIdentifier;
    const parDefaut = nat && nat.DEFAULT_ACTION_IDENTIFIER;
    if (parDefaut && action && action !== parDefaut) return;
    const data = donneesPushListe(requete);
    if (!data) return;
    const cle = String(data.notification_id || data.event_key || requete.identifier || '');
    if (cle) {
      // Lancement à froid : l'écouteur et la dernière réponse se recoupent.
      if (_vus.has(cle)) return;
      _vus.add(cle);
      if (await dejaTraite(cle)) return;
    }
    // Réponse traitée : oubliée par le système (jamais pour un rappel).
    try {
      if (nat && typeof nat.clearLastNotificationResponseAsync === 'function')
        Promise.resolve(nat.clearLastNotificationResponseAsync()).catch(() => {});
    } catch {
      /* sans gravité */
    }
    const versListe = TYPES_LISTE.includes(data.type);
    const proprietaire = versListe
      ? data.owner_id || data.list_owner_id
      : data.type === 'list_item_assigned' && data.list_owner_id;
    if (proprietaire) {
      _listeConfiee = { owner: String(proprietaire), liste: String(data.list_id || ''), at: Date.now() };
      const e = emetteur();
      if (e) e.emit(EVENEMENT_LISTE_CONFIEE);
    }
    const assistance = data.type === TYPE_ASSISTANCE;
    const route = assistance
      ? TYPE_ASSISTANCE
      : data.type === 'list_share_request'
        ? ROUTE_PARTAGE
        : String(data.route || '');
    // Commande et partage gardent leur chemin ; sinon data.url / data.screen ouvrent la bonne page.
    const lien = versListe
      ? { type: 'liste' }
      : assistance || route === ROUTE_PARTAGE || ROUTES.includes(route)
        ? null
        : analyserDonneesPush(data);
    _destination = {
      route: lien ? ROUTE_LIEN : route,
      lien,
      client_order_id: String(data.client_order_id || ''),
      external_order_id: String(data.external_order_id || ''),
      ...(assistance ? { ticket: String(data.ticket_id || '') } : {}),
      at: Date.now(),
    };
    consommerDestination();
  } catch {
    /* jamais bloquant */
  }
}

/** Propriétaire de la liste où un article vient d'être confié (push touchée) ; gardé 120 s, sans l'effacer. */
export function listeConfieeAOuvrir() {
  if (_listeConfiee && Date.now() - _listeConfiee.at > DUREE_DESTINATION) _listeConfiee = null;
  return _listeConfiee ? _listeConfiee.owner : null;
}
/** Liste nommée visée dans les listes de cette personne (data.list_id), '' pour sa « Ma liste ». */
export function listeNommeeAOuvrir() {
  return (listeConfieeAOuvrir() != null && _listeConfiee.liste) || '';
}
export function oublierListeConfiee() {
  _listeConfiee = null;
}

/** Liste qu'on vient de rejoindre par un lien d'invitation : Ma Liste, puis la liste de cette personne. */
export function ouvrirListeDe(owner) {
  try {
    if (owner != null && owner !== '') _listeConfiee = { owner: String(owner), at: Date.now() };
    _partageAccepte = true;
    if (_navRef && typeof _navRef.isReady === 'function' && _navRef.isReady()) _navRef.navigate(ONGLET_PARTAGE);
    emettre(EVENEMENT_LISTE_CONFIEE);
  } catch {
    /* la liste reste dans Ma Liste */
  }
}

/** Navigation de l'app (app/Racine.js), pour ouvrir le Panier ou Ma Liste. */
export function brancherNavigation(navRef) {
  _navRef = navRef || null;
}

/** Session : la destination n'est ouverte que connecté (isAuth vrai). */
export function definirConnexion(connecte) {
  _connecte = connecte === true;
}

/**
 * Ouvre la destination en attente si la navigation est prête et la session
 * chargée. Appelée par l'écouteur, onReady de la navigation, le passage à
 * isAuth vrai et le retour dans l'app. Ne lève jamais.
 */
export function consommerDestination() {
  try {
    if (!_destination) return;
    if (Date.now() - _destination.at > DUREE_DESTINATION) {
      _destination = null;
      return;
    }
    // Liens profonds : sans compte, sauf une commande (comme une push de commande).
    const l = _destination.lien;
    const sansCompte = !!l && (l.type !== 'commande' || l.sansCompte === true);
    if (
      (!_connecte && !sansCompte) ||
      !_navRef ||
      typeof _navRef.isReady !== 'function' ||
      !_navRef.isReady()
    )
      return;
    const d = _destination;
    _destination = null;
    if (d.lien) {
      executerLien(d.lien);
      return;
    }
    if (d.route === ROUTE_PARTAGE) {
      _commandeAOuvrir = null;
      _partageAOuvrir = true;
      _navRef.navigate(ONGLET_PARTAGE);
      const ep = emetteur();
      if (ep) ep.emit(EVENEMENT_PARTAGE);
      return;
    }
    if (d.route === TYPE_ASSISTANCE) {
      _commandeAOuvrir = null;
      _ticketAOuvrir = { id: d.ticket };
      _navRef.navigate(ONGLET_ASSISTANCE);
      emettre(EVENEMENT_ASSISTANCE);
      return;
    }
    // Route inconnue : l'onglet Panier seul.
    _commandeAOuvrir = ROUTES.includes(d.route)
      ? {
          route: d.route,
          client_order_id: d.client_order_id,
          external_order_id: d.external_order_id,
        }
      : null;
    _navRef.navigate(ONGLET_COMMANDES);
    const e = emetteur();
    if (e && _commandeAOuvrir) e.emit(EVENEMENT_OUVRIR);
  } catch {
    /* jamais bloquant */
  }
}

function emettre(nom, valeur) {
  const e = emetteur();
  if (e) e.emit(nom, valeur);
}

// Segment de Menus : l'onglet peut se monter juste après navigate, l'évènement repart un peu plus tard.
function segmentMenus(tab) {
  _navRef.navigate('menus');
  emettre(OUVRIR_SEGMENT_MENUS, { tab });
  setTimeout(() => {
    try {
      emettre(OUVRIR_SEGMENT_MENUS, { tab });
    } catch {
      /* sans gravité */
    }
  }, 500);
}

// Fiche d'une boutique : onglet Acheter, segment Boutiques, puis la boutique retrouvée dans le catalogue.
function ouvrirBoutique(id) {
  _navRef.navigate('acheter', { segment: 'boutiques', n: Date.now() });
  let cache;
  let ouvrir;
  try {
    cache = require('../lib/shopsCache');
    ouvrir = require('../lib/openShop').requestOpenShop;
  } catch {
    return;
  }
  const trouver = (liste) =>
    (Array.isArray(liste) ? liste : []).find((s) => s && String(s.id) === String(id));
  const deja = trouver(cache.peekShops(SLUG_BOUTIQUES));
  // Après le passage sur Boutiques (fiche ouverte par ShopsScreen, monté avec Acheter).
  if (deja) {
    setTimeout(() => ouvrir(deja), 400);
    return;
  }
  Promise.resolve(cache.loadShops(SLUG_BOUTIQUES))
    .then((liste) => {
      const s = trouver(liste);
      if (s) ouvrir(s);
    })
    .catch(() => {});
}

function executerLien(lien) {
  switch (lien.type) {
    case 'liste':
      _navRef.navigate(ONGLET_PARTAGE);
      return;
    case 'accueil':
      _navRef.navigate('accueil');
      return;
    case 'seance':
      segmentMenus('muscu');
      return;
    case 'recette':
      _recetteAOuvrir = lien.id;
      segmentMenus('discover');
      emettre(EVENEMENT_RECETTE, { id: lien.id });
      return;
    case 'boutique':
      ouvrirBoutique(lien.id);
      return;
    case 'commande':
      _commandeAOuvrir = {
        route: 'commande',
        client_order_id: lien.id,
        external_order_id: lien.sansCompte ? '' : lien.id,
      };
      _navRef.navigate(ONGLET_COMMANDES);
      emettre(EVENEMENT_OUVRIR);
      return;
    default:
  }
}

/**
 * Lien profond déjà lu (screens/accueil/liens.js) : ouvert dès que la navigation est prête.
 * opts.compte = false : une commande s'ouvre aussi sans session (carte de l'Accueil, historique
 * de l'appareil). Rend false si le lien est vide. Ne lève jamais.
 */
export function ouvrirLien(lien, opts) {
  try {
    if (!lien || typeof lien !== 'object' || !lien.type) return false;
    const sansCompte = !!opts && opts.compte === false;
    _destination = {
      route: ROUTE_LIEN,
      lien: sansCompte && lien.type === 'commande' ? { ...lien, sansCompte: true } : lien,
      client_order_id: '',
      external_order_id: '',
      at: Date.now(),
    };
    consommerDestination();
    return true;
  } catch {
    return false;
  }
}

/** Rend la recette demandée par un lien et l'oublie (onglet Menus). */
export function prendreRecetteAOuvrir() {
  const r = _recetteAOuvrir;
  _recetteAOuvrir = null;
  return r;
}

/**
 * Lien pearl-list://partage (app Pearl Streets, e-mail) : même destination
 * qu'une push de demande de partage. Ne lève jamais.
 */
export function ouvrirDemandesPartage() {
  _destination = { route: ROUTE_PARTAGE, client_order_id: '', external_order_id: '', at: Date.now() };
  consommerDestination();
}

/** Vrai une seule fois si les demandes de partage sont à ouvrir (Ma Liste). */
export function prendrePartageAOuvrir() {
  const v = _partageAOuvrir;
  _partageAOuvrir = false;
  return v;
}

/** Vrai une seule fois après une liste rejointe par un lien d'invitation (Ma Liste). */
export function prendrePartageAccepte() {
  const v = _partageAccepte;
  _partageAccepte = false;
  return v;
}

/** Ticket de la réponse de l'assistance touchée, { id } ('' : le ticket en cours), et l'oublie (Profil). */
export function prendreTicketAOuvrir() {
  const v = _ticketAOuvrir;
  _ticketAOuvrir = null;
  return v;
}

/** Rend la commande à ouvrir et l'oublie (Panier, au focus ou sur l'évènement). */
export function prendreCommandeAOuvrir() {
  const c = _commandeAOuvrir;
  _commandeAOuvrir = null;
  return c;
}

/** Déconnexion, données effacées : plus rien à ouvrir pour ce compte. */
export function oublierDestination() {
  _destination = null;
  _commandeAOuvrir = null;
  _partageAOuvrir = false;
  _partageAccepte = false;
  _ticketAOuvrir = null;
  _listeConfiee = null;
  _recetteAOuvrir = null;
}

/**
 * Commande locale visée, relue dans l'historique de l'appareil : d'abord par
 * son id local (client_order_id de la course), sinon par la commande
 * Marketplace (marketplaceOrderIds). null si introuvable (réinstallation,
 * autre téléphone).
 */
export async function trouverCommande(cible) {
  if (!cible) return null;
  let historique = [];
  try {
    const brut = await AsyncStorage.getItem(KEY_ORDER_HISTORY);
    const liste = brut ? JSON.parse(brut) : [];
    historique = Array.isArray(liste) ? liste : [];
  } catch {
    return null;
  }
  const local = String(cible.client_order_id || '');
  if (local) {
    const o = historique.find((x) => x && String(x.id) === local);
    if (o) return o;
  }
  const externe = String(cible.external_order_id || '');
  if (externe) {
    const o = historique.find(
      (x) =>
        x &&
        (Array.isArray(x.marketplaceOrderIds) ? x.marketplaceOrderIds : [])
          .map(String)
          .includes(externe)
    );
    if (o) return o;
  }
  return null;
}

function demarrer() {
  const nat = native();
  if (nat) {
    try {
      const sub = nat.addNotificationResponseReceivedListener((r) => traiterReponse(r));
      if (sub && sub.remove) _arrets.push(() => sub.remove());
    } catch {
      /* sans module natif */
    }
    try {
      Promise.resolve(nat.getLastNotificationResponseAsync())
        .then((r) => {
          if (r) traiterReponse(r);
        })
        .catch(() => {});
    } catch {
      /* sans module natif */
    }
  }
  const e = emetteur();
  if (e && typeof e.addListener === 'function') {
    try {
      const sub = e.addListener('USER_DATA_CLEARED', oublierDestination);
      if (sub && sub.remove) _arrets.push(() => sub.remove());
    } catch {
      /* sans gravité */
    }
  }
}

/** Pour les tests : remet le module à zéro et le redémarre. */
export function _resetPushToucherForTests() {
  while (_arrets.length) {
    try {
      _arrets.pop()();
    } catch {
      /* déjà retiré */
    }
  }
  notifications = undefined;
  _navRef = null;
  _connecte = false;
  _destination = null;
  _commandeAOuvrir = null;
  _partageAOuvrir = false;
  _partageAccepte = false;
  _ticketAOuvrir = null;
  _listeConfiee = null;
  _recetteAOuvrir = null;
  _vus.clear();
  demarrer();
}

try {
  demarrer();
} catch {
  /* jamais bloquant */
}
