// Panier commun avec Pearl Streets : seul fichier qui écrit KEY_CART. Compte connecté : KEY_CART est la
// copie du panier du compte (serveur) ; chaque geste est écrit ici tout de suite, puis envoyé. Hors ligne,
// il attend dans une file. Sans compte : le panier local, comme avant. Règles : lib/panierCommun.js.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { KEY_CART, KEY_CART_OWNER, KEY_CART_FILE, KEY_PENDING_PAYMENT, KEY_PAIEMENTS_SUSPENS } from './constants';
import { etatCommande } from './tunnelRetrait';
import {
  intentions, empiler, fileValide, lignesDuCompte, etapeSuivante, corpsEnvoi, modePourAjout, lectureReponse,
  motifRefus, fusionner, aVerser, changerDeCompte, reserver, liberer, comparerAvantPaiement, cleArticle, trouverLigne,
  versement, courseInchangee, poseDuRetrait, MODES_VENDABLES,
} from './panierCommun';

/** Quantité ramenée au stock ou geste refusé : { nom, qte } ou { nom, reason, shop }. L'onglet Panier l'affiche. */
export const PANIER_AVIS = 'PANIER_AVIS';

// Écritures l'une après l'autre : deux ajouts rapprochés ne partent jamais du même état (comme fileEnvois).
let chaine = Promise.resolve();
const enFile = (fn) => {
  const p = chaine.then(fn, fn);
  chaine = p.catch(() => {});
  return p;
};
// Échanges avec le serveur, l'un après l'autre aussi. Une écriture n'attend jamais le réseau.
let reseau = Promise.resolve();
const enReseau = (fn) => {
  const p = reseau.then(fn, fn);
  reseau = p.catch(() => {});
  return p;
};

let version = 0; // avance à chaque écriture que la file ne raconte pas (commande créée, annulée…)
let suivante = null; // synchronisation déjà demandée, pas encore commencée
let compteur = 0;
const nouvelId = () => `${Date.now().toString(36)}-${(compteur += 1)}`;

const services = () => ({ ...require('../services/payment'), ...require('../services/secureStorage'), ...require('../services/api') });

/** Compte connecté : une session et un identifiant, sinon null. */
export async function compteConnecte() {
  try {
    const { getTokens, getSecureItem } = services();
    const jetons = await getTokens();
    if (!jetons || !jetons.access) return null;
    const auth = JSON.parse((await getSecureItem('KEY_AUTH')) || 'null');
    return auth && auth.id != null ? String(auth.id) : null;
  } catch {
    return null;
  }
}

async function lireListe(cle) {
  const brut = await AsyncStorage.getItem(cle);
  const lu = brut ? JSON.parse(brut) : [];
  return Array.isArray(lu) ? lu : [];
}
const lireFile = async () => {
  try { return fileValide(await lireListe(KEY_CART_FILE)); } catch { return []; }
};
const poser = (panier) => AsyncStorage.setItem(KEY_CART, JSON.stringify(panier));
const poserFile = (file) => AsyncStorage.setItem(KEY_CART_FILE, JSON.stringify(file));
const prevenir = () => { try { DeviceEventEmitter.emit('CART_UPDATED'); } catch {} };
const avertir = (avis) => { try { DeviceEventEmitter.emit(PANIER_AVIS, avis); } catch {} };

// Compte à qui appartient ce qui s'écrit : le connecté, sinon celui dont le panier est affiché (session
// expirée sans déconnexion). Un autre compte : rien du précédent ne lui est versé.
async function adopter(compte) {
  const avant = await AsyncStorage.getItem(KEY_CART_OWNER);
  if (!compte || avant === compte) return compte || avant || null;
  if (avant) {
    let panier = [];
    try { panier = await lireListe(KEY_CART); } catch {}
    await poserFile([]);
    await poser(changerDeCompte(panier, compte));
  }
  await AsyncStorage.setItem(KEY_CART_OWNER, compte);
  return compte;
}

/**
 * Seule façon d'écrire le panier : `transformer(panier)` rend le nouveau panier (le même objet : rien à
 * écrire). Panier illisible : l'erreur remonte et rien n'est écrit, sauf `secours` (panier déjà affiché).
 * `silencieux` : écrit sans rien envoyer au compte. `gestes(compte)` : intentions à envoyer à la place.
 * Les deux ensemble : gestes envoyés, et une lecture du compte déjà partie est dépassée. Rend le panier écrit.
 */
