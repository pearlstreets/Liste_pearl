// Stockage des menus (AsyncStorage). Lecture tolérante (JSON corrompu -> valeurs
// par défaut, jamais d'exception), écritures sérialisées (aucune course),
// enveloppe versionnée { v, data } avec migration.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanEnvois } from './envois';
import { estObjet, arr, coupeTexte } from './util';
import { defaultProfile, normalizeProfile, cleanPrefs } from './profile';
import {
  SYNC_KEYS,
  LEGACY_STAMP,
  valeurValide,
  elaguerSuppressionsJournal,
  unirSuppressionsJournal,
  elaguerSuppressionsPersonnes,
  unirSuppressionsPersonnes,
  retirerSeancesPersonnes,
} from './sync';
import { cleanListes, listesVides } from './listes';
import { cleanCarnets, carnetsVides } from './carnets';
import { cleanFavoris, favorisVides } from './favoris';
import { cleanSubstitutions } from './substitutions';
import { cleanQualites } from './qualites';
import { cleanFaitMaison } from './faitMaison';
import { cleanNotesExos, reprendreLocales, sansPersonne } from './notesExos';
import { cleanMyRecipes, MY_RECIPE_ID } from './myRecipes';
import { cleanReminders, defaultReminders } from './reminders';
import { cleanFamilyShare, defaultFamilyShare } from './sharedWeek';
import { cleanBatch } from './batch';
import { programmeActivite } from './muscuActivite';
import { cleanGouts, goutsVides, cleanDetailStock } from './goutsModele';
import { cleanMembers, cleanMember, principalMember, memberWithMoi, moiFromAccount } from './needs';
import {
  champsActivite,
  cleanMuscu,
  muscuComplete,
  defaultMuscu,
  moiFromMuscu,
  muscuWithMoi,
  reconcileMoi,
  sportFromMuscu,
  todayKey,
} from './muscu';
import { cleanProgram, cleanLog, cleanSession, LOG_MAX } from './muscuTraining';
import { cleanReglages, reglagesKey } from './muscuSeanceReglages';
import { clesArchivePersonne, seancesArchivees } from './muscuStatsArchive';
import {
  cleanActives,
  cleanPersonnes,
  defaultPersonnes,
  idValide,
  journalAllege,
  journalRecu,
  personnesPourCompte,
  personnesRecues,
  prenomDe,
} from './personnes';

export const SCHEMA_VERSION = 1;
export const MENUS_KEY = {
  profile: 'MENUS_PROFILE',
  plan: 'MENUS_PLAN',
  history: 'MENUS_HISTORY',
  favorites: 'MENUS_FAVORITES',
  notes: 'MENUS_NOTES',
  cooked: 'MENUS_COOKED',
  fridge: 'MENUS_FRIDGE',
  myRecipes: 'MENUS_MY_RECIPES',
  myRecipesDeleted: 'MENUS_MY_RECIPES_DELETED',
  reminders: 'MENUS_REMINDERS',
  familyShare: 'MENUS_FAMILY_SHARE',
  batch: 'MENUS_BATCH',
  household: 'MENUS_HOUSEHOLD',
  applied: 'MENUS_LIST_APPLIED',
  meta: 'MENUS_META',
  sent: 'MENUS_SENT_PACKS',
  envois: 'MENUS_ENVOIS',
  panierMenus: 'MENUS_AU_PANIER',
  sync: 'MENUS_SYNC_STATE',
  muscu: 'MENUS_MUSCU',
  muscuProgram: 'MENUS_MUSCU_PROGRAM',
  muscuLog: 'MENUS_MUSCU_LOG',
  // Séances supprimées du journal { id: date de suppression } (lib/menus/sync.js), sauvegardées sur le compte.
  muscuLogDeleted: 'MENUS_MUSCU_LOG_DELETED',
  // Mêmes marques pour les autres personnes suivies { <id de la personne>: { id: date } }, sur le compte.
  personnesLogDeleted: 'MENUS_PERSONNES_LOG_DELETED',
  muscuActive: 'MENUS_MUSCU_ACTIVE',
  // Suivi (journées, mesures, photos avant / après) : écrit par l'écran de suivi au format brut
  // { v: 1, jours, mesures, photos } (sans enveloppe). Sauvegardé sur le compte sans les photos.
  suivi: 'MENUS_SUIVI',
  // Suivi et Muscu des autres personnes suivies du foyer (la principale garde les clés ci-dessus) :
  // { v, suivies, parId } (lib/menus/personnes.js). Sauvegardé sur le compte, sans photos, journal allégé.
  personnes: 'MENUS_PERSONNES',
  // Séance en cours des autres personnes { <id>: séance } : sur l'appareil seulement.
  personnesActive: 'MENUS_PERSONNES_ACTIVE',
  // Listes nommées de Ma Liste { v, listes, supprimees } (lib/menus/listes.js), sauvegardées sur le compte.
  listes: 'MENUS_LISTES',
  // Carnets de recettes favorites { v, carnets, supprimes } (lib/menus/carnets.js), sauvegardés sur le compte.
  carnets: 'MENUS_CARNETS',
  // Boutiques et produits favoris (lib/menus/favoris.js), copie du compte : l'app lit KEY_FAV_SHOPS et KEY_FAV_PRODUCTS.
  favoris: 'MENUS_FAVORIS_BOUTIQUES',
  // Ingrédients remplacés, par recette { <recette>: { <clé>: <remplaçant> } } (lib/menus/substitutions.js) :
  // sauvegardés sur le compte.
  substitutions: 'MENUS_SUBSTITUTIONS',
  // Qualités choisies (bio, halal...), par recette { <recette>: { <clé>: <qualité> } } (lib/menus/qualites.js) :
  // sauvegardées sur le compte. Absente = aucune.
  qualites: 'MENUS_QUALITES',
  // « Je le fais » : recette maison choisie par ingrédient { <clé>: <recette maison> } (lib/menus/faitMaison.js) :
  // sauvegardé sur le compte. Absente = tout s'achète.
  faitMaison: 'MENUS_FAIT_MAISON',
  // Notes personnelles des exercices, par personne (lib/menus/notesExos.js), sauvegardées sur le compte.
  notesExos: 'MENUS_NOTES_EXOS',
  // Goûts du foyer (notes privées, refus, préférences d'ingrédients, duels, semaine type) { v, ... }
  // (lib/menus/goutsModele.js) : sauvegardés sur le compte.
  gouts: 'MENUS_GOUTS',
  // Détails facultatifs des aliments du frigo { <clé>: { qty?, unit?, expires? } } : à côté de MENUS_FRIDGE
  // (liste de clés inchangée, qu'une ancienne version relit telle quelle), sur l'appareil.
  fridgeDetails: 'MENUS_FRIDGE_DETAILS',
  // Lundi ('AAAA-MM-JJ') de la dernière confirmation du frigo « Cette semaine » : la question « Toujours chez
  // vous ? » n'est posée qu'à la semaine suivante. Sur l'appareil seulement.
  fridgeWeek: 'MENUS_FRIDGE_SEMAINE',
  // Réponses « Vous avez déjà ? » de la semaine { weekStart, removed, pantryOn } : sur l'appareil seulement.
  coursesCochees: 'MENUS_COURSES_COCHEES',
};
// À effacer à la déconnexion / suppression du compte.
export const MENUS_KEYS = Object.values(MENUS_KEY);
// Préférences sport (lib/menus/sport.js), locales seulement : effacées avec le reste.
const MENUS_KEYS_LOCALES = ['MENUS_MUSCU_SPORT'];
// Cumul des économies et médaille des 100 € (CLE_ECONOMIES de components/menus/semaine/useElanMenus.js) :
// effacé par « Tout réinitialiser » (à la déconnexion, par services/auth.js).
const CLE_ECONOMIES_ELAN = 'menus_elan_economies';
// Archives annuelles du journal Muscu (MENUS_MUSCU_LOG_ARCHIVE_<année>, hors MENUS_KEYS) : effacées
// elles aussi à la déconnexion (services/auth.js).
export const MUSCU_LOG_ARCHIVE_PREFIX = 'MENUS_MUSCU_LOG_ARCHIVE_';
// Archives d'une autre personne : MENUS_MUSCU_LOG_ARCHIVE_<année>__<id du membre> (même préfixe).
const SUFFIXE_ARCHIVE = '__';
const cleArchive = (annee, personneId) =>
  `${MUSCU_LOG_ARCHIVE_PREFIX}${annee}${personneId ? `${SUFFIXE_ARCHIVE}${personneId}` : ''}`;

const HISTORY_MAX = 26;

/* ----------------------------- file d'écriture ----------------------------- */

let chain = Promise.resolve();
// Nombre d'opérations (écritures, mises à jour) en file ou en cours : tant qu'il est nul, une
// lecture peut partir sans attendre la file (rien à ordonner), et ses lectures simultanées
// sont regroupées par AsyncStorage en un seul appel natif.
let ecrituresEnCours = 0;
function enqueueLecture(fn) {
  const run = chain.then(fn, fn);
  chain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}
function enqueue(fn) {
  ecrituresEnCours += 1;
  const run = enqueueLecture(fn);
  const fin = () => {
    ecrituresEnCours -= 1;
  };
  run.then(fin, fin);
  return run;
}

/* ------------------------------- validations ------------------------------- */

const cleanPlan = (v) => {
  if (!estObjet(v) || !Array.isArray(v.meals)) return null;
  const meals = v.meals.filter(
    (m) => estObjet(m) && /^[0-6]-(matin|midi|soir)$/.test(String(m.key))
  );
  return { ...v, meals, warnings: arr(v.warnings) };
};
const cleanIds = (v) =>
  arr(v)
    .filter((x) => typeof x === 'string' && x)
    .filter((x, i, a) => a.indexOf(x) === i);
// Clé d'un aliment du frigo écrit en objet ({ key, qty, expires }) : jamais perdu, gardé comme clé.
const cleFrigo = (x) =>
  typeof x === 'string'
    ? x
    : estObjet(x) && typeof (x.key || x.cle || x.id) === 'string'
      ? x.key || x.cle || x.id
      : null;
