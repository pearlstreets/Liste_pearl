// Accueil : ce que chaque carte a à dire, en fonctions pures (testées dans __tests__/accueil-logique.test.js).
// Une carte n'est affichée que si sa fonction rend autre chose que null.
import { dateKey, cleanSession } from '../../lib/menus/muscuTraining';
import { movedWeekPlan, weekDates } from '../../lib/menus/muscuMoves';
import { trainingWeekdays } from '../../lib/menus/muscu';

// Une commande plus vieille que ça n'est plus « en cours » sur l'Accueil.
export const COMMANDE_RECENTE_MS = 48 * 60 * 60 * 1000;
// « Ce midi » jusqu'à 15 h, « Ce soir » jusqu'à 22 h.
export const FIN_MIDI = 15;
export const FIN_SOIR = 22;

const arr = (v) => (Array.isArray(v) ? v : []);
const datee = (o) => {
  const n = Number(o && o.id);
  if (Number.isFinite(n) && n > 1e12) return n;
  const d = Date.parse(o && o.date);
  return Number.isFinite(d) ? d : 0;
};

/**
 * Commande en cours la plus récente : { order, status } ou null. statut(order) rend
 * { step, label, ... } (getOrderStatus de useCommandes) : étapes 0 à 3 = pas encore livrée ni
 * retirée ; -1 (annulée, remboursée) et 4-5 (livrée, terminée) ne sont pas « en cours ».
 */
export function commandeEnCours(orders, statut, now = Date.now()) {
  if (typeof statut !== 'function') return null;
  const recentes = arr(orders)
    .filter((o) => o && o.id !== undefined && o.id !== null)
    .map((o) => ({ o, at: datee(o) }))
    .filter((x) => x.at > 0 && now - x.at >= 0 && now - x.at < COMMANDE_RECENTE_MS)
    .sort((a, b) => b.at - a.at);
  for (const { o } of recentes) {
    let st = null;
    try {
      st = statut(o);
    } catch {
      st = null;
    }
    if (st && Number.isInteger(st.step) && st.step >= 0 && st.step <= 3)
      return { order: o, status: st };
  }
  return null;
}

/**
 * Repas du plan encore à venir aujourd'hui : [{ slot: 'midi' | 'soir', recipeId, key }], au plus un
 * par créneau. prevus = repas du plan de ce jour (repasPrevus de lib/menus/suivi.js).
 */
export function repasAVenir(prevus, heure) {
  const h = Number(heure);
  const slots = [];
  if (h < FIN_MIDI) slots.push('midi');
  if (h < FIN_SOIR) slots.push('soir');
  const out = [];
  for (const slot of slots) {
    const m = arr(prevus).find(
      (x) => x && x.slot === slot && !x.free && typeof x.recipeId === 'string' && x.recipeId
    );
    if (m) out.push({ slot, recipeId: m.recipeId, key: m.key || `${m.day}-${slot}` });
  }
  return out;
}

/**
 * Séance du jour : { etat: 'enCours' } (séance commencée), { etat: 'aFaire', day } (séance prévue
 * aujourd'hui, rien de fait), sinon null. Même plan de la semaine que l'onglet Muscu (WeekPanel),
 * séances déplacées ou passées comprises : les deux onglets annoncent la même séance.
 */
export function seanceDuJour({ program, log, fiche, active, now = Date.now() } = {}) {
  const enCours = cleanSession(active);
  const journal = arr(log);
  if (enCours && !enCours.endedAt && !journal.some((x) => x && x.id === enCours.id))
    return { etat: 'enCours' };
  if (!fiche || typeof fiche !== 'object') return null;
  const aujourdhui = dateKey(now);
  const faite = journal.some(
    (x) => x && x.date === aujourdhui && Number(x.endedAt) > Number(x.startedAt)
  );
  if (faite) return null;
  const d = new Date(now);
  const rang = (d.getDay() + 6) % 7;
  const lundi = new Date(d.getFullYear(), d.getMonth(), d.getDate() - rang, 12).getTime();
  const faites = {};
  weekDates(lundi).forEach((date, i) => {
    for (const x of journal) if (x && x.date === date) faites[i] = x;
  });
  const plan = movedWeekPlan(
    program,
    journal,
    trainingWeekdays(fiche),
    rang,
    faites,
    fiche.moves,
    lundi
  );
  return plan[rang] ? { etat: 'aFaire', day: plan[rang] } : null;
}

/** Articles pas encore barrés de la liste active (0 si illisible). */
export function articlesRestants(items) {
  return arr(items).filter((it) => it && !it.crossed).length;
}

/**
 * Ligne des objectifs du jour : { kcal, kcalCible, eau, eauCible } ou null quand l'objectif kcal
 * est inconnu. ctx = contexteJour(...) de lib/menus/suivi.js, mange = totauxJour(ctx.jour).
 */
export function ligneObjectifs(ctx, mange) {
  const o = ctx && ctx.objectifs;
  if (!o || !(Number(o.kcal) > 0)) return null;
  return {
    kcal: Math.max(0, Math.round(Number(mange && mange.kcal) || 0)),
    kcalCible: Math.round(Number(o.kcal)),
    eau: Math.max(0, Math.round(Number(ctx.jour && ctx.jour.eau) || 0)),
    eauCible: Math.max(0, Math.round(Number(o.eauVerres) || 0)),
  };
}

/** Vrai quand aucune carte n'a rien à dire : l'Accueil montre ses 3 raccourcis. */
export function accueilVide({ commande, repas, seance, restants, objectifs } = {}) {
  return !commande && !arr(repas).length && !seance && !(restants > 0) && !objectifs;
}