export function modifierPanier(transformer, { secours, silencieux = false, gestes } = {}) {
  let envoyer = false;
  return enFile(async () => {
    const compte = await adopter(await compteConnecte());
    let avant;
    try { avant = await lireListe(KEY_CART); } catch (e) {
      if (!secours) throw e;
      avant = secours;
    }
    const apres = transformer(avant);
    if (!apres || (apres === avant && (!gestes || silencieux))) return avant;
    if (!compte) {
      await poser(apres);
      return apres;
    }
    if (silencieux) version += 1;
    const suite = silencieux || gestes ? { panier: apres, entrees: gestes ? gestes(compte) : [] } : intentions(avant, apres, compte);
    if (suite.entrees.length) {
      await poserFile(empiler(await lireFile(), suite.entrees, nouvelId));
      envoyer = true;
    }
    await poser(suite.panier);
    return suite.panier;
  }).then((panier) => {
    if (envoyer) synchroniser();
    return panier;
  });
}

// ── Synchronisation ─────────────────────────────────────────────────────────

const PANNE = { ok: false };
const appeler = async (fn) => { try { return await fn(); } catch { return null; } };
const relire = async () => lignesDuCompte(await appeler(() => services().getMyCartsApi()));
const memeCompte = async (compte) => (await compteConnecte()) === compte && (await AsyncStorage.getItem(KEY_CART_OWNER)) === compte;

const terminer = (opId) => enFile(async () => poserFile((await lireFile()).filter((e) => e.opId !== opId)));

// Envoie un article : { etat, reponse }. Mode refusé pour cette boutique : un seul autre essai, avec le sien.
async function envoyer(it, ligne, cible, lignes) {
  const poster = (mode) => appeler(() => services().addToCartApi(corpsEnvoi(it, ligne, cible, mode)));
  const mode = modePourAjout(lignes, it);
  let reponse = await poster(mode);
  if (!ligne && reponse && reponse.status !== true && reponse.reason === 'order_type_conflict') {
    const autre = lignes.find((l) => String(l.companyId) === String(it.companyId) && l.orderTypeKey && l.orderTypeKey !== mode);
    if (autre) reponse = await poster(autre.orderTypeKey);
  }
  return { etat: lectureReponse(reponse), reponse };
}

function dire(it, reponse, cible) {
  const retenue = Number(reponse && reponse.quantite_retenue);
  if (reponse && reponse.ajustee === true && Number.isFinite(retenue) && retenue < cible) avertir({ nom: it.nom || it.name || '', qte: Math.max(0, retenue) });
}

// Refus du serveur : l'article reste au panier, décoché, avec sa raison (jamais perdu sans rien dire).
const refuser = (it, reason) => enFile(async () => {
  const panier = await lireListe(KEY_CART);
  await poser(panier.map((x) => (x && x.cartId == null && x.commande == null && cleArticle(x) === cleArticle(it)
    ? { ...x, bloque: motifRefus(reason), refuse: true } : x)));
});

// Prochaine intention, étape calculée et cible écrite d'un seul tenant : un geste fait ensuite ne peut plus
// s'y fondre, il prend sa propre place dans la file. {} : file vide ; null : le compte a changé.
const preparerEnvoi = (compte, lignes) => enFile(async () => {
  if (!(await memeCompte(compte))) return null;
  const file = await lireFile();
  const entree = file.find((e) => e.owner === compte);
  if (!entree) return {};
  const etape = etapeSuivante(entree, lignes);
  await poserFile(etape.fini ? file.filter((e) => e !== entree)
    : file.map((e) => (e === entree ? { ...e, depart: etape.depart, cible: etape.cible } : e)));
  return { entree, etape };
});

// Vide la file, intention par intention. La cible est écrite avant l'envoi : réponse perdue ou app fermée,
// la relecture dit si elle est passée, au lieu de la refaire.
async function viderFile(compte, lues) {
  let lignes = lues;
  for (;;) {
    const envoi = await preparerEnvoi(compte, lignes);
    if (!envoi) return null;
    const { entree, etape } = envoi;
    if (!entree) return lignes;
    if (!etape.fini) {
      const { etat, reponse } = await envoyer(entree, etape.ligne, etape.cible, lignes);
      if (etat === 'panne') return null;
      if (etat === 'ok') dire(entree, reponse, etape.cible);
      else if (reponse.reason !== 'ligne_panier_introuvable') {
        if (etape.ligne) avertir({ nom: entree.nom, shop: entree.shop, reason: reponse.reason || '' });
        else await refuser(entree, reponse.reason);
      }
      lignes = await relire();
      if (!lignes) return null;
      await terminer(entree.opId);
    }
  }
}

