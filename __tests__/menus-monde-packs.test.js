// Textes du monde servis par le CDN (lib/menus/mondePacks.js) : reseau et disque simules. Fichiers servis : ceux de
// data/menus/monde-fixture/cdn/<HASH>/ (construits par build-monde.js --fixture).
import fs from 'fs';
import path from 'path';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { getCore } from '../lib/menus/catalog';
import {
  getTexts,
  resetMenusCache,
  preloadMenusData,
  chargerTitresMonde,
  titresMondeEnAttente,
} from '../lib/menus/recipes';
import { buildTitleIndex, buildSearchIndex } from '../lib/menus/searchIndex';
import {
  setMondeIO,
  resetMondePacks,
  ensureSteps,
  ensureMondeTitles,
  mondeStepsCached,
  prefetchPlanSteps,
  preloadMonde,
  parseMondeFile,
  forgetMondeFailures,
  MONDE_CDN,
} from '../lib/menus/mondePacks';

const META = require('../data/menus/monde-fixture/meta.js');
const CDN_DIR = path.join(__dirname, '..', 'data', 'menus', 'monde-fixture', 'cdn');
const src = () => ({
  meta: require('../data/menus/gen/meta.js'),
  hdr: require('../data/menus/gen/hdr.js'),
  loaders: require('../data/menus/gen/loaders.js'),
  monde: { meta: META, loaders: require('../data/menus/monde-fixture/loaders.js') },
});

// disque simule : Map uri -> texte
function fauxDisque() {
  const files = new Map();
  return {
    files,
    documentDirectory: 'file:///docs/',
    getInfoAsync: jest.fn(async (u) => ({
      exists:
        files.has(u) || [...files.keys()].some((k) => k.startsWith(u.endsWith('/') ? u : u + '/')),
    })),
    readAsStringAsync: jest.fn(async (u) => {
      if (!files.has(u)) throw new Error('absent');
      return files.get(u);
    }),
    writeAsStringAsync: jest.fn(async (u, t) => {
      files.set(u, t);
    }),
    makeDirectoryAsync: jest.fn(async () => {}),
    deleteAsync: jest.fn(async (u) => {
      for (const k of [...files.keys()]) if (k === u || k.startsWith(u + '/')) files.delete(k);
    }),
    readDirectoryAsync: jest.fn(async (u) => {
      const out = new Set();
      for (const k of files.keys()) if (k.startsWith(u)) out.add(k.slice(u.length).split('/')[0]);
      return [...out];
    }),
  };
}
// CDN simule : sert les fichiers de la fixture ; transform(url, texte) permet de les alterer
function fauxCdn(transform) {
  return jest.fn(async (url) => {
    const rel = url.slice(MONDE_CDN.length + 1);
    const f = path.join(CDN_DIR, ...rel.split('/'));
    if (!fs.existsSync(f)) return { ok: false, status: 404, text: async () => '' };
    const t = fs.readFileSync(f, 'utf8');
    return { ok: true, status: 200, text: async () => (transform ? transform(url, t) : t) };
  });
}
const horsLigne = () =>
  jest.fn(async () => {
    throw new Error('Network request failed');
  });

let disque;
beforeEach(() => {
  resetMenusCache();
  resetMondePacks();
  setGenSource(src());
  disque = fauxDisque();
});
afterAll(() => {
  setMondeIO(null);
  setGenSource(null);
  resetGenSource();
  resetMenusCache();
});

