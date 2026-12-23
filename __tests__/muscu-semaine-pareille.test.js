// Les 7 jours de Muscu : une séance passée non faite se montre pareil dans Aujourd'hui et dans Programme.
const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '../components/menus/muscu', f), 'utf8');

test("séance manquée : même état dans Aujourd'hui et Programme, jamais « prévue »", () => {
  expect(lire('WeekPanel.js')).toMatch(/i < todayIdx && planned\[i\]\s*\?\s*'missed'/);
  expect(lire('ProgramPanel.js')).toMatch(/r\.done \? 'done' : r\.missed \? 'missed' : r\.day \? 'train' : 'rest'/);
});

test('le rond prévu (haltère) est réservé à « train »', () => {
  expect(lire('JourSemaine.js')).toMatch(/const seance = enCours \|\| state === 'train';/);
});

test('Programme : chaque exercice de la séance montre son image, « Modifier » est centré', () => {
  const src = lire('ProgramPanel.js');
  expect(src).toMatch(/<Vignette exId=\{x\.exId\} style=\{s\.posterSeance\} \/>/);
  expect(src).toMatch(/modify: \{ alignSelf: 'center'/);
});

test('Programme : tous les exercices de la séance sont affichés d’office', () => {
  const src = lire('ProgramPanel.js');
  expect(src).toContain('day.exercises.map((x, i) => (');
  expect(src).not.toMatch(/day\.exercises\.slice|td_more/);
});
