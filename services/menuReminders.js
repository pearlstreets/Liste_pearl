// Rappels des menus : notifications LOCALES uniquement, aucune poussée serveur.
//
// Le module natif est chargé par un require protégé : un binaire qui ne le contient pas (mise à
// jour OTA sur un ancien build, web) ne plante jamais, tout devient simplement sans effet. Chaque
// appel natif est aussi protégé, car le JS du module peut se charger sans sa partie native.
//
// Cet orchestrateur vit au niveau de l'application, pas dans l'onglet Menus : l'onglet n'est monté
// qu'à sa première ouverture, or le calendrier doit être remis à jour dès le lancement.
import { Platform, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getIngredients, getRecipeIndex, getTexts, normalizeLang } from '../lib/menus/recipes';
import { withMyTexts } from '../lib/menus/myRecipes';
// Chargé à la demande : le stockage des menus est lourd.
const stockageMenus = () => require('../lib/menus/storage');
const suiviMenus = () => require('../lib/menus/suivi');
import {
  anyReminderOn,
  buildReminderSchedule,
  placeRappels,
  seancesDuSuivi,
  reminderTarget,
  REMINDER_ID_PREFIX,
} from '../lib/menus/reminders';
import { notificationsRetour, retourActif } from '../lib/menus/retourPause';
import { muscuComplete } from '../lib/menus/muscu';
import { KEY_ITEMS } from '../lib/constants';
import { onMenusRemoteChange } from './menusRemoteRegistre';

export const REMINDER_CHANNEL_ID = 'menus-rappels';
export const REFRESH_DELAY_MS = 800;
// muscuLog : une séance notée retire ses rappels ; muscu : les séances déplacées ou passées (`moves`).
const CLES_UTILES = ['plan', 'reminders', 'myRecipes', 'muscu', 'muscuLog', 'muscuProgram'];
// Fin du repos d'une séance Muscu : une seule notification à la fois (même identifiant = remplacement).
export const REPOS_NOTIF_ID = 'muscu-fin-repos';

let notifications; // undefined = pas encore essayé, null = indisponible
let i18nRef = null;
let timer = null;
let file = Promise.resolve();
let generation = 0; // change à la déconnexion : un calcul en cours n'écrit plus rien
let demarre = false;
let enAttente = null; // destination d'une notification touchée, pas encore ouverte
const traitees = new Set();
const ouvertures = new Set();
let reposEnAttente = false; // fin du repos touchée, séance pas encore rouverte
const ouverturesRepos = new Set();
const arrets = [];
let seancesVues = null; // séances notées à la main dans le suivi, à la dernière lecture

function native() {
  if (notifications !== undefined) return notifications;
  notifications = null;
  if (Platform.OS === 'web') return notifications;
  try {
    const m = require('expo-notifications');
    if (m && typeof m.scheduleNotificationAsync === 'function') notifications = m;
  } catch {
    notifications = null;
  }
  return notifications;
}

const PERMISSION_ABSENTE = {
  available: false,
  granted: false,
  status: 'unavailable',
  canAskAgain: false,
};

function lirePermission(p) {
  if (!p || typeof p !== 'object') return PERMISSION_ABSENTE;
  const ios = p.ios && typeof p.ios === 'object' ? p.ios.status : undefined;
  // Sur iOS, l'autorisation provisoire (3) et éphémère (4) permettent aussi d'afficher.
  const granted = p.granted === true || p.status === 'granted' || ios === 3 || ios === 4;
  return {
    available: true,
    granted,
    status: granted ? 'granted' : String(p.status || 'undetermined'),
    canAskAgain: p.canAskAgain !== false,
  };
}

/** État de la permission sur CET appareil. Ne demande rien, ne lève jamais. */
export async function getMenuReminderPermission() {
  const nat = native();
  if (!nat) return PERMISSION_ABSENTE;
  try {
    return lirePermission(await nat.getPermissionsAsync());
  } catch {
    return PERMISSION_ABSENTE;
  }
}