const cleanFridge = (v) => cleanIds(arr(v).map(cleFrigo));
const cleanFridgeDetails = (v) => {
  const out = {};
  if (!estObjet(v)) return out;
  for (const [k, d] of Object.entries(v)) {
    if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const c = cleanDetailStock(d);
    if (c) out[k] = c;
  }
  return out;
};
const cleanNotes = (v) => {
  const out = {};
  if (estObjet(v))
    for (const [k, t] of Object.entries(v))
      if (typeof t === 'string' && t.trim()) out[k] = coupeTexte(t, 2000);
  return out;
};
const cleanCooked = (v) => {
  const out = {};
  if (estObjet(v)) {
    for (const [k, e] of Object.entries(v)) {
      if (!estObjet(e)) continue;
      const c = Math.max(0, Math.floor(Number(e.count) || 0));
      if (c > 0) out[k] = { count: c, last: Number(e.last) || 0 };
    }
  }
  return out;
};
const cleanApplied = (v) => {
  const out = {};
  if (estObjet(v)) for (const [k, l] of Object.entries(v)) out[k] = cleanIds(l).slice(-20);
  return out;
};
const cleanMeta = (v) => {
  if (!estObjet(v)) return { onboarded: false };
  const out = { onboarded: !!v.onboarded };
  // Lecteur de séance Muscu : musique et voix coupées ou non (réglage de l'appareil).
  if (typeof v.muscuMusic === 'boolean') out.muscuMusic = v.muscuMusic;
  if (typeof v.muscuVoice === 'boolean') out.muscuVoice = v.muscuVoice;
  // Rythme des répétitions par exercice, en ms (lib/menus/muscuTempo.js, bornes 1,5 s à 6 s).
  if (estObjet(v.muscuTempo)) {
    const tempo = {};
    for (const [k, ms] of Object.entries(v.muscuTempo))
      if (k && typeof ms === 'number' && ms >= 1500 && ms <= 6000) tempo[k] = ms;
    out.muscuTempo = tempo;
  }
  return out;
};
const cleanSent = (v) => {
  const out = {};
  if (!estObjet(v)) return out;
  for (const [id, m] of Object.entries(v)) {
    if (!estObjet(m)) continue;
    const o = {};
    for (const [k, n] of Object.entries(m)) {
      const x = Math.floor(Number(n));
      if (Number.isFinite(x) && x > 0) o[k] = x;
    }
    out[id] = o;
  }
  return out;
};
// Articles mis au panier depuis les Menus (panierMenus.js), par semaine : les 3 plus récentes.
const cleanPanierMenus = (v) => {
  const out = {};
  if (!estObjet(v)) return out;
  for (const w of Object.keys(v).sort().slice(-3)) {
    const l = arr(v[w]).filter(
      (x) => estObjet(x) && typeof x.key === 'string' && x.q > 0 && x.u > 0 && estObjet(x.art)
    );
    if (l.length) out[w] = l.slice(-300);
  }
  return out;
};
// Recettes personnelles supprimées : { id: date }, les 500 plus récentes.
const cleanDeleted = (v) => {
  if (!estObjet(v)) return {};
  const l = Object.entries(v).filter(
    ([id, t]) => MY_RECIPE_ID.test(id) && Number.isFinite(t) && t > 0
  );
  l.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(l.slice(0, 500));
};
const cleanHistory = (v) => arr(v).map(cleanPlan).filter(Boolean).slice(-HISTORY_MAX);
// État de la sauvegarde : compte propriétaire des données locales, horodatage et "à envoyer" par clé.
const defaultSync = () => ({ owner: null, stamps: {}, base: {}, dirty: {}, lastSyncAt: 0 });
const cleanSync = (v) => {
  const out = defaultSync();
  if (!estObjet(v)) return out;
  if (typeof v.owner === 'string' && v.owner) out.owner = v.owner;
  if (Number.isFinite(v.lastSyncAt)) out.lastSyncAt = v.lastSyncAt;
  // Empreinte du suivi au dernier passage (écrit hors de ce module : un changement s'y voit ainsi).
  if (estObjet(v.sigs) && typeof v.sigs.suivi === 'string') out.sigs = { suivi: v.sigs.suivi };
  for (const k of SYNC_KEYS) {
    if (estObjet(v.stamps) && Number.isFinite(v.stamps[k]) && v.stamps[k] > 0)
      out.stamps[k] = v.stamps[k];
    if (estObjet(v.base) && Number.isFinite(v.base[k])) out.base[k] = v.base[k];
    if (estObjet(v.dirty) && v.dirty[k]) out.dirty[k] = true;
  }
  return out;
};

// Personnes du foyer { members } (needs.js), préférences des menus { prefs } (profile.js), mode 'simple'|'perso'
// et marques de suppression { membersDeleted: { id: date } }, rangés hors du profil : voir household dans sync.js.
// prefs, mode et membersDeleted n'existent qu'une fois posés.
const defaultHousehold = () => ({ members: [] });
const cleanMembersDeleted = (v) => {
  if (!estObjet(v)) return {};
  const l = Object.entries(v).filter(
    ([id, t]) => typeof id === 'string' && id && id.length <= 40 && Number.isFinite(t) && t > 0
  );
  l.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(l.slice(0, 200));
};
const cleanHousehold = (v) => {
  const o = estObjet(v) ? v : {};
  const out = { members: cleanMembers(o.members) };
  if (estObjet(o.prefs)) out.prefs = cleanPrefs(o.prefs);
  if (o.mode === 'simple' || o.mode === 'perso') out.mode = o.mode;
  const marques = cleanMembersDeleted(o.membersDeleted);
  if (Object.keys(marques).length) out.membersDeleted = marques;
  return out;
};

// Suivi { v: 1, jours: { 'AAAA-MM-JJ': {...} }, mesures: [...], photos: [...] } : lecture tolérante, les
// autres champs éventuels sont gardés tels quels.
const JOUR_RE = /^\d{4}-\d{2}-\d{2}$/;
export const cleanSuiviStocke = (v) => {
  const o = estObjet(v) ? v : {};
  const jours = {};
  if (estObjet(o.jours))
    for (const [k, x] of Object.entries(o.jours)) if (JOUR_RE.test(k) && estObjet(x)) jours[k] = x;
  return {
    ...o,
    v: Number.isInteger(o.v) && o.v > 0 ? o.v : 1,
    jours,
    mesures: arr(o.mesures).filter(estObjet),
    photos: arr(o.photos).filter((x) => estObjet(x) || typeof x === 'string'),
  };
};
const defaultSuiviStocke = () => cleanSuiviStocke(null);
/** Suivi tel qu'il part sur le compte : sans les photos (fichiers de l'appareil). */
export const suiviPourCompte = (v) => {
  const { photos: _p, ...reste } = cleanSuiviStocke(v);
  return reste;
};
// Empreinte courte et stable du suivi envoyé (djb2 sur le JSON).
export function empreinteSuivi(v) {
  const t = JSON.stringify(suiviPourCompte(v));
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return `${t.length}:${(h >>> 0).toString(36)}`;
}

// Journal Muscu tel qu'il part sur le compte : tout le journal local (LOG_MAX séances au plus), sans les
// réglages recopiés du programme (repos, répétitions visées), recalculés à la lecture. La fusion
// (garderHistoriqueJournal, lib/menus/sync.js) garde toujours les MUSCU_LOG_SYNC plus récentes, puis les
// plus anciennes tant que l'envoi reste sous sa limite de taille : seules ces MUSCU_LOG_SYNC sont sûres
// d'être sur le compte (hasMuscuHorsCompte).
export const MUSCU_LOG_SYNC = 120;
export const journalPourCompte = (list, max = LOG_MAX) => journalAllege(list, max);
// Journal reçu du compte réuni au journal local (lib/menus/personnes.js).
export { journalRecu };

// Une entrée par clé : valeur par défaut, nettoyage, migration (de la version `from` vers SCHEMA_VERSION).
const SPEC = {
  profile: { def: () => defaultProfile(), clean: (v) => normalizeProfile(v) },
  plan: { def: () => null, clean: cleanPlan },
  history: { def: () => [], clean: cleanHistory },
  favorites: { def: () => [], clean: cleanIds },
  notes: { def: () => ({}), clean: cleanNotes },
  cooked: { def: () => ({}), clean: cleanCooked },
  fridge: { def: () => [], clean: cleanFridge },
  myRecipes: { def: () => [], clean: cleanMyRecipes },
  myRecipesDeleted: { def: () => ({}), clean: cleanDeleted },
  reminders: { def: defaultReminders, clean: cleanReminders },
  familyShare: { def: defaultFamilyShare, clean: cleanFamilyShare },
  batch: { def: () => null, clean: cleanBatch },
  household: { def: defaultHousehold, clean: cleanHousehold },
  applied: { def: () => ({}), clean: cleanApplied },
  meta: { def: () => ({ onboarded: false }), clean: cleanMeta },
  sent: { def: () => ({}), clean: cleanSent },
  envois: { def: () => ({}), clean: cleanEnvois },
  panierMenus: { def: () => ({}), clean: cleanPanierMenus },
  sync: { def: defaultSync, clean: cleanSync },
  muscu: { def: defaultMuscu, clean: cleanMuscu },
  muscuProgram: { def: () => null, clean: cleanProgram },
  muscuLog: { def: () => [], clean: cleanLog },
  muscuLogDeleted: { def: () => ({}), clean: (v) => elaguerSuppressionsJournal(v) },
  personnesLogDeleted: { def: () => ({}), clean: (v) => elaguerSuppressionsPersonnes(v) },
  muscuActive: { def: () => null, clean: cleanSession },
  suivi: { def: defaultSuiviStocke, clean: cleanSuiviStocke },
  personnes: { def: defaultPersonnes, clean: cleanPersonnes },
  personnesActive: { def: () => ({}), clean: cleanActives },
  listes: { def: listesVides, clean: cleanListes },
  carnets: { def: carnetsVides, clean: cleanCarnets },
  favoris: { def: favorisVides, clean: cleanFavoris },
  substitutions: { def: () => ({}), clean: cleanSubstitutions },
  qualites: { def: () => ({}), clean: cleanQualites },
  faitMaison: { def: () => ({}), clean: cleanFaitMaison },
  notesExos: { def: () => ({}), clean: cleanNotesExos },
  gouts: { def: goutsVides, clean: cleanGouts },
  fridgeDetails: { def: () => ({}), clean: cleanFridgeDetails },
  fridgeWeek: { def: () => null, clean: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null) },
  coursesCochees: {
    def: () => null,
    clean: (v) =>
      estObjet(v) && typeof v.weekStart === 'string'
        ? { weekStart: v.weekStart, removed: cleanIds(v.removed), pantryOn: v.pantryOn === true }
        : null,
  },
};

// Migrations : version -> fonction(data) qui rend la donnée de la version suivante.
// v0 = valeur nue sans enveloppe (jamais écrite par cette version, prévue pour les essais).
const MIGRATIONS = { 0: (d) => d };

function migrate(from, data) {
  let v = Number.isInteger(from) ? from : 0;
  let d = data;
  while (v < SCHEMA_VERSION) {
    const fn = MIGRATIONS[v];
    try {
      d = fn ? fn(d) : d;
    } catch {
      return undefined;
    }
    v++;
  }
  return d;
}

// Lecture détaillée : { ok, value, why }. ok:false = donnée présente mais illisible ici
// ('error' : lecture impossible, par exemple ligne trop grande sous Android ; 'future' : écrite
// par une version plus récente ; 'corrupt' : JSON ou forme invalide). value = valeur par défaut.
// multiGet d'une seule clé : les appels du même instant sont fusionnés par AsyncStorage en un
// seul aller-retour natif. Sans multiGet (ou s'il échoue), repli sur getItem, qui lève comme avant.
async function lireCle(k) {
  if (typeof AsyncStorage.multiGet === 'function') {
    try {
      const r = await AsyncStorage.multiGet([k]);
      if (Array.isArray(r) && Array.isArray(r[0])) return r[0][1];
    } catch {}
  }
  return AsyncStorage.getItem(k);
}

