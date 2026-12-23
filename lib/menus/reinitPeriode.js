// « Réinitialiser » : ce que chaque choix efface (aujourd'hui, cette semaine, ce mois, cette année). Fonctions
// pures, partagées par la fenêtre (ce qui sera perdu) et ses tests.
import { decaler, rangSemaine } from './suivi';

export const PORTEES = ['jour', 'semaine', 'mois', 'annee'];

/** Dates effacées { debut, fin, annee? } d'une portée, `today` compris (semaine du lundi, mois et année civils). */
export function bornes(portee, today) {
  if (portee === 'semaine') return { debut: decaler(today, -rangSemaine(today)), fin: today };
  if (portee === 'mois') return { debut: `${today.slice(0, 7)}-01`, fin: today };
  if (portee === 'annee')
    return { debut: `${today.slice(0, 4)}-01-01`, fin: today, annee: today.slice(0, 4) };
  return { debut: today, fin: today };
}

/** Dates en clair d'une période : « mercredi 23 décembre », « 21 décembre - 23 décembre », « décembre 2026 », « 2026 ». */
export function datesPeriode(portee, { debut, fin }, lang) {
  const ecrire = (d, options) => {
    try {
      return new Date(`${d}T12:00:00`).toLocaleDateString(lang || undefined, options);
    } catch {
      return d;
    }
  };
  if (portee === 'annee') return ecrire(fin, { year: 'numeric' });
  if (portee === 'mois') return ecrire(fin, { month: 'long', year: 'numeric' });
  if (portee === 'jour' || debut === fin)
    return ecrire(fin, { weekday: 'long', day: 'numeric', month: 'long' });
  const court = { day: 'numeric', month: 'long' };
  return `${ecrire(debut, court)} - ${ecrire(fin, court)}`;
}

/**
 * Ce qui sera perdu entre `debut` et `fin` : [{ cle, n }], seulement ce qui existe. `n` = séances pour
 * 'seances', jours notés pour les autres. donnees = { suivi, log, fiche, active }.
 */
export function pertes({ suivi, log, fiche, active }, { debut, fin }) {
  const dans = (d) => typeof d === 'string' && d >= debut && d <= fin;
  const jours = Object.entries((suivi && suivi.jours) || {}).filter(([d]) => dans(d));
  const dates = (garde, autres = []) =>
    new Set([...jours.filter(([, j]) => garde(j)).map(([d]) => d), ...autres.filter(dans)]).size;
  const journal = (Array.isArray(log) ? log : []).filter((x) => x && dans(x.date));
  const vues = new Set(journal.map((x) => x.date));
  // Séance cochée à la main dans le suivi, sans séance au journal ce jour-là.
  const cochees = jours.filter(([d, j]) => j.seance && j.seance.faite && !vues.has(d)).length;
  const water = (fiche && fiche.water) || {};
  return [
    { cle: 'seances', n: journal.length + cochees + (active && dans(active.date) ? 1 : 0) },
    { cle: 'poids', n: dates((j) => j.poids !== undefined, ((fiche && fiche.weights) || []).map((w) => w.date)) },
    { cle: 'eau', n: dates((j) => j.eau > 0, Object.keys(water).filter((d) => water[d] > 0)) },
    { cle: 'sommeil', n: dates((j) => j.sommeilH !== undefined) },
    { cle: 'kcal', n: dates((j) => (j.repas || []).length > 0) },
    { cle: 'humeur', n: dates((j) => j.humeur !== undefined) },
  ].filter((x) => x.n > 0);
}
