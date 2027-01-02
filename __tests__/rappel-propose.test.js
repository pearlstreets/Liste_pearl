// Un seul rappel, proposé après la première réussite : règle pure, mémoire de l'appareil, lecture de source.
const mockStock = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStock.has(k) ? mockStock.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStock.set(k, v);
  }),
}));
let mockPermission;
jest.mock('../services/menuReminders', () => ({
  getMenuReminderPermission: jest.fn(async () => mockPermission),
}));
let mockReminders;
let mockFiche;
jest.mock('../lib/menus/storage', () => ({
  loadReminders: jest.fn(async () => mockReminders),
  saveReminders: jest.fn(async (r) => {
    mockReminders = r;
    return r;
  }),
  loadMuscu: jest.fn(async () => mockFiche),
}));

const fs = require('fs');
const path = require('path');
const { defaultReminders } = require('../lib/menus/reminders');
const { rappelProposable, REGLAGE_RAPPEL } = require('../lib/menus/rappelPropose');

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const JAMAIS = { available: true, granted: false, status: 'undetermined', canAskAgain: true };
const REFUSEE = { available: true, granted: false, status: 'denied', canAskAgain: false };
const ABSENTE = { available: false, granted: false, status: 'unavailable', canAskAgain: false };

describe('règle', () => {
  const base = { type: 'seance', vu: false, reminders: defaultReminders(), permission: JAMAIS, joursSeance: true };
  test('proposé après la première réussite, permission jamais demandée ou déjà accordée', () => {
    expect(rappelProposable(base)).toBe(true);
    expect(rappelProposable({ ...base, permission: { ...JAMAIS, granted: true, canAskAgain: false } })).toBe(true);
    expect(rappelProposable({ ...base, type: 'repas', joursSeance: false })).toBe(true);
  });
  test('jamais une deuxième fois, ni avec un rappel déjà actif', () => {
    expect(rappelProposable({ ...base, vu: true })).toBe(false);
    for (const cle of Object.keys(defaultReminders()))
      expect(rappelProposable({ ...base, reminders: { [cle]: { on: true } } })).toBe(false);
  });
  test('jamais si la permission est refusée définitivement ou le module absent', () => {
    expect(rappelProposable({ ...base, permission: REFUSEE })).toBe(false);
    expect(rappelProposable({ ...base, permission: ABSENTE })).toBe(false);
    expect(rappelProposable({ ...base, permission: null })).toBe(false);
  });
  test('séance : rien sans jour d’entraînement prévu ; type inconnu : rien', () => {
    expect(rappelProposable({ ...base, joursSeance: false })).toBe(false);
    expect(rappelProposable({ ...base, type: 'eau' })).toBe(false);
  });
  test('semaine et courses : seul leur propre rappel déjà actif les retient', () => {
    const avec = (cle) => ({ ...defaultReminders(), [cle]: { on: true } });
    expect(rappelProposable({ ...base, type: 'semaine', reminders: avec('shop') })).toBe(true);
    expect(rappelProposable({ ...base, type: 'semaine', reminders: avec('plan') })).toBe(false);
    expect(rappelProposable({ ...base, type: 'courses', reminders: avec('plan') })).toBe(true);
    expect(rappelProposable({ ...base, type: 'courses', reminders: avec('shop') })).toBe(false);
    expect(rappelProposable({ ...base, type: 'courses', permission: REFUSEE })).toBe(false);
  });
  test('« Oui » active un réglage qui existe', () => {
    expect(REGLAGE_RAPPEL).toEqual({
      seance: 'seance',
      repas: 'prep',
      semaine: 'plan',
      courses: 'shop',
    });
    for (const cle of Object.values(REGLAGE_RAPPEL)) expect(defaultReminders()).toHaveProperty(cle);
  });
});