async function readEntry(name) {
  const spec = SPEC[name];
  const illisible = (why) => ({ ok: false, value: spec.def(), why });
  let raw;
  try {
    raw = await lireCle(MENUS_KEY[name]);
  } catch {
    return illisible('error');
  }
  try {
    if (raw === null || raw === undefined || raw === '') return { ok: true, value: spec.def() };
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return illisible('corrupt');
    }
    let data = parsed;
    if (estObjet(parsed) && Number.isInteger(parsed.v) && 'data' in parsed) {
      if (parsed.v > SCHEMA_VERSION) return illisible('future'); // écrit par une version plus récente : on ne touche pas
      data = migrate(parsed.v, parsed.data);
    } else {
      data = migrate(0, parsed);
    }
    if (data === undefined) return illisible('corrupt');
    if (data === null) return { ok: true, value: spec.def() };
    if (SYNC_KEYS.includes(name) && !valeurValide(name, data)) return illisible('corrupt');
    const c = spec.clean(data);
    return { ok: true, value: c === null || c === undefined ? spec.def() : c };
  } catch {
    return illisible('corrupt');
  }
}

async function readRaw(name) {
  return (await readEntry(name)).value;
}

async function writeRaw(name, value) {
  try {
    await AsyncStorage.setItem(MENUS_KEY[name], JSON.stringify({ v: SCHEMA_VERSION, data: value }));
    return true;
  } catch (e) {
    console.warn('[menus] écriture impossible', MENUS_KEY[name], e && e.message);
    return false;
  }
}

// Plusieurs clés d'un seul AsyncStorage.multiSet (valeur et état de sauvegarde ensemble).
async function writeMany(pairs) {
  const items = pairs.map(([name, value]) => [
    MENUS_KEY[name],
    JSON.stringify({ v: SCHEMA_VERSION, data: value }),
  ]);
  try {
    if (typeof AsyncStorage.multiSet === 'function') await AsyncStorage.multiSet(items);
    else for (const [k, v] of items) await AsyncStorage.setItem(k, v);
    return true;
  } catch (e) {
    console.warn('[menus] écriture impossible', items.map((x) => x[0]).join(','), e && e.message);
    return false;
  }
}

/* ------------------------------ sauvegarde : traces ------------------------------ */

let syncListener = null;
/** Appelé après chaque écriture locale d'une clé sauvegardée (envoi différé). */
export function setMenusSyncListener(fn) {
  syncListener = typeof fn === 'function' ? fn : null;
}

const writeListeners = new Set();
/**
 * fn(clés, { source }) après chaque écriture locale d'une clé sauvegardée. `source` : 'profile' (foyer
 * des menus), 'muscu' (fiche Muscu), 'moi' (accord des deux fiches) ou null. Rend le désabonnement.
 */
export function onMenusLocalWrite(fn) {
  writeListeners.add(fn);
  return () => writeListeners.delete(fn);
}
// Origine de l'écriture en cours dans la file (une seule à la fois).
let sourceEcriture = null;
function emitLocalWrite(names) {
  const info = { source: sourceEcriture };
  for (const fn of [...writeListeners]) {
    try {
      fn(names, info);
    } catch {}
  }
}
// Corps de file exécuté avec une origine d'écriture.
const avecSource = (source, fn) => async () => {
  const avant = sourceEcriture;
  sourceEcriture = source;
  try {
    return await fn();
  } finally {
    sourceEcriture = avant;
  }
};

// Horodate les clés et les marque "à envoyer" dans l'état `st` (sans l'écrire).
function stampLocalWrite(st, list) {
  const now = Date.now();
  for (const n of list) {
    // Toujours après l'horodatage connu, même si l'horloge de l'appareil retarde.
    st.stamps[n] = Math.max(now, (st.stamps[n] || 0) + 1);
    st.dirty[n] = true;
  }
}
function afterLocalWrite(list) {
  try {
    if (syncListener) syncListener();
  } catch {}
  emitLocalWrite(list);
}

// Note l'horodatage de la clé et la marque "à envoyer". Toujours appelée dans la file d'écriture.
async function noteLocalWrite(names) {
  const list = names.filter((n) => SYNC_KEYS.includes(n));
  if (list.length === 0) return;
  const st = await readRaw('sync');
  stampLocalWrite(st, list);
  await writeRaw('sync', st);
  afterLocalWrite(list);
}

// Clés Muscu sur l'appareil seulement (aucune copie ailleurs) : une valeur illisible est mise de côté
// (<clé>_BAK, puis <clé>_BAK_<ms> si une copie différente existe déjà) avant d'être remplacée.
const BACKUP_ON_CORRUPT = [
  'muscu',
  'muscuProgram',
  'muscuLog',
  'muscuActive',
  'personnes',
  'personnesActive',
];
async function backupRaw(name) {
  try {
    const raw = await AsyncStorage.getItem(MENUS_KEY[name]);
    if (raw === null || raw === undefined || raw === '') return true;
    const key = `${MENUS_KEY[name]}_BAK`;
    const had = await AsyncStorage.getItem(key);
    if (had === raw) return true;
    await AsyncStorage.setItem(
      had === null || had === undefined ? key : `${key}_${Date.now()}`,
      raw
    );
    return true;
  } catch (e) {
    console.warn('[menus] copie de secours impossible', MENUS_KEY[name], e && e.message);
    return false;
  }
}

// Sans écriture en file, la lecture part directement (readRaw n'a pas d'effet de bord) ; sinon
// elle passe derrière les écritures déjà demandées, comme avant.
const read = (name) =>
  ecrituresEnCours === 0 ? readRaw(name) : enqueueLecture(() => readRaw(name));
// Lecture + modification + écriture d'un seul tenant (pas de course entre deux appels).
const update = (name, mutator, source = null) =>
  enqueue(avecSource(source, () => updateNow(name, mutator)));
// Corps de update(), à n'appeler que depuis la file d'écriture.
async function updateNow(name, mutator) {
  let lu = await readEntry(name);
  // Lecture impossible (souvent passagère) : un second essai avant de renoncer à écrire.
  if (!lu.ok && lu.why === 'error') {
    await new Promise((r) => setTimeout(r, 250));
    lu = await readEntry(name);
  }
  const cur = lu.value;
  if (!lu.ok && lu.why !== 'corrupt') return { ok: false, value: cur };
  if (!lu.ok && SYNC_KEYS.includes(name) && !BACKUP_ON_CORRUPT.includes(name)) {
    // Clé corrompue d'un appareil rattaché à un compte : la copie du compte la réparera au
    // prochain passage ; l'écraser ici la remplacerait sur le compte. (Clés Muscu : mises de côté
    // d'abord, puis remplacées, le compte n'en a peut-être aucune copie.)
    const st = await readEntry('sync');
    if (!st.ok || st.value.owner) return { ok: false, value: cur };
  }
  if (!lu.ok && BACKUP_ON_CORRUPT.includes(name) && !(await backupRaw(name)))
    return { ok: false, value: cur };
  let next;
  try {
    next = mutator(cur);
  } catch {
    return { ok: false, value: cur };
  }
  const clean = SPEC[name].clean(next);
  const value = clean === undefined ? SPEC[name].def() : clean;
  const changed = JSON.stringify(value) !== JSON.stringify(cur);
  if (!changed || !SYNC_KEYS.includes(name)) {
    const ok = await writeRaw(name, value);
    if (ok && changed) await noteLocalWrite([name]);
    return { ok, value: clean };
  }
  // Valeur et "à envoyer" d'un seul tenant : une app tuée entre les deux ne perd pas l'envoi.
  const st = await readRaw('sync');
  stampLocalWrite(st, [name]);
  const ok = await writeMany([
    [name, value],
    ['sync', st],
  ]);
  if (ok) afterLocalWrite([name]);
  return { ok, value: clean };
}

/* --------------------------------- profil --------------------------------- */

// Le profil enregistré ne contient jamais members ni prefs : ils vivent sous la clé household (qu'une ancienne
// version ne réécrit pas), et loadProfile / saveProfile les rejoignent au profil en mémoire.
// `sport` (besoins de la fiche Muscu, needs.js) n'existe qu'en mémoire : jamais écrit non plus.
const sansMembres = (p) => {
  if (
    !estObjet(p) ||
    !(
      'members' in p ||
      'prefs' in p ||
      'mode' in p ||
      'dormant' in p ||
      'sport' in p ||
      'sportAutres' in p
    )
  )
    return p;
  const { members: _m, prefs: _p, mode: _o, dormant: _d, sport: _s, sportAutres: _a, ...reste } = p;
  return reste;
};
const joindre = (profil, foyer, sports) =>
  normalizeProfile({
    ...sansMembres(profil),
    members: foyer ? foyer.members : [],
    ...(foyer && foyer.prefs ? { prefs: foyer.prefs } : {}),
    ...(foyer && foyer.mode ? { mode: foyer.mode } : {}),
    ...(sports && sports.sport ? { sport: sports.sport } : {}),
    ...(sports && sports.sportAutres && sports.sportAutres.length
      ? { sportAutres: sports.sportAutres }
      : {}),
  });

/* ------------------------------ fiche « Moi » ------------------------------ */
// Le membre principal du foyer (menus) et la fiche Muscu décrivent la même personne : sexe, âge, taille,
// poids actuel et objectif sont recopiés de l'un à l'autre à chaque écriture (lib/menus/muscu.js).

async function muscuPresente() {
  try {
    const raw = await AsyncStorage.getItem(MENUS_KEY.muscu);
    return raw !== null && raw !== undefined && raw !== '';
  } catch {
    return false;
  }
}

// Dans la file : fiche Muscu mise aux champs du membre principal (si la fiche existe).
async function foyerVersMuscuNow(members) {
  const p = principalMember(members);
  if (!p || !(await muscuPresente())) return;
  await updateNow('muscu', (cur) => muscuWithMoi(cur, p, todayKey()));
}

// Dans la file : membre principal (ou le membre `memberId`, une autre personne suivie) mis aux champs de sa
// fiche Muscu.
async function muscuVersFoyerNow(muscu, memberId) {
  const h = await readRaw('household');
  const p = memberId ? h.members.find((m) => m.id === memberId) : principalMember(h.members);
  if (!p) return;
  const next = memberWithMoi(p, moiFromMuscu(muscu));
  if (JSON.stringify(next) === JSON.stringify(cleanMember(p))) return;
  await updateNow('household', (cur) => ({
    ...cur,
    members: cur.members.map((m) => (m.id === p.id ? next : m)),
  }));
}

// Dans la file : fiches Muscu des autres personnes suivies mises aux champs de leur membre (si la fiche existe).
async function foyerVersPersonnesNow(members) {
  const b = await readRaw('personnes');
  const p = principalMember(members);
  const today = todayKey();
  let change = false;
  const parId = { ...b.parId };
  for (const id of b.suivies) {
    const m = members.find((x) => x.id === id);
    const f = parId[id];
    if (!m || !f || !f.muscu || (p && p.id === id)) continue;
    const muscu = muscuWithMoi(f.muscu, m, today);
    if (JSON.stringify(muscu) !== JSON.stringify(f.muscu)) {
      parId[id] = { ...f, muscu };
      change = true;
    }
  }
  if (change)
    await updateNow('personnes', (cur) => ({ ...cur, parId: { ...cur.parId, ...parId } }));
}

/**
 * Accorde les deux fiches (migration douce des données d'avant, puis à chaque lecture du profil) : le
 * plus récent gagne, un champ vide prend la valeur de l'autre côté. `compte` (facultatif, { sex, age }
 * du compte Pearl Streets) préremplit le sexe et l'âge encore vides. Ne lève jamais.
 */
