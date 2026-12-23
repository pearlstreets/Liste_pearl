// Semaine partagée en famille : réglage synchronisé et lecture prudente de la réponse du serveur.
import { cleanRemoteUrl } from './myRecipes';

const CLE_REPAS = /^([0-6])-(matin|midi|soir)$/;
const PERSONNES_MAX = 99;
const NOM_MAX = 60;
const TITRE_MAX = 120;
const SEMAINES_MAX = 20;
const REPAS_MAX = 14;

export const defaultFamilyShare = () => ({ enabled: false });
export const cleanFamilyShare = (v) => ({ enabled: !!v && v.enabled === true });

const texte = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function repas(x) {
  const m = x && typeof x.key === 'string' ? CLE_REPAS.exec(x.key) : null;
  if (!m) return null;
  const base = { key: x.key, day: Number(m[1]), slot: m[2] };
  if (x.free === true) return { ...base, free: true };
  const persons =
    Number.isInteger(x.persons) && x.persons >= 1 && x.persons <= PERSONNES_MAX ? x.persons : null;
  const recipeId = typeof x.recipe_id === 'string' && x.recipe_id ? x.recipe_id : null;
  return {
    ...base,
    free: false,
    recipeId,
    persons,
    title: recipeId ? '' : texte(x.title, TITRE_MAX),
    photo: recipeId ? '' : cleanRemoteUrl(x.photo) || '',
  };
}

/** Garde les seules personnes qui ont une semaine à montrer ; tout le reste est écarté. */
export function cleanSharedWeeks(payload) {
  const brut = payload && Array.isArray(payload.weeks) ? payload.weeks : [];
  const out = [];
  for (const x of brut.slice(0, SEMAINES_MAX)) {
    const name = texte(x && x.name, NOM_MAX);
    const week = x && x.week;
    const weekStart = week && typeof week.week_start === 'string' ? week.week_start : '';
    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || !Array.isArray(week.meals)) continue;
    const meals = week.meals.slice(0, REPAS_MAX).map(repas).filter(Boolean);
    if (meals.length) out.push({ id: out.length, name, weekStart, meals });
  }
  return out;
}

const CRENEAUX = ['matin', 'midi', 'soir'];
const REPAS_RECUS_MAX = 21;

/**
 * Semaine reçue par un lien : [{ day, meals: [{ key, day, slot, recipeId }] }], jours et créneaux dans l'ordre.
 * Elle ne porte ni date, ni prénom, ni convives. [] si rien n'est lisible.
 */
export function joursSemaineRecue(payload) {
  const brut = payload && Array.isArray(payload.meals) ? payload.meals : [];
  const parCase = new Map();
  for (const x of brut) {
    if (!x || !Number.isInteger(x.day) || x.day < 0 || x.day > 6 || !CRENEAUX.includes(x.slot)) continue;
    if (typeof x.recipe_id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(x.recipe_id)) continue;
    const key = `${x.day}-${x.slot}`;
    if (parCase.size < REPAS_RECUS_MAX && !parCase.has(key))
      parCase.set(key, { key, day: x.day, slot: x.slot, recipeId: x.recipe_id });
  }
  const jours = [];
  for (let day = 0; day < 7; day++) {
    const meals = CRENEAUX.map((c) => parCase.get(`${day}-${c}`)).filter(Boolean);
    if (meals.length) jours.push({ day, meals });
  }
  return jours;
}
