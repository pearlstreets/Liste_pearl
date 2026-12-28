// Catalogue des recettes generees (data/menus/gen) : colonnes compactes, aucun objet recette cree en masse.
// Format : scripts/menus-gen/CONCEPTION.md sections 2 et 4. Ce module ne leve jamais : toute anomalie met le
// catalogue en etat "degraded" (aucune recette generee, les recettes ecrites a la main restent seules).
import { readInt } from './b64';
import { estObjet, arr } from './util';
import { getGenSource } from './genSource';

export const GEN_PREFIX = 'g-';
export const MONDE_PREFIX = 'w-';
const ANY_RE = /^([gw])-([0-9a-z]+)$/;
const MONDE_RE = /^w-[0-9a-z]+$/;
const GENRE_NOM = ['', 'four', 'feu', 'repos']; // meme ordre que scripts/menus-gen/build-menus.js
const UNITS = ['g', 'ml', 'u', 'cs', 'cc'];
const REQUIRED = [
  'course',
  'sub',
  'family',
  'tags',
  'time',
  'diff',
  'kcal',
  'prot',
  'keep',
  'flags',
  'cost',
  'alg',
  'nIng',
  'nStep',
  'nPhr',
  'main1',
  'main2',
];
export const LRU_SIZE = 600; // un plan materialise 350 a 430 recettes (liste courte et completions)
export const MAX_PAGE = 500;
// Ingredients qui ne caracterisent pas un plat (cf. dishProfile de variety.js).
const KEY_EXCLUDED = ['pomme-de-terre', 'carotte', 'courgette', 'tomate', 'epinard'];

export const nowMs = () =>
  typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

/**
 * true pour un identifiant au format des recettes du catalogue : generees (g-<base36>) ou du monde (w-<base36>),
 * sans verifier qu'il existe.
 */
export const isGeneratedId = (id) => typeof id === 'string' && ANY_RE.test(id);

/** true pour un identifiant de recette du monde (w-<base36>), sans verifier qu'il existe. */
export const isMondeId = (id) => typeof id === 'string' && MONDE_RE.test(id);

function parseB36(s) {
  if (s.length > 8) return -1;
  const n = parseInt(s, 36);
  return Number.isInteger(n) && n.toString(36) === s ? n : -1;
}

/**
 * Numero de case d'un identifiant g-... ou w-..., ou -1 (forme canonique exigee : pas de zero de tete).
 * La recette du monde w-<n> occupe la case mondeBase + n : son identifiant ne change pas si le segment genere grossit.
 */
export function rowFromId(id) {
  if (typeof id !== 'string') return -1;
  const m = ANY_RE.exec(id);
  if (!m) return -1;
  const n = parseB36(m[2]);
  if (n < 0) return -1;
  if (m[1] === 'g') return core && core.mondeN > 0 && n >= core.genN ? -1 : n;
  const c = getCore();
  return c.status === 'ready' && n < c.mondeN ? c.mondeBase + n : -1;
}

/** Identifiant d'une case : w-<n> dans le segment monde, g-<case> sinon. */
export function idFromRow(row) {
  const c = core;
  if (c && c.mondeN > 0 && row >= c.mondeBase)
    return `${MONDE_PREFIX}${(row - c.mondeBase).toString(36)}`;
  return `${GEN_PREFIX}${row.toString(36)}`;
}

/** true si la case appartient au segment monde. */
export const isMondeRow = (c, row) => !!c && c.mondeN > 0 && row >= c.mondeBase && row < c.N;

/* ------------------------------ construction du noyau ------------------------------ */

let core = null;

function degradedCore(reason) {
  return { status: 'degraded', reason, N: 0, alive: 0 };
}

/** Passe un noyau pret en etat degrade (anomalie decouverte plus tard, par exemple un bloc tronque). */
export function markDegraded(c, reason) {
  if (c && c.status === 'ready') {
    c.status = 'degraded';
    c.reason = reason;
    c.alive = 0;
  }
}

/**
 * Tables de decodage d'un bloc : une ligne d'ingredient vaut ing | couple << ING_BITS | facultatif << (ING_BITS + PAIR_BITS),
 * sur LW caracteres ; SW = largeur d'une entree d'etape (identifiant de phrase ou minuteur).
 */
export function blockTables(kind, LW, ING_BITS, PAIR_BITS, pairQty, pairUnit, SW) {
  return {
    kind,
    LW,
    ING_BITS,
    PAIR_BITS,
    ingMask: (1 << ING_BITS) - 1,
    pairMask: (1 << PAIR_BITS) - 1,
    optShift: ING_BITS + PAIR_BITS,
    pairQty,
    pairUnit,
    SW,
  };
}

/** Nombre de cases decrites par le bloc b (titres, lignes) : le dernier bloc de chaque segment peut etre incomplet. */
export function blockSize(c, b) {
  const end = b < c.genBlocks ? c.genN : c.N;
  return Math.max(0, Math.min(c.SHARD, end - b * c.SHARD));
}

