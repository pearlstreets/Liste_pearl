// Partage : liens, textes à partager et « une seule proposition par événement ». Aucune dépendance native.
const BASE = 'https://pearlstreets.com/list';
// Page de Pearl List sur le site (liens App Store et Google Play) : lien de tout partage qui n'a pas le sien.
export const LIEN_PEARL_LIST = 'https://pearlstreets.com/liste';
const CODE = /^[A-Za-z0-9_-]{4,64}$/;
const PROPOSES_MAX = 200;
const CRENEAUX = ['matin', 'midi', 'soir'];
const REPAS_LIEN_MAX = 21;

/** Lien de la recette du catalogue, ou '' (recette perso : jamais de lien). */
export function recipeLink(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? `${BASE}/recette/${id}` : '';
}

/** Lien à partager pour une recette : sa page, ou la page de l'app (recette personnelle, inconnue du site). */
export function lienRecette(recipe, id) {
  const perso = !recipe || recipe.custom || /^my-/i.test(String(id || ''));
  return (perso ? '' : recipeLink(id)) || LIEN_PEARL_LIST;
}

/** Lien de la semaine partagée, ou '' tant que le serveur ne donne aucun code. */
export function weekLink(code) {
  return typeof code === 'string' && CODE.test(code) ? `${BASE}/semaine/${code}` : '';
}

/**
 * Repas envoyés au serveur pour créer le lien d'une semaine : jour, créneau et recette du catalogue, rien d'autre.
 * Les repas libres, les recettes personnelles et les recettes inconnues restent hors du lien.
 */
export function chargeSemaine(meals, recipeById) {
  const out = [];
  const vus = new Set();
  for (const x of Array.isArray(meals) ? meals : []) {
    if (!x || x.free || !Number.isInteger(x.day) || x.day < 0 || x.day > 6 || !CRENEAUX.includes(x.slot)) continue;
    const id = x.recipeId;
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(id) || /^my-/i.test(id)) continue;
    const recette = recipeById && recipeById.get(id);
    const cle = `${x.day}-${x.slot}`;
    if (!recette || recette.custom || vus.has(cle)) continue;
    vus.add(cle);
    out.push({ day: x.day, slot: x.slot, recipe_id: id });
  }
  return out.slice(0, REPAS_LIEN_MAX);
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

/** Texte qui porte toujours un lien, et un seul : la page de l'app est ajoutée s'il n'en a pas. */
export function avecLienApp(text) {
  const s = typeof text === 'string' ? text.trim() : '';
  return !s || /https?:\/\//i.test(s) ? s : withLink(s, LIEN_PEARL_LIST);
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
