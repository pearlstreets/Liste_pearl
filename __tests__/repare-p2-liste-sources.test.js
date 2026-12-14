// Contrôles sur le source (ListScreen et Racine tirent toute l'app native).
const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const _L = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt', 'ru', 'sv', 'ar', 'ja', 'zh', 'th'];
const _loc = Object.fromEntries(_L.map((l) => [l, JSON.parse(lire(`locales/${l}.json`))]));
const _get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
const clesLocales = (keys) => Object.fromEntries(keys.map((k) => [k, Object.fromEntries(_L.map((l) => [l, _get(_loc[l], k)]).filter(([, v]) => v))]));

test('ListScreen : le retrait d\'un accès n\'avale plus l\'erreur', () => {
  const s = lire('screens/list/ListScreen.js');
  const bloc = s.slice(s.indexOf('const retirerAcces'), s.indexOf('const submitShareRequest'));
  expect(bloc).not.toMatch(/catch \{\}/);
  expect(bloc).toMatch(/r\.status === false/);
  expect(bloc).toMatch(/t\('listScreen\.shareFailedTitle'\)/);
  expect(bloc).toMatch(/t\('auth\.errorNetwork'\)/);
  expect(bloc).toMatch(/rechargerAcces\(\)/);
});

test('Racine : lien + lignes => choix Recette ou Liste', () => {
  const s = lire('app/Racine.js');
  const bloc = s.slice(s.indexOf('function RecepteurPartage'), s.indexOf('export default function App'));
  expect(bloc).toMatch(/dest\.texteListe/);
  expect(bloc).toMatch(/t\('partageEntrant\.choixTitre'\)/);
  expect(bloc).toMatch(/t\('partageEntrant\.choixRecette'\)/);
  expect(bloc).toMatch(/t\('partageEntrant\.choixListe'\)/);
  expect(bloc).toMatch(/type: 'liste', texte: dest\.texteListe/);
});

test('Nouvelles clés : 13 langues', () => {
  const j = clesLocales(['partageEntrant.choixTitre', 'partageEntrant.choixRecette', 'partageEntrant.choixListe']);
  const langues = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt', 'ru', 'sv', 'ar', 'ja', 'zh', 'th'];
  for (const k of Object.keys(j)) expect(Object.keys(j[k]).sort()).toEqual([...langues].sort());
});
