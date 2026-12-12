// Dernier mode de réception et dernière adresse choisis au panier, et prochain
// vrai créneau. Fonctions pures (sauf lecture et écriture de la clé), testées
// dans __tests__/parcours-lot23.test.js.
import { heureDebutComplete } from './logique';
import { nettoyerDrive } from '../../../lib/drive';

// Nouvelle clé (lot 23) : { mode: 'delivery' | 'collect', addressId, at }.
export const KEY_DERNIERE_RECEPTION = 'PL_DERNIERE_RECEPTION';

const MODES = ['delivery', 'collect'];

/** Lecture tolérante de la valeur enregistrée (texte JSON ou objet) : { mode, addressId } ou null. */
export function lireDerniereReception(raw) {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object') return null;
  const mode = MODES.includes(v.mode) ? v.mode : null;
  const id = v.addressId;
  const addressId = (typeof id === 'string' && id.trim()) || (typeof id === 'number' && Number.isFinite(id)) ? id : null;
  // Drive : dernier véhicule saisi (plaque, véhicule, place) et choix du drive.
  const d = v.drive && typeof v.drive === 'object' ? nettoyerDrive(v.drive) : null;
  const drive = d && (d.plaque || d.vehicule || d.place) ? d : null;
  if (!mode && addressId === null && !drive) return null;
  const out = { mode, addressId };
  if (drive) out.drive = drive;
  if (v.driveOn === true) out.driveOn = true;
  return out;
}

/** Valeur à enregistrer après une commande. L'adresse précédente est gardée si aucune n'est choisie. */
export function valeurDerniereReception(mode, addressId, precedente, maintenant = Date.now(), drive = undefined) {
  const p = lireDerniereReception(precedente) || {};
  const out = {
    mode: MODES.includes(mode) ? mode : p.mode || null,
    addressId: addressId != null && addressId !== '' ? addressId : p.addressId != null ? p.addressId : null,
    at: maintenant,
  };
  // drive = { on, vehicule } : le dernier véhicule est gardé tant qu'un autre n'est pas saisi.
  const veh = drive && drive.vehicule ? nettoyerDrive(drive.vehicule) : null;
  const vehicule = veh && (veh.plaque || veh.vehicule || veh.place) ? veh : p.drive || null;
  if (vehicule) out.drive = vehicule;
  const on = drive && typeof drive.on === 'boolean' ? drive.on : p.driveOn === true;
  if (on) out.driveOn = true;
  return out;
}

/** Adresse mémorisée encore présente dans le carnet : son identifiant tel que le carnet l'écrit, sinon null. */
export function adresseEncoreValide(adresses, addressId) {
  if (addressId === null || addressId === undefined) return null;
  const a = (Array.isArray(adresses) ? adresses : []).find((x) => x && String(x.id) === String(addressId));
  return a ? a.id : null;
}

const memeJour = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Créneau encore à venir : pour aujourd'hui, son heure de début doit être passée de maintenant ;
 * heure illisible ou autre jour : à venir.
 */
export function creneauAVenir(creneau, date, maintenant = new Date()) {
  if (!creneau) return false;
  const d = date instanceof Date ? date : date ? new Date(date) : null;
  if (!d || Number.isNaN(d.getTime()) || !memeJour(d, maintenant)) return true;
  const h = heureDebutComplete(creneau);
  if (!h) return true;
  const [hh, mm] = h.split(':').map(Number);
  return hh * 60 + mm > maintenant.getHours() * 60 + maintenant.getMinutes();
}

/**
 * Créneau présélectionné : seulement un VRAI créneau (source 'api'), jamais un créneau de repli
 * généré dans l'app. Le choix précédent est gardé s'il est encore proposé et à venir ; sinon le
 * premier créneau à venir ; sinon null.
 */
export function creneauPreselectionne(liste, source, date, precedent, maintenant = new Date()) {
  const L = Array.isArray(liste) ? liste : [];
  if (precedent && L.includes(precedent) && creneauAVenir(precedent, date, maintenant)) return precedent;
  if (source !== 'api') return null;
  return L.find((c) => creneauAVenir(c, date, maintenant)) || null;
}
