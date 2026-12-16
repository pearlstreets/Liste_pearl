// Écran de série « comme la vidéo » en mieux (demande du 16/12) : colonne des étapes à gauche de l'animation,
// portrait et paysage : carte en cours bordée de jaune (vignette jamais rognée, nom en gras, bandeau jaune
// SÉRIE / RÉPÉTITIONS ou Récupération), flèche, carte suivante grise de même forme (repos ou étape qui suit),
// paysage : « À suivre » et le reste de la séance en lignes compactes ; rythme hors de l'animation ; 13 langues.
jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  TouchableOpacity: 'TouchableOpacity',
  StyleSheet: { create: (x) => x, hairlineWidth: 0.5, absoluteFillObject: {} },
  Platform: { OS: 'ios' },
}));
jest.mock('../components/menus/muscu/kit', () => ({
  A: { bg: '#fff', ink: '#000', muted: '#555', line: '#eee', ring: '#bbb' },
  MARCHE: { accent: '#D7F25C', surAccent: '#14160A' },
  RingTimer: 'RingTimer',
}));
jest.mock('../components/menus/muscu/AnimLoop', () => ({ __esModule: true, default: 'AnimLoop', AnimPoster: 'AnimPoster' }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/marche', () => ({
  MARCHE: { accent: '#D7F25C', surAccent: '#14160A' },
  ESPACE: { xs: 4, s: 8, m: 16, l: 24 },
}));
jest.mock('../components/menus/muscu/BoutonSon', () => ({ __esModule: true, default: 'BoutonSon' }));
jest.mock('../components/menus/muscu/BoutonVideo', () => ({ __esModule: true, default: 'BoutonVideo' }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f(), selonMode: (a) => a }));

const fs = require('fs');
const path = require('path');
const React = require('react');
const { ColonneEtapesVue, ResteRepos, tient } = require('../components/menus/muscu/ColonneEtapes');
const ChronoMod = require('../components/menus/muscu/ChronoRepos');
const LecteurMod = require('../components/menus/muscu/LecteurPortrait');
const {
  etapeApres,
  etapesApres,
  etapesGroupees,
  detailGroupe,
  detailListe,
  carteSuivante,
  colonneVideo,
  nSur,
} = require('../lib/menus/muscuColonne');
const { findCursor, restAfter } = require('../lib/menus/muscuSeance');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const t = (k, o) => {
  const d = typeof o === 'string' ? o : (o && o.defaultValue) || k;
  return o && typeof o === 'object' ? d.replace(/\{\{(\w+)\}\}/g, (_, v) => String(o[v])) : d;
};

/** Éléments de l'arbre rendu (sans entrer dans les composants enfants). */
function elements(node, out = []) {
  if (node == null || typeof node === 'boolean') return out;
  if (Array.isArray(node)) {
    node.forEach((n) => elements(n, out));
    return out;
  }
  if (typeof node !== 'object') return out;
  out.push(node);
  elements(node.props && node.props.children, out);
  return out;
}
const textes = (arbre) =>
  elements(arbre)
    .filter((e) => e.type === 'Text')
    .map((e) => [].concat(e.props.children).join(''));
const de = (arbre, type) => elements(arbre).filter((e) => e.type === type);

const ANIM = { id: 'pompes', poster: 1, count: 10 };
const base = {
  t,
  largeur: 150,
  nom: 'Pompes',
  serie: { label: 'Série', valeur: '1/2' },
  reps: { label: 'Répétitions', court: 'Rép.', valeur: '3/6' },
};
const flat = (e) => Object.assign({}, ...[].concat(e.props.style).filter(Boolean));
const parLabel = (arbre, l) => elements(arbre).find((e) => e.props && e.props.accessibilityLabel === l);

