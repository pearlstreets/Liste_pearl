// Fêtes du suivi du jour : objectif d'eau atteint, belle journée, grands paliers de jours réussis. Module pur
// (ni React ni stockage) : l'écran donne l'état d'avant, celui de maintenant et la mémoire de la personne, on rend
// au plus une fête (la plus grande) et la nouvelle mémoire.
import { decaler, estDate, serieJours } from './suivi';

/** Jours réussis d'affilée fêtés en grand, une seule fois chacun. */
export const PALIERS_JOURS = [7, 30, 100];
/** Jours relus pour la série (assez pour le plus grand palier). */
export const SERIE_RELUE_MAX = 120;

const ok = (acc, cle) => !!(acc && acc.items && acc.items.some((x) => x.cle === cle && x.ok));

/** État du jour utile aux fêtes. ctx = contexteJour(...) ; serie : jours réussis d'affilée, jour compris. */
export function etatFetes(ctx, date, serie = 0) {
  const jour = ctx.jour || {};
  return {
    date,
    // Sans objectif de la fiche, Muscu n'affiche pas de carte Eau : la coche du suivi reste, sans fête.
    eau: Number(ctx.eauVisee) > 0 && ok(ctx.acc, 'eau'),
    journee: !!(ctx.acc && ctx.acc.reussi),
    verres: Number(jour.eau) || 0,
    repas: Array.isArray(jour.repas) ? jour.repas.length : 0,
    seance: !!(jour.seance && jour.seance.faite),
    serie: Number(serie) || 0,
  };
}

/** Plus longue série déjà faite parmi les jours notés, jusqu'à `today`. */
export function meilleureSerie(dates, estReussi, today) {
  const reussis = new Set(
    (dates || []).filter((d) => estDate(d) && d <= today && estReussi(d))
  );
  let max = 0;
  for (const d of reussis) {
    // Compté depuis le dernier jour de chaque série seulement.
    if (!reussis.has(decaler(d, 1))) max = Math.max(max, serieJours((x) => reussis.has(x), d));
  }
  return max;
}

const paliersJusqua = (n) => PALIERS_JOURS.filter((p) => p <= n);

/** Première lecture (mise à jour, nouvelle personne) : tout ce qui est déjà atteint est noté, sans fête. */
export const memoireInitiale = (etat, record = 0) => ({
  eau: etat.eau ? etat.date : null,
  journee: etat.journee ? etat.date : null,
  paliers: paliersJusqua(Math.max(record, etat.serie)),
});

/**
 * -> { fete: null | { type: 'eau' | 'journee' | 'palier', palier? }, memoire }.
 * avant : état évalué juste avant (null à l'arrivée : rien ne se rejoue). ouverture : arrivée sur l'écran, un palier
 * en attente peut se montrer. dejaFete : un bilan ou une fenêtre de fête a été montré pendant cette visite ; ni page
 * de palier, ni bandeau dû à cette séance, mais un verre ou un repas ajouté ensuite est fêté.
 * Un palier se fête le jour où il est franchi ; déjà dépassé (suivi reçu en retard), il est noté sans fête.
 * Une fête suit toujours un verre, un repas ou une séance de plus : une pesée seule n'en déclenche aucune.
 */
export function deciderFete({ avant, etat, memoire, ouverture = false, dejaFete = false }) {
  const vus = Array.isArray(memoire.paliers) ? memoire.paliers : [];
  const suite = !!avant && avant.date === etat.date;
  const verre = suite && etat.verres > avant.verres;
  const seance = suite && etat.seance && !avant.seance;
  const geste = verre || seance || (suite && etat.repas > avant.repas);
  const nouveaux = etat.journee ? paliersJusqua(etat.serie).filter((p) => !vus.includes(p)) : [];
  const franchi = nouveaux.includes(etat.serie);
  let fete = null;
  if (franchi && !dejaFete && (geste || ouverture)) fete = { type: 'palier', palier: etat.serie };
  else if (!(dejaFete && seance)) {
    if (geste && etat.journee && !avant.journee && memoire.journee !== etat.date)
      fete = { type: 'journee' };
    else if (verre && etat.eau && !avant.eau && memoire.eau !== etat.date) fete = { type: 'eau' };
  }
  return {
    fete,
    memoire: {
      eau: etat.eau ? etat.date : memoire.eau || null,
      journee: etat.journee ? etat.date : memoire.journee || null,
      // Palier du jour pas montré (bilan juste avant) : gardé pour la prochaine arrivée de la journée.
      paliers: [
        ...vus,
        ...nouveaux.filter((p) => p < etat.serie || (fete && fete.type === 'palier')),
      ],
    },
  };
}
