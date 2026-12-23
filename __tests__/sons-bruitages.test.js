// Bruitages : service commun (lib/natif/sons.js), réglage « Sons », tic-tac des minuteurs
// (lib/natif/sonsMinuteur.js) et sons de la liste (lib/natif/sonsListe.js).
const stockage = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (k in stockage ? stockage[k] : null)),
  setItem: jest.fn(async (k, v) => {
    stockage[k] = v;
  }),
  removeItem: jest.fn(async () => {}),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  Vibration: { vibrate: jest.fn() },
  AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
}));

jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => null),
  apiJsonWithStatus: jest.fn(async () => ({ ok: false, status: 500 })),
}));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => null) }));

function monterAudio() {
  const lecteurs = [];
  const audio = {
    createAudioPlayer: jest.fn((src) => {
      const p = {
        src,
        play: jest.fn(),
        pause: jest.fn(),
        seekTo: jest.fn(async () => {}),
        loop: false,
        volume: 1,
      };
      lecteurs.push(p);
      return p;
    }),
    setAudioModeAsync: jest.fn(async () => {}),
  };
  jest.doMock('expo-audio', () => audio);
  return { audio, lecteurs };
}

const haptique = { succes: jest.fn(), leger: jest.fn(), selection: jest.fn() };

beforeEach(() => {
  jest.resetModules();
  jest.useRealTimers();
  Object.keys(stockage).forEach((k) => delete stockage[k]);
  haptique.succes.mockClear();
  jest.doMock('../lib/natif/haptique', () => haptique);
});

