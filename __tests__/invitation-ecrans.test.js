// Écrans de l'invitation par lien et menu d'un avis : rendus sans erreur, tous les états ont leur texte.
jest.mock('react-native', () => {
  const R = require('react');
  const hote = (tag) => ({ children, accessibilityLabel }) => R.createElement(tag, { title: accessibilityLabel }, children);
  return {
    Platform: { OS: 'ios', select: (o) => o.ios },
    StyleSheet: { create: (x) => x, hairlineWidth: 0.5 },
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    Alert: { alert: jest.fn() },
    Share: {},
    View: hote('div'),
    Text: hote('span'),
    TouchableOpacity: hote('button'),
    ActivityIndicator: hote('i'),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => {} } }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k }) }));
jest.mock('../services/api', () => ({ apiJsonWithStatus: jest.fn(), getTokens: async () => null }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../components/commun/lstyles', () => ({ lstyles: {} }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TYPO: {}, TAILLES: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/ui/ImageCache', () => () => null);
jest.mock('../components/ui/TexteEquilibre', () => ({ children }) => require('react').createElement('p', null, children));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../components/menus/Sheets', () => ({
  FeuilleActions: ({ titre, actions }) => require('react').createElement('div', null, titre, actions.map((a) => a.label).join('|')),
}));

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const fr = require('../locales/fr.json');

test('feuille d’invitation : lecture en cours, « Plus tard » toujours possible', () => {
  const Feuille = require('../components/invitation/FeuilleInvitation').default;
  const html = renderToStaticMarkup(React.createElement(Feuille, { code: 'abcd1234', connecte: false }));
  expect(html).toContain('invitationLien.titreSansNom');
  expect(html).toContain('shops.plusTard');
});

test('chaque refus a son message, traduit', () => {
  const { MESSAGE_FIN } = require('../components/invitation/FeuilleInvitation');
  expect(Object.keys(MESSAGE_FIN).sort()).toEqual(['blocked', 'compte', 'expire', 'full', 'own']);
  for (const cle of Object.values(MESSAGE_FIN)) expect(fr.invitationLien[cle.split('.')[1]]).toBeTruthy();
});

test('bouton « Inviter par un lien »', () => {
  const Inviter = require('../screens/list/InviterParLien').default;
  const html = renderToStaticMarkup(React.createElement(Inviter, { t: (k) => k, isLoggedIn: false }));
  expect(html).toContain('invitationLien.inviter');
  expect(html).not.toContain('invitationLien.desactiver');
});

test('menu d’un avis : signaler ou bloquer, puis quatre motifs', () => {
  const AvisActions = require('../components/menus/avis/AvisActions').default;
  const rendre = (menu) => renderToStaticMarkup(React.createElement(AvisActions, { avis: { menu } }));
  expect(rendre(null)).toBe('');
  expect(rendre({ avis: { id: 1 }, motifs: false })).toContain('avis.signaler|avis.bloquer');
  expect(rendre({ avis: { id: 1 }, motifs: true })).toContain('avis.signalerSpam|avis.signalerInjurieux|avis.signalerHorsSujet|avis.signalerAutre');
  for (const c of ['signalerSpam', 'signalerMerci', 'signalerErreur', 'bloquerFait', 'signalerOptions']) expect(fr.menus.avis[c]).toBeTruthy();
});
