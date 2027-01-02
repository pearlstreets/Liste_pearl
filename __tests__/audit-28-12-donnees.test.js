// Audit du 28/12, données : « Annuler » après suppression d'une liste, journées de suivi réunies,
// effacements à la déconnexion et à la suppression du compte, commandes et jours de livraison.
import fs from 'fs';
import path from 'path';

const mockStore = new Map();
const mockEcouteurs = {};
let mockListes = null;
const mockEnvois = { v: {} };
const mockSupprimer = jest.fn(async () => {});

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
  multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
  multiSet: jest.fn(async (pairs) => { pairs.forEach(([k, v]) => mockStore.set(k, v)); }),
  multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.get(k) || null])),
  getAllKeys: jest.fn(async () => Array.from(mockStore.keys())),
}));
jest.mock('../lib/menus/storage', () => ({
  loadListes: async () => mockListes,
  updateListes: async (f) => { mockListes = f(mockListes); return { ok: true }; },
  updateEnvois: async (f) => { mockEnvois.v = f(mockEnvois.v); },
  clearAllMenus: async () => {},
}));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///docs/', deleteAsync: (...a) => mockSupprimer(...a) }), { virtual: true });
jest.mock('../services/menusSync', () => ({ flushMenusSync: async () => {}, resetMenusSyncSession: () => {}, requestMenusSync: () => {} }));
jest.mock('../services/config', () => ({ CONFIG: { API_URL: 'https://api.test/api/v1' } }));

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');

beforeEach(() => {
  mockStore.clear();
  mockListes = null;
  mockEnvois.v = {};
  mockSupprimer.mockClear();
});

describe('donnees-1 : liste supprimée puis « Annuler »', () => {
  const { reconcilierListes, restaurerListe } = require('../lib/listesCompte');

  test('la liste restaurée survit à la fusion avec le compte', async () => {
    const vac = { id: 'l_vac', name: 'Vacances' };
    const base = { id: 'default', name: '' };
    const articles = [{ id: 'a1', name: 'Lait' }];
    mockStore.set('SG_LISTS', JSON.stringify([base, vac]));
    mockStore.set('SG_ITEMS__l_vac', JSON.stringify(articles));
    mockEnvois.v = { 'l_vac@2026-W52': { n: 1 } };
    await reconcilierListes();
    // Suppression puis fusion : l'ancien id est marqué supprimé sur le compte.
    mockStore.set('SG_LISTS', JSON.stringify([base]));
    mockStore.delete('SG_ITEMS__l_vac');
    await reconcilierListes();
    const { id, registre } = await restaurerListe({ entree: vac, articles, position: 1, registre: [base] });
    await reconcilierListes();
    expect(registre.map((l) => l.name)).toEqual(['', 'Vacances']);
    expect(JSON.parse(mockStore.get('SG_LISTS')).map((l) => l.id)).toContain(id);
    expect(JSON.parse(mockStore.get(`SG_ITEMS__${id}`)).map((a) => a.name)).toEqual(['Lait']);
    expect(mockEnvois.v[`${id}@2026-W52`]).toEqual({ n: 1 });
  });
});

