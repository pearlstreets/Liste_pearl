// Texte dicté -> texte de saisie lu par lib/parseMulti.js : « 2 pommes et du lait » devient
// « 2 pommes, lait ». Les mots de liaison deviennent des virgules, les articles de tête tombent et les
// petits nombres écrits en lettres deviennent des chiffres. Module pur, jamais d'exception.
import { parseMulti } from './parseMulti';

// Mots qui séparent deux articles, par langue (mots entiers).
const LIAISONS = {
  fr: ['et', 'puis'],
  en: ['and', 'then', 'plus'],
  es: ['y', 'e', 'más'],
  de: ['und', 'dann'],
  it: ['e', 'ed', 'poi'],
  nl: ['en', 'dan'],
  pt: ['e', 'mais'],
  ru: ['и', 'а также', 'ещё'],
  sv: ['och', 'sen'],
  ar: ['و'],
  th: ['และ', 'กับ'],
};
// Langues écrites sans espace : séparateurs cherchés tels quels dans le texte.
const LIAISONS_COLLEES = {
  zh: ['还有', '以及', '、'],
  ja: ['それから', '、'],
  th: ['และ'],
};
// Liaison d'un seul caractère, qui existe aussi DANS des mots (« 和牛 », « とうふ ») : ces mots sont protégés, et
// le caractère ne coupe que s'il suit un article (jamais en tête de morceau).
const LIAISONS_AMBIGUES = {
  zh: { car: '和', mots: /日本和牛|澳洲和牛|和风|和果子|温和|柔和/g },
  ja: {
    car: 'と',
    mots: /なっとう|さといも|とうもろこし|とうふ|とうがらし|とうにゅう|とうがん|とり(?!んご)|とんかつ|とんこつ|とろろ|とまと|ところてん|ひとくち|ひとつ/g,
  },
};
function couperAmbigu(texte, l) {
  const regle = LIAISONS_AMBIGUES[l];
  if (!regle) return texte;
  const proteges = new Set();
  texte.replace(regle.mots, (mot, pos) => {
    for (let i = 0; i < mot.length; i += 1) proteges.add(pos + i);
    return mot;
  });
  let out = '';
  for (let i = 0; i < texte.length; i += 1) {
    const avant = out[out.length - 1];
    const suitUnArticle = !!avant && !/[\s\d,，、]/.test(avant);
    out += texte[i] === regle.car && !proteges.has(i) && suitUnArticle ? ',' : texte[i];
  }
  return out;
}
// Articles en tête d'un article (« du lait » -> « lait »).
const ARTICLES = {
  fr: ["de l'", "d'", 'de la', 'du', 'des', 'de', 'un', 'une', 'le', 'la', 'les', "l'"],
  en: ['some', 'a', 'an', 'the'],
  es: ['unos', 'unas', 'un', 'una', 'el', 'la', 'los', 'las'],
  de: ['einen', 'eine', 'ein', 'etwas'],
  it: [
    'degli',
    'delle',
    'della',
    'dello',
    'dei',
    'del',
    'uno',
    'una',
    'un',
    'il',
    'lo',
    'la',
    'gli',
    'le',
    "l'",
  ],
  nl: ['een', 'wat', 'de', 'het'],
  pt: ['umas', 'uns', 'uma', 'um', 'os', 'as', 'o', 'a'],
  sv: ['en', 'ett', 'lite'],
};
// Petits nombres en lettres (2 à 12) en tête d'un article.
const NOMBRES = {
  fr: ['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'],
  en: ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
  es: ['dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'],
  de: ['zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'],
  it: [
    'due',
    'tre',
    'quattro',
    'cinque',
    'sei',
    'sette',
    'otto',
    'nove',
    'dieci',
    'undici',
    'dodici',
  ],
  nl: ['twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf'],
  pt: ['dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'],
  sv: ['två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv'],
};

const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const court = (lang) => (typeof lang === 'string' ? lang.slice(0, 2).toLowerCase() : 'fr');

function nettoyerMorceau(m, l) {
  let s = m
    .trim()
    .replace(/[.!?。！？]+$/u, '')
    .trim();
  if (!s) return '';
  const nombres = NOMBRES[l] || [];
  const premier = s.split(/\s+/)[0].toLowerCase();
  const rang = nombres.indexOf(premier);
  if (rang >= 0) s = `${rang + 2}${s.slice(premier.length)}`;
  // Article juste après une quantité (« 2 des pommes ») ou en tête.
  for (const a of ARTICLES[l] || []) {
    const fin = a.endsWith("'") ? '' : '\\s+';
    const rx = new RegExp(`^((?:\\d+(?:[.,]\\d+)?\\s+)?)${echapper(a)}${fin}(?=\\S)`, 'iu');
    if (rx.test(s)) {
      s = s.replace(rx, '$1');
      break;
    }
  }
  return s.trim();
}

/** Texte dicté -> « a, b, c » prêt pour parseMulti. */
export function texteDicteVersListe(texte, lang) {
  if (typeof texte !== 'string') return '';
  const l = court(lang);
  let s = texte.replace(/\s+/g, ' ').trim();
  if (!s) return '';
  for (const sep of LIAISONS_COLLEES[l] || []) s = s.split(sep).join(',');
  s = couperAmbigu(s, l);
  const mots = LIAISONS[l] || [];
  if (mots.length) {
    const rx = new RegExp(`(^|\\s)(?:${mots.map(echapper).join('|')})(?=\\s|$)`, 'giu');
    s = s.replace(rx, ',');
  }
  // Virgule entre deux chiffres = décimale (« 1,5 kg de farine ») : protégée avant la coupe.
  return s
    .replace(/(\d),(?=\d)/g, '$1\u0000')
    .split(/[,;\n，；،؛]+/)
    .map((m) => nettoyerMorceau(m.split('\u0000').join(','), l))
    .filter(Boolean)
    .join(', ');
}

/** Texte dicté -> [{ name, qty, unit }] (mêmes articles qu'une saisie au clavier). */
export function articlesDictes(texte, lang) {
  try {
    return parseMulti(texteDicteVersListe(texte, lang), lang);
  } catch {
    return [];
  }
}
