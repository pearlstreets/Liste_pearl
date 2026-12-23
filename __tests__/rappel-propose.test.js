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
  test('« Oui » active un réglage qui existe', () => {
    expect(REGLAGE_RAPPEL).toEqual({ seance: 'seance', repas: 'prep' });
    for (const cle of Object.values(REGLAGE_RAPPEL)) expect(defaultReminders()).toHaveProperty(cle);
  });
});

describe('mémoire de l’appareil', () => {
  let S;
  let AsyncStorage;
  beforeEach(() => {
    jest.resetModules();
    mockStock.clear();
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
    expect(mockStock.size).toBe(0);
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
  const carte = lire('components/menus/CarteRappel.js');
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
  test('fin de cuisine : la carte est juste sous le titre, avant les chiffres', () => {
    const fin = lire('components/menus/cuisine/Fin.js');
    const place = fin.indexOf('<CarteRappel');
    expect(place).toBeGreaterThan(fin.indexOf("t('cook.k.bonAppetit')"));
    expect(place).toBeLessThan(fin.indexOf('style={s.elan}'));
  });
});
