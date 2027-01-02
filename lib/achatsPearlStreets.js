// Achats faits avec le même compte sur le site ou l'app Pearl Streets : l'article correspondant de MES listes se
// coche seul. Une lecture des commandes au plus toutes les 3 minutes, jamais d'erreur vers l'écran. Les commandes
// passées dans Pearl List sont écartées : lib/cocherAchats.js les a déjà traitées. En cas de doute, rien n'est coché.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { annuleeAuServeur } from './annulation';
import { EVENEMENT_CHANGEMENT_COMPTE, KEY_BASCULE, KEY_PROPRIETAIRE } from './changementCompte';
import { annoncerListes, modifierMaListe } from './cocherAchats';
import { KEY_ORDER_HISTORY } from './constants';
import { nomComparable } from './fusionListe';
import { KEY_LISTS } from './listesCompte';
import { DEFAULT_LIST_ID } from './listStore';
import { scoreMatch, SEUIL_SUR, norm, racine } from './matchProduct';
import { lireConnexion } from './natif/reseau';

// Préfixe SG_ITEMS__ : suit le compte (lib/changementCompte.js) et s'efface à la déconnexion.
export const CLE_ACHATS = 'SG_ITEMS__ACHATS_PS';
export const DELAI_PASSAGES_MS = 3 * 60 * 1000;
// Commande toute neuve : laissée le temps que l'historique de Pearl List la connaisse si elle vient d'ici.
export const AGE_MIN_MS = 45 * 1000;

const NON_PAYEES = ['', 'awaiting payment', 'created', 'pending', 'on hold'];
const ECHOUEES = ['rejected', 'failed', 'payment failed', 'expired', 'partially refunded'];
// Rayon des boutiques où l'on fait ses courses ; restaurants, soins, activités et billets jamais comparés.
const RAYON_COURSES = 'product_purchase';

// Même premier mot, autre chose (« Lait corporel », « Eau micellaire », « Lait concentré ») : jamais coché si
// l'article de la liste ne le dit pas lui-même.
const AUTRE_USAGE = new Set((
  'corporel corporelle corps visage main pied cheveu capillaire hydratant hydratante nourrissant nourrissante peau ' +
  'micellaire demaquillant demaquillante nettoyant nettoyante solaire bronzant douche bain massage essentiel ' +
  'essentielle moteur karite rasage rasoir ongle levre soin beaute bebe infantile chien chat animal chiot chaton ' +
  'jouet deco decoratif decorative poster affiche figurine peluche bijou collier bracelet porte moule livre tissu ' +
  'coton cuir bois metal plastique ceramique porcelaine verre oxygenee concentre poudre vegetal vegetale modeler fimo javel'
).split(' '));
const AUTRES_ALIMENTS = ['fromage blanc', 'citron vert', 'chou fleur', 'patate douce', 'pain epice', 'chou rave', 'creme brulee'];

const mots = (s) => norm(s).replace(/œ/g, 'oe').split(/[^a-z0-9]+/).filter(Boolean);
const aPlat = (s) => mots(s).filter((m) => m !== 'd' && m !== 'de').map(racine).join(' ');
// Nom sans contenance ni parenthèses : « Milk 1L » = « Milk ».
const nomNu = (s) => nomComparable(String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\b\d+([.,]\d+)?\s*(x|kg|g|mg|l|cl|ml|pcs?)?\b/gi, ' ').replace(/[,;:]/g, ' '));

/** 0 si le produit acheté n'est pas sûrement cet article ; sinon 70 à 101 (101 = même nom). Pure. */
export function scoreAchat(article, nomProduit, langue = 'fr') {
  const noms = [article && article.name, ...(article && article.matchFor === article.name && Array.isArray(article.matchNames) ? article.matchNames : [])]
    .filter((n) => typeof n === 'string' && n.trim());
  const achete = nomNu(nomProduit);
  if (!achete) return 0;
  if (noms.some((n) => nomNu(n) === achete)) return 101;
  // Hors du français, l'ordre des mots trompe le score (« Milk chocolate ») : même nom seulement.
  if (!String(langue || '').toLowerCase().startsWith('fr')) return 0;
  const duProduit = mots(nomProduit);
  const plat = ` ${aPlat(nomProduit)} `;
  let mieux = 0;
  for (const n of noms) {
    const ici = new Set(mots(n).map(racine));
    if (duProduit.some((m) => (AUTRE_USAGE.has(m) || AUTRE_USAGE.has(racine(m))) && !ici.has(racine(m)))) continue;
    if (AUTRES_ALIMENTS.some((a) => plat.includes(` ${a} `) && !` ${aPlat(n)} `.includes(` ${a} `))) continue;
    const s = scoreMatch(n, nomProduit);
    if (s >= SEUIL_SUR && s > mieux) mieux = s;
  }
  return mieux;
}

/** Heure (ms) où l'article est entré dans la liste, lue dans son id ; null si l'id ne la porte pas. */
export function dateAjout(it) {
  const m = /^(1\d{12})/.exec(String((it && it.id) || ''));
  return m ? Number(m[1]) : null;
}

