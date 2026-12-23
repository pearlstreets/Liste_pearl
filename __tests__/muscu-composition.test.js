// Démarrage Muscu en étapes : mesures valides, fiche envoyée, retour d'étape, pourcentage et lignes de la
// composition animée, besoin en kcal affiché.
jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (o) => o.ios },
  StyleSheet: { create: (x) => x, hairlineWidth: 0.5, absoluteFill: {} },
  Alert: { alert: jest.fn() },
  Keyboard: { addListener: () => ({ remove() {} }), dismiss: jest.fn() },
  I18nManager: { isRTL: false },
  Animated: { Value: function Value() {}, View: 'Animated.View' },
  Easing: { bezier: () => () => 0 },
  AccessibilityInfo: {},
  ActivityIndicator: 'ActivityIndicator',
  useWindowDimensions: () => ({ width: 375, height: 667 }),
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  Modal: 'Modal',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  KeyboardAvoidingView: 'KeyboardAvoidingView',
  InputAccessoryView: 'InputAccessoryView',
  ImageBackground: 'ImageBackground',
  Image: 'Image',
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/menus/theme', () => ({ T: {}, TAILLES: {}, SERIF: 'serif' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, rondNav: () => ({}), ICONE_NAV: 22 }));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../assets/muscu/hero-green.png', () => 1);
jest.mock('../assets/muscu/choice-green.png', () => 2);
jest.mock('../components/menus/muscu/MuscuContext', () => ({ useMuscu: () => ({}) }));
jest.mock('../components/ui/RepeatButton', () => 'RepeatButton');
jest.mock('../lib/natif/haptique', () => ({ leger: jest.fn(), succes: jest.fn() }));

const {
  ETAPES,
  BORNES,
  etapePrecedente,
  DEPART,
  mesureAffichee,
  mesureSuivante,
  vousAffiche,
  patchComplet,
  vousDepuisFiche,
} = require('../components/menus/muscu/Onboarding');
const {
  LIGNES,
  DUREE_MS,
  pourcentAffiche,
  lignesAllumees,
  besoinKcal,
} = require('../components/menus/muscu/CompositionProgramme');

const VOUS = { sex: 'f', age: 30, heightCm: 168, weightKg: 62.5, level: 'intermediaire' };

describe('étapes du démarrage', () => {
  test('trois étapes : base, vous, composition', () => {
    expect(ETAPES).toEqual(['base', 'vous', 'compo']);
  });
  test('retour : étape précédente, jamais avant la première', () => {
    expect(etapePrecedente(1)).toBe(0);
    expect(etapePrecedente(2)).toBe(1);
    expect(etapePrecedente(0)).toBe(0);
    expect(etapePrecedente(undefined)).toBe(0);
  });
});

describe('réglage des mesures avec − et +', () => {
  test('mêmes bornes que la fiche, valeurs de départ dedans', () => {
    expect(BORNES).toEqual({ age: [14, 100], heightCm: [120, 230], weightKg: [30, 300] });
    Object.keys(DEPART).forEach((k) => {
      expect(DEPART[k]).toBeGreaterThanOrEqual(BORNES[k][0]);
      expect(DEPART[k]).toBeLessThanOrEqual(BORNES[k][1]);
    });
  });
  test('part de la valeur affichée, un par un', () => {
    expect(mesureAffichee({ age: null }, 'age')).toBe(30);
    expect(mesureSuivante({ age: null }, 'age', 1)).toBe(31);
    expect(mesureSuivante({ age: 41 }, 'age', -1)).toBe(40);
  });
  test('un poids à virgule garde sa décimale : + puis − revient au départ', () => {
    expect(mesureSuivante({ weightKg: 62.5 }, 'weightKg', 1)).toBe(63.5);
    expect(mesureSuivante({ weightKg: 72.4 }, 'weightKg', 1)).toBe(73.4);
    expect(mesureSuivante({ weightKg: 73.4 }, 'weightKg', -1)).toBe(72.4);
  });
  test('jamais hors bornes', () => {
    Object.keys(BORNES).forEach((k) => {
      expect(mesureSuivante({ [k]: BORNES[k][0] }, k, -1)).toBe(BORNES[k][0]);
      expect(mesureSuivante({ [k]: BORNES[k][1] }, k, 1)).toBe(BORNES[k][1]);
    });
  });
  test('« Composer » enregistre ce qui est affiché, sans inventer le sexe', () => {
    const v = vousAffiche({ sex: null, age: 41, heightCm: null, weightKg: 62.5, level: 'avance' });
    expect(v).toEqual({ sex: null, age: 41, heightCm: 175, weightKg: 62.5, level: 'avance' });
    expect(patchComplet({}, v)).toEqual({ age: 41, heightCm: 175, weightKg: 62.5, level: 'avance' });
  });
});

