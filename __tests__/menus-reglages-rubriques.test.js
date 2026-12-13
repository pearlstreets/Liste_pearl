// Réglages des menus en 5 rubriques : ordre fixe, rubrique inconnue = liste des rubriques.
jest.mock('react-native', () => ({
  View: 'View',
  ScrollView: 'ScrollView',
  BackHandler: { addEventListener: () => ({ remove() {} }) },
  StyleSheet: { create: (x) => x },
}));
jest.mock('../components/menus/theme', () => ({ T: {}, TAILLES: {}, ESPACE: {}, TYPO: {} }));
jest.mock('../components/menus/ui', () => ({}));
jest.mock('../components/menus/Questionnaire', () => 'Questionnaire');
jest.mock('../components/menus/ProfileForms', () => ({}));
jest.mock('../components/menus/RemindersSection', () => 'RemindersSection');
jest.mock('../components/menus/Sheets', () => ({}));
jest.mock('../components/menus/PrivacySection', () => 'PrivacySection');
jest.mock('../components/menus/InviteSection', () => 'InviteSection');
jest.mock('../components/menus/personnes/ReinitPersonne', () => 'ReinitPersonne');
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => null }));
jest.mock('../services/menusSync', () => ({}));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f }));
jest.mock('../components/ui/TexteEquilibre', () => 'TexteEquilibre');
jest.mock('../components/menus/courses/EnseigneFavorite', () => ({}));
jest.mock('../lib/menus/enseigneFavorite', () => ({}));
jest.mock('../components/menus/gouts/PlatsEcartes', () => 'PlatsEcartes');
jest.mock('../components/menus/gouts/PreferencesIngredients', () => 'PreferencesIngredients');
jest.mock('../components/menus/gouts/api', () => ({ annulerRefus: () => Promise.resolve(false) }));
jest.mock('../components/menus/courses/ToastAnnuler', () => 'ToastAnnuler');

describe('réglages en rubriques', () => {
  const { RUBRIQUES, rubriqueValide } = require('../components/menus/SettingsScreen');

  test('5 rubriques dans l ordre, la zone dangereuse en dernier', () => {
    expect(RUBRIQUES.map((r) => r.key)).toEqual(['foyer', 'rappels', 'proches', 'compte', 'danger']);
    expect(RUBRIQUES[4].danger).toBe(true);
  });

  test('rubrique demandée : valide ou liste des rubriques', () => {
    expect(rubriqueValide('foyer')).toBe('foyer');
    expect(rubriqueValide('danger')).toBe('danger');
    expect(rubriqueValide('inconnue')).toBe(null);
    expect(rubriqueValide(undefined)).toBe(null);
    expect(rubriqueValide(null)).toBe(null);
  });
});
