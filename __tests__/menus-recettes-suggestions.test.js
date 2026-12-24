// Recettes : les suggestions sous la recherche restent affichées avec un filtre, une saisie ou un autre onglet
// (demande du user du 24/12).
const fs = require('fs');
const path = require('path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'components', 'menus', f), 'utf8');

test('aucune condition ne masque les suggestions de la barre Recettes', () => {
  expect(lire('demander/BarreDemander.js')).toMatch(/domaine="recettes"[\s\S]*?suggestions=\{suggestions\}/);
  expect(lire('demander/BarreDemander.js')).not.toMatch(/sansSug/);
  expect(lire('DiscoverScreen.js')).not.toMatch(/sansSug/);
});