test('etapes telechargees, gardees sur le disque, puis relues sans reseau', async () => {
  const f = fauxCdn();
  setMondeIO({ fetch: f, fs: disque });
  const steps = await ensureSteps('w-0', 'it');
  expect(steps.length).toBeGreaterThan(1);
  expect(steps[0]).toMatch(/spaghetti/i);
  expect(f).toHaveBeenCalledWith(`${MONDE_CDN}/${META.HASH}/it/etapes-0.txt`, expect.anything());
  expect(disque.files.has(`file:///docs/menus-monde/${META.HASH}/it/etapes-0.txt`)).toBe(true);
  // nombre d'etapes = nombre de minuteurs du catalogue
  expect(steps).toHaveLength(getCore().cols.nStep[getCore().mondeBase]);
  // memoire : synchrone ; textes de l'application branches dessus
  expect(mondeStepsCached('w-0', 'it')).toEqual(steps);
  expect(getTexts('it').recipeSteps('w-0')).toEqual(steps);
  // redemarrage sans reseau : le disque suffit
  resetMondePacks();
  setMondeIO({ fetch: horsLigne(), fs: disque });
  expect(await ensureSteps('w-3', 'it')).toBeTruthy();
});

test('titres d une langue non embarquee : CDN puis repli anglais tant qu ils manquent', async () => {
  setMondeIO({ fetch: horsLigne(), fs: disque });
  const en = getTexts('en').recipeTitle('w-0');
  expect(getTexts('de').recipeTitle('w-0')).toBe(en);
  expect(await preloadMonde('de')).toBe(false);
  resetMondePacks();
  setMondeIO({ fetch: fauxCdn(), fs: disque });
  expect(await ensureMondeTitles('de')).toBe(true);
  expect(getTexts('de').recipeTitle('w-0')).not.toBe(en);
  expect(getTexts('de').recipeTitle('w-0')).toMatch(/Spaghetti/);
  expect(await ensureMondeTitles('fr')).toBe(true); // embarquee : rien a telecharger
});

test('titres arrives apres l affichage : textes renouveles et recherche refaite dans la langue', async () => {
  setMondeIO({ fetch: horsLigne(), fs: disque });
  const blob = (idx) => idx.blocks.slice(getCore().mondeBlock0).map((b) => b.blob).join('');
  const avant = getTexts('de');
  const index = buildTitleIndex('de');
  expect(blob(index)).not.toMatch(/kartoffeln/);
  expect(titresMondeEnAttente('de')).toBe(true);
  expect(await chargerTitresMonde('de')).toBe(false);
  expect(getTexts('de')).toBe(avant); // echec : rien ne change, l'index en repli reste utilisable
  expect(buildTitleIndex('de')).toBe(index);
  forgetMondeFailures();
  setMondeIO({ fetch: fauxCdn(), fs: disque });
  expect(await chargerTitresMonde('de')).toBe(true);
  expect(titresMondeEnAttente('de')).toBe(false);
  expect(getTexts('de')).not.toBe(avant); // nouvel objet : les ecrans se redessinent
  const refait = buildTitleIndex('de');
  expect(blob(refait)).toMatch(/kartoffeln/);
  expect(refait.blocks[0]).toBe(index.blocks[0]); // le reste de l'index n'est pas recalcule
  expect(await buildSearchIndex('de')).toBe(refait);
});

test('demarrage : titres deja sur le telephone prets avant le premier affichage, meme sans reseau', async () => {
  setMondeIO({ fetch: fauxCdn(), fs: disque });
  await ensureMondeTitles('de');
  resetMondePacks();
  resetMenusCache();
  setGenSource(src());
  setMondeIO({ fetch: horsLigne(), fs: disque });
  await preloadMenusData('de');
  expect(titresMondeEnAttente('de')).toBe(false);
  expect(getTexts('de').recipeTitle('w-0')).toMatch(/mit Pecorino/);
});

test('demarrage : un reseau qui ne repond pas ne bloque pas le premier affichage', async () => {
  setMondeIO({ fetch: () => new Promise(() => {}), fs: disque });
  const t0 = Date.now();
  const r = await preloadMenusData('de');
  expect(r.status).toBe('ready');
  expect(Date.now() - t0).toBeLessThan(5000);
  expect(getTexts('de').recipeTitle('w-0')).toBeTruthy();
});