describe('colonne comme la vidéo', () => {
  test('carte en cours : bordure jaune arrondie, vignette entière, nom en gras, bandeau Série | Répétitions', () => {
    const arbre = ColonneEtapesVue({ ...base, anim: ANIM, largeur: 260, suivant: { repos: 150 } });
    const tx = textes(arbre);
    expect(tx.slice(0, 5)).toEqual(['Pompes', 'Série', '1/2', 'Répétitions', '3/6']);
    const carte = elements(arbre).find((e) => e.props && e.props.style && flat(e).borderColor === '#D7F25C');
    expect(flat(carte).borderWidth).toBe(2);
    expect(flat(carte).borderRadius).toBeGreaterThanOrEqual(12);
    const poster = de(arbre, 'AnimPoster')[0];
    expect(poster.props.anim).toBe(ANIM);
    expect(poster.props.resizeMode).toBe('contain');
    const nom = de(arbre, 'Text')[0];
    expect(nom.props.numberOfLines).toBe(2);
    expect(flat(nom).fontWeight).toBe('800');
    expect(elements(arbre).some((e) => e.props && e.props.style && flat(e).borderLeftColor === '#D7F25C')).toBe(true);
    const valeur = de(arbre, 'Text').find((e) => [].concat(e.props.children).join('') === '1/2');
    expect(flat(valeur).fontSize).toBeGreaterThanOrEqual(22);
    expect(arbre.props.pointerEvents).toBe('none');
  });

  test('tailles ≥ 12 pt, espacements multiples de 4', () => {
    const arbre = ColonneEtapesVue({ ...base, anim: ANIM, suivant: { nom: 'Dips', detail: '3 × 8', anim: ANIM } });
    for (const e of de(arbre, 'Text')) expect(flat(e).fontSize).toBeGreaterThanOrEqual(12);
    for (const e of elements(arbre).filter((x) => x.props && x.props.style)) {
      const st = flat(e);
      for (const k of ['padding', 'paddingVertical', 'paddingHorizontal', 'paddingLeft', 'marginTop', 'marginBottom'])
        if (st.position !== 'absolute' && typeof st[k] === 'number') expect(st[k] % 4).toBe(0);
    }
  });

  test('colonne étroite (iPhone SE, 132 pt) : libellé court des répétitions ; large : libellé complet', () => {
    expect(textes(ColonneEtapesVue({ ...base, largeur: 132 }))).toContain('Rép.');
    expect(textes(ColonneEtapesVue({ ...base, largeur: 260 }))).toContain('Répétitions');
    expect(tient('Série', 50)).toBe(true);
    expect(tient('Répétitions', 56)).toBe(false);
  });

  test('carte suivante = repos : chrono, « Temps de récupération », « 150 s » en gros, même forme grise', () => {
    const arbre = ColonneEtapesVue({ ...base, anim: ANIM, suivant: { repos: 150 } });
    expect(textes(arbre).slice(5)).toEqual(['Temps de récupération', '150 s']);
    expect(de(arbre, ChronoMod.ChronoDessin)).toHaveLength(1);
    const carte = parLabel(arbre, 'Temps de récupération, 150 secondes');
    expect(flat(carte).backgroundColor).toBe('#F0F1EF');
    expect(flat(carte).borderRadius).toBe(12);
    const gros = de(arbre, 'Text').find((e) => [].concat(e.props.children).join('') === '150 s');
    expect(flat(gros).fontSize).toBeGreaterThanOrEqual(22);
    expect(de(arbre, 'ScrollView')).toHaveLength(0);
  });

  test('carte suivante = exercice : vignette entière, nom en gras, « 3 × 8 » ; dernière série : rien après', () => {
    const arbre = ColonneEtapesVue({ ...base, anim: ANIM, suivant: { nom: 'Dips', detail: '3 × 8', anim: ANIM } });
    expect(textes(arbre).slice(5)).toEqual(['Dips', '3 × 8']);
    expect(de(arbre, 'AnimPoster').map((e) => e.props.resizeMode)).toEqual(['contain', 'contain']);
    expect(parLabel(arbre, 'Dips, 3 × 8')).toBeTruthy();
    const fin = ColonneEtapesVue({ ...base, suivant: null });
    expect(textes(fin)).toEqual(['Pompes', 'Série', '1/2', 'Rép.', '3/6']);
  });

  test('repos : bandeau « Récupération » et secondes restantes ; carte suivante = la série qui vient', () => {
    const repos = { end: Date.now() + 90000, total: 90 };
    const arbre = ColonneEtapesVue({
      ...base,
      anim: ANIM,
      repos,
      suivant: { nom: 'Pompes', detail: 'Série 2/2 · 10 répétitions', anim: ANIM },
    });
    const tx = textes(arbre);
    expect(tx).toEqual(['Récupération', 'Pompes', 'Série 2/2 · 10 répétitions']);
    const reste = de(arbre, ResteRepos);
    expect(reste).toHaveLength(1);
    expect(reste[0].props.end).toBe(repos.end);
    expect(flat(reste[0]).fontSize).toBeGreaterThanOrEqual(22);
    expect(tx).not.toContain('Répétitions');
    expect(de(arbre, ChronoMod.default)).toHaveLength(0);
  });

  test('pause : chiffre des répétitions estompé', () => {
    const val = (p) =>
      de(ColonneEtapesVue({ ...base, enPause: p }), 'Text').find((e) => [].concat(e.props.children).join('') === '3/6');
    expect(flat(val(true)).opacity).toBe(0.6);
    expect(flat(val(false)).opacity).toBeUndefined();
  });

  test('« 1 seconde » au singulier, secondes restantes jamais négatives', () => {
    expect(ChronoMod.secondesTexte(t, 1)).toBe('1 seconde');
    expect(ChronoMod.secondesTexte(t, 45)).toBe('45 secondes');
    expect(ChronoMod.secondesRestantes(1000, 5000)).toBe(0);
    expect(ChronoMod.secondesRestantes(10500, 1000)).toBe(10);
  });
});

