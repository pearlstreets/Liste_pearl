// Colonne des étapes de l'écran de séance (components/menus/muscu/ColonneEtapes.js) : logique pure partagée
// par l'écran portrait et le lecteur paysage.
import { dureeLongue, texteDuree } from './muscuDuree';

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
    ? dureeLongue(but)
      ? texteDuree(t, but)
      : t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: but })
    : but === 1
      ? t('muscu.sx.col_une_rep', '1 répétition')
      : t('muscu.sx.col_n_reps', { defaultValue: '{{n}} répétitions', n: but });
  if (g.j === 0 && g.n === total) return sec && g.n === 1 ? unite : `${g.n} × ${sec ? unite : but}`;
  if (g.n === 1)
    return t('muscu.sx.col_serie_detail', { defaultValue: 'Série {{n}}/{{total}} · {{reps}}', n: g.j + 1, total, reps: unite });
  return t('muscu.sx.col_encore', { defaultValue: 'Encore {{n}} séries · {{reps}}', n: g.n, reps: unite });
}

/**
 * Carte suivante de la colonne (la grande carte grise sous la flèche) pour une étape d'etapesApres :
 * { repos: secondes } ; ou { nom, anim, detail } : nouvel exercice « 3 × 6 » (« 30 s »), sinon la série
 * qui vient « Série 2/5 · 6 répétitions ». o : { t, nom(x), sec(x), but(x, j), anim?(x) }.
 */
export function carteSuivante(etape, exercises, o) {
  if (!etape) return null;
  if (etape.type === 'repos') return etape.secondes > 0 ? { repos: etape.secondes } : null;
  if (etape.type !== 'serie') return null;
  const x = exercises && exercises[etape.i];
  if (!x || !Array.isArray(x.sets)) return null;
  const total = x.sets.length;
  const g = etape.j === 0 ? { j: 0, n: total } : { j: etape.j, n: 1 };
  return {
    nom: o.nom(x),
    anim: o.anim ? o.anim(x) || null : null,
    detail: detailGroupe(o.t, g, total, o.but(x, etape.j), !!o.sec(x)),
  };
}

/**
 * Détail court d'une ligne de la liste « À suivre » (paysage) : exercice entier « 3 × 6 » (« 30 s »), suite
 * d'un exercice « encore 2 séries » (« encore 1 série »), série isolée au milieu d'un superset « Série 2/5 ».
 */
export function detailListe(t, g, total, but, sec) {
  if (g.j === 0 && g.n === total) return detailGroupe(t, g, total, but, sec);
  if (g.n === 1 && g.j + 1 < total)
    return t('muscu.sx.col_serie_n', { defaultValue: 'Série {{n}}/{{total}}', n: g.j + 1, total });
  if (g.n === 1) return t('muscu.sx.col_encore_une', 'encore 1 série');
  return t('muscu.sx.col_encore_n', { defaultValue: 'encore {{n}} séries', n: g.n });
}

/**
 * Colonne « comme la vidéo » (demande du 16/12) à partir des étapes (etapesApres, avec en tête la série qui
 * vient pendant un repos) : suivant = la toute prochaine étape (carteSuivante), reste = la suite pour la liste
 * « À suivre » du paysage, séries d'un même exercice regroupées : { repos: secondes } ou { nom, detail }.
 */
export function colonneVideo(etapes, exercises, o) {
  const liste = (Array.isArray(etapes) ? etapes : []).filter(Boolean);
  let k = 0;
  let suivant = null;
  while (k < liste.length && !suivant) {
    suivant = carteSuivante(liste[k], exercises, o);
    k += 1;
  }
  const reste = [];
  for (const g of etapesGroupees(liste.slice(k))) {
    if (g.type === 'repos') reste.push({ repos: g.secondes });
    else {
      const x = exercises && exercises[g.i];
      if (!x || !Array.isArray(x.sets)) continue;
      reste.push({ nom: o.nom(x), detail: detailListe(o.t, g, x.sets.length, o.but(x, g.j), !!o.sec(x)) });
    }
  }
  return { suivant, reste };
}