/** Demande la permission : appelé uniquement quand on active un rappel. Ne lève jamais. */
export async function requestMenuReminderPermission() {
  const nat = native();
  if (!nat) return PERMISSION_ABSENTE;
  try {
    const reponse = await nat.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    // « Me prévenir » ne repose pas la question déjà posée ici.
    try {
      await AsyncStorage.setItem(require('./pushDirect').CLE_PERMISSION_DEMANDEE, '1');
    } catch {
      /* sans gravité */
    }
    return lirePermission(reponse);
  } catch {
    return PERMISSION_ABSENTE;
  }
}

/**
 * Demande système des notifications (repli de la fin du repos), seulement si elle n'a jamais été posée sur
 * cet appareil (statut « undetermined ») et si la plateforme le permet. Ne touche à aucun rappel ni
 * réglage (valeurs par défaut inchangées, acceptation ou refus). Rend la permission, ne lève jamais.
 */
export async function askMenuReminderPermissionOnce() {
  const p = await getMenuReminderPermission();
  if (!p.available || p.granted || !p.canAskAgain || p.status !== 'undetermined') return p;
  return requestMenuReminderPermission();
}

const traduire = (cle, opts) => {
  try {
    return i18nRef ? i18nRef.t(`menus.${cle}`, opts) : '';
  } catch {
    return '';
  }
};

const traduireRetour = (cle) => {
  try {
    return i18nRef ? i18nRef.t(`rappelsRetour.${cle}`) : '';
  } catch {
    return '';
  }
};

async function listeUtilisee() {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY_ITEMS)) || '[]');
    return Array.isArray(v) && v.some((x) => x && x.name);
  } catch {
    return false;
  }
}

async function creerCanal(nat) {
  if (Platform.OS !== 'android' || typeof nat.setNotificationChannelAsync !== 'function') return;
  try {
    await nat.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: traduire('reminders.channelName') || 'Pearl List',
      importance: nat.AndroidImportance ? nat.AndroidImportance.DEFAULT : 3,
    });
  } catch {}
}

async function programmees(nat) {
  try {
    const tout = await nat.getAllScheduledNotificationsAsync();
    return (Array.isArray(tout) ? tout : []).map((x) => x && x.identifier);
  } catch {
    return [];
  }
}

const estRappel = (id) => typeof id === 'string' && id.startsWith(REMINDER_ID_PREFIX);
const nosRappels = async (nat) => (await programmees(nat)).filter(estRappel);

async function annuler(nat, ids) {
  for (const id of ids) {
    try {
      await nat.cancelScheduledNotificationAsync(id);
    } catch {}
  }
}

// Calendrier voulu : vide si aucun rappel n'est actif ou si la permission manque sur cet appareil.
async function calendrierVoulu(permission, place) {
  const reminders = await stockageMenus().loadReminders();
  if (!permission.granted || !anyReminderOn(reminders)) return [];
  const [plan, myRecipes, muscu, log, program, suivi] = await Promise.all([
    stockageMenus().loadPlan(),
    stockageMenus().loadMyRecipes(),
    stockageMenus().loadMuscu().catch(() => null),
    stockageMenus().loadMuscuLog().catch(() => []),
    stockageMenus().loadMuscuProgram().catch(() => null),
    suiviMenus().lireSuivi().catch(() => null),
  ]);
  const recipeById = getRecipeIndex({ extra: myRecipes });
  const lang = normalizeLang(i18nRef && i18nRef.language);
  const calendrier = buildReminderSchedule({
    reminders,
    plan,
    recipeById,
    ingredients: getIngredients(),
    texts: withMyTexts(getTexts(lang), myRecipes),
    t: traduire,
    muscu,
    program,
    log,
    suivi,
    place,
  });
  if (!retourActif(reminders)) return calendrier;
  // Retour après une pause : textes selon ce qui sert vraiment, dates refaites à chaque ouverture.
  // Les rappels choisis passent d'abord si la place manque.
  const nbRepas = plan && Array.isArray(plan.meals) ? plan.meals.filter((x) => x && x.recipeId).length : 0;
  const retours = notificationsRetour({
    reminders,
    usage: {
      liste: await listeUtilisee(),
      menus: nbRepas > 0,
      sport: (Array.isArray(log) && log.length > 0) || (!!muscu && muscuComplete(muscu)),
    },
    calendrier,
    t: traduireRetour,
  });
  return [...calendrier, ...retours.slice(0, Math.max(0, place - calendrier.length))];
}

