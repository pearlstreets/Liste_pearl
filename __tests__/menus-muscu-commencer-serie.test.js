// Séance Muscu portrait, demande du 16/12 : « Commencer la série » lance l'horloge (« un » au départ de
// l'aller, « deux » au départ du retour, au tempo de l'exercice), gros compteur par-dessus l'animation,
// validation automatique à la dernière répétition, rien après le dernier retour ; bouton son à une touche ;
// pastilles ; carte d'exercice terminé à partager ; clés traduites dans les 13 langues.
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async () => null),
  getItem: jest.fn(async () => null),
  removeItem: jest.fn(async () => null),
  multiRemove: jest.fn(async () => null),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const fs = require('fs');
const path = require('path');
const { boutonSerie, pasSerie, doitValiderSeule } = require('../lib/menus/muscuSerieAuto');
const { sonGlobal } = require('../components/menus/muscu/seanceRegles');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** Série lancée à t = 0 : pas de 100 ms jusqu'à la fin ; rend les repères dits, le compte et l'instant de fin. */
function simuler({ tempo, target, pas = 100, max = 60000 }) {
  // « un » part tout de suite au lancement (effet de l'écran), puis l'horloge.
  const dits = [['tac', 0]];
  let c = { start: 0, frac: 0, count: 0 };
  let fin = null;
  for (let now = pas; now <= max && fin === null; now += pas) {
    const r = pasSerie({ start: c.start, frac: c.frac, now, tempo, count: c.count, target });
    if (r.beat) dits.push([r.beat, now]);
    c = { start: r.start, frac: r.frac, count: r.count };
    if (doitValiderSeule({ lancee: true, clockOn: true, count: c.count, target })) fin = now;
  }
  return { dits, count: c.count, fin };
}

describe('bouton principal', () => {
  test('« Commencer la série » tant que la série n’est pas lancée', () => {
    expect(boutonSerie({ inWarm: false, sec: false, auto: false, lancee: false, target: 6 })).toBe('commencer');
  });
  test('« Valider la série » une fois lancée (pour finir plus tôt)', () => {
    expect(boutonSerie({ inWarm: false, sec: false, auto: false, lancee: true, target: 6 })).toBe('valider');
  });
  test('exercice en secondes : comportement d’avant (minuteur), jamais « Commencer »', () => {
    expect(boutonSerie({ inWarm: false, sec: true, auto: false, lancee: false, target: 45 })).toBe('valider');
  });
  test('échauffement inchangé ; compteur automatique du réglage : part seul, comme avant', () => {
    expect(boutonSerie({ inWarm: true, sec: false, auto: false, lancee: false, target: 6 })).toBe('echauffement');
    expect(boutonSerie({ inWarm: false, sec: false, auto: true, lancee: false, target: 6 })).toBe('valider');
  });
});

describe('voix un-deux au tempo de l’exercice', () => {
  test('« un » au départ de chaque aller, « deux » au départ de chaque retour, rien après le dernier retour', () => {
    const { dits, count, fin } = simuler({ tempo: 3000, target: 3 });
    expect(dits).toEqual([
      ['tac', 0],
      ['tic', 1500],
      ['tac', 3000],
      ['tic', 4500],
      ['tac', 6000],
      ['tic', 7500],
    ]);
    expect(count).toBe(3);
    expect(fin).toBe(9000);
  });
  test('tempo réglé plus rapide : même boucle, plus serrée', () => {
    const { dits, fin } = simuler({ tempo: 2000, target: 2 });
    expect(dits).toEqual([
      ['tac', 0],
      ['tic', 1000],
      ['tac', 2000],
      ['tic', 3000],
    ]);
    expect(fin).toBe(4000);
  });
  test('pas de « un » quand la dernière répétition se termine, même après une minuterie en retard', () => {
    const r = pasSerie({ start: 0, frac: 0.9, now: 3200, tempo: 3000, count: 5, target: 6 });
    expect(r.finie).toBe(true);
    expect(r.beat).toBeNull();
    expect(r.count).toBe(6);
  });
  test('le compte ne dépasse jamais la cible', () => {
    const r = pasSerie({ start: 0, frac: 0, now: 20000, tempo: 3000, count: 4, target: 6 });
    expect(r.count).toBe(6);
  });
});

describe('validation automatique à la dernière répétition', () => {
  test('série lancée : validée seule quand le compte atteint la cible', () => {
    expect(doitValiderSeule({ lancee: true, clockOn: true, count: 6, target: 6 })).toBe(true);
    expect(doitValiderSeule({ lancee: true, clockOn: true, count: 5, target: 6 })).toBe(false);
  });
  test('compteur automatique du réglage (sans « Commencer ») : s’arrête à la cible, l’utilisateur valide', () => {
    expect(doitValiderSeule({ lancee: false, clockOn: true, count: 6, target: 6 })).toBe(false);
  });
  test('sans horloge (repos, échauffement, secondes) : jamais', () => {
    expect(doitValiderSeule({ lancee: true, clockOn: false, count: 6, target: 6 })).toBe(false);
    expect(doitValiderSeule({ lancee: true, clockOn: true, count: 0, target: 0 })).toBe(false);
  });
});

