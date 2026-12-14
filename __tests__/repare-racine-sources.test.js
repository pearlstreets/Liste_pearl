// Racine, bandeau et libellé d'onglet : contrôles sur le source (ces fichiers tirent toute l'app
// native, on vérifie les points corrigés sans les monter).
const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('Racine : un seul getInitialURL et un seul abonnement url au niveau module', () => {
  const s = lire('app/Racine.js');
  expect((s.match(/Linking\.getInitialURL\(\)/g) || []).length).toBe(1);
  // Le second est celui de la navigation (LIENS.subscribe), retiré par sa fonction de fin.
  expect((s.match(/Linking\.addEventListener\('url'/g) || []).length).toBe(2);
  expect(s).toMatch(/const sub = Linking\.addEventListener\('url'/);
});

test('Racine : le délai de 4 s ne conclut plus « non connecté », plafond session 10 s', () => {
  const s = lire('app/Racine.js');
  expect(s).toMatch(/DEMARRAGE_SESSION_MAX_MS = 10000/);
  const bloc = s.slice(s.indexOf('const delai = setTimeout'), s.indexOf('}, DEMARRAGE_MAX_MS);'));
  expect(bloc.length).toBeGreaterThan(0);
  expect(bloc).not.toMatch(/setIsAuth/);
});

test('TabLabel : taille de texte système suivie, plafonnée à 1.3', () => {
  const s = lire('components/menus/TabLabel.js');
  expect(s).not.toMatch(/allowFontScaling=\{false\}/);
  expect(s).toMatch(/maxFontSizeMultiplier=\{1\.3\}/);
  expect(s).toMatch(/adjustsFontSizeToFit/);
});

test('Bandeau : reste monté pendant le fondu de sortie', () => {
  const s = lire('components/ui/BandeauHorsConnexion.js');
  expect(s).toMatch(/if \(!horsLigne && !monte\) return null;/);
  expect(s).toMatch(/finished && !horsLigne\) setMonte\(false\)/);
});
