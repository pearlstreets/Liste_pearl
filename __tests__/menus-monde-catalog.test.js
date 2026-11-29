// Segment monde du catalogue : cases a la suite du segment genere, identifiants w-<base36> stables, segment
// absent ou corrompu ignore (le segment genere reste intact). Donnees : data/menus/monde-fixture (25 recettes
// it/mx/sn construites par build-monde.js --fixture) et scripts/menus-gen/monde/fixture-lots (leur source).
import fs from 'fs';
import path from 'path';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import {
  getCore,
  rowFromId,
  idFromRow,
  isGeneratedId,
  isMondeId,
  catalogStatus,
} from '../lib/menus/catalog';
import { getCatalog, getTexts, resetMenusCache } from '../lib/menus/recipes';
import { titleWithFallback } from '../lib/menus/packs';
import { buildTitleIndex, filterMask } from '../lib/menus/searchIndex';

const gen = () => ({
  meta: require('../data/menus/gen/meta.js'),
  hdr: require('../data/menus/gen/hdr.js'),
  loaders: require('../data/menus/gen/loaders.js'),
});
const genFixture = () => ({
  meta: require('../data/menus/gen-fixture/meta.js'),
  hdr: require('../data/menus/gen-fixture/hdr.js'),
  loaders: require('../data/menus/gen-fixture/loaders.js'),
});
const monde = () => ({
  meta: require('../data/menus/monde-fixture/meta.js'),
  loaders: require('../data/menus/monde-fixture/loaders.js'),
});
const avecMonde = (g, m = monde()) => ({ ...g, monde: m });

function utiliser(src) {
  resetMenusCache();
  setGenSource(src);
}
afterEach(() => {
  setGenSource(null);
  resetGenSource();
  resetMenusCache();
});

const LOTS = path.join(__dirname, '..', 'scripts', 'menus-gen', 'monde', 'fixture-lots');
const REG = require('../scripts/menus-gen/monde/fixture-registry.json');
function lots() {
  const out = new Map();
  for (const pays of fs.readdirSync(LOTS))
    for (const f of fs.readdirSync(path.join(LOTS, pays)))
      if (/^recettes-.*\.js$/.test(f))
        for (const r of require(path.join(LOTS, pays, f))) out.set(`${pays}/${r.id}`, { pays, r });
  return out;
}
const parseIng = (s) =>
  s.split(',').map((x) => {
    const p = x.trim().split(/\s+/);
    return { key: p.slice(0, -2).join(' '), qty: Number(p[p.length - 2]), unit: p[p.length - 1] };
  });

describe('identifiants', () => {
  test('format w-<base36>', () => {
    expect(isGeneratedId('w-0')).toBe(true);
    expect(isMondeId('w-1a')).toBe(true);
    expect(isMondeId('g-1a')).toBe(false);
    expect(isGeneratedId('w-')).toBe(false);
  });

  test('cases a partir de MONDE_BASE = ceil(Ngen / SHARD) * SHARD, remplissage retire', () => {
    utiliser(avecMonde(gen()));
    const c = getCore();
    expect(c.status).toBe('ready');
    const base = Math.ceil(c.genN / c.SHARD) * c.SHARD;
    expect(c.mondeBase).toBe(base);
    expect(c.mondeN).toBe(25);
    expect(c.N).toBe(base + 25);
    for (let i = c.genN; i < base; i++) expect(c.cols.flags[i] & 4).toBe(4);
    expect(rowFromId('w-0')).toBe(base);
    expect(rowFromId('w-o')).toBe(base + 24);
    expect(rowFromId('w-p')).toBe(-1);
    expect(rowFromId('w-00')).toBe(-1);
    expect(idFromRow(base + 10)).toBe('w-a');
    expect(idFromRow(5)).toBe('g-5');
    expect(rowFromId(`g-${base.toString(36)}`)).toBe(-1); // un g- ne designe jamais une case du monde
    const cat = getCatalog();
    expect(cat.has(`g-${(c.genN + 1).toString(36)}`)).toBe(false);
    expect(catalogStatus().alive).toBe(c.alive);
  });
});

