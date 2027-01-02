import { CONFIG, APP_HEADERS } from './config';
import { EN_TETE_PROVENANCE, provenanceInstallation } from './provenanceInstall';
import { sanitizeResponse, isTokenExpired, requestFingerprint } from './security';
import { getSecureItem, setSecureItem, removeSecureItem } from './secureStorage';

// Base URL from config
const BASE_URL = CONFIG.API_URL;
const TOKEN_KEY = 'MARKETPLACE_TOKENS';
const API_TIMEOUT = 8000; // 8s timeout
// Lectures (GET) : délai plus long et une nouvelle tentative après une pause, pour les réseaux
// faibles. Les écritures (POST, PUT, DELETE, paiement) ne sont jamais renvoyées.
const API_TIMEOUT_LECTURE = 15000;
const PAUSE_NOUVELLE_TENTATIVE_MS = 1000;

// ========== TOKEN MANAGEMENT ==========
// Jetons dans le stockage chiffré de l'appareil (Keychain / Keystore), avec
// migration depuis l'ancienne clé AsyncStorage et repli AsyncStorage en cas
// d'échec : voir services/secureStorage.js.

// Session expirée annoncée une seule fois (plusieurs requêtes peuvent échouer ensemble) ; une
// nouvelle paire de jetons (connexion) réarme l'annonce.
let sessionExpireeEmise = false;
function annoncerSessionExpiree() {
  if (sessionExpireeEmise) return;
  sessionExpireeEmise = true;
  try {
    // Chargé ici : `api` reste utilisable sans react-native (tests).
    require('react-native').DeviceEventEmitter.emit('SESSION_EXPIREE');
  } catch {}
}

// Avance à chaque connexion ou effacement : un rafraîchissement commencé avant n'écrit plus rien.
let epoque = 0;

// Mémoires propres au compte (cartes : services/payment.js), vidées à chaque connexion, déconnexion ou
// session expirée. Par abonnement, sinon `api` et ces modules s'importeraient l'un l'autre.
const surChangementSession = new Set();
export function auChangementDeSession(fn) {
  surChangementSession.add(fn);
  return () => surChangementSession.delete(fn);
}
// Avant ET après l'écriture : une lecture partie entre les deux porte encore les anciens jetons.
async function changerSession(ecrire) {
  const prevenir = () => surChangementSession.forEach((fn) => { try { fn(); } catch {} });
  prevenir();
  try {
    await ecrire();
  } finally {
    prevenir();
  }
}

export async function saveTokens(access, refresh) {
  epoque += 1;
  sessionExpireeEmise = false;
  await changerSession(() =>
    setSecureItem(TOKEN_KEY, JSON.stringify({ access, refresh, savedAt: Date.now() }))
  );
}

// Lève si le stockage est momentanément illisible (ce n'est pas « déconnecté »).
async function lireJetons() {
  const raw = await getSecureItem(TOKEN_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function getTokens() {
  try {
    return await lireJetons();
  } catch {
    return null;
  }
}

export async function clearTokens() {
  epoque += 1;
  await changerSession(() => removeSecureItem(TOKEN_KEY));
}

// ========== TOKEN REFRESH ==========

// Rafraîchissement des jetons CLIENT par la route commune `/token/refresh/`
// (même route que l'app AppUser). Corps `{ refresh }`, réponse
// `{ access, refresh }` : le serveur fait TOURNER le jeton de rafraîchissement
// (l'ancien est mis en liste noire), il faut donc enregistrer le nouveau.
// L'ancienne route `/admin/refresh-token/` (réservée à l'espace admin) n'est
// plus appelée.
const REFRESH_PATH = '/token/refresh/';

// Un seul rafraîchissement à la fois : avec la rotation, deux appels parallèles
// présentant le même jeton feraient refuser le second. Les appels concurrents
// attendent la même promesse.
let refreshInFlight = null;

// Compte porté par un jeton, null si illisible.
export function compteDuJeton(token) {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const id = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))).user_id;
    return id === undefined || id === null ? null : String(id);
  } catch {
    return null;
  }
}

function memeCompte(a, b) {
  const x = compteDuJeton(a);
  const y = compteDuJeton(b);
  return x === null || y === null || x === y;
}