describe('donnees-2 : une même journée modifiée sur deux appareils', () => {
  const { mergeSync } = require('../lib/menus/sync');
  const S = require('../lib/menus/suivi');
  const J = '2026-12-27';
  const repas = (id) => ({ id, nom: id, kcal: 100, mange: true });
  // `a` : version du compte, plus ancienne ; `b` : version de l'appareil, plus récente (et l'inverse).
  const fusion = (a, b, appareilRecent) => {
    const appareil = { u: appareilRecent ? 3000 : 2000, v: appareilRecent ? b : a };
    const compte = { u: appareilRecent ? 2000 : 3000, v: appareilRecent ? a : b };
    return mergeSync({ suivi: appareil }, { suivi: compte }, { dirty: { suivi: true } }).data.suivi.v;
  };
  const jourFusionne = (a, b, appareilRecent = true) => fusion(a, b, appareilRecent).jours[J];

  test('les repas et les champs des deux côtés sont gardés', () => {
    const a = S.setPoids(S.ajouterRepas({}, J, repas('midi')), J, 70);
    const b = S.addEau(S.ajouterRepas({}, J, repas('soir')), J, 250);
    const j = jourFusionne(a, b);
    expect(j.repas.map((r) => r.id).sort()).toEqual(['midi', 'soir']);
    expect(j.poids).toBe(70);
  });

  test('un repas ou un poids retiré ne revient pas de l\'ancienne version', () => {
    const commun = S.setPoids(S.ajouterRepas(S.ajouterRepas({}, J, repas('midi')), J, repas('soir')), J, 70);
    const retire = S.setPoids(S.retirerRepas(commun, J, 'midi'), J, null);
    for (const appareilRecent of [true, false]) {
      const j = jourFusionne(commun, retire, appareilRecent);
      expect(j.repas.map((r) => r.id)).toEqual(['soir']);
      expect(j.poids).toBeUndefined();
    }
    // Recoché ensuite : il revient, la marque de retrait disparaît.
    const remis = jourFusionne(retire, S.ajouterRepas(retire, J, repas('midi')));
    expect(remis.repas.map((r) => r.id).sort()).toEqual(['midi', 'soir']);
    expect(fusion(retire, S.ajouterRepas(retire, J, repas('midi')), true).retires[J]).toEqual(['#poids']);
    // Tout retiré d'un côté : l'ancienne journée ne revient pas.
    const seul = S.ajouterRepas({}, J, repas('midi'));
    expect(jourFusionne(seul, S.retirerRepas(seul, J, 'midi'))).toBeUndefined();
  });
});

describe('donnees-3 et liaisons-4 : déconnexion et suppression du compte', () => {
  const CLE = 'PL_INSTRUCTIONS_ADRESSE';

  test('déconnexion : photos effacées, accès des adresses gardés', async () => {
    const { clearLocalUserData } = require('../services/auth');
    mockStore.set(CLE, '{"1":{"digicode":"A12"}}');
    await clearLocalUserData();
    expect(mockSupprimer).toHaveBeenCalledWith('file:///docs/suivi-photos/', { idempotent: true });
    expect(mockStore.has(CLE)).toBe(true);
  });

  test('suppression du compte : accès des adresses effacés', () => {
    const corps = lire('services/auth.js').split('export async function deleteAccount')[1];
    expect(corps).toMatch(/clearLocalUserData\(\);[\s\S]{0,200}removeItem\('PL_INSTRUCTIONS_ADRESSE'\)/);
  });
});

describe('commandes après déconnexion et jours de livraison', () => {
  test('useCommandes vide tout et ignore une lecture lancée avant', () => {
    const src = lire('screens/cart/orders/useCommandes.js');
    expect(src).toMatch(/const vider = \(\) => \{\s*generation\.current \+= 1;\s*setOrders\(\[\]\)/);
    expect(src).toMatch(/addListener\('USER_DATA_CLEARED', vider\)/);
    expect(src).toMatch(/if \(g !== generation\.current\) return;/);
  });

  test('la clé des jours change à minuit et quand le soir n\'a plus de créneau', () => {
    const { cleJours } = require('../screens/cart/parcours/logique');
    const c = (j, h, m) => cleJours(new Date(2026, 11, j, h, m));
    expect(c(27, 23, 59)).not.toBe(c(28, 0, 1));
    expect(c(27, 19, 30)).not.toBe(c(27, 19, 31));
    expect(c(27, 19, 1)).toBe(c(27, 19, 30));
    expect(lire('screens/cart/CartScreen.js')).toMatch(/\[t, i18n\.language, cleJour\]/);
  });

  it('créneaux du jour : dans 2 h, jamais la nuit ni le lendemain', () => {
    const { premierCreneauDuJour } = require('../screens/cart/parcours/logique');
    const p = (h, m) => premierCreneauDuJour(new Date(2026, 11, 28, h, m));
    expect(p(14, 0)).toEqual({ h: 16, m: 0 });
    expect(p(14, 30)).toEqual({ h: 16, m: 30 });
    expect(p(14, 45)).toEqual({ h: 17, m: 0 });
    expect(p(19, 30)).toEqual({ h: 21, m: 30 });
    for (const [h, m] of [[19, 31], [21, 0], [22, 30], [23, 59]]) expect(p(h, m)).toBeNull();
    for (const [h, m] of [[0, 30], [5, 59]]) expect(p(h, m)).toEqual({ h: 8, m: 0 });
  });
});