describe('étape suivante (logique pure)', () => {
  const seance = (rest = 75) => ({
    exercises: [
      { exId: 'a', rest, sets: [{ reps: 10, done: false }, { reps: 10, done: false }] },
      { exId: 'b', rest: 60, sets: [{ reps: 8, done: false }] },
    ],
  });
  const pick = (a) => findCursor(a);
  test('série suivante du même exercice : repos de l’exercice', () => {
    expect(etapeApres(seance(), { i: 0, j: 0 }, pick, restAfter)).toEqual({ next: { i: 0, j: 1 }, repos: 75 });
  });
  test('dernière série de la séance : rien après', () => {
    const s = seance();
    s.exercises[0].sets.forEach((x) => (x.done = true));
    expect(etapeApres(s, { i: 1, j: 0 }, pick, restAfter)).toEqual({ next: null, repos: 0 });
  });
  test('la séance d’origine n’est pas modifiée', () => {
    const s = seance();
    etapeApres(s, { i: 0, j: 0 }, pick, restAfter);
    expect(s.exercises[0].sets[0].done).toBe(false);
  });
  test('etapesApres : toutes les étapes jusqu’à la fin (repos, série, exercice suivant), séance intacte', () => {
    const s = seance();
    expect(etapesApres(s, { i: 0, j: 0 }, pick, restAfter)).toEqual([
      { type: 'repos', secondes: 75 },
      { type: 'serie', i: 0, j: 1 },
      { type: 'repos', secondes: restAfter(s, 0, 1, { i: 1, j: 0 }) },
      { type: 'serie', i: 1, j: 0 },
    ].filter((e) => e.type !== 'repos' || e.secondes > 0));
    expect(s.exercises[0].sets[0].done).toBe(false);
    expect(s.exercises[0].sets[1].done).toBe(false);
  });
  test('etapesApres : dernière série = liste vide, borne max, entrées invalides', () => {
    const s = seance();
    s.exercises[0].sets.forEach((x) => (x.done = true));
    expect(etapesApres(s, { i: 1, j: 0 }, pick, restAfter)).toEqual([]);
    expect(etapesApres(seance(), { i: 0, j: 0 }, pick, restAfter, 2)).toHaveLength(2);
    expect(etapesApres(null, { i: 0, j: 0 }, pick, restAfter)).toEqual([]);
    expect(etapesApres(seance(), null, pick, restAfter)).toEqual([]);
  });
  test('etapesApres : un pick qui ne progresse pas ne boucle jamais', () => {
    expect(etapesApres(seance(), { i: 0, j: 0 }, () => ({ i: 0, j: 0 }), restAfter).length).toBeLessThan(5);
  });
  test('etapesGroupees : séries d’un même exercice en une carte, repos entre deux cartes seulement', () => {
    const e = [
      { type: 'repos', secondes: 150 },
      { type: 'serie', i: 1, j: 3 },
      { type: 'repos', secondes: 150 },
      { type: 'serie', i: 1, j: 4 },
      { type: 'repos', secondes: 90 },
      { type: 'serie', i: 2, j: 0 },
      { type: 'repos', secondes: 90 },
      { type: 'serie', i: 2, j: 1 },
      { type: 'serie', i: 3, j: 0 },
    ];
    const copie = JSON.stringify(e);
    expect(etapesGroupees(e)).toEqual([
      { type: 'repos', secondes: 150 },
      { type: 'groupe', i: 1, j: 3, n: 2 },
      { type: 'repos', secondes: 90 },
      { type: 'groupe', i: 2, j: 0, n: 2 },
      { type: 'groupe', i: 3, j: 0, n: 1 },
    ]);
    expect(JSON.stringify(e)).toBe(copie);
    expect(etapesGroupees(null)).toEqual([]);
    // superset A1 B1 A2 B2 : une carte par série, rien n'est fusionné à tort
    const ss = [
      { type: 'serie', i: 0, j: 1 },
      { type: 'serie', i: 1, j: 1 },
      { type: 'repos', secondes: 60 },
      { type: 'serie', i: 0, j: 2 },
    ];
    expect(etapesGroupees(ss).map((g) => g.type === 'groupe' && g.i)).toEqual([0, 1, false, 0]);
  });
  test('detailGroupe : « 3 × 6 », « 30 s », « Série 5/5 · 6 répétitions », « Encore 2 séries · … »', () => {
    expect(detailGroupe(t, { j: 0, n: 3 }, 3, 6, false)).toBe('3 × 6');
    expect(detailGroupe(t, { j: 0, n: 3 }, 3, 30, true)).toBe('3 × 30 s');
    expect(detailGroupe(t, { j: 0, n: 1 }, 1, 30, true)).toBe('30 s');
    expect(detailGroupe(t, { j: 4, n: 1 }, 5, 6, false)).toBe('Série 5/5 · 6 répétitions');
    expect(detailGroupe(t, { j: 4, n: 1 }, 5, 1, false)).toBe('Série 5/5 · 1 répétition');
    expect(detailGroupe(t, { j: 3, n: 2 }, 5, 6, false)).toBe('Encore 2 séries · 6 répétitions');
  });
  test('carteSuivante : repos, nouvel exercice « 3 × 6 », série qui vient « Série 2/5 · 6 répétitions »', () => {
    const exs = [
      { exId: 'rowing', sets: [1, 2, 3, 4, 5].map(() => ({ reps: 6 })) },
      { exId: 'planche', sets: [{ reps: 30 }] },
    ];
    const o = { t, nom: (x) => x.exId, anim: (x) => ({ id: x.exId }), sec: (x) => x.exId === 'planche', but: (x, j) => x.sets[j].reps };
    expect(carteSuivante({ type: 'repos', secondes: 150 }, exs, o)).toEqual({ repos: 150 });
    expect(carteSuivante({ type: 'repos', secondes: 0 }, exs, o)).toBeNull();
    expect(carteSuivante({ type: 'serie', i: 0, j: 0 }, exs, o)).toEqual({ nom: 'rowing', anim: { id: 'rowing' }, detail: '5 × 6' });
    expect(carteSuivante({ type: 'serie', i: 0, j: 1 }, exs, o).detail).toBe('Série 2/5 · 6 répétitions');
    expect(carteSuivante({ type: 'serie', i: 1, j: 0 }, exs, o).detail).toBe('30 s');
    expect(carteSuivante({ type: 'serie', i: 9, j: 0 }, exs, o)).toBeNull();
    expect(carteSuivante(null, exs, o)).toBeNull();
  });
  test('detailListe : « 3 × 6 », « encore 1 série », « encore 2 séries », « Série 2/5 » au milieu', () => {
    expect(detailListe(t, { j: 0, n: 3 }, 3, 6, false)).toBe('3 × 6');
    expect(detailListe(t, { j: 4, n: 1 }, 5, 6, false)).toBe('encore 1 série');
    expect(detailListe(t, { j: 3, n: 2 }, 5, 6, false)).toBe('encore 2 séries');
    expect(detailListe(t, { j: 1, n: 1 }, 5, 6, false)).toBe('Série 2/5');
  });
  test('colonneVideo : la toute prochaine étape en carte, le reste regroupé pour « À suivre »', () => {
    const s = {
      exercises: [
        { exId: 'rowing', rest: 150, sets: [1, 2, 3, 4, 5].map(() => ({ reps: 6, done: false })) },
        { exId: 'pike', rest: 150, sets: [1, 2, 3].map(() => ({ reps: 6, done: false })) },
      ],
    };
    [0, 1, 2].forEach((j) => (s.exercises[0].sets[j].done = true));
    const o = { t, nom: (x) => x.exId, sec: () => false, but: (x, j) => x.sets[j].reps };
    // en série (4/5) : carte = repos, puis « rowing · encore 1 série », repos, « pike · 3 × 6 »
    const enSerie = colonneVideo(etapesApres(s, { i: 0, j: 3 }, pick, restAfter), s.exercises, o);
    expect(enSerie.suivant).toEqual({ repos: 150 });
    expect(enSerie.reste[0]).toEqual({ nom: 'rowing', detail: 'encore 1 série' });
    expect(enSerie.reste.find((e) => e.nom === 'pike')).toEqual({ nom: 'pike', detail: '3 × 6' });
    expect(enSerie.reste.filter((e) => e.nom)).toHaveLength(2);
    // pendant le repos : la série qui vient en carte
    const auRepos = colonneVideo(
      [{ type: 'serie', i: 0, j: 3 }, ...etapesApres(s, { i: 0, j: 3 }, pick, restAfter)],
      s.exercises,
      o
    );
    expect(auRepos.suivant).toEqual({ nom: 'rowing', anim: null, detail: 'Série 4/5 · 6 répétitions' });
    expect(auRepos.reste[0]).toEqual({ repos: 150 });
    expect(colonneVideo([], s.exercises, o)).toEqual({ suivant: null, reste: [] });
    expect(colonneVideo(null, s.exercises, o)).toEqual({ suivant: null, reste: [] });
  });
  test('nSur borne le compteur', () => {
    expect(nSur(0, 6)).toBe('0/6');
    expect(nSur(9, 6)).toBe('6/6');
  });
});

