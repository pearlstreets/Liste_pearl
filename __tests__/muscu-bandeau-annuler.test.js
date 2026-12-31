// Bandeau « Annuler » de Muscu (31/12) : petit, juste au-dessus des onglets, il part tout seul.
const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('il part au bout de 4 s comptées depuis l’action, pas depuis l’ouverture de la page', () => {
  const src = lire('components/menus/muscu/AnnulerToast.js');
  expect(src).toContain('UNDO_MS = 4000');
  expect(src).toMatch(/undo\.at/);
});
test('hauteur des onglets comptée une seule fois, et il part dès qu’on fait défiler', () => {
  const src = lire('components/menus/MuscuScreen.js');
  expect(src.match(/<AnnulerToast surOnglets=\{!!tabH\} \/>/g)).toHaveLength(2);
  expect(src).toContain('onScrollBeginDrag={clearUndo}');
  expect(src).toMatch(/clearUndo \} =/);
});