function versExpo(nat, trigger) {
  const types = nat.SchedulableTriggerInputTypes || {};
  return {
    ...trigger,
    type:
      trigger.type === 'date'
        ? types.DATE || 'date'
        : trigger.type === 'daily'
          ? types.DAILY || 'daily'
          : types.WEEKLY || 'weekly',
    channelId: REMINDER_CHANNEL_ID,
  };
}

async function appliquer() {
  const nat = native();
  if (!nat) return;
  const gen = generation;
  try {
    const permission = await getMenuReminderPermission();
    const toutes = await programmees(nat);
    const anciens = toutes.filter(estRappel);
    const voulu = await calendrierVoulu(permission, placeRappels(toutes.length - anciens.length));
    if (gen !== generation) return;
    const ids = new Set(voulu.map((x) => x.identifier));
    await annuler(
      nat,
      anciens.filter((id) => !ids.has(id))
    );
    if (voulu.length) await creerCanal(nat);
    for (const n of voulu) {
      if (gen !== generation) return;
      try {
        // Même identifiant = remplacement : aucun doublon à la reprogrammation.
        await nat.scheduleNotificationAsync({
          identifier: n.identifier,
          content: n.content,
          trigger: versExpo(nat, n.trigger),
        });
      } catch {}
    }
  } catch {
    // Un rappel manqué n'empêche jamais d'utiliser l'application.
  }
}

/** Remet le calendrier à jour tout de suite, un passage à la fois. Ne lève jamais. */
export function refreshMenuReminders() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  file = file.then(appliquer, appliquer);
  return file;
}

function refreshDiffere() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    refreshMenuReminders();
  }, REFRESH_DELAY_MS);
  if (timer && typeof timer.unref === 'function') timer.unref();
}

// Suivi du jour lu ou modifié : calendrier refait seulement si une séance y est notée faite ou retirée.
function surSuivi(suivi) {
  const vues = seancesDuSuivi(suivi).join();
  if (vues === seancesVues) return;
  const premiere = seancesVues === null;
  seancesVues = vues;
  if (!premiere) refreshDiffere();
}

/** Déconnexion : plus aucun rappel sur l'appareil. Ne lève jamais. */
export async function cancelMenuReminders() {
  generation += 1;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  enAttente = null;
  const nat = native();
  if (!nat) return;
  await file.catch(() => {});
  file = file.then(async () => annuler(nat, await nosRappels(nat)));
  await file;
}

/* ------------------------------ fin du repos (séance Muscu) ------------------------------ */

let reposFile = Promise.resolve();
// Dernière fin de repos demandée (programmée après l'accord donné depuis l'explication), null après annulation.
let dernierRepos = null;
// Explication de la notification de fin du repos déjà affichée pendant ce lancement.
let explicationRepos = false;
export const CLE_REPOS_EXPLIQUE = 'MENUS_REPOS_NOTIF_EXPLIQUE';

/**
 * Programme la notification de fin du repos à `finMs` (heure de fin), en remplaçant la précédente : elle
 * s'affiche écran verrouillé ou application en arrière-plan. La permission, jamais demandée, est d'abord
 * expliquée (une seule fois, « Plus tard » ou « Autoriser »), puis demandée.
 * Un repos de moins de 3 s n'est pas notifié. Ne lève jamais.
 */
