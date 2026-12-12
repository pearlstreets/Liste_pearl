// Chargement protégé d'un module natif Expo : rend le module JavaScript, ou null si le module natif n'est
// pas dans ce binaire (ancienne version installée qui recevrait ce code par mise à jour OTA) ou si le
// chargement échoue. Jamais d'exception : chaque adaptateur de lib/natif devient alors sans effet.

/**
 * nomNatif : nom du module natif (ex. 'ExpoCamera') ; charger : () => require('<paquet>').
 * Le require reste écrit en toutes lettres dans chaque adaptateur pour que Metro l'embarque.
 */
export function chargerNatif(nomNatif, charger) {
  try {
    const core = require('expo-modules-core');
    if (core && typeof core.requireOptionalNativeModule === 'function') {
      if (!core.requireOptionalNativeModule(nomNatif)) return null;
    }
  } catch {
    return null;
  }
  try {
    const m = charger();
    return m || null;
  } catch {
    return null;
  }
}
