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
const {
  boutonSerie,
  boutonVideo,
  doitLancerSeule,
  gelerRepos,
  pasSerie,
  doitValiderSeule,
} = require('../lib/menus/muscuSerieAuto');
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

describe('bouton principal du bas (le départ est sur la vidéo, 16/12)', () => {
  test('jamais « Commencer la série » : validation manuelle, lancée ou non', () => {
    expect(boutonSerie({ inWarm: false, sec: false, auto: false, lancee: false, target: 6 })).toBe('valider');
    expect(boutonSerie({ inWarm: false, sec: false, auto: false, lancee: true, target: 6 })).toBe('valider');
    expect(boutonSerie({ inWarm: false, sec: true, auto: false, lancee: false, target: 45 })).toBe('valider');
  });
  test('échauffement inchangé ; compteur automatique du réglage : valider, comme avant', () => {
    expect(boutonSerie({ inWarm: true, sec: false, auto: false, lancee: false, target: 6 })).toBe('echauffement');
    expect(boutonSerie({ inWarm: false, sec: false, auto: true, lancee: false, target: 6 })).toBe('valider');
  });
});

describe('bouton de la vidéo en bas à gauche : Commencer, Pause, Reprendre', () => {
  test('« Commencer » avant le départ, même en pause', () => {
    expect(boutonVideo({ enchainement: false, paused: false })).toBe('commencer');
    expect(boutonVideo({ enchainement: false, paused: true })).toBe('commencer');
  });
  test('séance lancée : « Pause », puis « Reprendre » en pause', () => {
    expect(boutonVideo({ enchainement: true, paused: false })).toBe('pause');
    expect(boutonVideo({ enchainement: true, paused: true })).toBe('reprendre');
  });
  test('compteur automatique déjà parti (enCours) : « Pause » / « Reprendre », jamais « Commencer »', () => {
    expect(boutonVideo({ enchainement: false, paused: false, enCours: true })).toBe('pause');
    expect(boutonVideo({ enchainement: false, paused: true, enCours: true })).toBe('reprendre');
    expect(boutonVideo({ enchainement: false, paused: false, enCours: false })).toBe('commencer');
  });
});

describe('la séance s’enchaîne seule une fois lancée', () => {
  const base = {
    enchainement: true,
    paused: false,
    rest: null,
    ended: false,
    hasCursor: true,
    busy: false,
    lancee: false,
    player: false,
  };
  test('fin du repos, série ou exercice suivant : la série part seule', () => {
    expect(doitLancerSeule(base)).toBe(true);
  });
  test('rien tant que « Commencer » n’a pas été touché', () => {
    expect(doitLancerSeule({ ...base, enchainement: false })).toBe(false);
  });
  test('jamais en pause, au repos, en enregistrement, séance finie, série déjà lancée ou plein écran ouvert', () => {
    expect(doitLancerSeule({ ...base, paused: true })).toBe(false);
    expect(doitLancerSeule({ ...base, rest: { end: 1 } })).toBe(false);
    expect(doitLancerSeule({ ...base, busy: true })).toBe(false);
    expect(doitLancerSeule({ ...base, ended: true })).toBe(false);
    expect(doitLancerSeule({ ...base, hasCursor: false })).toBe(false);
    expect(doitLancerSeule({ ...base, lancee: true })).toBe(false);
    expect(doitLancerSeule({ ...base, player: true })).toBe(false);
  });
  test('déroulé complet : série validée seule, repos, série suivante lancée seule', () => {
    // série 1 lancée, validée à la dernière répétition
    const { fin } = simuler({ tempo: 2000, target: 2 });
    expect(fin).toBe(4000);
    // validation : repos, aucune relance pendant le repos
    expect(doitLancerSeule({ ...base, rest: { end: fin + 60000 } })).toBe(false);
    // repos fini : série 2 (nouvelle clé, pas encore lancée) part seule
    expect(doitLancerSeule({ ...base, rest: null, lancee: false })).toBe(true);
  });
});