describe('service des sons', () => {
  test('les fichiers retenus existent, boucles en wav et le reste en m4a', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '../lib/natif/sons.js'), 'utf8');
    const fichiers = [...src.matchAll(/require\('(\.\.\/\.\.\/assets\/sounds\/[^']+)'\)/g)].map(
      (m) => m[1]
    );
    expect(fichiers.length).toBe(31);
    fichiers.forEach((f) => {
      expect(fs.existsSync(path.join(__dirname, '../lib/natif', f))).toBe(true);
      const boucle = /\/(tictac|tictac_rapide|bulles|poele)\.wav$/.test(f);
      expect(boucle || f.endsWith('.m4a')).toBe(true);
    });
    // les 3 sons choisis ensuite : pause, début du repos, repas mangé
    expect(fichiers).toEqual(
      expect.arrayContaining([
        '../../assets/sounds/cuisine/pause.m4a',
        '../../assets/sounds/muscu/debut_repos.m4a',
        '../../assets/sounds/ui/repas_mange.m4a',
      ])
    );
  });

  test('pause, début du repos et repas mangé : déclarés avec leur durée mesurée', () => {
    monterAudio();
    const s = require('../lib/natif/sons');
    ['pause', 'debut_repos', 'repas_mange'].forEach((n) => {
      expect(s.SONS[n]).toBeDefined();
      expect(s.BOUCLES.has(n)).toBe(false);
    });
    expect(s.dureeSon('pause')).toBe(175);
    expect(s.dureeSon('debut_repos')).toBe(1000);
    expect(s.dureeSon('repas_mange')).toBe(520);
    // chaque son déclaré (hors boucles) a sa durée : rien ne se cale sur la valeur par défaut
    Object.keys(s.SONS)
      .filter((n) => !s.BOUCLES.has(n) && n !== 'tictac')
      .forEach((n) => expect(s.DUREES_MS[n]).toBeGreaterThan(0));
  });

  test('les 3 nouveaux sons jouent, et se taisent réglage « Sons » coupé', async () => {
    const { audio, lecteurs } = monterAudio();
    const s = require('../lib/natif/sons');
    expect(s.jouerSon('pause')).toBe(true);
    expect(s.jouerSon('debut_repos')).toBe(true);
    expect(s.jouerSon('repas_mange')).toBe(true);
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(3);
    lecteurs.forEach((p) => expect(p.play).toHaveBeenCalledTimes(1));
    await s.definirSons(false);
    expect(s.jouerSon('pause')).toBe(false);
    expect(s.jouerSon('debut_repos')).toBe(false);
    expect(s.jouerSon('repas_mange')).toBe(false);
    lecteurs.forEach((p) => expect(p.play).toHaveBeenCalledTimes(1));
  });

  test('lecteurs créés à la demande, un par son, lecture non bloquante', () => {
    const { audio, lecteurs } = monterAudio();
    const s = require('../lib/natif/sons');
    expect(audio.createAudioPlayer).not.toHaveBeenCalled();
    expect(s.jouerSon('go')).toBe(true);
    expect(s.jouerSon('go')).toBe(true);
    expect(s.jouerSon('record')).toBe(true);
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(2);
    expect(lecteurs[0].play).toHaveBeenCalledTimes(2);
    expect(s.jouerSon('inconnu')).toBe(false);
    // mode normal : respecte le mode silencieux
    expect(audio.setAudioModeAsync).toHaveBeenCalledWith(
      expect.objectContaining({ playsInSilentMode: false })
    );
  });

  test('réglage « Sons » coupé : aucun bruitage, mais l’alarme de fin de minuteur sonne (même en silencieux)', async () => {
    const { audio, lecteurs } = monterAudio();
    const s = require('../lib/natif/sons');
    await s.definirSons(false);
    expect(stockage.pearl_list_sons).toBe('0');
    expect(s.jouerSon('go')).toBe(false);
    expect(s.demarrerBoucle('tictac')).toBe(false);
    expect(audio.createAudioPlayer).not.toHaveBeenCalled();
    expect(s.jouerAlarme('timer')).toBe(true);
    expect(audio.setAudioModeAsync).toHaveBeenCalledWith(
      expect.objectContaining({ playsInSilentMode: true })
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(lecteurs[0].play).toHaveBeenCalledTimes(1);
  });

  test('réglage mémorisé relu au démarrage, activé par défaut', async () => {
    monterAudio();
    let s = require('../lib/natif/sons');
    await s.chargerSons();
    expect(s.sonsActifs()).toBe(true);
    stockage.pearl_list_sons = '0';
    jest.resetModules();
    jest.doMock('../lib/natif/haptique', () => haptique);
    monterAudio();
    s = require('../lib/natif/sons');
    await s.chargerSons();
    expect(s.sonsActifs()).toBe(false);
  });

  test('boucles : lancées une fois, arrêtées à la durée et quand le réglage est coupé', async () => {
    jest.useFakeTimers();
    const { lecteurs } = monterAudio();
    const s = require('../lib/natif/sons');
    expect(s.demarrerBoucle('bulles', { dureeMs: 4000 })).toBe(true);
    expect(s.demarrerBoucle('bulles', { dureeMs: 4000 })).toBe(true);
    expect(lecteurs[0].loop).toBe(true);
    expect(lecteurs[0].play).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(4100);
    expect(s.boucleEnCours('bulles')).toBe(false);
    expect(lecteurs[0].pause).toHaveBeenCalled();
    expect(s.demarrerBoucle('go')).toBe(false); // pas une boucle
    s.demarrerBoucle('tictac');
    expect(s.boucleEnCours('tictac')).toBe(true);
    await s.definirSons(false);
    expect(s.boucleEnCours('tictac')).toBe(false);
  });

  test('web et binaire sans expo-audio : rien, sans erreur', () => {
    jest.doMock('react-native', () => ({
      Platform: { OS: 'web' },
      Vibration: { vibrate: jest.fn() },
    }));
    const { audio } = monterAudio();
    const s = require('../lib/natif/sons');
    expect(s.sonsDisponibles()).toBe(false);
    expect(s.jouerSon('go')).toBe(false);
    expect(s.jouerAlarme()).toBe(false);
    expect(audio.createAudioPlayer).not.toHaveBeenCalled();
    jest.resetModules();
    jest.doMock('react-native', () => ({
      Platform: { OS: 'android' },
      Vibration: { vibrate: jest.fn() },
    }));
    jest.doMock('expo-audio', () => {
      throw new Error('absent');
    });
    const s2 = require('../lib/natif/sons');
    expect(() => s2.jouerSon('go')).not.toThrow();
    expect(s2.jouerSon('go')).toBe(false);
  });

  test('séance Muscu ouverte : l’alarme rend le mode séance, pas le mode normal', () => {
    jest.useFakeTimers();
    const { audio } = monterAudio();
    const s = require('../lib/natif/sons');
    s.noterModeSeance(true);
    s.jouerAlarme('timer');
    audio.setAudioModeAsync.mockClear();
    jest.advanceTimersByTime(5000);
    expect(audio.setAudioModeAsync).not.toHaveBeenCalled();
  });
});

