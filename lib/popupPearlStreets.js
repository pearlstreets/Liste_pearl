// Pop-up « Continuer avec Pearl Streets » proposée aux personnes non
// connectées : au premier lancement, puis UNE seule fois de plus, au moins
// un jour plus tard, si elle a été fermée par « Plus tard ». Jamais au-delà.
// Fonctions pures, testées dans __tests__/popup-pearlstreets.test.js.

export const CLE_POPUP_PS = 'PL_POPUP_PEARL_STREETS';
export const MAX_AFFICHAGES = 2;
export const DELAI_RAPPEL_MS = 24 * 60 * 60 * 1000;

// État gardé : { vues: nombre d'affichages, derniere: date du dernier (ms) }.
export function lireEtat(brut) {
  try {
    const e = brut ? JSON.parse(brut) : null;
    if (e && typeof e.vues === 'number' && e.vues >= 0) {
      return { vues: e.vues, derniere: typeof e.derniere === 'number' ? e.derniere : 0 };
    }
  } catch {}
  return { vues: 0, derniere: 0 };
}

export function doitAfficher(etat, maintenant = Date.now()) {
  const e = etat || { vues: 0, derniere: 0 };
  if (e.vues <= 0) return true;
  if (e.vues >= MAX_AFFICHAGES) return false;
  return maintenant - (e.derniere || 0) >= DELAI_RAPPEL_MS;
}

export const apresAffichage = (etat, maintenant = Date.now()) => ({
  vues: ((etat && etat.vues) || 0) + 1,
  derniere: maintenant,
});
