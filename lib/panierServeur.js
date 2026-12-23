// Panier commun avec Pearl Streets : seul fichier qui écrit KEY_CART. Compte connecté : KEY_CART est la
// copie du panier du compte (serveur) ; chaque geste est écrit ici tout de suite, puis envoyé. Hors ligne,
// il attend dans une file. Sans compte : le panier local, comme avant. Règles : lib/panierCommun.js.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { KEY_CART, KEY_CART_OWNER, KEY_CART_FILE } from './constants';
import {
  intentions, empiler, fileValide, lignesDuCompte, etapeSuivante, corpsEnvoi, modePourAjout, lectureReponse,
  motifRefus, fusionner, aVerser, changerDeCompte, reserver, liberer, comparerAvantPaiement, cleArticle, MODES_VENDABLES,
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
 * Rend le panier écrit.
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
    if (!apres || (apres === avant && !gestes)) return avant;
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

const majEntree = (opId, champs) => enFile(async () => {
  const file = await lireFile();
  await poserFile(champs ? file.map((e) => (e.opId === opId ? { ...e, ...champs } : e)) : file.filter((e) => e.opId !== opId));
});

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

// Vide la file, intention par intention. La cible est écrite avant l'envoi : réponse perdue ou app fermée,
// la relecture dit si elle est passée, au lieu de la refaire.
async function viderFile(compte, lues) {
  let lignes = lues;
  for (;;) {
    const entree = (await lireFile()).find((e) => e.owner === compte);
    if (!entree) return lignes;
    const etape = etapeSuivante(entree, lignes);
    if (!etape.fini) {
      if (!(await memeCompte(compte))) return null;
      await majEntree(entree.opId, { depart: etape.depart, cible: etape.cible });
      const { etat, reponse } = await envoyer(entree, etape.ligne, etape.cible, lignes);
      if (etat === 'panne') return null;
      if (etat === 'ok') dire(entree, reponse, etape.cible);
      else if (reponse.reason !== 'ligne_panier_introuvable') {
        if (etape.ligne) avertir({ nom: entree.nom, shop: entree.shop, reason: reponse.reason || '' });
        else await refuser(entree, reponse.reason);
      }
      lignes = await relire();
      if (!lignes) return null;
    }
    await majEntree(entree.opId, null);
  }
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
  let vue = version;
  let lignes = await relire();
  if (lignes) lignes = await viderFile(compte, lignes);
  if (!lignes) return PANNE;
  let panier = await appliquer(compte, lignes, vue);
  if (panier === undefined) return passer(options);
  if (!panier) return PANNE;
  // Articles faits sans compte : comparés au panier du compte (déjà faits par `appliquer` : la quantité du
  // compte gagne), les absents sont versés à leur quantité, un par un.
  const restants = aVerser(panier, compte, options.reessayer === true);
  for (const it of restants) {
    if (!(await memeCompte(compte))) return PANNE;
    const { etat, reponse } = await envoyer(it, null, Math.max(1, Number(it.qty) || 1), lignes);
    if (etat === 'panne') return PANNE;
    if (etat === 'ok') dire(it, reponse, Number(it.qty) || 1);
    else await refuser(it, reponse.reason);
  }
  if (restants.length) {
    vue = version;
    lignes = await relire();
    if (!lignes) return PANNE;
    panier = await appliquer(compte, lignes, vue);
    if (!panier) return PANNE;
    prevenir();
  }
  return { ok: true, compte, lignes, panier, complet: !(await lireFile()).some((e) => e.owner === compte) };
}

/**
 * Envoie les gestes en attente, relit le panier du compte et met à jour celui de l'appareil. Ne lève jamais.
 * -> { ok, lignes, panier, complet }. `reessayer` : propose de nouveau les articles refusés.
 */
export function synchroniser(options = {}) {
  if (suivante) {
    if (options.reessayer) suivante.options.reessayer = true;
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
export function libererCommandes(enAttente) {
  return modifierPanier((p) => {
    const suite = liberer(p, enAttente);
    return suite.every((it, i) => it === p[i]) ? p : suite;
  }, { silencieux: true });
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