// Prochain article fait sans compte, relu dans le panier au moment de partir (retiré ou changé entre-temps
// compris) : suivi par le compte et mis dans la file, comme un ajout. false : plus rien à verser ; null : le
// compte a changé. `faits` : articles déjà proposés pendant ce passage.
const verserSuivant = (compte, lignes, reessayer, faits) => enFile(async () => {
  if (!(await memeCompte(compte))) return null;
  const panier = await lireListe(KEY_CART);
  const it = aVerser(panier, compte, reessayer).find((x) => !faits.has(cleArticle(x)) && !trouverLigne(lignes, x));
  if (!it) return false;
  faits.add(cleArticle(it));
  const { article, entree } = versement(it, compte);
  await poserFile(empiler(await lireFile(), [entree], nouvelId));
  await poser(panier.map((x) => (x === it ? article : x)));
  return true;
});

// Commandes annulées ou disparues sur le serveur : leurs articles reviennent au panier du compte. Un débit
// tenté reste en suspens tant que sa commande n'est pas dite annulée (lib/tunnelRetrait.js).
async function rendreAnnulees() {
  const ids = [...new Set((await lireListe(KEY_CART)).filter((it) => it && it.commande != null).map((it) => String(it.commande)))];
  if (!ids.length) return;
  const lireJson = async (cle) => JSON.parse((await AsyncStorage.getItem(cle)) || 'null');
  const { orders } = (await appeler(() => lireJson(KEY_PENDING_PAYMENT))) || {};
  const suspens = await appeler(() => lireJson(KEY_PAIEMENTS_SUSPENS));
  const tentees = [orders, suspens].flatMap((l) => (Array.isArray(l) ? l : [])).filter((o) => o && o.tentative).map((o) => String(o.orderId));
  const etats = await Promise.all(ids.map(async (id) => etatCommande(await appeler(() => require('../services/orders').getDetailCommandeServeur(id)))));
  const finies = ids.filter((id, i) => etats[i] === 'annulee' || (etats[i] === 'disparue' && !tentees.includes(id)));
  if (finies.length) await rendreLignes((p) => p.filter((it) => it && it.commande != null && !finies.includes(String(it.commande))).map((it) => it.commande));
}

const appliquer = (compte, lignes, vue) => enFile(async () => {
  if (!(await memeCompte(compte))) return null;
  if (vue !== version) return undefined; // une commande vient de changer le panier : cette lecture est dépassée
  const avant = await lireListe(KEY_CART);
  const apres = fusionner(avant, lignes, await lireFile(), compte);
  if (JSON.stringify(apres) !== JSON.stringify(avant)) {
    await poser(apres);
    prevenir();
  }
  return apres;
});

async function passer(options = {}) {
  const compte = await compteConnecte();
  if (!compte) return PANNE;
  await enFile(() => adopter(compte));
  if (options.reessayer || options.commandes) await rendreAnnulees();
  const vue = version;
  let lignes = await relire();
  if (lignes) lignes = await viderFile(compte, lignes);
  if (!lignes) return PANNE;
  let panier = await appliquer(compte, lignes, vue);
  if (panier === undefined) return passer(options);
  if (!panier) return PANNE;
  // Articles faits sans compte : comparés au panier du compte (déjà fait par `appliquer` : la quantité du
  // compte gagne), les absents sont versés à leur quantité, un par un.
  const faits = new Set();
  for (;;) {
    const verse = await verserSuivant(compte, lignes, options.reessayer === true, faits);
    if (verse === null) return PANNE;
    if (!verse) break;
    lignes = await viderFile(compte, lignes);
    if (!lignes) return PANNE;
  }
  if (faits.size) {
    panier = await appliquer(compte, lignes, vue);
    if (panier === undefined) return passer(options);
    if (!panier) return PANNE;
    prevenir();
  }
  return { ok: true, compte, lignes, panier, complet: !(await lireFile()).some((e) => e.owner === compte) };
}