export function accorderFicheMoi({ compte } = {}) {
  return enqueue(
    avecSource('moi', async () => {
      try {
        const h = await readRaw('household');
        const p = principalMember(h.members);
        const presente = await muscuPresente();
        const duCompte = moiFromAccount(compte);
        if (p) {
          let membre = p;
          if (duCompte)
            membre = memberWithMoi(p, {
              sex: p.sex ? null : duCompte.sex,
              age: p.age !== null ? null : duCompte.age,
            });
          let muscu = null;
          if (presente) {
            const st = await readRaw('sync');
            const r = reconcileMoi({
              member: membre,
              muscu: await readRaw('muscu'),
              stampMember: st.stamps.household || 0,
              stampMuscu: st.stamps.muscu || 0,
              today: todayKey(),
            });
            if (r) {
              membre = r.member;
              if (r.muscuChanged) muscu = r.muscu;
            }
          }
          if (JSON.stringify(membre) !== JSON.stringify(cleanMember(p)))
            await updateNow('household', (cur) => ({
              ...cur,
              members: cur.members.map((m) => (m.id === p.id ? membre : m)),
            }));
          if (muscu) await updateNow('muscu', () => muscu);
        } else if (presente && duCompte) {
          const mu = await readRaw('muscu');
          await updateNow('muscu', () =>
            muscuWithMoi(
              mu,
              { sex: mu.sex ? null : duCompte.sex, age: mu.age !== null ? null : duCompte.age },
              todayKey()
            )
          );
        }
        return true;
      } catch {
        return false;
      }
    })
  );
}

// Besoins sportifs de la personne principale (fiche Muscu remplie) et des autres personnes suivies (leur
// fiche, leurs jours d'entraînement) : { sport, sportAutres }.
async function sportDuFoyer(foyer) {
  const out = { sport: null, sportAutres: [] };
  try {
    const p = principalMember(foyer && foyer.members);
    if (p && (await enqueue(muscuPresente)))
      out.sport = sportFromMuscu(await read('muscu'), await read('muscuProgram'), p.id);
  } catch {
    out.sport = null;
  }
  try {
    const b = await read('personnes');
    const p = principalMember(foyer && foyer.members);
    for (const id of b.suivies) {
      const f = b.parId[id];
      if (!f || !f.muscu || (p && p.id === id)) continue;
      if (!((foyer && foyer.members) || []).some((m) => m.id === id)) continue;
      const sp = sportFromMuscu(f.muscu, f.program || null, id);
      if (sp) out.sportAutres.push(sp);
    }
  } catch {
    out.sportAutres = [];
  }
  return out;
}

/** Profil avec ses personnes. `opts.compte` : { sex, age } du compte, pour préremplir la fiche « Moi ». */
export async function loadProfile(opts) {
  await accorderFicheMoi({ compte: opts && opts.compte });
  const p = await read('profile');
  let h = await read('household');
  if (estObjet(p) && (Array.isArray(p.members) || 'prefs' in p)) {
    // Profil écrit avec ses personnes (essais d'avant la clé household) : déplacées sans perte.
    const membres = Array.isArray(p.members) && p.members.length && !h.members.length;
    const prefs = estObjet(p.prefs) && !h.prefs;
    if (membres || prefs) {
      const r = await update('household', (cur) => ({
        ...cur,
        ...(membres ? { members: p.members } : {}),
        ...(prefs ? { prefs: p.prefs } : {}),
      }));
      if (!r.ok) return normalizeProfile(p);
      h = r.value;
    }
    const r = await update('profile', (cur) => sansMembres(cur));
    if (!r.ok) return joindre(p, h, await sportDuFoyer(h));
  }
  return joindre(p, h, await sportDuFoyer(h));
}

/** Fusionne un profil complet ou partiel dans le profil enregistré. Rend le profil écrit (avec ses personnes). */
export async function saveProfile(patch) {
  const pt = estObjet(patch) ? patch : {};
  let h = await read('household');
  const aMembres = Array.isArray(pt.members);
  const aMode = pt.mode === 'simple' || pt.mode === 'perso';
  if (aMembres || 'prefs' in pt || aMode) {
    // Personnes retirées par cette écriture (hors personne principale) : leurs réglages de séance locaux partent.
    let retires = [];
    const r = await update(
      'household',
      (cur) => {
        const next = { ...cur };
        if (aMembres) {
          // Une personne retirée laisse une marque de suppression (date) : une fusion avec un autre appareil
          // ne la ramène pas (sync.js). Une personne qui revient (même identifiant) efface sa marque.
          const liste = cleanMembers(pt.members);
          const gardes = new Set(liste.map((m) => m.id));
          const marques = { ...cur.membersDeleted };
          const maintenant = Date.now();
          const principal = principalMember(cur.members);
          retires = cur.members
            .filter((m) => !gardes.has(m.id) && !(principal && principal.id === m.id))
            .map((m) => m.id);
          for (const m of cur.members) if (!gardes.has(m.id)) marques[m.id] = maintenant;
          for (const id of gardes) delete marques[id];
          next.members = liste;
          next.membersDeleted = marques;
        }
        // préférences partielles fusionnées dans celles déjà réglées
        if ('prefs' in pt)
          next.prefs = { ...(cur && cur.prefs), ...(estObjet(pt.prefs) ? pt.prefs : {}) };
        if (aMode) next.mode = pt.mode;
        return next;
      },
      'profile'
    );
    if (r.ok) {
      h = r.value;
      // Fiche « Moi » : la fiche Muscu suit le membre principal.
      if (aMembres) await enqueue(avecSource('profile', () => foyerVersMuscuNow(h.members)));
      if (retires.length) {
        const cles = retires.filter(idValide).map((id) => reglagesKey(id));
        await enqueue(async () => {
          try {
            await removeKeys(cles);
            await oublierNotesNow(retires);
          } catch {}
        });
      }
      if (aMembres)
        await enqueue(
          avecSource('profile', async () => {
            try {
              await foyerVersPersonnesNow(h.members);
            } catch {}
          })
        );
    }
  }
  // Adultes et enfants découlent des personnes ; le profil est écrit sans elles.
  const r = await update('profile', (cur) =>
    sansMembres(
      normalizeProfile({
        ...sansMembres(cur),
        ...sansMembres(pt),
        members: h.members,
        ...(h.mode ? { mode: h.mode } : {}),
      })
    )
  );
  return joindre(r.value, h, await sportDuFoyer(h));
}

/* ----------------------------- plan et historique ----------------------------- */

export const loadPlan = () => read('plan');
export async function savePlan(plan) {
  const c = cleanPlan(plan);
  if (!c) return false;
  return (await update('plan', () => c)).ok;
}
export async function clearPlan() {
  return enqueue(async () => {
    try {
      const had = await AsyncStorage.getItem(MENUS_KEY.plan);
      await AsyncStorage.removeItem(MENUS_KEY.plan);
      if (had !== null && had !== undefined) await noteLocalWrite(['plan']);
      return true;
    } catch {
      return false;
    }
  });
}

export const loadHistory = () => read('history');
/** Ajoute un plan à l'historique (le même plan, même semaine et même empreinte, est remplacé). */
export async function pushHistory(plan, now = Date.now()) {
  const c = cleanPlan(plan);
  if (!c) return false;
  return (
    await update('history', (cur) => {
      const entry = { ...c, savedAt: now };
      const rest = cur.filter(
        (p) => !((p.weekStart || null) === (c.weekStart || null) && p.fingerprint === c.fingerprint)
      );
      return [...rest, entry].slice(-HISTORY_MAX);
    })
  ).ok;
}

/* ---------------------------- favoris, notes, cuisinées ---------------------------- */

export const loadFavorites = () => read('favorites');
export async function toggleFavorite(id) {
  if (typeof id !== 'string' || !id) return null;
  let now = false;
  const r = await update('favorites', (cur) => {
    now = !cur.includes(id);
    return now ? [...cur, id] : cur.filter((x) => x !== id);
  });
  return r.ok ? now : null;
}

export const loadNotes = () => read('notes');
export async function setNote(id, text) {
  if (typeof id !== 'string' || !id) return false;
  return (
    await update('notes', (cur) => {
      const next = { ...cur };
      const t = typeof text === 'string' ? text.trim() : '';
      if (t) next[id] = t;
      else delete next[id];
      return next;
    })
  ).ok;
}

export const loadCooked = () => read('cooked');
export async function markCooked(id, when = Date.now()) {
  if (typeof id !== 'string' || !id) return false;
  return (
    await update('cooked', (cur) => ({
      ...cur,
      [id]: { count: ((cur[id] && cur[id].count) || 0) + 1, last: when },
    }))
  ).ok;
}

/** Produits que l'on a chez soi (recherche "ce que j'ai"). */
/* ------------------- suivi et Muscu des autres personnes suivies ------------------- */
// `personneId` : null, absent ou identifiant du membre principal = la personne principale, qui garde les
// clés d'avant ; l'identifiant d'une autre personne suivie = ses données dans MENUS_PERSONNES. Un
// identifiant illisible n'écrit jamais sur la personne principale (l'écriture est refusée).

const CHAMP_DEF = {
  suivi: () => null,
  muscu: () => defaultMuscu(),
  program: () => null,
  log: () => [],
};

/** null = personne principale, chaîne = autre personne suivie, false = identifiant refusé. */
async function idAutre(personneId) {
  if (personneId === null || personneId === undefined || personneId === '') return null;
  if (!idValide(personneId)) return false;
  try {
    const h = await readRaw('household');
    const p = principalMember(h.members);
    return p && p.id === personneId ? null : personneId;
  } catch {
    return personneId;
  }
}

async function lirePersonne(id, champ) {
  const b = await read('personnes');
  const f = b.parId[id];
  return f && f[champ] !== undefined ? f[champ] : CHAMP_DEF[champ]();
}

// Dans la file : lecture, modification et écriture d'un champ d'une personne. Rend { ok, value }.
async function ecrirePersonneNow(id, champ, mutator) {
  const r = await updateNow('personnes', (b) => {
    const f = { ...(b.parId[id] || {}) };
    const cur = f[champ] === undefined ? CHAMP_DEF[champ]() : f[champ];
    const next = mutator(cur);
    if (next === null || next === undefined) delete f[champ];
    else f[champ] = next;
    return { ...b, parId: { ...b.parId, [id]: f } };
  });
  const f = r.value && r.value.parId ? r.value.parId[id] : null;
  return { ok: !!r.ok, value: f && f[champ] !== undefined ? f[champ] : CHAMP_DEF[champ]() };
}
const ecrirePersonne = (id, champ, mutator, source = 'personneMuscu') =>
  enqueue(avecSource(source, () => ecrirePersonneNow(id, champ, mutator)));

/** Listes nommées sauvegardées sur le compte (jamais d'exception) et leur écriture (envoi différé). */
export const loadCarnets = () => read('carnets');
export const updateCarnets = (mutator) => update('carnets', mutator);
export const loadSubstitutions = () => read('substitutions');
export const updateSubstitutions = (mutator) => update('substitutions', mutator);
export const loadQualites = () => read('qualites');
export const updateQualites = (mutator) => update('qualites', mutator);
export const loadFaitMaison = () => read('faitMaison');
export const updateFaitMaison = (mutator) => update('faitMaison', mutator);
export const loadNotesExos = () => read('notesExos');
export const updateNotesExos = (mutator) => update('notesExos', mutator);
export const loadListes = () => read('listes');
export const updateListes = (mutator) => update('listes', mutator);
/** Boutiques et produits favoris sauvegardés sur le compte (lib/favorisCompte.js). */
export const loadFavoris = () => read('favoris');
export const updateFavoris = (mutator) => update('favoris', mutator);

