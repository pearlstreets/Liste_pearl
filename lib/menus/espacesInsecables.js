// Une quantité et son unité restent sur la même ligne (« 190 °C », « 10 min », « 450 g ») : au rendu,
// l'espace entre le nombre et l'unité devient insécable. Les données des recettes ne changent pas.
const NBSP = '\u00A0';

// Unités courtes et mots d'unité (minutes, heures…) des 13 langues ; rien de collé derrière (« 2 gousses »,
// « 1 l'eau » et « 5 heures… » restent sécables sauf le mot d'unité entier).
const UNITES = [
  '°\\s?[CF]',
  '°',
  'kcal',
  'kg',
  'mg',
  'g',
  'ml',
  'cl',
  'dl',
  'l',
  'L',
  'cm',
  'mm',
  '%',
  'min\\.?',
  'Min\\.?',
  'minutes?',
  'Minuten?',
  'minut(?:os|i|en|er)?',
  'minuto',
  'h',
  'heures?',
  'Std\\.?',
  'Stunden?',
  'horas?',
  'ore',
  'uur',
  'timm(?:e|ar)',
  'tim',
  'мин(?:\\.|ут[аы]?)?',
  'час(?:а|ов)?',
  'ч',
  'кг',
  'мг',
  'г',
  'мл',
  'л',
  'см',
  'мм',
  'د(?:قائق|قيقة)?',
  'นาที',
  'ชั่วโมง',
  '分钟',
  '分',
  '小时',
  '時間',
  '秒',
].join('|');

// Lettre (latine, cyrillique, arabe) ou apostrophe collée derrière l'unité : ce n'est pas une unité.
const APRES = "(?![A-Za-zÀ-ÖØ-öø-ÿ\\u0400-\\u04FF\\u0600-\\u06FF'’])";

const NOMBRE_UNITE = new RegExp(`(\\d)[ \\u202F]+(?=(?:${UNITES})${APRES})`, 'g');
// « 1 h 30 » : l'heure et ses minutes restent ensemble.
const HEURE_MINUTES = /(\d[ \u00A0\u202F]h)[ \u202F]+(?=\d{1,2}(?!\d))/g;

/** Texte d'étape ou d'ingrédient : nombre et unité liés par une espace insécable. */
export function lierUnites(texte) {
  if (typeof texte !== 'string' || !texte) return texte;
  return texte.replace(NOMBRE_UNITE, `$1${NBSP}`).replace(HEURE_MINUTES, `$1${NBSP}`);
}

/** Quantité seule (« 450 g », « 1 c. à soupe ») : jamais coupée. */
export function lierQuantite(qte) {
  if (typeof qte !== 'string' || !qte) return qte;
  return qte.replace(/[ \u202F]+/g, NBSP);
}
