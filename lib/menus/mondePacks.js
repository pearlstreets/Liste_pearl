// Textes des recettes du monde servis par le CDN : titres des langues non embarquees et etapes de toutes les langues.
//   <MONDE_CDN>/<HASH>/<langue>/titres.txt     en-tete « HASH;N » puis un titre par case
//   <MONDE_CDN>/<HASH>/<langue>/etapes-<j>.txt  en-tete « HASH;N;j » puis une ligne par case (cases j*TRANCHE et
//                                               suivantes), etapes separees par une tabulation
// Cache disque : documentDirectory/menus-monde/<HASH>/<langue>/<fichier> (les anciens HASH sont effaces).
// Rien ne leve, rien ne bloque : sans reseau ni cache, les fonctions renvoient null ou false.
import { getCore, isMondeId, rowFromId } from './catalog';

export const MONDE_CDN = 'https://d24hrna6wu3lb7.cloudfront.net/uploads/list-menus/monde';
const DIR = 'menus-monde/';
const FETCH_MS = 15000;

let io = null; // { fetch, fs } : remplacable dans les tests (setMondeIO)
const mem = new Map(); // `${HASH}/${lang}/${fichier}` -> string[] (lignes du corps)
const pending = new Map(); // meme cle -> Promise<string[] | null>
const failed = new Map(); // meme cle -> instant du dernier echec reseau (evite de marteler le CDN)
let cleaned = '';
const RETRY_MS = 30000;

function getIO() {
  if (io) return io;
  let fs = null;
  try {
    fs = require('expo-file-system/legacy');
  } catch (_e) {
    fs = null;
  }
  io = { fetch: typeof fetch === 'function' ? (...a) => fetch(...a) : null, fs };
  return io;
}

/** Tests : remplace l'acces reseau et disque ({ fetch, fs }). null revient au comportement normal. */
export function setMondeIO(x) {
  io = x || null;
}

/** Oublie les echecs reseau recents (bouton « Reessayer ») : le prochain chargement retente le CDN. */
export function forgetMondeFailures() {
  failed.clear();
}

/** Tests : vide la memoire (fichiers lus, echecs, nettoyage). */
export function resetMondePacks() {
  mem.clear();
  pending.clear();
  failed.clear();
  cleaned = '';
}

/** { HASH, N, TRANCHE, base, emb } du segment monde charge, ou null. */
function seg() {
  const c = getCore();
  if (c.status !== 'ready' || !c.mondeN || !c.monde) return null;
  return {
    HASH: c.monde.HASH,
    N: c.mondeN,
    TRANCHE: c.monde.TRANCHE,
    base: c.mondeBase,
    emb: c.monde.LANGS_EMB,
    nStep: c.cols.nStep,
  };
}

/** Corps d'un fichier du CDN, ou null s'il est incoherent (en-tete, nombre de lignes). */
export function parseMondeFile(text, s, file) {
  if (typeof text !== 'string' || !s) return null;
  const nl = text.indexOf('\n');
  if (nl < 0) return null;
  const head = text.slice(0, nl).replace(/\r$/, '').split(';');
  const j = /^etapes-(\d+)\.txt$/.exec(file);
  if (head[0] !== s.HASH || Number(head[1]) !== s.N) return null;
  if (j ? head.length !== 3 || head[2] !== j[1] : head.length !== 2) return null;
  const lines = text.slice(nl + 1).split('\n');
  const expected = j ? Math.min(s.TRANCHE, s.N - Number(j[1]) * s.TRANCHE) : s.N;
  return expected > 0 && lines.length === expected ? lines : null;
}

async function cleanOld(s) {
  if (cleaned === s.HASH) return;
  cleaned = s.HASH;
  const { fs } = getIO();
  if (!fs || !fs.documentDirectory || typeof fs.readDirectoryAsync !== 'function') return;
  try {
    const root = fs.documentDirectory + DIR;
    const info = await fs.getInfoAsync(root);
    if (!info || !info.exists) return;
    const names = await fs.readDirectoryAsync(root);
    for (const n of names || [])
      if (n !== s.HASH) await fs.deleteAsync(root + n, { idempotent: true });
  } catch (_e) {
    /* rien : le menage se refera au prochain lancement */
  }
}

async function readDisk(s, rel) {
  const { fs } = getIO();
  if (!fs || !fs.documentDirectory) return null;
  const uri = `${fs.documentDirectory}${DIR}${s.HASH}/${rel}`;
  try {
    const info = await fs.getInfoAsync(uri);
    if (!info || !info.exists) return null;
    const text = await fs.readAsStringAsync(uri);
    const lines = parseMondeFile(text, s, rel.split('/')[1]);
    if (!lines) await fs.deleteAsync(uri, { idempotent: true });
    return lines;
  } catch (_e) {
    return null;
  }
}

async function writeDisk(s, rel, text) {
  const { fs } = getIO();
  if (!fs || !fs.documentDirectory) return;
  try {
    const dir = `${fs.documentDirectory}${DIR}${s.HASH}/${rel.split('/')[0]}`;
    await fs.makeDirectoryAsync(dir, { intermediates: true });
    await fs.writeAsStringAsync(`${fs.documentDirectory}${DIR}${s.HASH}/${rel}`, text);
  } catch (_e) {
    /* cache disque facultatif */
  }
}

