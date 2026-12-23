// Lien partagé depuis la comparaison des prix et aide joignable depuis le Profil (lecture des sources).
const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('comparaison partagée : la page Pearl List du site (/liste), jamais /list', () => {
  const src = lire('screens/shop/ProductsScreen.js');
  expect(src).not.toMatch(/pearlstreets\.com\/list['"`]/);
  expect(src).toContain('textePartageComparaison(phrase, LIEN_PEARL_LIST)');
  expect(require('../screens/list/logiqueListe').LIEN_PEARL_LIST).toBe('https://pearlstreets.com/liste');
});

test('Profil : ligne d aide avec ou sans compte, ouvrant le chat d aide', () => {
  const src = lire('screens/profile/ProfileScreen.js');
  const ligne = src.split('\n').find((l) => l.includes("t('commande.besoinAide'"));
  expect(ligne).toContain('RowReglage');
  expect(ligne).not.toContain('isAuth');
  expect(src).toContain('<ChatAide');
});

test('Profil : un libellé pour chaque donnée annoncée à la déconnexion', () => {
  const src = lire('screens/profile/ProfileScreen.js');
  const libelles = src.slice(src.indexOf('const LIBELLES_DONNEES'), src.indexOf('export default function'));
  const types = [...lire('services/auth.js').matchAll(/perdues\.push\(\{ type: '(\w+)'/g)].map((m) => m[1]);
  expect(types).toEqual(expect.arrayContaining(['listes', 'favoris', 'maListe', 'envoisPartages']));
  for (const type of types) expect(libelles).toMatch(new RegExp(`\\b${type}:`));
});