export function programmerFinRepos(finMs, { title, body } = {}) {
  const nat = native();
  if (!nat) return Promise.resolve();
  reposFile = reposFile.then(async () => {
    try {
      if (!(Number(finMs) - Date.now() >= 3000)) {
        await annuler(nat, [REPOS_NOTIF_ID]);
        return;
      }
      dernierRepos = { finMs: Number(finMs), title, body };
      let p = await getMenuReminderPermission();
      if (!p.granted && p.available && p.canAskAgain && p.status === 'undetermined') {
        // Jamais demandée : une explication d'abord (une seule fois), la demande système ensuite.
        // Déjà expliquée (« Plus tard ») : rien n'est redemandé, le réglage Muscu permet de l'activer.
        if ((await expliquerFinRepos()) !== 'impossible') return;
        p = await askMenuReminderPermissionOnce();
      }
      if (!p.granted) return;
      await creerCanal(nat);
      const types = nat.SchedulableTriggerInputTypes || {};
      await nat.scheduleNotificationAsync({
        identifier: REPOS_NOTIF_ID,
        content: {
          title: title || traduire('muscu.reposFiniTitre'),
          body: body || traduire('muscu.reposFiniTexte'),
          sound: 'default',
          data: { muscuRepos: true },
        },
        trigger: {
          type: types.DATE || 'date',
          date: new Date(Number(finMs)),
          channelId: REMINDER_CHANNEL_ID,
        },
      });
    } catch {}
  });
  return reposFile;
}

/**
 * Explication avant la première demande système (fin du repos) : « Plus tard » ou « Autoriser ». Montrée une
 * seule fois sur l'appareil. Rend 'affichee' (la notification attend la réponse), 'dejaVue' (rien n'est
 * redemandé) ou 'impossible' (textes ou alerte indisponibles : demande système directe, ancien comportement).
 */
async function expliquerFinRepos() {
  try {
    if (explicationRepos) return 'dejaVue';
    if (!Alert || typeof Alert.alert !== 'function') return 'impossible';
    const titre = traduire('muscu.reposNotifTitre');
    const texte = traduire('muscu.reposNotifTexte');
    if (!titre || !texte || titre.endsWith('reposNotifTitre')) return 'impossible';
    if ((await AsyncStorage.getItem(CLE_REPOS_EXPLIQUE)) === '1') return 'dejaVue';
    explicationRepos = true;
    await AsyncStorage.setItem(CLE_REPOS_EXPLIQUE, '1').catch(() => {});
    Alert.alert(titre, texte, [
      { text: traduire('muscu.reposNotifPlusTard') || 'OK', style: 'cancel' },
      {
        text: traduire('muscu.reposNotifOui') || 'OK',
        onPress: () => {
          requestMenuReminderPermission()
            .then((p) => {
              const r = dernierRepos;
              if (p && p.granted && r && r.finMs - Date.now() >= 3000)
                programmerFinRepos(r.finMs, { title: r.title, body: r.body });
            })
            .catch(() => {});
        },
      },
    ]);
    return 'affichee';
  } catch {
    return 'impossible';
  }
}

/** Annule la notification de fin du repos (repos passé, terminé ou séance finie). Ne lève jamais. */
export function annulerFinRepos() {
  dernierRepos = null;
  const nat = native();
  if (!nat) return Promise.resolve();
  reposFile = reposFile.then(() => annuler(nat, [REPOS_NOTIF_ID]).catch(() => {}));
  return reposFile;
}

/* ------------------------------ notification touchée ------------------------------ */

function surReponse(reponse) {
  try {
    const nat = native();
    const n = reponse && reponse.notification;
    const req = n && n.request;
    if (!req) return;
    const action = reponse.actionIdentifier;
    if (nat && nat.DEFAULT_ACTION_IDENTIFIER && action && action !== nat.DEFAULT_ACTION_IDENTIFIER)
      return;
    const data = req.content && req.content.data;
    // Fin du repos touchée : la séance de muscu en cours se rouvre (elle n'a pas de destination de rappel).
    const repos = !!(data && data.muscuRepos === true);
    const cible = repos ? null : reminderTarget(data);
    if (!cible && !repos) return;
    const trace = `${req.identifier}|${n.date}`;
    if (traitees.has(trace)) return; // lancement à froid : l'écouteur et la dernière réponse se recoupent
    traitees.add(trace);
    if (repos) reposEnAttente = true;
    else enAttente = cible;
    // Réponse traitée : oubliée par le système, pour ne pas rouvrir Menus au prochain démarrage.
    try {
      if (nat && typeof nat.clearLastNotificationResponseAsync === 'function')
        Promise.resolve(nat.clearLastNotificationResponseAsync()).catch(() => {});
    } catch {}
    for (const fn of [...(repos ? ouverturesRepos : ouvertures)]) {
      try {
        fn(cible);
      } catch {}
    }
  } catch {}
}

