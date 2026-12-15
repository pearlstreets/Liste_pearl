// Colonne des étapes de l'écran de séance (components/menus/muscu/ColonneEtapes.js) : logique pure partagée
// par l'écran portrait et le lecteur paysage.

/** « 3/6 » : compteur du bandeau jaune, sans dépasser le total. */
export const nSur = (n, total) => `${Math.max(0, Math.min(n || 0, total || 0))}/${total || 0}`;

/**
 * Étape qui suit la série en cours (i, j) : la série est supposée faite, pick(session) rend le curseur
 * suivant (findCursor) et restAfter(session, i, j, next) la récupération. Rend { next, repos } ; dernière
 * série de la séance : { next: null, repos: 0 }.
 */
export function etapeApres(session, cur, pick, restAfter) {
  if (!session || !cur || !Array.isArray(session.exercises) || !session.exercises[cur.i]) return { next: null, repos: 0 };
  const faite = {
    ...session,
    exercises: session.exercises.map((e, n) =>
      n === cur.i ? { ...e, sets: e.sets.map((st, m) => (m === cur.j ? { ...st, done: true } : st)) } : e
    ),
  };
  let next = null;
  try {
    next = pick(faite) || null;
  } catch {
    next = null;
  }
  if (!next) return { next: null, repos: 0 };
  return { next, repos: Math.max(0, Math.round(restAfter(faite, cur.i, cur.j, next) || 0)) };
}

/**
 * Toutes les étapes qui suivent la série en cours (i, j) jusqu'à la fin de la séance (lecteur plein écran,
 * demande du 16/12) : chaque série est supposée faite tour à tour (etapeApres). Rend une liste de
 * { type: 'repos', secondes } et { type: 'serie', i, j }, bornée à max éléments ; séance d'origine intacte.
 */
export function etapesApres(session, cur, pick, restAfter, max = 500) {
  const out = [];
  if (!session || !cur || !Array.isArray(session.exercises)) return out;
  let s = session;
  let c = cur;
  const vus = new Set();
  while (c && out.length < max) {
    const cle = `${c.i}:${c.j}`;
    if (vus.has(cle) || !s.exercises[c.i]) break; // sécurité : jamais deux fois la même série
    vus.add(cle);
    const { next, repos } = etapeApres(s, c, pick, restAfter);
    if (repos > 0) out.push({ type: 'repos', secondes: repos });
    if (!next) break;
    out.push({ type: 'serie', i: next.i, j: next.j });
    const fait = c;
    s = {
      ...s,
      exercises: s.exercises.map((e, n) =>
        n === fait.i ? { ...e, sets: e.sets.map((st, m) => (m === fait.j ? { ...st, done: true } : st)) } : e
      ),
    };
    c = next;
  }
  return out.slice(0, max);
}