describe('cuisine : feedback()', () => {
  test('fin de minuteur = alarme, même réglage « Sons » coupé ; les autres sons suivent le réglage', async () => {
    const { audio } = monterAudio();
    const s = require('../lib/natif/sons');
    const a = require('../services/cookAlerts');
    await s.definirSons(false);
    a.feedback('go');
    expect(audio.createAudioPlayer).not.toHaveBeenCalled();
    a.feedback('timer');
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(1);
    a.feedback('bravo');
    a.feedback('cancel');
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(1);
    await s.definirSons(true);
    a.feedback('bravo');
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(2);
  });

  test('mise en pause : son « pause » et vibration ; reprise : la vibration seule, comme avant', async () => {
    jest.doMock('react-native', () => ({
      Platform: { OS: 'android' },
      Vibration: { vibrate: jest.fn() },
    }));
    const { audio, lecteurs } = monterAudio();
    const { Vibration } = require('react-native');
    const s = require('../lib/natif/sons');
    const a = require('../services/cookAlerts');
    a.feedback('pause');
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(lecteurs[0].src).toBe(s.SONS.pause);
    expect(lecteurs[0].play).toHaveBeenCalledTimes(1);
    expect(Vibration.vibrate).toHaveBeenLastCalledWith([0, 20]);
    Vibration.vibrate.mockClear();
    a.feedback('reprise');
    expect(lecteurs[0].play).toHaveBeenCalledTimes(1);
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(Vibration.vibrate).toHaveBeenLastCalledWith([0, 20]);
    // réglage « Sons » coupé : la pause ne sonne plus
    await s.definirSons(false);
    a.feedback('pause');
    expect(lecteurs[0].play).toHaveBeenCalledTimes(1);
    jest.doMock('react-native', () => ({
      Platform: { OS: 'ios' },
      Vibration: { vibrate: jest.fn() },
      AppState: {
        currentState: 'active',
        addEventListener: jest.fn(() => ({ remove: jest.fn() })),
      },
    }));
  });

  test('web : petit son de pause fabriqué, rien à la reprise ni réglage coupé', async () => {
    jest.doMock('react-native', () => ({
      Platform: { OS: 'web' },
      Vibration: { vibrate: jest.fn() },
    }));
    const osc = [];
    const param = () => ({ setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() });
    global.window = {
      AudioContext: function AudioContext() {
        this.currentTime = 0;
        this.state = 'running';
        this.destination = {};
        this.createOscillator = () => {
          const o = {
            type: '',
            frequency: param(),
            connect: jest.fn(),
            start: jest.fn(),
            stop: jest.fn(),
          };
          osc.push(o);
          return o;
        };
        this.createGain = () => ({ gain: param(), connect: jest.fn() });
      },
    };
    try {
      const s = require('../lib/natif/sons');
      const a = require('../services/cookAlerts');
      a.feedback('pause');
      expect(osc.length).toBe(2);
      a.feedback('reprise');
      expect(osc.length).toBe(2);
      await s.definirSons(false);
      a.feedback('pause');
      expect(osc.length).toBe(2);
    } finally {
      delete global.window;
      // les tests suivants retrouvent le téléphone iOS du haut du fichier
      jest.doMock('react-native', () => ({
        Platform: { OS: 'ios' },
        Vibration: { vibrate: jest.fn() },
        AppState: {
          currentState: 'active',
          addEventListener: jest.fn(() => ({ remove: jest.fn() })),
        },
      }));
    }
  });
});