/** Articles cochés par ces lignes de commande ({ nom }) : un au plus par ligne. Même tableau si aucun. Pure. */
export function cocherLignes(items, lignes, dateCommande, langue, maintenant = Date.now()) {
  const pris = new Map(); // indice -> article coché
  for (const nom of lignes) {
    let choix = -1;
    let mieux = 0;
    items.forEach((it, i) => {
      if (!it || it.crossed || pris.has(i)) return;
      const ajout = dateAjout(it);
      // Ajouté, ou remis à acheter, après la commande (ou on ne sait pas quand) : ce n'est pas cet achat.
      if (ajout === null || ajout >= dateCommande || Number(it.crossedAt || 0) >= dateCommande) return;
      const s = scoreAchat(it, nom, langue);
      if (s > mieux) { mieux = s; choix = i; }
    });
    if (choix >= 0) pris.set(choix, { ...items[choix], crossed: true, selected: false, crossedAt: maintenant });
  }
  return pris.size ? items.map((it, i) => pris.get(i) || it) : items;
}

const statut = (o) => String(o.raw_status || o.status || '').toLowerCase().replace(/[_-]+/g, ' ').trim();

/** 'attente' (pas encore payée ou toute neuve), 'non' (rien à cocher, définitif) ou 'oui'. Pure. */
export function trierCommande(o, { debut, dIci, maintenant }) {
  const date = Date.parse(o.created_at);
  if (!Number.isFinite(date) || date < debut) return 'non';
  if (o.course_liste || dIci.has(String(o.order_id)) || o.category_slug !== RAYON_COURSES) return 'non';
  const s = statut(o);
  // Remboursée en partie : on ne sait pas quels articles restent.
  if (annuleeAuServeur(o) || o.is_partially_refunded || ECHOUEES.includes(s) || s.startsWith('cancel')) return 'non';
  if (NON_PAYEES.includes(s) || maintenant - date < AGE_MIN_MS) return 'attente';
  return 'oui';
}

let dernier = 0;
let enCours = null;
let generation = 0;
let abonne = false;
export function oublierPassages() {
  generation += 1;
  dernier = 0;
  enCours = null;
}
function abonner() {
  if (abonne) return;
  abonne = true;
  DeviceEventEmitter.addListener('USER_DATA_CLEARED', oublierPassages);
  DeviceEventEmitter.addListener(EVENEMENT_CHANGEMENT_COMPTE, oublierPassages);
}

async function lireJson(cle) {
  try { return JSON.parse((await AsyncStorage.getItem(cle)) || 'null'); } catch { return null; }
}
async function lireEtat() {
  const e = await lireJson(CLE_ACHATS);
  return e && typeof e === 'object' && Number(e.debut) > 0
    ? { debut: Number(e.debut), vus: Array.isArray(e.vus) ? e.vus : [], coches: Array.isArray(e.coches) ? e.coches : [] }
    : null;
}
const ecrireEtat = (e) => AsyncStorage.setItem(CLE_ACHATS, JSON.stringify(e));

/** Articles cochés par ces achats et pas encore vus : [{ listId, at, article (avant la coche) }]. Ne lève jamais. */
export async function lireCochesAchats() {
  try { return ((await lireEtat()) || {}).coches || []; } catch { return []; }
}

async function mesListes() {
  const reg = await lireJson(KEY_LISTS);
  const miennes = (Array.isArray(reg) ? reg : [])
    .filter((l) => l && l.id && l.shared !== true && l.readOnly !== true && l.share_id == null && l.shareId == null)
    .map((l) => String(l.id));
  return [...new Set([DEFAULT_LIST_ID, ...miennes])];
}

// Commandes payées dans Pearl List sur cet appareil (une copie venue du serveur ne dit pas d'où elle vient).
async function commandesDIci() {
  const h = await lireJson(KEY_ORDER_HISTORY);
  return new Set((Array.isArray(h) ? h : []).filter((o) => o && !o.depuisServeur)
    .flatMap((o) => (Array.isArray(o.marketplaceOrderIds) ? o.marketplaceOrderIds : [])).map(String));
}

