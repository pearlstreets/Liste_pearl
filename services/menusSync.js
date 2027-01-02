// Sauvegarde des menus sur le compte Pearl Streets. Le serveur stocke sans fusionner : chaque
// passage lit l'état du compte, fusionne clé par clé (lib/menus/sync.js), écrit le résultat ici,
// puis renvoie ce que le serveur n'a pas. Hors ligne ou en erreur, rien n'est perdu : les clés
// restent "à envoyer" et repartent à la prochaine écriture, au prochain lancement ou au prochain
// retour au premier plan. Aucune nouvelle tentative automatique, donc aucune boucle.
import { apiJsonWithStatus, getTokens } from './api';
import { getSecureItem } from './secureStorage';
import { onMenusRemoteChange, notifierMenusRemoteChange, viderMenusRemoteChange } from './menusRemoteRegistre';
import { SYNC_KEYS, lireEtatServeur, mergeSync, mergeFirstLogin } from '../lib/menus/sync';
import { personnesPourCompte } from '../lib/menus/personnes';
import { reconcilierFavoris, viderFavoris } from '../lib/favorisCompte';
import { demanderFavorisCommuns, oublierFavorisCommuns } from './favorisCommuns';
import {
  applySyncEntries,
  archiverMenus,
  basculerMenus,
  confirmSyncSent,
  readSyncSnapshot,
  readSyncState,
  rendreMenus,
  setMenusSyncListener,
} from '../lib/menus/storage';

const SYNC_PATH = '/users/list-menus/sync/';
export const PUSH_DELAY_MS = 3000;
export const FLUSH_TIMEOUT_MS = 2500;
export const MAX_PUT_ATTEMPTS = 3;
// Limite du serveur pour un envoi (TAILLE_MAX_SYNC de list_menus_views.py).
export const MAX_SYNC_BYTES = 512 * 1024;

let timer = null;
let running = null;
let again = false;
let session = 0; // change à la déconnexion : tout échange en cours est alors abandonné
let appStateSub = null;
let lastAppState = null;
let againNow = false; // passage suivant tout de suite (départ en arrière-plan), sans délai

const statusListeners = new Set();

// Le registre vit dans un module minuscule (les écrans s'abonnent sans charger toute la synchro).
export { onMenusRemoteChange };
export function onMenusSyncStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

function notifyMerge(keys, filled) {
  if (keys.length === 0) return;
  notifierMenusRemoteChange({ keys, filled });
}
function notifyStatus() {
  for (const fn of [...statusListeners]) {
    try {
      fn();
    } catch {}
  }
}

async function readAuth() {
  try {
    const raw = await getSecureItem('KEY_AUTH');
    const auth = raw ? JSON.parse(raw) : null;
    return auth && typeof auth === 'object' ? auth : null;
  } catch {
    return null;
  }
}

// Identifiant du compte connecté : uniquement s'il y a une session (jetons) et un identifiant.
async function currentOwner() {
  try {
    const tokens = await getTokens();
    if (!tokens || !tokens.access) return null;
  } catch {
    return null;
  }
  const auth = await readAuth();
  const id = auth && auth.id;
  return id === null || id === undefined || id === '' ? null : String(id);
}

/** État affiché dans les réglages. */
export async function loadMenusSyncStatus() {
  const owner = await currentOwner();
  if (!owner) return { connected: false, account: '', lastSyncAt: 0, pending: false };
  const auth = await readAuth();
  const st = await readSyncState();
  const same = st.owner === owner;
  return {
    connected: true,
    account: String((auth && (auth.email || auth.pseudo || auth.username)) || ''),
    lastSyncAt: same ? st.lastSyncAt : 0,
    pending: !same || Object.keys(st.dirty).length > 0,
  };
}

