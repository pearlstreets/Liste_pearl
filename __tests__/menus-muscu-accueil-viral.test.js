// Accueil Muscu v2 : fonctions pures de la série (paliers, danger, séries, accroche, message d'élan), décision
// « jouer une fois par jour » après lecture du réglage, et rendu de l'onglet Aujourd'hui (héros sombre, ruban
// d'élan, sections dans l'ordre) dans chaque état.
jest.mock('react-native', () => {
  const R = require('react');
  const hote =
    (tag) =>
    ({ children, accessibilityLabel }) =>
      R.createElement(
        tag,
        accessibilityLabel ? { 'aria-label': accessibilityLabel } : null,
        children
      );
  class Value {
    constructor(v) {
      this.v = v;
    }
    setValue(v) {
      this.v = v;
    }
    interpolate() {
      return this;
    }
    addListener() {
      return 1;
    }
    removeListener() {}
    stopAnimation() {}
  }
  const anim = () => ({ start() {}, stop() {} });
  const ease = () => () => 0;
  return {
    Platform: { OS: 'ios', select: (o) => o.ios },
    StyleSheet: { create: (x) => x, hairlineWidth: 0.5, absoluteFill: {} },
    I18nManager: { isRTL: false },
    AccessibilityInfo: {},
    Share: { share: jest.fn() },
    Animated: {
      Value,
      View: hote('div'),
      timing: anim,
      spring: anim,
      sequence: anim,
      loop: anim,
    },
    Easing: { out: ease, inOut: ease, bezier: ease, cubic: 0, quad: 0 },
    View: hote('div'),
    Text: hote('span'),
    TouchableOpacity: (p) => {
      if (p.accessibilityLabel) mockAppuis[p.accessibilityLabel] = p.onPress;
      return hote('div')(p);
    },
    ScrollView: hote('div'),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));
jest.mock('../components/ui/anim', () => ({ Celebration: () => null, RESSORT_REBOND: {} }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/ui/marche', () => ({
  MARCHE: {
    accent: '#D7F25C',
    surAccent: '#14160A',
    card: '#FFF',
    terra: '#4F6B00',
    terraSoft: '#F1F8D9',
  },
  RAYON: { petit: 12, carte: 20, bouton: 14 },
  TYPO: { boutonPetit: {} },
  ESPACE: { xs: 4, s: 8, m: 12, l: 16, xl: 24 },
  TAILLES: { bouton: 52 },
}));
jest.mock('../components/ui/apparence', () => ({ SOMBRE: false, creerStyles: (f) => f() }));
jest.mock('../components/ui/TexteEquilibre', () => {
  const R = require('react');
  return ({ children }) => R.createElement('span', null, children);
});
// Boutons ronds rendus : libellé -> onPress, pour simuler un appui.
const mockAppuis = {};
jest.mock('../components/menus/muscu/kit', () => {
  const R = require('react');
  const boite = ({ children }) => R.createElement('div', null, children);
  const bouton = ({ label }) => R.createElement('button', null, label);
  return {
    A: {
      green: '#4AA552',
      greenText: '#2F7D38',
      ink: '#14211A',
      muted: '#5F6B62',
      line: '#E3E6E1',
      rest: '#F1EBDD',
    },
    TYPE: { label: {}, title: {}, small: {} },
    MARCHE: { accent: '#D7F25C', surAccent: '#14160A', card: '#FFF', terraSoft: '#F1F8D9' },
    MAX_FONT: 1.3,
    Card: boite,
    HeroCard: boite,
    RingTimer: boite,
    Sheet: () => null,
    BlackButton: bouton,
    TextLink: ({ label, onPress }) => {
      mockAppuis[label] = onPress;
      return R.createElement('button', null, label);
    },
    MuscleTag: ({ label }) => R.createElement('i', null, label),
    Bar: () => R.createElement('hr'),
    IconBtn: ({ label, onPress }) => {
      mockAppuis[label] = onPress;
      return null;
    },
    ask: jest.fn(),
    useRangeeSens: () => null,
  };
});
jest.mock('../components/menus/ShareLink', () => {
  const R = require('react');
  return ({ label, message }) => R.createElement('a', { title: message }, label);
});
jest.mock('../services/partageMenus', () => ({
  claimProposal: jest.fn(() => Promise.resolve(false)),
}));
jest.mock('../lib/natif/haptique', () => ({ leger: jest.fn(), succes: jest.fn() }));
jest.mock('../components/menus/suivi/AvisLecture', () => () => null);
jest.mock('../components/menus/CarteReprise', () => () => null);
jest.mock('../components/menus/personnes/usePersonnes', () => () => ({}));
jest.mock('../components/menus/muscu/NutritionPanel', () => () => null);
jest.mock('../components/menus/muscu/MonteeCard', () => ({
  __esModule: true,
  default: () => null,
  stepLabel: () => '',
}));
jest.mock('../components/menus/muscu/ExerciseDetail', () => () => null);
jest.mock('../components/menus/muscu/CoachsPearl', () => () => null);
jest.mock('../components/menus/muscu/SallesPearl', () => () => null);
jest.mock('../components/menus/muscu/AnimLoop', () => ({ AnimPoster: () => null }));
jest.mock('../components/menus/muscu/progres/AlerteFatigue', () => () => null);
jest.mock('../components/menus/muscu/progres/CarteRecup', () => () => null);
// Pour le vrai MuscuContext du test de l'eau.
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => ({}) }));
jest.mock('../services/menusSync', () => ({
  onMenusRemoteChange: () => () => {},
  lireMoiDuCompte: async () => null,
}));
jest.mock('../lib/menus/muscuAnim', () => ({ animFor: () => null, persoDe: () => 'f', PERSO_DEFAUT: 'f' }));

