// Connexion avec l'app Pearl Streets (PKCE, comme OAuth) : fonctions pures,
// sans react-native, testées dans __tests__/connexion-pearlstreets.test.js.
// Pearl List garde le `verifier`, n'envoie que son empreinte (`challenge`) à
// l'app Pearl Streets, puis échange le code reçu en retour contre une session
// en présentant le `verifier`. Aucun module natif : SHA-256 en JS pur.

export const LIEN_PEARL_STREETS = 'pearlstreets://connexion-list';
export const SCHEMA_RETOUR = 'pearl-list://connexion-pearlstreets';
// Retour du code par lien universel (iOS, natif 1.0.21+) : seule Pearl List
// ouvre ce chemin (apple-app-site-association de pearlstreets.com), alors que
// n'importe quelle app peut déclarer pearl-list://.
export const RETOUR_HTTPS = 'https://pearlstreets.com/list-connexion/retour';
export const DUREE_ATTENTE_MS = 10 * 60 * 1000;

const ALPHABET_VERIFIER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
const ALPHABET_STATE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// ---------- SHA-256 (FIPS 180-4) ----------
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function utf8(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const d = str.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

// Empreinte SHA-256 d'une chaîne (encodée en UTF-8) : tableau de 32 octets.
export function sha256(str) {
  const bytes = utf8(String(str));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
  bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      W[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) | 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  const out = [];
  for (const v of H) out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  return out;
}

export const enHex = (octets) => octets.map((b) => (b < 16 ? '0' : '') + b.toString(16)).join('');

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
// base64url sans remplissage (RFC 4648 §5).
export function base64url(octets) {
  let s = '';
  for (let i = 0; i < octets.length; i += 3) {
    const n = (octets[i] << 16) | ((octets[i + 1] || 0) << 8) | (octets[i + 2] || 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < octets.length) s += B64[(n >> 6) & 63];
    if (i + 2 < octets.length) s += B64[n & 63];
  }
  return s;
}

export const challengeDe = (verifier) => base64url(sha256(verifier));

// ---------- Aléa ----------
// Générateur cryptographique OBLIGATOIRE (verifier et state sont des secrets) :
// jamais de repli Math.random. Source par défaut : globalThis.crypto (absent
// sous Hermes) ; l'app passe expo-crypto (services/connexionPearlStreets.js).
export class AleaIndisponible extends Error {
  constructor() { super('alea_indisponible'); this.name = 'AleaIndisponible'; }
}

export function sourceValide(c) {
  return !!(c && typeof c.getRandomValues === 'function');
}

function octetsAleatoires(n, source) {
  const c = source !== undefined ? source : (typeof globalThis !== 'undefined' ? globalThis.crypto : undefined);
  if (!sourceValide(c)) throw new AleaIndisponible();
  const a = new Uint8Array(n);
  try { c.getRandomValues(a); } catch { throw new AleaIndisponible(); }
  return Array.from(a);
}

// Chaîne aléatoire sans biais (tirages rejetés au-delà du dernier multiple).
export function chaineAleatoire(longueur, alphabet, source) {
  const max = 256 - (256 % alphabet.length);
  let s = '';
  while (s.length < longueur) {
    for (const b of octetsAleatoires(longueur * 2, source)) {
      if (b < max) s += alphabet[b % alphabet.length];
      if (s.length === longueur) break;
    }
  }
  return s;
}

export const nouveauVerifier = (source) => chaineAleatoire(64, ALPHABET_VERIFIER, source);
export const nouveauState = (source) => chaineAleatoire(32, ALPHABET_STATE, source);

// ---------- Liens ----------
// `retourHttps` : demande à l'app Pearl Streets de rendre le code par RETOUR_HTTPS.
export const lienPearlStreets = (challenge, state, retourHttps = false) =>
  `${LIEN_PEARL_STREETS}?challenge=${encodeURIComponent(challenge)}&state=${encodeURIComponent(state)}${retourHttps === true ? '&retour=https' : ''}`;

// Version « a.b.c » au moins égale à `min` ? (false si illisible)
export function versionAuMoins(v, min) {
  if (typeof v !== 'string' || !/^\d+(\.\d+)*$/.test(v.trim())) return false;
  const a = v.trim().split('.').map(Number);
  const b = String(min).split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return true;
}

function lireParametres(query) {
  const p = {};
  for (const part of String(query || '').split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    const k = i < 0 ? part : part.slice(0, i);
    const v = i < 0 ? '' : part.slice(i + 1);
    try { p[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch { /* ignoré */ }
  }
  return p;
}

// Lien de retour pearl-list://connexion-pearlstreets?code=…&state=… (ou
// erreur=refus|echec), ou https://pearlstreets.com/list-connexion/retour?…
// (lien universel). null si ce n'est pas l'un de ces liens.
export function lireRetour(url) {
  if (typeof url !== 'string') return null;
  const u = url.trim();
  const m = /^pearl-list:\/\/+connexion-pearlstreets\/?(?:\?([^#]*))?/i.exec(u)
    || /^https:\/\/(?:www\.)?pearlstreets\.com\/list-connexion\/retour\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(u);
  if (!m) return null;
  const p = lireParametres(m[1]);
  return {
    code: typeof p.code === 'string' && p.code ? p.code : null,
    erreur: typeof p.erreur === 'string' && p.erreur ? p.erreur : null,
    state: typeof p.state === 'string' ? p.state : '',
  };
}

// Comparaison en temps constant (longueurs égales) du state attendu et reçu.
export function stateValide(attendu, recu) {
  if (typeof attendu !== 'string' || typeof recu !== 'string' || !attendu || attendu.length !== recu.length) return false;
  let diff = 0;
  for (let i = 0; i < attendu.length; i++) diff |= attendu.charCodeAt(i) ^ recu.charCodeAt(i);
  return diff === 0;
}

// Demande en attente encore valable ?
export const attenteValable = (attente, maintenant = Date.now()) =>
  !!(attente && attente.verifier && attente.state && typeof attente.expiresAt === 'number' && attente.expiresAt > maintenant);