test('HASH faux ou fichier tronque : ignore, rien en cache', async () => {
  const faux = fauxCdn((url, t) => t.replace(META.HASH, 'abcdef012345'));
  setMondeIO({ fetch: faux, fs: disque });
  expect(await ensureSteps('w-0', 'it')).toBeNull();
  expect(disque.files.size).toBe(0);
  resetMondePacks();
  const tronque = fauxCdn((url, t) => t.split('\n').slice(0, 5).join('\n'));
  setMondeIO({ fetch: tronque, fs: disque });
  expect(await ensureSteps('w-0', 'it')).toBeNull();
  expect(mondeStepsCached('w-0', 'it')).toBeNull();
  // fichier du disque corrompu : efface puis retelecharge
  resetMondePacks();
  const uri = `file:///docs/menus-monde/${META.HASH}/it/etapes-0.txt`;
  disque.files.set(uri, 'nimporte;quoi\nx');
  setMondeIO({ fetch: fauxCdn(), fs: disque });
  expect(await ensureSteps('w-0', 'it')).toBeTruthy();
  expect(disque.files.get(uri).startsWith(`${META.HASH};${META.N};0\n`)).toBe(true);
});

test('hors connexion sans cache : null, jamais d exception, puis reessai', async () => {
  const f = horsLigne();
  setMondeIO({ fetch: f, fs: disque });
  expect(await ensureSteps('w-0', 'it')).toBeNull();
  expect(getTexts('it').recipeSteps('w-0')).toHaveLength(1); // « etapes indisponibles »
  const n = f.mock.calls.length;
  expect(await ensureSteps('w-0', 'it')).toBeNull();
  expect(f.mock.calls.length).toBe(n); // pas de nouvel essai immediat
  forgetMondeFailures();
  setMondeIO({ fetch: fauxCdn(), fs: disque });
  expect(await ensureSteps('w-0', 'it')).toBeTruthy();
});

test('CDN qui renvoie une erreur ou sans systeme de fichiers : rien ne plante', async () => {
  setMondeIO({ fetch: jest.fn(async () => ({ ok: false, status: 500 })), fs: null });
  expect(await ensureSteps('w-0', 'it')).toBeNull();
  setMondeIO({ fetch: null, fs: null });
  expect(await ensureSteps('w-1', 'it')).toBeNull();
  expect(await ensureSteps('g-0', 'it')).toBeNull();
  expect(await ensureSteps('w-zz', 'it')).toBeNull();
  expect(await ensureSteps('w-0', '../x')).toBeNull();
});

test('prechargement des etapes du plan et menage des anciens HASH', async () => {
  disque.files.set('file:///docs/menus-monde/ancien/it/etapes-0.txt', 'x');
  const f = fauxCdn();
  setMondeIO({ fetch: f, fs: disque });
  expect(await prefetchPlanSteps(['w-0', 'g-1', 'w-5', 'leg-1'], 'es')).toBe(1);
  expect(mondeStepsCached('w-5', 'es')).toBeTruthy();
  await new Promise((r) => setTimeout(r, 0));
  expect([...disque.files.keys()].some((k) => k.includes('/ancien/'))).toBe(false);
});

test('en-tete verifie', () => {
  const s = { HASH: META.HASH, N: 3, TRANCHE: 256 };
  expect(parseMondeFile(`${META.HASH};3\na\nb\nc`, s, 'titres.txt')).toEqual(['a', 'b', 'c']);
  expect(parseMondeFile(`${META.HASH};3\na\nb`, s, 'titres.txt')).toBeNull();
  expect(parseMondeFile(`${META.HASH};3;1\na\nb\nc`, s, 'etapes-0.txt')).toBeNull();
  expect(parseMondeFile(`${META.HASH};3;0\na\nb\nc`, s, 'etapes-0.txt')).toEqual(['a', 'b', 'c']);
  expect(parseMondeFile(null, s, 'titres.txt')).toBeNull();
});