let mockCtx = {};
jest.mock('../components/menus/muscu/MuscuContext', () => ({ useMuscu: () => mockCtx }));

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const {
  PALIERS,
  prochainPalier,
  palierAtteint,
  serieEnDanger,
  totalSeries,
  accrocheEtat,
  accrocheTexte,
  messageElan,
} = require('../lib/menus/muscuSerie');
const RN = require('react-native');
const {
  unJourUneFois,
  oublierAnimations,
  oublierMouvement,
  lireMouvement,
  deciderJeu,
  useJouerUneFois,
  DELAI_LECTURE_MS,
} = require('../components/menus/muscu/useMouvementReduit');
const useMouvementReduit = require('../components/menus/muscu/useMouvementReduit').default;
const WeekPanel = require('../components/menus/muscu/WeekPanel').default;

describe('paliers de série', () => {
  test('prochain palier strictement au dessus, rien au delà de 26', () => {
    expect(PALIERS).toEqual([2, 4, 8, 12, 26]);
    expect(prochainPalier(0)).toEqual({ palier: 2, reste: 2 });
    expect(prochainPalier(2)).toEqual({ palier: 4, reste: 2 });
    expect(prochainPalier(11)).toEqual({ palier: 12, reste: 1 });
    expect(prochainPalier(26)).toBeNull();
    expect(prochainPalier(40)).toBeNull();
    expect(prochainPalier('abc')).toEqual({ palier: 2, reste: 2 });
  });
  test('palier atteint : le plus haut sous la série', () => {
    expect(palierAtteint(0)).toBe(0);
    expect(palierAtteint(1)).toBe(0);
    expect(palierAtteint(5)).toBe(4);
    expect(palierAtteint(30)).toBe(26);
    expect(palierAtteint(undefined)).toBe(0);
  });
});

