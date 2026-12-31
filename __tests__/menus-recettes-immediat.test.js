// Recettes affichées tout de suite : l'accueil est repris au retour sur l'onglet, une puce touchée répond avant le
// recalcul de la liste, le menu express n'impose plus une longue attente.
import fs from 'fs';
import path from 'path';
import dernierCalcul from '../components/menus/dernierCalcul';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'components', 'menus', f), 'utf8');

test('mêmes entrées : le résultat gardé est rendu sans refaire le calcul', () => {
  const garder = dernierCalcul();
  const profil = {};
  const calcul = jest.fn(() => ({ total: 3 }));
  const a = garder([profil, 'fr', NaN], calcul);
  expect(garder([profil, 'fr', NaN], calcul)).toBe(a);
  expect(calcul).toHaveBeenCalledTimes(1);
});

test('une entrée changée (profil, langue) refait le calcul', () => {
  const garder = dernierCalcul();
  const calcul = jest.fn(() => ({}));
  const profil = {};
  const a = garder([profil, 'fr'], calcul);
  expect(garder([{}, 'fr'], calcul)).not.toBe(a);
  expect(garder([profil, 'en'], calcul)).not.toBe(a);
  expect(calcul).toHaveBeenCalledTimes(3);
});

test('un repli n’est pas gardé, et il n’efface pas un bon résultat', () => {
  const garder = dernierCalcul();
  const bon = garder([1], () => 'bon');
  const repli = jest.fn((nePasGarder) => {
    nePasGarder();
    return 'repli';
  });
  expect(garder([2], repli)).toBe('repli');
  expect(garder([2], repli)).toBe('repli');
  expect(repli).toHaveBeenCalledTimes(2);
  expect(garder([1], () => 'autre')).toBe(bon);
});

test('Recettes : liste différée d’un bloc, puces et onglets sur la valeur touchée', () => {
  const d = lire('DiscoverScreen.js');
  expect(d).toContain('const { mode, filtres, easy, mine, dq } = useDeferredValue(choix);');
  expect(d).toContain('modeChoisi === x ||');
  expect(d).toContain('on={easyChoisi}');
  expect(d).toContain('filtres={filtresChoisis}');
});

test('menu express : 300 ms au plus d’attente ajoutée', () => {
  const [, ms] = lire('ExpressScreen.js').match(/LOADING_MIN_MS = (\d+);/);
  expect(Number(ms)).toBeLessThanOrEqual(300);
});
