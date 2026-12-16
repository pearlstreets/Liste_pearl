// Écran de série façon vidéo (demande du 16/12) : colonne des étapes à gauche de l'animation, portrait et
// paysage, en frise d'étapes : « MAINTENANT » et carte jaune pleine (nom, gros chiffres SÉRIE / RÉPÉTITIONS,
// ou Récupération et temps restant), « ENSUITE » et cartes grises de même forme (nom + détail), séries d'un
// même exercice regroupées, repos en petite ligne ; logique pure ; câblage des deux écrans ; 13 langues.
jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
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
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f(), selonMode: (a) => a }));

const fs = require('fs');
const path = require('path');
const React = require('react');
const { ColonneEtapesVue, ResteRepos, tient } = require('../components/menus/muscu/ColonneEtapes');
const ChronoMod = require('../components/menus/muscu/ChronoRepos');
const { etapeApres, etapesApres, etapesGroupees, detailGroupe, suiteColonne, nSur } = require('../lib/menus/muscuColonne');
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
const suite = [
  { repos: 90 },
  { nom: 'Pompes', detail: 'Série 2/2 · 10 répétitions' },
  { repos: 120 },
  { nom: 'Dips', detail: '3 × 8' },
];

describe('colonne en frise d’étapes', () => {
  test('MAINTENANT puis carte jaune pleine : nom en gras, deux gros chiffres et leur libellé dessous, aucune image', () => {
    const arbre = ColonneEtapesVue({ ...base, largeur: 260, suite });
    const tx = textes(arbre);
    expect(tx.slice(0, 6)).toEqual(['Maintenant', 'Pompes', '1/2', 'Série', '3/6', 'Répétitions']);
    const nom = de(arbre, 'Text')[1];
    expect(nom.props.numberOfLines).toBe(2);
    expect(flat(nom).fontWeight).toBe('800');
    expect(flat(nom).textAlign).toBe('left');
    const carte = elements(arbre).find((e) => e.props && e.props.style && flat(e).backgroundColor === '#D7F25C');
    expect(flat(carte).borderRadius).toBeGreaterThanOrEqual(14);
    expect(flat(carte).shadowOpacity).toBeGreaterThan(0);
    expect(elements(arbre).some((e) => e.props && e.props.style && flat(e).borderLeftColor === '#D7F25C')).toBe(true);
    expect(de(arbre, 'AnimPoster')).toHaveLength(0);
    expect(arbre.props.pointerEvents).toBe('none');
  });

  test('tailles ≥ 13 pt, espacements multiples de 4, étiquettes en capitales', () => {
    const arbre = ColonneEtapesVue({ ...base, suite });
    for (const e of de(arbre, 'Text')) expect(flat(e).fontSize).toBeGreaterThanOrEqual(13);
    for (const e of elements(arbre).filter((x) => x.props && x.props.style)) {
      const st = flat(e);
      for (const k of ['padding', 'paddingVertical', 'paddingHorizontal', 'paddingLeft', 'marginTop', 'marginBottom'])
        if (st.position !== 'absolute' && typeof st[k] === 'number') expect(st[k] % 4).toBe(0); // hors triangle
    }
    const etiq = de(arbre, 'Text').filter((e) => ['Maintenant', 'Ensuite'].includes([].concat(e.props.children).join('')));
    expect(etiq).toHaveLength(2);
    etiq.forEach((e) => expect(flat(e).textTransform).toBe('uppercase'));
  });

  test('colonne étroite (iPhone SE) : libellé court des répétitions ; large : libellé complet', () => {
    expect(textes(ColonneEtapesVue({ ...base, largeur: 124 }))).toContain('Rép.');
    expect(textes(ColonneEtapesVue({ ...base, largeur: 260 }))).toContain('Répétitions');
    expect(tient('Série', 50)).toBe(true);
    expect(tient('Répétitions', 46)).toBe(false);
  });

  test('portrait : le repos en petite ligne (chrono, « 90 s »), ENSUITE, UNE carte grise nom + détail', () => {
    const arbre = ColonneEtapesVue({ ...base, suite });
    const tx = textes(arbre);
    expect(tx.slice(6)).toEqual(['90 s', 'Ensuite', 'Pompes', 'Série 2/2 · 10 répétitions']);
    expect(de(arbre, 'Ionicons').map((e) => e.props.name)).toEqual(['timer-outline']);
    const ligne = elements(arbre).find((e) => e.props && e.props.accessibilityLabel === 'Temps de récupération, 90 secondes');
    expect(ligne).toBeTruthy();
    expect(flat(ligne).borderLeftWidth).toBe(2); // trait de la frise
    const grise = elements(arbre).find((e) => e.props && e.props.accessibilityLabel === 'Pompes, Série 2/2 · 10 répétitions');
    expect(flat(grise).backgroundColor).toBe('#F0F1EF');
    expect(flat(grise).borderRadius).toBeGreaterThanOrEqual(14);
    expect(de(arbre, 'ScrollView')).toHaveLength(0);
  });

  test('sans repos après : trait seul puis la carte ; dernière série : ni ENSUITE ni carte', () => {
    const arbre = ColonneEtapesVue({ ...base, suite: [{ nom: 'Dips', detail: '3 × 8' }] });
    expect(textes(arbre).slice(6)).toEqual(['Ensuite', 'Dips', '3 × 8']);
    expect(de(arbre, 'Ionicons')).toHaveLength(0);
    const fin = ColonneEtapesVue({ ...base, suite: [] });
    expect(textes(fin)).toEqual(['Maintenant', 'Pompes', '1/2', 'Série', '3/6', 'Rép.']);
  });

  test('repos : carte jaune « Récupération » et temps restant (grand chrono à droite) ; ensuite la série qui vient', () => {
    const repos = { end: Date.now() + 90000, total: 90 };
    const arbre = ColonneEtapesVue({ ...base, repos, suite: [{ nom: 'Pompes', detail: 'Série 2/2 · 10 répétitions' }] });
    const tx = textes(arbre);
    expect(tx).toEqual(['Maintenant', 'Récupération', 'Ensuite', 'Pompes', 'Série 2/2 · 10 répétitions']);
    const reste = de(arbre, ResteRepos);
    expect(reste).toHaveLength(1);
    expect(reste[0].props.end).toBe(repos.end);
    expect(flat(reste[0]).fontSize).toBeGreaterThanOrEqual(28);
    expect(tx).not.toContain('Répétitions');
    expect(de(arbre, ChronoMod.default)).toHaveLength(0);
    expect(de(arbre, ChronoMod.ChronoDessin)).toHaveLength(0);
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
  test('suiteColonne : de la séance à la frise (portrait et paysage)', () => {
    const s = {
      exercises: [
        { exId: 'rowing', rest: 150, sets: [1, 2, 3, 4, 5].map(() => ({ reps: 6, done: false })) },
        { exId: 'pike', rest: 150, sets: [1, 2, 3].map(() => ({ reps: 6, done: false })) },
      ],
    };
    [0, 1, 2].forEach((j) => (s.exercises[0].sets[j].done = true));
    const o = { t, nom: (x) => x.exId, sec: () => false, but: (x, j) => x.sets[j].reps };
    const g = etapesGroupees(etapesApres(s, { i: 0, j: 3 }, pick, restAfter));
    const suiteS = suiteColonne(g, s.exercises, o);
    expect(suiteS[0]).toEqual({ repos: 150 });
    expect(suiteS[1]).toEqual({ nom: 'rowing', detail: 'Série 5/5 · 6 répétitions' });
    expect(suiteS.find((e) => e.nom === 'pike')).toEqual({ nom: 'pike', detail: '3 × 6' });
    expect(suiteS.filter((e) => e.nom)).toHaveLength(2);
    expect(suiteColonne([{ type: 'groupe', i: 9, j: 0, n: 1 }], s.exercises, o)).toEqual([]);
  });
  test('nSur borne le compteur', () => {
    expect(nSur(0, 6)).toBe('0/6');
    expect(nSur(9, 6)).toBe('6/6');
  });
});

describe('frise complète qui défile (paysage)', () => {
  test('toute la suite dans une liste qui défile : repos en petites lignes, cartes grises nom + détail', () => {
    const arbre = ColonneEtapesVue({ ...base, suite, defile: true });
    const sv = de(arbre, 'ScrollView');
    expect(sv).toHaveLength(1);
    expect(textes(sv[0])).toEqual(['90 s', 'Ensuite', 'Pompes', 'Série 2/2 · 10 répétitions', '120 s', 'Dips', '3 × 8']);
    expect(arbre.props.pointerEvents).toBe('box-none');
    expect(de(sv[0], 'Ionicons').map((e) => e.props.name)).toEqual(['timer-outline', 'timer-outline']);
    expect(de(sv[0], 'AnimPoster')).toHaveLength(0);
  });
  test('suite vide : ni ENSUITE ni liste ; portrait : jamais de liste', () => {
    expect(de(ColonneEtapesVue({ ...base, suite: [], defile: true }), 'ScrollView')).toHaveLength(0);
    const por = ColonneEtapesVue({ ...base, suite });
    expect(de(por, 'ScrollView')).toHaveLength(0);
    expect(por.props.pointerEvents).toBe('none');
  });
});

describe('infos à gauche, visuel à droite (demande du 16/12)', () => {
  test('aucune AnimPoster ni ChronoDessin dans ColonneEtapes', () => {
    const src = lire('components/menus/muscu/ColonneEtapes.js');
    expect(src).not.toContain('AnimPoster');
    expect(src).not.toContain('ChronoDessin');
    expect(src).not.toContain('<ChronoRepos');
  });
  test('portrait : colonne plus étroite, animation en haut sans décalage, grand chrono à droite', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    expect(src).toContain('Math.max(124, (largeurEcran - 2 * TAILLES.marge) * 0.34)');
    expect(src).toContain('<View style={s.animCadre}>');
    expect(src).not.toContain('sceneW * 9 / 32');
    expect(src).not.toContain('hautVignette');
    expect(src).toContain('nom={exName(cx.exId)}');
  });
  test('paysage : nom de l’exercice dans la carte en cours, repos en texte, aucune vignette', () => {
    const src = lire('components/menus/muscu/PlayerLandscape.js');
    expect(src).toContain('nom={exName(x.exId)}');
    expect(src).not.toContain('hautVignette');
    expect(src).toContain('suiteColonne(etapesGroupees(etapes), exs, {');
    expect(src).not.toContain('s.sousTitre');
  });
});

describe('bouton son en bas à droite de l’animation', () => {
  test('portrait : plus dans l’en-tête, dans la zone de l’animation', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    const entete = src.slice(src.indexOf('style={s.header}'), src.indexOf('{prenom ? ('));
    expect(entete).not.toContain('<BoutonSon');
    expect(src.match(/<BoutonSon /g)).toHaveLength(1);
    const scene = src.indexOf('<View style={s.scene}>');
    expect(src.indexOf('<BoutonSon t={t} style={s.sonScene} />', scene)).toBeGreaterThan(scene);
  });
  test('paysage : plus de pastilles dans la ligne titre, bouton dans la zone de l’animation, liste des étapes', () => {
    const src = lire('components/menus/muscu/PlayerLandscape.js');
    expect(src).not.toContain('SoundPills');
    expect(src.match(/<BoutonSon /g)).toHaveLength(1);
    const stage = src.indexOf('<View style={s.stage}>');
    expect(src.indexOf('<BoutonSon t={t} style={s.sonStage} />', stage)).toBeGreaterThan(stage);
    expect(src).toContain("sonStage: { position: 'absolute', right: 10, bottom: 10 }");
    expect(src).toContain("tempoStage: { position: 'absolute', top: 10, left: 10 }");
    expect(src).toContain('suite={suite}');
    expect(src).toContain('defile\n');
  });
});