describe('tic-tac des minuteurs', () => {
  test('son du moment selon le temps restant', () => {
    const m = require('../lib/natif/sonsMinuteur');
    expect(m.sonDuMoment(0)).toBe(null);
    expect(m.sonDuMoment(60000)).toBe('tictac');
    expect(m.sonDuMoment(9000)).toBe('tictac_rapide');
    expect(m.sonDuMoment(2500)).toBe('compte');
  });

  test('ambiance de la cuisson au lancement', () => {
    const { ambianceDe } = require('../lib/natif/sonsMinuteur');
    expect(ambianceDe({ kind: 'eau' }, '')).toBe('bulles');
    expect(ambianceDe({ kind: 'cuisson', starch: true }, '')).toBe('bulles');
    expect(ambianceDe({ kind: 'four' }, 'Faire revenir')).toBe(null);
    expect(ambianceDe({ kind: 'cuisson' }, 'Faire revenir les oignons à la poêle')).toBe('poele');
    expect(ambianceDe(null, 'Laisser mijoter 20 min')).toBe('bulles');
    expect(ambianceDe(null, 'Enfourner 25 min')).toBe(null);
    expect(ambianceDe({ kind: 'repos' }, 'Laisser mijoter')).toBe(null);
    expect(ambianceDe({ kind: 'feu' }, 'Porter l’eau à ébullition')).toBe('bulles');
    expect(ambianceDe(null, 'Couper les tomates')).toBe(null);
  });

  test('un seul tic-tac réglé sur le minuteur le plus proche, 3-2-1 une fois, silence ensuite', () => {
    jest.useFakeTimers();
    const { audio, lecteurs } = monterAudio();
    const s = require('../lib/natif/sons');
    const m = require('../lib/natif/sonsMinuteur');
    const t0 = Date.now();
    m.signalerMinuteurs('a', [{ cle: 'x', finA: t0 + 60000 }]);
    m.signalerMinuteurs('b', [{ cle: 'y', finA: t0 + 15000 }]);
    expect(s.boucleEnCours('tictac')).toBe(true);
    expect(m._pas(t0 + 8000)).toBe('tictac_rapide');
    expect(s.boucleEnCours('tictac')).toBe(false);
    expect(s.boucleEnCours('tictac_rapide')).toBe(true);
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(2); // tictac, tictac_rapide
    expect(m._pas(t0 + 12500)).toBe('compte');
    expect(m._pas(t0 + 13500)).toBe('compte');
    expect(audio.createAudioPlayer).toHaveBeenCalledTimes(3); // + compte_321
    expect(lecteurs[2].play).toHaveBeenCalledTimes(1);
    // le minuteur y est fini : retour au tic-tac lent sur x
    expect(m._pas(t0 + 16000)).toBe('tictac');
    m.retirerMinuteurs('a');
    m.retirerMinuteurs('b');
    expect(s.boucleEnCours('tictac')).toBe(false);
    m._resetSonsMinuteurPourTests();
  });

  test('reprise à 2 s de la fin : pas de 3-2-1 ; réglage coupé : aucun tic-tac', async () => {
    jest.useFakeTimers();
    monterAudio();
    const s = require('../lib/natif/sons');
    const m = require('../lib/natif/sonsMinuteur');
    const t0 = Date.now();
    m.signalerMinuteurs('a', [{ cle: 'x', finA: t0 + 2000 }]);
    expect(s.boucleEnCours('tictac')).toBe(false);
    m._resetSonsMinuteurPourTests();
    await s.definirSons(false);
    m.signalerMinuteurs('a', [{ cle: 'x', finA: t0 + 60000 }]);
    expect(s.boucleEnCours('tictac')).toBe(false);
    m._resetSonsMinuteurPourTests();
  });

  test('lancement : remontage puis ambiance quelques secondes', () => {
    jest.useFakeTimers();
    monterAudio();
    const s = require('../lib/natif/sons');
    const m = require('../lib/natif/sonsMinuteur');
    m.sonLancement('poele');
    expect(s.boucleEnCours('poele')).toBe(true);
    jest.advanceTimersByTime(m.AMBIANCE_MS + 10);
    expect(s.boucleEnCours('poele')).toBe(false);
  });
});