/** fn() quand la notification de fin du repos (muscu) vient d'être touchée. */
export function onMuscuReposOpen(fn) {
  ouverturesRepos.add(fn);
  return () => ouverturesRepos.delete(fn);
}
export const hasPendingMuscuRepos = () => reposEnAttente;
/** Rend vrai une seule fois après la notification de fin du repos touchée. */
export function takePendingMuscuRepos() {
  const v = reposEnAttente;
  reposEnAttente = false;
  return v;
}

/** fn(destination) quand une notification de rappel vient d'être touchée. */
export function onMenuReminderOpen(fn) {
  ouvertures.add(fn);
  return () => ouvertures.delete(fn);
}
export const hasPendingMenuReminder = () => !!enAttente;
/** Rend la destination en attente et l'oublie. */
export function takePendingMenuReminder() {
  const c = enAttente;
  enAttente = null;
  return c;
}

/**
 * Au lancement : réponse aux notifications, reprogrammation, puis mise à jour à chaque changement
 * du plan ou des réglages, de la langue, et au retour dans l'application. Ne lève jamais.
 */
export function startMenuReminders(AppState, i18n) {
  if (i18n) i18nRef = i18n;
  const nat = native();
  if (!nat || demarre) return Promise.resolve();
  demarre = true;
  try {
    if (typeof nat.setNotificationHandler === 'function')
      nat.setNotificationHandler({
        // la fin d'une cuisson du mode cuisine sonne, même application ouverte, sauf si l'écran de
        // cuisine joue déjà son propre son
        // fin du repos Muscu application ouverte : l'écran de séance vibre déjà, pas de bandeau en plus
        handleNotification: async (n) => {
          const repos = !!(
            n &&
            n.request &&
            n.request.content &&
            n.request.content.data &&
            n.request.content.data.muscuRepos === true
          );
          return {
            shouldShowBanner: !repos,
            shouldShowList: !repos,
            shouldPlaySound: !!(
              n &&
              n.request &&
              n.request.content &&
              n.request.content.data &&
              n.request.content.data.cuisine === true &&
              !require('./cookAlerts').cookScreenPlaysSounds()
            ),
            shouldSetBadge: false,
          };
        },
      });
    const sub = nat.addNotificationResponseReceivedListener(surReponse);
    if (sub && sub.remove) arrets.push(() => sub.remove());
  } catch {}
  try {
    Promise.resolve(nat.getLastNotificationResponseAsync())
      .then(surReponse)
      .catch(() => {});
  } catch {}
  arrets.push(suiviMenus().ecouterSuivi(surSuivi));
  arrets.push(
    stockageMenus().onMenusLocalWrite((noms) => {
      if (noms.some((n) => CLES_UTILES.includes(n))) refreshDiffere();
    })
  );
  arrets.push(onMenusRemoteChange(refreshDiffere));
  if (i18n && typeof i18n.on === 'function') {
    i18n.on('languageChanged', refreshDiffere);
    arrets.push(() => i18n.off && i18n.off('languageChanged', refreshDiffere));
  }
  if (AppState && typeof AppState.addEventListener === 'function') {
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') refreshDiffere();
    });
    if (sub && sub.remove) arrets.push(() => sub.remove());
  }
  return refreshMenuReminders();
}

/** Pour les tests : remet le module à zéro. */
export function _resetMenuRemindersForTests() {
  while (arrets.length) {
    try {
      arrets.pop()();
    } catch {}
  }
  if (timer) clearTimeout(timer);
  timer = null;
  file = Promise.resolve();
  reposFile = Promise.resolve();
  dernierRepos = null;
  explicationRepos = false;
  notifications = undefined;
  i18nRef = null;
  demarre = false;
  enAttente = null;
  traitees.clear();
  ouvertures.clear();
  reposEnAttente = false;
  ouverturesRepos.clear();
}