describe('paysage : « À suivre » sous les deux cartes', () => {
  const reste = [
    { nom: 'Rowing inversé', detail: 'encore 1 série' },
    { repos: 90 },
    { nom: 'Dips', detail: '3 × 8' },
  ];
  test('lignes compactes : icône haltère, nom en gras + détail ; repos en petite ligne ; la colonne défile', () => {
    const arbre = ColonneEtapesVue({ ...base, anim: ANIM, suivant: { repos: 150 }, reste });
    expect(arbre.type).toBe('ScrollView');
    expect(textes(arbre)).toContain('À suivre');
    expect(de(arbre, 'Ionicons').map((e) => e.props.name)).toEqual(['barbell-outline', 'timer-outline', 'barbell-outline']);
    expect(parLabel(arbre, 'Rowing inversé, encore 1 série')).toBeTruthy();
    expect(parLabel(arbre, 'Temps de récupération, 90 secondes')).toBeTruthy();
    expect(textes(arbre)).toContain('Récupération · 90 s');
    const etiq = de(arbre, 'Text').find((e) => [].concat(e.props.children).join('') === 'À suivre');
    expect(flat(etiq).textTransform).toBe('uppercase');
    // la pointe du triangle n'est pas rognée par la liste
    expect(flat(arbre).width).toBeGreaterThan(base.largeur);
  });
  test('reste vide : pas d’étiquette ; portrait (pas de reste) : jamais de liste', () => {
    expect(textes(ColonneEtapesVue({ ...base, suivant: { repos: 90 }, reste: [] }))).not.toContain('À suivre');
    const por = ColonneEtapesVue({ ...base, suivant: { repos: 90 } });
    expect(por.type).toBe('View');
    expect(de(por, 'ScrollView')).toHaveLength(0);
    expect(por.props.pointerEvents).toBe('none');
  });
});