async function readNet(s, rel) {
  const { fetch: f } = getIO();
  if (typeof f !== 'function') return null;
  let timer = null;
  try {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    if (ctrl) timer = setTimeout(() => ctrl.abort(), FETCH_MS);
    const res = await f(
      `${MONDE_CDN}/${s.HASH}/${rel}`,
      ctrl ? { signal: ctrl.signal } : undefined
    );
    if (!res || !res.ok) return null;
    const text = await res.text();
    const lines = parseMondeFile(text, s, rel.split('/')[1]);
    if (lines) await writeDisk(s, rel, text);
    return lines;
  } catch (_e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Lignes d'un fichier : memoire, puis disque, puis CDN. Promise<string[] | null>, ne rejette jamais. */
const REL_RE = /^[a-z]{2}\/(titres|etapes-\d{1,4})\.txt$/;

function loadFile(s, rel) {
  if (!REL_RE.test(rel)) return Promise.resolve(null);
  const key = `${s.HASH}/${rel}`;
  if (mem.has(key)) return Promise.resolve(mem.get(key));
  if (pending.has(key)) return pending.get(key);
  const p = (async () => {
    cleanOld(s);
    let lines = await readDisk(s, rel);
    if (!lines) {
      const t = failed.get(key);
      if (t && Date.now() - t < RETRY_MS) return null;
      lines = await readNet(s, rel);
      if (!lines) failed.set(key, Date.now());
    }
    if (lines) {
      mem.set(key, lines);
      failed.delete(key);
    }
    return lines;
  })()
    .catch(() => null)
    .finally(() => pending.delete(key));
  pending.set(key, p);
  return p;
}

const trancheOf = (s, n) => (n / s.TRANCHE) | 0;
const stepsFile = (lang, j) => `${lang}/etapes-${j}.txt`;

function localIndex(s, id) {
  if (!isMondeId(id)) return -1;
  const row = rowFromId(id);
  return row >= 0 ? row - s.base : -1;
}

function stepsFromLines(s, n, lines) {
  if (!lines) return null;
  const line = lines[n - trancheOf(s, n) * s.TRANCHE];
  if (typeof line !== 'string' || !line.trim()) return null;
  const out = line.split('\t').map((x) => x.trim());
  return out.some((x) => x) ? out : null;
}

/* ------------------------------------ titres ------------------------------------ */

/** Titres d'une langue du CDN deja en memoire (un par case du monde), ou null. Synchrone. */
export function mondeTitlesCached(lang) {
  const s = seg();
  return s ? mem.get(`${s.HASH}/${lang}/titres.txt`) || null : null;
}

/** Charge les titres d'une langue non embarquee (disque puis CDN). Promise<boolean>, ne rejette jamais. */
export async function ensureMondeTitles(lang) {
  const s = seg();
  if (!s || typeof lang !== 'string') return false;
  if (s.emb.includes(lang)) return true;
  return !!(await loadFile(s, `${lang}/titres.txt`));
}

/** Prechargement au demarrage (tache de fond) : menage des anciens HASH puis titres de la langue. */
export function preloadMonde(lang) {
  const s = seg();
  if (!s) return Promise.resolve(false);
  cleanOld(s);
  return ensureMondeTitles(lang).catch(() => false);
}

/* ------------------------------------ etapes ------------------------------------ */

/**
 * Etapes d'une recette du monde deja en memoire : langue demandee, puis anglais, puis francais. Synchrone.
 * -> string[] ou null.
 */
export function mondeStepsCached(id, lang) {
  const s = seg();
  if (!s) return null;
  const n = localIndex(s, id);
  if (n < 0) return null;
  const j = trancheOf(s, n);
  for (const l of [lang, 'en', 'fr']) {
    const out = stepsFromLines(s, n, mem.get(`${s.HASH}/${stepsFile(l, j)}`));
    if (out) return out;
  }
  return null;
}

/**
 * Etapes d'une recette du monde : memoire, disque, puis CDN, dans la langue demandee, puis en anglais, puis en
 * francais. Promise<string[] | null> (null : rien de disponible, par exemple sans reseau ni cache). Ne rejette jamais.
 */
export async function ensureSteps(id, lang) {
  try {
    const s = seg();
    if (!s) return null;
    const n = localIndex(s, id);
    if (n < 0) return null;
    const hit = mondeStepsCached(id, lang);
    if (hit) return hit;
    const j = trancheOf(s, n);
    for (const l of [lang, 'en', 'fr']) {
      if (typeof l !== 'string') continue;
      const out = stepsFromLines(s, n, await loadFile(s, stepsFile(l, j)));
      if (out) return out;
    }
  } catch (_e) {
    /* jamais bloquant */
  }
  return null;
}

/** Precharge les etapes (langue demandee) des recettes du monde d'un plan. Promise<number> de tranches pretes. */
export async function prefetchPlanSteps(ids, lang) {
  const s = seg();
  if (!s || !ids) return 0;
  const want = new Set();
  for (const id of ids) {
    const n = localIndex(s, id);
    if (n >= 0) want.add(trancheOf(s, n));
  }
  let ok = 0;
  for (const j of want) if (await loadFile(s, stepsFile(lang, j))) ok++;
  return ok;
}
