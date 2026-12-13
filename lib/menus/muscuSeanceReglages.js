// Réglages de l'écran de séance Muscu, gardés sur l'appareil (par personne) : échauffement automatique,
// compteur de répétitions automatique et note par exercice (« siège cran 4 », « prise serrée »...).
// Module pur : lecture tolérante (valeur abîmée -> réglages par défaut), jamais d'exception.
import { estObjet } from './util';

export const NOTE_MAX = 300;
const NOTES_MAX = 200;

/** Réglages par défaut : échauffement proposé, compteur automatique coupé, aucune note. */
export const defaultReglages = () => ({ warmup: true, autoReps: false, notes: {} });

/** Réglages assainis (format inconnu ou ancien : valeurs par défaut pour ce qui manque). */
export function cleanReglages(v) {
  const out = defaultReglages();
  if (!estObjet(v)) return out;
  if (typeof v.warmup === 'boolean') out.warmup = v.warmup;
  if (typeof v.autoReps === 'boolean') out.autoReps = v.autoReps;
  if (estObjet(v.notes)) {
    let n = 0;
    for (const [k, txt] of Object.entries(v.notes)) {
      if (n >= NOTES_MAX) break;
      if (!k || typeof txt !== 'string') continue;
      const t = txt.slice(0, NOTE_MAX);
      if (!t.trim()) continue;
      out.notes[k.slice(0, 60)] = t;
      n++;
    }
  }
  return out;
}

/** Note d'un exercice changée (texte vide : note retirée). Rend de nouveaux réglages. */
export function withNote(reglages, exId, text) {
  const r = cleanReglages(reglages);
  if (!exId) return r;
  const t = typeof text === 'string' ? text.slice(0, NOTE_MAX) : '';
  const notes = { ...r.notes };
  if (t.trim()) notes[exId] = t;
  else delete notes[exId];
  return { ...r, notes };
}

/** Clé de stockage : une par personne suivie (la principale sans suffixe). */
export const reglagesKey = (pid) =>
  `MENUS_MUSCU_SEANCE${pid ? `:${String(pid).slice(0, 40)}` : ''}`;

/** Repos de départ quand on quitte « Auto » (secondes) : 2:00 pour le lourd, 1:15 pour l'isolation. */
export const REPOS_DEPART = { poly: 120, iso: 75 };

/**
 * Valeur du compteur « Repos par défaut » après un appui. actuel : repos réglé (0 ou null = Auto) ;
 * propose : valeur proposée par le compteur. Premier + depuis « Auto » = repos de départ sensé, puis pas de 15 s.
 */
export function reposApres(cle, actuel, propose) {
  const p = Number(propose) || 0;
  if (p <= 0) return 0;
  if (!(Number(actuel) > 0)) return REPOS_DEPART[cle] || REPOS_DEPART.poly;
  return p;
}
