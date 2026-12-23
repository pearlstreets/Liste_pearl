// Code-barres d'un produit (EAN-13, EAN-8, UPC-A, UPC-E) -> nom (et calories pour 100 g) :
//   1. catalogue des boutiques déjà en cache (champ gtin des produits) ;
//   2. sinon Open Food Facts (délai 8 s) ;
//   3. sinon null : l'écran propose de saisir le nom.
// Aucune exception ne sort d'ici.

export const DELAI_OFF_MS = 8000;
export const TYPES_CODES = ['ean13', 'ean8', 'upc_a', 'upc_e'];
const URL_OFF = 'https://world.openfoodfacts.org/api/v2/product/';
const CHAMPS_OFF = 'product_name,generic_name,brands,nutriments';

/** Chiffres seuls du code lu, ou ''. */
export function normaliserCode(code) {
  return typeof code === 'string' || typeof code === 'number'
    ? String(code).replace(/\D/g, '')
    : '';
}

/** Clé de contrôle GTIN (modulo 10) juste. */
function cleJuste(c) {
  let somme = 0;
  for (let i = c.length - 2, poids = 3; i >= 0; i--, poids = poids === 3 ? 1 : 3)
    somme += Number(c[i]) * poids;
  return (10 - (somme % 10)) % 10 === Number(c[c.length - 1]);
}

/** Code produit valable : 8, 12, 13 ou 14 chiffres, clé de contrôle juste. */
export function estCodeProduit(code) {
  const c = normaliserCode(code);
  return [8, 12, 13, 14].includes(c.length) && cleJuste(c);
}

/**
 * Code produit porté par un QR code : lien GS1 (« …/01/03017620422003… »), forme « (01)… » ou chiffres seuls.
 * '' si le QR mène ailleurs (site, wifi, menu…).
 */
export function codeDepuisQR(texte) {
  const s = typeof texte === 'string' ? texte.trim() : '';
  const m = /^\d{8,14}$/.test(s) ? [s, s] : s.match(/(?:\/01\/|\(01\))(\d{8,14})(?!\d)/);
  return m && estCodeProduit(m[1]) ? m[1] : '';
}

/** Formes équivalentes d'un même code (UPC-A 12 chiffres = EAN-13 précédé d'un 0, GTIN-14). */
export function formesDuCode(code) {
  const c = normaliserCode(code);
  if (!c) return [];
  const sansZeros = c.replace(/^0+/, '');
  const out = new Set([c]);
  if (sansZeros.length >= 8) {
    out.add(sansZeros);
    for (const n of [12, 13, 14]) if (sansZeros.length <= n) out.add(sansZeros.padStart(n, '0'));
  }
  return [...out];
}

/** Produit des boutiques en cache dont le gtin correspond : { nom, produit, boutique } ou null. */
export function chercherDansBoutiques(code, boutiques) {
  const formes = new Set(formesDuCode(code));
  if (!formes.size || !Array.isArray(boutiques)) return null;
  for (const b of boutiques) {
    const produits = b && Array.isArray(b.products) ? b.products : [];
    for (const p of produits) {
      if (!p || !p.gtin) continue;
      if (formesDuCode(p.gtin).some((f) => formes.has(f))) {
        const nom = typeof p.name === 'string' ? p.name.trim() : '';
        if (nom) return { nom, produit: p, boutique: b };
      }
    }
  }
  return null;
}

const nombre = (v) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
};

/** Valeur pour 100 g ramenée à la quantité mangée (g), à `decimales` près ; null si l'une des deux manque. */
export function pourQuantite(v100, grammes, decimales = 0) {
  const v = nombre(v100);
  const g = nombre(typeof grammes === 'string' ? grammes.trim() || null : grammes);
  if (v === null || g === null || g <= 0) return null;
  const p = 10 ** decimales;
  return Math.round(((v * g) / 100) * p) / p;
}

/** Réponse Open Food Facts -> { nom, marque, kcal100, prot100 } ou null (produit inconnu ou sans nom). */
export function lireFicheOFF(json, lang) {
  if (!json || typeof json !== 'object' || !json.product || typeof json.product !== 'object')
    return null;
  if (json.status === 0 || json.status === 'failure') return null;
  const p = json.product;
  const l = typeof lang === 'string' ? lang.slice(0, 2).toLowerCase() : '';
  const texte = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const nom = texte(l && p[`product_name_${l}`]) || texte(p.product_name) || texte(p.generic_name);
  if (!nom) return null;
  const n = p.nutriments && typeof p.nutriments === 'object' ? p.nutriments : {};
  let kcal = nombre(n['energy-kcal_100g']);
  if (kcal === null) {
    const kj = nombre(n['energy-kj_100g']) ?? nombre(n.energy_100g);
    if (kj !== null) kcal = kj / 4.184;
  }
  const prot = nombre(n.proteins_100g);
  return {
    nom,
    marque: texte(p.brands).split(',')[0].trim(),
    kcal100: kcal === null ? null : Math.round(kcal),
    prot100: prot === null ? null : Math.round(prot * 10) / 10,
  };
}

/** Fiche Open Food Facts du code : { nom, marque, kcal100, prot100 } ou null (inconnu, hors ligne, 8 s dépassées). */
export async function chercherOpenFoodFacts(
  code,
  { lang, fetchImpl, delaiMs = DELAI_OFF_MS } = {}
) {
  const c = normaliserCode(code);
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!c || !f) return null;
  const l = typeof lang === 'string' ? lang.slice(0, 2).toLowerCase() : '';
  const champs = l ? `${CHAMPS_OFF},product_name_${l}` : CHAMPS_OFF;
  let ctrl = null;
  try {
    ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  } catch {
    ctrl = null;
  }
  let minuteur = null;
  const delai = new Promise((resolve) => {
    minuteur = setTimeout(() => {
      try {
        if (ctrl) ctrl.abort();
      } catch {}
      resolve(null);
    }, delaiMs);
  });
  const appel = (async () => {
    try {
      const r = await f(`${URL_OFF}${c}.json?fields=${champs}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'PearlList/1.0 (mobile)' },
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!r || !r.ok) return null;
      return lireFicheOFF(await r.json(), l);
    } catch {
      return null;
    }
  })();
  try {
    return await Promise.race([appel, delai]);
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Code lu -> { source: 'catalogue' | 'off', nom, kcal100, prot100 } ou null (rien trouvé).
 * avecNutrition : Open Food Facts est interrogé même si le catalogue connaît le produit (calories) ;
 * le nom du catalogue sert alors de repli.
 */
export async function produitDepuisCode(
  code,
  { boutiques, lang, fetchImpl, delaiMs, avecNutrition = false } = {}
) {
  const c = normaliserCode(code);
  if (!c) return null;
  const cat = chercherDansBoutiques(c, boutiques);
  const duCatalogue = cat
    ? { source: 'catalogue', nom: cat.nom, kcal100: null, prot100: null }
    : null;
  if (duCatalogue && !avecNutrition) return duCatalogue;
  const off = await chercherOpenFoodFacts(c, { lang, fetchImpl, delaiMs });
  if (off) return { source: 'off', nom: off.nom, kcal100: off.kcal100, prot100: off.prot100 };
  return duCatalogue;
}
