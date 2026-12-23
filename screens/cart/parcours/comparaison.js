// « Comparer ce panier » : les articles cochés, cherchés dans les autres boutiques. Fonctions pures.
// À articles égaux seulement : le total d'une boutique n'est comparé qu'aux mêmes articles du panier.
// Jamais de prix, de frais ni de mode inventé.
import { matchProductsScored, norm, SEUIL_SUR } from '../../../lib/matchProduct';
import { cleVariante, optionDOffice, varianteDeLOption } from '../../../lib/variantes';
import { ajouterAuPanier, positionArticle, ligneARemettre } from '../../../lib/panier';
import { avecProvenance } from '../../../lib/provenanceAchat';
import { distanceKm, horsZone } from '../../../lib/shopsCache';
import { lireContenance, restrictionsModes } from './logique';

export const MAX_OFFRES = 3;
export const MAX_CANDIDATES = 8;
const ECART_FORMAT = 0.1;

const arrondi = (n) => Math.round(n * 100) / 100;
const quantite = (it) => Math.max(1, Number(it && it.qty) || 1);
const texte = (v) => (typeof v === 'string' ? v : '');

export const cleArticle = (it) => [it.companyId, it.productId, cleVariante(it.variant)].join('|');

// Option qui ne change pas l'article : libellé neutre (« Modèle unique ») ou contenance (« Bouteille 75 cl »),
// comparée comme un format. Une taille ou une couleur (« 38 », « Noir ») n'est jamais échangée.
const NEUTRES = ['modele unique', 'taille unique', 'exemplaire', 'default title'];
const titreOption = (o) => texte(o && o.title).trim();
const optionSansChoix = (o) => {
  const titre = titreOption(o);
  return NEUTRES.includes(titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()) || !!lireContenance(titre);
};
const varianteSimple = (v) => !cleVariante(v) || optionSansChoix(v);

/** Ligne qui peut changer de boutique : vraie fiche simple de vente de produits, hors commande en cours. */
export const comparable = (it) => !!it && it.productId != null && it.companyId != null && !!texte(it.name).trim()
  && (it.category || 'product_purchase') === 'product_purchase' && Number(it.price) > 0
  && it.commande == null && !it.enCommande && !it.composition && !it.bloque && varianteSimple(it.variant);

/** Articles cochés à comparer : [{ cle, ligne, noms, contenance, simple }]. */
export function articlesAComparer(panier, selection) {
  return (Array.isArray(panier) ? panier : []).filter((it, i) => it && selection && selection[i]).map((it) => ({
    cle: cleArticle(it),
    ligne: it,
    simple: comparable(it),
    // Nom de la fiche, puis nom écrit dans la liste de courses quand l'article en vient.
    noms: [...new Set([texte(it.name), ...(Array.isArray(it.achat) ? it.achat : []).map((a) => texte(a && a.nom))].filter((n) => n.trim()))],
    contenance: lireContenance(titreOption(it.variant), it.name, it.detail),
  }));
}

/** Formats connus des deux côtés : même unité et 10 % d'écart au plus. Un format inconnu ne refuse rien. */
export function formatsProches(a, b) {
  if (!a || !b) return true;
  return a.unite === b.unite && Math.abs(a.quantite - b.quantite) <= Math.max(a.quantite, b.quantite) * ECART_FORMAT;
}

// Option prise d'office (la seule de la fiche, non épuisée), null pour un produit simple.
const optionSeule = (p) => optionDOffice(p.options && p.options.options);
// Achetable tel quel : options lues (absentes = inconnues, la boutique pourrait refuser l'article) et rien à choisir.
const achetable = (p) => !!p && p.id != null && !!p.name && Number(p.price) > 0 && !p.surPlaceSeul && !p.venteFermee
  && !!p.options && Array.isArray(p.options.options) && (!p.options.options.length || optionSansChoix(optionSeule(p)));

