// Parses a free-form shopping-list string into [{ name, qty, unit }] items.
// Accepts separators: newline, comma, semicolon. Quantity forms accepted:
//   "3 pommes"  ·  "3 kg pommes"  ·  "pommes x 3"  ·  "pommes 250 g"
//   "pommes 3"  ·  "pommes 3x" ·  "pommes"  (qty defaults to 1, unit defaults to 'u')
// Virgule entre deux chiffres = décimale (« 1,5 kg farine » reste UN article).
// Nombre collé à des lettres (« Vitamine B12 ») ou nombre final sans « x » après un mot
// de complément (« Omega 3 », « Vitamine 3 ») ou au-delà de 99 (« Pain 400 ») : il reste dans le nom. Écritures sans
// espaces (chinois, japonais, coréen, thaï) : « 鸡蛋6 » garde la quantité 6.

import { autocorrectName } from '../utils/spellcheck';

// Canonical unit set used across the app. Keep in sync with App.js UNITS.
const UNIT_ALIASES = {
  u: 'u', un: 'u', pc: 'u', pcs: 'u', piece: 'u', pieces: 'u',
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg',
  g: 'g', gr: 'g', gram: 'g', grams: 'g', gramme: 'g', grammes: 'g',
  mg: 'mg',
  l: 'L', lt: 'L', ltr: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L',
  ml: 'mL', mls: 'mL',
  cl: 'cL',
  // Autres langues de l'app
  kilogramm: 'kg', kilogramo: 'kg', kilogramos: 'kg', quilo: 'kg', quilos: 'kg', chilo: 'kg',
  кг: 'kg', килограмм: 'kg', килограмма: 'kg', килограммов: 'kg', كغ: 'kg', كجم: 'kg', كيلو: 'kg', كيلوغرام: 'kg',
  gramm: 'g', gramo: 'g', gramos: 'g', grama: 'g', gramas: 'g', grammo: 'g', grammi: 'g',
  г: 'g', гр: 'g', грамм: 'g', грамма: 'g', граммов: 'g', غرام: 'g', جرام: 'g',
  litro: 'L', litros: 'L', litri: 'L', л: 'L', литр: 'L', литра: 'L', литров: 'L', لتر: 'L',
  мл: 'mL', مل: 'mL',
  stück: 'u', stk: 'u', stuk: 'u', stuks: 'u', шт: 'u', штук: 'u', штуки: 'u', штука: 'u',
};
// Unités des écritures sans espaces, collées au nombre et au nom (« 2公斤苹果 », « りんご2個 », « ไข่ 2 ฟอง »).
const UNITES_COLLEES = {
  公斤: 'kg', 千克: 'kg', キロ: 'kg', キログラム: 'kg', กก: 'kg', กิโล: 'kg', กิโลกรัม: 'kg', kg: 'kg',
  克: 'g', グラム: 'g', กรัม: 'g', g: 'g',
  升: 'L', リットル: 'L', ลิตร: 'L', l: 'L',
  毫升: 'mL', ミリリットル: 'mL', มล: 'mL', ml: 'mL',
  个: 'u', 個: 'u', こ: 'u', ลูก: 'u', ฟอง: 'u', ชิ้น: 'u',
};
const COLLEES_RX_SRC = Object.keys(UNITES_COLLEES).sort((a, b) => b.length - a.length).join('|');
const UNIT_RX_SRC = Object.keys(UNIT_ALIASES).sort((a, b) => b.length - a.length).join('|');
const QTY = '\\d+(?:[.,]\\d+)?';
// Caractères d'écritures sans espaces entre les mots (kana, han, hangul, thaï).
const SANS_ESPACE = '\\u0E00-\\u0E7F\\u3040-\\u30FF\\u3400-\\u9FFF\\uAC00-\\uD7AF\\uF900-\\uFAFF';
// Remplace temporairement la virgule décimale (chiffre,chiffre) pour ne pas couper dessus.
const VIRGULE_DECIMALE = '\u0000';
// Mots dont le nombre qui suit fait partie du produit (« Omega 3 » n'est pas 3 × Omega).
const RX_MOT_AVANT_NOMBRE_DU_NOM =
  /(?:^|\s)(?:omega|oméga|омега|vitamine|vitamin|vitamina|vitamini|витамин)$/iu;

// Nombre final sans « x » ni unité au-delà de ce plafond (« Pain 400 », « Pack 1000 ») : il
// reste dans le nom (grammage, format), ce n'est pas une quantité. « pommes 400x » reste 400.
const MAX_NOMBRE_FINAL_SANS_X = 99;

function normalizeQty(raw) {
  const n = parseFloat(String(raw).replace(',', '.'));
  if (!isFinite(n) || n <= 0) return 1;
  return Number.isInteger(n) ? n : Math.round(n * 100) / 100;
}
function normalizeUnit(raw) {
  if (!raw) return 'u';
  return UNIT_ALIASES[raw.toLowerCase()] || 'u';
}