/** Données des autres personnes suivies { v, suivies, parId } (jamais d'exception). */
export const loadPersonnes = () => read('personnes');

/**
 * Suit une autre personne du foyer. Refus : { ok: false, raison } avec 'prenom' (prénom obligatoire),
 * 'membre' (personne inconnue du foyer ou personne principale), 'limite' (`limite` personnes déjà suivies
 * en comptant la principale) ou 'ecriture'.
 */
export function ajouterPersonneSuivie(personneId, { limite } = {}) {
  return enqueue(
    avecSource('personnes', async () => {
      try {
        if (!idValide(personneId)) return { ok: false, raison: 'membre' };
        const h = await readRaw('household');
        const m = h.members.find((x) => x.id === personneId);
        const p = principalMember(h.members);
        if (!m || (p && p.id === m.id)) return { ok: false, raison: 'membre' };
        if (!prenomDe(m)) return { ok: false, raison: 'prenom' };
        const b = await readRaw('personnes');
        if (b.suivies.includes(m.id)) return { ok: true };
        const autres = b.suivies.filter(
          (id) => h.members.some((x) => x.id === id) && !(p && p.id === id)
        );
        if (Number.isInteger(limite) && 1 + autres.length >= limite)
          return { ok: false, raison: 'limite' };
        const r = await updateNow('personnes', (cur) => ({
          ...cur,
          suivies: [...cur.suivies.filter((id) => id !== m.id), m.id],
        }));
        return r.ok ? { ok: true } : { ok: false, raison: 'ecriture' };
      } catch {
        return { ok: false, raison: 'ecriture' };
      }
    })
  );
}

/** Suivi d'une autre personne (brut, à nettoyer par lib/menus/suivi.js), ou null. */
export async function loadSuiviPersonne(personneId) {
  if ((await idAutre(personneId)) !== personneId || !personneId) return null;
  return lirePersonne(personneId, 'suivi');
}
/** Modifie le suivi d'une autre personne : mutator(brut | null) -> nouvelle valeur. Rend { ok, value }. */
export async function modifierSuiviPersonne(personneId, mutator) {
  if ((await idAutre(personneId)) !== personneId || !personneId) return { ok: false, value: null };
  return ecrirePersonne(personneId, 'suivi', mutator, 'personneSuivi');
}

// Fiche Muscu (sauvegardée sur le compte) : le membre principal du foyer la suit (fiche « Moi »).
export async function loadMuscu(personneId) {
  const id = await idAutre(personneId);
  if (id === false) return defaultMuscu();
  return id ? cleanMuscu(await lirePersonne(id, 'muscu')) : read('muscu');
}
export async function saveMuscu(value, personneId) {
  const id = await idAutre(personneId);
  if (id === false) return false;
  if (id)
    return enqueue(
      avecSource('personneMuscu', async () => {
        const r = await ecrirePersonneNow(id, 'muscu', () => value);
        if (r.ok) {
          try {
            await muscuVersFoyerNow(r.value, id);
          } catch {}
        }
        return !!r.ok;
      })
    );
  return enqueue(
    avecSource('muscu', async () => {
      const r = await updateNow('muscu', () => value);
      if (r.ok) {
        try {
          await muscuVersFoyerNow(r.value);
        } catch {}
      }
      return !!r.ok;
    })
  );
}
/**
 * Profil > « Mon profil sport » (personne principale) : `champs` ({ sex, age, heightCm, weightKg, activite,
 * trainDays }) écrits dans la fiche, le foyer des menus suit, et le programme aussi quand l'activité change. Une
 * seule file, source 'profilSport' : l'onglet Sport et les Menus déjà ouverts relisent tout. Rend la fiche écrite,
 * ou null si l'appareil a refusé.
 */
export function modifierProfilSport(champs) {
  return enqueue(
    avecSource('profilSport', async () => {
      const c = estObjet(champs) ? champs : {};
      // Fiche encore vide : l'objectif déjà donné dans les Menus la suit.
      const principal = principalMember((await readRaw('household')).members);
      const r = await updateNow('muscu', (cur) => {
        const vierge = !muscuComplete(cur || {}) && !(cur && cur.goalChosen);
        const base = vierge && principal ? muscuWithMoi(cur, { goal: principal.goal }) : cleanMuscu(cur);
        const f = muscuWithMoi(base, c, todayKey());
        return cleanMuscu({ ...f, ...(c.activite ? champsActivite(base, c.activite) : {}) });
      });
      if (!r.ok) return null;
      try {
        await muscuVersFoyerNow(r.value);
      } catch {}
      const prog = await readRaw('muscuProgram');
      // Pas encore de programme : créé ici seulement pour le yoga (rien d'autre à demander, aucun matériel) ;
      // la muscu pose d'abord le lieu, dans l'onglet Sport.
      if (c.activite && (prog || c.activite === 'yoga')) {
        const w = await updateNow('muscuProgram', (cur) => programmeActivite(r.value, cur));
        if (!w.ok) return null;
      }
      return r.value;
    })
  );
}
export async function loadMuscuProgram(personneId) {
  const id = await idAutre(personneId);
  if (id === false) return null;
  return id ? cleanProgram(await lirePersonne(id, 'program')) : read('muscuProgram');
}
export async function saveMuscuProgram(value, personneId) {
  const id = await idAutre(personneId);
  if (id === false) return false;
  if (id) return (await ecrirePersonne(id, 'program', () => cleanProgram(value))).ok;
  return (await update('muscuProgram', () => value, 'muscu')).ok;
}
export async function loadMuscuLog(personneId) {
  const id = await idAutre(personneId);
  if (id === false) return [];
  return id ? cleanLog(await lirePersonne(id, 'log')) : read('muscuLog');
}
// Séances au-delà des LOG_MAX plus récentes : rangées par année sous MENUS_MUSCU_LOG_ARCHIVE_<année>
// (jamais effacées, sauf par une réinitialisation voulue), avant que le journal ne les retire.
async function archiveMuscuSessions(list, personneId) {
  const byYear = {};
  for (const x of list) (byYear[x.date.slice(0, 4)] = byYear[x.date.slice(0, 4)] || []).push(x);
  try {
    for (const year of Object.keys(byYear)) {
      const key = cleArchive(year, personneId);
      let cur = [];
      const raw = await AsyncStorage.getItem(key);
      if (raw) {
        try {
          const v = JSON.parse(raw);
          cur = Array.isArray(v) ? v : [];
        } catch {
          // Archive illisible : gardée telle quelle à côté, jamais écrasée.
          await AsyncStorage.setItem(`${key}_BAK_${Date.now()}`, raw);
        }
      }
      const ids = new Set(byYear[year].map((x) => x.id));
      await AsyncStorage.setItem(
        key,
        JSON.stringify([...cur.filter((x) => !(x && ids.has(x.id))), ...byYear[year]])
      );
    }
    return true;
  } catch (e) {
    console.warn('[menus] archivage Muscu impossible', e && e.message);
    return false;
  }
}

/**
 * Années des archives du journal Muscu de la personne (séances au-delà des LOG_MAX plus récentes), de la plus
 * récente à la plus ancienne. Ne lit que les noms des clés (rapide). Ne lève jamais (erreur : []).
 */
export async function anneesArchiveMuscu(personneId) {
  try {
    const id = await idAutre(personneId);
    if (id === false) return [];
    const cles = clesArchivePersonne(await AsyncStorage.getAllKeys(), id);
    return cles.map((k) =>
      Number(k.slice(MUSCU_LOG_ARCHIVE_PREFIX.length, MUSCU_LOG_ARCHIVE_PREFIX.length + 4))
    );
  } catch {
    return [];
  }
}

/**
 * Séances archivées de la personne pour une année (ou plusieurs : tableau d'années), lecture seule, sans
 * celles de `dejaIds` (ids déjà au journal), de la plus récente à la plus ancienne. Archive illisible :
 * ignorée. Ne lève jamais (erreur : []).
 */
export async function loadMuscuArchive(personneId, annees, dejaIds) {
  try {
    const id = await idAutre(personneId);
    if (id === false) return [];
    const liste = (Array.isArray(annees) ? annees : [annees])
      .map((a) => String(a))
      .filter((a) => /^\d{4}$/.test(a));
    if (!liste.length) return [];
    const cles = liste.map((a) => cleArchive(a, id));
    const paires = await AsyncStorage.multiGet(cles);
    return seancesArchivees((paires || []).map((p) => p && p[1]).filter(Boolean), dejaIds);
  } catch {
    return [];
  }
}

// Marques de suppression des séances : muscuLogDeleted { id: date } pour la personne principale (id null),
// personnesLogDeleted { <id>: { id: date } } pour une autre personne suivie (lib/menus/sync.js).
const cleMarques = (id) => (id ? 'personnesLogDeleted' : 'muscuLogDeleted');
const marquesDe = (id, v) =>
  id ? (estObjet(v) && estObjet(v[id]) ? v[id] : {}) : estObjet(v) ? v : {};
// Dans la file : marque `t` de la séance `sessionId` (positive = supprimée, négative = rétablie).
function marquerSeanceNow(id, sessionId, t) {
  return updateNow(cleMarques(id), (cur) =>
    id ? { ...cur, [id]: { ...marquesDe(id, cur), [sessionId]: t } } : { ...cur, [sessionId]: t }
  );
}
// Dans la file : séance de même id supprimée avant (import CSV refait) : marque rétablie, sinon la fusion
// la retirerait.
async function retablirSeanceNow(id, sessionId) {
  if (typeof sessionId !== 'string' || !sessionId) return;
  const m = await readEntry(cleMarques(id));
  const t = m.ok ? Number(marquesDe(id, m.value)[sessionId]) : 0;
  if (t > 0) await marquerSeanceNow(id, sessionId, -Math.max(Date.now(), t + 1));
}

/**
 * Ajoute (ou remplace, même id) une séance terminée au journal. Rend { ok, value } : ok:false = rien
 * d'écrit (la séance doit rester ailleurs, par exemple en cours).
 */
export async function addMuscuSession(session, personneId) {
  const id = await idAutre(personneId);
  if (id === false) return { ok: false, value: null };
  const ajout = (cur) => [...cur.filter((x) => x.id !== session.id), session];
  // Archivage et écriture du journal d'un seul tenant : aucune autre écriture ne passe entre les deux.
  const r = await enqueue(
    avecSource(id ? 'personneMuscu' : null, async () => {
      if (id) {
        const lu = await readEntry('personnes');
        if (lu.ok) {
          const f = lu.value.parId[id];
          const all = ajout((f && f.log) || []).sort((a, b) => a.startedAt - b.startedAt);
          const over = all.length - LOG_MAX;
          if (over > 0 && !(await archiveMuscuSessions(all.slice(0, over), id)))
            return { ok: false, value: null };
        }
        const ecrit = await ecrirePersonneNow(id, 'log', ajout);
        if (ecrit.ok) await retablirSeanceNow(id, session.id);
        return ecrit;
      }
      const lu = await readEntry('muscuLog');
      if (lu.ok) {
        const all = ajout(lu.value).sort((a, b) => a.startedAt - b.startedAt);
        const over = all.length - LOG_MAX;
        if (over > 0 && !(await archiveMuscuSessions(all.slice(0, over))))
          return { ok: false, value: null };
      }
      const ecrit = await updateNow('muscuLog', ajout);
      if (ecrit.ok) await retablirSeanceNow(null, session.id);
      return ecrit;
    })
  );
  return { ok: !!r.ok, value: r.value };
}
/**
 * Retire une séance du journal. Rend { ok, value } : ok:false = rien d'écrit, le journal est inchangé.
 * La séance est aussi marquée supprimée (muscuLogDeleted, ou personnesLogDeleted pour une autre personne
 * suivie), pour qu'aucune fusion avec le compte ne la ramène, ici ou sur un autre téléphone.
 */
