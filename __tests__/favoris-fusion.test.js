// Fusion des favoris (boutiques, produits) entre l'appareil et le compte : fonctions pures et écriture à la file.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
  multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
}));
import { FAVORIS_MAX, appliquerFavoris, cleanFavoris, fusionnerFavoris, unirFavoris } from '../lib/menus/favoris';
import { modifierFavoris, reconcilierFavoris } from '../lib/favorisCompte';

const L = (boutiques = [], produits = []) => ({ boutiques, produits });
const compte = (boutiques = {}, retires = {}) =>
  cleanFavoris({ boutiques, retraits: { boutiques: retires } });
const o = { maintenant: 100 };

test('formes illisibles : jamais d erreur, rien d inventé', () => {
  for (const v of [null, 3, 'x', [], { boutiques: 4, retraits: [1] }, JSON.parse('{"boutiques":{"__proto__":{"u":2}}}')])
    expect(cleanFavoris(v)).toEqual({ v: 1, boutiques: {}, produits: {}, retraits: { boutiques: {}, produits: {} } });
});
test('favori d avant la mise à jour : envoyé, mais un retrait déjà connu du compte l emporte', () => {
  const R = fusionnerFavoris(L(['A', 'B']), compte({}, { B: 50 }), null, o);
  expect(Object.keys(R.boutiques)).toEqual(['A']);
  expect(appliquerFavoris(['A', 'B'], R, 'boutiques')).toEqual(['A']);
});
test('retiré puis remis ici : l ajout l emporte, même si l autre téléphone a une horloge en avance', () => {
  const s = compte({}, { A: 5000 });
  const R = fusionnerFavoris(L(['A']), s, s, o);
  expect(R.boutiques.A.u).toBe(5001);
  expect(R.retraits.boutiques).toEqual({});
});
test('absent du compte sans marque de retrait : gardé', () => {
  const R = fusionnerFavoris(L(['A']), compte(), compte({ A: { u: 9 } }), o);
  expect(R.boutiques).toEqual({ A: { u: 9 } });
});
test('sans compte rattaché, un retrait ne laisse pas de marque', () => {
  const s = compte({ A: { u: 9 } });
  expect(fusionnerFavoris(L(), s, s, { ...o, marquer: false })).toEqual(compte());
  expect(fusionnerFavoris(L(), s, s, o).retraits.boutiques).toEqual({ A: 100 });
});
test('union : le geste le plus récent gagne pour chaque nom, quel que soit l ordre', () => {
  const a = compte({ A: { u: 10 }, B: { u: 30 } });
  const b = compte({ C: { u: 5 } }, { A: 20, B: 20 });
  expect(unirFavoris(a, b)).toEqual(unirFavoris(b, a));
  expect(Object.keys(unirFavoris(a, b).boutiques)).toEqual(['B', 'C']);
});
test('au-delà du plafond : rien n est retiré de l appareil et la valeur envoyée reste stable', () => {
  const l = L(Array.from({ length: FAVORIS_MAX + 20 }, (_, i) => `B${i}`));
  const R = fusionnerFavoris(l, compte(), null, o);
  expect(appliquerFavoris(l.boutiques, R, 'boutiques')).toBe(l.boutiques);
  expect(JSON.stringify(fusionnerFavoris(l, R, R, { maintenant: 200 }))).toBe(JSON.stringify(R));
});

describe('écriture des cœurs', () => {
  beforeEach(() => mockStore.clear());
  const lire = () => JSON.parse(mockStore.get('KEY_FAV_SHOPS'));
  test('appuis rapprochés : aucun perdu', async () => {
    await Promise.all(['A', 'B', 'C'].map((n) => modifierFavoris('KEY_FAV_SHOPS', (l) => [...l, n])));
    expect(lire()).toEqual(['A', 'B', 'C']);
  });
  test('favoris illisibles : la fusion n écrit rien, le cœur suivant repart et reprend ceux de la sauvegarde', async () => {
    await modifierFavoris('KEY_FAV_SHOPS', () => ['A', 'B']);
    await reconcilierFavoris();
    mockStore.set('KEY_FAV_SHOPS', '[cassé');
    expect((await reconcilierFavoris()).ok).toBe(false);
    expect(mockStore.get('KEY_FAV_SHOPS')).toBe('[cassé');
    await modifierFavoris('KEY_FAV_SHOPS', (l) => [...l, 'C']);
    await reconcilierFavoris();
    expect(lire().sort()).toEqual(['A', 'B', 'C']);
  });
});
