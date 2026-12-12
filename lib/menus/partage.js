// Partage : liens, textes à partager et « une seule proposition par événement ». Aucune dépendance native.
const BASE = 'https://pearlstreets.com/list';
const CODE = /^[A-Za-z0-9_-]{4,64}$/;
const PROPOSES_MAX = 200;

/** Lien de la recette du catalogue, ou '' (recette perso : jamais de lien). */
export function recipeLink(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? `${BASE}/recette/${id}` : '';
}

/** Lien de la semaine partagée, ou '' tant que le serveur ne donne aucun code. */
export function weekLink(code) {
  return typeof code === 'string' && CODE.test(code) ? `${BASE}/semaine/${code}` : '';
}

/** Lien d'invitation à une liste co-éditée, ou '' sans code. */
export function inviteLink(code) {
  return typeof code === 'string' && CODE.test(code) ? `${BASE}/invitation/${code}` : '';
}

const lignes = (a) => a.filter((x) => typeof x === 'string');

/**
 * Texte de la semaine : titre, dates, un jour par ligne, moyenne et prix, lien, signature.
 * days : [{ label, dishes: string[] }] ; les jours sans plat sont omis.
 */
export function weekShareText({ title, range, days, kcal, price, link, signature }) {
  const jours = (Array.isArray(days) ? days : [])
    .filter((d) => d && Array.isArray(d.dishes) && d.dishes.length)
    .map((d) => `${d.label} : ${d.dishes.join(', ')}`);
  const bilan = lignes([kcal, price]).filter(Boolean).join(' · ');
  return lignes([
    title,
    range,
    '',
    ...jours,
    '',
    bilan,
    link ? '' : null,
    link,
    signature ? '' : null,
    signature,
  ].map((x) => (x === null ? undefined : x)))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Recette : le texte complet déjà composé, le lien et la signature en pied. */
export function withLink(text, link) {
  return link ? `${text}\n\n${link}` : text;
}

/** Message court d'une carte de progrès : phrase, lien éventuel, signature. */
export function progressShareText({ message, link, signature }) {
  return lignes([message, link ? '' : undefined, link, signature ? '' : undefined, signature])
    .join('\n')
    .trim();
}

/** Parrainage : lit la réponse de /users/wallet/referral-link/ ; rien d'exploitable = null. */
export function cleanReferral(payload) {
  const d = payload && typeof payload === 'object' && payload.data ? payload.data : payload;
  if (!d || typeof d !== 'object') return null;
  const code = typeof d.referral_code === 'string' ? d.referral_code.trim() : '';
  const link = typeof d.referral_link === 'string' ? d.referral_link.trim() : '';
  if (!/^[A-Za-z0-9]{4,32}$/.test(code) || !/^https:\/\/[^\s]{4,300}$/.test(link)) return null;
  return { code, link };
}

/** Événements déjà proposés : liste de clés texte, bornée (les plus anciennes s'effacent). */
export function cleanProposed(v) {
  return Array.isArray(v)
    ? v.filter((x) => typeof x === 'string' && x.length <= 80).slice(-PROPOSES_MAX)
    : [];
}

/** { ok, list } : ok vrai seulement la première fois que cette clé est proposée. */
export function claimEvent(list, key) {
  const l = cleanProposed(list);
  if (typeof key !== 'string' || !key || key.length > 80 || l.includes(key)) return { ok: false, list: l };
  return { ok: true, list: [...l, key].slice(-PROPOSES_MAX) };
}