describe('série en danger', () => {
  const base = {
    semaines: 3,
    seances: 0,
    aujourdHuiDernierJourPrevu: true,
    faite: false,
    active: false,
  };
  test('dernier jour prévu, rien cette semaine : en danger', () => {
    expect(serieEnDanger(base)).toBe(true);
  });
  test('jamais sans série, avec une séance, faite, en cours ou un autre jour', () => {
    expect(serieEnDanger({ ...base, semaines: 0 })).toBe(false);
    expect(serieEnDanger({ ...base, seances: 1 })).toBe(false);
    expect(serieEnDanger({ ...base, faite: true })).toBe(false);
    expect(serieEnDanger({ ...base, active: true })).toBe(false);
    expect(serieEnDanger({ ...base, aujourdHuiDernierJourPrevu: false })).toBe(false);
    expect(serieEnDanger()).toBe(false);
  });
});

describe('séries et accroche', () => {
  test('somme des séries prescrites, valeurs absurdes ignorées', () => {
    expect(totalSeries([{ n: 3 }, { n: 4 }, { n: 'x' }, null, { n: -2 }])).toBe(7);
    expect(totalSeries(null)).toBe(0);
  });
  test('accroche : zéro, reste, objectif atteint', () => {
    expect(accrocheEtat({ semaines: 0, seances: 0, objectif: 4 })).toEqual({
      etat: 'zero',
      reste: 4,
    });
    expect(accrocheEtat({ semaines: 2, seances: 1, objectif: 4 })).toEqual({
      etat: 'reste',
      reste: 3,
    });
    expect(accrocheEtat({ semaines: 2, seances: 4, objectif: 4 })).toEqual({
      etat: 'ok',
      reste: 0,
    });
    expect(accrocheTexte({ etat: 'reste', reste: 2 })).toEqual([
      'muscu.serie_accroche_reste',
      { count: 2 },
    ]);
    expect(accrocheTexte({ etat: 'zero' })[0]).toBe('muscu.serie_accroche_zero');
    expect(accrocheTexte(null)[0]).toBe('muscu.serie_accroche_ok');
  });
  test('animation jouée une seule fois par clé', () => {
    oublierAnimations();
    expect(unJourUneFois('2026-12-14:x')).toBe(true);
    expect(unJourUneFois('2026-12-14:x')).toBe(false);
    expect(unJourUneFois('')).toBe(false);
  });
  test("message d'élan : danger, objectif atteint, médaille proche, séances qui restent, rien à zéro", () => {
    expect(messageElan({ semaines: 3, seances: 0, objectif: 4, danger: true }).cle).toBe(
      'muscu.serie_danger'
    );
    expect(messageElan({ semaines: 3, seances: 4, objectif: 4 }).cle).toBe(
      'muscu.serie_accroche_ok'
    );
    expect(messageElan({ semaines: 3, seances: 1, objectif: 4 })).toEqual({
      cle: 'muscu.elan_medaille',
      opts: { p: 4 },
    });
    expect(messageElan({ semaines: 2, seances: 1, objectif: 4 })).toEqual({
      cle: 'muscu.serie_accroche_reste',
      opts: { count: 3 },
    });
    expect(messageElan({ semaines: 0, seances: 0, objectif: 4 })).toBeNull();
    expect(messageElan()).toBeNull();
  });
});

