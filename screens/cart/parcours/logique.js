// Parcours de commande du panier : fonctions pures (minimum de commande,
// créneaux, instructions d'adresse, prix au kilo ou au litre, suggestions).
// Aucune dépendance React : testées dans __tests__/panier-parcours.test.js.

import { memeArticle, positionArticle } from '../../../lib/panier';
import { plafonner } from '../../../lib/variantes';
import { sansMotRepete } from '../../../lib/adresse';
import { driveActifBoutique, vitrinesDrive } from '../../../lib/drive';

const nombre = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const arrondi = (n) => Math.round(n * 100) / 100;

const txt = (v) =>
  String(v || '')
    .toLowerCase()
    .trim();

// ── Boutique ────────────────────────────────────────────────────────────────

// Réponse de /users/company/<id>/details : minimum de commande (0 ou vide =
// aucun), adresse et coordonnées de la vitrine, temps de préparation du
// retrait. Champs absents = null.
export function lireInfosBoutique(res) {
  const d = res && typeof res === 'object' ? res.data || res : null;
  if (!d || typeof d !== 'object') return null;
  const min = nombre(d.minimum_order_amount);
  const adr = d.manual_address || d.automatic_address || null;
  const adrAuto = d.automatic_address || null;
  const lat = nombre((adr && adr.lat) ?? (adrAuto && adrAuto.lat) ?? d.lat);
  const lng = nombre((adr && adr.lang) ?? (adrAuto && adrAuto.lang) ?? d.lng);
  const prep = d.preparationTimes && d.preparationTimes.clickAndCollect;
  const prepMin = prep ? nombre(prep.preparationTimes) : null;
  const types = d.serviceTypes && typeof d.serviceTypes === 'object' ? d.serviceTypes : null;
  return {
    id: d.id != null ? d.id : null,
    nom: d.companyName || '',
    minimum: min !== null && min > 0 ? arrondi(min) : null,
    adresse: sansMotRepete((adr && (adr.address1 || adr.address2)) || ''),
    lat,
    lng,
    preparationRetrait: prepMin !== null && prepMin > 0 ? prepMin : null,
    retraitPossible: types ? types.clickAndCollect !== false : null,
    livraisonPossible: types ? types.delivery !== false : null,
    // Drive (retrait sans descendre de voiture) : absent = non.
    driveActif: driveActifBoutique(d),
    // Drive réglé par vitrine (categoryStores[].drive_active) : [{ slug, drive }].
    vitrines: vitrinesDrive(d),
  };
}

// Modes de réception refusés par au moins une boutique du panier.
// boutiques = [{ nom, livraisonPossible, retraitPossible }] (null = inconnu,
// le mode reste possible). Rend { delivery: [...], collect: [...] } où
// chaque entrée est { nom, seul: 'livraison' | 'retrait' | 'surPlace' }.
export function restrictionsModes(boutiques) {
  const out = { delivery: [], collect: [] };
  (Array.isArray(boutiques) ? boutiques : []).forEach((b) => {
    if (!b) return;
    const liv = b.livraisonPossible === false;
    const ret = b.retraitPossible === false;
    const seul = liv && ret ? 'surPlace' : liv ? 'retrait' : ret ? 'livraison' : null;
    if (liv) out.delivery.push({ nom: b.nom || '', seul });
    if (ret) out.collect.push({ nom: b.nom || '', seul });
  });
  return out;
}

// Mode à appliquer : le seul mode possible quand le mode choisi est refusé
// par une boutique ; sinon le mode choisi (aussi quand aucun n'est possible).
export function modeImpose(restrictions, mode) {
  const r = restrictions || { delivery: [], collect: [] };
  const livOk = !(r.delivery || []).length;
  const retOk = !(r.collect || []).length;
  if (mode === 'delivery' && !livOk && retOk) return 'collect';
  if (mode === 'collect' && !retOk && livOk) return 'delivery';
  return mode;
}

