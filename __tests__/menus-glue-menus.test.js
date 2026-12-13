// Raccords des Menus : goûts et détails du frigo sauvegardés (fusion sans perte), courses avec remplacements
// identiques dans Ma semaine et Courses, objectif « Plus de protéines », dates anti-gaspi réunies, branchements.
const fs = require('fs');
const path = require('path');
import { SYNC_KEYS, mergeFirstLogin, mergeSync, valeurValide } from '../lib/menus/sync';
import { indexAvecSubstitutions } from '../lib/menus/coursesFoyer';
import { buildShoppingList } from '../lib/menus/shopping';
import { resumeCourses, clesChezVous, testeurFrigo } from '../lib/menus/dejaChezVous';
import { OBJECTIVES, cleanObjectives } from '../lib/menus/parcours';
import { protObjectif } from '../lib/menus/planner';
import { raisonsRepas } from '../lib/menus/gouts';
import { peremptionsReunies, jourPeremption } from '../components/menus/gouts/logique';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('sauvegarde des goûts et des détails du frigo', () => {
  test('clés sauvegardées, forme vérifiée', () => {
    expect(SYNC_KEYS).toEqual(expect.arrayContaining(['gouts', 'fridgeDetails']));
    expect(valeurValide('gouts', {})).toBe(true);
    expect(valeurValide('gouts', [])).toBe(false);
    expect(valeurValide('fridgeDetails', 'x')).toBe(false);
  });
  test('première fusion : refus, notes et préférences des deux côtés, le plus récent gagne', () => {
    const local = {
      gouts: {
        u: 50,
        v: {
          notes: { a: { n: 'aime', u: 10 }, b: { n: 'bof', u: 30 } },
          refus: { x: { u: 5, c: 1, def: true } },
          ingredients: { _: { poivron: 'jamais' } },
        },
      },
      fridgeDetails: { u: 50, v: { lait: { qty: 1, unit: 'l' } } },
    };
    const remote = {
      gouts: {
        u: 60,
        v: {
          notes: { b: { n: 'aime', u: 20 }, c: { n: 'pasAime', u: 40 } },
          refus: { y: { u: 7, c: 1 } },
          ingredients: { _: { olive: 'adore' } },
        },
      },
      fridgeDetails: { u: 60, v: { oeuf: { qty: 6 } } },
    };
    const r = mergeFirstLogin(local, remote);
    const g = r.data.gouts.v;
    expect(g.notes.a.n).toBe('aime');
    expect(g.notes.b.n).toBe('bof'); // u 30 > 20 : la note locale plus récente gagne
    expect(g.notes.c.n).toBe('pasAime');
    expect(Object.keys(g.refus).sort()).toEqual(['x', 'y']);
    expect(g.refus.x.def).toBe(true);
    expect(g.ingredients._).toEqual({ poivron: 'jamais', olive: 'adore' });
    expect(r.data.fridgeDetails.v).toEqual({ lait: { qty: 1, unit: 'l' }, oeuf: { qty: 6 } });
    expect(r.toApply).toEqual(expect.arrayContaining(['gouts', 'fridgeDetails']));
  });
  test('conflit entre deux téléphones : rien de local n est perdu', () => {
    const local = { gouts: { u: 9, v: { refus: { x: { u: 9, c: 1, def: true } } } } };
    const remote = { gouts: { u: 8, v: { refus: { y: { u: 8, c: 1, def: true } } } } };
    const r = mergeSync(local, remote, { dirty: { gouts: true }, base: { gouts: 3 } });
    expect(Object.keys(r.data.gouts.v.refus).sort()).toEqual(['x', 'y']);
  });
  test('refus définitif ancien contre refus doux récent : le plat reste écarté pour toujours', () => {
    const local = {
      gouts: { u: 5, v: { refus: { x: { u: 5, c: 3, def: true, slots: ['midi'] } } } },
    };
    const remote = { gouts: { u: 9, v: { refus: { x: { u: 9, c: 1, slots: ['soir'] } } } } };
    const r = mergeSync(local, remote, { dirty: { gouts: true }, base: { gouts: 1 } });
    const e = r.data.gouts.v.refus.x;
    expect(e.def).toBe(true);
    expect(e.u).toBe(9);
    expect(e.c).toBe(3);
    expect(e.slots.sort()).toEqual(['midi', 'soir']);
  });
  test('notes : note par personne d un côté, note globale plus récente de l autre, les deux gardées', () => {
    const local = { gouts: { u: 5, v: { notes: { x: { u: 5, p: { p1: { n: 'aime', u: 5 } } } } } } };
    const remote = { gouts: { u: 9, v: { notes: { x: { u: 9, n: 'bof' } } } } };
    const r = mergeSync(local, remote, { dirty: { gouts: true }, base: { gouts: 1 } });
    expect(r.data.gouts.v.notes.x).toEqual({ u: 9, n: 'bof', p: { p1: { n: 'aime', u: 5 } } });
    // Sens inverse : la note globale ancienne est reprise si la gagnante n'a que des notes par personne.
    const vieux = { gouts: { u: 3, v: { notes: { y: { u: 3, n: 'aime' } } } } };
    const neuf = { gouts: { u: 8, v: { notes: { y: { u: 8, p: { p2: { n: 'pasAime', u: 8 } } } } } } };
    const r2 = mergeSync(vieux, neuf, { dirty: { gouts: true }, base: { gouts: 1 } });
    expect(r2.data.gouts.v.notes.y).toEqual({ u: 8, n: 'aime', p: { p2: { n: 'pasAime', u: 8 } } });
  });
  test('valeur abîmée : assainie, jamais d exception', () => {
    const r = mergeFirstLogin(
      { gouts: { u: 2, v: { notes: 'x', refus: { __proto__: 1 } } } },
      { gouts: { u: 1, v: { vus: ['a|b'] } } }
    );
    expect(r.data.gouts.v.vus).toEqual(['a|b']);
  });
});