describe('liste : article coché', () => {
  test('son de coche, liste terminée au dernier, rien en décochant', () => {
    const { sonDeCoche } = require('../lib/natif/sonsListe');
    const items = [
      { id: 1, crossed: false },
      { id: 2, crossed: false },
      { id: 3, crossed: true },
    ];
    expect(sonDeCoche(items, (x) => x.id === 1)).toBe('coche_article');
    expect(sonDeCoche(items, (x) => x.id === 3)).toBe(null);
    expect(sonDeCoche(items, (x) => x.id === 9)).toBe(null);
    expect(
      sonDeCoche(
        [
          { id: 1, crossed: true },
          { id: 2, crossed: false },
        ],
        (x) => x.id === 2
      )
    ).toBe('liste_terminee');
  });

  test('liste terminée : vibration de réussite en plus', () => {
    monterAudio();
    const { jouerCoche } = require('../lib/natif/sonsListe');
    expect(jouerCoche([{ id: 1, crossed: false }, { id: 2 }], (x) => x.id === 1)).toBe(
      'coche_article'
    );
    expect(haptique.succes).not.toHaveBeenCalled();
    expect(jouerCoche([{ id: 1, crossed: false }], (x) => x.id === 1)).toBe('liste_terminee');
    expect(haptique.succes).toHaveBeenCalledTimes(1);
  });
});

