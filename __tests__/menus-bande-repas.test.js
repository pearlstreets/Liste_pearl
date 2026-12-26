// Bande « Mes repas » : rangées de cartes, jour entièrement fait, apports du jour choisi.
jest.mock('react-native', () => ({ View: 'View', Text: 'Text' }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/menus/muscu/kit', () => ({ A: {}, MAX_FONT: 1.3, useRangeeSens: () => null }));
const { repasDesCreneaux, rangeesRepas, repasTousFaits, repasManques } = require('../lib/menus/bandeRepas');
const { apportsDuJour } = require('../components/menus/semaine/ApportsJour');

const midi = { key: '3-midi', recipeId: 'a' };
const soir = { key: '3-soir', recipeId: 'b' };
const libre = { key: '3-soir', free: true };
const suivi = (...ids) => ({ jours: { '2026-12-24': { repas: ids.map((id) => ({ id, mange: true })) } } });

test('repas prévus d un jour : recette ou repas libre seulement', () => {
  expect(repasDesCreneaux(null)).toEqual([]);
  expect(repasDesCreneaux({ midi, soir: { key: 'x' } })).toEqual([midi]);
  expect(repasDesCreneaux({ midi, soir: libre })).toHaveLength(2);
});

test('rangées : midi et soir côte à côte, repas libre en pleine largeur, aucun repas perdu', () => {
  const plat = (m) => !m.free;
  const matin = { key: '3-matin', recipeId: 'c' };
  expect(rangeesRepas([null, midi, soir], plat)).toEqual([[midi, soir]]);
  expect(rangeesRepas([matin, midi, soir], plat)).toEqual([[matin], [midi, soir]]);
  expect(rangeesRepas([matin, midi, libre], plat)).toEqual([[matin, midi], [libre]]);
  expect(rangeesRepas([undefined, midi, libre], plat)).toEqual([[midi], [libre]]);
  expect(rangeesRepas([matin, midi, soir], () => false)).toEqual([[matin], [midi], [soir]]);
  expect(rangeesRepas([undefined, null, null], plat)).toEqual([]);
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

test('croix : jour passé dont les repas ne sont pas tous faits, jamais aujourd hui, à venir ou repas libre seul', () => {
  const d = '2026-12-24';
  expect(repasManques([midi, soir], suivi(), d, '2026-12-26')).toBe(true);
  expect(repasManques([midi, soir], suivi('menu:3-midi'), d, '2026-12-26')).toBe(true);
  expect(repasManques([midi, soir], suivi('menu:3-midi', 'menu:3-soir'), d, '2026-12-26')).toBe(false);
  expect(repasManques([midi], suivi(), d, d)).toBe(false);
  expect(repasManques([midi], suivi(), d, '2026-12-23')).toBe(false);
  expect(repasManques([libre], suivi(), d, '2026-12-26')).toBe(false);
  expect(repasManques([], suivi(), d, '2026-12-26')).toBe(false);
  expect(repasManques([midi], null, d, '2026-12-26')).toBe(false);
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

test('Ma semaine : aucun nom importé n est redéclaré dans l écran (sinon plantage à l ouverture)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../components/menus/WeekScreen.js'), 'utf8');
  const noms = [...src.matchAll(/^import\s+([\s\S]*?)\s+from\s/gm)].flatMap((m) =>
    m[1].replace(/[{}*]/g, ',').split(',').map((x) => x.trim().split(/\s+as\s+/).pop().trim()).filter((x) => /^\w+$/.test(x))
  );
  expect(noms).toContain('repasDesCreneaux');
  expect(noms.filter((n) => new RegExp(`\\b(?:const|let|var|function)\\s+${n}\\b`).test(src))).toEqual([]);
});
