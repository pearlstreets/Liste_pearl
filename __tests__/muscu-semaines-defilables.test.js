// Semaines défilables de l'accueil Muscu : séances faites et manquées avant, séances prévues après.
const fs = require('fs');
const path = require('path');
const { semainesDefilables, SEMAINES_AVANT, SEMAINES_APRES } = require('../lib/menus/muscuSemaines');
const { exerciseById, EXERCISES } = require('../lib/menus/muscuTraining');

const ex = (EXERCISES && EXERCISES[0] && EXERCISES[0].id) || 'developpe-couche';
const jour = (id) => ({ id, split: 'full', name: id, exercises: [{ exId: ex, sets: 3, repsMin: 8, repsMax: 10 }] });
const program = { place: 'salle', level: 'debutant', days: [jour('a'), jour('b'), jour('c')] };
// Samedi 26 décembre 2026 : lundi 21 à midi, index 5. Jours prévus : lundi, mercredi, vendredi, dimanche.
const monday = new Date(2026, 11, 21, 12).getTime();
const base = { program, weekdays: [0, 2, 4, 6], todayIdx: 5, moves: null, monday };
const seance = (date, dayId) => ({ id: date, date, dayId, exercises: [] });
const ids = (w) => Object.keys(w.plan).map((i) => `${i}${w.plan[i].id}`);

test('bornes, dates et lundi de chaque semaine', () => {
  const r = semainesDefilables({ ...base, log: [] });
  expect(Object.keys(r)).toHaveLength(SEMAINES_AVANT + SEMAINES_APRES + 1);
  expect(r[-1].lundi).toBe('2026-12-14');
  expect(r[1].lundi).toBe('2026-12-28');
  expect(r[1].dates[6]).toBe('2027-01-03');
});

test('jamais entraîné : aucune séance manquée avant, des séances prévues après', () => {
  const r = semainesDefilables({ ...base, log: [] });
  expect(ids(r[-1])).toEqual([]);
  // Dimanche 27 : a ; la semaine suivante continue avec b, c, a, b, puis c.
  expect(ids(r[1])).toEqual(['0b', '2c', '4a', '6b']);
  expect(ids(r[2])[0]).toBe('0c');
});

test('semaine passée : manquée seulement après la première séance', () => {
  const r = semainesDefilables({ ...base, log: [seance('2026-12-16', 'a')] });
  // Lundi 14 est avant la première séance (mercredi 16) : pas manqué.
  expect(Object.keys(r[-1].plan)).toEqual(['2', '4', '6']);
  expect(r[-1].done[2].dayId).toBe('a');
  expect(r[-1].seances).toBe(1);
  expect(ids(r[-2])).toEqual([]);
});

test('toutes les séances faites, même un autre jour : rien de manqué', () => {
  const log = ['2026-12-07', '2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18'].map((d) => seance(d, 'a'));
  const w = semainesDefilables({ ...base, log })[-1];
  expect(Object.keys(w.plan).filter((i) => !w.done[i])).toEqual([]);
});

test('accueil : bande défilable, compteur de la semaine affichée, retour à la semaine en cours', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '../components/menus/muscu', f), 'utf8');
  const src = lire('WeekPanel.js');
  expect(src).toContain('rendreJours={joursDe}');
  expect(src).toContain('const rattrapable = missed && !autre;');
  expect(src).toContain('const isToday = !autre && sel === todayIdx;');
  expect(src).toContain('onRetour={revenirAujourdhui}');
  expect(lire('BandeSemaines.js')).toContain('pagingEnabled');
  expect(lire('BandeSemaines.js')).toContain('if (!doigt.current) return;');
  expect(lire('CarteSemaine.js')).toContain('const compte = vue === null ? seances : vue;');
  expect(typeof exerciseById).toBe('function');
});
