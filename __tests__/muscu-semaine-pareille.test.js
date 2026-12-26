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

test('séance manquée : croix sur rond orange, pas le petit point du repos', () => {
  const src = lire('JourSemaine.js');
  expect(src).toMatch(/const manque = state === 'missed' && !enCours;/);
  expect(src).toMatch(/\) : manque \? \(\s*<Ionicons name="close"/);
  expect(src).toContain('manque && s.dManque');
});

test('Programme : chaque exercice de la séance montre son image', () => {
  const src = lire('ProgramPanel.js');
  expect(src).toMatch(/<Vignette exId=\{x\.exId\} style=\{s\.posterSeance\} \/>/);
});

test('Programme : tous les exercices de la séance sont affichés d’office', () => {
  const src = lire('ProgramPanel.js');
  expect(src).toContain('lignes.map((x, i) => ({');
  expect(src).not.toMatch(/day\.exercises\.slice|td_more/);
});
