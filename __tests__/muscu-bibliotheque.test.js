// Bibliothèque étendue (muscu, cardio, yoga) : données saines, textes dans les 13 langues, jamais choisie d'office.
const fs = require('fs');
const path = require('path');
const {
  EXERCISES,
  MUSCLES,
  EQUIPS,
  exerciseById,
  exercisesFor,
  alternativesOf,
  iconeExercice,
} = require('../lib/menus/muscuExercises');
const { aEviter, seanceCourte, remplacantsDe, construireLexique, comprendre } = require('../lib/menus/demander');
const { animFor } = require('../lib/menus/muscuAnim');

const BIB = EXERCISES.filter((x) => x.biblio);
const LANGUES = ['fr', 'en', 'es', 'de', 'it', 'nl', 'pt', 'ru', 'sv', 'ar', 'ja', 'zh', 'th'];
const textes = (l) =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', `${l}.json`), 'utf8')).menus.muscu.ex;

describe('bibliothèque étendue', () => {
  test('complète et bien formée, sans doublon', () => {
    expect(BIB.length).toBeGreaterThanOrEqual(600);
    expect(BIB.filter((x) => x.muscle === 'yoga').length).toBeGreaterThanOrEqual(120);
    expect(new Set(EXERCISES.map((x) => x.id)).size).toBe(EXERCISES.length);
    const muscles = [...MUSCLES, 'cardio', 'yoga'];
    const zones = ['genou', 'epaule', 'dos', 'poignet', 'coude', 'cheville'];
    BIB.forEach((x) => {
      expect(x.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(muscles).toContain(x.muscle);
      expect(EQUIPS).toContain(x.equip);
      expect(x.inc).toBeGreaterThanOrEqual(0);
      expect(x.variantOnly).toBe(true);
      (x.also || []).forEach((m) => {
        expect(muscles).toContain(m);
        expect(m).not.toBe(x.muscle);
      });
      (x.needs || []).forEach((n) => expect(['banc', 'traction', 'salle']).toContain(n));
      (x.zones || []).forEach((z) => expect(zones).toContain(z));
    });
  });

  test.each(LANGUES)('%s : un nom unique et un conseil pour chaque exercice', (l) => {
    const ex = textes(l);
    const noms = new Map();
    EXERCISES.forEach((x) => {
      expect([x.id, !!(ex[x.id] && ex[x.id].name && ex[x.id].tip)]).toEqual([x.id, true]);
      const cle = ex[x.id].name.toLowerCase().trim();
      if (x.biblio) expect([x.id, noms.get(cle)]).toEqual([x.id, undefined]);
      noms.set(cle, x.id);
    });
  });

  test('matériel : les accessoires de salle ne sont pas proposés à la maison', () => {
    const maison = exercisesFor('maison');
    expect(maison.some((x) => (x.needs || []).includes('salle'))).toBe(false);
    expect(exercisesFor('salle').some((x) => (x.needs || []).includes('salle'))).toBe(true);
    expect(maison.filter((x) => x.biblio).length).toBeGreaterThan(200);
  });

  test('remplaçants : les classiques restent disponibles, la bibliothèque les complète', () => {
    const alt = alternativesOf('developpe-couche', 'salle');
    expect(alt.some((x) => !x.biblio)).toBe(true);
    expect(alt.some((x) => x.biblio)).toBe(true);
    const rem = remplacantsDe('developpe-couche', {});
    expect(exerciseById(rem[0].id || rem[0]).biblio).toBeFalsy();
  });

  test('douleur : les zones notées sur l’exercice sont évitées', () => {
    expect(aEviter('epaule').has('dips-anneaux')).toBe(
      (exerciseById('dips-anneaux').zones || []).includes('epaule')
    );
    expect(aEviter('poignet').has('yoga-corbeau')).toBe(true);
    expect(aEviter('genou').has('yoga-montagne')).toBe(false);
  });

  test('icône sans image et mouvements proches', () => {
    expect(iconeExercice(exerciseById('yoga-lotus'))).toBe('body-outline');
    expect(iconeExercice(exerciseById('squat'))).toBe('barbell-outline');
    expect(animFor('tractions-negatives')).toBe(animFor('tractions'));
    expect(animFor('tractions-lestees').id).toBe('tractions-lestees');
    expect(animFor('yoga-lotus').id).toBe('yoga-lotus');
  });

  test('demander : une séance courte ne prend que des classiques', () => {
    const lexique = construireLexique((k) => k);
    const i = comprendre('une séance de 20 minutes', { domaine: 'muscu', lexique });
    const ids = JSON.stringify(seanceCourte(i, { minutes: 20 }));
    expect(ids.length).toBeGreaterThan(10);
    BIB.forEach((x) => expect(ids).not.toContain(`"${x.id}"`));
  });
});