const pick = (data, keys) => {
  const out = {};
  for (const k of keys) out[k] = data[k];
  return out;
};
// Taille en octets UTF-8 du corps envoyé (celle que mesure le serveur).
function tailleOctets(obj) {
  const s = JSON.stringify(obj);
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

// Clés à envoyer retenues sur l'appareil, de la plus lourde à la plus légère (recettes d'abord).
function clesARetenir(data, toPush) {
  const poids = (k) => (data[k] ? JSON.stringify(data[k]).length : 0);
  return [...toPush].sort(
    (a, b) => (b === 'myRecipes') - (a === 'myRecipes') || poids(b) - poids(a)
  );
}

// Corps sans les clés retenues : le compte garde sa propre version de ces clés (jamais effacée).
function sansCles(data, held, remoteData) {
  const out = { ...data };
  for (const k of held) {
    if (remoteData && Object.prototype.hasOwnProperty.call(remoteData, k)) out[k] = remoteData[k];
    else delete out[k];
  }
  return out;
}

// Envoi trop volumineux : les journaux Muscu en attente d'envoi (le sien et ceux des autres personnes suivies)
// partent d'abord allégés (séances les plus anciennes gardées sur l'appareil seulement), avant de retenir des
// clés entières.
export function allegerJournal(data, toPush, corpsDe, max = MAX_SYNC_BYTES) {
  const e = data.muscuLog;
  const p = data.personnes;
  const journal = toPush.includes('muscuLog') && e && Array.isArray(e.v);
  const autres = toPush.includes('personnes') && p && p.v && typeof p.v === 'object';
  if (!journal && !autres) return data;
  if (tailleOctets(corpsDe(data)) <= max) return data;
  let essai = data;
  for (const n of [60, 30, 10, 0]) {
    essai = { ...data };
    if (journal) essai.muscuLog = { ...e, v: n ? e.v.slice(-n) : [] };
    if (autres) essai.personnes = { ...p, v: personnesPourCompte(p.v, n) };
    if (tailleOctets(corpsDe(essai)) <= max) return essai;
  }
  return essai;
}

/** Sexe et date de naissance du compte (copie locale du profil serveur), ou null. Ne lève jamais. */
export async function lireMoiDuCompte() {
  try {
    const raw = await getSecureItem('KEY_PROFILE');
    const p = raw ? JSON.parse(raw) : null;
    return p && typeof p === 'object' ? { gender: p.gender, dob: p.dob } : null;
  } catch {
    return null;
  }
}

const stampsOf = (data) => {
  const out = {};
  for (const [k, e] of Object.entries(data)) if (e && Number.isFinite(e.u)) out[k] = e.u;
  return out;
};

// Un passage complet : lecture, fusion, écriture locale, envoi si le serveur n'est pas à jour.
async function cycle(sess, owner) {
  const alive = () => sess === session;
  const debut = await readSyncState();
  if (debut.owner && debut.owner !== owner) {
    // Données d'un autre compte encore sur l'appareil : jamais lues, jamais envoyées. Mises de côté pour son
    // retour ; si la copie échoue, rien n'est effacé ni échangé, nouvel essai au prochain passage.
    if (!(await archiverMenus(debut.owner)) || !alive()) return;
    let suite = { ok: false, rendues: [] };
    await viderFavoris(async () => {
      suite = await basculerMenus(debut.owner, owner);
    });
    notifyMerge(SYNC_KEYS, suite.rendues);
    if (!suite.ok) return;
  } else if (!debut.owner) {
    const { ok, rendues } = await rendreMenus(owner);
    if (rendues.length) notifyMerge(SYNC_KEYS, rendues);
    if (!ok) return;
  }
  // Favoris de l'appareil pas encore dans la sauvegarde (première fois après la mise à jour).
  await reconcilierFavoris();
  if (!alive()) return;
  const res = await apiJsonWithStatus('GET', SYNC_PATH);
  if (!alive() || !res.ok) return;
  let remote = lireEtatServeur(res.data);
  if (!remote) return; // réponse inexploitable : surtout ne rien écraser

  let retenues = 0; // clés lourdes gardées sur l'appareil après un refus 413
  for (let essai = 1; essai <= MAX_PUT_ATTEMPTS; essai++) {
    const snap = await readSyncSnapshot();
    if (!alive()) return;
    // Rattaché au changement de compte mais jamais échangé avec lui : c'est encore sa première fusion.
    const rattache =
      snap.state.owner && (snap.state.lastSyncAt || Object.keys(snap.state.base).length);
    const { data, toApply, toPush } = rattache
      ? mergeSync(snap.entries, remote.data, snap.state)
      : mergeFirstLogin(snap.entries, remote.data);
    const applied = await applySyncEntries({
      owner,
      entries: pick(data, toApply),
      stamps: snap.state.stamps,
      dirty: toPush,
    });
    if (!applied.ok) return;
    notifyMerge(applied.applied, applied.filled);
    if (!alive()) return;
    if (applied.applied.includes('favoris')) await reconcilierFavoris();
    if (!alive()) return;
    // Clé saisie pendant la fusion : la version du compte reste à réunir au prochain passage.
    let held = [];
    const recu = () => {
      const sent = stampsOf(data);
      for (const k of [...applied.skipped, ...held]) delete sent[k];
      return sent;
    };

    if (toPush.length === 0) {
      await confirmSyncSent({ owner, sent: recu() });
      return;
    }
    // Trop volumineux pour le compte : les clés les plus lourdes restent "à envoyer" sur
    // l'appareil, les autres partent.
    const ordre = clesARetenir(data, toPush);
    const envoi = allegerJournal(data, toPush, (d) => ({
      base_version: remote.version,
      data: sansCles(d, [], remote.data),
    }));
    const corps = () => ({
      base_version: remote.version,
      data: sansCles(envoi, held, remote.data),
    });
    held = ordre.slice(0, retenues);
    while (held.length < ordre.length && tailleOctets(corps()) > MAX_SYNC_BYTES)
      held = ordre.slice(0, held.length + 1);
    if (held.length >= ordre.length || tailleOctets(corps()) > MAX_SYNC_BYTES) {
      console.warn('[menus] sauvegarde trop volumineuse, données gardées sur l appareil');
      return;
    }
    const put = await apiJsonWithStatus('PUT', SYNC_PATH, corps());
    if (!alive()) return;
    if (put.ok) {
      await confirmSyncSent({ owner, sent: recu() });
      if (held.length > 0)
        console.warn('[menus] sauvegarde trop volumineuse, données gardées sur l appareil');
      return;
    }
    if (put.status === 413) {
      retenues = held.length + 1;
      continue;
    }
    if (put.status !== 409) return;
    remote = lireEtatServeur(put.data);
    if (!remote) return;
  }
}

async function passage() {
  const sess = session;
  try {
    const owner = await currentOwner();
    if (owner && sess === session) await cycle(sess, owner);
  } catch {
    // Hors ligne ou serveur indisponible : reprise au prochain passage, sans message.
  }
  // Après les menus : les favoris reçus des autres téléphones sont alors connus. Jamais attendu.
  if (sess === session) demanderFavorisCommuns();
}

/** Lance un passage tout de suite (ou un de plus après celui en cours). Ne lève jamais. */
export function requestMenusSync() {
  if (running) {
    again = true;
    return running;
  }
  running = passage().finally(() => {
    running = null;
    notifyStatus();
    if (again) {
      again = false;
      if (againNow) requestMenusSync();
      else schedulePush();
    }
    againNow = false;
  });
  return running;
}

function schedulePush() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    requestMenusSync();
  }, PUSH_DELAY_MS);
  if (timer && typeof timer.unref === 'function') timer.unref();
}

