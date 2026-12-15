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
