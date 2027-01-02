// Actions du client sur une commande passée : article indisponible (remplacement ou remboursement), livraison à
// reprogrammer, code de retrait. Mêmes routes et mêmes règles serveur que l'app Pearl Streets.
//
// Lectures : `undefined` si rien n'a pu être lu (hors connexion, serveur en panne) : l'affichage déjà là est gardé ;
// `null` si le serveur répond qu'il n'y a rien à faire (ou ne connaît pas encore la route).
// Réponses : jamais rejouées seules, jamais levées ; `{ ok, data, code, message, incertain }`.
import { apiGet, apiJsonWithStatus, getTokens } from './api';
import { getDetailCommandeServeur } from './orders';

// Le serveur appelle Stripe ou le transporteur avant de répondre.
const DELAI_REPONSE_MS = 45000;

/** Références serveur d'une commande locale : textes, sans vide ni doublon. */
export function referencesCommande(order) {
  const ids = order && Array.isArray(order.marketplaceOrderIds) ? order.marketplaceOrderIds : [];
  return [...new Set(ids.filter((id) => id != null).map((id) => String(id).trim()).filter(Boolean))];
}

const chemin = (ref, suite) => `/users/orders/${encodeURIComponent(ref)}/${suite}/`;

async function lire(appel) {
  try {
    const jetons = await getTokens();
    if (!jetons || !jetons.access) return null;
    const r = await appel();
    if (r && r.status !== false && r.data && typeof r.data === 'object') return r.data;
    // Réponse d'erreur sans la forme habituelle ({ detail } : trop de demandes, panne) : rien n'a été lu.
    if (!r || (r.status === undefined && r.statusCode === undefined && r.data === undefined)) return undefined;
    return Number(r.statusCode) >= 500 || Number(r.statusCode) === 429 ? undefined : null;
  } catch (e) {
    const s = Number(e && e.status);
    return s >= 400 && s < 500 && s !== 408 && s !== 429 ? null : undefined;
  }
}

async function repondre(endpoint, corps) {
  try {
    const { ok, status, data } = await apiJsonWithStatus('POST', endpoint, corps, { timeoutMs: DELAI_REPONSE_MS });
    const d = data && typeof data === 'object' ? data : {};
    if (ok && d.status !== false && d.data && typeof d.data === 'object') {
      return { ok: true, data: d.data, code: '', message: typeof d.message === 'string' ? d.message : '', incertain: false };
    }
    const code = typeof d.code === 'string' ? d.code : '';
    return {
      ok: false,
      data: null,
      code,
      message: code && typeof d.message === 'string' ? d.message : '',
      // Sans code du serveur, on ne sait pas si la réponse a été prise en compte.
      incertain: !code && (ok || status >= 500 || status === 408),
    };
  } catch (_) {
    // Délai dépassé ou réseau coupé : la réponse a pu arriver au serveur.
    return { ok: false, data: null, code: '', message: '', incertain: true };
  }
}

// ── Article indisponible ────────────────────────────────────────────────────
export const lireProposition = (id) => lire(() => apiGet(`/users/produit-indisponible/${encodeURIComponent(id)}/`));

/** Propositions de la boutique encore ouvertes sur une commande. */
export async function lirePropositionsOuvertes(ref) {
  const detail = await lire(() => getDetailCommandeServeur(ref));
  if (!detail) return detail;
  const ids = (Array.isArray(detail.items) ? detail.items : [])
    .map((l) => l && l.indisponible)
    .filter((b) => b && b.statut === 'ouverte' && b.proposition_id != null)
    .map((b) => b.proposition_id);
  if (!ids.length) return null;
  const lues = await Promise.all([...new Set(ids)].map(lireProposition));
  const ouvertes = lues.filter((p) => p && p.id != null && p.statut === 'ouverte');
  if (ouvertes.length) return ouvertes;
  return lues.includes(undefined) ? undefined : null;
}

export const repondreProposition = (id, corps) =>
  repondre(`/users/produit-indisponible/${encodeURIComponent(id)}/repondre/`, corps);

// ── Livraison à reprogrammer ────────────────────────────────────────────────
export const lireReprogrammation = (ref) => lire(() => apiGet(chemin(ref, 'livraison-a-reprogrammer')));
export const choisirReprogrammation = (ref, corps) => repondre(chemin(ref, 'livraison-a-reprogrammer'), corps);

// ── Code de retrait ─────────────────────────────────────────────────────────
/** Code à dire à la boutique ; null si la commande n'est pas (ou plus) à retirer. */
export async function lireCodeRetrait(ref) {
  const d = await lire(() => apiGet(chemin(ref, 'pickup-code')));
  if (!d) return d;
  const code = String(d.code || '').trim();
  return code && d.statut === 'a_retirer' ? code : null;
}