const typedFor = (w, n) =>
  w <= 1 ? new Uint8Array(n) : w === 2 ? new Uint16Array(n) : new Uint32Array(n);

/**
 * Prepare la construction en tranches : { steps:[fn], done:() => noyau }. Chaque tranche reste courte
 * (decodage de quelques colonnes). Aucune ne leve : l'echec est range dans le noyau.
 */
function builder(src) {
  const st = { c: null, failed: null, fields: [], cols: {} };
  const fail = (reason) => {
    if (!st.failed) st.failed = reason;
  };
  const steps = [];

  steps.push(() => {
    try {
      if (!src || !estObjet(src.meta) || !estObjet(src.hdr) || !src.loaders)
        return fail('source absente');
      const m = src.meta;
      const okInt = (v) => Number.isInteger(v) && v > 0;
      if (m.VERSION !== 1) return fail('version inconnue');
      if (!okInt(m.N) || !okInt(m.SHARD) || !okInt(m.PHRASE_CONT)) return fail('meta invalide');
      if (m.N > 262143) return fail('trop de cases');
      if (m.LINE_W !== 3 && m.LINE_W !== 4) return fail('largeur de ligne invalide');
      // ING_BITS absent (catalogue d'avant la levee du plafond de 512 ingredients) : 9 bits.
      const ingBits = m.ING_BITS === undefined ? 9 : m.ING_BITS;
      if (!Number.isInteger(ingBits) || ingBits < 9 || ingBits > 12) return fail('ING_BITS invalide');
      if (!Number.isInteger(m.PAIR_BITS) || m.PAIR_BITS < 1 || ingBits + m.PAIR_BITS + 1 > 6 * m.LINE_W)
        return fail('PAIR_BITS invalide');
      if (!Array.isArray(m.FIELDS)) return fail('FIELDS invalide');
      const names = m.FIELDS.map((f) => f && f[0]);
      for (const r of REQUIRED) if (!names.includes(r)) return fail(`champ manquant : ${r}`);
      for (const [name, w] of m.FIELDS) {
        if (!Number.isInteger(w) || w < 1 || w > 4) return fail(`largeur invalide : ${name}`);
        if (typeof src.hdr[name] !== 'string' || src.hdr[name].length !== m.N * w)
          return fail(`colonne tronquee : ${name}`);
      }
      for (const k of ['COURSES', 'SUBS', 'TAGS'])
        if (!Array.isArray(m[k])) return fail(`${k} manquant`);
      for (const k of ['ING_KEYS', 'PAIRS', 'PHRASE_META', 'FAMILIES'])
        if (typeof m[k] !== 'string') return fail(`${k} manquant`);
      st.fields = m.FIELDS;
      const ING = m.ING_KEYS.split('\n');
      if (ING.length < 1 || ING.length > 1 << ingBits || ING.some((k) => !k))
        return fail('ING_KEYS invalide');
      const pairs = m.PAIRS.split('|');
      const pairQty = new Float64Array(pairs.length);
      const pairUnit = new Array(pairs.length);
      for (let i = 0; i < pairs.length; i++) {
        const cut = pairs[i].indexOf(':');
        const q = Number(pairs[i].slice(0, cut));
        const u = pairs[i].slice(cut + 1);
        if (cut < 1 || !(q > 0) || !UNITS.includes(u)) return fail('PAIRS invalide');
        pairQty[i] = q;
        pairUnit[i] = u;
      }
      if (pairs.length > 1 << m.PAIR_BITS) return fail('PAIRS trop long');
      const pm = m.PHRASE_META.split('|');
      const pGenre = new Uint8Array(pm.length);
      const pSec = new Uint32Array(pm.length);
      const pTemp = new Uint16Array(pm.length);
      for (let i = 0; i < pm.length; i++) {
        const p = pm[i].split(',');
        const g = Number(p[0]);
        const s = Number(p[1]);
        const t = Number(p[2]);
        if (p.length !== 3 || !(g >= 0 && g <= 3) || !(s >= 0) || !(t >= 0))
          return fail('PHRASE_META invalide');
        pGenre[i] = g;
        pSec[i] = s;
        pTemp[i] = t;
      }
      if (pm.length > m.PHRASE_CONT) return fail('trop de phrases');
      const nBlocks = Math.ceil(m.N / m.SHARD);
      if (src.loaders.NB_BLOCS !== undefined && src.loaders.NB_BLOCS !== nBlocks)
        return fail('nombre de blocs incoherent');
      // Tables de decodage du bloc (largeur de ligne, bits d'ingredient et de couple) : une par bloc de SHARD cases.
      const genBlk = blockTables('gen', m.LINE_W, ingBits, m.PAIR_BITS, pairQty, pairUnit, 2);
      st.c = {
        status: 'ready',
        reason: '',
        source: src,
        meta: m,
        N: m.N,
        SHARD: m.SHARD,
        nBlocks,
        LW: m.LINE_W,
        PAIR_BITS: m.PAIR_BITS,
        PHRASE_CONT: m.PHRASE_CONT,
        COURSES: m.COURSES,
        SUBS: m.SUBS,
        TAGS: m.TAGS,
        FAMILIES: m.FAMILIES.split('\n'),
        ING,
        pairQty,
        pairUnit,
        nPhrases: pm.length,
        pGenre,
        pSec,
        pTemp,
        cols: st.cols,
        alive: 0,
        lineStart: null,
        stepStart: null,
        blockLines: null,
        blockPhr: null,
        genN: m.N,
        genBlocks: nBlocks,
        // segment monde (attachMonde) : cases mondeBase a mondeBase + mondeN - 1, blocs mondeBlock0 et suivants
        mondeBase: 0,
        mondeN: 0,
        mondeBlock0: nBlocks,
        monde: null,
        mondeReason: '',
        PAYS: [],
        blk: new Array(nBlocks).fill(genBlk),
        lines: new Array(nBlocks).fill(null),
        stepsBlk: new Array(nBlocks).fill(null),
        lru: new Map(),
      };
    } catch (_e) {
      fail('meta illisible');
    }
  });

  // Decodage des colonnes, en deux tranches.
  const decode = (from, to) => () => {
    if (st.failed || !st.c) return;
    try {
      const { N } = st.c;
      const hdr = src.hdr;
      for (let f = from; f < Math.min(to, st.fields.length); f++) {
        const [name, w] = st.fields[f];
        const col = typedFor(w, N);
        const s = hdr[name];
        for (let i = 0; i < N; i++) {
          const v = readInt(s, i * w, w);
          if (v < 0) return fail(`caractere invalide : ${name}`);
          col[i] = v;
        }
        st.cols[name] = col;
      }
    } catch (_e) {
      fail('decodage impossible');
    }
  };
  steps.push(decode(0, 9));
  steps.push(decode(9, 99));

  // Decalages cumules par bloc et controle d'integrite O(n).
  steps.push(() => {
    if (st.failed || !st.c) return;
    try {
      const c = st.c;
      const { N, SHARD, cols, ING, COURSES, SUBS } = c;
      for (const r of REQUIRED) if (!cols[r]) return fail(`colonne absente : ${r}`);
      const lineStart = new Uint32Array(N);
      const stepStart = new Uint32Array(N);
      const blockLines = new Array(c.nBlocks).fill(0);
      const blockPhr = new Array(c.nBlocks).fill(0);
      let alive = 0;
      let li = 0;
      let si = 0;
      for (let i = 0; i < N; i++) {
        if (i % SHARD === 0) {
          li = 0;
          si = 0;
        }
        lineStart[i] = li;
        stepStart[i] = si;
        const retired = (cols.flags[i] & 4) !== 0;
        li += cols.nIng[i];
        si += cols.nPhr[i];
        const b = (i / SHARD) | 0;
        blockLines[b] = li;
        blockPhr[b] = si;
        if (retired) continue;
        alive++;
        if (cols.course[i] >= COURSES.length || cols.sub[i] >= SUBS.length)
          return fail(`categorie invalide, case ${i}`);
        if (cols.main1[i] > ING.length || cols.main2[i] > ING.length)
          return fail(`ingredient principal invalide, case ${i}`);
        if (cols.nIng[i] < 1 || cols.nStep[i] < 1 || cols.nStep[i] > cols.nPhr[i])
          return fail(`comptes invalides, case ${i}`);
        if (cols.family[i] > c.FAMILIES.length) return fail(`famille invalide, case ${i}`);
      }
      c.lineStart = lineStart;
      c.stepStart = stepStart;
      c.blockLines = blockLines;
      c.blockPhr = blockPhr;
      c.alive = alive;
    } catch (_e) {
      fail('integrite impossible a verifier');
    }
  });

  // Segment monde : facultatif. Absent ou invalide, il est ignore et le segment genere reste intact.
  steps.push(() => {
    if (st.failed || !st.c) return;
    let why = '';
    try {
      why = attachMonde(st.c, src.monde);
    } catch (_e) {
      why = 'monde illisible';
    }
    st.c.mondeReason = why || '';
  });

  return {
    steps,
    done() {
      if (st.failed || !st.c) return degradedCore(st.failed || 'echec');
      return st.c;
    },
  };
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isPrefix = (a, b) => a.length <= b.length && a.every((x, i) => x === b[i]);

/**
 * Ajoute le segment monde (data/menus/monde) a la suite du segment genere, a partir de la case
 * mondeBase = ceil(Ngen / SHARD) * SHARD (les cases de remplissage sont retirees, flags & 4).
 * Tout est calcule a part puis branche d'un coup : en cas d'anomalie, renvoie la raison et ne touche a rien.
 */
function attachMonde(c, ms) {
  if (!ms || !estObjet(ms.meta) || !ms.loaders) return 'monde absent';
  const m = ms.meta;
  const L = ms.loaders;
  if (m.VERSION !== 1) return 'monde : version inconnue';
  if (!Number.isInteger(m.N) || m.N < 0) return 'monde : N invalide';
  if (m.N === 0) return 'monde vide';
  if (m.SHARD !== c.SHARD) return 'monde : SHARD different';
  if (typeof m.HASH !== 'string' || !/^[0-9a-f]{1,40}$/.test(m.HASH))
    return 'monde : HASH invalide';
  if (!Number.isInteger(m.TRANCHE) || m.TRANCHE < 1) return 'monde : TRANCHE invalide';
  if (m.LINE_W !== 3 && m.LINE_W !== 4) return 'monde : largeur de ligne invalide';
  if (!Number.isInteger(m.ING_BITS) || m.ING_BITS < 9 || m.ING_BITS > 12)
    return 'monde : ING_BITS invalide';
  if (
    !Number.isInteger(m.PAIR_BITS) ||
    m.PAIR_BITS < 1 ||
    m.ING_BITS + m.PAIR_BITS + 1 > 6 * m.LINE_W
  )
    return 'monde : PAIR_BITS invalide';
  if (m.TIMER_W !== 3) return 'monde : TIMER_W invalide';
  if (!Array.isArray(m.FIELDS)) return 'monde : FIELDS invalide';
  if (!Array.isArray(m.COURSES) || !isPrefix(c.COURSES, m.COURSES) || !sameJson(m.TAGS, c.TAGS))
    return 'monde : categories differentes';
  if (m.FAMILIES !== c.FAMILIES.join('\n')) return 'monde : familles differentes';
  if (!Array.isArray(m.SUBS) || !isPrefix(c.SUBS, m.SUBS)) return 'monde : SUBS incompatibles';
  if (typeof m.ING_KEYS !== 'string' || typeof m.PAIRS !== 'string')
    return 'monde : ING_KEYS ou PAIRS manquant';
  const ING = m.ING_KEYS.split('\n');
  if (ING.some((k) => !k) || ING.length > 1 << m.ING_BITS || !isPrefix(c.ING, ING))
    return 'monde : ING_KEYS incompatibles';
  const pairs = m.PAIRS.split('|');
  if (pairs.length > 1 << m.PAIR_BITS) return 'monde : PAIRS trop long';
  const pairQty = new Float64Array(pairs.length);
  const pairUnit = new Array(pairs.length);
  for (let i = 0; i < pairs.length; i++) {
    const cut = pairs[i].indexOf(':');
    const q = Number(pairs[i].slice(0, cut));
    const u = pairs[i].slice(cut + 1);
    if (cut < 1 || !(q > 0) || !UNITS.includes(u)) return 'monde : PAIRS invalide';
    pairQty[i] = q;
    pairUnit[i] = u;
  }
  const PAYS = typeof m.PAYS === 'string' && m.PAYS ? m.PAYS.split('|') : [];
  const mW = new Map();
  for (const f of m.FIELDS) {
    if (
      !Array.isArray(f) ||
      typeof f[0] !== 'string' ||
      !Number.isInteger(f[1]) ||
      f[1] < 1 ||
      f[1] > 4
    )
      return 'monde : FIELDS invalide';
    mW.set(f[0], f[1]);
  }
  for (const r of [...REQUIRED, 'pays', 'oven'])
    if (!mW.has(r)) return `monde : champ manquant ${r}`;
  const { SHARD } = c;
  const base = c.genBlocks * SHARD;
  const NT = base + m.N;
  if (NT > 262143) return 'monde : trop de cases';
  const nb = Math.ceil(m.N / SHARD);
  if (L.NB_BLOCS !== undefined && L.NB_BLOCS !== nb) return 'monde : nombre de blocs incoherent';

  // colonnes agrandies : segment genere recopie, remplissage retire, segment monde decode bloc par bloc
  const gW = new Map(c.meta.FIELDS.map(([n, w]) => [n, w]));
  const names = [...new Set([...gW.keys(), ...mW.keys()])];
  const cols = {};
  for (const name of names) {
    const col = typedFor(Math.max(gW.get(name) || 0, mW.get(name) || 0), NT);
    if (c.cols[name]) col.set(c.cols[name]);
    cols[name] = col;
  }
  for (let i = c.genN; i < base; i++) cols.flags[i] = 4;
  for (let k = 0; k < nb; k++) {
    const h = L.hdr(k);
    if (!estObjet(h)) return `monde : bloc hdr-${k} absent`;
    const cnt = Math.min(SHARD, m.N - k * SHARD);
    const off = base + k * SHARD;
    for (const [name, w] of mW) {
      const s = h[name];
      if (typeof s !== 'string' || s.length !== cnt * w)
        return `monde : colonne tronquee ${name}-${k}`;
      const col = cols[name];
      for (let i = 0; i < cnt; i++) {
        const v = readInt(s, i * w, w);
        if (v < 0) return `monde : caractere invalide ${name}-${k}`;
        col[off + i] = v;
      }
    }
  }

  // decalages par bloc et controle d'integrite des cases du monde
  const lineStart = new Uint32Array(NT);
  const stepStart = new Uint32Array(NT);
  lineStart.set(c.lineStart);
  stepStart.set(c.stepStart);
  const blockLines = c.blockLines.slice();
  const blockPhr = c.blockPhr.slice();
  let alive = 0;
  let li = 0;
  let si = 0;
  for (let i = base; i < NT; i++) {
    const b = (i / SHARD) | 0;
    if (i % SHARD === 0) {
      li = 0;
      si = 0;
    }
    lineStart[i] = li;
    stepStart[i] = si;
    li += cols.nIng[i];
    si += cols.nPhr[i];
    blockLines[b] = li;
    blockPhr[b] = si;
    if (cols.flags[i] & 4) continue;
    alive++;
    if (cols.course[i] >= m.COURSES.length || cols.sub[i] >= m.SUBS.length)
      return `monde : categorie invalide, case ${i}`;
    if (cols.main1[i] > ING.length || cols.main2[i] > ING.length)
      return `monde : ingredient principal invalide, case ${i}`;
    if (cols.nIng[i] < 1 || cols.nStep[i] < 1 || cols.nStep[i] !== cols.nPhr[i])
      return `monde : comptes invalides, case ${i}`;
    if (cols.family[i] > c.FAMILIES.length) return `monde : famille invalide, case ${i}`;
    if (cols.pays[i] > PAYS.length) return `monde : pays invalide, case ${i}`;
  }

  // branchement
  const blk = blockTables('monde', m.LINE_W, m.ING_BITS, m.PAIR_BITS, pairQty, pairUnit, m.TIMER_W);
  for (const name of names) c.cols[name] = cols[name];
  c.N = NT;
  c.nBlocks = c.genBlocks + nb;
  c.lineStart = lineStart;
  c.stepStart = stepStart;
  c.blockLines = blockLines;
  c.blockPhr = blockPhr;
  for (let k = 0; k < nb; k++) {
    c.blk.push(blk);
    c.lines.push(null);
    c.stepsBlk.push(null);
  }
  c.ING = ING;
  c.COURSES = m.COURSES; // ceux de gen en préfixe (boisson en plus)
  c.SUBS = m.SUBS;
  c.PAYS = PAYS;
  c.mondeBase = base;
  c.mondeN = m.N;
  c.mondeBlock0 = c.genBlocks;
  c.monde = {
    meta: m,
    loaders: L,
    HASH: m.HASH,
    TRANCHE: m.TRANCHE,
    LANGS_EMB: Array.isArray(L.LANGS) ? L.LANGS : [],
  };
  c.alive += alive;
  return '';
}

/** Noyau courant (peut etre null avant le premier appel). */
export function peekCore() {
  return core;
}

/** Noyau, construit au besoin de facon synchrone. Ne leve jamais. */
export function getCore() {
  if (core) return core;
  return initCatalog();
}

/** Construction synchrone, idempotente. */
export function initCatalog() {
  if (core) return core;
  let src = null;
  try {
    src = getGenSource();
  } catch (_e) {
    src = null;
  }
  const b = builder(src);
  for (const s of b.steps) s();
  core = b.done();
  return core;
}

/**
 * Construction en tranches : yieldFn() est attendu entre deux tranches (rend la main a l'interface).
 * Renvoie { core, slices:[ms] }. Ne leve jamais.
 */
export async function initCatalogAsync(yieldFn) {
  const slices = [];
  if (core) return { core, slices };
  let src = null;
  try {
    src = getGenSource();
  } catch (_e) {
    src = null;
  }
  const b = builder(src);
  for (const s of b.steps) {
    const t = nowMs();
    s();
    slices.push(nowMs() - t);
    if (typeof yieldFn === 'function') await yieldFn();
    if (core) return { core, slices }; // construit entre-temps par un appel synchrone
  }
  if (!core) core = b.done();
  return { core, slices };
}

/** Vide le noyau (tests, changement de source). */
export function resetCatalogCore() {
  core = null;
}

export function catalogStatus() {
  const c = core;
  return c
    ? { status: c.status, reason: c.reason || '', size: c.N, alive: c.alive }
    : { status: 'idle', reason: '', size: 0, alive: 0 };
}

/* ----------------------------- acces aux blocs de lignes et d'etapes ----------------------------- */

export function loadBlock(c, kind, b) {
  const cache = kind === 'lines' ? c.lines : c.stepsBlk;
  if (cache[b] !== null) return cache[b] || null;
  const bk = c.blk[b];
  const monde = bk.kind === 'monde';
  let text = null;
  try {
    if (monde) {
      const k = b - c.mondeBlock0;
      text = kind === 'lines' ? c.monde.loaders.lines(k) : c.monde.loaders.timers(k);
    } else text = kind === 'lines' ? c.source.loaders.lines(b) : c.source.loaders.steps(b);
  } catch (_e) {
    text = null;
  }
  const width = kind === 'lines' ? bk.LW : bk.SW;
  const expected = (kind === 'lines' ? c.blockLines[b] : c.blockPhr[b]) * width;
  if (typeof text !== 'string' || text.length !== expected) {
    cache[b] = false;
    // un bloc du monde illisible ne prive que ses recettes : le segment genere reste utilisable
    if (!monde) markDegraded(c, `bloc ${kind}-${b} absent ou tronque`);
    return null;
  }
  cache[b] = text;
  return text;
}

/** Groupes de phrases d'une case : [[idPhrase,...], ...] (une liste par etape), ou null. */
export function phraseGroups(c, row) {
  if (!c || c.status !== 'ready' || !(row >= 0 && row < c.N) || c.cols.flags[row] & 4) return null;
  if (isMondeRow(c, row)) return null; // etapes du monde : textes du CDN (mondePacks.js), minuteurs dans mondeTimers
  const text = loadBlock(c, 'steps', (row / c.SHARD) | 0);
  if (!text) return null;
  const n = c.cols.nPhr[row];
  const start = c.stepStart[row];
  const groups = [];
  let cur = [];
  for (let k = 0; k < n; k++) {
    const v = readInt(text, (start + k) * 2, 2);
    if (v < 0) {
      markDegraded(c, `etapes illisibles, case ${row}`);
      return null;
    }
    const cont = v >= c.PHRASE_CONT;
    const id = cont ? v - c.PHRASE_CONT : v;
    if (id >= c.nPhrases) {
      markDegraded(c, `phrase inconnue, case ${row}`);
      return null;
    }
    cur.push(id);
    if (!cont) {
      groups.push(cur);
      cur = [];
    }
  }
  if (cur.length) groups.push(cur);
  return groups;
}

/** Minuteurs des etapes d'une case du monde : { stepTimers, stepKinds }, ou null. */
export function mondeTimers(c, row) {
  if (!isMondeRow(c, row) || c.cols.flags[row] & 4) return null;
  const b = (row / c.SHARD) | 0;
  const text = loadBlock(c, 'steps', b);
  if (!text) return null;
  const W = c.blk[b].SW;
  const n = c.cols.nPhr[row];
  const start = c.stepStart[row];
  const stepTimers = {};
  const stepKinds = {};
  for (let k = 0; k < n; k++) {
    const v = readInt(text, (start + k) * W, W);
    if (v < 0) return null;
    const g = Math.floor(v / 65536);
    const sec = v % 65536;
    if (g > 0 && g < GENRE_NOM.length && sec > 0) {
      stepTimers[k] = sec;
      stepKinds[k] = GENRE_NOM[g];
    }
  }
  return { stepTimers, stepKinds };
}

/** Lignes d'ingredients d'une case : [{ key, qty, unit, optional? }], ou null. */
export function ingredientLines(c, row) {
  const b = (row / c.SHARD) | 0;
  const text = loadBlock(c, 'lines', b);
  if (!text) return null;
  const bk = c.blk[b];
  const n = c.cols.nIng[row];
  const start = c.lineStart[row];
  const out = new Array(n);
  for (let k = 0; k < n; k++) {
    const v = readInt(text, (start + k) * bk.LW, bk.LW);
    if (v < 0) {
      markDegraded(c, `lignes illisibles, case ${row}`);
      return null;
    }
    const key = c.ING[v & bk.ingMask];
    const p = (v >> bk.ING_BITS) & bk.pairMask;
    if (!key || p >= bk.pairQty.length) {
      markDegraded(c, `ligne invalide, case ${row}`);
      return null;
    }
    const line = { key, qty: bk.pairQty[p], unit: bk.pairUnit[p] };
    if ((v >> bk.optShift) & 1) line.optional = true;
    out[k] = line;
  }
  return out;
}

/** Recette complete (meme forme qu'une entree de recipes.json, plus family, dp, sub, generated), ou null. */
function build(c, row) {
  const col = c.cols;
  const ingredients = ingredientLines(c, row);
  if (!ingredients) return null;
  const monde = isMondeRow(c, row);
  const groups = monde ? null : phraseGroups(c, row);
  const tm = monde ? mondeTimers(c, row) : null;
  if (monde ? !tm : !groups) return null;
  const stepTimers = tm ? tm.stepTimers : {};
  const stepKinds = tm ? tm.stepKinds : {};
  let oven = monde ? col.oven[row] * 5 : 0;
  (groups || []).forEach((g, k) => {
    let best = -1;
    for (const id of g) {
      if (c.pTemp[id] > oven) oven = c.pTemp[id];
      if (c.pGenre[id] > 0 && c.pSec[id] > 0 && (best < 0 || c.pSec[id] > c.pSec[best])) best = id;
    }
    if (best >= 0) {
      stepTimers[k] = c.pSec[best];
      stepKinds[k] = GENRE_NOM[c.pGenre[best]];
    }
  });
  const tagMask = col.tags[row];
  const tags = [];
  for (let k = 0; k < c.TAGS.length; k++) if ((tagMask >> k) & 1) tags.push(c.TAGS[k]);
  const f = col.family[row];
  const family = f > 0 ? c.FAMILIES[f - 1] : null;
  const flags = col.flags[row];
  const mains = [col.main1[row], col.main2[row]].filter((x) => x > 0).map((x) => c.ING[x - 1]);
  const r = {
    id: idFromRow(row),
    course: c.COURSES[col.course[row]],
    sub: c.SUBS[col.sub[row]],
    // portions reelles de la recette (colonne serv du generateur, 6 a 20 pour un gateau ou une quiche gardes
    // en quantites entieres) ; 4 pour les donnees qui ne la portent pas encore
    servings: col.serv && col.serv[row] > 0 ? col.serv[row] : 4,
    timeMin: col.time[row] * 5,
    difficulty: col.diff[row] + 1,
    tags,
    kcal: col.kcal[row] * 10,
    protein: col.prot[row],
    leftoverOk: (flags & 1) !== 0,
    keepDays: col.keep[row],
    freezable: (flags & 2) !== 0,
    ingredients,
    stepTimers,
    stepKinds,
    ovenTempC: oven,
    family,
    dp: {
      family,
      main: mains[0] || null,
      mains,
      key: mains.filter((k) => !KEY_EXCLUDED.includes(k)),
    },
    generated: true,
  };
  if (monde) {
    r.origin = 'monde';
    r.pays = col.pays[row] > 0 ? c.PAYS[col.pays[row] - 1] || null : null;
  }
  return r;
}

/* --------------------------------------- facade --------------------------------------- */

const legacyMaps = new WeakMap();
function legacyMapOf(list) {
  let m = legacyMaps.get(list);
  if (!m) {
    m = new Map();
    for (const r of list) if (r && typeof r.id === 'string') m.set(r.id, r);
    legacyMaps.set(list, m);
  }
  return m;
}

/**
 * Catalog : facade d'acces aux recettes (get, has, size) compatible avec indexRecipes.
 * Resolution : recettes personnelles, puis recettes ecrites a la main, puis recettes generees.
 * values() ne renvoie JAMAIS les recettes generees (liste fermee : ecrites a la main + personnelles) ;
 * les generees se lisent par identifiant, par case ou par page bornee (rows). Aucune iteration complete.
 */
export class Catalog {
  /** legacy : tableau (ou fonction qui le renvoie) des recettes ecrites a la main. custom : Map id -> recette. */
  constructor(legacy, custom) {
    this._legacy = legacy;
    this._custom = custom instanceof Map ? custom : new Map();
    this._cuisine = null; // withCooked : { ids, faire, cache }
  }

  _list() {
    const l = typeof this._legacy === 'function' ? this._legacy() : this._legacy;
    return Array.isArray(l) ? l : [];
  }

  _core() {
    return getCore();
  }

  /** Meme catalogue avec des recettes personnelles (objets valides uniquement). */
  withCustom(list) {
    const m = new Map();
    for (const r of Array.isArray(list) ? list : [])
      if (estObjet(r) && typeof r.id === 'string' && r.id) m.set(r.id, r);
    const out = new Catalog(this._legacy, m);
    if (this._cuisine) out._cuisine = { ...this._cuisine, cache: new Map() };
    return out;
  }

  /**
   * Même catalogue où les recettes `ids` sont rendues telles que le foyer les cuisine : faire(recette) renvoie la
   * recette avec ses ingrédients remplacés, ou l'objet reçu si rien ne change. Résolu à la lecture : les données
   * peuvent finir de charger après la création.
   */
  withCooked(ids, faire) {
    const out = new Catalog(this._legacy, this._custom);
    const set = new Set(arr(ids).filter((x) => typeof x === 'string' && x));
    if (set.size && typeof faire === 'function') out._cuisine = { ids: set, faire, cache: new Map() };
    return out;
  }

  /** Recette `r` telle qu'elle est cuisinée (même objet tant que la recette d'origine ne change pas). */
  _cuire(r) {
    const k = this._cuisine;
    if (!k || !r || !k.ids.has(r.id)) return r;
    let v = k.cache.get(r.id);
    if (!v || v.src !== r) {
      // une case relue après avoir quitté le cache est un objet neuf mais la même recette
      if (v && r.generated && v.core === this._core()) return v.out;
      v = { src: r, core: this._core(), out: k.faire(r) || r };
      k.cache.set(r.id, v);
    }
    return v.out;
  }

  /** Cases générées cuisinées autrement que la recette d'origine : [{ row, recipe }], triées. */
  cookedRows() {
    const out = [];
    if (!this._cuisine) return out;
    const lm = legacyMapOf(this._list());
    for (const id of this._cuisine.ids) {
      if (this._custom.has(id) || lm.has(id)) continue;
      const row = this.rowOf(id);
      if (row < 0) continue;
      const brute = this._brut(row);
      const recipe = this._cuire(brute);
      if (brute && recipe !== brute) out.push({ row, recipe });
    }
    return out.sort((a, b) => a.row - b.row);
  }

  get custom() {
    return this._custom;
  }

  get status() {
    return this._core().status;
  }

  /** Comptes : ecrites a la main + personnelles + generees non retirees. */
  get size() {
    const lm = legacyMapOf(this._list());
    let extra = 0;
    for (const id of this._custom.keys()) if (!lm.has(id)) extra++;
    return lm.size + extra + this._core().alive;
  }

  get legacyCount() {
    return legacyMapOf(this._list()).size;
  }

  /** Numero de case de l'identifiant g-... existant et non retire, sinon -1. */
  rowOf(id) {
    const row = rowFromId(id);
    if (row < 0) return -1;
    const c = this._core();
    return c.status === 'ready' && row < c.N && !(c.cols.flags[row] & 4) ? row : -1;
  }

  idOf(row) {
    return Number.isInteger(row) && row >= 0 ? idFromRow(row) : '';
  }

  has(id) {
    if (typeof id !== 'string') return false;
    if (this._custom.has(id) || legacyMapOf(this._list()).has(id)) return true;
    return this.rowOf(id) >= 0;
  }

  get(id) {
    if (typeof id !== 'string') return undefined;
    const own = this._custom.get(id);
    if (own) return this._cuire(own);
    const old = legacyMapOf(this._list()).get(id);
    if (old) return this._cuire(old);
    const row = this.rowOf(id);
    return row >= 0 ? this.getRow(row) || undefined : undefined;
  }

  /** Recette d'une case (cache de 600 objets), ou null. */
  getRow(row) {
    return this._cuire(this._brut(row));
  }

  _brut(row) {
    const c = this._core();
    if (
      c.status !== 'ready' ||
      !Number.isInteger(row) ||
      row < 0 ||
      row >= c.N ||
      c.cols.flags[row] & 4
    )
      return null;
    const hit = c.lru.get(row);
    if (hit) {
      c.lru.delete(row);
      c.lru.set(row, hit);
      return hit;
    }
    const r = build(c, row);
    if (!r) return null;
    c.lru.set(row, r);
    if (c.lru.size > LRU_SIZE) c.lru.delete(c.lru.keys().next().value);
    return r;
  }

  /** Objet neuf (hors cache) : pour les tests d'aller-retour. */
  materialize(row) {
    const c = this._core();
    if (
      c.status !== 'ready' ||
      !Number.isInteger(row) ||
      row < 0 ||
      row >= c.N ||
      c.cols.flags[row] & 4
    )
      return null;
    return build(c, row);
  }

  /**
   * Recettes ecrites a la main puis personnelles (tableau neuf). Jamais les recettes generees, sauf les rares
   * que le foyer cuisine autrement (withCooked) : leurs colonnes ne les decrivent plus.
   */
  values() {
    const lm = legacyMapOf(this._list());
    const out = [];
    for (const [id, r] of lm) if (!this._custom.has(id)) out.push(this._cuire(r));
    for (const r of this._custom.values()) out.push(this._cuire(r));
    for (const x of this.cookedRows()) out.push(x.recipe);
    return out;
  }

  /** Page bornee de numeros de cases non retirees : au plus MAX_PAGE a partir de start. */
  rows(start = 0, count = 100) {
    const c = this._core();
    if (c.status !== 'ready') return [];
    const out = [];
    const n = Math.max(0, Math.min(MAX_PAGE, Math.floor(count) || 0));
    for (let i = Math.max(0, Math.floor(start) || 0); i < c.N && out.length < n; i++)
      if (!(c.cols.flags[i] & 4)) out.push(i);
    return out;
  }

  /** Colonne brute (lecture seule par convention) : course, sub, family, tags, time, kcal, cost, alg, main1... */
  column(name) {
    const c = this._core();
    return c.status === 'ready' && c.cols[name] ? c.cols[name] : null;
  }

  /** Cout par personne en euros (hors placard), lu dans la colonne cost ; 0 si inconnu. */
  costPP(row) {
    const c = this._core();
    return c.status === 'ready' && row >= 0 && row < c.N ? c.cols.cost[row] / 10 : 0;
  }

  get rowCount() {
    return this._core().N;
  }

  get ingredientKeys() {
    const c = this._core();
    return c.status === 'ready' ? c.ING : [];
  }
}
