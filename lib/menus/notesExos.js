// Notes personnelles des exercices (« siège cran 4 »), sauvegardées sur le compte :
// { <personne ou 'moi'>: { <exercice>: { t: texte, u: date } } }. Texte vide = note retirée (gardée
// pour qu'un autre téléphone ne la ramène pas). Module pur, jamais d'exception.
import { estObjet } from './util';
import { NOTE_MAX } from './muscuSeanceReglages';

const PAR_PERSONNE = 200;
const INTERDITES = ['__proto__', 'constructor', 'prototype'];
const quiDe = (pid) => (pid ? String(pid).slice(0, 40) : 'moi');

/** Table assainie : au plus 200 notes par personne, les plus récentes. */
export function cleanNotesExos(v) {
  const out = {};
  if (!estObjet(v)) return out;
  for (const [qui, table] of Object.entries(v)) {
    if (!qui || INTERDITES.includes(qui) || !estObjet(table)) continue;
    const lignes = Object.entries(table)
      .filter(([k, e]) => k && !INTERDITES.includes(k) && estObjet(e) && typeof e.t === 'string')
      .map(([k, e]) => [
        k.slice(0, 60),
        { t: e.t.slice(0, NOTE_MAX), u: Math.max(0, Number(e.u) || 0) },
      ]);
    if (!lignes.length) continue;
    lignes.sort((a, b) => b[1].u - a[1].u);
    out[qui] = Object.fromEntries(lignes.slice(0, PAR_PERSONNE));
  }
  return out;
}

/** Deux versions réunies : pour chaque exercice, la note la plus récente gagne. */
export function unirNotesExos(ancien, recent) {
  const a = cleanNotesExos(ancien);
  const b = cleanNotesExos(recent);
  const out = { ...a };
  for (const [qui, table] of Object.entries(b)) {
    const t = { ...(a[qui] || {}) };
    for (const [k, e] of Object.entries(table)) if (!t[k] || e.u >= t[k].u) t[k] = e;
    out[qui] = t;
  }
  return cleanNotesExos(out);
}

/** Note d'un exercice écrite ou retirée (texte vide). */
export function poserNoteExo(v, pid, exId, texte, u = Date.now()) {
  const base = cleanNotesExos(v);
  if (!exId) return base;
  const qui = quiDe(pid);
  const t = typeof texte === 'string' && texte.trim() ? texte.slice(0, NOTE_MAX) : '';
  return cleanNotesExos({
    ...base,
    [qui]: { ...(base[qui] || {}), [String(exId).slice(0, 60)]: { t, u } },
  });
}

/** Notes affichées d'une personne : celles du compte, puis celles de ce téléphone qu'il ne connaît pas. */
export function notesDe(v, pid, locales) {
  const table = cleanNotesExos(v)[quiDe(pid)] || {};
  const out = { ...(estObjet(locales) ? locales : {}) };
  for (const [k, e] of Object.entries(table)) {
    if (e.t) out[k] = e.t;
    else delete out[k];
  }
  return out;
}

/** Notes de ce téléphone pas encore connues du compte, ajoutées à la table (date 1 : la plus ancienne). */
export function reprendreLocales(v, pid, locales) {
  const base = cleanNotesExos(v);
  const table = base[quiDe(pid)] || {};
  const manque = Object.entries(estObjet(locales) ? locales : {}).filter(
    ([k, t]) => !table[k] && typeof t === 'string' && t.trim()
  );
  if (!manque.length) return v;
  const plus = Object.fromEntries(manque.map(([k, t]) => [k, { t, u: 1 }]));
  return cleanNotesExos({ ...base, [quiDe(pid)]: { ...plus, ...table } });
}

/** Table sans les notes d'une personne. */
export function sansPersonne(v, pid) {
  const out = { ...cleanNotesExos(v) };
  delete out[quiDe(pid)];
  return out;
}
