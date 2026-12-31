// Mode cuisine : première phrase d'une étape (en très grand) et le reste du texte, dans les 13 langues.
// Pur. Règle : dans le doute on ne coupe pas (« c. à soupe », « 5 Min. Backzeit », « 1.5 », parenthèses) :
// une phrase un peu longue se réduit à l'écran, une phrase coupée au mauvais endroit ne se comprend plus.

// Mots suivis d'un point qui ne finissent jamais une phrase (minuscules, sans le point).
const ABREVIATIONS = new Set(
  (
    'env ca cf ex etc max mini cuil cuill càs càc bzw evtl ggf inkl usw zb zzgl pck pkg msp stk ' +
    'approx tbsp tsp tbs oz lb lbs pkt vs eg ie cda cdta cdas cdtas aprox cucch pz qb circa eetl theel bijv ' +
    'evt resp msk tsk krm ung colh ст ч гр шт кг мл прибл напр см др стр ' +
    // thaï : unités toujours écrites avec un point, sans majuscule pour trancher
    'ชม มล มม ซม กก นท ชต ชช'
  ).split(' ')
);
// Unités : le point ferme la phrase si une majuscule suit (« 5 min. Servez ») ; sauf en allemand, où tous
// les noms ont une majuscule (« 5 Min. Backzeit »).
const UNITES = new Set(
  'min mn sec sek h g kg mg l dl cl ml cm mm std el tl uur мин сек час г л'.split(' ')
);

const FIN_LARGE = '。！？｡'; // japonais, chinois : pas d'espace après
const FIN_FORTE = '!?؟۔';
const FERMANTS = '»”"’\')]）」』】›';
const INVISIBLE = /[\u200e\u200f\u061c\u2066-\u2069]/;
const LETTRE = /[\p{L}\p{M}]/u;
const MINUSCULE = /\p{Ll}/u;

const MAJ_OU_SANS_CASSE = (ch) => !!ch && !MINUSCULE.test(ch);

/** Le point à l'indice i ferme-t-il une phrase ? */
function pointFinal(s, i, lang) {
  let j = i + 1;
  while (j < s.length && (FERMANTS.includes(s[j]) || INVISIBLE.test(s[j]))) j++;
  if (j >= s.length) return true;
  if (!/\s/.test(s[j])) return false; // « 1.5 », « c.à.s. »
  while (j < s.length && (/\s/.test(s[j]) || INVISIBLE.test(s[j]))) j++;
  if (j >= s.length) return true;
  if (!MAJ_OU_SANS_CASSE(s[j]) || /[,;:)\]–-]/.test(s[j])) return false;
  // mot juste avant le point
  let d = i;
  while (d > 0 && LETTRE.test(s[d - 1])) d--;
  const mot = s.slice(d, i).toLowerCase();
  if (!mot) return !/^[\s\d.]*$/.test(s.slice(0, i)); // « 1. Couper » : numéro, pas une phrase
  if (s[d - 1] === '°') return true; // « 180 °C. Puis »
  if (UNITES.has(mot) && /\d[\s\u2060]*$/.test(s.slice(0, d))) return lang !== 'de';
  if (ABREVIATIONS.has(mot)) return false;
  return [...mot].length > 1; // une seule lettre : « c. », « z. B. »
}

/** Fin de la première phrase (indice du premier caractère d'après), ou -1 s'il n'y en a qu'une. */
function finPremiere(s, lang) {
  let prof = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ('([（「『【'.includes(ch)) prof++;
    else if (')]）」』】'.includes(ch)) prof = Math.max(0, prof - 1);
    if (prof) continue;
    if (ch === '\n') return i;
    const large = FIN_LARGE.includes(ch);
    const forte = FIN_FORTE.includes(ch);
    if (!large && !forte && ch !== '.' && ch !== '…') continue;
    if (ch === '.' || ch === '…') {
      if (!pointFinal(s, i, lang)) continue;
    }
    let j = i + 1;
    while (j < s.length && (FERMANTS + FIN_LARGE + FIN_FORTE).includes(s[j])) j++;
    if (forte && j < s.length && !/\s/.test(s[j]) && !INVISIBLE.test(s[j])) continue;
    while (j < s.length && INVISIBLE.test(s[j])) j++;
    return j;
  }
  return -1;
}

/** Point final retiré d'un titre (« Coupez en lamelles »), sauf après une abréviation ou « … ». */
function sansPoint(s) {
  if (/[。｡]$/.test(s)) return s.slice(0, -1);
  if (!s.endsWith('.') || s.endsWith('..')) return s;
  const mot = (s.slice(0, -1).match(/[\p{L}\p{M}]+$/u) || [''])[0].toLowerCase();
  const degre = /°[CF]\.$/.test(s);
  if (!degre && mot && (ABREVIATIONS.has(mot) || [...mot].length === 1)) return s;
  return s.slice(0, -1);
}

/**
 * Texte d'une étape -> { titre, suite } : sa première phrase (sans le point final) et le reste ('' si rien).
 * Thaï sans ponctuation, phrase unique ou découpage douteux : tout le texte est le titre.
 */
export function premierePhrase(texte, lang) {
  const s = String(texte || '').trim();
  if (!s) return { titre: '', suite: '' };
  const fin = finPremiere(s, lang);
  const suite = fin > 0 ? s.slice(fin).trim() : '';
  if (!suite) return { titre: sansPoint(s), suite: '' };
  return { titre: sansPoint(s.slice(0, fin).trim()), suite };
}

/** Largeur approchée d'un texte en nombre de lettres latines (idéogrammes et kana : le double). */
export function longueurVue(texte) {
  let n = 0;
  for (const ch of String(texte || '')) {
    if (/[\p{M}\u200e\u200f\u2060-\u2069]/u.test(ch)) continue;
    n += /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/.test(ch) ? 2 : 1;
  }
  return n;
}