describe('sons branchés à leur moment', () => {
  const fs = require('fs');
  const path = require('path');
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  test.each([
    [
      'components/menus/CookMode.js',
      [
        "jouerSon('swoosh')",
        "jouerSon('cancel')",
        "jouerSon('go')",
        'sonLancement(',
        'useSonsMinuteurs(',
        "if (cur.endAt) jouerSon('pause')",
      ],
    ],
    [
      'components/menus/KitchenMode.js',
      [
        "feedback('swoosh')",
        "jouerSon('go')",
        'sonLancement(',
        'useSonsMinuteurs(',
        "enPause ? 'pause' : 'reprise'",
        "SRef.current.pz ? 'reprise' : 'pause'",
      ],
    ],
    [
      'components/menus/MinuteursLibres.js',
      [
        'sonLancement(null)',
        "jouerSon('cancel')",
        'useSonsMinuteurs(',
        "if (m.endAt) jouerSon('pause')",
      ],
    ],
    [
      'components/menus/gouts/MinuteurEtape.js',
      [
        'sonLancement(null)',
        "jouerSon('cancel')",
        'useSonsMinuteurs(',
        "m.endAt)) jouerSon('pause')",
      ],
    ],
    ['components/menus/cuisine/Prep.js', ["jouerSon('plop')"]],
    ['components/menus/RecipeScreen.js', ["jouerSon('plop')"]],
    ['components/menus/muscu/SeanceParts.js', ["jouerSon('fin_repos')"]],
    [
      'components/menus/muscu/WorkoutScreen.js',
      [
        "jouerSon('record')",
        "'serie_derniere' : 'serie_validee'",
        "jouerSon('echauffement_fini')",
        "jouerSon('fin_seance')",
        "jouerSon('debut_seance')",
        "jouerSon('debut_repos')",
      ],
    ],
    [
      'components/menus/muscu/PlayerLandscape.js',
      [
        "jouerSon('record')",
        "'serie_derniere' : 'serie_validee'",
        "jouerSon('fin_repos')",
        "jouerSon('debut_repos')",
      ],
    ],
    ['components/menus/suivi/AujourdhuiScreen.js', ["jouerSon('repas_mange')"]],
    ['components/menus/suivi/CaseMange.js', ["jouerSon('repas_mange')"]],
    ['components/menus/muscu/RubanElan.js', ["jouerSon('objectif_semaine')"]],
    ['components/menus/muscu/MedaillesSerie.js', ["jouerSon('medaille')"]],
    ['components/menus/muscu/CompositionProgramme.js', ["jouerSon('programme_pret')"]],
    ['screens/list/ListScreen.js', ['jouerCoche(']],
    ['screens/cart/OrderTracker.js', ["jouerSon('commande_passee')"]],
  ])('%s', (f, attendus) => {
    const src = lire(f);
    attendus.forEach((a) => expect(src).toContain(a));
  });

  test('pause : rien de plus à la reprise (KitchenMode lit l’état avant la bascule)', () => {
    const src = lire('components/menus/KitchenMode.js');
    expect(src).toMatch(/const enPause = !!x && x\.s === 'run' && !x\.pz;/);
    expect(src).toMatch(/const enPause = !!c && !c\.ok && !c\.pz;/);
    expect(src).not.toMatch(/toggle(Step|Cook|All)\(St(, [ik])?\), 'pause'/);
  });

  test('début du repos (portrait) : après le son de série, annulé si le repos est passé ou l’écran démonté', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    // feedback rend le son joué, le délai part de sa durée
    expect(src).toContain("return 'record';");
    expect(src).toContain('const sonSerie = feedback(');
    expect(src).toContain('(apres ? dureeSon(apres) : 0) + 80');
    expect(src).toContain("if (r && r.at === at && r.gel == null) jouerSon('debut_repos')");
    expect(src).toContain('useEffect(() => () => clearTimeout(sonReposRef.current), [])');
    expect(src).toContain(
      'sonDebutRepos(startRest(restAfter(ref.current, i, j, nxt), i, false), sonSerie)'
    );
    // séance finie (pas de repos) : doFinish avant, aucun son de début de repos
    const v = src.slice(src.indexOf('const validate = '), src.indexOf('const onDonePress'));
    expect(v.indexOf('doFinish();')).toBeGreaterThan(-1);
    expect(v.indexOf('doFinish();')).toBeLessThan(v.indexOf('sonDebutRepos('));
  });

  test('début du repos (paysage) : après le son de série, voix « repos » après lui seulement sons actifs', () => {
    const src = lire('components/menus/muscu/PlayerLandscape.js');
    const c = src.slice(
      src.indexOf('const complete = useCallback'),
      src.indexOf('// Horloge des répétitions')
    );
    expect(c).toContain('const apresSerie = dureeSon(sonSerie) + 80;');
    expect(c).toContain("if (phaseRef.current === 'rest') jouerSon('debut_repos');");
    expect(c).toContain("say('repos', apresSerie + dureeSon('debut_repos') + 150);");
    expect(c).toContain("} else say('repos', 700);");
    // dernière série : finishAll et retour, avant tout son de repos
    expect(c.indexOf('finishAll();')).toBeLessThan(c.indexOf("jouerSon('debut_repos')"));
    // repos passé ou lecteur fermé : délai annulé
    const skip = src.slice(src.indexOf('const skipRest = '), src.indexOf('const addRest = '));
    expect(skip).toContain('clearTimeout(sonReposRef.current)');
    expect(src).toContain('useEffect(() => () => clearTimeout(sonReposRef.current), [])');
  });

  test('repas mangé : seulement en cochant, jamais à la fin du mode cuisine (bravo y joue)', () => {
    const auj = lire('components/menus/suivi/AujourdhuiScreen.js');
    expect(auj).toMatch(/\)\) selection\(\);\s*else \{\s*leger\(\);\s*jouerSon\('repas_mange'\);/);
    const cm = lire('components/menus/suivi/CaseMange.js');
    expect(cm).toMatch(
      /if \(!on\) \{[\s\S]*?jouerSon\('repas_mange'\)[\s\S]*?\}\s*basculerRepasPlan/
    );
    expect(lire('components/menus/useCuisineFinie.js')).not.toContain('repas_mange');
  });
});