// Sélection du panier après relecture : un article déjà présent garde sa
// coche (même article au sens de memeArticle), seul un nouvel article ajouté
// ici est coché d'office : une ligne venue de Pearl Streets arrive décochée, une
// ligne bloquée le reste. Sélection indexée par position, comme l'écran.
export function selectionConservee(anciens, ancienneSelection, nouveaux) {
  const avant = Array.isArray(anciens) ? anciens : [];
  const sel = ancienneSelection && typeof ancienneSelection === 'object' ? ancienneSelection : {};
  const pris = new Set();
  const out = {};
  (Array.isArray(nouveaux) ? nouveaux : []).forEach((it, i) => {
    const j = avant.findIndex((a, k) => !pris.has(k) && memeArticle(a, it));
    if (j >= 0) {
      pris.add(j);
      out[i] = !!sel[j] && !it.bloque;
    } else {
      out[i] = !(it && (it.bloque || it.origine === 'serveur'));
    }
  });
  return out;
}

// Retire du panier l'article désigné, repéré par memeArticle (fiche + option,
// sinon nom + boutique), jamais par sa position : un panier relu entre-temps
// ne fait jamais retirer l'article voisin. Panier rendu tel quel si absent.
export function retirerArticle(panier, cible) {
  const base = Array.isArray(panier) ? panier : [];
  const i = cible ? positionArticle(base, cible) : -1;
  if (i < 0) return base;
  return base.filter((_, k) => k !== i);
}

// Change la quantité de l'article désigné (même repérage), au moins 1 et au
// plus le stock de l'option gardé à l'ajout (maxQty).
export function changerQuantite(panier, cible, delta) {
  const base = Array.isArray(panier) ? panier : [];
  const i = cible ? positionArticle(base, cible) : -1;
  if (i < 0) return base;
  const d = Number(delta) || 0;
  return base.map((it, k) => (k === i ? { ...it, qty: plafonner(Math.max(1, (it.qty || 1) + d), it.maxQty) } : it));
}

// Prix du catalogue des boutiques ({ [companyId]: produits }) appliqués au
// panier : seule une vraie fiche (productId + companyId) retrouvée dans le
// catalogue de sa boutique, avec un prix valide différent de celui gardé à
// l'ajout, est mise à jour. Rend { panier, changes } ; changes = articles mis
// à jour (nouvelle version). Panier rendu tel quel si rien ne change.
export function prixCatalogueAppliques(panier, catalogues) {
  const base = Array.isArray(panier) ? panier : [];
  const cats = catalogues && typeof catalogues === 'object' ? catalogues : {};
  const changes = [];
  const out = base.map((it) => {
    // Ligne du compte : son prix vient du panier relu (option, suppléments, mode).
    if (!it || it.productId == null || it.companyId == null || it.cartId != null || it.commande != null) return it;
    const liste = cats[String(it.companyId)];
    if (!Array.isArray(liste)) return it;
    const p = liste.find((x) => x && x.id != null && String(x.id) === String(it.productId));
    const prix = p ? nombre(p.price) : null;
    if (prix === null || prix <= 0) return it;
    const avant = nombre(it.price);
    if (avant !== null && Math.abs(prix - avant) < 0.005) return it;
    const nouveau = { ...it, price: prix };
    changes.push(nouveau);
    return nouveau;
  });
  return { panier: changes.length ? out : base, changes };
}

// Livraisons encore en cours à suivre (statut connu, ni livrée ni annulée),
// au plus `max`, dans l'ordre de l'historique.
export function livraisonsASuivre(commandes, statutsFinis, max = 5) {
  const finis = Array.isArray(statutsFinis) ? statutsFinis : [];
  return (Array.isArray(commandes) ? commandes : [])
    .filter((o) => o && o.mode === 'delivery' && o.deliveryStatus && !finis.includes(o.deliveryStatus))
    .slice(0, Math.max(0, max));
}

