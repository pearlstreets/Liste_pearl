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
};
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

export function parseMulti(input) {
  const str = (input || '').trim();
  if (!str) return [];
  const parts = str
    .replace(/(\d),(?=\d)/g, `$1${VIRGULE_DECIMALE}`)
    .split(/[\n,;]+/)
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

  for (const part of parts) {
    let m, name = null, qty = 1, unit = 'u';
    if ((m = part.match(RX_QTY_UNIT_NAME))) {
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
    name = autocorrectName(name);
    out.push({ name, qty, unit });
  }
  return out;
}