describe('courses : Ma semaine et Courses donnent la même liste', () => {
  const recette = {
    id: 'r1',
    servings: 2,
    ingredients: [
      { key: 'lait', qty: 200, unit: 'ml' },
      { key: 'sel', qty: 1, unit: 'cc' },
      { key: 'riz', qty: 200, unit: 'g' },
    ],
  };
  const ings = {
    lait: { aisle: 'cremerie' },
    'boisson-avoine': { aisle: 'cremerie' },
    sel: { aisle: 'epicerie' },
    riz: { aisle: 'epicerie' },
  };
  test('ingrédient remplacé acheté, « déjà chez vous » (frigo et Toujours) retiré des deux côtés', () => {
    const plan = { weekStart: '2026-12-14', meals: [{ key: '0-soir', day: 0, slot: 'soir', recipeId: 'r1' }] };
    const idx = indexAvecSubstitutions(new Map([['r1', recette]]), { r1: { lait: 'boisson-avoine' } });
    const sh = buildShoppingList({ plan, recipes: idx, ingredients: ings, profile: { adults: 2 }, includePantry: true });
    const chez = clesChezVous(['riz'], ['sel']);
    // Ma semaine : resumeCourses ; Courses : filtre des lignes par le même testeur
    const semaine = resumeCourses(sh.lines, testeurFrigo(chez)).aAcheter.map((l) => l.key);
    const t = testeurFrigo(chez);
    const courses = sh.lines.filter((l) => !t.has(l.key)).map((l) => l.key);
    expect(semaine).toEqual(courses);
    expect(semaine).toContain('boisson-avoine');
    expect(semaine).not.toContain('lait');
    expect(semaine).not.toContain('riz');
    expect(semaine).not.toContain('sel');
  });
  test('budget : total de Ma semaine égal au total de Courses (retirés et déjà chez vous exclus)', () => {
    const lignes = [
      { key: 'lait', estimatedEur: 1.2, priceKnown: true },
      { key: 'riz', estimatedEur: 2.35, priceKnown: true },
      { key: 'sel', estimatedEur: 0.6, priceKnown: true },
      { key: 'poulet', estimatedEur: 7.9, priceKnown: false },
      { key: 'thym' },
    ];
    const retires = new Set(['poulet']);
    const t = testeurFrigo(clesChezVous(['riz'], ['sel']));
    // m.activeLines (contexte) = lignes hors retirées ; Ma semaine : resumeCourses avec le frigo commun.
    const semaine = resumeCourses(lignes.filter((l) => !retires.has(l.key)), t).total;
    // Courses (ShoppingScreen) : lignes hors retirées et hors frigo, somme des estimatedEur.
    const courses = lignes
      .filter((l) => !retires.has(l.key) && !t.has(l.key))
      .reduce((a, l) => a + (l.estimatedEur || 0), 0);
    expect(semaine).toBeCloseTo(courses, 2);
    expect(semaine).toBeCloseTo(1.2, 2);
  });
});