describe('patchComplet', () => {
  const base = { goal: 'masse', goalChosen: true, place: 'salle', trainDays: 4, trainWeekdays: null };
  test('fiche de la première étape plus sexe, âge, taille, poids et niveau', () => {
    expect(patchComplet(base, VOUS)).toEqual({
      ...base,
      sex: 'f',
      age: 30,
      heightCm: 168,
      weightKg: 62.5,
      level: 'intermediaire',
    });
  });
  test('« Passer » : une mesure absente ou hors bornes ne remplace rien', () => {
    const p = patchComplet(base, { sex: null, age: 200, heightCm: null, weightKg: 70, level: 'avance' });
    expect(p).toEqual({ ...base, weightKg: 70, level: 'avance' });
    expect(p).not.toHaveProperty('age');
    expect(p).not.toHaveProperty('sex');
  });
  test('ne modifie pas la fiche de départ', () => {
    const b = { ...base };
    patchComplet(b, VOUS);
    expect(b).toEqual(base);
  });
});

describe('vousDepuisFiche', () => {
  test('pré-remplit depuis la fiche, poids = dernière pesée', () => {
    const v = vousDepuisFiche({
      sex: 'm',
      age: 41,
      heightCm: 182,
      weightKg: 90,
      level: 'avance',
      weights: [{ date: '2026-12-01', kg: 86 }],
    });
    expect(v).toEqual({ sex: 'm', age: 41, heightCm: 182, weightKg: 86, level: 'avance' });
  });
  test('fiche vide : champs vides, niveau débutant', () => {
    const v = vousDepuisFiche({});
    expect(v.sex).toBeNull();
    expect(v.age).toBeNull();
    expect(v.heightCm).toBeNull();
    expect(v.level).toBe('debutant');
  });
});

describe('composition animée', () => {
  test('cinq lignes, environ 4 à 5 s', () => {
    expect(LIGNES).toHaveLength(5);
    expect(DUREE_MS).toBeGreaterThanOrEqual(4000);
    expect(DUREE_MS).toBeLessThanOrEqual(5000);
  });
  test('pourcentage entier de 0 à 100', () => {
    expect(pourcentAffiche(0)).toBe(0);
    expect(pourcentAffiche(0.456)).toBe(46);
    expect(pourcentAffiche(1)).toBe(100);
    expect(pourcentAffiche(1.2)).toBe(100);
    expect(pourcentAffiche(-1)).toBe(0);
    expect(pourcentAffiche(NaN)).toBe(0);
  });
  test('les lignes s\'allument une par une, la dernière à 100 %', () => {
    expect(lignesAllumees(0)).toBe(0);
    expect(lignesAllumees(0.19)).toBe(0);
    expect(lignesAllumees(0.2)).toBe(1);
    expect(lignesAllumees(0.6)).toBe(3);
    expect(lignesAllumees(0.99)).toBe(4);
    expect(lignesAllumees(1)).toBe(5);
    expect(lignesAllumees(2)).toBe(5);
  });
  test('besoin en kcal réel quand les mesures sont là, avec le poids saisi', () => {
    const profile = { goal: 'masse', weights: [{ date: '2026-12-01', kg: 120 }] };
    const k = besoinKcal(profile, { ...VOUS, trainDays: 4 });
    expect(typeof k).toBe('number');
    expect(k).toBeGreaterThan(1200);
    expect(k).toBeLessThan(4000);
    expect(k % 10).toBe(0);
    // Le poids saisi (62,5 kg) compte, pas l'ancienne pesée de 120 kg.
    expect(k).toBeLessThan(besoinKcal({ goal: 'masse' }, { ...VOUS, weightKg: 120, trainDays: 4 }));
  });
  test('pas de valeur kcal sans les mesures', () => {
    expect(besoinKcal({}, {})).toBeNull();
  });
});
