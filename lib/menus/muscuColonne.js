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

/**
 * Frise de la colonne (demande du 16/12) : regroupe la liste d'etapesApres (avec, en tête, la série qui vient
 * pendant un repos) en { type: 'repos', secondes } et { type: 'groupe', i, j, n } : les séries d'un même
 * exercice qui se suivent forment UN groupe (j = première série, n = nombre de séries), les repos entre elles
 * disparaissent ; seuls restent les repos entre deux groupes (ou avant le premier). Entrée intacte.
 */
export function etapesGroupees(etapes) {
  const out = [];
  let attente = 0; // repos vu depuis le dernier groupe
  for (const e of Array.isArray(etapes) ? etapes : []) {
    if (!e) continue;
    if (e.type === 'repos') {
      if (e.secondes > 0) attente = e.secondes;
      continue;
    }
    if (e.type !== 'serie') continue;
    const dernier = out[out.length - 1];
    if (dernier && dernier.type === 'groupe' && dernier.i === e.i) {
      dernier.n += 1;
      attente = 0;
      continue;
    }
    if (attente > 0) out.push({ type: 'repos', secondes: attente });
    attente = 0;
    out.push({ type: 'groupe', i: e.i, j: e.j, n: 1 });
  }
  return out;
}

/**
 * Ligne de détail d'une carte grise : nouvel exercice entier « 3 × 6 » (« 3 × 30 s », « 30 s » pour une seule
 * série en secondes), une série « Série 5/5 · 6 répétitions », plusieurs « Encore 2 séries · 6 répétitions ».
 */
export function detailGroupe(t, g, total, but, sec) {
  const unite = sec
    ? t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: but })
    : but === 1
      ? t('muscu.sx.col_une_rep', '1 répétition')
      : t('muscu.sx.col_n_reps', { defaultValue: '{{n}} répétitions', n: but });
  if (g.j === 0 && g.n === total) return sec && g.n === 1 ? unite : `${g.n} × ${sec ? unite : but}`;
  if (g.n === 1)
    return t('muscu.sx.col_serie_detail', { defaultValue: 'Série {{n}}/{{total}} · {{reps}}', n: g.j + 1, total, reps: unite });
  return t('muscu.sx.col_encore', { defaultValue: 'Encore {{n}} séries · {{reps}}', n: g.n, reps: unite });
}

/**
 * Suite de la colonne pour ColonneEtapes : { repos: secondes } ou { nom, detail } par groupe.
 * o : { t, nom(x), sec(x), but(x, j) } (x = exercice de la séance).
 */
export function suiteColonne(groupes, exercises, o) {
  const out = [];
  for (const g of groupes || []) {
    if (g.type === 'repos') out.push({ repos: g.secondes });
    else {
      const x = exercises && exercises[g.i];
      if (!x) continue;
      out.push({ nom: o.nom(x), detail: detailGroupe(o.t, g, x.sets.length, o.but(x, g.j), !!o.sec(x)) });
    }
  }
  return out;
}