describe('écrans câblés (demande du 16/12)', () => {
  const por = lire('components/menus/muscu/WorkoutScreen.js');
  const pay = lire('components/menus/muscu/PlayerLandscape.js');
  test('portrait style lecteur vidéo (design 3, 16/12) : plus de colonne, image pleine largeur, lecteur dessous', () => {
    expect(por).not.toContain('<ColonneEtapes');
    expect(por).not.toContain('largeurEcran - 2 * TAILLES.marge) * 0.38');
    expect(por).toContain('<View style={[s.ecran, { backgroundColor: rest ? FOND_REPOS() : FOND_ANIM }]}>');
    expect(por).toContain('aspectRatio: 16 / 9,');
    expect(por).toContain('<LecteurPortrait');
    expect(por).toContain('{`${t(\'muscu.av_wk_p_then\')}${deuxPoints(lang)}${ensuiteLect}`}');
    // Deux-points selon la langue : « Ensuite : » en français, « Next: » ailleurs, « 次は： » en japonais.
    expect(por).toContain("if (l.startsWith('fr')) return ' : ';");
    expect(por).toContain("return /^(ja|zh)/.test(l) ? '：' : ': ';");
    // Unité des secondes traduite (秒, ث, с…), plus de « s » fixe.
    expect(por).not.toContain('repTarget)} s / ${repTarget} s');
    expect(por).toContain('nom={exName(cx.exId)}');
    expect(por).not.toContain('s.sousTitre');
    expect(por).toContain('sansChrono={!!cursor}');
    expect(por).toContain('...etapesApres(active, cursor, pickCol, restAfter, 2)');
    expect(por).toContain(': { repos: wCount + 1 < wSets.length ? 45 : 60 }');
    // l'image (ou le chrono) d'abord, puis le lecteur, puis « Plein écran »
    const ecran = por.indexOf('<View style={[s.ecran,');
    expect(por.indexOf('<ChronoRepos', ecran)).toBeGreaterThan(ecran);
    expect(por.indexOf('<AnimLoop', ecran)).toBeGreaterThan(ecran);
    const lect = por.indexOf('<LecteurPortrait', ecran);
    expect(lect).toBeGreaterThan(por.indexOf('<AnimLoop', ecran));
    expect(por.indexOf('<View style={s.labelRow}>', lect)).toBeGreaterThan(lect);
  });
  test('paysage : vignettes, carte suivante et « À suivre », alignée sur le haut de l’animation', () => {
    expect(pay).toContain('anim={animationSource}');
    expect(pay).toContain('nom={exName(x.exId)}');
    expect(pay).toContain('suivant={colonne.suivant}');
    expect(pay).toContain('reste={colonne.reste}');
    expect(pay).toContain('const colonne = colonneVideo(etapes, exs, {');
    expect(pay).toContain('paddingTop: Math.max(0, hautTitre - (prenom ? 20 : 0))');
    expect(pay).toContain('setHautTitre(Math.round(l.y));');
    expect(pay).toContain('setStageDim({ w: Math.round(l.width), h: Math.round(l.height) });');
    expect(pay).not.toContain('s.sousTitre');
    expect(pay).toContain('t(\'muscu.av_wk_p_ex\', { n: cur.i + 1, total: exs.length })');
    expect(pay).toContain('valeur: `${Math.max(0, Math.min(count, target))} s / ${target} s`,');
    expect(pay).toContain('enPause={paused}');
    expect(pay).toContain("repos={phase === 'rest' ? rest : null}");
    expect(pay).toContain('<ChronoRepos rest={rest} size={chronoGrand} texte t={t} />');
    for (const f of ['onPress={skipRest}', 'onPress={addRest}', 'onPress={complete}']) expect(pay).toContain(f);
  });
  test('paysage : le Rythme n’est plus sur l’image, sous l’animation sur une ligne, toujours là en série', () => {
    const stage = pay.indexOf('<View style={s.stage}');
    const finStage = pay.indexOf('<BoutonSon t={t} style={[s.sonStage, coinsImage.droite]} />', stage);
    expect(finStage).toBeGreaterThan(stage);
    const tempo = pay.indexOf('<TempoControl value={tempo} onChange={changeTempo} style={s.tempoLigne} />');
    expect(tempo).toBeGreaterThan(finStage);
    expect(tempo).toBeLessThan(pay.indexOf('<ProgressSegments'));
    expect(pay).not.toContain('tempoStage');
    expect(pay).toContain("tempoLigne: { alignSelf: 'center', marginBottom: ESPACE.s }");
    expect(pay.match(/<TempoControl /g)).toHaveLength(1);
  });
  test('bouton son petit, dans le coin de l’animation (portrait et paysage), une seule fois', () => {
    expect(pay.match(/<BoutonSon /g)).toHaveLength(1);
    expect(pay).toContain("sonStage: { position: 'absolute', right: 8, bottom: 8 }");
    expect(pay).not.toContain('SoundPills');
    // portrait : le son est en bas à droite de l'image (demande du 16/12), plus dans la rangée du lecteur
    expect(por.match(/<BoutonSon /g)).toHaveLength(1);
    expect(por).toContain('<BoutonSon t={t} size={34} style={s.sonEcran} />');
    expect(por).toContain("sonEcran: { position: 'absolute', right: 8, bottom: 8 }");
    expect(por).not.toContain('coinsScene');
    expect(lire('components/menus/muscu/LecteurPortrait.js')).not.toContain('<BoutonSon');
    const entete = por.slice(por.indexOf('style={s.header}'), por.indexOf('{prenom ? ('));
    expect(entete).not.toContain('<BoutonSon');
  });
  test('vignette jamais rognée : AnimPoster accepte resizeMode', () => {
    expect(lire('components/menus/muscu/AnimLoop.js')).toContain("resizeMode = 'cover'");
    expect(lire('components/menus/muscu/ColonneEtapes.js').match(/resizeMode="contain"/g)).toHaveLength(2);
  });
});