describe('réglage « réduire les animations » et décision de jeu', () => {
  beforeEach(() => {
    oublierAnimations();
    oublierMouvement();
    delete RN.AccessibilityInfo.isReduceMotionEnabled;
  });

  test('réglage lu en retard : aucune animation jouée avant la lecture', () => {
    // Premier rendu avant la réponse : réglage null, rien n'est décidé, la clé reste libre.
    let vu = 'pas rendu';
    let jouer = 'pas rendu';
    const Sonde = () => {
      vu = useMouvementReduit();
      jouer = useJouerUneFois('2026-12-14:entree', vu);
      return null;
    };
    renderToStaticMarkup(React.createElement(Sonde));
    expect(vu).toBeNull();
    expect(jouer).toBe(false);
    expect(deciderJeu({ reduit: null, cle: '2026-12-14:entree' })).toBe(false);
    // Lu à temps et faux : joue une seule fois ; lu trop tard : ne joue plus.
    expect(deciderJeu({ reduit: false, cle: '2026-12-14:entree', attenteMs: 100 })).toBe(true);
    expect(deciderJeu({ reduit: false, cle: '2026-12-14:entree' })).toBe(false);
    expect(
      deciderJeu({ reduit: false, cle: '2026-12-14:tard', attenteMs: DELAI_LECTURE_MS + 1 })
    ).toBe(false);
    expect(deciderJeu({ reduit: false, cle: '2026-12-14:inactif', actif: false })).toBe(false);
  });

  test("mouvement réduit = vrai : la clé du jour n'est pas consommée", () => {
    expect(deciderJeu({ reduit: true, cle: '2026-12-14:serie' })).toBe(false);
    expect(unJourUneFois('2026-12-14:serie')).toBe(true);
  });

  test('lecture du réglage : refus ou fonction absente = animations permises (faux)', async () => {
    await expect(lireMouvement()).resolves.toBe(false);
    oublierMouvement();
    RN.AccessibilityInfo.isReduceMotionEnabled = () => Promise.reject(new Error('non'));
    await expect(lireMouvement()).resolves.toBe(false);
    oublierMouvement();
    RN.AccessibilityInfo.isReduceMotionEnabled = () => Promise.resolve(true);
    await expect(lireMouvement()).resolves.toBe(true);
  });
});

// Rendu de l'accueil (lundi 14/12/2026) avec un vrai programme et le vrai plan de la semaine.
const TODAY = '2026-12-14';
const at = (date) => new Date(`${date}T10:00:00`).getTime();
const seance = (id, date, reps) => ({
  id,
  dayId: 'j1',
  date,
  startedAt: at(date),
  endedAt: at(date) + 3600000,
  exercises: [{ exId: 'pompes', sets: [{ kg: 0, reps, done: true }] }],
});
const exo = (exId) => ({ exId, sets: 3, repsMin: 8, repsMax: 12, rest: 90 });
const PROGRAMME = {
  days: [
    {
      id: 'j1',
      name: 'Haut du corps',
      split: 'upper',
      exercises: [exo('pompes'), exo('pompes-pike')],
    },
    { id: 'j2', name: 'Bas du corps', split: 'lower', exercises: [exo('pompes')] },
  ],
};
const t = (k, o) => {
  if (o && typeof o === 'object') {
    const v = Object.keys(o)
      .filter((x) => x !== 'defaultValue')
      .map((x) => `${x}=${o[x]}`)
      .join(',');
    return v ? `${k}(${v})` : k;
  }
  return k;
};
const contexte = (over) => ({
  t,
  profile: { trainDays: 4, trainHour: 18, sleepHour: 23, moves: {}, water: {} },
  program: PROGRAMME,
  log: [],
  active: null,
  start: jest.fn(),
  dayName: (d) => (d && d.name) || 'Séance',
  exName: (id) => id,
  weekdays: [0, 2, 4, 6],
  whereOf: () => 'maison',
  snapFor: () => null,
  fmt: (n) => String(n),
  regenerate: jest.fn(),
  exerciseById: require('../lib/menus/muscuExercises').exerciseById,
  today: TODAY,
  recovery: {},
  muscleName: (m) => m,
  addWaterGlass: jest.fn(),
  skipSession: jest.fn(),
  unskipSession: jest.fn(),
  moveSession: jest.fn(),
  unmoveSession: jest.fn(),
  adaptDay: (d) => d,
  discard: jest.fn(),
  lecture: false,
  ...over,
});
const rendre = (over, props) => {
  mockCtx = contexte(over);
  return renderToStaticMarkup(
    React.createElement(WeekPanel, {
      vue: 'aujourdhui',
      onOpenWorkout: jest.fn(),
      onOpenProgres: jest.fn(),
      onCreateProgram: jest.fn(),
      focused: true,
      ...props,
    })
  );
};