/**
 * Envoie les gestes en attente, relit le panier du compte et met à jour celui de l'appareil. Ne lève jamais.
 * -> { ok, lignes, panier, complet }. `reessayer` : propose de nouveau les articles refusés. `commandes` (compris
 * dans `reessayer`) : relit aussi les commandes en attente, une commande annulée rend ses articles.
 */
export function synchroniser(options = {}) {
  if (suivante) {
    if (options.reessayer) suivante.options.reessayer = true;
    if (options.commandes) suivante.options.commandes = true;
    return suivante.promesse;
  }
  const demande = { options: { ...options } };
  suivante = demande;
  demande.promesse = enReseau(() => {
    suivante = null;
    return passer(demande.options);
  }).catch(() => PANNE);
  return demande.promesse;
}

/** Réseau revenu : seulement s'il y a un compte. Rend la fonction qui arrête l'écoute. */
export function suivreReseau() {
  const { ecouterReseau } = require('./natif/reseau');
  let premier = true;
  return ecouterReseau((connecte) => {
    if (connecte && !premier) synchroniser();
    premier = false;
  });
}

// ── Commande ────────────────────────────────────────────────────────────────

/** Rien d'autre ne parle au panier du compte pendant `fn` (création des commandes). */
export const seulAuServeur = (fn) => enReseau(fn);

/**
 * Avant de payer : envoie la file, relit le panier du compte et le compare aux articles cochés à l'écran.
 * -> { ok: true, articles } avec leur ligne du compte, sinon { ok: false, cause: 'reseau' | 'change' }.
 */
export async function verifierAvantPaiement(affiches) {
  const s = await synchroniser();
  if (!s.ok || !s.complet) return { ok: false, cause: 'reseau' };
  const { ecart, articles } = comparerAvantPaiement(affiches, s.lignes);
  return ecart ? { ok: false, cause: 'change' } : { ok: true, articles };
}

/**
 * Course déjà créée, avant de rouvrir son paiement : `vues` = ses lignes (lignesVues) face au panier relu.
 * -> { ok: true } ou { ok: false, cause: 'reseau' | 'change' }.
 */
export async function verifierCourse(vues) {
  const s = await synchroniser();
  if (!s.ok || !s.complet) return { ok: false, cause: 'reseau' };
  return courseInchangee(vues, s.lignes) ? { ok: true } : { ok: false, cause: 'change' };
}

// D'autres lignes de la vitrine restent au panier : un véhicule drive déjà enregistré y serait copié sur la
// commande, et seul update-meta l'enlève. -> 'libre' | 'drive' | 'panne'.
async function vehiculeRestant({ companyId, storeId, categoryId }) {
  const r = await appeler(() => services().getCompanyCartApi(companyId, categoryId));
  if (!r || r.status !== true) return 'panne';
  const autreVitrine = storeId != null && r.store_id != null && String(r.store_id) !== String(storeId);
  return r.drive || autreVitrine ? 'drive' : 'libre';
}

/**
 * Retrait : jour et créneau (`meta` = { date, time_slots, time }) posés avant order/create, sans jamais changer
 * une ligne que la personne n'achète pas (poseDuRetrait). Tout est jugé avant la première écriture ; le mode,
 * lui, est fixé par order/create sur les seules lignes commandées. `entier(companyId, storeId)` : update-meta.
 * -> { ok: true } ou { ok: false, cause: 'reseau' | 'change' | 'retrait' | 'autres' | 'drive', article } ou
 * { ok: false, refus, ctx } (raison du serveur). Dans `seulAuServeur`.
 */