describe('mémoire de l’appareil', () => {
  let S;
  let AsyncStorage;
  beforeEach(() => {
    jest.resetModules();
    mockStock.clear();
    mockStock.set('MENUS_AVIS_STORE', JSON.stringify({ lancements: 2 }));
    mockPermission = JAMAIS;
    mockReminders = defaultReminders();
    mockFiche = null;
    S = require('../services/rappelPropose');
    AsyncStorage = require('@react-native-async-storage/async-storage');
  });
  test('la carte affichée après la cuisine n’est plus proposée après une séance, même après un redémarrage', async () => {
    expect(await S.rappelAProposer('repas')).toBe(true);
    await S.noterRappelPropose();
    expect(mockStock.get(S.CLE_RAPPEL_PROPOSE)).toBe('1');
    expect(await S.rappelAProposer('repas')).toBe(false);
    jest.resetModules();
    const relance = require('../services/rappelPropose');
    expect(await relance.rappelAProposer('repas')).toBe(false);
    expect(await relance.rappelAProposer('seance')).toBe(false);
  });
  test('non affichée : rien n’est consommé', async () => {
    mockReminders = { ...defaultReminders(), shop: { on: true } };
    expect(await S.rappelAProposer('repas')).toBe(false);
    expect(await S.rappelAProposer('seance')).toBe(false);
    expect([...mockStock.keys()]).toEqual(['MENUS_AVIS_STORE']);
  });
  const J = 24 * 3600 * 1000;
  const T0 = Date.UTC(2027, 0, 4, 12);
  const relancer = () => {
    jest.resetModules();
    return require('../services/rappelPropose');
  };
  test('jamais au premier lancement', async () => {
    for (const v of [null, '{"lancements":1}', 'illisible']) {
      if (v === null) mockStock.delete('MENUS_AVIS_STORE');
      else mockStock.set('MENUS_AVIS_STORE', v);
      for (const type of ['semaine', 'courses', 'repas'])
        expect(await S.rappelAProposer(type, T0)).toBe(false);
    }
  });
  test('une proposition tous les 7 jours au plus, une fois par type', async () => {
    expect(await S.rappelAProposer('semaine', T0)).toBe(true);
    await S.noterRappelPropose('semaine', T0);
    expect(mockStock.has(S.CLE_RAPPEL_PROPOSE)).toBe(false);
    expect(await S.rappelAProposer('courses', T0 + J)).toBe(false);
    S = relancer();
    expect(await S.rappelAProposer('courses', T0 + 6 * J)).toBe(false);
    expect(await S.rappelAProposer('repas', T0 + 6 * J)).toBe(false);
    expect(await S.rappelAProposer('courses', T0 + 7 * J)).toBe(true);
    await S.noterRappelPropose('courses', T0 + 7 * J);
    S = relancer();
    for (const type of ['semaine', 'courses'])
      expect(await S.rappelAProposer(type, T0 + 60 * J)).toBe(false);
    expect(await S.rappelAProposer('repas', T0 + 60 * J)).toBe(true);
  });
  test('proposition d’une version plus ancienne : une semaine d’attente, puis les nouveaux types seulement', async () => {
    mockStock.set(S.CLE_RAPPEL_PROPOSE, '1');
    expect(await S.rappelAProposer('courses', T0)).toBe(false);
    expect(await S.rappelAProposer('courses', T0 + 8 * J)).toBe(true);
    expect(await S.rappelAProposer('repas', T0 + 8 * J)).toBe(false);
  });
  test('mémoire corrompue : tolérée', async () => {
    for (const v of ['[', '[]', '3', '{"vus":4,"dernier":"x"}']) {
      mockStock.set(S.CLE_PROPOSITIONS, v);
      expect(await S.rappelAProposer('courses', T0)).toBe(true);
    }
  });
  test('« Oui » depuis Ma Liste : réglage écrit sans toucher aux autres, les Menus le relisent', async () => {
    mockReminders = { ...defaultReminders(), plan: { on: true, weekday: 2, hour: 8, minute: 0 } };
    const relu = jest.fn();
    require('../services/menusRemoteRegistre').onMenusRemoteChange(relu);
    await S.activerRappel('shop', { on: true });
    expect(mockReminders.shop).toEqual({ on: true, weekday: 5, hour: 10, minute: 0 });
    expect(mockReminders.plan).toEqual({ on: true, weekday: 2, hour: 8, minute: 0 });
    expect(relu).toHaveBeenCalledWith({ keys: ['reminders'], filled: [] });
  });
  test('réglage non enregistré : « Oui » échoue, rien n’est annoncé', async () => {
    require('../lib/menus/storage').saveReminders.mockResolvedValueOnce(defaultReminders());
    await expect(S.activerRappel('shop', { on: true })).rejects.toThrow();
  });
  test('stockage en panne : aucune erreur, jamais deux fois pendant ce lancement', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('plein'));
    await expect(S.noterRappelPropose()).resolves.toBeUndefined();
    expect(await S.rappelAProposer('repas')).toBe(false);
    jest.resetModules();
    require('@react-native-async-storage/async-storage').getItem.mockRejectedValueOnce(new Error('panne'));
    expect(await require('../services/rappelPropose').rappelAProposer('repas')).toBe(false);
  });
});

