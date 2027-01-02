// Retour après une pause : deux notifications locales au plus, 7 puis 21 jours après la dernière ouverture.
// Recalculées à chaque ouverture avec le calendrier des rappels (services/menuReminders.js). Pur, donc testable.
import { anyReminderOn, cleanReminders, REMINDER_ID_PREFIX, REMINDER_REPRISE_ID, REMINDER_SOURCE } from './reminders';

const JOUR_MS = 24 * 60 * 60 * 1000;
export const RETOUR_JOURS = [7, 21];
export const RETOUR_ID_PREFIX = `${REMINDER_ID_PREFIX}retour-`;
// Entre 10 h et 19 h, à l'heure habituelle d'ouverture si elle y est.
const PREMIERE_HEURE = 10;
const DERNIERE_HEURE = 18;
// « On reprend ? » (lib/menus/reprise.js) à moins d'une semaine : pas de seconde notification pour la même pause.
const ECART_REPRISE_MS = 7 * JOUR_MS;

/** Notifications de retour permises : au moins un rappel accepté (ou ce réglage allumé), sauf réglage éteint. */
export function retourActif(reminders) {
  return anyReminderOn(reminders) && cleanReminders(reminders).retour.on !== false;
}

/** Date locale au moins `jours` jours pleins après `now`, entre 10 h et 19 h. */
export function dateRetour(now, jours) {
  const h = now.getHours();
  const tard = h > DERNIERE_HEURE;
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + jours + (tard ? 1 : 0),
    tard || h < PREMIERE_HEURE ? PREMIERE_HEURE : h,
    !tard && h >= PREMIERE_HEURE ? now.getMinutes() : 0
  );
}

// Liste : lien ordinaire (services/pushToucher.js ouvre Ma Liste) ; menus et sport : rappels des menus.
const DONNEES = {
  liste: { app: 'liste', url: 'pearl-list://liste' },
  menus: { source: REMINDER_SOURCE, target: 'week' },
  sport: { source: REMINDER_SOURCE, target: 'today' },
};

/**
 * Notifications voulues. usage : { liste, menus, sport } (vrais = réellement utilisés) ; la seconde parle d'un
 * autre usage si possible ; rien d'utilisé : aucune. calendrier : rappels déjà prévus. t : clé de rappelsRetour.
 */
export function notificationsRetour({ reminders, usage, calendrier = [], t, now = new Date() }) {
  if (!retourActif(reminders)) return [];
  const usages = Object.keys(DONNEES).filter((u) => usage && usage[u]);
  if (!usages.length) return [];
  const reprise = calendrier.find((x) => x && x.identifier === REMINDER_REPRISE_ID);
  const dateReprise = reprise && reprise.trigger ? new Date(reprise.trigger.date).getTime() : NaN;
  const out = [];
  RETOUR_JOURS.forEach((jours, i) => {
    const date = dateRetour(now, jours);
    if (Math.abs(date.getTime() - dateReprise) < ECART_REPRISE_MS) return;
    const u = usages[i % usages.length];
    const title = t(`${u}Titre`);
    const body = t(`${u}Texte`);
    if (!title || !body) return;
    out.push({
      identifier: `${RETOUR_ID_PREFIX}${jours}`,
      content: { title, body, data: { ...DONNEES[u] } },
      trigger: { type: 'date', date },
    });
  });
  return out;
}