describe('traductions des 13 langues', () => {
  const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
  const CLES = [
    'col_serie', 'col_reps', 'col_duree', 'col_recup', 'col_secondes', 'col_seconde', 'col_echauffement', 'col_repos',
    'col_recuperation', 'col_s', 'col_une_rep', 'col_n_reps', 'col_serie_detail', 'col_encore', 'col_reps_court',
    'col_echauffement_court', 'col_duree_court', 'col_a_suivre', 'col_serie_n', 'col_encore_une', 'col_encore_n',
  ];
  test.each(LANGS)('%s : clés présentes, {{n}} gardé', (l) => {
    const sx = JSON.parse(lire(`locales/${l}.json`)).menus.muscu.sx;
    for (const k of CLES) {
      expect(typeof sx[k]).toBe('string');
      expect(sx[k].trim().length).toBeGreaterThan(0);
    }
    expect(sx.col_secondes).toContain('{{n}}');
    expect(sx.col_seconde).toContain('{{n}}');
    expect(sx.col_repos).toContain('{{n}}');
    for (const k of ['col_s', 'col_n_reps']) expect(sx[k]).toContain('{{n}}');
    for (const v of ['{{n}}', '{{total}}', '{{reps}}']) expect(sx.col_serie_detail).toContain(v);
    for (const v of ['{{n}}', '{{reps}}']) expect(sx.col_encore).toContain(v);
    for (const v of ['{{n}}', '{{total}}']) expect(sx.col_serie_n).toContain(v);
    expect(sx.col_encore_n).toContain('{{n}}');
    expect(sx.col_maintenant).toBeUndefined();
    expect(sx.col_ensuite).toBeUndefined();
  });
});

