// Bande « Mes repas » : plat montré dans le rond du jour, jour entièrement fait, apports du jour choisi.
jest.mock('react-native', () => ({ View: 'View', Text: 'Text' }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/menus/muscu/kit', () => ({ A: {}, MAX_FONT: 1.3, useRangeeSens: () => null }));
const { repasDuJour, platDuJour, repasTousFaits } = require('../lib/menus/bandeRepas');
const { apportsDuJour } = require('../components/menus/semaine/ApportsJour');

const midi = { key: '3-midi', recipeId: 'a' };
const soir = { key: '3-soir', recipeId: 'b' };
const libre = { key: '3-soir', free: true };
const idx = new Map([['a', { id: 'a' }], ['b', { id: 'b' }]]);
const suivi = (...ids) => ({ jours: { '2026-12-24': { repas: ids.map((id) => ({ id, mange: true })) } } });

test('rond du jour : plat du soir, sinon du midi ; repas libre seul ou recette disparue : pas de photo', () => {
  expect(repasDuJour(null)).toEqual([]);
  expect(repasDuJour({ midi, soir: { key: 'x' } })).toEqual([midi]);
  expect(platDuJour([midi, soir], idx).id).toBe('b');
  expect(platDuJour([midi, libre], idx).id).toBe('a');
  expect(platDuJour([libre], idx)).toBeNull();
  expect(platDuJour([soir], new Map())).toBeNull();
});

test('coche : seulement quand tous les repas cuisinés du jour sont faits', () => {
  const d = '2026-12-24';
  expect(repasTousFaits([midi, soir], suivi('menu:3-midi'), d)).toBe(false);
  expect(repasTousFaits([midi, soir], suivi('menu:3-midi', 'menu:3-soir'), d)).toBe(true);
  expect(repasTousFaits([midi, libre], suivi('menu:3-midi'), d)).toBe(true);
  expect(repasTousFaits([libre], suivi(), d)).toBe(false);
  expect(repasTousFaits([midi], null, d)).toBe(false);
  expect(repasTousFaits([midi], suivi('menu:3-midi'), null)).toBe(false);
});

test('apports : par personne, avec objectif, une ligne chacun jusqu a 4, total du foyer au-dela', () => {
  const p = (n) => ({ id: `p${n}`, n, kcal: 800, protein: 50, targetKcal: 900, targetProtein: 60 });
  const jour = { meals: 2, kcal: 880, protein: 64, target: null, members: [], household: null };
  expect(apportsDuJour(undefined)).toBeNull();
  expect(apportsDuJour({ ...jour, meals: 0 })).toBeNull();
  expect(apportsDuJour(jour)).toMatchObject({ kcal: 880, protein: 64, cibleKcal: 0, foyer: false });
  expect(apportsDuJour({ ...jour, target: { kcal: 1000, protein: 70 } })).toMatchObject({ cibleKcal: 1000, cibleProtein: 70 });
  expect(apportsDuJour({ ...jour, members: [p(1)] })).toMatchObject({ kcal: 800, cibleKcal: 900, foyer: false });
  expect(apportsDuJour({ ...jour, members: [p(1), p(2)] }).lignes).toHaveLength(2);
  const household = { kcal: 4000, protein: 250, targetKcal: 4500, targetProtein: 300 };
  expect(apportsDuJour({ ...jour, members: [1, 2, 3, 4, 5].map(p), household })).toMatchObject({ kcal: 4000, foyer: true });
});
