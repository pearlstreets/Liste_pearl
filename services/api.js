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

export async function saveTokens(access, refresh) {
  sessionExpireeEmise = false;
  await setSecureItem(TOKEN_KEY, JSON.stringify({ access, refresh, savedAt: Date.now() }));
}

export async function getTokens() {
  try {
    const raw = await getSecureItem(TOKEN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearTokens() {
  await removeSecureItem(TOKEN_KEY);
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

export function refreshTokens(staleRefresh) {
  if (!staleRefresh) return Promise.resolve(null);
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      // Déjà tourné par un autre appel entre-temps : on reprend la paire neuve.
      const current = await getTokens();
      if (current?.refresh && current.refresh !== staleRefresh && current.access && !isTokenExpired(current.access)) {
        return current;
      }
      const res = await fetchWithTimeout(`${BASE_URL}${REFRESH_PATH}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...APP_HEADERS },
        body: JSON.stringify({ refresh: staleRefresh }),
      });
      if (!res.ok) {
        // Refus du serveur (jeton de rafraîchissement expiré ou en liste
        // noire) : la session est morte, on la purge, sauf si un autre appel a
        // fait tourner la paire entre-temps. Une panne réseau (exception plus
        // bas) garde la session.
        if (res.status === 401 || res.status === 403) {
          const now = await getTokens();
          if (!now?.refresh || now.refresh === staleRefresh) {
            await clearTokens();
            await removeSecureItem('KEY_AUTH');
            annoncerSessionExpiree();
          }
        }
        return null;
      }
      const data = await res.json();
      // Lire les deux formes (`access` sur /token/refresh/, `access_token` ailleurs).
      const newAccess = data.access || data.access_token;
      if (!newAccess) return null;
      const newRefresh = data.refresh || data.refresh_token || staleRefresh;
      await saveTokens(newAccess, newRefresh);
      return { access: newAccess, refresh: newRefresh };
    } catch {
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
  if (tokens?.access && isTokenExpired(tokens.access) && tokens?.refresh) {
    refreshed = await refreshTokens(tokens.refresh);
    if (refreshed?.access) headers['Authorization'] = `Bearer ${refreshed.access}`;
  } else if (tokens?.access) {
    headers['Authorization'] = `Bearer ${tokens.access}`;
  }

  const url = `${BASE_URL}${endpoint}`;
  const lecture = String(options.method || 'GET').toUpperCase() === 'GET';
  const delai = timeoutMs || (lecture ? API_TIMEOUT_LECTURE : API_TIMEOUT);
  let res = await envoyer(url, { ...options, headers }, delai, lecture);

  // If 401, try refresh once more
  const refreshToUse = refreshed?.refresh || tokens?.refresh;
  if (res.status === 401 && refreshToUse) {
    const again = await refreshTokens(refreshToUse);
    if (again?.access) {
      headers['Authorization'] = `Bearer ${again.access}`;
      res = await envoyer(url, { ...options, headers }, delai, lecture);
    }
  } else if (res.status === 401 && headers['Authorization'] && !refreshToUse) {
    // Jeton refusé et aucun jeton de rafraîchissement (ancien stockage, données abîmées) : même
    // parcours que le refus du rafraîchissement, session purgée et reconnexion proposée.
    const now = await getTokens();
    if (!now?.refresh) {
      await clearTokens();
      await removeSecureItem('KEY_AUTH');
      annoncerSessionExpiree();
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