// Présente un jeton au serveur. -> { paire } | { refuse: true } | {} (panne : la session est gardée).
// Seul un 401 avec le corps JSON de l'API veut dire « session fermée » : ni 400, 403, 429, 5xx, ni page HTML.
async function demanderPaire(refresh) {
  const res = await fetchWithTimeout(`${BASE_URL}${REFRESH_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...APP_HEADERS },
    body: JSON.stringify({ refresh }),
  });
  const data = await res.json();
  if (!data || typeof data !== 'object') return {};
  if (!res.ok) return { refuse: res.status === 401 && !!(data.detail || data.code || data.message) };
  // Lire les deux formes (`access` sur /token/refresh/, `access_token` ailleurs).
  const access = data.access || data.access_token;
  if (!access) return {};
  return { paire: { access, refresh: data.refresh || data.refresh_token || refresh } };
}

// Mot de passe en cours de changement : le serveur refuse déjà l'ancien jeton
// alors que la paire neuve n'est pas encore enregistrée. Un refus reçu dans cet
// intervalle ne ferme rien ; un vrai refus reviendra au prochain appel.
let fermetureSuspendue = 0;
export async function sansFermerLaSession(action) {
  fermetureSuspendue += 1;
  try {
    return await action();
  } finally {
    fermetureSuspendue -= 1;
  }
}

async function fermerSession() {
  if (fermetureSuspendue > 0) return;
  // Lancés ensemble : une connexion faite juste après n'est pas effacée.
  await Promise.all([clearTokens(), removeSecureItem('KEY_AUTH')].map((p) => p.catch(() => {})));
  annoncerSessionExpiree();
}

export function refreshTokens(staleRefresh) {
  if (!staleRefresh) return Promise.resolve(null);
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const current = await lireJetons();
      // Déconnecté, ou autre compte connecté entre-temps : rien à rafraîchir.
      if (!current?.refresh || !memeCompte(current.refresh, staleRefresh)) return null;
      // Déjà tourné par un autre appel entre-temps : on reprend la paire neuve.
      if (current.refresh !== staleRefresh && current.access && !isTokenExpired(current.access)) {
        return current;
      }
      let presente = current.refresh;
      for (let essai = 0; essai < 2; essai++) {
        const { paire, refuse } = await demanderPaire(presente);
        if (!paire && !refuse) return null;
        const avant = epoque;
        const now = await lireJetons();
        // Déconnexion ou connexion pendant l'échange : ni écriture ni fermeture.
        if (epoque !== avant || !now?.refresh || !memeCompte(now.refresh, presente)) return null;
        if (now.refresh === presente) {
          if (refuse) {
            await fermerSession();
            return null;
          }
          await setSecureItem(
            TOKEN_KEY,
            JSON.stringify({ ...paire, savedAt: Date.now() }),
            { garderAncienne: true }
          );
          return paire;
        }
        // Une paire plus récente est enregistrée : jamais écrasée ; après un refus, essayée une fois.
        if (paire) return now;
        presente = now.refresh;
      }
      return null;
    } catch {
      // Panne réseau, réponse illisible ou stockage illisible : la session est gardée.
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

// ========== SECURE FETCH ==========

async function apiFetch(endpoint, { multipart, timeoutMs, ...options } = {}) {
  const tokens = await getTokens();
  const headers = {
    // Envoi de fichiers (FormData) : le Content-Type multipart est posé par fetch.
    ...(multipart ? {} : { 'Content-Type': 'application/json' }),
    'X-Request-ID': requestFingerprint(), // Track requests
    ...APP_HEADERS,
    // Provenance publicitaire de l'installation (services/provenanceInstall),
    // sur les POST : le serveur la range sur le compte créé.
    ...(String(options.method || '').toUpperCase() === 'POST'
      ? { [EN_TETE_PROVENANCE]: provenanceInstallation() } : {}),
    ...(options.headers || {}),
  };

  // Auto-refresh if token expired
  let refreshed = null;
  let sessionFermee = false;
  if (tokens?.access && isTokenExpired(tokens.access) && tokens?.refresh) {
    refreshed = await refreshTokens(tokens.refresh);
    // Rafraîchissement en panne : l'ancien jeton part quand même, jamais une requête d'invité.
    if (!refreshed) sessionFermee = !(await getTokens())?.refresh;
    if (!sessionFermee) headers['Authorization'] = `Bearer ${refreshed?.access || tokens.access}`;
  } else if (tokens?.access) {
    headers['Authorization'] = `Bearer ${tokens.access}`;
  }

  const url = `${BASE_URL}${endpoint}`;
  const lecture = String(options.method || 'GET').toUpperCase() === 'GET';
  const delai = timeoutMs || (lecture ? API_TIMEOUT_LECTURE : API_TIMEOUT);
  let res = await envoyer(url, { ...options, headers }, delai, lecture);

  // If 401, try refresh once more
  const refreshToUse = refreshed?.refresh || tokens?.refresh;
  if (res.status === 401 && refreshToUse && !sessionFermee) {
    const again = await refreshTokens(refreshToUse);
    if (again?.access) {
      headers['Authorization'] = `Bearer ${again.access}`;
      res = await envoyer(url, { ...options, headers }, delai, lecture);
    }
  }

  return res;
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// Erreur réseau typée pour l'écran : `code` vaut 'TIMEOUT' (délai dépassé) ou 'RESEAU' (pas de
// connexion), message traduit. Le `name` d'origine est gardé (AbortError, TypeError).
export function erreurReseau(e) {
  const timeout = !!e && e.name === 'AbortError';
  const code = timeout ? 'TIMEOUT' : 'RESEAU';
  let message = timeout
    ? 'Le serveur met trop de temps à répondre. Vérifiez votre connexion et réessayez.'
    : 'Connexion impossible. Vérifiez votre réseau et réessayez.';
  try {
    // Chargé ici : `api` reste utilisable sans react-native (tests).
    message = require('../i18n').default.t(timeout ? 'common.erreurDelai' : 'common.erreurReseau', { defaultValue: message });
  } catch {}
  const err = new Error(message);
  err.name = (e && e.name) || 'Error';
  err.code = code;
  err.cause = e;
  return err;
}

// Envoi avec délai ; une lecture qui échoue (délai, réseau) est retentée une fois après une pause.
async function envoyer(url, options, delai, lecture) {
  try {
    return await fetchWithTimeout(url, options, delai);
  } catch (e) {
    if (!lecture) throw erreurReseau(e);
  }
  await attendre(PAUSE_NOUVELLE_TENTATIVE_MS);
  try {
    return await fetchWithTimeout(url, options, delai);
  } catch (e) {
    throw erreurReseau(e);
  }
}

// Fetch with AbortController timeout (exporté : délai commun des autres services)
export async function fetchWithTimeout(url, options = {}, timeoutMs = API_TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// ========== API METHODS (with response sanitization) ==========

// Lecture du corps JSON sans planter : un corps JSON est rendu tel quel, même
// sur une erreur HTTP (les appelants y lisent le message du serveur). Un corps
// illisible (page HTML d'un 502, réponse vide) lève une erreur propre portant
// le statut si la requête a échoué, et donne un objet vide si elle a réussi.
async function readJson(res) {
  let data;
  try {
    data = await res.json();
  } catch {
    if (!res.ok) {
      let message = `Le serveur ne répond pas correctement (HTTP ${res.status}). Veuillez réessayer.`;
      try {
        // Chargé ici : `api` reste utilisable sans react-native (tests).
        message = require('../i18n').default.t('common.serveurIllisible', {
          status: res.status,
          defaultValue: message,
        });
      } catch {}
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return {};
  }
  return sanitizeResponse(data);
}

export async function apiGet(endpoint) {
  const res = await apiFetch(endpoint, { method: 'GET' });
  return readJson(res);
}

// `timeoutMs` (facultatif) : délai propre à un appel long (paiement). Sans lui, délai habituel.
export async function apiPost(endpoint, body, { timeoutMs } = {}) {
  const res = await apiFetch(endpoint, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs,
  });
  return readJson(res);
}

export async function apiPut(endpoint, body) {
  const res = await apiFetch(endpoint, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return readJson(res);
}

export async function apiDelete(endpoint, body) {
  const opts = { method: 'DELETE' };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await apiFetch(endpoint, opts);
  return readJson(res);
}

// Variante qui garde le statut HTTP, pour les appels où un `message` dans le
// corps ne suffit pas à distinguer succès et échec (suppression de compte).
// Ne lève pas si le corps n'est pas du JSON (page d'erreur HTML d'un 502) ;
// lève seulement si le réseau est coupé ou le délai dépassé, comme les autres.
export async function apiDeleteWithStatus(endpoint, body) {
  const opts = { method: 'DELETE' };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await apiFetch(endpoint, opts);
  let data = null;
  try {
    data = sanitizeResponse(await res.json());
  } catch {
    data = null;
  }
  return { ok: !!res.ok, status: res.status, data };
}

// Requête JSON qui garde le statut HTTP (sauvegarde des menus : 200, 409 et 413 ont chacun leur
// sens). Ne lève que si le réseau est coupé ou le délai dépassé.
// `timeoutMs` : délai propre à un appel long (lecture d'une page par le serveur, par exemple).
export async function apiJsonWithStatus(method, endpoint, body, { timeoutMs } = {}) {
  const opts = { method, timeoutMs };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await apiFetch(endpoint, opts);
  let data = null;
  try {
    data = sanitizeResponse(await res.json());
  } catch {
    data = null;
  }
  return { ok: !!res.ok, status: res.status, data };
}

// `method` : POST par défaut ; PUT pour les vues qui n'acceptent que PUT
// (ex. /users/update-profile/).
// Même rafraîchissement du jeton que les autres appels (jeton expiré, 401).
export async function apiUpload(endpoint, formData, method = 'POST') {
  const res = await apiFetch(endpoint, { method, body: formData, multipart: true });
  return readJson(res);
}

// Comme apiUpload, avec le statut HTTP ; un corps illisible n'est pas une erreur (data = null).
export async function apiUploadWithStatus(endpoint, formData, { timeoutMs } = {}) {
  const res = await apiFetch(endpoint, {
    method: 'POST',
    body: formData,
    multipart: true,
    timeoutMs,
  });
  let data = null;
  try {
    data = sanitizeResponse(await res.json());
  } catch {
    data = null;
  }
  return { ok: !!res.ok, status: res.status, data };
}

export { BASE_URL };
