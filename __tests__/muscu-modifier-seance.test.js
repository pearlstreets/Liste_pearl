// « Modifier » une séance : une page pour remplacer, régler, retirer et ajouter des exercices.
import fs from 'fs';
import path from 'path';
import { swapInProgram } from '../lib/menus/muscuTraining';
import { exercisesFor } from '../lib/menus/muscuExercises';

const lire = (f) => fs.readFileSync(path.join(__dirname, '../components/menus/muscu', f), 'utf8');
const tous = exercisesFor('salle');
const tenu = tous.find((x) => x.unit === 'sec');
const [repA, repB] = tous.filter((x) => x.unit !== 'sec');
const programme = (x) => ({
  place: 'salle',
  level: 'debutant',
  days: [{ id: 'j1', split: 'full', name: '', exercises: [x] }],
});
const premier = (p) => p.days[0].exercises[0];

describe('remplacer un exercice', () => {
  const x = { exId: repA.id, sets: 4, repsMin: 6, repsMax: 9, rest: 120 };
  test('même sorte : séries, répétitions et repos gardés', () => {
    expect(premier(swapInProgram(programme(x), 'j1', 0, repB.id))).toMatchObject({ ...x, exId: repB.id });
  });
  test('répétitions vers un exercice tenu : des secondes, jamais « 6-9 s »', () => {
    const y = premier(swapInProgram(programme(x), 'j1', 0, tenu.id));
    expect(y.exId).toBe(tenu.id);
    expect(y.repsMin).toBeGreaterThanOrEqual(10);
  });
  test('exercice tenu vers des répétitions : jamais « 30-60 répétitions »', () => {
    const z = { exId: tenu.id, sets: 3, repsMin: 30, repsMax: 60, rest: 60 };
    expect(premier(swapInProgram(programme(z), 'j1', 0, repA.id)).repsMax).toBeLessThanOrEqual(30);
  });
});

describe('page', () => {
  const panneau = lire('ProgramPanel.js');
  const page = lire('SeanceSheet.js');
  test('« Modifier » ouvre la page, plus de modification dans la carte', () => {
    expect(panneau).toContain('onPress={() => ouvrirSeance(raw, r.w)}');
    expect(panneau).not.toMatch(/setEditing|EditLine/);
  });
  test('chaque exercice : remplacer, régler, retirer', () => {
    for (const a of ['onRemplacer', 'onRegler', 'onRetirer']) expect(page).toContain(`${a}(ouvert.i)`);
  });
  test('le menu « ••• » reste dans la page : la galerie peut s’ouvrir juste après', () => {
    expect(page).not.toMatch(/\bModal\b/);
    expect(page.indexOf('<Menu')).toBeLessThan(page.indexOf('{children}'));
  });
  test('galerie et réglages restent dans la page (fenêtres imbriquées)', () => {
    const dedans = panneau.slice(panneau.indexOf('<SeanceSheet'), panneau.indexOf('</SeanceSheet>'));
    expect(dedans).toContain('remplace={aRemplacer}');
    expect(dedans).toContain('visible={!!editItem}');
    expect(dedans).toContain('visible={!!dayOfEdit}');
  });
});
