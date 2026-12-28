// Minuteurs du mode cuisine : minuteurs libres (« + Minuteur ») et « +1 min » sur un minuteur actif.
// Forme d'un minuteur : { id, total (s), left (s), endAt (ms, null = arrêté) }. Fonctions pures.
import { estObjet, arr } from './util';

export const MINUTEUR_MIN = 1; // minutes
export const MINUTEUR_MAX = 180; // minutes
export const LIBRES_MAX = 6;
export const LIBRES_DUREES = [1, 3, 5, 10, 15, 20, 30, 45, 60];
const MINUTE = 60;

const entier = (n, min, max) => Math.min(max, Math.max(min, Math.round(Number(n) || 0)));

/**
 * Clés de stockage et groupe d'alarmes d'une cuisson pas à pas : la cuisine en lot garde les siens, chaque
 * recette a les siens (ouvrir l'une n'efface jamais les minuteurs d'une autre). Préfixes effacés à la déconnexion.
 */
export const CUISSON_LOT = {
  cle: 'menus.cuisineLotMinuteurs',
  groupe: 'lot',
  cleLibres: 'menus.cuisineLotMinuteursLibres',
};
export const clesCuisson = (guided, id) =>
  guided
    ? CUISSON_LOT
    : {
        cle: `menus.cuisineEnCours.pas.${id}`,
        groupe: `pas-${id}`,
        cleLibres: `menus.minuteursLibres.pas-${id}`,
      };

/** Secondes restantes d'un minuteur à l'instant `now`. */
export function resteDe(m, now = Date.now()) {
  if (!estObjet(m)) return 0;
  if (m.endAt) return Math.max(0, Math.ceil((m.endAt - now) / 1000));
  return Math.max(0, Number(m.left) || 0);
}

/** Nouveau minuteur libre de `minutes` minutes, lancé tout de suite. */
export function creerLibre(minutes, id, now = Date.now()) {
  const total = entier(minutes, MINUTEUR_MIN, MINUTEUR_MAX) * MINUTE;
  return { id: String(id), total, left: total, endAt: now + total * 1000 };
}

/**
 * Une minute de plus : en marche, la fin recule d'une minute ; arrêté en cours, une minute de plus à faire ;
 * fini (zéro), il repart pour une minute. Le total suit (barre de progression juste).
 */
export function plusUneMinute(m, now = Date.now()) {
  if (!estObjet(m)) return m;
  const total = (Number(m.total) || 0) + MINUTE;
  if (m.endAt && m.endAt > now) return { ...m, total, endAt: m.endAt + MINUTE * 1000 };
  const reste = resteDe(m, now);
  if (reste <= 0)
    return { ...m, total: Math.max(MINUTE, total), left: MINUTE, endAt: now + MINUTE * 1000 };
  return { ...m, total, left: reste + MINUTE, endAt: null };
}

/** Pause ou reprise. */
export function basculerLibre(m, now = Date.now()) {
  if (!estObjet(m)) return m;
  if (m.endAt) return { ...m, left: resteDe(m, now), endAt: null };
  const left = resteDe(m, now) > 0 ? resteDe(m, now) : m.total;
  return { ...m, left, endAt: now + left * 1000 };
}

/** Minuteurs arrivés à zéro : arrêtés à zéro. Rend { list, finis: [ids] }. */
export function arreterFinis(list, now = Date.now()) {
  const finis = [];
  const out = arr(list).map((m) => {
    if (estObjet(m) && m.endAt && m.endAt <= now) {
      finis.push(m.id);
      return { ...m, left: 0, endAt: null };
    }
    return m;
  });
  return { list: finis.length ? out : arr(list), finis };
}

/** Liste relue du stockage : minuteurs valides seulement, fini pendant l'absence = affiché à zéro. */
export function cleanLibres(v, now = Date.now()) {
  return arr(v)
    .filter(
      (m) =>
        estObjet(m) &&
        typeof m.id === 'string' &&
        m.id &&
        Number(m.total) > 0 &&
        (m.endAt === null || m.endAt === undefined || Number.isFinite(m.endAt))
    )
    .slice(0, LIBRES_MAX)
    .map((m) => {
      const total = Number(m.total);
      const endAt = m.endAt || null;
      if (endAt && endAt <= now) return { id: m.id, total, left: 0, endAt: null };
      return { id: m.id, total, left: Math.max(0, Number(m.left) || 0), endAt };
    });
}

/** Une minute de plus sur une cuisson en cours du mode cuisine (état de cookEngine). */
export function plusUneMinuteCuisson(S, k) {
  if (!estObjet(S) || !Array.isArray(S.cooks)) return S;
  let ch = false;
  const cooks = S.cooks.map((c) => {
    if (!estObjet(c) || c.k !== k || c.ok) return c;
    ch = true;
    return { ...c, r: (Number(c.r) || 0) + MINUTE, tot: (Number(c.tot) || 0) + MINUTE };
  });
  return ch ? { ...S, cooks } : S;
}

/** Une minute de plus sur une étape minutée en cours (état de cookEngine). */
export function plusUneMinuteEtape(S, i) {
  if (!estObjet(S) || !Array.isArray(S.st) || !estObjet(S.st[i]) || S.st[i].s !== 'run') return S;
  const st = S.st.slice();
  st[i] = { ...st[i], r: Math.max(0, Number(st[i].r) || 0) + MINUTE };
  return { ...S, st };
}