describe('objectif « Plus de protéines »', () => {
  test('option proposée, anciennes valeurs gardées', () => {
    expect(OBJECTIVES).toContain('plus-proteines');
    expect(cleanObjectives(['moins-cher', 'plus-proteines', 'inconnu'])).toEqual(['moins-cher', 'plus-proteines']);
  });
  test('points : riche devant, pauvre derrière, inconnu neutre', () => {
    expect(protObjectif({ protein: 40 })).toBeGreaterThan(protObjectif({ protein: 25 }));
    expect(protObjectif({ protein: 25 })).toBeGreaterThan(0);
    expect(protObjectif({ protein: 5 })).toBeLessThan(0);
    expect(protObjectif({})).toBe(0);
    expect(protObjectif(null)).toBe(0);
  });
  test('raison « Riche en protéines » avec l objectif', () => {
    const r = { id: 'p1', protein: 30, ingredients: [] };
    const avec = raisonsRepas(r, { profile: { objectives: ['plus-proteines'] }, max: 5, gouts: {} });
    const sans = raisonsRepas(r, { profile: {}, max: 5, gouts: {} });
    expect(avec.map((x) => x.type)).toContain('proteines');
    expect(sans.map((x) => x.type)).not.toContain('proteines');
  });
});

describe('anti-gaspi : dates du frigo commun', () => {
  test('détails du frigo prioritaires, anciennes dates gardées', () => {
    const now = new Date(2026, 11, 13, 12).getTime();
    const p = peremptionsReunies(
      { lait: { expires: '2026-12-15' }, oeuf: { qty: 6 } },
      { lait: '2026-12-20', yaourt: '2026-12-14' },
      now
    );
    expect(p).toEqual({ lait: '2026-12-15', yaourt: '2026-12-14' });
    expect(jourPeremption('bad')).toBe(null);
    expect(jourPeremption(now)).toBe('2026-12-13');
    expect(peremptionsReunies(null, null, now)).toEqual({});
  });
});

describe('branchements des écrans', () => {
  test('moteur de goûts réel, plus de remplaçant', () => {
    expect(fs.existsSync(path.join(__dirname, '..', 'lib/menus/goutsStub.js'))).toBe(false);
    expect(lire('components/menus/gouts/api.js')).toContain("from '../../../lib/menus/gouts'");
  });
  test('courses avec remplacements calculées une fois (MenusContext), relues après un remplacement', () => {
    const ctx = lire('components/menus/MenusContext.js');
    expect(ctx).toContain('indexAvecSubstitutions(recipeIndex, substitutions)');
    expect(ctx).toMatch(/updateSubstitution,[\s\S]*chezVous,/);
    expect(lire('components/menus/ShoppingScreen.js')).not.toContain('indexAvecSubstitutions');
    expect(lire('components/menus/RecipeScreen.js')).toContain('m.updateSubstitution');
  });
  test('Changer : « Plat mis de côté · Annuler » ; convives chaque semaine ; plats écartés', () => {
    expect(lire('components/menus/WeekScreen.js')).toContain('annulerMiseDeCote(id)');
    expect(lire('components/menus/Sheets.js')).toContain('{ recurrent: chaque }');
    expect(lire('components/menus/SettingsScreen.js')).toContain('<PlatsEcartes');
    expect(lire('components/menus/Parcours.js')).toContain("{ refus: false }");
  });
});