/** `langue` : langue de l'app. Le correcteur ne connaît que le français (« Latte » deviendrait « laitue »). */
export function parseMulti(input, langue) {
  // Chiffres arabes (٢) lus comme des chiffres.
  const str = (input || '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).trim();
  const corriger = !langue || String(langue).toLowerCase().startsWith('fr');
  const l = String(langue || '').toLowerCase().slice(0, 2);
  if (!str) return [];
  const parts = str
    .replace(/(\d),(?=\d)/g, `$1${VIRGULE_DECIMALE}`)
    .split(/[\n,;，、；،؛]+/)
    .map((s) => s.split(VIRGULE_DECIMALE).join(',').trim())
    .filter(Boolean);
  const out = [];

  // Pre-compiled patterns (highest specificity first)
  const RX_QTY_UNIT_NAME = new RegExp(`^(${QTY})\\s*(${UNIT_RX_SRC})\\s+(.+)$`, 'i');
  const RX_NAME_QTY_UNIT = new RegExp(`^(.+?)\\s+(${QTY})\\s*(${UNIT_RX_SRC})$`, 'i');
  const RX_QTY_NAME = new RegExp(`^(${QTY})\\s+(.+)$`);
  // « x » détaché du nom (« pommes x 4 », « pommes x4 ») : « Mix 3 » n'est jamais « Mi » x 3.
  const RX_NAME_X_QTY = new RegExp(`^(.+?)\\s+[xX]\\s*(\\d+)$`);
  // Nombre final suivi de « x » (« pommes 3x »), jamais collé à une lettre latine (B12x).
  const RX_NAME_QTY = new RegExp(`^(.+?)\\s+(\\d+)\\s*[xX]$`);
  // Écritures sans espaces : nombre final collé au nom (« 鸡蛋6 », « 卵6x »).
  const RX_NAME_QTY_SANS_ESPACE = new RegExp(`^(.*[${SANS_ESPACE}])\\s*(\\d+)\\s*[xX]?$`);
  // Nombre final détaché, sans « x » (« pommes 3 », « oeufs 12 ») ; B12 collé n'y entre pas.
  const RX_NAME_NOMBRE = new RegExp(`^(.+?)\\s+(\\d+)$`);

  // Unités collées : le nom qui suit doit être dans une écriture sans espaces (« 500g牛肉 », jamais « 2 gâteaux »).
  const RX_QTY_COLLEE_NOM = new RegExp(`^(${QTY})\\s*(${COLLEES_RX_SRC})(?:の)?\\s*([${SANS_ESPACE}].*)$`, 'i');
  const RX_NOM_QTY_COLLEE = new RegExp(`^(.*[${SANS_ESPACE}])\\s*(${QTY})\\s*(${COLLEES_RX_SRC})$`, 'i');

  for (const brut of parts) {
    // Unités qui veulent dire autre chose ailleurs : « 2 st äpplen » (pièces, suédois), « 2 chili di mele » (kilos, italien).
    let part = brut;
    if (l === 'sv') part = brut.replace(/(\d)\s*st(?=\s|$)/i, '$1 pcs');
    else if (l === 'it') part = brut.replace(/(\d)\s*chili(?=\s|$)/i, '$1 kg');
    let m, name = null, qty = 1, unit = 'u';
    if ((m = part.match(RX_QTY_COLLEE_NOM))) {
      qty = normalizeQty(m[1]); unit = UNITES_COLLEES[m[2].toLowerCase()] || 'u'; name = m[3].trim();
    } else if ((m = part.match(RX_NOM_QTY_COLLEE))) {
      name = m[1].trim(); qty = normalizeQty(m[2]); unit = UNITES_COLLEES[m[3].toLowerCase()] || 'u';
    } else if ((m = part.match(RX_QTY_UNIT_NAME))) {
      qty = normalizeQty(m[1]); unit = normalizeUnit(m[2]); name = m[3].trim();
    } else if ((m = part.match(RX_NAME_QTY_UNIT))) {
      name = m[1].trim(); qty = normalizeQty(m[2]); unit = normalizeUnit(m[3]);
    } else if ((m = part.match(RX_QTY_NAME))) {
      qty = normalizeQty(m[1]); name = m[2].trim();
    } else if ((m = part.match(RX_NAME_X_QTY))) {
      name = m[1].trim(); qty = normalizeQty(m[2]);
    } else if ((m = part.match(RX_NAME_QTY)) || (m = part.match(RX_NAME_QTY_SANS_ESPACE))) {
      const n = m[1].trim();
      if (n) { name = n; qty = normalizeQty(m[2]); }
    } else if (
      (m = part.match(RX_NAME_NOMBRE)) &&
      Number(m[2]) > 0 &&
      Number(m[2]) <= MAX_NOMBRE_FINAL_SANS_X &&
      !RX_MOT_AVANT_NOMBRE_DU_NOM.test(m[1].trim())
    ) {
      name = m[1].trim(); qty = normalizeQty(m[2]);
    } else {
      name = part;
    }
    if (!name) continue;
    if (corriger) name = autocorrectName(name);
    // Le serveur refuse toute la liste au-delà de 200 caractères pour un nom.
    out.push({ name: name.slice(0, 200), qty, unit });
  }
  return out;
}
