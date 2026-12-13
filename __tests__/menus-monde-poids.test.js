// Segment monde : poids embarque, temps de construction et plan sur un catalogue agrandi, manifeste des photos.
// Catalogue agrandi : les 25 recettes de data/menus/monde-fixture recopiees jusqu'a 6 000 cases (3 blocs).
import fs from 'fs';
import path from 'path';
import { readInt } from '../lib/menus/b64';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { initCatalogAsync, getCore } from '../lib/menus/catalog';
import { getCatalog, getIngredients, resetMenusCache } from '../lib/menus/recipes';
import { generatePlan } from '../lib/menus/planner';
import { parseManifest, hasRecipePhoto, serializeManifest } from '../lib/menus/photoManifest';

// Seuils de temps multipliés par MARGE : machine chargée (autres suites en parallèle) = mesures plusieurs fois plus longues.
// PERF_FACTEUR force le facteur (ex. PERF_FACTEUR=1 pour retrouver les seuils stricts) ; sinon 3 (5 en CI),
// relevé à la charge par cœur (os.loadavg) quand la machine est saturée : les seuils gardent leur intérêt au repos.
const MARGE =
  Number(process.env.PERF_FACTEUR) ||
  Math.max(
    process.env.CI ? 5 : 3,
    Math.ceil(require('os').loadavg()[0] / require('os').cpus().length)
  );
const DIR = path.join(__dirname, '..', 'data', 'menus', 'monde');

const gen = () => ({
  meta: require('../data/menus/gen/meta.js'),
  hdr: require('../data/menus/gen/hdr.js'),
  loaders: require('../data/menus/gen/loaders.js'),
});

/** Segment monde de n cases : la case i reprend la recette i % 25 de la fixture. */
function agrandir(n) {
  const meta = require('../data/menus/monde-fixture/meta.js');
  const L = require('../data/menus/monde-fixture/loaders.js');
  const h = L.hdr(0);
  const n0 = meta.N;
  const lignes = L.lines(0);
  const minut = L.timers(0);
  const tit = { fr: L.titles('fr', 0).split('\n'), en: L.titles('en', 0).split('\n') };
  const val = (nom, i) => {
    const w = meta.FIELDS.find((x) => x[0] === nom)[1];
    return readInt(h[nom], i * w, w);
  };
  const offL = [0];
  const offT = [0];
  for (let i = 0; i < n0; i++) {
    offL.push(offL[i] + val('nIng', i) * meta.LINE_W);
    offT.push(offT[i] + val('nPhr', i) * meta.TIMER_W);
  }
  const blocs = [];
  for (let b = 0; b * meta.SHARD < n; b++) {
    const cnt = Math.min(meta.SHARD, n - b * meta.SHARD);
    const hdr = {};
    for (const [nom, w] of meta.FIELDS) {
      let s = '';
      for (let k = 0; k < cnt; k++) {
        const i = (b * meta.SHARD + k) % n0;
        s += h[nom].slice(i * w, (i + 1) * w);
      }
      hdr[nom] = s;
    }
    let li = '';
    let ti = '';
    const tt = { fr: [], en: [] };
    for (let k = 0; k < cnt; k++) {
      const i = (b * meta.SHARD + k) % n0;
      li += lignes.slice(offL[i], offL[i + 1]);
      ti += minut.slice(offT[i], offT[i + 1]);
      tt.fr.push(tit.fr[i]);
      tt.en.push(tit.en[i]);
    }
    blocs.push({ hdr, li, ti, tt: { fr: tt.fr.join('\n'), en: tt.en.join('\n') } });
  }
  return {
    meta: { ...meta, N: n },
    loaders: {
      LANGS: ['fr', 'en'],
      NB_BLOCS: blocs.length,
      hdr: (k) => (blocs[k] ? blocs[k].hdr : null),
      lines: (k) => (blocs[k] ? blocs[k].li : null),
      timers: (k) => (blocs[k] ? blocs[k].ti : null),
      titles: (l, k) => (blocs[k] && blocs[k].tt[l]) || null,
    },
  };
}