describe('écrans câblés', () => {
  test('portrait : colonne à gauche, animation à droite, grand chrono au repos, bandeau de repos sans doublon', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    const col = src.indexOf('<ColonneEtapes');
    expect(col).toBeGreaterThan(-1);
    expect(src.indexOf('<View style={s.scene}>', col)).toBeGreaterThan(col);
    expect(src).toContain('<ChronoRepos');
    expect(src).not.toContain('s.sousTitre'); // le nom est dans la carte en cours, plus de doublon
    expect(src).toContain('sansChrono={!!cursor}');
    expect(src).toContain('...etapesApres(active, cursor, pickCol, restAfter, 40)');
    expect(src).toContain('suite={suite}');
  });
  test('paysage : même colonne, chrono au repos, logique du lecteur intacte', () => {
    const src = lire('components/menus/muscu/PlayerLandscape.js');
    expect(src).toContain('<ColonneEtapes');
    expect(src).toContain("repos={phase === 'rest' ? rest : null}");
    expect(src).toContain('<ChronoRepos rest={rest} size={chronoGrand} texte t={t} />');
    expect(src).toContain('onPress={skipRest}');
    expect(src).toContain('onPress={addRest}');
    expect(src).toContain('onPress={complete}');
    expect(src).not.toContain('stageRing');
  });
  test('relecture : pause estompée, durée lisible en paysage, repos suivant pendant l’échauffement', () => {
    const vals = (p) =>
      elements(ColonneEtapesVue({ ...base, enPause: p })).filter(
        (e) => e.type === 'Text' && [].concat(e.props.children).join('') === '3/6'
      )[0];
    expect(flat(vals(true)).opacity).toBe(0.6);
    expect(flat(vals(false)).opacity).toBeUndefined();
    const pay = lire('components/menus/muscu/PlayerLandscape.js');
    expect(pay).toContain('valeur: `${Math.max(0, Math.min(count, target))} s / ${target} s`,');
    expect(pay).toContain('enPause={paused}');
    const por = lire('components/menus/muscu/WorkoutScreen.js');
    expect(por).toContain('enPause={paused}');
    expect(por).toContain('? [{ repos: 45 }, echauffeCol(wCount + 2)]');
    expect(por).toContain(': [{ repos: 60 }, ...suiteCol(true)]');
  });
});

describe('traductions des 13 langues', () => {
  const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
  const CLES = [
    'col_serie', 'col_reps', 'col_duree', 'col_recup', 'col_secondes', 'col_seconde', 'col_echauffement', 'col_repos',
    'col_maintenant', 'col_ensuite', 'col_recuperation', 'col_s', 'col_une_rep', 'col_n_reps', 'col_serie_detail',
    'col_encore', 'col_reps_court', 'col_echauffement_court', 'col_duree_court',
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
  });
});
