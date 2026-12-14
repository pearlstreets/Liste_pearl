// Levee du plafond de 512 ingredients : le catalogue genere lit ING_BITS dans meta (9 par defaut, 9 a 12).
// La fixture (data/menus/gen-fixture, ING_BITS de sa meta) est reencodee en memoire en 9 bits (ancien format, table
// ramenee a 512 ingredients), puis en 10 et 12 bits avec des ingredients deplaces au-dela de l'indice 511 : chaque
// recette decodee doit etre identique a celle de l'ancien format.
import { readInt, writeInt } from '../lib/menus/b64';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { idFromRow, initCatalog } from '../lib/menus/catalog';
import { getCatalog, getCatalogStatus, resetMenusCache } from '../lib/menus/recipes';

const base = () => ({
  meta: require('../data/menus/gen-fixture/meta.js'),
  hdr: require('../data/menus/gen-fixture/hdr.js'),
  loaders: require('../data/menus/gen-fixture/loaders.js'),
});

function utiliser(src) {
  resetMenusCache();
  setGenSource(src);
}

afterEach(() => {
  setGenSource(null);
  resetGenSource();
  resetMenusCache();
});

function toutDecoder(src) {
  utiliser(src);
  const cat = getCatalog();
  initCatalog();
  expect(getCatalogStatus()).toBe('ready');
  const out = [];
  for (let i = 0; i < src.meta.N; i++) {
    const r = cat.get(idFromRow(i));
    out.push(r ? JSON.stringify(r) : null);
  }
  return out;
}

// Reecrit les lignes et les colonnes main1/main2 avec `ingBits` bits d'ingredient et `nIng` ingredients au total :
// les cles reelles sont permutees pour que certaines tombent au-dela de 511 (cles factices aux places liberees).
// nIng plus petit que la table : les cles en trop sont retirees (aucune ne doit servir dans la fixture).
function reencoder(src, ingBits, nIng) {
  const m = src.meta;
  const srcBits = m.ING_BITS || 9;
  const ING = m.ING_KEYS.split('\n');
  const nouv = ING.slice(0, nIng);
  for (let i = ING.length; i < nIng; i++) nouv.push(`ingredient-factice-${i}`);
  // Les 40 premiers ingredients passent en fin de table (indices >= 512 des que nIng > 552).
  for (let k = 0; k < 40; k++) {
    const j = nIng - 1 - k;
    [nouv[k], nouv[j]] = [nouv[j], nouv[k]];
  }
  const indexNouv = new Map(nouv.map((key, i) => [key, i]));
  const vers = (ix) => {
    const j = indexNouv.get(ING[ix]);
    if (j === undefined) throw new Error(`ingredient ${ING[ix]} retire de la table mais utilise`);
    return j;
  };
  const nPairs = m.PAIRS.split('|').length;
  const LW = nPairs > 1 << (17 - ingBits) ? 4 : 3;
  const PB = 6 * LW - 1 - ingBits;
  const w = Object.fromEntries(m.FIELDS);
  const lire = (nom, i) => readInt(src.hdr[nom], i * w[nom], w[nom]);
  const hdr = { ...src.hdr };
  for (const nom of ['main1', 'main2']) {
    let s = '';
    for (let i = 0; i < m.N; i++) {
      const v = lire(nom, i);
      s += writeInt(v > 0 ? vers(v - 1) + 1 : 0, w[nom]);
    }
    hdr[nom] = s;
  }
  const nBlocs = Math.ceil(m.N / m.SHARD);
  const blocs = [];
  for (let b = 0; b < nBlocs; b++) {
    const t = src.loaders.lines(b);
    let s = '';
    for (let p = 0; p < t.length; p += m.LINE_W) {
      const v = readInt(t, p, m.LINE_W);
      const ing = v % Math.pow(2, srcBits);
      const pair = Math.floor(v / Math.pow(2, srcBits)) % (1 << m.PAIR_BITS);
      const opt = Math.floor(v / Math.pow(2, srcBits + m.PAIR_BITS)) & 1;
      s += writeInt(vers(ing) + pair * Math.pow(2, ingBits) + opt * Math.pow(2, ingBits + PB), LW);
    }
    blocs.push(s);
  }
  return {
    meta: { ...m, ING_BITS: ingBits, LINE_W: LW, PAIR_BITS: PB, ING_KEYS: nouv.join('\n') },
    hdr,
    loaders: { ...src.loaders, lines: (b) => (b >= 0 && b < nBlocs ? blocs[b] : null) },
  };
}

// Ancien format : la fixture reencodee en 9 bits sur une table de 512 ingredients.
const ancien = () => reencoder(base(), 9, 512);

test('ancien format sans ING_BITS : lu en 9 bits, memes recettes', () => {
  const src = ancien();
  const attendu = toutDecoder(src);
  expect(attendu).toEqual(toutDecoder(base()));
  const { ING_BITS, ...sans } = src.meta;
  expect(toutDecoder({ ...src, meta: sans })).toEqual(attendu);
});

test.each([
  [10, 700],
  [10, 1024],
  [12, 3000],
])('%i bits, %i ingredients : memes recettes que le format 9 bits', (ingBits, nIng) => {
  const src = ancien();
  const attendu = toutDecoder(src);
  expect(attendu.filter(Boolean).length).toBeGreaterThan(10);
  const neuf = reencoder(src, ingBits, nIng);
  expect(neuf.meta.ING_KEYS.split('\n').indexOf(src.meta.ING_KEYS.split('\n')[0])).toBeGreaterThan(511);
  expect(toutDecoder(neuf)).toEqual(attendu);
});

test.each([
  ['ING_BITS trop petit pour la table', (m) => ({ ...m, ING_BITS: 9 })],
  ['ING_BITS hors de 9 a 12', (m) => ({ ...m, ING_BITS: 13 })],
  ['ING_BITS non entier', (m) => ({ ...m, ING_BITS: '10' })],
  ['ligne trop courte pour ING_BITS + PAIR_BITS', (m) => ({ ...m, PAIR_BITS: 8 })],
])('meta incoherente (%s) : mode degrade, jamais d exception', (_nom, casse) => {
  const neuf = reencoder(base(), 10, 700);
  utiliser({ ...neuf, meta: casse(neuf.meta) });
  expect(() => getCatalog()).not.toThrow();
  expect(() => initCatalog()).not.toThrow();
  expect(getCatalogStatus()).toBe('degraded');
});