afterAll(() => {
  setGenSource(null);
  resetGenSource();
  resetMenusCache();
});

describe('poids embarque', () => {
  test('data/menus/monde : 2 Mo au plus, 350 Ko au plus par fichier', () => {
    expect(fs.existsSync(path.join(DIR, 'meta.js'))).toBe(true);
    expect(fs.existsSync(path.join(DIR, 'loaders.js'))).toBe(true);
    let total = 0;
    for (const f of fs.readdirSync(DIR)) {
      const o = fs.statSync(path.join(DIR, f)).size;
      expect(o).toBeLessThanOrEqual(350 * 1024);
      total += o;
    }
    expect(total).toBeLessThanOrEqual(2 * 1024 * 1024);
  });
});

describe('performance du segment monde', () => {
  test('tranche monde de la construction sous 50 ms (6 000 cases)', async () => {
    resetMenusCache();
    setGenSource({ ...gen(), monde: agrandir(6000) });
    const { core, slices } = await initCatalogAsync(() => Promise.resolve());
    expect(core.mondeN).toBe(6000);
    expect(core.mondeReason).toBe('');
    const tranche = slices[slices.length - 1];
    console.log(
      `tranche monde : ${tranche.toFixed(1)} ms ; tranches ${slices.map((x) => x.toFixed(1)).join(', ')}`
    );
    expect(tranche).toBeLessThan(50 * MARGE);
  });

  test('plan sur le catalogue agrandi dans les seuils existants', () => {
    resetMenusCache();
    setGenSource({ ...gen(), monde: agrandir(6000) });
    const catalog = getCatalog();
    const ingredients = getIngredients();
    expect(getCore().mondeN).toBe(6000);
    generatePlan({ recipes: catalog, ingredients, profile: { adults: 2, children: 0 }, seed: 99 });
    const t = [];
    let monde = 0;
    for (let i = 0; i < 20; i++) {
      const a = performance.now();
      const plan = generatePlan({
        recipes: catalog,
        ingredients,
        profile: { adults: 2, children: 1 },
        seed: i + 1,
        weekStart: '2026-11-02',
      });
      t.push(performance.now() - a);
      monde += plan.meals.filter((m) => m && /^w-/.test(m.recipeId || '')).length;
    }
    t.sort((x, y) => x - y);
    const moy = t.reduce((s, v) => s + v, 0) / t.length;
    const p95 = t[Math.floor(t.length * 0.95)];
    console.log(
      `plan (catalogue + monde) : moy ${moy.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms ; repas du monde ${monde}`
    );
    expect(moy).toBeLessThan(150 * MARGE);
    expect(p95).toBeLessThan(300 * MARGE);
  });
});

describe('manifeste des photos', () => {
  test('recettes du monde : bitset facultatif, sinon liste', () => {
    const m = parseManifest({ v: 2, gen: '', monde: 'F', mondeN: 4, recettes: ['w-7'] });
    expect(hasRecipePhoto(m, 'w-0')).toBe(true); // F = 5 = cases 0 et 2
    expect(hasRecipePhoto(m, 'w-1')).toBe(false);
    expect(hasRecipePhoto(m, 'w-2')).toBe(true);
    expect(hasRecipePhoto(m, 'w-7')).toBe(true); // liste
    expect(hasRecipePhoto(m, 'w-5')).toBe(false); // hors mondeN
    expect(parseManifest(serializeManifest(m)).monde).toBe('F');
    const sans = parseManifest({ v: 2, recettes: ['w-3'] });
    expect(hasRecipePhoto(sans, 'w-3')).toBe(true);
    expect(hasRecipePhoto(sans, 'w-4')).toBe(false);
    expect(parseManifest({ v: 2, monde: '%%' })).toBeNull();
    expect(parseManifest({ v: 2, recettes: new Array(5001).fill('w-1') })).toBeNull();
  });
});
