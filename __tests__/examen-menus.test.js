// Frigo et photos : aliment périmé racheté, question « Toujours chez vous ? », budget IA du mois.
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  alimentsUtilises,
  clesChezVous,
  datesAOublier,
  frigoAReconfirmer,
  resumeCourses,
  testeurFrigo,
} from '../lib/menus/dejaChezVous';
import { lireStock } from '../lib/menus/goutsModele';
import { freeKeyOf } from '../lib/menus/myRecipes';
import { loadFridge, loadFridgeDetails, loadFridgeWeek, saveFridge, saveFridgeWeek } from '../lib/menus/storage';
import { definirPeremption, lirePeremptions } from '../components/menus/gouts/stockage';
import { jourISO, ajouterJours } from '../components/menus/gouts/logique';
import { raisonPhoto } from '../services/photoIA';

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => void mockStore.set(k, v)),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => void mockStore.delete(k)),
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-file-system/legacy', () => ({}), { virtual: true });
jest.mock('../services/api', () => ({ apiUploadWithStatus: jest.fn() }));

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const MAINTENANT = new Date(2026, 11, 23, 10).getTime();
beforeEach(() => mockStore.clear());

test('aliment périmé : racheté ; daté du jour ou « Toujours » : gardé', () => {
  const details = { yaourt: { expires: '2026-12-22' }, lait: { expires: '2026-12-23' }, riz: { expires: '2026-12-01' } };
  const chez = clesChezVous(lireStock(['yaourt', 'lait', 'riz', 'oeuf'], details, MAINTENANT).cles, ['riz']);
  expect([...chez].sort()).toEqual(['lait', 'oeuf', 'riz']);
  const r = resumeCourses([{ key: 'yaourt' }, { key: 'lait' }], testeurFrigo(chez));
  expect(r.aAcheter.map((l) => l.key)).toEqual(['yaourt']);
});

test('rajouter un aliment périmé oublie sa date, « Annuler » la remet', async () => {
  await saveFridge(['riz', { key: 'yaourt', expires: '2026-12-22' }]);
  await saveFridge(['riz', { key: 'yaourt' }]);
  expect(await loadFridgeDetails()).toEqual({});
  await saveFridge(['riz', { expires: '2026-12-22', key: 'yaourt' }]);
  expect(await loadFridge()).toEqual(['riz', 'yaourt']);
  expect(await loadFridgeDetails()).toEqual({ yaourt: { expires: '2026-12-22' } });
});

test('« Toujours chez vous ? » : seulement à une nouvelle semaine et pour « Cette semaine »', async () => {
  expect(frigoAReconfirmer(['poulet-filet'], [], '2026-12-14', '2026-12-21')).toBe(true);
  expect(frigoAReconfirmer(['poulet-filet'], [], '2026-12-21', '2026-12-21')).toBe(false);
  expect(frigoAReconfirmer(['poulet-filet'], [], null, '2026-12-21')).toBe(false);
  expect(frigoAReconfirmer(['riz'], ['riz'], '2026-12-14', '2026-12-21')).toBe(false);
  expect(await loadFridgeWeek()).toBeNull();
  await saveFridgeWeek('2026-12-21');
  expect(await loadFridgeWeek()).toBe('2026-12-21');
  await saveFridgeWeek('abîmé');
  expect(await loadFridgeWeek()).toBeNull();
  expect(AsyncStorage.setItem).toHaveBeenCalled();
});

test('budget IA du mois : raison à part, sans « Réessayer »', () => {
  expect(raisonPhoto(429, { data: { code: 'budget' } })).toBe('budget');
  expect(raisonPhoto(429, { data: { code: 'quota' } })).toBe('quota');
  expect(raisonPhoto(429, null)).toBe('quota');
  expect(lire('components/menus/photo/Commun.js')).toMatch(/raison !== 'budget'/);
});

test('photo du frigo : nom hors catalogue gardé comme aliment libre', async () => {
  await saveFridge(['oeuf', freeKeyOf('Kimchi')]);
  expect(await loadFridge()).toEqual(['oeuf', 'libre:kimchi']);
  expect(lire('components/menus/photo/FrigoPhoto.js')).toMatch(/r\.inconnus[\s\S]*freeKeyOf/);
});

test('cartes repas et carte du garde-manger : aliment périmé plus annoncé « déjà chez vous »', () => {
  const details = { yaourt: { expires: '2026-12-22' }, lait: { expires: '2026-12-23' } };
  const cles = lireStock(['yaourt', 'lait'], details, MAINTENANT).cles;
  const recette = { ingredients: [{ key: 'yaourt' }, { key: 'lait' }] };
  expect(alimentsUtilises(recette, testeurFrigo(cles))).toEqual(['lait']);
  expect(clesChezVous(cles, ['yaourt'])).toEqual(['lait', 'yaourt']);
  const semaine = lire('components/menus/WeekScreen.js');
  expect(semaine).toMatch(/testeurFrigo\(lireStock\(m\.fridge, m\.fridgeDetails\)\.cles/);
  expect(semaine).toContain('[m.fridge, m.fridgeDetails, texts]');
  const decouvrir = lire('components/menus/DiscoverScreen.js');
  expect(decouvrir).toContain('clesChezVous(lireStock(fridge, m.fridgeDetails).cles, pantryProfil)');
  expect(decouvrir).toContain('[fridge, m.fridgeDetails, pantryProfil]');
});

test('dates à oublier : retirés et rajoutés en simple clé, jamais les objets ni les aliments restés', () => {
  expect(datesAOublier(['yaourt', 'lait'], ['lait'])).toEqual(['yaourt']);
  expect(datesAOublier(['lait'], ['lait', 'yaourt'])).toEqual(['yaourt']);
  expect(datesAOublier(['lait'], ['lait', { key: 'yaourt', expires: '2026-12-22' }])).toEqual([]);
  expect(datesAOublier(['lait'], [{ key: 'lait' }])).toEqual([]);
  expect(datesAOublier(null, undefined)).toEqual([]);
});

test('aliment daté d’hier retiré puis rajouté : ancienne date effacée, « Annuler » la remet au frigo', async () => {
  const hier = ajouterJours(jourISO(), -1);
  const demain = ajouterJours(jourISO(), 1);
  // même suite que setFridge (MenusContext)
  const poser = async (avant, apres) => {
    for (const k of datesAOublier(avant, apres)) await definirPeremption(k, null);
    await saveFridge(apres);
  };
  await definirPeremption('yaourt', hier);
  await definirPeremption('lait', demain);
  await saveFridge([{ key: 'yaourt', expires: hier }, { key: 'lait', expires: demain }]);
  await poser(['yaourt', 'lait'], ['lait']);
  expect(await lirePeremptions()).toEqual({ lait: demain });
  await poser(['lait'], ['lait', 'yaourt']);
  expect(await lirePeremptions()).toEqual({ lait: demain });
  expect(lireStock(await loadFridge(), await loadFridgeDetails()).cles).toEqual(['lait', 'yaourt']);
  await poser(['lait', 'yaourt'], ['lait']);
  await poser(['lait'], ['lait', { key: 'yaourt', expires: hier }]);
  expect((await loadFridgeDetails()).yaourt).toEqual({ expires: hier });
  expect(lire('components/menus/MenusContext.js')).toMatch(
    /datesAOublier\(fridgeRef\.current, keys\)\) definirPeremption\(k, null\)/
  );
});