// Même titre, à la casse, aux accents et à la ponctuation près : c'est le même article, même si le moteur (fait pour
// les noms courts d'une liste) ne reconnaît pas une marque en capitales en tête.
const cleTitre = (n) => norm(n).replace(/[\s.,;:'’"()\-–/]+/g, '');

/** Meilleur équivalent d'un article dans une boutique (score, puis prix le plus bas), ou null. */
export function equivalent(article, produits) {
  if (!article || !article.simple) return null;
  const titres = new Set(article.noms.map(cleTitre).filter(Boolean));
  const memes = (Array.isArray(produits) ? produits : []).filter((p) => p && titres.has(cleTitre(p.name)));
  const proches = [...memes.map((product) => ({ product, score: 100 })), ...matchProductsScored(article.noms, produits, SEUIL_SUR)]
    .filter(({ product: p }) => achetable(p) && formatsProches(article.contenance, lireContenance(titreOption(optionSeule(p)), p.name, p.description)));
  let choix = null;
  proches.forEach((x) => {
    if (!choix || x.score > choix.score || (x.score === choix.score && Number(x.product.price) < Number(choix.product.price))) choix = x;
  });
  return choix ? choix.product : null;
}

/** Équivalents trouvés dans une boutique : { id, nom, trouves: { [cle article]: produit } }, null si rien. */
export function chercherDansBoutique(boutique, articles) {
  if (!boutique || boutique.id == null || !Array.isArray(boutique.products)) return null;
  const trouves = {};
  articles.forEach((a) => {
    if (!a.simple || String(a.ligne.companyId) === String(boutique.id)) return;
    const p = equivalent(a, boutique.products);
    if (p) trouves[a.cle] = p;
  });
  return Object.keys(trouves).length ? { id: boutique.id, nom: boutique.name || '', trouves } : null;
}

const position = (panier, companyId, productId) => panier.findIndex((it) => it && it.commande == null
  && String(it.companyId) === String(companyId) && String(it.productId) === String(productId) && varianteSimple(it.variant));

/** Stock de l'option prise d'office : null = non suivi. */
const stockDe = (p) => { const o = optionSeule(p); return o && o.stock != null ? o.stock : null; };

/** La ligne déjà au panier peut-elle recevoir `qty` de plus ? Jamais au-delà du stock, ni sur un article refusé. */
const recoit = (ligne, qty) => !ligne.bloque && !ligne.enCommande && (ligne.maxQty == null || quantite(ligne) + qty <= Number(ligne.maxQty));

/**
 * Équivalents déjà au panier qui ne peuvent rien recevoir : décochés (mis de côté par le client), refusés ou au
 * maximum du stock. Rend (companyId, productId, qty) => vrai s'il faut laisser l'article où il est.
 */
export const occupes = (panier, selection) => (companyId, productId, qty) => {
  const i = position(panier || [], companyId, productId);
  return i >= 0 && (!(selection && selection[i]) || !recoit(panier[i], qty));
};

/**
 * Offre d'une boutique pour les articles cochés du moment (quantités comprises), ou null.
 * `ici` et `labas` portent sur les mêmes articles ; un article déjà chez elle garde son prix.
 */
export function chiffrer(resultat, articles, occupe = () => false) {
  if (!resultat) return null;
  let ici = 0;
  let labas = 0;
  let changes = 0;
  let trouves = 0;
  const lignes = articles.map((a) => {
    const deja = String(a.ligne.companyId) === String(resultat.id);
    const vu = deja || !a.simple ? null : resultat.trouves[a.cle] || null;
    const produit = vu && (stockDe(vu) === null || stockDe(vu) >= quantite(a.ligne)) && !occupe(resultat.id, vu.id, quantite(a.ligne)) ? vu : null;
    const prixIci = (Number(a.ligne.price) || 0) * quantite(a.ligne);
    const prixLabas = deja ? prixIci : produit ? Number(produit.price) * quantite(a.ligne) : null;
    if (prixLabas !== null) {
      ici += prixIci;
      labas += prixLabas;
      trouves += 1;
    }
    if (produit) changes += 1;
    return { cle: a.cle, article: a.ligne, produit, deja, prixIci: arrondi(prixIci), prixLabas: prixLabas === null ? null : arrondi(prixLabas) };
  });
  if (!changes) return null;
  return { id: resultat.id, nom: resultat.nom, lignes, trouves, total: articles.length, ici: arrondi(ici), labas: arrondi(labas), ecart: arrondi(labas - ici) };
}

const parInteret = (a, b) => b.trouves - a.trouves || a.ecart - b.ecart;

/** Boutiques les plus intéressantes, avant lecture de leurs modes de réception. */
export const candidates = (resultats, articles, occupe) => (resultats || []).map((r) => chiffrer(r, articles, occupe)).filter(Boolean)
  .sort(parInteret).slice(0, MAX_CANDIDATES);

/** Modes d'une boutique : true, false, ou null (pas encore connu). */
export function modesBoutique(info, position, lieu, drive) {
  const km = position && lieu ? distanceKm(position, lieu) : null;
  const livraison = info ? info.livraisonPossible : null;
  return {
    km,
    delivery: livraison !== false && horsZone(lieu, km) ? false : livraison,
    collect: info ? info.retraitPossible : null,
    drive: info ? !!drive && info.retraitPossible !== false : null,
  };
}

/** Les 3 offres montrées (ni livrables ni à retirer : écartées) : celles qui proposent le mode choisi d'abord, puis articles trouvés, prix, distance. */
export function classer(offres, mode) {
  const refuse = (o) => (o.modes && o.modes[mode] === false ? 1 : 0);
  const km = (o) => (o.modes && o.modes.km != null ? o.modes.km : Infinity);
  return (offres || []).filter((o) => !(o.modes && o.modes.delivery === false && o.modes.collect === false))
    .sort((a, b) => refuse(a) - refuse(b) || parInteret(a, b) || (km(a) === km(b) ? 0 : km(a) - km(b)))
    .slice(0, MAX_OFFRES);
}

function ligneChez(offre, ancien, produit) {
  const variant = varianteDeLOption(optionSeule(produit));
  const stock = stockDe(produit);
  return avecProvenance({
    name: produit.name, detail: produit.description || '', unitPrice: '', qty: quantite(ancien), price: Number(produit.price),
    shop: offre.nom, image: produit.image || '', productId: produit.id, companyId: offre.id, shopId: offre.id, category: 'product_purchase',
    ...(variant ? { variant } : {}), ...(stock !== null ? { maxQty: stock } : {}),
  }, ancien.achat);
}

/**
 * Panier où les articles trouvés passent dans la boutique choisie : { panier, journal }. Le journal sert à
 * « Annuler ». Un article retiré ou entré en commande entre-temps n'est pas touché. Rien à faire : même panier.
 */
export function prendreOffre(base, offre) {
  let panier = base;
  const journal = [];
  (offre.lignes || []).forEach(({ article, produit }) => {
    if (!produit) return;
    const i = positionArticle(panier, article);
    if (i < 0 || !comparable(panier[i]) || !ligneARemettre(panier[i])) return;
    const ancien = panier[i];
    const neuf = ligneChez(offre, ancien, produit);
    const sans = panier.filter((_, k) => k !== i);
    const j = positionArticle(sans, neuf);
    const fusion = j >= 0 && sans[j].commande == null ? sans[j] : null;
    if (fusion && !recoit(fusion, quantite(ancien))) return;
    panier = ajouterAuPanier(sans, [neuf]);
    const apres = panier[positionArticle(panier, neuf)];
    journal.push({ ancien, neuf, ajoute: quantite(apres) - (fusion ? quantite(fusion) : 0), achatAvant: fusion ? fusion.achat : undefined, fusion: !!fusion });
  });
  return { panier, journal };
}

/** « Annuler » : les articles d'origine reviennent, avec leur quantité ; ceux de l'autre boutique repartent. */
export function annulerOffre(base, journal) {
  let panier = base;
  [...(journal || [])].reverse().forEach(({ ancien, neuf, ajoute, achatAvant, fusion }) => {
    const i = positionArticle(panier, neuf);
    if (i >= 0 && panier[i].commande == null) {
      const reste = quantite(panier[i]) - ajoute;
      if (!fusion || reste <= 0) panier = panier.filter((_, k) => k !== i);
      else {
        const { achat, ...ligne } = panier[i];
        panier = panier.map((it, k) => (k === i ? { ...ligne, qty: reste, ...(achatAvant ? { achat: achatAvant } : {}) } : it));
      }
    }
    const retour = ligneARemettre(ancien);
    if (retour) panier = ajouterAuPanier(panier, [retour]);
  });
  return panier;
}

const CLES_REFUS = { livraison: 'commande.livraisonUniquement', retrait: 'commande.retraitUniquement', surPlace: 'commande.surPlaceUniquement' };

/** Raison du refus d'un mode par une boutique du panier, '' s'il est possible ou si ses infos ne sont pas encore lues. */
export function raisonRefus(mode, boutiques, driveDispo, t) {
  const refus = restrictionsModes(boutiques);
  const liste = refus[mode === 'delivery' ? 'delivery' : 'collect'];
  if (liste.length) return t(CLES_REFUS[liste[0].seul], { boutique: liste[0].nom });
  if (mode !== 'drive' || driveDispo) return '';
  const sans = (boutiques || []).find((b) => b && b.connu && !b.driveActif);
  return !sans ? '' : t('panierCmp.sansDrive', { boutique: sans.nom || '' });
}
