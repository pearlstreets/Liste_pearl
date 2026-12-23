// Carte « Semaine n de montée » de l'accueil Muscu : un anneau par muscle, tous affichés, 3 par ligne.
import fr from '../locales/fr.json';

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const mockPlat = (x) => Object.assign({}, ...[x].flat(9).filter(Boolean));
jest.mock('react-native', () => {
  const R = require('react');
  const hote = ({ children, accessibilityLabel, style }) =>
    R.createElement(
      'div',
      { 'aria-label': accessibilityLabel, 'data-largeur': mockPlat(style).width },
      children
    );
  return { View: hote, Text: hote };
});
jest.mock('../components/menus/muscu/kit', () => {
  const R = require('react');
  const boite = ({ children }) => R.createElement('div', null, children);
  return {
    A: { green: 'vert', line: 'gris' },
    TYPE: {},
    MARCHE: { accent: 'fluo' },
    MAX_FONT: 1.3,
    Card: boite,
    TextLink: boite,
    ask: () => {},
    useRangeeSens: () => null,
    RingTimer: ({ progress, color, children }) =>
      R.createElement(
        'div',
        { 'data-anneau': `${color} ${Math.min(1, progress).toFixed(2)}` },
        children
      ),
  };
});
jest.mock('../components/ui/marche', () => ({ ESPACE: { xs: 4, s: 8, m: 12, l: 16 } }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/ui/TexteEquilibre', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/menus/muscu/progres/VolumeSemaine', () => ({ Ligne: () => null }));
const mockRows = [
  { muscle: 'triceps', sets: 0, min: 8, max: 14, zone: 'sous' },
  { muscle: 'fessiers', sets: 5.5, min: 8, max: 14, zone: 'sous' },
  { muscle: 'epaules', sets: 10, min: 8, max: 14, zone: 'optimal' },
  { muscle: 'dos', sets: 16, min: 8, max: 14, zone: 'audessus' },
];
const mockT = (cle, o) => {
  const m = require('../locales/fr.json').menus.muscu;
  const k = cle.replace('muscu.', '');
  const txt = m[k] || m[`${k}_other`] || cle;
  return txt.replace(/\{\{(\w+)\}\}/g, (_, x) => String(o && o[x]));
};
jest.mock('../lib/menus/muscuStats', () => ({
  ...jest.requireActual('../lib/menus/muscuStats'),
  musclesDeLaSemaine: () => mockRows,
}));
jest.mock('../components/menus/muscu/MuscuContext', () => ({
  useMuscu: () => ({
    t: mockT,
    fmt: (n) => String(n).replace('.', ','),
    plan: { state: { week: 1 }, planned: {} },
    program: null,
    log: [],
    today: '2026-12-23',
    profile: { trainDays: 3 },
    patchProfile: () => {},
    regenerate: () => {},
    muscleName: (m) => m,
  }),
}));

const MonteeCard = require('../components/menus/muscu/MonteeCard').default;

test('tous les muscles en anneaux, trois par ligne, avec leur état', () => {
  const html = renderToStaticMarkup(React.createElement(MonteeCard, { compact: true }));
  const cases = [...html.matchAll(/aria-label="([^"]*)" data-largeur="33\.33%"/g)].map((m) => m[1]);
  expect(cases).toEqual([
    'triceps, 0 séries, cible 8 à 14, Encore 8',
    'fessiers, 5,5 séries, cible 8 à 14, Encore 2,5',
    'epaules, 10 séries, cible 8 à 14, Atteint',
    'dos, 16 séries, cible 8 à 14, Au-dessus',
  ]);
  expect([...html.matchAll(/data-anneau="([^"]*)"/g)].map((m) => m[1])).toEqual([
    'fluo 0.00',
    'fluo 0.69',
    'vert 1.00',
    'vert 1.00',
  ]);
  expect(html).toContain(fr.menus.muscu.montee_explique);
});