async function passer({ langue, avantEcriture }) {
  const g = generation;
  const proprietaire = await AsyncStorage.getItem(KEY_PROPRIETAIRE);
  // Autre compte ou déconnexion pendant la lecture : plus rien n'est écrit.
  const memeCompte = async () => g === generation && !(await AsyncStorage.getItem(KEY_BASCULE))
    && (await AsyncStorage.getItem(KEY_PROPRIETAIRE)) === proprietaire && g === generation;
  const { getTokens } = require('../services/api');
  if (!(await getTokens())?.access) return null;
  let etat = await lireEtat();
  if (!etat) {
    // Premier passage de ce compte : repère posé, rien d'antérieur ne sera coché.
    if (await memeCompte()) await ecrireEtat({ debut: Date.now(), vus: [], coches: [] });
    return null;
  }
  if (!(await lireConnexion())) { dernier = 0; return null; }
  const lu = await require('../services/orders').getMarketplaceOrdersCompte();
  if (!lu || !(await memeCompte())) return null;
  const maintenant = Date.now();
  const vus = new Set(etat.vus.map(String));
  const dIci = await commandesDIci();
  const finies = [];
  const aCocher = [];
  let bientot = false;
  for (const o of lu.commandes) {
    if (!o || o.order_id == null || vus.has(String(o.order_id))) continue;
    const tri = trierCommande(o, { debut: etat.debut, dIci, maintenant });
    if (tri === 'attente') { bientot = bientot || !NON_PAYEES.includes(statut(o)); continue; }
    // Antérieure au repère : écartée par sa date, inutile de la noter.
    if (!(Date.parse(o.created_at) < etat.debut)) finies.push(String(o.order_id));
    if (tri !== 'oui') continue;
    const lignes = (Array.isArray(o.products) ? o.products : []).filter((p) => p && p.product_name && !p.indisponible).map((p) => String(p.product_name));
    if (lignes.length) aCocher.push({ lignes, date: Date.parse(o.created_at) });
  }
  if (!finies.length) return { nouvelles: 0, bientot };
  const coches = [];
  const touchees = [];
  if (aCocher.length) {
    try { if (avantEcriture) await avantEcriture(); } catch { /* la liste stockée suffit */ }
    for (const listId of await mesListes()) {
      if (!(await memeCompte())) return null;
      try {
        const r = await modifierMaListe(listId, (items) => aCocher.reduce((l, c) => cocherLignes(l, c.lignes, c.date, langue, maintenant), items));
        if (!r) continue;
        // Tout de suite : l'écran ne réécrit pas sa liste d'avant la coche.
        touchees.push(listId);
        DeviceEventEmitter.emit('LISTS_UPDATED');
        r.avant.forEach((article, i) => { if (article !== r.suite[i]) coches.push({ listId, at: maintenant, article }); });
      } catch { /* liste illisible : rien n'y est écrit */ }
    }
  }
  if (!(await memeCompte())) return null;
  // Relu : la carte a pu être fermée pendant la lecture du serveur.
  etat = (await lireEtat()) || etat;
  await ecrireEtat({ debut: etat.debut, vus: [...etat.vus, ...finies].slice(-500), coches: [...etat.coches, ...coches].slice(-100) });
  annoncerListes(touchees); // le compte, une fois tout écrit
  return { nouvelles: coches.length, bientot };
}

/**
 * Coche dans mes listes ce qui vient d'être acheté sur Pearl Streets. `avantEcriture` : écrit la saisie en attente.
 * -> { nouvelles, bientot } (bientot : commande trop récente, à relire dans une minute), ou null. Ne lève jamais.
 */
export function cocherAchatsPearl({ langue = 'fr', avantEcriture = null, force = false } = {}) {
  abonner();
  if (enCours) return enCours;
  const ecoule = Date.now() - dernier;
  if (!force && ecoule >= 0 && ecoule < DELAI_PASSAGES_MS) return Promise.resolve(null);
  dernier = Date.now();
  const p = passer({ langue, avantEcriture }).catch(() => null).finally(() => { if (enCours === p) enCours = null; });
  enCours = p;
  return p;
}

/** Carte fermée : les articles restent cochés. Ne lève jamais. */
export async function oublierCochesAchats() {
  try {
    const etat = await lireEtat();
    if (etat && etat.coches.length) await ecrireEtat({ ...etat, coches: [] });
  } catch { /* la carte reviendra */ }
}

/** « Annuler » : remet à acheter exactement ces articles, sauf ceux changés depuis. Ne lève jamais. */
export async function annulerCochesAchats(avantEcriture) {
  try {
    const coches = await lireCochesAchats();
    if (!coches.length) return;
    try { if (avantEcriture) await avantEcriture(); } catch { /* la liste stockée suffit */ }
    const maintenant = Date.now();
    const touchees = [];
    for (const listId of new Set(coches.map((c) => c.listId))) {
      const ids = new Map(coches.filter((c) => c.listId === listId && c.article).map((c) => [String(c.article.id), c]));
      const r = await modifierMaListe(listId, (items) => {
        let change = false;
        const suite = items.map((it) => {
          const c = ids.get(String(it.id));
          // Date plus ancienne : même article coché d'abord par un autre appareil (synchro). Plus récente : recoché à la main.
          if (!c || !it.crossed || it.crossedAt > c.at) return it;
          change = true;
          // Heure du geste : un autre appareil ne recoche pas l'article à la synchro.
          return { ...it, crossed: false, selected: c.article.selected !== false, crossedAt: maintenant };
        });
        return change ? suite : items;
      });
      if (!r) continue;
      touchees.push(listId);
      DeviceEventEmitter.emit('LISTS_UPDATED');
    }
    await oublierCochesAchats();
    annoncerListes(touchees);
  } catch { /* la carte reste, « Annuler » peut être repris */ }
}