export async function poserRetrait(articles, meta, { drive = false, entier }) {
  const lignes = await relire();
  if (!lignes) return { ok: false, cause: 'reseau' };
  // Quantité ou article changé ailleurs depuis la vérification : l'écriture l'écraserait.
  if (comparerAvantPaiement(articles, lignes, { modeChange: true }).ecart) return { ok: false, cause: 'change' };
  const vitrines = articles.filter((x, i) => articles.findIndex((y) => String(y.companyId) === String(x.companyId) && String(y.storeId) === String(x.storeId)) === i);
  const poses = vitrines.map((v) => ({ v, pose: poseDuRetrait(lignes, articles, v, drive) }));
  const bloquee = poses.find((p) => p.pose === 'drive' || p.pose === 'autres');
  if (bloquee) return { ok: false, cause: bloquee.pose, article: bloquee.v };
  const siennes = (v) => articles.filter((it) => String(it.companyId) === String(v.companyId) && String(it.storeId) === String(v.storeId));
  for (const { v } of poses.filter((p) => p.pose === 'lignes')) {
    for (const it of siennes(v).filter((x, i, l) => l.findIndex((y) => String(y.categoryId) === String(x.categoryId)) === i)) {
      const reste = await vehiculeRestant(it);
      if (reste !== 'libre') return { ok: false, cause: reste === 'panne' ? 'reseau' : 'autres', article: it };
    }
  }
  for (const { v, pose } of poses) {
    if (pose === 'entier') await entier(v.companyId, v.storeId);
    else {
      for (const it of siennes(v)) {
        const reponse = await appeler(() => services().addToCartApi({ ...corpsEnvoi(it, it, it.qty), ...meta }));
        const etat = lectureReponse(reponse);
        if (etat === 'panne') return { ok: false, cause: 'reseau' };
        if (etat === 'refus' && reponse.reason === 'order_type_conflict') {
          // Aucune voisine en cause sur le panier relu : c'est le retrait de cet article qui vient de fermer.
          const encore = await relire();
          return encore ? { ok: false, cause: poseDuRetrait(encore, articles, v, drive) === 'lignes' ? 'retrait' : 'autres', article: it } : { ok: false, cause: 'reseau' };
        }
        if (etat === 'refus' && reponse.reason === 'ligne_panier_introuvable') {
          // Ligne toujours là : son retrait vient de fermer. Sinon elle est partie d'un autre appareil.
          const encore = await relire();
          return encore ? { ok: false, cause: trouverLigne(encore, it) ? 'retrait' : 'change', article: it } : { ok: false, cause: 'reseau' };
        }
        if (etat === 'refus') return { ok: false, refus: reponse, ctx: { boutique: it.shop, article: it } };
      }
    }
  }
  return { ok: true };
}

/** Mode et créneau posés sur le compte : le prix relu doit rester celui affiché. Dans `seulAuServeur`. */
export async function reverifierPrix(articles) {
  const lignes = await relire();
  if (!lignes) return { ok: false, cause: 'reseau' };
  const { ecart, articles: suite } = comparerAvantPaiement(articles, lignes, { modeChange: true });
  if (ecart) return { ok: false, cause: 'change' };
  const ferme = suite.find((it) => it.orderTypeKey !== MODES_VENDABLES[0]);
  return ferme ? { ok: false, cause: 'retrait', article: ferme } : { ok: true, articles: suite };
}

/** Juste avant order/create : réponse perdue, ces articles ne disparaîtront pas de l'écran. Effacé à la relecture. */
export function annoncerCommande(cartIds) {
  const ids = new Set(cartIds.map(String));
  return modifierPanier((p) => p.map((it) => (it && it.cartId != null && ids.has(String(it.cartId)) ? { ...it, enCommande: true } : it)), { silencieux: true });
}
/** Commande créée : le serveur vient de retirer ces lignes, l'écran les garde jusqu'au paiement. */
export const reserverPourCommande = (cartIds, orderId) => modifierPanier((p) => reserver(p, cartIds, orderId), { silencieux: true });

/** Rend au panier les lignes des commandes qui ne sont plus en attente. `enAttente` : n° de commande encore payables. */
export const libererCommandes = (enAttente) => rendreLignes(() => enAttente);

// `encorePayables(panier)` : n° des commandes qui gardent leurs lignes.
function rendreLignes(encorePayables) {
  let avant;
  let apres;
  return modifierPanier((p) => {
    avant = p;
    apres = liberer(p, encorePayables(p));
    return apres;
  }, { silencieux: true, gestes: (compte) => intentions(avant, apres, compte).entrees });
}

/**
 * Course payée : le serveur ne touche pas au panier. Chaque ligne perd les quantités payées (`lignes` =
 * [{ cartId, qty }]), même si elle a grandi entre-temps ; l'envoi attend dans la file si le réseau manque.
 */
export function retirerPayees(transformer, lignes, orderId, options = {}) {
  return modifierPanier(transformer, {
    ...options,
    gestes: (compte) => lignes.map((l) => ({
      owner: compte, opId: `course-${orderId}-${l.cartId}`, type: 'qte', cartId: l.cartId, productId: l.productId, companyId: l.companyId, delta: -l.qty,
    })),
  });
}
