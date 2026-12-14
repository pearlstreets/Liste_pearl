// Écran d'erreur : lien e-mail au support avec la dernière erreur gardée.
jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  Linking: { openURL: jest.fn(async () => {}) },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async () => {}),
  getItem: jest.fn(async () => JSON.stringify({ message: 'boom', origine: 'affichage', ota: 'abc', at: 0 })),
}));
jest.mock('../i18n', () => ({ __esModule: true, default: { t: (k, o) => (o && o.defaultValue) || k } }));
jest.mock('../components/commun/theme', () => ({ THEME: { bg: '#fff', ink: '#000' } }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TAILLES: {}, RAYON: {}, TYPO: {} }));
jest.mock('../components/ui/TexteEquilibre', () => 'TexteEquilibre');
jest.mock('../services/config', () => ({ SUPPORT_EMAIL: 'contact@pearlstreets.com' }));

const { lienRapportErreur, contacterSupport } = require('../components/ui/FiletErreur');
const { Linking } = require('react-native');

test('lien mailto vers le support avec la dernière erreur', () => {
  const u = lienRapportErreur(JSON.stringify({ message: 'boom', origine: 'affichage', ota: 'abc', at: 0 }));
  expect(u.startsWith('mailto:contact@pearlstreets.com?subject=')).toBe(true);
  const corps = decodeURIComponent(u.split('&body=')[1]);
  expect(corps).toMatch(/Erreur : boom/);
  expect(corps).toMatch(/OTA : abc/);
});

test('sans erreur gardée ou illisible : lien quand même', () => {
  expect(lienRapportErreur(null)).toMatch(/^mailto:/);
  expect(lienRapportErreur('{abîmé')).toMatch(/^mailto:/);
});

test("contacterSupport ouvre l'e-mail", async () => {
  await contacterSupport();
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringMatching(/boom/));
});