setMenusSyncListener(schedulePush);

/**
 * Vrai si rien ne serait perdu en effaçant les menus de l'appareil : tout est déjà sur le compte
 * (rattaché au compte, rien en attente), ou il n'y a aucune donnée de menus. Ne lève jamais (doute : faux).
 */
export async function menusSavedOnAccount() {
  try {
    const owner = await currentOwner();
    const st = await readSyncState();
    const pending = Object.keys((st && st.dirty) || {}).length > 0;
    if (st && st.owner && !pending && (!owner || st.owner === owner)) return true;
    const snap = await readSyncSnapshot();
    return !Object.values(snap.entries || {}).some((e) => e && e.v !== null && e.v !== undefined);
  } catch {
    return false;
  }
}

/**
 * Dernier envoi avant la déconnexion, borné dans le temps. Ne lève jamais.
 * Rend menusSavedOnAccount() une fois l'envoi fini ou le délai écoulé : faux = des menus n'ont pas pu partir.
 */
export async function flushMenusSync(timeoutMs = FLUSH_TIMEOUT_MS) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  try {
    if (!(await currentOwner())) return menusSavedOnAccount();
    const st = await readSyncState();
    if (st.owner && Object.keys(st.dirty).length === 0) return menusSavedOnAccount();
    let limite;
    await Promise.race([
      (async () => {
        if (running) await running;
        await requestMenusSync();
      })(),
      new Promise((r) => {
        limite = setTimeout(r, timeoutMs);
      }),
    ]);
    clearTimeout(limite);
  } catch {}
  return menusSavedOnAccount();
}

/** Déconnexion : abandonne tout échange en cours, il ne doit plus rien écrire sur l'appareil. */
export function resetMenusSyncSession() {
  session++;
  oublierFavorisCommuns();
  again = false;
  againNow = false;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  notifyStatus();
}

/** Lecture au lancement et au retour au premier plan, envoi au passage en arrière-plan. */
export function startMenusSync(AppState) {
  if (!appStateSub && AppState && typeof AppState.addEventListener === 'function') {
    lastAppState = AppState.currentState || 'active';
    appStateSub = AppState.addEventListener('change', (next) => {
      const prev = lastAppState;
      lastAppState = next;
      if (next === 'active' && prev !== 'active') requestMenusSync();
      else if (next === 'background') {
        // Envoi avant la mise en veille : délai en cours, passage à refaire ou clé en attente.
        const enAttente = !!timer || again;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        if (enAttente) {
          if (running) againNow = true;
          requestMenusSync();
        } else
          readSyncState()
            .then((st) => {
              if (!st || Object.keys(st.dirty || {}).length === 0) return;
              if (running) againNow = true;
              requestMenusSync();
            })
            .catch(() => {});
      }
    });
  }
  return requestMenusSync();
}

/** Pour les tests : remet le module à zéro. */
export function _resetMenusSyncForTests() {
  resetMenusSyncSession();
  running = null;
  if (appStateSub && appStateSub.remove) appStateSub.remove();
  appStateSub = null;
  lastAppState = null;
  viderMenusRemoteChange();
  statusListeners.clear();
}