export async function removeMuscuSession(sessionId, personneId) {
  const id = await idAutre(personneId);
  if (id === false) return { ok: false, value: null };
  const r = await enqueue(
    avecSource(id ? 'personneMuscu' : null, async () => {
      // Marque d'abord : une app tuée entre les deux écritures garde une séance marquée (retirée à la fusion
      // suivante), jamais une séance retirée sans marque (qui reviendrait du compte).
      if (typeof sessionId === 'string' && sessionId)
        await marquerSeanceNow(id, sessionId, Date.now());
      const retire = (cur) => cur.filter((x) => x.id !== sessionId);
      return id ? ecrirePersonneNow(id, 'log', retire) : updateNow('muscuLog', retire);
    })
  );
  return { ok: !!r.ok, value: r.value };
}
/**
 * Retire d'un coup les séances du journal datées de `debut` à `fin` (« Réinitialiser » une période), marquées
 * supprimées comme removeMuscuSession. `annee` : archive de cette année retirée aussi. Rend { ok, value, ids }.
 */
export async function removeMuscuSessionsPeriode(debut, fin, personneId, annee) {
  const id = await idAutre(personneId);
  if (id === false) return { ok: false, value: null, ids: [] };
  let ids = [];
  const dans = (x) => !!x && typeof x.date === 'string' && x.date >= debut && x.date <= fin;
  const r = await enqueue(
    avecSource(id ? 'personneMuscu' : null, async () => {
      const lu = id ? await readEntry('personnes') : await readEntry('muscuLog');
      if (!lu.ok) return { ok: false, value: null };
      const fiche = id ? lu.value.parId && lu.value.parId[id] : null;
      const journal = id ? (fiche && fiche.log) || [] : lu.value || [];
      ids = journal.filter(dans).map((x) => x.id);
      // Marques d'abord, comme removeMuscuSession.
      const t = Date.now();
      const marques = Object.fromEntries(ids.map((x) => [x, t]));
      if (ids.length)
        await updateNow(cleMarques(id), (cur) =>
          id ? { ...cur, [id]: { ...marquesDe(id, cur), ...marques } } : { ...cur, ...marques }
        );
      const retire = (cur) => cur.filter((x) => !dans(x));
      const ecrit = await (id ? ecrirePersonneNow(id, 'log', retire) : updateNow('muscuLog', retire));
      if (ecrit.ok && annee) await removeKeys([cleArchive(annee, id)]);
      return ecrit;
    })
  );
  return { ok: !!r.ok, value: r.value, ids };
}
/** Séance en cours (gardée à chaque série : rien ne se perd si l'app est fermée). null = aucune. */
export async function loadMuscuActive(personneId) {
  const id = await idAutre(personneId);
  if (id === false) return null;
  if (!id) return read('muscuActive');
  const a = await read('personnesActive');
  return a[id] || null;
}
export async function saveMuscuActive(session, personneId) {
  const id = await idAutre(personneId);
  if (id === false) return false;
  if (id) {
    const c = cleanSession(session);
    return (
      await update('personnesActive', (cur) => {
        const next = { ...cur };
        if (c) next[id] = c;
        else delete next[id];
        return next;
      })
    ).ok;
  }
  return (await update('muscuActive', () => session)).ok;
}

export const loadBatch = () => read('batch');
export async function saveBatch(session) {
  return (await update('batch', () => session)).value;
}
export const loadFamilyShare = () => read('familyShare');
export async function saveFamilyShare(value) {
  return (await update('familyShare', () => value)).value;
}

export const loadReminders = () => read('reminders');
export async function saveReminders(reminders) {
  return (await update('reminders', () => reminders)).value;
}

export const loadFridge = () => read('fridge');
/**
 * Enregistre le frigo : liste de clés (ancienne forme) ou d'objets { key, qty?, unit?, expires? }. La liste
 * MENUS_FRIDGE reste une liste de clés ; quantités et dates vont dans MENUS_FRIDGE_DETAILS (aliments retirés :
 * leur détail est retiré aussi). Rien n'est perdu : un objet sans détail garde sa clé.
 */
export async function saveFridge(keys) {
  const liste = arr(keys);
  const avecObjets = liste.some((x) => estObjet(x));
  const ok = (await update('fridge', () => cleanFridge(liste))).ok;
  if (!ok) return false;
  if (!avecObjets) {
    // anciens appels (clés seules) : détails gardés pour les aliments encore là
    const garder = new Set(cleanFridge(liste));
    await update('fridgeDetails', (cur) => {
      const out = {};
      for (const [k, d] of Object.entries(cur)) if (garder.has(k)) out[k] = d;
      return out;
    });
    return true;
  }
  await update('fridgeDetails', (cur) => {
    const out = {};
    for (const x of liste) {
      const k = cleFrigo(x);
      if (!k) continue;
      const d = estObjet(x) ? cleanDetailStock(x) : null;
      if (d) out[k] = d;
      else if (!estObjet(x) && cur[k]) out[k] = cur[k];
    }
    return out;
  });
  return true;
}
/** Détails des aliments du frigo { <clé>: { qty?, unit?, expires? } } (jamais d'exception). */
export const loadFridgeDetails = () => read('fridgeDetails');
/** Lundi de la dernière confirmation du frigo, ou null (jamais confirmé). */
export const loadFridgeWeek = () => read('fridgeWeek');
export const saveFridgeWeek = async (lundi) => (await update('fridgeWeek', () => lundi)).ok;
/** Réponses « déjà chez vous » ({ weekStart, removed, pantryOn }) ou null. */
export const loadCoursesCochees = () => read('coursesCochees');
export const saveCoursesCochees = async (v) => (await update('coursesCochees', () => v)).ok;
/** Pose (objet) ou retire (null) le détail d'un aliment du frigo. Rend la table enregistrée, ou null. */
export async function setFridgeDetail(key, detail) {
  if (typeof key !== 'string' || !key) return null;
  const r = await update('fridgeDetails', (cur) => {
    const out = { ...cur };
    const d = detail === null || detail === undefined ? null : cleanDetailStock(detail);
    if (d) out[key] = d;
    else delete out[key];
    return out;
  });
  return r.ok ? r.value : null;
}

/* ------------------------------------ goûts ------------------------------------ */

/** Goûts du foyer (lib/menus/goutsModele.js), jamais d'exception : valeur par défaut si illisible. */
export const loadGouts = () => read('gouts');
/** Lecture + modification + écriture des goûts d'un seul tenant. Rend { ok, value }. */
export const updateGouts = (mutator) => update('gouts', mutator);

/* ------------------------------ recettes personnelles ------------------------------ */

export const loadMyRecipes = () => read('myRecipes');
/** Ajoute ou remplace une recette. Rend { ok, list }. */
export async function saveMyRecipe(recipe) {
  const propre = cleanMyRecipes([recipe]);
  if (propre.length === 0) return { ok: false, list: await read('myRecipes') };
  const r = await update('myRecipes', (cur) => {
    const i = cur.findIndex((x) => x.id === propre[0].id);
    if (i < 0) return [...cur, propre[0]];
    const next = [...cur];
    next[i] = propre[0];
    return next;
  });
  return { ok: r.ok, list: r.value || [] };
}
export async function deleteMyRecipe(id) {
  if (typeof id !== 'string' || !MY_RECIPE_ID.test(id)) return { ok: false, list: [] };
  // Marque de suppression d'abord : une fusion avec un autre appareil ne ramène pas la recette.
  await update('myRecipesDeleted', (cur) => ({ ...cur, [id]: Date.now() }));
  const r = await update('myRecipes', (cur) => cur.filter((x) => x.id !== id));
  return { ok: r.ok, list: r.value || [] };
}
/** Photo envoyée au compte : l'adresse est retenue, sauf si la photo a changé entre-temps. */
export async function setMyRecipePhotoUrl(id, url, file) {
  const r = await update('myRecipes', (cur) =>
    cur.map((x) => (x.id === id && x.photoFile === file ? { ...x, photoUrl: url } : x))
  );
  return { ok: r.ok, list: r.value || [] };
}

/* ------------------- empreintes déjà envoyées vers une liste ------------------- */

export const loadApplied = () => read('applied');
export async function hasApplied(listId, fingerprint) {
  const all = await read('applied');
  return arr(all[String(listId)]).includes(fingerprint);
}
export async function markApplied(listId, fingerprint) {
  if (!fingerprint) return false;
  return (
    await update('applied', (cur) => {
      const k = String(listId);
      return { ...cur, [k]: [...arr(cur[k]).filter((f) => f !== fingerprint), fingerprint] };
    })
  ).ok;
}

/* ------------- présentation faite, paquets déjà envoyés par liste ------------- */

export const loadMeta = () => read('meta');
export async function setMeta(patch) {
  return (await update('meta', (cur) => ({ ...cur, ...(estObjet(patch) ? patch : {}) }))).value;
}
// Envois comptés par liste ET par semaine : les courses d'une nouvelle semaine repartent de zéro.
const sentKey = (listId, week) => (week ? String(listId) + '@' + String(week) : String(listId));
/** Paquets déjà envoyés vers une liste (pour une semaine) : { cléIngrédient: nombre de paquets }. */
export async function loadSent(listId, week) {
  const all = await read('sent');
  const k = sentKey(listId, week);
  if (estObjet(all[k])) return all[k];
  // Envois enregistrés avant le comptage par semaine : repris tels quels.
  return week && estObjet(all[String(listId)]) ? all[String(listId)] : {};
}
/** Semaines encore dans l'ancien registre pour une liste : { '<lundi>': { clé: paquets } }. */
export async function loadSentSemaines(listId) {
  const all = await read('sent');
  const debut = `${listId}@`;
  return Object.fromEntries(
    Object.keys(all)
      .filter((k) => k.startsWith(debut) && estObjet(all[k]))
      .map((k) => [k.slice(debut.length), all[k]])
  );
}
// Registre des envois (envois.js), sur le compte : remplace MENUS_SENT_PACKS, encore lu pour les envois d'avant.
export const loadEnvois = () => read('envois');
export const updateEnvois = (fn) => update('envois', fn);
export const loadPanierMenus = () => read('panierMenus');
export const updatePanierMenus = (fn) => update('panierMenus', fn);
async function removeKeys(keys) {
  if (typeof AsyncStorage.multiRemove === 'function') await AsyncStorage.multiRemove(keys);
  else for (const k of keys) await AsyncStorage.removeItem(k);
}

// Les autres personnes suivies ont-elles de quoi perdre (fiche, programme, séances, séance en cours) ?
function donneesAutresPersonnes(b, actives) {
  if (Object.keys(actives || {}).length) return true;
  return Object.values((b && b.parId) || {}).some(
    (f) =>
      f.program ||
      (f.log && f.log.length) ||
      (f.muscu && JSON.stringify(f.muscu) !== JSON.stringify(defaultMuscu()))
  );
}