describe('pause : le repos est figé puis repart où il était', () => {
  test('pause à 40 s de la fin : 40 s restent figées', () => {
    const r = gelerRepos({ end: 100000, total: 90, at: 10000 }, true, 60000);
    expect(r.gel).toBe(40000);
    expect(gelerRepos(r, true, 90000)).toBe(r);
  });
  test('reprise : la fin repart de maintenant avec le temps restant', () => {
    const r = gelerRepos({ end: 100000, total: 90, gel: 40000 }, false, 500000);
    expect(r.end).toBe(540000);
    expect(r.gel).toBeUndefined();
    expect(r.total).toBe(90);
  });
  test('sans repos ou repos déjà fini : inchangé', () => {
    expect(gelerRepos(null, true, 0)).toBeNull();
    const fini = { end: 1000, total: 1 };
    expect(gelerRepos(fini, true, 2000)).toBe(fini);
    expect(gelerRepos(fini, false, 2000)).toBe(fini);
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
  test('horloge lancée par « Commencer » ou l’enchaînement (échauffement et secondes compris) ; compteur automatique seul comme avant', () => {
    expect(src).toContain('(lancee || (reg.autoReps && !inWarm && !cSec)) && !!cursor && !rest && !ended');
    expect(src).toContain('onPress={onDonePress}');
    expect(src).not.toContain("t('muscu.sx.start', 'Commencer la série')");
    expect(src).toContain('const repMs = cSec ? 1000 : tempo;');
  });
  test('bouton du bas : Commencer / Pause / Reprendre, « Valider » seulement quand le compte est atteint (16/12)', () => {
    const f = src.slice(src.indexOf('s.footer'));
    expect(f).toContain('{repsReached ? (');
    expect(f).toContain('label={t(CLE_VIDEO[etatVideo] || CLE_VIDEO.commencer)}');
    expect(f).toContain('onPress={onBoutonVideo}');
    expect(f.indexOf('onPress={onDonePress}')).toBeLessThan(f.indexOf('onPress={onBoutonVideo}'));
    // choix C : ⏮ rond, grand bouton, ⏭ rond
    const r = f.slice(f.indexOf('s.basRangee'));
    expect(r.indexOf('play-skip-back')).toBeLessThan(r.indexOf('onPress={onBoutonVideo}'));
    expect(r.indexOf('onPress={onBoutonVideo}')).toBeLessThan(r.indexOf('play-skip-forward'));
    expect(r).toContain('onPress={rest ? restStop : () => skipEx(cursor.i)}');
    expect(lire('components/menus/muscu/BoutonVideo.js')).toContain('export const CLE = {');
  });
  test('« un » au lancement (horloge remise à zéro), voix coupée par le réglage Voix, rien en secondes', () => {
    const c = src.slice(src.indexOf('const lancerSerie = '), src.indexOf('const onDoneRef'));
    expect(c).toContain('clockRef.current.key = null');
    expect(c).toContain('setSerieLancee(repKey)');
    expect(c).toContain('setEnchainement(true)');
    expect(src).toContain("if (voiceOn.current && !cSec) playBeat('tac')");
    expect(src).toContain('if (r.beat && voiceOn.current && !cSec) playBeat(r.beat)');
  });
  test('bouton de la vidéo et son dans la rangée du lecteur ; enchaînement et pause câblés', () => {
    expect(src).toContain('onPress={onBoutonVideo}');
    expect(src).toContain('if (lanceSeule) lancerRef.current(false)');
    expect(src).toContain('setRest((r) => gelerRepos(r, p, Date.now()))');
    // pause : le gros bouton du lecteur (le bouton « Pause » en double est retiré, 16/12)
    expect(src).toContain("const onBoutonVideo = etatVideo === 'commencer' ? commencer : basculerPause;");
    expect(src).not.toContain('setPaused((p) => !p)');
    expect(src).toContain('const restEnd = rest && rest.gel == null ? rest.end : 0;');
  });
  test('plein écran : même bouton, rien avant « Commencer », pause partagée, repos figé', () => {
    const p = lire('components/menus/muscu/PlayerLandscape.js');
    expect(p).toContain('<BoutonVideo');
    expect(p).toContain("departStage: { position: 'absolute', left: 8, bottom: 8 }");
    expect(p).toContain("const running = lance && phase === 'work' && !paused && !!cur;");
    expect(p).toContain('setRest((r) => gelerRepos(r, p, Date.now()))');
    expect(p).toContain("if (phase !== 'rest' || restGel) return undefined;");
    expect(p).not.toContain('setPaused((p) => !p)');
    expect(src).toContain('lanceDepart={enchainement}');
    expect(src).toContain('onPause={setPaused}');
  });
  test('ronds compacts icône seule dans les coins de l’image, même rond pour la vidéo et le son (16/12)', () => {
    const b = lire('components/menus/muscu/BoutonVideo.js');
    expect(b).toContain('export const TAILLE_ROND = 40;');
    expect(b).toContain("const FOND_ROND = 'rgba(255,255,255,0.86)';");
    expect(b).toContain('accessibilityLabel={label}');
    expect(b).toContain("commencer: 'muscu.av_today_start'");
    expect(b).toContain("pause: 'muscu.av_wk_p_pause'");
    expect(b).toContain("reprendre: 'muscu.av_wk_p_resume'");
    // libellé seulement avant le premier départ
    expect(b).toContain("if (!(libelle && etat === 'commencer'))");
    expect(lire('components/menus/muscu/BoutonSon.js')).toContain('<RondVideo');
    expect(src).not.toContain('size={36}');
    // portrait : plus rien posé sur l'image, rond dans la rangée du lecteur (design 3, 16/12)
    expect(src).not.toContain('libelle={');
    expect(src).not.toContain('coinsImage169');
    expect(src).not.toContain('setDimScene');
    const p = lire('components/menus/muscu/PlayerLandscape.js');
    expect(p).toContain('style={[s.departStage, coinsImage.gauche]}');
    expect(p).toContain('style={[s.sonStage, coinsImage.droite]}');
  });
  test('plein écran : coins bas de l’image 16:9 en contain, pas les bords de la zone', () => {
    const fichier = lire('components/menus/muscu/PlayerLandscape.js');
    const corps = fichier.slice(fichier.indexOf('export function coinsImage169'), fichier.indexOf('/**\n * Props :'));
    // eslint-disable-next-line no-new-func
    const coins = new Function(`${corps.replace('export ', '')}; return coinsImage169;`)();
    // zone plus large que l'image (bandes à gauche et à droite)
    expect(coins({ w: 526, h: 200 })).toEqual({
      gauche: { left: 8 + 85, bottom: 8 },
      droite: { right: 8 + 85, bottom: 8 },
    });
    // zone plus haute que l'image (bandes en haut et en bas)
    expect(coins({ w: 320, h: 300 })).toEqual({
      gauche: { left: 8, bottom: 8 + 60 },
      droite: { right: 8, bottom: 8 + 60 },
    });
    expect(coins({ w: 0, h: 0 })).toEqual({ gauche: null, droite: null });
  });
  test('passage au plein écran pendant une série : le compte continue, et revient au portrait', () => {
    const p = lire('components/menus/muscu/PlayerLandscape.js');
    expect(src).toContain('compteDepart={clockOn ? { key: repKey, n: repCount } : null}');
    expect(src).toContain('onCompte={reprendreCompte}');
    expect(src).toContain('if (k !== repKeyRef.current) return;');
    expect(p).toContain('const [count, setCount] = useState(depart ? depart.n : 0);');
    expect(p).toContain('const cle0 = chauffe ? chauffe.cle : c0 && `${c0.i}-${c0.j}`;');
    expect(p).toContain('return c0 && cle0 === compteDepart.key ? compteDepart : null;');
    // pas de second « un » au départ : l'horloge connaît déjà la série
    expect(p).toContain('key: depart ? depart.key : null');
    expect(p).toContain('if (onCompteRef.current && cur) onCompteRef.current(key, count);');
  });
  test('repos en pause : bandeau, chrono et colonne figés', () => {
    expect(lire('components/menus/muscu/SeanceParts.js')).toContain('if (gele) return undefined;');
    expect(lire('components/menus/muscu/ChronoRepos.js')).toContain('if (!end || gel != null) return undefined;');
    expect(lire('components/menus/muscu/ColonneEtapes.js')).toContain('<ResteRepos end={repos.end} gel={repos.gel}');
  });
  test('validation automatique par le même chemin que « Valider la série »', () => {
    expect(src).toContain('onDoneRef.current = onDonePress');
    expect(src).toContain('if (valideSeule) onDoneRef.current()');
  });
  test('compteur dans la carte jaune du lecteur, pastilles, son, flamme, carte à partager', () => {
    // lecteur sous l'animation, aucun compteur séparé (trois étapes sous la vidéo, 31/12)
    const anim = src.indexOf('<AnimLoop');
    expect(anim).toBeGreaterThan(-1);
    expect(src.indexOf('<EtapesGeste', anim)).toBeGreaterThan(anim);
    expect(src).not.toContain('CompteurSerie');
    // compteur tenu par l'app, sans − / + des répétitions (rangement clair, 16/12)
    expect(src).toContain('const compte = Math.min(clockOn ? repCount : 0, repTarget);');
    expect(src).not.toContain('onStep={(d) => stepRepsAt(cursor.i, cursor.j, d)}');
    expect(src).not.toContain('s.repBtns');
    expect(src).toContain('<PastillesSeries');
    expect(src).toContain('<PastillesConseils ex={cx}');
    expect(src).toContain('<BoutonSon t={t} size={mini ? 34 : TAILLE_ROND} style={s.sonImage} />');
    expect(src).toContain("t('muscu.serie_total', {");
    // Total des séances sans flamme : elle veut dire « semaines d'affilée » (lot 2, 23/12)
    expect(src).not.toContain('🔥 ${t(\'muscu.serie');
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