describe('bouton son à une touche', () => {
  test('allumé tant que musique, voix ou bruitages jouent ; un appui coupe tout', () => {
    expect(sonGlobal({ dispo: true, music: true, voice: false, bruitages: false })).toEqual({ allume: true, cible: false });
    expect(sonGlobal({ dispo: true, music: false, voice: false, bruitages: true })).toEqual({ allume: true, cible: false });
  });
  test('tout coupé : un appui rallume tout ; sans module audio seuls les bruitages comptent', () => {
    expect(sonGlobal({ dispo: true, music: false, voice: false, bruitages: false })).toEqual({ allume: false, cible: true });
    expect(sonGlobal({ dispo: false, music: true, voice: true, bruitages: false })).toEqual({ allume: false, cible: true });
  });
  test('BoutonSon coupe musique et voix (toggleSoundPref) et les bruitages (definirSons)', () => {
    const src = lire('components/menus/muscu/BoutonSon.js');
    expect(src).toContain('prefs.toggle(k)');
    expect(src).toContain('definirSons(cible)');
    expect(src).toContain('surSons(setBruitages)');
    expect(src).toMatch(/accessibilityLabel|label=\{t\(/);
  });
});

describe('écran portrait câblé', () => {
  const src = lire('components/menus/muscu/WorkoutScreen.js');
  test('horloge lancée par « Commencer » même compteur automatique coupé, jamais en secondes', () => {
    expect(src).toMatch(/\(reg\.autoReps \|\| lancee\) && !!cursor && !inWarm && !rest && !cSec/);
    expect(src).toContain("bouton === 'commencer' ? commencer : onDonePress");
    expect(src).toContain("t('muscu.sx.start', 'Commencer la série')");
  });
  test('« un » au lancement (horloge remise à zéro), voix coupée par le réglage Voix', () => {
    const c = src.slice(src.indexOf('const commencer = '), src.indexOf('const onDoneRef'));
    expect(c).toContain('clockRef.current.key = null');
    expect(c).toContain('setSerieLancee(repKey)');
    expect(src).toContain("if (voiceOn.current) playBeat('tac')");
    expect(src).toContain('if (r.beat && voiceOn.current) playBeat(r.beat)');
  });
  test('validation automatique par le même chemin que « Valider la série »', () => {
    expect(src).toContain('onDoneRef.current = onDonePress');
    expect(src).toContain('if (valideSeule) onDoneRef.current()');
  });
  test('compteur dans le bandeau jaune de la colonne des étapes, pastilles, son sur l’animation, flamme, carte à partager', () => {
    // colonne à gauche de l'animation, aucun compteur séparé (demande du 16/12)
    const col = src.indexOf('<ColonneEtapes');
    expect(col).toBeGreaterThan(-1);
    expect(src.indexOf('<AnimLoop', col)).toBeGreaterThan(col);
    expect(src).not.toContain('CompteurSerie');
    expect(src).toContain('valeur: nSur(clockOn ? repCount : 0,');
    expect(src).toContain('<PastillesSeries');
    expect(src).toContain('<PastillesConseils ex={cx}');
    expect(src).toContain('<BoutonSon t={t}');
    expect(src).toContain("t('muscu.serie_medaille_total', { count: nbSeances, n: nbSeances })");
    expect(src).toContain('<CarteExerciceFini');
  });
  test('carte à partager : mécanisme de partage Muscu existant et lien de l’app', () => {
    const c = lire('components/menus/muscu/CarteExerciceFini.js');
    expect(c).toContain('<ShareLink');
    expect(c).toContain('progressShareText(');
    expect(c).toContain('STORE[Platform.OS]');
  });
});

describe('traductions des 13 langues', () => {
  const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
  const CLES = [
    'start', 'son_couper', 'son_remettre', 'chip_rest', 'chip_level', 'chip_reps', 'chip_variant',
    'chip_tempo', 'chip_drop', 'chip_rir', 'chip_kg', 'chip_secs', 'fini_titre', 'fini_msg', 'partager',
    'pastille_faite',
  ];
  const vars = (v) => (v.match(/\{\{\w+\}\}/g) || []).sort().join(',');
  const fr = JSON.parse(lire('locales/fr.json')).menus.muscu.sx;
  test.each(LANGS)('%s : toutes les clés, mêmes variables qu’en français', (l) => {
    const sx = JSON.parse(lire(`locales/${l}.json`)).menus.muscu.sx;
    for (const k of CLES) {
      expect(typeof sx[k]).toBe('string');
      expect(sx[k].trim().length).toBeGreaterThan(0);
      expect(vars(sx[k])).toBe(vars(fr[k]));
    }
  });
});
