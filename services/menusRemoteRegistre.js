// Registre des écouteurs « les menus ont changé depuis le compte » (fusion de la synchro).
// Module minuscule, sans dépendance : les écrans et services peuvent s'abonner sans charger
// menusSync (ni, derrière lui, tout le stockage des menus). menusSync le réexporte et notifie par lui.
const mergeListeners = new Set();

/** fn({ keys, filled }) après une fusion qui a changé des données locales. */
export function onMenusRemoteChange(fn) {
  mergeListeners.add(fn);
  return () => mergeListeners.delete(fn);
}

/** Prévient les abonnés ; l'échec d'un abonné n'empêche pas les suivants. */
export function notifierMenusRemoteChange(payload) {
  for (const fn of [...mergeListeners]) {
    try {
      fn(payload);
    } catch {}
  }
}

/** Pour les tests (via menusSync._resetMenusSyncForTests). */
export function viderMenusRemoteChange() {
  mergeListeners.clear();
}