/** Photos avant / après des autres personnes suivies (fichiers de l'appareil, jamais sur le compte). */
export async function compterPhotosSuiviPersonnes() {
  try {
    const b = await read('personnes');
    return Object.values(b.parId).reduce(
      (n, f) => n + (f.suivi && Array.isArray(f.suivi.photos) ? f.suivi.photos.length : 0),
      0
    );
  } catch {
    return 0;
  }
}

/**
 * Vrai si la section Muscu contient quelque chose (fiche modifiée, programme, séances, séance en
 * cours, archives). Ces données restent sur l'appareil seulement. Ne lève jamais (doute : faux).
 */
export async function hasMuscuData() {
  try {
    if ((await loadMuscuProgram()) !== null) return true;
    if ((await loadMuscuLog()).length > 0) return true;
    if ((await loadMuscuActive()) !== null) return true;
    if (donneesAutresPersonnes(await read('personnes'), await read('personnesActive'))) return true;
    const all = await AsyncStorage.getAllKeys();
    if ((all || []).some((k) => typeof k === 'string' && k.startsWith(MUSCU_LOG_ARCHIVE_PREFIX)))
      return true;
    if ((all || []).includes(MENUS_KEY.muscu))
      return JSON.stringify(await loadMuscu()) !== JSON.stringify(defaultMuscu());
    return false;
  } catch {
    return false;
  }
}

/**
 * Muscu en partie absente du compte même quand la sauvegarde est confirmée : séance en cours (de chacun), séances
 * au-delà des MUSCU_LOG_SYNC toujours envoyées (les suivantes dépendent de la taille de l'envoi), archives
 * annuelles du journal. Ne lève jamais.
 */
export async function hasMuscuHorsCompte() {
  try {
    if ((await loadMuscuActive()) !== null) return true;
    if (Object.keys(await read('personnesActive')).length > 0) return true;
    if ((await loadMuscuLog()).length > MUSCU_LOG_SYNC) return true;
    const b = await read('personnes');
    if (Object.values(b.parId).some((f) => f.log && f.log.length > MUSCU_LOG_SYNC)) return true;
    if (await notesPasSurLeCompte()) return true;
    const all = await AsyncStorage.getAllKeys();
    return (all || []).some((k) => typeof k === 'string' && k.startsWith(MUSCU_LOG_ARCHIVE_PREFIX));
  } catch {
    return false;
  }
}

/** Efface toutes les données des menus (déconnexion, suppression du compte). */
// Archives du journal Muscu de toutes les personnes (leurs clés portent l'année et, pour une autre
// personne, son identifiant).
async function clesArchives() {
  try {
    const all = await AsyncStorage.getAllKeys();
    return (all || []).filter(
      (k) => typeof k === 'string' && k.startsWith(MUSCU_LOG_ARCHIVE_PREFIX)
    );
  } catch {
    return [];
  }
}

// Réglages et notes de l'écran de séance (lib/menus/muscuSeanceReglages.js) : MENUS_MUSCU_SEANCE pour la
// personne principale, MENUS_MUSCU_SEANCE:<id> pour une autre personne. Sur l'appareil seulement.
const PREFIXE_SEANCE = reglagesKey(null);
const estCleSeance = (k) =>
  typeof k === 'string' && (k === PREFIXE_SEANCE || k.startsWith(`${PREFIXE_SEANCE}:`));
async function clesSeance() {
  try {
    const all = await AsyncStorage.getAllKeys();
    return (all || []).filter(estCleSeance);
  } catch {
    return [PREFIXE_SEANCE];
  }
}
// Notes d'exercices écrites avant leur sauvegarde, pas encore reprises (l'écran de séance les reprend).
async function notesPasSurLeCompte() {
  const connues = await read('notesExos');
  for (const k of await clesSeance()) {
    let notes = {};
    try {
      notes = cleanReglages(JSON.parse(await AsyncStorage.getItem(k))).notes;
    } catch {}
    if (reprendreLocales(connues, k.slice(PREFIXE_SEANCE.length + 1) || null, notes) !== connues)
      return true;
  }
  return false;
}
// Notes d'exercices d'une personne retirée ou réinitialisée (null = « Moi »). Depuis la file d'écriture.
async function oublierNotesNow(ids) {
  const cur = await readRaw('notesExos');
  const next = ids.reduce((v, id) => sansPersonne(v, id), cur);
  if (Object.keys(next).length !== Object.keys(cur).length) await updateNow('notesExos', () => next);
}
// Clés locales hors MENUS_KEYS de toutes les personnes : archives du journal et réglages de séance.
async function clesMuscuLocales() {
  return [...(await clesArchives()), ...(await clesSeance())];
}

export async function clearAllMenus() {
  return enqueue(async () => {
    try {
      await removeKeys([
        ...MENUS_KEYS,
        ...MENUS_KEYS_LOCALES,
        ...(await clesMuscuLocales()),
        // Menus d'un compte précédent mis de côté : effacés aussi à la déconnexion volontaire.
        ...(await toutesLesCles()).filter((k) => k.startsWith(PREFIXE_ARCHIVE_MENUS)),
      ]);
      return true;
    } catch {
      return false;
    }
  });
}

/* ------------------- changement de compte sans déconnexion ------------------- */

// Menus et sport d'un compte remplacé par un autre (session expirée) : une copie par clé, sous
// SG_ARCHIVE_COMPTE__MENUS__<compte>__<clé>, rendue à ce seul compte. À part de l'archive des listes
// (lib/changementCompte.js) ; même préfixe, donc effacée à la déconnexion (services/auth.js).
export const PREFIXE_ARCHIVE_MENUS = 'SG_ARCHIVE_COMPTE__MENUS__';
const archiveDe = (compte) => `${PREFIXE_ARCHIVE_MENUS}${compte}__`;

async function toutesLesCles() {
  if (typeof AsyncStorage.getAllKeys !== 'function') return [];
  return ((await AsyncStorage.getAllKeys()) || []).filter((k) => typeof k === 'string');
}
const estCleMenus = (k) =>
  MENUS_KEYS.includes(k) ||
  MENUS_KEYS_LOCALES.includes(k) ||
  k.startsWith(MUSCU_LOG_ARCHIVE_PREFIX) ||
  estCleSeance(k);

// Écrit puis relit : lève si une seule copie manque ou diffère.
async function copierEtVerifier(paires) {
  if (typeof AsyncStorage.multiSet === 'function') await AsyncStorage.multiSet(paires);
  else for (const [k, v] of paires) await AsyncStorage.setItem(k, v);
  for (const [k, v] of paires)
    if ((await AsyncStorage.getItem(k)) !== v) throw new Error('copie incomplète');
}

/**
 * Met de côté les menus et le sport de `ancien`, encore sur l'appareil. Rend faux si la copie n'est pas
 * complète : rien ne doit alors être effacé. Ne lève jamais.
 */
export function archiverMenus(ancien) {
  return enqueue(async () => {
    try {
      const etat = await readRaw('sync');
      if (!ancien || etat.owner !== ancien) return false;
      // Listes nommées : déjà mises de côté et retirées par changementCompte. Leur trace part aussi, sinon leur
      // absence passerait pour un effacement au retour du compte.
      for (const suivi of [etat.stamps, etat.base, etat.dirty]) delete suivi.listes;
      const prefixe = archiveDe(ancien);
      const toutes = await toutesLesCles();
      const paires = [];
      for (const k of new Set([...MENUS_KEYS, ...toutes.filter(estCleMenus), ...MENUS_KEYS_LOCALES])) {
        if (k === MENUS_KEY.listes || k === MENUS_KEY.sync) continue;
        const v = await AsyncStorage.getItem(k);
        if (v !== null && v !== undefined) paires.push([prefixe + k, v]);
      }
      // L'état en dernier : sans lui, une copie n'est jamais rendue.
      paires.push([
        prefixe + MENUS_KEY.sync,
        JSON.stringify({ v: SCHEMA_VERSION, data: etat }),
      ]);
      await copierEtVerifier(paires);
      // Restes d'une copie plus ancienne de ce compte.
      const gardees = new Set(paires.map(([k]) => k));
      const restes = toutes.filter((k) => k.startsWith(prefixe) && !gardees.has(k));
      if (restes.length) await removeKeys(restes);
      return true;
    } catch (e) {
      console.warn('[menus] mise de côté impossible', e && e.message);
      return false;
    }
  });
}

// Rend les clés sauvegardées remises en place. Depuis la file d'écriture ; lève si l'écriture échoue
// (la copie reste alors de côté).
async function rendreNow(compte) {
  const prefixe = archiveDe(compte);
  const cles = (await toutesLesCles()).filter((k) => k.startsWith(prefixe));
  if (!cles.includes(prefixe + MENUS_KEY.sync)) return [];
  const paires = [];
  let etat = null;
  for (const cle of cles) {
    const k = cle.slice(prefixe.length);
    const v = await AsyncStorage.getItem(cle);
    if (v === null || v === undefined || !estCleMenus(k)) continue;
    if (k === MENUS_KEY.sync) etat = v;
    else paires.push([k, v]);
  }
  if (cleanSync(dataOf(etat)).owner !== compte) return [];
  await copierEtVerifier([...paires, [MENUS_KEY.sync, etat]]);
  try {
    await removeKeys(cles);
  } catch {}
  const rendues = new Set(paires.map(([k]) => k));
  return SYNC_KEYS.filter((n) => rendues.has(MENUS_KEY[n]));
}

/**
 * Après archiverMenus : efface les menus de `ancien` et rend à `nouveau` les siens, s'il en avait de côté.
 * L'appareil est rattaché tout de suite à `nouveau` : hors connexion, sa saisie reste la sienne.
 * -> { ok, rendues: clés sauvegardées remises en place }. Ne lève jamais.
 */
export function basculerMenus(ancien, nouveau) {
  return enqueue(async () => {
    try {
      if ((await readRaw('sync')).owner !== ancien) return { ok: false, rendues: [] };
      await removeKeys([...MENUS_KEYS, ...MENUS_KEYS_LOCALES, ...(await clesMuscuLocales())]);
      const rendues = await rendreNow(nouveau);
      if ((await readRaw('sync')).owner !== nouveau)
        await writeRaw('sync', { ...defaultSync(), owner: nouveau });
      return { ok: true, rendues };
    } catch {
      return { ok: false, rendues: [] };
    }
  });
}

/** Changement de compte interrompu (app fermée) : rend à `compte` ses menus encore de côté. Même résultat. */
export function rendreMenus(compte) {
  return enqueue(async () => {
    try {
      return { ok: true, rendues: await rendreNow(compte) };
    } catch {
      return { ok: false, rendues: [] };
    }
  });
}

/**
 * "Tout réinitialiser" demandé par l'utilisateur. Sur un compte, l'effacement est horodaté pour
 * partir aussi sur le compte (sinon tout reviendrait à la lecture suivante). Sans compte, simple
 * effacement local : rien ne doit toucher un compte rejoint plus tard.
 */
