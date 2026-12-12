// Adaptateur expo-calendar : pose les repas de la semaine dans un calendrier « Pearl List » (créé au
// besoin) et met à jour ceux déjà posés au lieu de les doubler. Sans effet si le module natif est absent.
import { chargerNatif } from './charger';
import {
  CLE_CALENDRIER,
  NOM_CALENDRIER,
  COULEUR_CALENDRIER,
  planSynchro,
} from '../menus/calendrierSemaine';

const POSES_MAX = 300;
let mod;
const charger = () => {
  if (mod === undefined) mod = chargerNatif('ExpoCalendar', () => require('expo-calendar'));
  return mod;
};

export const calendrierDisponible = () => {
  const m = charger();
  return !!(m && typeof m.createEventAsync === 'function');
};

function plateforme() {
  try {
    return require('react-native').Platform.OS;
  } catch {
    return null;
  }
}

function fuseau() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

async function lireEtat(stockage) {
  try {
    const v = JSON.parse((await stockage.getItem(CLE_CALENDRIER)) || 'null');
    if (v && typeof v === 'object')
      return {
        calendarId: v.calendarId || null,
        poses: v.poses && typeof v.poses === 'object' ? v.poses : {},
      };
  } catch {}
  return { calendarId: null, poses: {} };
}

async function sourceIos(C) {
  try {
    const def = await C.getDefaultCalendarAsync();
    if (def && def.source) return def.source;
  } catch {}
  try {
    const sources = await C.getSourcesAsync();
    return (sources || []).find((s) => s && (s.type === 'caldav' || s.type === 'local')) || null;
  } catch {
    return null;
  }
}

/** Calendrier « Pearl List » : celui déjà connu s'il existe encore, sinon retrouvé par son nom, sinon créé. */
async function assurerCalendrier(C, idConnu) {
  const type = (C.EntityTypes && C.EntityTypes.EVENT) || 'event';
  const liste = (await C.getCalendarsAsync(type)) || [];
  const connu =
    idConnu && liste.find((c) => c && c.id === idConnu && c.allowsModifications !== false);
  if (connu) return { id: connu.id, neuf: false };
  const parNom = liste.find(
    (c) => c && c.title === NOM_CALENDRIER && c.allowsModifications !== false
  );
  if (parNom) return { id: parNom.id, neuf: true };
  const ios = plateforme() === 'ios';
  const source = ios
    ? await sourceIos(C)
    : { isLocalAccount: true, name: NOM_CALENDRIER, type: 'LOCAL' };
  if (!source) return null;
  const id = await C.createCalendarAsync({
    title: NOM_CALENDRIER,
    color: COULEUR_CALENDRIER,
    entityType: type,
    sourceId: source.id,
    source,
    name: 'pearl-list',
    ownerAccount: NOM_CALENDRIER,
    accessLevel: (C.CalendarAccessLevel && C.CalendarAccessLevel.OWNER) || 'owner',
  });
  return id ? { id: String(id), neuf: true } : null;
}

/** Garde les dernières semaines seulement (clés « AAAA-MM-JJ|repas », triées par date). */
function borner(poses) {
  const cles = Object.keys(poses).sort();
  if (cles.length <= POSES_MAX) return poses;
  const out = {};
  for (const k of cles.slice(-POSES_MAX)) out[k] = poses[k];
  return out;
}

/**
 * Aligne le calendrier sur la semaine : evenements = evenementsSemaine(...), stockage = AsyncStorage.
 * -> { statut: 'ok', crees, majs, supprimes } | { statut: 'refus' | 'indisponible' | 'erreur' }.
 */
export async function ajouterSemaineAuCalendrier({ evenements, weekStart, stockage }) {
  const C = charger();
  if (!C || !calendrierDisponible()) return { statut: 'indisponible' };
  try {
    const demander = C.requestCalendarPermissionsAsync || C.requestPermissionsAsync;
    const p = await demander();
    if (!p || !(p.granted || p.status === 'granted')) return { statut: 'refus' };
  } catch {
    return { statut: 'indisponible' };
  }
  try {
    const etat = await lireEtat(stockage);
    const cal = await assurerCalendrier(C, etat.calendarId);
    if (!cal) return { statut: 'erreur' };
    const poses = cal.neuf && cal.id !== etat.calendarId ? {} : { ...etat.poses };
    const plan = planSynchro(poses, evenements, weekStart);
    const tz = fuseau();
    const details = (e) => ({
      title: e.titre,
      notes: e.notes,
      startDate: e.debut,
      endDate: e.fin,
      timeZone: tz,
    });
    let crees = 0;
    let majs = 0;
    let supprimes = 0;
    for (const { cle, id } of plan.supprimer) {
      try {
        await C.deleteEventAsync(id);
        supprimes++;
      } catch {}
      delete poses[cle];
    }
    for (const { id, evt } of plan.maj) {
      try {
        await C.updateEventAsync(id, details(evt));
        majs++;
        continue;
      } catch {
        delete poses[evt.cle]; // effacé à la main dans le calendrier : reposé plus bas
      }
      plan.creer.push(evt);
    }
    for (const evt of plan.creer) {
      try {
        const id = await C.createEventAsync(cal.id, details(evt));
        if (id) {
          poses[evt.cle] = String(id);
          crees++;
        }
      } catch {}
    }
    await stockage.setItem(
      CLE_CALENDRIER,
      JSON.stringify({ calendarId: cal.id, poses: borner(poses) })
    );
    if (!crees && !majs && evenements.length) return { statut: 'erreur' };
    return { statut: 'ok', crees, majs, supprimes };
  } catch {
    return { statut: 'erreur' };
  }
}
