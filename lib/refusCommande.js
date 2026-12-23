// Refus de cart/add et d'order/create (`reason` stable du serveur) : message
// traduit qui nomme l'article et la boutique. Fonctions pures, sans lever.
import { refusDeStock } from './variantes';

const PAR_BOUTIQUE = {
  shop_on_vacation: 'refus.boutiqueFermee',
  shop_closed: 'refus.boutiqueFermee',
  shop_closed_on_date: 'refus.boutiqueFermee',
  shop_suspended: 'refus.boutiqueIndisponible',
  shop_not_claimed: 'refus.boutiqueIndisponible',
  product_sales_closed: 'refus.boutiqueIndisponible',
  shop_payments_not_ready: 'refus.boutiqueIndisponible',
  click_collect_unavailable: 'refus.retraitIndisponible',
  order_minimum_not_reached: 'refus.minimum',
  slot_unavailable: 'refus.creneau',
  mixed_slots: 'refus.creneau',
  order_cutoff_passed: 'refus.creneau',
  alcool_verification_age_requise: 'refus.alcool',
  alcool_connexion_requise: 'refus.alcool',
  vitrines_comptes_differents: 'refus.categories',
  commande_differente: 'refus.ecart',
  cart_changed: 'refus.panierChange',
  cart_not_synced: 'refus.panierChange',
  categories_differentes: 'refus.categories',
  promo_code_refused: 'commande.codeRefuse',
  onsite_only_no_purchase: 'cart.onsiteOnly',
};
const PAR_ARTICLE = {
  variant_required: 'refus.option',
  variant_unavailable: 'refus.option',
  product_unavailable: 'refus.articleIndisponible',
  sold_out_today: 'refus.articleIndisponible',
  hors_carte_programmee: 'refus.articleIndisponible',
  on_quote_only: 'refus.articleHorsApp',
  subscription_only: 'refus.articleHorsApp',
  customization_incomplete: 'refus.articleHorsApp',
};

const nomDe = (it) => {
  if (!it) return '';
  const nom = String(it.name || it.title || '').trim();
  const option = it.variant && it.variant.title ? ` (${it.variant.title})` : '';
  return nom ? nom + option : '';
};

/**
 * { cle, params: { article, boutique } } du message à montrer. `ctx` =
 * { boutique, article } (refus d'un ajout) ou { boutique, articles } (refus de
 * la commande : le nom n'est donné que si un seul article est possible).
 */
export function messageRefus(refus, ctx) {
  const c = ctx || {};
  const reason = refus && typeof refus.reason === 'string' ? refus.reason : '';
  const seul = Array.isArray(c.articles) && c.articles.length === 1 ? c.articles[0] : null;
  const article = nomDe(c.article || seul) || (Array.isArray(c.noms) ? c.noms.filter(Boolean).join(', ') : '');
  const boutique = String(c.boutique || '').trim();
  const params = { article, boutique };
  let cle = null;
  if (PAR_ARTICLE[reason]) cle = article ? PAR_ARTICLE[reason] : null;
  else cle = PAR_BOUTIQUE[reason] || null;
  if (cle === 'refus.retraitIndisponible' && article) cle = 'refus.retraitArticle';
  if (cle === 'refus.categories' && !article) cle = 'refus.autre';
  if (!cle) cle = 'refus.autre';
  if (cle.startsWith('refus.') && !boutique) cle = 'cart.orderCreateFailed';
  return { cle, params };
}

/** Refus de stock au format d'`appliquerRefus` (lib/variantes), sinon null. */
export function stockDuRefus(refus, ctx) {
  if (!refus || refus.reason !== 'out_of_stock') return null;
  const c = ctx || {};
  const ecarter = (it) => ({ productId: String(it.productId), name: it.name || '', requested: Number(it.qty) || 1, qty: 0, variant: it.variant || null });
  if (c.article) {
    const reste = Number(refus.quantite_retenue);
    if (Number.isFinite(reste) && reste > 0) {
      return { epuise: false, exclus: [], manques: [{ productId: String(c.article.productId), available: reste, variant: c.article.variant || null }] };
    }
    return { epuise: true, exclus: [ecarter(c.article)], manques: [] };
  }
  const lu = refusDeStock({ status: 409, body: refus });
  if (lu.exclus.length || lu.manques.length) return lu;
  return { epuise: true, exclus: (c.articles || []).filter(Boolean).map(ecarter), manques: [] };
}
