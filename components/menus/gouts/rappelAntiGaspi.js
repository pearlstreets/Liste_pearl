// Rappel anti-gaspi : la veille à 18 h, une notification LOCALE « Demain : yaourt, courgette à utiliser ».
// Ne demande jamais la permission (seulement si elle est déjà accordée pour les rappels des menus),
// suit le réglage « Me le rappeler la veille » (défaut oui), et s'annule dès qu'il est coupé.
// Module natif chargé par un require protégé : sans lui (OTA sur un ancien binaire, web), sans effet.
import { Platform } from 'react-native';
import { rappelsAntiGaspi } from './logique';

// Mêmes valeurs que services/menuReminders.js (canal) et lib/menus/reminders.js (source) : la notification
// touchée ouvre Ma semaine. Le service est chargé seulement au moment de programmer.
const REMINDER_CHANNEL_ID = 'menus-rappels';
const REMINDER_SOURCE = 'menus';
async function permissionAccordee() {
  try {
    // eslint-disable-next-line global-require
    const svc = require('../../../services/menuReminders');
    const p = await svc.getMenuReminderPermission();
    return !!(p && p.granted);
  } catch {
    return false;
  }
}

export const ANTIGASPI_ID_PREFIX = 'menus-antigaspi-';

let notifications; // undefined = pas encore essayé, null = indisponible
function native() {
  if (notifications !== undefined) return notifications;
  notifications = null;
  if (Platform.OS === 'web') return notifications;
  try {
    // eslint-disable-next-line global-require
    const m = require('expo-notifications');
    if (m && typeof m.scheduleNotificationAsync === 'function') notifications = m;
  } catch {
    notifications = null;
  }
  return notifications;
}

async function nosRappels(nat) {
  try {
    const tout = await nat.getAllScheduledNotificationsAsync();
    return (Array.isArray(tout) ? tout : [])
      .map((x) => x && x.identifier)
      .filter((id) => typeof id === 'string' && id.startsWith(ANTIGASPI_ID_PREFIX));
  } catch {
    return [];
  }
}

let file = Promise.resolve();
let derniere = null;

/**
 * Reprogramme les rappels de la veille.
 * { peremptions, frigo, actif, nomDe(clé), titre, texte(noms) } ; actif = false annule tout.
 * Appels en file, signature identique = rien à refaire. Ne lève jamais.
 */
export function programmerRappelsAntiGaspi({ peremptions, frigo, actif, nomDe, titre, texte, canal } = {}) {
  const nat = native();
  if (!nat) return Promise.resolve();
  let voulus = [];
  try {
    voulus = actif ? rappelsAntiGaspi(peremptions, frigo, Date.now()) : [];
  } catch {
    voulus = [];
  }
  const nom = (k) => {
    try {
      return (typeof nomDe === 'function' && nomDe(k)) || String(k);
    } catch {
      return String(k);
    }
  };
  const liste = voulus.map((r) => ({
    id: `${ANTIGASPI_ID_PREFIX}${r.date}`,
    at: r.at,
    title: titre || '',
    body: typeof texte === 'function' ? texte(r.keys.map(nom).join(', '), r.keys.length) : '',
  }));
  const sig = JSON.stringify(liste);
  if (sig === derniere) return file;
  derniere = sig;
  file = file
    .then(async () => {
      for (const id of await nosRappels(nat)) {
        try {
          await nat.cancelScheduledNotificationAsync(id);
        } catch {}
      }
      if (!liste.length) return;
      if (!(await permissionAccordee())) {
        derniere = null; // permission accordée plus tard : le prochain appel réessaie
        return;
      }
      if (Platform.OS === 'android' && typeof nat.setNotificationChannelAsync === 'function') {
        try {
          await nat.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
            name: canal || 'Pearl List',
            importance: nat.AndroidImportance ? nat.AndroidImportance.DEFAULT : 3,
          });
        } catch {}
      }
      const types = nat.SchedulableTriggerInputTypes || {};
      for (const a of liste) {
        if (!a.title || !a.body) continue;
        try {
          await nat.scheduleNotificationAsync({
            identifier: a.id,
            content: {
              title: a.title,
              body: a.body,
              sound: 'default',
              data: { source: REMINDER_SOURCE, target: 'week' },
            },
            trigger: { type: types.DATE || 'date', date: new Date(a.at), channelId: REMINDER_CHANNEL_ID },
          });
        } catch {}
      }
    })
    .catch(() => {});
  return file;
}

/** Pour les tests. */
export function _resetRappelsAntiGaspi() {
  notifications = undefined;
  derniere = null;
  file = Promise.resolve();
}
