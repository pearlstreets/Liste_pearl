// Chargements du Profil : un cache de 60 s évite de tout relire à chaque retour
// sur l'onglet ; l'enregistrement d'une donnée, la connexion et le
// tirer-pour-actualiser forcent la relecture.
export const DUREE_CACHE_PROFIL = 60 * 1000;

/** Vrai s'il faut relire (forcé, jamais lu, horloge reculée ou cache périmé). */
export function doitRecharger(dernier, maintenant = Date.now(), force = false, duree = DUREE_CACHE_PROFIL) {
  if (force) return true;
  const d = Number(dernier);
  const m = Number(maintenant);
  if (!Number.isFinite(d) || d <= 0 || !Number.isFinite(m)) return true;
  if (m < d) return true;
  return m - d >= duree;
}

/** Lance toutes les lectures en parallèle ; une lecture en échec n'arrête pas les autres. */
export function toutCharger(lectures) {
  const l = Array.isArray(lectures) ? lectures : [];
  return Promise.all(
    l.map((f) => {
      try {
        return Promise.resolve(typeof f === 'function' ? f() : f).catch(() => undefined);
      } catch {
        return Promise.resolve(undefined);
      }
    })
  );
}
