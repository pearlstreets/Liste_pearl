// Logique pure du carnet d'adresses du Profil (aucune dépendance React Native).

export const FORMULAIRE_ADRESSE_VIDE = Object.freeze({
  first_name: '', last_name: '', phone_code: '+33', phone_number: '',
  house_building: '', road_area_colony: '', pincode: '', city: '',
  state: '', address_type: 'home', countryFlag: 'FR', lat: null, lang: null,
});

const txt = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));

/** Formulaire prérempli depuis une adresse enregistrée (champs absents : valeurs par défaut). */
export function formulaireDepuisAdresse(item) {
  const a = item && typeof item === 'object' ? item : {};
  return {
    first_name: txt(a.first_name), last_name: txt(a.last_name),
    phone_code: txt(a.phone_code) || '+33', phone_number: txt(a.phone_number),
    house_building: txt(a.house_building), road_area_colony: txt(a.road_area_colony),
    pincode: txt(a.pincode), city: txt(a.city), state: txt(a.state),
    address_type: a.address_type === 'work' ? 'work' : 'home',
    countryFlag: txt(a.countryFlag) || 'FR',
    lat: a.lat ?? null, lang: a.lang ?? null,
  };
}

/** Prénom, rue et ville obligatoires. */
export function adresseComplete(f) {
  const a = f || {};
  return !!(txt(a.first_name).trim() && txt(a.house_building).trim() && txt(a.city).trim());
}

/** Corps envoyé au serveur (/users/addresses/), champs nettoyés. */
export function corpsAdresse(f) {
  const a = f || {};
  return {
    first_name: txt(a.first_name).trim(),
    last_name: txt(a.last_name).trim(),
    phone_code: txt(a.phone_code).trim() || '+33',
    phone_number: txt(a.phone_number).trim(),
    house_building: txt(a.house_building).trim(),
    road_area_colony: txt(a.road_area_colony).trim(),
    pincode: txt(a.pincode).trim(),
    city: txt(a.city).trim(),
    state: txt(a.state).trim(),
    address_type: a.address_type === 'work' ? 'work' : 'home',
    countryFlag: txt(a.countryFlag) || 'FR',
    lat: a.lat ?? null, lang: a.lang ?? null,
  };
}

/** Adresse affichée sur la ligne du Profil : par défaut, sinon la première, sinon null. */
export function adresseParDefaut(liste) {
  const l = Array.isArray(liste) ? liste.filter((a) => a && typeof a === 'object') : [];
  return l.find((a) => a.is_default) || l[0] || null;
}

/** Adresse donnée à l'inscription (profil), en une ligne ; '' si absente. */
export function adresseInscription(profile) {
  const a = (profile && (profile.manualAddress || profile.automatic_address)) || null;
  if (!a || typeof a !== 'object') return '';
  return [a.address1, a.address2, a.postalCode, a.city].filter(Boolean).join(', ');
}

/** Liste avec `id` comme seule adresse par défaut (mise à jour immédiate avant le serveur). */
export function marquerParDefaut(liste, id) {
  return (Array.isArray(liste) ? liste : []).map((a) => ({ ...a, is_default: a.id === id }));
}
