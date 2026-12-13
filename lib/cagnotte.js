// Cagnotte Pearl Streets (solde en euros) dépensée au paiement du Panier.
// Miroir de plan_wallet_spend (Backend UserApp/wallet_integration.py) et de
// AppUser src/utils/deductionCagnotte.js : une carte ne peut pas être débitée
// de moins de 0,50 €. Si le reste tomberait sous 0,50 €, la cagnotte couvre
// tout quand le solde le permet, sinon il reste pile 0,50 € à payer par carte.
// Sous le minimum de commande (gift_min_order_total), rien n'est déduit.
// Affichage et demande seulement : le serveur recalcule depuis use_wallet /
// wallet_amount et lit son propre solde à chaque paiement.

export const PLANCHER_CARTE = 0.5;

const arrondi2 = (x) => Math.round(x * 100) / 100;

// Nombre fini et positif, sinon 0 (texte « 12.50 », null, NaN, négatif...).
export function montantPositif(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return 0;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? arrondi2(n) : 0;
}

// Nombre fini et positif ou nul, sinon null (montant inconnu).
function montantConnu(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? arrondi2(n) : null;
}

/**
 * Part de cagnotte déduite d'un total. { deduit, aPayer }. Ne lève jamais.
 */
export function deductionCagnotte(solde, total, minimum = 0) {
  const s = montantPositif(solde);
  const t = montantPositif(total);
  const min = montantPositif(minimum);
  if (s <= 0 || t <= 0 || (min > 0 && t < min)) {
    return { deduit: 0, aPayer: t };
  }
  const voulu = Math.min(s, t);
  let deduit;
  if (t - voulu < PLANCHER_CARTE) {
    deduit = s >= t ? t : Math.max(t - PLANCHER_CARTE, 0);
  } else {
    deduit = voulu;
  }
  deduit = arrondi2(deduit);
  return { deduit, aPayer: arrondi2(Math.max(t - deduit, 0)) };
}

/**
 * Résumé du serveur (GET /users/wallet/summary/, champ data ou corps entier)
 * → { solde, minimum }. Réponse absente, refusée ou illisible : solde 0.
 */
export function soldeDepuisResume(reponse) {
  const r = reponse && typeof reponse === 'object' ? reponse : null;
  if (!r || r.status === false) return { solde: 0, minimum: 0 };
  const d = r.data && typeof r.data === 'object' ? r.data : r;
  return { solde: montantPositif(d.available_balance), minimum: montantPositif(d.gift_min_order_total) };
}

/**
 * Répartit le solde sur plusieurs commandes payées à la suite (une par
 * boutique), sans jamais dépasser le solde. `bases` : total de chaque commande
 * (null = inconnu). Chaque part : { deduit, aPayer, demande } où `demande` est
 * le wallet_amount à envoyer. La dernière commande demande tout le reste (le
 * serveur le borne à son total réel, frais compris) ; une commande au total
 * inconnu aussi, sans le retirer du reste affiché (le serveur lit son solde à
 * jour à chaque paiement, il ne dépense jamais plus que ce qui reste).
 * Rend { parts, totalDeduit, totalAPayer (null si un total est inconnu),
 * sousMinimum (solde présent mais aucune commande n'atteint le minimum) }.
 */
export function repartirCagnotte(solde, bases, minimum = 0) {
  const liste = Array.isArray(bases) ? bases : [];
  const min = montantPositif(minimum);
  let reste = montantPositif(solde);
  let totalDeduit = 0;
  let totalAPayer = 0;
  let inconnu = false;
  let sousMinimum = reste > 0 && liste.length > 0;
  const parts = liste.map((b, i) => {
    const base = montantConnu(b);
    const derniere = i === liste.length - 1;
    if (base === null) {
      inconnu = true;
      sousMinimum = false;
      return { deduit: 0, aPayer: null, demande: arrondi2(reste) };
    }
    if (!(min > 0 && base < min)) sousMinimum = false;
    const { deduit, aPayer } = deductionCagnotte(reste, base, min);
    const demande = deduit > 0 ? arrondi2(derniere ? reste : deduit) : 0;
    reste = arrondi2(Math.max(reste - deduit, 0));
    totalDeduit = arrondi2(totalDeduit + deduit);
    totalAPayer = arrondi2(totalAPayer + aPayer);
    return { deduit, aPayer, demande };
  });
  return { parts, totalDeduit, totalAPayer: inconnu ? null : totalAPayer, sousMinimum };
}

/**
 * Champs à ajouter au corps de /payment/user/order/payment/ pour une part
 * (vide si rien à demander) : { use_wallet: true, wallet_amount }.
 */
export function corpsCagnotte(part) {
  const demande = montantPositif(part && part.demande);
  return demande > 0 ? { use_wallet: true, wallet_amount: demande } : {};
}