describe('portrait style lecteur vidéo (design 3, demande du 16/12)', () => {
  const Lecteur = LecteurMod.default;
  const { partSerie, partRepos } = LecteurMod;
  const props = {
    t,
    etat: 'commencer',
    onPlay: jest.fn(),
    onPrev: jest.fn(),
    onNext: jest.fn(),
    nom: 'Pompes',
    ligne: 'Série 1 sur 2 · 6 répétitions',
  };
  test('barre : répétitions faites sur la cible, repos écoulé (figé en pause), bornée', () => {
    expect(partSerie(3, 6)).toBe(0.5);
    expect(partSerie(9, 6)).toBe(1);
    expect(partSerie(2, 0)).toBe(0);
    expect(partRepos({ end: 60000, total: 90 }, 0)).toBeCloseTo(1 / 3);
    expect(partRepos({ end: 0, total: 90, gel: 45000 }, 123456)).toBeCloseTo(0.5);
    expect(partRepos({ end: 10, total: 90 }, 999999)).toBe(1);
    expect(partRepos(null, 0)).toBe(0);
  });
  test('rangée ⏮ ▶ ⏭, zones de 44 pt, libellés lus ; ⏮ grisé au premier', () => {
    const arbre = Lecteur({ ...props, prevOff: true });
    const els = elements(arbre);
    const ordre = els.map((e) => (typeof e.type === 'string' ? e.type : e.type.name)).filter((n) => ['Touche', 'BoutonVideo', 'BoutonSon'].includes(n));
    expect(ordre).toEqual(['Touche', 'BoutonVideo', 'Touche']);
    const [prev, , next] = els.filter((e) => ['Touche', 'BoutonVideo'].includes(typeof e.type === 'string' ? e.type : e.type.name));
    expect(prev.props.label).toBe('muscu.wk_col_prev');
    expect(prev.props.off).toBe(true);
    expect(prev.props.icone).toBe('play-skip-back');
    expect(next.props.label).toBe('muscu.av_wk_p_next');
    expect(next.props.icone).toBe('play-skip-forward');
    const play = els.find((e) => e.type === 'BoutonVideo');
    expect(play.props.size).toBeGreaterThanOrEqual(44);
    expect(play.props.onPress).toBe(props.onPlay);
    // au repos, ⏭ passe le repos
    const repos = elements(Lecteur({ ...props, auRepos: true }));
    expect(repos.filter((e) => e.type && e.type.name === 'Touche')[1].props.label).toBe('muscu.wk_rest_skip');
    expect(lire('components/menus/muscu/LecteurPortrait.js')).toContain('width: TOUCHE, height: TOUCHE');
  });
  test('rangement clair (16/12) : nom puis ligne « Série · cible » au-dessus des boutons, plus de cartes', () => {
    const tx = textes(Lecteur(props));
    expect(tx).toContain('Pompes');
    expect(tx).toContain('Série 1 sur 2 · 6 répétitions');
    expect(tx).not.toContain('muscu.av_wk_p_then');
    const src = lire('components/menus/muscu/LecteurPortrait.js');
    expect(src.indexOf('{ligne}')).toBeLessThan(src.indexOf('<View style={s.commandes}>'));
    expect(src).not.toContain('carteJaune');
  });
  test('câblage portrait : même logique Commencer / Pause, ⏭ = passer, au repos passer le repos', () => {
    const por = lire('components/menus/muscu/WorkoutScreen.js');
    expect(por).toContain('etat={etatVideo}');
    expect(por).toContain('onPlay={onBoutonVideo}');
    expect(por).toContain('onNext={rest ? restStop : () => skipEx(cursor.i)}');
    expect(por).toContain('onPrev={() => prevEx >= 0 && jumpTo(prevEx)}');
    expect(por).toContain('prevOff={prevEx < 0}');
    expect(por).toContain('part={clockOn ? partSerie(repCount, repTarget) : 0}');
    expect(por).toContain('repos={rest ? { end: rest.end, total: rest.total, gel: rest.gel } : null}');
  });
});