describe('aller-retour sur la fixture', () => {
  test('chaque recette du lot se relit a l identique', () => {
    utiliser(avecMonde(gen()));
    const cat = getCatalog();
    const src = lots();
    const fr = getTexts('fr');
    const en = getTexts('en');
    let vus = 0;
    for (const [cle, n] of Object.entries(REG)) {
      const x = src.get(cle);
      if (!x) continue;
      const id = `w-${n.toString(36)}`;
      const r = cat.get(id);
      expect(r).toBeTruthy();
      expect(r.id).toBe(id);
      expect(r.origin).toBe('monde');
      expect(r.pays).toBe(x.pays);
      expect(r.generated).toBe(true);
      expect(r.course).toBe(x.r.course);
      expect(r.timeMin).toBe(Math.ceil(x.r.timeMin / 5) * 5);
      expect(r.difficulty).toBe(x.r.difficulty);
      expect(r.kcal).toBe(Math.round(x.r.kcal / 10) * 10);
      expect(r.protein).toBe(Math.round(x.r.protein));
      expect(r.keepDays).toBe(x.r.keepDays);
      expect(r.leftoverOk).toBe(!!x.r.leftoverOk);
      expect(r.freezable).toBe(!!x.r.freezable);
      for (const t of x.r.tags) expect(r.tags).toContain(t); // + regimes deduits par build-monde
      expect(r.ingredients.map((l) => [l.key, l.qty, l.unit])).toEqual(
        parseIng(x.r.ing).map((l) => [l.key, l.qty, l.unit])
      );
      const timers = {};
      const kinds = {};
      for (const [k, v] of Object.entries(x.r.timers || {})) {
        timers[k] = v[0];
        kinds[k] = v[1];
      }
      expect(r.stepTimers).toEqual(timers);
      expect(r.stepKinds).toEqual(kinds);
      expect(r.ovenTempC).toBe(x.r.oven ? Math.round(x.r.oven / 5) * 5 : 0);
      expect(fr.recipeTitle(id)).toBe(x.r.t.fr[0]);
      expect(en.recipeTitle(id)).toBe(x.r.t.en[0]);
      vus++;
    }
    expect(vus).toBe(25);
  });

  test('segment genere inchange par l ajout du monde', () => {
    utiliser(gen());
    const cat = getCatalog();
    const ids = [0, 1, 777, 5000, 11580].map((r) => `g-${r.toString(36)}`);
    const avant = ids.map((id) => JSON.stringify(cat.get(id)));
    const titres = ids.map((id) => getTexts('de').recipeTitle(id));
    const sizeGen = cat.size;
    utiliser(avecMonde(gen()));
    const cat2 = getCatalog();
    expect(ids.map((id) => JSON.stringify(cat2.get(id)))).toEqual(avant);
    expect(ids.map((id) => getTexts('de').recipeTitle(id))).toEqual(titres);
    expect(cat2.size).toBe(sizeGen + 25);
  });

  test('titres : langue, puis anglais, puis francais', () => {
    utiliser(avecMonde(gen()));
    const c = getCore();
    // de n'est pas embarque et le CDN n'est pas charge : repli sur l'anglais
    expect(titleWithFallback(c.mondeBase, 'de')).toBe(getTexts('en').recipeTitle('w-0'));
    expect(getTexts('de').recipeTitle('w-0')).toBe(getTexts('en').recipeTitle('w-0'));
    // etapes absentes de la memoire : texte « etapes indisponibles », jamais d'exception
    expect(getTexts('fr').recipeSteps('w-0')).toHaveLength(1);
  });

  test('recherche et favoris couvrent le monde', () => {
    utiliser(avecMonde(gen()));
    const c = getCore();
    const idx = buildTitleIndex('fr');
    expect(idx.blocks).toHaveLength(c.nBlocks);
    expect(idx.blocks[c.nBlocks - 1].blob).toContain('cacio e pepe');
    const mask = filterMask(c, { favoritesOnly: true, favorites: ['w-2', 'g-3'] });
    expect(mask[c.mondeBase + 2]).toBe(1);
    expect(mask[3]).toBe(1);
  });
});

describe('stabilite et robustesse', () => {
  test('les ids w- ne changent pas si le segment genere grossit', () => {
    utiliser(avecMonde(genFixture()));
    const petit = getCore();
    const a = ['w-0', 'w-9', 'w-o'].map((id) => getCatalog().get(id));
    expect(petit.mondeBase).toBe(2048);
    utiliser(avecMonde(gen()));
    const grand = getCore();
    expect(grand.mondeBase).toBeGreaterThan(petit.mondeBase);
    const b = ['w-0', 'w-9', 'w-o'].map((id) => getCatalog().get(id));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  const casses = {
    'colonne tronquee': (m) => ({
      meta: m.meta,
      loaders: { ...m.loaders, hdr: (k) => ({ ...m.loaders.hdr(k), kcal: 'AA' }) },
    }),
    'HASH invalide': (m) => ({ meta: { ...m.meta, HASH: '../x' }, loaders: m.loaders }),
    'ingredients incompatibles': (m) => ({
      meta: { ...m.meta, ING_KEYS: 'zzz\n' + m.meta.ING_KEYS },
      loaders: m.loaders,
    }),
    'hdr qui leve': (m) => ({
      meta: m.meta,
      loaders: {
        ...m.loaders,
        hdr: () => {
          throw new Error('x');
        },
      },
    }),
    'meta absente': () => ({ meta: null, loaders: null }),
  };
  test.each(Object.keys(casses))('segment corrompu ignore : %s', (nom) => {
    utiliser(gen());
    const sizeGen = getCatalog().size;
    utiliser(avecMonde(gen(), casses[nom](monde())));
    const c = getCore();
    expect(c.status).toBe('ready');
    expect(c.mondeN).toBe(0);
    expect(c.mondeReason).not.toBe('');
    expect(getCatalog().size).toBe(sizeGen);
    expect(getCatalog().get('w-0')).toBeUndefined();
    expect(getCatalog().get('g-0')).toBeTruthy();
  });

  test('bloc de lignes du monde illisible : seules ses recettes manquent', () => {
    const m = monde();
    utiliser(avecMonde(gen(), { meta: m.meta, loaders: { ...m.loaders, lines: () => 'AB' } }));
    const cat = getCatalog();
    expect(cat.get('w-0')).toBeUndefined();
    expect(cat.get('g-0')).toBeTruthy();
    expect(getCore().status).toBe('ready');
  });
});