describe('sources', () => {
  const carte = lire('components/menus/CarteProposition.js');
  test('« Composer ma semaine » ne demande plus les notifications', () => {
    expect(lire('components/menus/Questionnaire.js')).not.toMatch(/menuReminders|Permission/);
  });
  test('la demande du téléphone ne part qu’après « Oui », le réglage seulement si elle est accordée', () => {
    expect(carte.match(/requestMenuReminderPermission\(\)/g)).toHaveLength(1);
    expect(carte).toMatch(
      /const oui = async[\s\S]*requestMenuReminderPermission\(\)[\s\S]*if \(!p\.granted\)[\s\S]*updateReminders\(REGLAGE_RAPPEL\[type\], \{ on: true \}\)[\s\S]*const non =/
    );
  });
  test('dans l’écran de fin, jamais en fenêtre, et deux réponses au même bouton', () => {
    expect(carte).not.toMatch(/Modal|Alert|voile/);
    expect(carte).toMatch(/\{bouton\(t\('reminders\.proposeNon', 'Non merci'\), non\)\}/);
    expect(carte).toMatch(/\{bouton\(t\('reminders\.proposeOui', 'Oui'\), oui\)\}/);
  });
  test('attend la fin suivante si une médaille ou l’objectif de la semaine est fêté', () => {
    const seance = lire('components/menus/muscu/WorkoutScreen.js');
    expect(seance).toMatch(/if \(fete !== null\) onDecision\(fete\)/);
    expect(seance).toMatch(
      /\{sobre \|\| personneId \? null : <CarteRappel type="seance" actif=\{objectifFete === false\} \/>\}/
    );
    const fin = lire('components/menus/cuisine/Fin.js');
    expect(fin).toMatch(/sonnerFin\(medaille\);\s+setSansMedaille\(!medaille\);/);
    expect(fin).toMatch(/<CarteRappel type="repas" actif=\{sansMedaille\} sombre/);
  });
  test('Ma Liste : carte chargée seulement aux courses terminées, sans les données des Menus', () => {
    expect(carte).not.toMatch(/from '\.\/MenusContext'/);
    const liste = lire('screens/list/ListScreen.js');
    expect(liste).toMatch(/rappelCourses \? require\('\.\.\/\.\.\/components\/menus\/CarteProposition'\)/);
    expect(lire('components/menus/WeekScreen.js')).toMatch(/type="semaine"\s+actif=\{hasMeals && !busy && !flux/);
  });
  test('fin de cuisine : la carte est juste sous le titre, avant les chiffres', () => {
    const fin = lire('components/menus/cuisine/Fin.js');
    const place = fin.indexOf('<CarteRappel');
    expect(place).toBeGreaterThan(fin.indexOf("t('cook.k.bonAppetit')"));
    expect(place).toBeLessThan(fin.indexOf('style={s.elan}'));
  });
});
