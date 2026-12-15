// Écran de série façon vidéo (demande du 16/12) : colonne des étapes à gauche de l'animation, portrait et
// paysage. Carte en cours bordée de jaune avec bandeau « Série | Répétitions », carte suivante grise (repos
// qui suit, ou exercice suivant), mode repos avec chrono ; logique pure de l'étape suivante ; câblage des
// deux écrans ; clés traduites dans les 13 langues.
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
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f(), selonMode: (a) => a }));

const fs = require('fs');
const path = require('path');
const React = require('react');
const { ColonneEtapesVue } = require('../components/menus/muscu/ColonneEtapes');
const ChronoMod = require('../components/menus/muscu/ChronoRepos');
const { etapeApres, etapesApres, nSur } = require('../lib/menus/muscuColonne');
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
  hautVignette: 90,
  hautSuivant: 70,
  anim: ANIM,
  serie: { label: 'Série', valeur: '1/2' },
  reps: { label: 'Répétitions', valeur: '3/6' },
};

describe('colonne des étapes', () => {
  test('série en cours : vignette, bandeau jaune « Série 1/2 » et « Répétitions 3/6 », triangle jaune', () => {
    const arbre = ColonneEtapesVue({ ...base, reposApres: 90 });
    const tx = textes(arbre);
    expect(tx.slice(0, 4)).toEqual(['Série', '1/2', 'Répétitions', '3/6']);
    expect(de(arbre, 'AnimPoster')[0].props.anim).toBe(ANIM);
    const jaunes = elements(arbre).filter((e) => {
      const st = [].concat(e.props && e.props.style).filter(Boolean);
      return st.some((x) => x.backgroundColor === '#D7F25C' || x.borderLeftColor === '#D7F25C' || x.borderColor === '#D7F25C');
    });
    // bordure de la carte, bandeau plein, triangle tourné vers l'animation
    expect(jaunes.length).toBeGreaterThanOrEqual(3);
    // aucun toucher capté
    expect(arbre.props.pointerEvents).toBe('none');
  });

  test('carte suivante pendant la série : le repos qui suit, chrono dessiné et « Temps de récupération »', () => {
    const arbre = ColonneEtapesVue({ ...base, reposApres: 90 });
    expect(textes(arbre)).toContain('Temps de récupération');
    const dessin = de(arbre, ChronoMod.ChronoDessin);
    expect(dessin).toHaveLength(1);
    expect(dessin[0].props.progress).toBe(1);
    const carte = elements(arbre).find((e) => e.props && e.props.accessibilityLabel === 'Temps de récupération, 90 secondes');
    expect(carte).toBeTruthy();
  });

  test('sans repos après (dernière série d’un superset) : l’exercice suivant ; dernière série : aucune carte', () => {
    const arbre = ColonneEtapesVue({ ...base, reposApres: 0, suivant: { anim: ANIM, nom: 'Dips' } });
    expect(textes(arbre)).toContain('Dips');
    expect(de(arbre, ChronoMod.ChronoDessin)).toHaveLength(0);
    const fin = ColonneEtapesVue({ ...base, reposApres: 0, suivant: null });
    expect(textes(fin)).toEqual(['Série', '1/2', 'Répétitions', '3/6']);
  });

  test('mode repos : carte en cours = chrono qui tourne, « Temps de récupération » et « 90 secondes » ; suivante = exercice', () => {
    const repos = { end: Date.now() + 90000, total: 90 };
    const arbre = ColonneEtapesVue({
      ...base,
      repos,
      reposApres: 90,
      suivant: { anim: ANIM, nom: 'Pompes, Série 2/2' },
    });
    const tx = textes(arbre);
    expect(tx).toEqual(['Temps de récupération', '90 secondes', 'Pompes, Série 2/2']);
    const chrono = de(arbre, ChronoMod.default);
    expect(chrono).toHaveLength(1);
    expect(chrono[0].props.rest).toBe(repos);
    // ni bandeau Série / Répétitions ni carte « repos » en double
    expect(tx).not.toContain('Répétitions');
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
  test('nSur borne le compteur', () => {
    expect(nSur(0, 6)).toBe('0/6');
    expect(nSur(9, 6)).toBe('6/6');
  });
});

describe('liste des étapes suivantes (paysage)', () => {
  const suivants = [
    { repos: 90, nom: 'Repos 90 s' },
    { anim: ANIM, nom: 'Série 2/3' },
    { anim: ANIM, nom: 'Dips · 3 × 10' },
  ];
  test('toutes les étapes dans une liste qui défile, la première en grande carte', () => {
    const arbre = ColonneEtapesVue({ ...base, suivants });
    const sv = de(arbre, 'ScrollView');
    expect(sv).toHaveLength(1);
    const tx = textes(sv[0]);
    expect(tx).toEqual(expect.arrayContaining(['Repos 90 s', 'Série 2/3', 'Dips · 3 × 10']));
    expect(arbre.props.pointerEvents).toBe('box-none');
    // première : grande carte (chrono gris), les suivantes compactes
    expect(de(sv[0], ChronoMod.ChronoDessin)).toHaveLength(1);
  });
  test('liste vide : ni flèche ni liste ; portrait sans suivants : inchangé', () => {
    expect(de(ColonneEtapesVue({ ...base, suivants: [] }), 'ScrollView')).toHaveLength(0);
    const por = ColonneEtapesVue({ ...base, reposApres: 90 });
    expect(de(por, 'ScrollView')).toHaveLength(0);
    expect(por.props.pointerEvents).toBe('none');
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
    expect(src).toContain('suivants={suivants}');
  });
});

describe('écrans câblés', () => {
  test('portrait : colonne à gauche, animation à droite, grand chrono au repos, bandeau de repos sans doublon', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    const col = src.indexOf('<ColonneEtapes');
    expect(col).toBeGreaterThan(-1);
    expect(src.indexOf('<View style={s.scene}>', col)).toBeGreaterThan(col);
    expect(src).toContain('<ChronoRepos');
    expect(src).toContain("rest ? t('muscu.sx.col_recup', 'Temps de récupération') : exName(cx.exId)");
    expect(src).toContain('sansChrono={!!cursor}');
    expect(src).toContain('etapeApres(active, cursor, (a) => findCursor(a, focusRef.current), restAfter)');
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
    const flat = (e) => Object.assign({}, ...[].concat(e.props.style).filter(Boolean));
    expect(flat(vals(true)).opacity).toBe(0.6);
    expect(flat(vals(false)).opacity).toBeUndefined();
    const pay = lire('components/menus/muscu/PlayerLandscape.js');
    expect(pay).toContain('valeur: `${Math.max(0, Math.min(count, target))} s / ${target} s`');
    expect(pay).toContain('enPause={paused}');
    const por = lire('components/menus/muscu/WorkoutScreen.js');
    expect(por).toContain('enPause={paused}');
    expect(por).toContain('? { next: null, repos: wCount + 1 < wSets.length ? 45 : 60 }');
  });
});

describe('traductions des 13 langues', () => {
  const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
  const CLES = ['col_serie', 'col_reps', 'col_duree', 'col_recup', 'col_secondes', 'col_seconde', 'col_echauffement'];
  test.each(LANGS)('%s : clés présentes, {{n}} gardé', (l) => {
    const sx = JSON.parse(lire(`locales/${l}.json`)).menus.muscu.sx;
    for (const k of CLES) {
      expect(typeof sx[k]).toBe('string');
      expect(sx[k].trim().length).toBeGreaterThan(0);
    }
    expect(sx.col_secondes).toContain('{{n}}');
    expect(sx.col_seconde).toContain('{{n}}');
  });
});