// Carte unique « Cette semaine » (série, jours, médaille), puis raccourcis sans titre, suivi et progression.
const SECTIONS = [
  'days.short.0',
  'muscu.section_medailles',
  '<nav>raccourcis</nav>',
  'muscu.section_suivi',
  'muscu.section_progression',
];
// Poids connu : objectif d'eau calculé, la carte des verres s'affiche.
const PROFIL_POIDS = { trainDays: 4, trainHour: 18, sleepHour: 23, moves: {}, water: {}, weightKg: 70 };
const avecEntrees = { entrees: React.createElement('nav', null, 'raccourcis') };
const LOG_2_SEMAINES = [
  seance('a', '2026-11-30', 10),
  seance('b', '2026-12-08', 12),
  seance('c', '2026-12-10', 14),
];

describe('accueil Aujourd’hui v2', () => {
  beforeEach(() => {
    oublierAnimations();
    oublierMouvement();
  });

  test('ordre des sections : carte de la semaine (série, jours, médaille) toujours en haut, héros, raccourcis, suivi, progression', () => {
    const html = rendre({ log: LOG_2_SEMAINES, plan: { days: [] }, profile: PROFIL_POIDS }, avecEntrees);
    const pos = ['muscu.serie_a11y', ...SECTIONS.slice(0, 2), 'muscu.wk_start', ...SECTIONS.slice(2)].map((k) => html.indexOf(k));
    pos.forEach((p) => expect(p).toBeGreaterThanOrEqual(0));
    expect([...pos].sort((x, y) => x - y)).toEqual(pos);
    // Ancienne ligne de semaine et ancien titre de la semaine retirés.
    expect(html).not.toContain('muscu.v2_yourWeek');
    expect(html).not.toContain('muscu.pr_thisWeek');
  });

  test('jours : sablier seulement si la séance est commencée, plus jamais de rond en pointillés', () => {
    const lire = (f) =>
      require('fs').readFileSync(
        require('path').join(__dirname, '../components/menus/muscu', f),
        'utf8'
      );
    const src = lire('WeekPanel.js');
    const jour = lire('JourSemaine.js');
    expect(jour).toContain(
      "name={enCours ? 'hourglass-outline' : vide ? 'add' : yoga ? 'body-outline' : 'barbell-outline'}"
    );
    expect(src).toContain('enCours={i === todayIdx && !!active && !doneByDay[i]}');
    expect(jour).toContain('style={[s.jour, today && s.jourAuj]}');
    expect(jour).not.toContain('dashed');
    // Onglet Programme : mêmes jours, même composant.
    expect(lire('ProgramPanel.js')).toContain('enCours={jour && !!active && !r.done}');
    // Sablier et lune sur rond blanc ; haltère toujours sur rond vert fluo.
    expect(jour).toContain(
      "fait ? s.dFait : state === 'train' && !enCours ? s.dPrevu : today && s.dAuj"
    );
  });

  test('séance du jour : compteurs, bouton, médailles, palier', () => {
    const html = rendre({ log: LOG_2_SEMAINES });
    // Ruban : 2 semaines d'affilée, 0 séance sur 4 cette semaine, message des séances qui restent.
    expect(html).toContain('muscu.serie_a11y(count=2,n=0,goal=4)');
    expect(html).toContain('muscu.serie_accroche_reste(count=4)');
    // Héros : compteurs (min, exercices, séries) et bouton Commencer ; après Haut du corps, Bas du corps.
    expect(html).toContain('muscu.serie_unite_min');
    expect(html).toContain('muscu.serie_unite_exos(count=1)');
    expect(html).toContain('muscu.serie_unite_series(count=3)');
    expect(html).toContain('muscu.wk_start');
    expect(html).toContain('Bas du corps');
    expect(html).toContain('muscu.hero_showExercises(n=1)');
    // Série en titre de la carte, bandeau de la prochaine médaille (4 semaines, un seul nombre) ; objectif pas atteint :
    // pas de partage. Plus de carrousel sur l'accueil (record et total restent dans Progrès).
    expect(html).toContain('muscu.serie_medaille_semaines(count=2,n=2)');
    expect(html).toContain('muscu.serie_prochain(count=4)');
    expect(html).not.toContain('muscu.serie_palier');
    expect(html).not.toContain('muscu.serie_medaille_total');
    expect(html).not.toContain('muscu.av_st_times');
    expect(html).not.toContain('muscu.serie_partager');
  });

  test('série à 0 : lancez votre série, ni palier ni partage ni record', () => {
    const html = rendre({ log: [] });
    expect(html).toContain('muscu.serie_a11y(count=0,n=0,goal=4)');
    expect(html).toContain('muscu.serie_lancez');
    expect(html).toContain('muscu.serie_accroche_zero');
    // Aucun palier tant que la série n'a pas commencé : un seul message.
    expect(html).not.toContain('muscu.section_medailles');
    expect(html).not.toContain('muscu.serie_prochain');
    expect(html).not.toContain('muscu.serie_medaille_total');
    expect(html).not.toContain('muscu.serie_record_');
    expect(html).not.toContain('muscu.serie_partager');
    expect(html).toContain('muscu.wk_start');
  });

  test('sans programme : Créer mon programme, ni ruban ni semaine ni médailles, raccourcis et eau gardés', () => {
    const html = rendre({ program: null, log: [], profile: PROFIL_POIDS }, avecEntrees);
    expect(html).toContain('muscu.td_noProgram');
    expect(html).toContain('muscu.hero_noProgramSub');
    expect(html).toContain('muscu.td_create');
    expect(html).not.toContain('muscu.serie_a11y');
    expect(html).not.toContain('muscu.section_semaine');
    expect(html).not.toContain('muscu.section_medailles');
    expect(html).not.toContain('muscu.section_progression');
    expect(html).toContain('<nav>raccourcis</nav>');
    expect(html).toContain('muscu.section_suivi');
  });

  test('séance en cours : Reprendre et Abandonner', () => {
    const html = rendre({ active: { ...PROGRAMME.days[0], startedAt: at(TODAY) } });
    expect(html).toContain('muscu.av_today_inProgress');
    expect(html).toContain('muscu.serie_reprendre');
    expect(html).toContain('muscu.wk_discard_ok');
  });

  test('séance du jour faite : coche, bravo et partage de la série', () => {
    const html = rendre({ log: [seance('z', '2026-12-07', 12), seance('d', TODAY, 12)] });
    expect(html).toContain('muscu.serie_faite');
    expect(html).toContain('muscu.serie_partager');
    expect(html).not.toContain('muscu.wk_start');
  });

  test('objectif de la semaine atteint : message et partage dans le ruban', () => {
    const log = [
      seance('z', '2026-12-07', 12),
      seance('a', '2026-12-14', 10),
      seance('b', '2026-12-15', 10),
      seance('c', '2026-12-16', 10),
      seance('d', '2026-12-17', 10),
    ];
    const html = rendre({ today: '2026-12-18', log });
    expect(html).toContain('muscu.serie_accroche_ok');
    expect(html).toContain('muscu.serie_partager');
  });

  test('jour de repos : récupération, conseils, prochaine séance', () => {
    // Mardi 15/12 : pas d'entraînement prévu (lundi, mercredi, vendredi, dimanche), séance faite lundi.
    const html = rendre({ today: '2026-12-15', log: [seance('d', TODAY, 12)] });
    expect(html).toContain('muscu.av_today_recovery');
    expect(html).toContain('muscu.av_today_restDay');
    expect(html).toContain('muscu.av_today_nextTomorrow');
    expect(html).toContain('muscu.av_today_trainAnyway');
    // Lien discret, pas de gros bouton ; la série est rassurée.
    expect(html).toContain('muscu.serie_repos');
    expect(html).not.toContain('muscu.serie_repos_zero');
    expect(html).not.toContain('muscu.serie_accroche_reste');
    const debut = rendre({ today: '2026-12-15', log: [] });
    expect(debut).toContain('muscu.serie_repos_zero');
  });

  test('lecture seule : ni bouton de séance ni partage', () => {
    const html = rendre({
      log: [seance('z', '2026-12-07', 12), seance('d', TODAY, 12)],
      lecture: true,
    });
    expect(html).toContain('muscu.serie_a11y');
    expect(html).not.toContain('muscu.serie_partager');
    const html2 = rendre({ log: [], lecture: true });
    expect(html2).not.toContain('muscu.wk_start');
  });

  test('série en danger : dernier jour prévu de la semaine, rien de fait', () => {
    // Dimanche 20/12 (dernier jour prévu), une séance la semaine précédente.
    const html = rendre({ today: '2026-12-20', log: [seance('a', '2026-12-10', 12)] });
    expect(html).toContain('muscu.serie_danger(count=1)');
  });
});