// Minimum de commande d'une boutique comparé au sous-total coché.
// null sans minimum ; sinon { minimum, manque, atteint }.
export function etatMinimum(minimum, sousTotal) {
  const min = nombre(minimum);
  if (min === null || min <= 0) return null;
  const st = nombre(sousTotal) || 0;
  const manque = arrondi(Math.max(min - st, 0));
  return { minimum: arrondi(min), manque, atteint: manque <= 0 };
}

// Boutiques dont le sous-total coché n'atteint pas le minimum.
// groupes = [{ companyId, shop, sousTotal }], infos = { [companyId]: lireInfosBoutique }.
export function boutiquesSousMinimum(groupes, infos) {
  return (Array.isArray(groupes) ? groupes : [])
    .map((g) => {
      const info = g && g.companyId != null && infos ? infos[String(g.companyId)] : null;
      const etat = info ? etatMinimum(info.minimum, g.sousTotal) : null;
      return etat && !etat.atteint && g.sousTotal > 0 ? { ...g, ...etat } : null;
    })
    .filter(Boolean);
}

// ── Créneaux ────────────────────────────────────────────────────────────────

// Date locale au format AAAA-MM-JJ (paramètre `date` de /delivery/slots/).
export function dateIso(date) {
  const d = date instanceof Date ? date : new Date(date);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Premier créneau encore possible aujourd'hui : dans 2 h, entre 8 h et 22 h. null : plus rien ce soir
// (dans 2 h, ce sera demain ou après 22 h).
export function premierCreneauDuJour(maintenant) {
  const d = new Date(maintenant.getTime() + 2 * 60 * 60 * 1000);
  if (d.toDateString() !== maintenant.toDateString()) return null;
  const min = d.getMinutes();
  const h = d.getHours() + (min > 30 ? 1 : 0);
  if (h >= 22) return null;
  return h < 8 ? { h: 8, m: 0 } : { h, m: min === 30 ? 30 : 0 };
}

// Change quand la liste des jours proposés peut changer : autre date, ou autre demi-heure
// (ce soir sort de la liste quand il n'a plus de créneau).
export function cleJours(maintenant) {
  return `${maintenant.toDateString()}#${maintenant.getHours()}#${maintenant.getMinutes() > 30}`;
}

// Réponse de /delivery/slots/ : libellés « 09:00 - 10:00 » des créneaux
// disponibles, dans l'ordre. Réponse illisible = [].
export function creneauxDepuisApi(res) {
  const liste = Array.isArray(res) ? res : res && Array.isArray(res.data) ? res.data : [];
  const out = [];
  liste.forEach((s) => {
    if (!s || s.available === false) return;
    const label =
      typeof s === 'string'
        ? s
        : s.label || (s.start && s.end ? `${s.start} - ${s.end}` : '');
    if (label && !out.includes(label)) out.push(String(label));
  });
  return out;
}

// Créneaux communs à toutes les boutiques (une course livre tout d'un coup).
// Les listes nulles (appel échoué) sont ignorées.
export function intersecterCreneaux(listes) {
  const ok = (Array.isArray(listes) ? listes : []).filter(Array.isArray);
  if (!ok.length) return null;
  return ok[0].filter((c) => ok.every((l) => l.includes(c)));
}

// Créneaux de l'API quand il y en a. Liste vide ([]) : aucun créneau commun
// ce jour (source 'vide', rien à proposer). Appel échoué (null) : repli sur
// les créneaux générés dans l'app, horaires indicatifs (source 'repli').
export function choisirCreneaux(api, repli) {
  if (Array.isArray(api) && api.length) return { creneaux: api, source: 'api' };
  if (Array.isArray(api)) return { creneaux: [], source: 'vide' };
  return { creneaux: Array.isArray(repli) ? repli : [], source: 'repli' };
}

// Heure de début d'un créneau (« 09:00 - 10:00 » ou « 09h00 - 09h30 »).
export function heureDebut(creneau) {
  const m = String(creneau || '').match(/^(\d{1,2})\s*[h:]/);
  return m ? Number(m[1]) : null;
}

// Heure de début d'un créneau au format « HH:MM:SS » (champ `time` de
// cart/update-meta), ou null si illisible.
export function heureDebutComplete(creneau) {
  const m = String(creneau || '').match(/^(\d{1,2})\s*[h:]\s*(\d{2})?/);
  if (!m) return null;
  const h = Number(m[1]);
  const mn = m[2] ? Number(m[2]) : 0;
  if (h > 23 || mn > 59) return null;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(h)}:${p(mn)}:00`;
}

// « Lundi 30 novembre » dans la langue de l'app ; repli fourni si Intl manque.
export function libelleJourLong(date, langue, repli = '') {
  try {
    const s = date.toLocaleDateString(langue || undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    if (!s || /^\d{1,2}\/\d{1,2}/.test(s)) return repli || s;
    return s.charAt(0).toLocaleUpperCase() + s.slice(1);
  } catch (_) {
    return repli;
  }
}

// ── Adresse ─────────────────────────────────────────────────────────────────

// Étage accepté par l'API d'adresse : entier de 0 à 100, sinon null.
export function etageNumerique(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  if (!/^\d{1,3}$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 100 ? n : null;
}

// Digicode, interphone, étage et commentaire : l'adresse enregistrée n'a pas
// de champ pour eux (l'étage seul y est gardé). Ils partent dans les
// instructions de la course (`delivery_info`), une ligne lisible :
// « Digicode 1234 · Interphone Martin · Étage 3 · Sonner deux fois ».
// libelles = { digicode, interphone, etage } déjà traduits.
export function fusionnerInstructions(champs, libelles = {}) {
  const c = champs || {};
  const morceaux = [];
  const ajouter = (libelle, valeur) => {
    const v = String(valeur === null || valeur === undefined ? '' : valeur)
      .replace(/\s+/g, ' ')
      .trim();
    if (v) morceaux.push(libelle ? `${libelle} ${v}` : v);
  };
  ajouter(libelles.digicode || 'Digicode', c.digicode);
  ajouter(libelles.interphone || 'Interphone', c.interphone);
  ajouter(libelles.etage || 'Étage', c.etage);
  ajouter('', c.commentaire);
  return morceaux.join(' · ').slice(0, 1000);
}

// ── Ligne produit ───────────────────────────────────────────────────────────

const UNITES = {
  kg: { f: 1, u: 'kg' },
  g: { f: 0.001, u: 'kg' },
  mg: { f: 0.000001, u: 'kg' },
  l: { f: 1, u: 'L' },
  cl: { f: 0.01, u: 'L' },
  ml: { f: 0.001, u: 'L' },
};

// Contenance lue dans un texte (« 500 g », « 1,5 kg », « 6 x 33 cl », « 1L »).
export function lireContenance(...textes) {
  for (const t of textes) {
    const s = String(t || '').toLowerCase();
    const m = s.match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|mg|g|cl|ml|l)\b/);
    if (!m) continue;
    const lot = m[1] ? Number(m[1]) : 1;
    const q = Number(m[2].replace(',', '.'));
    const unite = UNITES[m[3]];
    if (!unite || !(q > 0) || !(lot > 0)) continue;
    return { quantite: q * lot * unite.f, unite: unite.u };
  }
  return null;
}

// Prix au kilo ou au litre si la contenance est connue : { valeur, unite }.
export function prixAuKgL(prix, ...textes) {
  const p = nombre(prix);
  const c = lireContenance(...textes);
  if (!p || p <= 0 || !c || !(c.quantite > 0)) return null;
  return { valeur: arrondi(p / c.quantite), unite: c.unite };
}

// ── « Et avec ceci ? » ──────────────────────────────────────────────────────

const dejaAuPanier = (p, panier) =>
  (Array.isArray(panier) ? panier : []).some((it) =>
    it && p.id != null && it.productId != null
      ? String(it.productId) === String(p.id)
      : txt(it && it.name) === txt(p.name)
  );

// Produits proposés avant le paiement, pris dans le catalogue de la boutique :
// favoris de l'utilisateur d'abord, puis les plus commandés si le catalogue le
// dit (`ventes`), puis l'ordre du catalogue. Jamais un article déjà au
// panier, au seul sur place, sans prix ou à option à choisir. Moins de `min`
// trouvés = rien (la feuille ne s'ouvre pas).
export function choisirSuggestions({ catalogue, favoris, panier, max = 6, min = 2 } = {}) {
  const fav = new Set((Array.isArray(favoris) ? favoris : []).map((f) => txt(f && (f.name || f))));
  const candidats = (Array.isArray(catalogue) ? catalogue : []).filter(
    (p) =>
      p &&
      p.id != null &&
      p.name &&
      Number(p.price) > 0 &&
      !p.surPlaceSeul &&
      !(p.options && Array.isArray(p.options.options) && p.options.options.length > 0) &&
      !dejaAuPanier(p, panier)
  );
  const rang = (p) => (fav.has(txt(p.name)) ? 0 : 1);
  const ventes = (p) => nombre(p.ventes) || 0;
  const tries = candidats
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rang(a.p) - rang(b.p) || ventes(b.p) - ventes(a.p) || a.i - b.i)
    .map((x) => x.p);
  const out = tries.slice(0, max);
  return out.length >= min ? out : [];
}

// Nombre d'articles (quantités) d'une liste de lignes.
export function compterArticles(lignes) {
  return (Array.isArray(lignes) ? lignes : []).reduce((s, it) => s + Number((it && it.qty) || 1), 0);
}

// Frais de livraison renvoyés par l'estimation : 0 (livraison offerte) est
// valide ; null si absents, vides, négatifs ou non numériques.
export function fraisEstimes(valeur) {
  if (valeur == null || (typeof valeur === 'string' && valeur.trim() === '')) return null;
  const n = Number(valeur);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// ---- Paiement par carte : cause d'un échec et suivi des commandes ----

// Vrai pour une coupure réseau ou un délai dépassé (fetch avorté) : le serveur
// a peut-être reçu la demande, le résultat est inconnu.
export function erreurReseau(e) {
  if (!e) return false;
  if (e.status) return false;
  const nom = String(e.name || '');
  const code = String(e.code || '');
  // `code` TIMEOUT / RESEAU : posé par services/api.js (erreurReseau).
  if (nom === 'AbortError' || code === 'TIMEOUT' || code === 'RESEAU') return true;
  return nom === 'TypeError' && String(e.message || '').toLowerCase().includes('network request failed');
}

// Carte cochée après relecture de la liste : le choix en place est gardé (« nouvelle » comprise), sauf
// carte disparue ; sans choix (`choisie` null, première lecture), la première carte.
export function carteChoisieApresRelecture(choisie, cartes, nouvelle) {
  if (choisie !== null && (choisie === nouvelle || cartes.some((c) => c.id === choisie))) return choisie;
  return cartes.length ? cartes[0].id : nouvelle;
}

// Clé i18n du message d'échec de paiement, selon la cause rendue par Stripe
// (SDK : `code` / `declineCode`, serveur : `code` / `decline_code`), ou null
// quand l'utilisateur a lui-même annulé la validation bancaire (aucune erreur à afficher).
export function cleEchecPaiement(err) {
  if (!err) return 'cart.paymentFailed';
  if (erreurReseau(err)) return 'cart.echecReseau';
  const d = err.data && typeof err.data === 'object' ? err.data : {};
  const codes = [err.declineCode, err.decline_code, d.decline_code, err.code, err.error_code, d.code, d.error_code, err.stripeErrorCode]
    .filter((c) => c != null && c !== '')
    .map((c) => String(c).toLowerCase());
  if (codes.includes('canceled') || codes.includes('cancelled')) return null;
  if (codes.includes('insufficient_funds')) return 'cart.echecFondsInsuffisants';
  if (codes.includes('expired_card')) return 'cart.echecCarteExpiree';
  if (codes.includes('incorrect_cvc') || codes.includes('invalid_cvc')) return 'cart.echecCvc';
  if (codes.some((c) => c === 'authentication_required' || c === 'payment_intent_authentication_failure' || c === 'failed')) return 'cart.echec3ds';
  if (codes.some((c) => c === 'card_declined' || c.endsWith('_decline') || c === 'do_not_honor' || c === 'lost_card' || c === 'stolen_card' || c === 'pickup_card')) return 'cart.echecCarteRefusee';
  return 'cart.paymentFailed';
}

// Statuts serveur (`raw_status` de /users/orders-new/) atteints seulement après
// le paiement d'une commande à paiement différé : le serveur passe
// « awaiting_payment » à « new order » en la marquant payée.
const STATUTS_APRES_PAIEMENT = ['new order', 'new_order', 'paid', 'accepted', 'processing', 'in progress', 'in_progress', 'ready', 'shipped', 'delivered', 'completed', 'fulfilled', 'confirmed'];

// Après une réponse perdue (délai, réseau) : la commande est-elle payée côté
// serveur ? Vrai seulement sur une preuve (is_paid, statut de paiement payé,
// ou `raw_status` sorti de l'attente de paiement, sans remboursement).
// Sans preuve : faux, l'écran demande de vérifier Mes commandes.
export function commandePayeeSurServeur(commandes, orderId) {
  if (orderId == null) return false;
  const c = (Array.isArray(commandes) ? commandes : []).find((o) => o && o.order_id != null && String(o.order_id) === String(orderId));
  if (!c) return false;
  if (c.is_paid === true) return true;
  if (c.is_paid === false) return false;
  const ps = String(c.payment_status || '').toLowerCase();
  if (ps === 'paid' || ps === 'succeeded') return true;
  if (c.is_refunded || c.is_partially_refunded) return false;
  return STATUTS_APRES_PAIEMENT.includes(String(c.raw_status || '').trim().toLowerCase());
}

// « Boutique (montant), Boutique 2 » : boutiques d'un paiement en plusieurs fois.
export function listeBoutiquesPaiement(commandes, fmt, autre) {
  return (Array.isArray(commandes) ? commandes : []).filter(Boolean).map((o) => {
    const nom = o.shopName || autre || '';
    return Number.isFinite(o.montant) && typeof fmt === 'function' ? `${nom} (${fmt(o.montant)})` : nom;
  }).join(', ');
}

const STATUTS_RETRAIT_FINIS = ['completed', 'fulfilled', 'delivered', 'picked_up', 'served', 'finished', 'cancelled', 'canceled', 'refunded'];
// Retraits encore en cours (commande Marketplace pas terminée, passée il y a
// moins de `ageMaxMs`) : leur statut serveur est relu pendant que l'écran est visible.
export function retraitsASuivre(commandes, statuts, maintenant = Date.now(), ageMaxMs = 48 * 3600 * 1000) {
  const st = statuts && typeof statuts === 'object' ? statuts : {};
  return (Array.isArray(commandes) ? commandes : []).filter((o) => {
    if (!o || o.mode !== 'collect' || !Array.isArray(o.marketplaceOrderIds) || !o.marketplaceOrderIds.length) return false;
    const quand = Number.isFinite(o.id) ? o.id : Date.parse(o.date);
    if (!Number.isFinite(quand) || maintenant - quand > ageMaxMs) return false;
    return o.marketplaceOrderIds.some((id) => {
      const i = st[String(id)];
      return !i || !(i.is_refunded || STATUTS_RETRAIT_FINIS.includes(String(i.status || '').toLowerCase()));
    });
  });
}