export async function resetAllMenus() {
  return enqueue(async () => {
    try {
      const { owner } = await readRaw('sync');
      const archives = await clesMuscuLocales();
      if (!owner) {
        await removeKeys([...MENUS_KEYS, ...MENUS_KEYS_LOCALES, CLE_ECONOMIES_ELAN, ...archives]);
        emitLocalWrite(SYNC_KEYS);
        return true;
      }
      const foyer = await readRaw('household');
      await removeKeys([
        ...MENUS_KEYS.filter((k) => k !== MENUS_KEY.sync),
        ...MENUS_KEYS_LOCALES,
        CLE_ECONOMIES_ELAN,
        ...archives,
      ]);
      // Personnes effacées : marquées supprimées, sinon une fusion avec le compte les ramènerait (sync.js).
      if (foyer.members.length) {
        const marques = { ...foyer.membersDeleted };
        for (const m of foyer.members) marques[m.id] = Date.now();
        await writeRaw('household', { members: [], membersDeleted: marques });
      }
      await noteLocalWrite(SYNC_KEYS);
      return true;
    } catch {
      return false;
    }
  });
}

/**
 * « Réinitialiser le suivi de <prénom> » : efface le suivi, la fiche Muscu, le programme, le journal (archives
 * comprises) et la séance en cours d'une seule personne. Une autre personne n'est plus suivie ensuite ;
 * la personne principale (« Moi ») reste dans le foyer. Sur un compte, l'effacement part aussi sur le compte.
 */
export async function reinitialiserPersonne(personneId) {
  const id = await idAutre(personneId);
  if (id === false) return false;
  return enqueue(
    avecSource(id ? 'personneMuscu' : 'muscu', async () => {
      try {
        const archives = (await clesArchives()).filter((k) =>
          id
            ? k.endsWith(`${SUFFIXE_ARCHIVE}${id}`)
            : !k.slice(MUSCU_LOG_ARCHIVE_PREFIX.length).includes(SUFFIXE_ARCHIVE)
        );
        if (id) {
          await updateNow('personnes', (b) => {
            const parId = { ...b.parId };
            delete parId[id];
            return { ...b, suivies: b.suivies.filter((x) => x !== id), parId };
          });
          await updateNow('personnesActive', (a) => {
            const next = { ...a };
            delete next[id];
            return next;
          });
          // Ses marques de séances supprimées partent avec son journal.
          await updateNow('personnesLogDeleted', (m) => {
            const next = { ...m };
            delete next[id];
            return next;
          });
          await removeKeys([...archives, reglagesKey(id)]);
          await oublierNotesNow([id]);
          return true;
        }
        const cles = [
          reglagesKey(null),
          MENUS_KEY.muscu,
          MENUS_KEY.muscuProgram,
          MENUS_KEY.muscuLog,
          MENUS_KEY.muscuActive,
          MENUS_KEY.suivi,
          ...archives,
        ];
        await removeKeys(cles);
        await oublierNotesNow([null]);
        const st = await readRaw('sync');
        if (st.owner) await noteLocalWrite(['muscu', 'muscuProgram', 'muscuLog', 'suivi']);
        return true;
      } catch {
        return false;
      }
    })
  );
}

/* ---------------------------- sauvegarde : échanges ---------------------------- */

export const readSyncState = () => read('sync');

// Donnée brute d'une clé, undefined si elle est illisible ou écrite par une version plus récente.
function dataOf(raw) {
  try {
    const p = JSON.parse(raw);
    if (estObjet(p) && Number.isInteger(p.v) && 'data' in p)
      return p.v > SCHEMA_VERSION ? undefined : p.data;
    return p;
  } catch {
    return undefined;
  }
}

// Le suivi est écrit hors de ce module : un changement se voit à son empreinte, il est alors horodaté
// et marqué « à envoyer » comme une écriture d'ici. Toujours appelée dans la file d'écriture.
async function noterSuiviExterne(st) {
  let raw;
  try {
    raw = await AsyncStorage.getItem(MENUS_KEY.suivi);
  } catch {
    return;
  }
  const absent = raw === null || raw === undefined || raw === '';
  const data = absent ? null : dataOf(raw);
  if (!absent && !estObjet(data)) return; // illisible : ni envoyé, ni effacé
  const avant = st.sigs ? st.sigs.suivi : undefined;
  const sig = absent ? undefined : empreinteSuivi(data);
  if (sig === avant) return;
  if (absent) delete st.sigs;
  else st.sigs = { suivi: sig };
  const s0 = absent ? null : suiviPourCompte(data);
  const vide = !s0 || (Object.keys(s0.jours).length === 0 && s0.mesures.length === 0);
  // Suivi vide vu pour la première fois : rien à envoyer.
  if (!(vide && avant === undefined)) stampLocalWrite(st, ['suivi']);
  await writeRaw('sync', st);
}

/** Le suivi a été modifié (écran de suivi) : envoi sur le compte au prochain passage, différé. */
export function noteSuiviModifie() {
  afterLocalWrite(['suivi']);
}

/** Photographie { state, entries } des clés sauvegardées, d'un seul tenant dans la file. */
export function readSyncSnapshot() {
  return enqueue(async () => {
    const st0 = await readRaw('sync');
    try {
      await noterSuiviExterne(st0);
    } catch {}
    const state = await readRaw('sync');
    const entries = {};
    for (const k of SYNC_KEYS) {
      let raw;
      try {
        raw = await AsyncStorage.getItem(MENUS_KEY[k]);
      } catch {
        continue;
      }
      const absent = raw === null || raw === undefined || raw === '';
      const u = state.stamps[k];
      if (absent) {
        if (u) entries[k] = { u, v: null }; // effacement explicite
        continue;
      }
      const data = dataOf(raw);
      if (data === null) {
        if (u) entries[k] = { u, v: null }; // session de cuisine terminée, par exemple
        continue;
      }
      if (data === undefined || !valeurValide(k, data)) continue;
      // Journal Muscu allégé, suivi sans ses photos : ce qui part sur le compte.
      const v = await readRaw(k);
      entries[k] = {
        u: u || LEGACY_STAMP,
        v:
          k === 'muscuLog'
            ? journalPourCompte(v)
            : k === 'suivi'
              ? suiviPourCompte(v)
              : k === 'personnes'
                ? personnesPourCompte(v)
                : v,
      };
    }
    return { state, entries };
  });
}

/**
 * Écrit le résultat d'une fusion et rattache les données locales au compte `owner`. Une clé
 * modifiée depuis la photographie (`stamps`) n'est pas touchée : la saisie récente gagne.
 * Rend { ok, applied: clés écrites, filled: celles qui ont une valeur }.
 */
export function applySyncEntries({ owner, entries, stamps, dirty }) {
  return enqueue(async () => {
    const res = { ok: false, applied: [], filled: [], skipped: [] };
    try {
      const st = await readRaw('sync');
      if (st.owner && st.owner !== owner) return res;
      const seen = estObjet(stamps) ? stamps : {};
      const push = arr(dirty);
      for (const [k, e] of Object.entries(estObjet(entries) ? entries : {})) {
        if (!SYNC_KEYS.includes(k) || !estObjet(e)) continue;
        if ((st.stamps[k] || 0) !== (seen[k] || 0)) {
          res.skipped.push(k);
          continue;
        }
        if (k === 'suivi') {
          if (!(await ecrireSuiviRecu(e.v, st))) continue;
          if (e.v !== null) res.filled.push(k);
        } else if (e.v === null) {
          await AsyncStorage.removeItem(MENUS_KEY[k]);
        } else if (k === 'personnes') {
          // Autres personnes reçues : leurs photos de suivi et leurs séances plus anciennes restent ici.
          // Séances supprimées (marques de l'appareil et celles reçues dans la même fusion) retirées.
          const recues = estObjet(entries.personnesLogDeleted)
            ? entries.personnesLogDeleted.v
            : null;
          const marques = unirSuppressionsPersonnes(await readRaw('personnesLogDeleted'), recues);
          const b = personnesRecues(await readRaw('personnes'), e.v);
          if (!(await writeRaw(k, retirerSeancesPersonnes(b, marques) || b))) continue;
          res.filled.push(k);
        } else if (k === 'muscuLog') {
          // Séances reçues réunies au journal de l'appareil (versions complètes gardées), sans les séances
          // supprimées (marques de l'appareil et celles reçues dans la même fusion).
          const recues = estObjet(entries.muscuLogDeleted) ? entries.muscuLogDeleted.v : null;
          const marques = unirSuppressionsJournal(await readRaw('muscuLogDeleted'), recues);
          const journal = journalRecu(await readRaw('muscuLog'), e.v).filter(
            (x) => !(Number(marques[x.id]) > 0)
          );
          if (!(await writeRaw(k, journal))) continue;
          res.filled.push(k);
        } else {
          const clean = SPEC[k].clean(e.v);
          if (clean === null || clean === undefined) continue;
          if (!(await writeRaw(k, clean))) continue;
          res.filled.push(k);
          // Marques reçues : séances locales des autres personnes plus anciennes que le journal envoyé
          // (jamais sur le compte) retirées elles aussi.
          if (k === 'personnesLogDeleted') {
            const sans = retirerSeancesPersonnes(await readRaw('personnes'), clean);
            if (sans) await writeRaw('personnes', sans);
          }
        }
        st.stamps[k] = e.u;
        if (push.includes(k)) st.dirty[k] = true;
        else {
          delete st.dirty[k];
          st.base[k] = e.u;
        }
        res.applied.push(k);
      }
      st.owner = owner;
      res.ok = await writeRaw('sync', st);
      return res;
    } catch {
      return res;
    }
  });
}

// Suivi reçu du compte : les photos de l'appareil sont gardées, le format brut de l'écran de suivi
// aussi (enveloppe seulement si la donnée locale en avait une). Rend vrai si l'écriture a réussi.
async function ecrireSuiviRecu(v, st) {
  let raw = null;
  try {
    raw = await AsyncStorage.getItem(MENUS_KEY.suivi);
  } catch {
    return false;
  }
  let enveloppe = false;
  let local = null;
  if (raw) {
    try {
      const p = JSON.parse(raw);
      enveloppe = estObjet(p) && Number.isInteger(p.v) && 'data' in p;
      local = enveloppe ? p.data : p;
    } catch {
      local = null;
    }
  }
  const photos = estObjet(local) ? cleanSuiviStocke(local).photos : [];
  try {
    if (v === null && !photos.length) {
      await AsyncStorage.removeItem(MENUS_KEY.suivi);
      delete st.sigs;
      return true;
    }
    const next = cleanSuiviStocke({
      ...(estObjet(local) ? local : {}),
      ...(v === null ? { jours: {}, mesures: [] } : suiviPourCompte(v)),
      photos,
    });
    await AsyncStorage.setItem(
      MENUS_KEY.suivi,
      JSON.stringify(enveloppe ? { v: SCHEMA_VERSION, data: next } : next)
    );
    st.sigs = { suivi: empreinteSuivi(next) };
    return true;
  } catch {
    return false;
  }
}

/** Le compte a reçu ces versions : une clé modifiée entre-temps reste "à envoyer". */
export function confirmSyncSent({ owner, sent, at = Date.now() }) {
  return enqueue(async () => {
    const st = await readRaw('sync');
    if (st.owner !== owner) return false;
    for (const [k, u] of Object.entries(estObjet(sent) ? sent : {})) {
      if (!SYNC_KEYS.includes(k) || !Number.isFinite(u)) continue;
      st.base[k] = u; // le compte porte cette version, même si la clé a changé ici depuis
      if ((st.stamps[k] || LEGACY_STAMP) !== u) continue;
      st.stamps[k] = u;
      delete st.dirty[k];
    }
    st.lastSyncAt = at;
    return writeRaw('sync', st);
  });
}
