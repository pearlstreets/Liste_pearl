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
  zh: ['还有', '以及', '和', '、'],
  ja: ['それから', 'と', '、'],
  th: ['และ'],
};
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
  const mots = LIAISONS[l] || [];
  if (mots.length) {
    const rx = new RegExp(`(^|\\s)(?:${mots.map(echapper).join('|')})(?=\\s|$)`, 'giu');
    s = s.replace(rx, ',');
  }
  // Virgule entre deux chiffres = décimale (« 1,5 kg de farine ») : protégée avant la coupe.
  return s
    .replace(/(\d),(?=\d)/g, '$1\u0000')
    .split(/[,;\n]+/)
    .map((m) => nettoyerMorceau(m.split('\u0000').join(','), l))
    .filter(Boolean)
    .join(', ');
}

/** Texte dicté -> [{ name, qty, unit }] (mêmes articles qu'une saisie au clavier). */
export function articlesDictes(texte, lang) {
  try {
    return parseMulti(texteDicteVersListe(texte, lang));
  } catch {
    return [];
  }
}
