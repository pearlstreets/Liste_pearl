// Archives annuelles du journal Muscu, en LECTURE seule pour l'historique du volet Progrès : les séances
// au-delà des LOG_MAX plus récentes sont rangées par lib/menus/storage.js sous
// MENUS_MUSCU_LOG_ARCHIVE_<année> (moi) ou MENUS_MUSCU_LOG_ARCHIVE_<année>__<id du membre> (autre personne).
// Ici rien n'est jamais écrit : on trouve les clés de la personne et on relit leurs séances.
import { cleanSession } from './muscuTraining';

export const PREFIXE_ARCHIVE = 'MENUS_MUSCU_LOG_ARCHIVE_';

/**
 * Clés d'archive de la personne parmi toutes les clés du stockage, de l'année la plus récente à la plus
 * ancienne. Copies de secours (`_BAK_…`) et archives des autres personnes ignorées.
 */
export function clesArchivePersonne(cles, personneId) {
  const fin = personneId ? `__${personneId}` : '';
  const out = [];
  for (const k of Array.isArray(cles) ? cles : []) {
    if (typeof k !== 'string' || !k.startsWith(PREFIXE_ARCHIVE)) continue;
    const reste = k.slice(PREFIXE_ARCHIVE.length);
    const annee = reste.slice(0, 4);
    if (!/^\d{4}$/.test(annee) || reste.slice(4) !== fin) continue;
    out.push({ cle: k, annee: Number(annee) });
  }
  return out.sort((a, b) => b.annee - a.annee).map((x) => x.cle);
}

/**
 * Séances archivées lisibles (textes JSON bruts des clés), sans celles déjà au journal (`dejaIds`), sans
 * doublon, de la plus récente à la plus ancienne. Archive illisible : ignorée (jamais d'erreur).
 */
export function seancesArchivees(bruts, dejaIds) {
  const vus = new Set(dejaIds instanceof Set ? dejaIds : Array.isArray(dejaIds) ? dejaIds : []);
  const out = [];
  for (const brut of Array.isArray(bruts) ? bruts : []) {
    let liste = null;
    try {
      liste = typeof brut === 'string' ? JSON.parse(brut) : brut;
    } catch {
      liste = null;
    }
    if (!Array.isArray(liste)) continue;
    for (const x of liste) {
      let sc = null;
      try {
        sc = cleanSession(x);
      } catch {
        sc = null;
      }
      if (!sc || !sc.endedAt || vus.has(sc.id)) continue;
      vus.add(sc.id);
      out.push(sc);
    }
  }
  return out.sort((a, b) => b.startedAt - a.startedAt);
}