describe("eau : un verre ou une bouteille de 1 L", () => {
  const S = require('../lib/menus/suivi');
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  const stock = new Map();

  // addWaterGlass du vrai contexte Muscu (écrit dans MENUS_SUIVI), pas un mock.
  const vraiContexte = () => {
    const { MuscuProvider, useMuscu } = jest.requireActual('../components/menus/muscu/MuscuContext');
    let v = null;
    const Lire = () => {
      v = useMuscu();
      return null;
    };
    renderToStaticMarkup(React.createElement(MuscuProvider, null, React.createElement(Lire)));
    return v;
  };
  const appuyer = async (cle) => {
    const suivi = await S.lireSuivi();
    const jour = suivi.jours[TODAY];
    rendre(
      { addWaterGlass: vraiContexte().addWaterGlass, profile: PROFIL_POIDS },
      {
        suiviJour: {
          eau: jour ? jour.eau : undefined,
          ajouterEau: (delta, base) => S.modifierSuivi((x) => S.addEau(x, TODAY, delta, base)),
        },
      }
    );
    mockAppuis[cle]();
    return ((await S.lireSuivi()).jours[TODAY] || {}).eau || 0;
  };

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.setSystemTime(new Date(`${TODAY}T10:00:00`));
    stock.clear();
    S._reinitialiserSuivi();
    AsyncStorage.getItem.mockImplementation(async (k) => (stock.has(k) ? stock.get(k) : null));
    AsyncStorage.setItem.mockImplementation(async (k, v) => {
      stock.set(k, v);
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    AsyncStorage.getItem.mockImplementation(() => Promise.resolve(null));
    AsyncStorage.setItem.mockImplementation(() => Promise.resolve());
  });

  test('+ 1 verre = 25 cl, + 1 bouteille = 1 L, retirer jamais sous zéro, 40 verres au plus', async () => {
    const verre = 'muscu.eau_verre, muscu.eau_verreTaille';
    const bouteille = 'muscu.eau_bouteille, muscu.eau_bouteilleTaille';
    const retirer = 'muscu.planning_waterLess';
    expect(await appuyer(verre)).toBe(1);
    expect(await appuyer(bouteille)).toBe(5);
    expect(await appuyer(retirer)).toBe(4);
    for (let i = 0; i < 4; i += 1) await appuyer(retirer);
    // Plus rien à retirer : le lien disparaît, l'ancien appui n'enlève rien.
    expect(await appuyer(retirer)).toBe(0);
    for (let i = 0; i < 12; i += 1) await appuyer(bouteille);
    expect(await appuyer(verre)).toBe(40);
  });

  test('bouteille de 1 L écrite dans les 13 langues', () => {
    for (const l of ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh']) {
      const m = require(`../locales/${l}.json`);
      const textes = JSON.stringify(m);
      for (const k of ['eau_verre', 'eau_verreTaille', 'eau_bouteille', 'eau_annuler'])
        expect(textes).toContain(`"${k}":`);
      expect(textes).toMatch(/"eau_bouteilleTaille":"1 /);
    }
  });
});
