// Barre « Demander » côté recettes : exécution sur le catalogue écrit à la main, la semaine et l'IA (conversion).
import fr from '../locales/fr.json';
import { getRecipes, getIngredients, getCatalog } from '../lib/menus/recipes';
import { defaultProfile } from '../lib/menus/profile';
import { comprendre, construireLexique } from '../lib/menus/demander';
import {
  repondreRecettes,
  repasDuPlan,
  reperesRepas,
  dateDuJour,
  jourDeDate,
  candidatsRecettes,
  baseRecettes,
} from '../lib/menus/demanderRecettes';
import {
  convertirActions,
  convertirReponse,
  contexteRecettes,
  contexteMuscu,
  exercicesCompacts,
  questionPropre,
  profilCompact,
  LIMITES,
} from '../lib/menus/demanderIA';
import { cleanProgram } from '../lib/menus/muscuTraining';

const lire = (k) =>
  k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), fr.menus);
const t = (k) => (typeof lire(k) === 'string' ? lire(k) : `menus.${k}`);
const lexique = construireLexique(t);

const recipes = getRecipes();
const ingredients = getIngredients();
const catalog = getCatalog();
const texts = {
  lang: 'fr',
  recipeTitle: (id) => String(id).replace(/-/g, ' '),
  ingredientName: (k) => String(k).replace(/-/g, ' '),
};
const profile = defaultProfile();
const plats = recipes.filter((r) => r.course === 'plat');

const meal = (day, slot, recipeId, extra = {}) => ({
  key: `${day}-${slot}`,
  day,
  slot,
  recipeId,
  ...extra,
});
const plan = {
  weekStart: '2026-12-07', // lundi
  meals: [
    meal(0, 'midi', plats[0].id),
    meal(0, 'soir', plats[1].id),
    meal(1, 'matin', plats[2].id),
    meal(1, 'soir', plats[3].id),
    meal(2, 'soir', plats[4].id),
    meal(3, 'midi', plats[5].id),
    meal(3, 'soir', plats[6].id),
    meal(4, 'soir', plats[7].id, { locked: true }),
    meal(5, 'soir', null, { free: true }),
    meal(6, 'soir', plats[8].id),
  ],
};
const ctx = {
  catalog,
  recipes,
  myRecipes: [],
  ingredients,
  profile,
  texts,
  lang: 'fr',
  fridge: [],
  plan,
  aujourdhui: 1,
};
const noms = Object.keys(ingredients).map((key) => ({ key, name: texts.ingredientName(key) }));
const I = (phrase, extra = {}) =>
  comprendre(phrase, {
    domaine: 'recettes',
    lexique,
    ingredients: noms,
    mois: 11,
    aujourdhui: 1,
    ...extra,
  });

describe('semaine : repères', () => {
  test('dates et jours', () => {
    expect(dateDuJour(plan, 3)).toBe('2026-12-10');
    expect(dateDuJour(plan, 9)).toBe(null);
    expect(dateDuJour(null, 1)).toBe(null);
    expect(jourDeDate(plan, '2026-12-10')).toBe(3);
    expect(jourDeDate(plan, '2026-12-14')).toBe(-1);
    expect(jourDeDate(plan, 'n importe quoi')).toBe(-1);
  });

  test('repas du plan : seulement les clés valides', () => {
    const l = repasDuPlan({
      meals: [{ key: 'x', day: 1, slot: 'soir' }, meal(2, 'midi', 'a'), null, 4],
    });
    expect(l.map((x) => x.key)).toEqual(['2-midi']);
    expect(repasDuPlan(null)).toEqual([]);
  });

  test('remplacer le dîner de jeudi', () => {
    const r = reperesRepas(plan, I('remplace le dîner de jeudi par plus léger'), { aujourdhui: 1 });
    expect(r.cibles.map((x) => x.key)).toEqual(['3-soir']);
  });

  test('remplacer un repas verrouillé : refusé', () => {
    const r = reperesRepas(plan, I('remplace le dîner de vendredi'), { aujourdhui: 1 });
    expect(r.cibles).toEqual([]);
    expect(r.raison).toBe('verrouille');
  });

  test('ajouter : prochains repas libres, sans verrouillé ni repas libre', () => {
    const r = reperesRepas(plan, I('ajoute 4 dîners rapides'), { aujourdhui: 1 });
    expect(r.cibles.map((x) => x.key)).toEqual(['1-soir', '2-soir', '3-soir', '6-soir']);
  });
});

describe('recettes : réponses locales', () => {
  test('recherche simple : recettes du catalogue seulement', () => {
    const r = repondreRecettes(I('plat végétarien rapide'), ctx);
    expect(r.vide).toBe(false);
    expect(r.actions.length).toBeGreaterThan(0);
    for (const a of r.actions) {
      expect(a.type).toBe('voir_recette');
      expect(catalog.get(a.recetteId)).toBeTruthy();
      expect(catalog.get(a.recetteId).tags).toContain('vegetarien');
      expect(catalog.get(a.recetteId).timeMin).toBeLessThanOrEqual(20);
    }
  });

  test('aucun résultat : réponse vide claire', () => {
    const r = repondreRecettes(I('sans gluten vegan en 5 minutes zzzxxyy'), ctx);
    expect(r.actions.length === 0 ? r.vide : true).toBe(true);
  });

  test('mot inconnu : élargit sans mot-clé et le dit', () => {
    const r = repondreRecettes(I('plat vegan zzzxxyy'), ctx);
    expect(r.cle).toBe('rep.relache');
    expect(r.actions.length).toBeGreaterThan(0);
  });

  test('avec ce que j’ai : frigo vide', () => {
    const r = repondreRecettes(I("recettes avec ce que j'ai"), ctx);
    expect(r.vide).toBe(true);
    expect(r.cle).toBe('rep.frigoVide');
  });

  test('avec ce que j’ai : triées par ingrédients manquants', () => {
    const r0 = recipes.find((x) => x.ingredients.length >= 4);
    const fridge = r0.ingredients.map((x) => x.key);
    const r = repondreRecettes(I("recettes avec ce que j'ai"), { ...ctx, fridge });
    expect(r.cle).toBe('rep.frigo');
    const manques = r.actions.map((a) => r.meta[a.recetteId].manquants);
    expect([...manques].sort((a, b) => a - b)).toEqual(manques);
    expect(r.actions.map((a) => a.recetteId)).toContain(r0.id);
    expect(manques[0]).toBe(0);
  });

  test('ingrédients cités : ne dépend pas du frigo', () => {
    const r0 = recipes.find((x) => x.ingredients.length >= 3);
    const phrase = `j'ai ${r0.ingredients
      .slice(0, 3)
      .map((x) => texts.ingredientName(x.key))
      .join(' et ')}`;
    const i = I(phrase);
    expect(i.mode).toBe('frigo');
    const r = repondreRecettes(i, ctx);
    expect(r.vide === (r.actions.length === 0)).toBe(true);
  });

  test('remplacer le dîner de jeudi par plus léger', () => {
    const r = repondreRecettes(I('remplace le dîner de jeudi par plus léger'), ctx);
    expect(r.actions.length).toBeGreaterThan(0);
    for (const a of r.actions) {
      expect(a).toEqual(
        expect.objectContaining({ type: 'remplacer_repas', jour: '2026-12-10', moment: 'soir' })
      );
      expect(a.recetteId).not.toBe(plats[6].id);
      expect(catalog.get(a.recetteId).tags).toContain('leger');
    }
  });

  test('ajouter 2 petits-déjeuners aux fruits : repas du matin visés', () => {
    const p = {
      ...plan,
      meals: [...plan.meals, meal(2, 'matin', plats[9].id), meal(3, 'matin', plats[10].id)],
    };
    const r = repondreRecettes(I('ajoute 2 petits-déjeuners aux fruits'), { ...ctx, plan: p });
    expect(r.actions.length).toBeGreaterThan(0);
    expect(r.actions.length).toBeLessThanOrEqual(2);
    r.actions.forEach((a) => {
      expect(a.type).toBe('ajouter_recette');
      expect(a.moment).toBe('matin');
    });
    expect(new Set(r.actions.map((a) => a.recetteId)).size).toBe(r.actions.length);
  });

  test('ajouter sans semaine : seulement des recettes à voir', () => {
    const r = repondreRecettes(I('ajoute un dîner léger'), { ...ctx, plan: null });
    expect(r.cle).toBe('rep.sansSemaine');
    expect(r.actions.every((a) => a.type === 'voir_recette')).toBe(true);
  });

  test('repas verrouillé : réponse claire', () => {
    const r = repondreRecettes(I('remplace le dîner de vendredi par plus léger'), ctx);
    expect(r.cle).toBe('rep.verrouille');
    expect(r.actions).toEqual([]);
  });

  test('jamais d’erreur sur des entrées vides', () => {
    expect(() => repondreRecettes(null, null)).not.toThrow();
    expect(() => repondreRecettes({}, {})).not.toThrow();
    expect(() => candidatsRecettes(null, null)).not.toThrow();
    expect(() => baseRecettes(null)).not.toThrow();
  });

  test('candidats pour l’IA : compacts et filtrés', () => {
    const c = candidatsRecettes(I('plat végétarien'), ctx, 200);
    expect(c.length).toBeGreaterThan(0);
    expect(c.length).toBeLessThanOrEqual(80);
    for (const x of c) {
      expect(Object.keys(x).sort()).toEqual(['id', 'kcal', 'minutes', 'tags', 'titre']);
      expect(x.tags).toContain('vegetarien');
    }
  });
});

describe('IA : contexte et conversion', () => {
  const existe = (id) => !!catalog.get(id);
  const valid = { plan, existeRecette: existe, programme: null };

  test('contexte recettes : limites du contrat', () => {
    const grosPlan = {
      weekStart: '2026-12-07',
      meals: Array.from({ length: 21 }, (_, k) =>
        meal(Math.floor(k / 3), ['matin', 'midi', 'soir'][k % 3], plats[k].id)
      ),
    };
    const c = contexteRecettes({
      profil: profilCompact({ goal: 'masse', sex: 'm', age: 30, weightKg: 80, heightCm: 180 }),
      plan: grosPlan,
      texts,
      fridge: Array.from({ length: 60 }, (_, k) => `i${k}`),
      candidats: Array.from({ length: 100 }, (_, k) => ({ id: `r${k}` })),
    });
    expect(c.semaine.length).toBeLessThanOrEqual(28);
    expect(c.semaine[0]).toEqual({
      jour: '2026-12-07',
      moment: 'matin',
      recetteId: plats[0].id,
      titre: texts.recipeTitle(plats[0].id),
    });
    expect(c.frigo.length).toBe(40);
    expect(c.candidats.length).toBe(80);
    expect(c.profil).toEqual({ objectif: 'masse', sexe: 'm', age: 30, poidsKg: 80, tailleCm: 180 });
  });

  test('profil compact : valeurs absentes = null', () => {
    expect(profilCompact(null)).toEqual({
      objectif: null,
      sexe: null,
      age: null,
      poidsKg: null,
      tailleCm: null,
    });
    expect(profilCompact({ age: '', weightKg: 'x' }).age).toBe(null);
  });

  test('question : nettoyée et limitée à 500 caractères', () => {
    expect(questionPropre('a'.repeat(900)).length).toBe(LIMITES.question);
    expect(questionPropre('bon\u0000jour\n')).toBe('bon jour');
    expect(questionPropre(null)).toBe('');
  });

  test('recettes : identifiants inconnus ignorés, repas inexistant = « voir »', () => {
    const bon = plats[20].id;
    const l = convertirActions(
      'recettes',
      [
        { type: 'voir_recette', recetteId: bon },
        { type: 'voir_recette', recetteId: 'recette-inventee' },
        { type: 'remplacer_repas', jour: '2026-12-10', moment: 'soir', recetteId: plats[21].id },
        { type: 'ajouter_recette', jour: '2026-12-08', moment: 'midi', recetteId: plats[22].id },
        { type: 'ajouter_recette', jour: '2030-01-01', moment: 'soir', recetteId: plats[23].id },
        {
          type: 'ajouter_recette',
          jour: '2026-12-10',
          moment: 'collation',
          recetteId: plats[24].id,
        },
        { type: 'supprimer_tout' },
        { type: 'voir_exercice', exerciceId: 'squat' },
        null,
        'x',
        { type: 'voir_recette', recetteId: bon },
      ],
      valid
    );
    expect(l).toEqual([
      { type: 'voir_recette', recetteId: bon },
      { type: 'remplacer_repas', jour: '2026-12-10', moment: 'soir', recetteId: plats[21].id },
      { type: 'voir_recette', recetteId: plats[22].id },
      { type: 'voir_recette', recetteId: plats[23].id },
      { type: 'voir_recette', recetteId: plats[24].id },
    ]);
  });

  test('muscu : exercices validés, séance assainie', () => {
    const programme = cleanProgram({
      days: [
        { id: 'j1', exercises: [{ exId: 'squat', sets: 3, repsMin: 8, repsMax: 10, rest: 90 }] },
      ],
    });
    const l = convertirActions(
      'muscu',
      [
        { type: 'voir_exercice', exerciceId: 'pompes' },
        { type: 'voir_exercice', exerciceId: 'inconnu' },
        { type: 'ajouter_exercice', exerciceId: 'gainage', jour: 'j1' },
        { type: 'ajouter_exercice', exerciceId: 'gainage', jour: 'j9' },
        { type: 'remplacer_exercice', ancienId: 'squat', nouveauId: 'pont-fessier' },
        { type: 'remplacer_exercice', ancienId: 'presse', nouveauId: 'pont-fessier' },
        { type: 'remplacer_exercice', ancienId: 'squat', nouveauId: 'inconnu' },
        {
          type: 'seance',
          exercices: [
            { exerciceId: 'pompes', series: 99, reps: -4 },
            { exerciceId: 'inconnu', series: 3, reps: 10 },
            { exerciceId: 'gainage', series: 'x', reps: 5 },
            { exerciceId: 'pompes', series: 3, reps: 10 },
          ],
        },
        { type: 'seance', exercices: [{ exerciceId: 'inconnu' }] },
        { type: 'voir_recette', recetteId: plats[0].id },
      ],
      { programme }
    );
    expect(l).toEqual([
      { type: 'voir_exercice', exerciceId: 'pompes' },
      { type: 'ajouter_exercice', exerciceId: 'gainage', jour: 'j1' },
      { type: 'ajouter_exercice', exerciceId: 'gainage', jour: null },
      { type: 'remplacer_exercice', ancienId: 'squat', nouveauId: 'pont-fessier' },
      { type: 'voir_exercice', exerciceId: 'pont-fessier' },
      {
        type: 'seance',
        exercices: [
          { exerciceId: 'pompes', series: 8, reps: 1 },
          { exerciceId: 'gainage', series: 3, reps: 10 },
        ],
      },
    ]);
  });

  test('actions plafonnées à 12', () => {
    const brutes = plats.slice(0, 30).map((r) => ({ type: 'voir_recette', recetteId: r.id }));
    expect(convertirActions('recettes', brutes, valid).length).toBe(LIMITES.actions);
  });

  test('réponse : texte nettoyé, vide inutilisable, quota', () => {
    expect(convertirReponse('recettes', null, valid)).toBe(null);
    expect(convertirReponse('recettes', { reponse: '', actions: [] }, valid)).toBe(null);
    const r = convertirReponse(
      'recettes',
      { reponse: '  Voici une idée.\u0000 ', actions: [], quota_restant: 7 },
      valid
    );
    expect(r).toEqual({ reponse: 'Voici une idée.', actions: [], quota: 7 });
    expect(convertirReponse('recettes', { reponse: 'x'.repeat(5000) }, valid).reponse.length).toBe(
      LIMITES.reponse
    );
    expect(convertirReponse('recettes', { reponse: 'ok', quota_restant: 'x' }, valid).quota).toBe(
      null
    );
  });

  test('contexte muscu : exercices et programme compacts', () => {
    const programme = cleanProgram({
      days: [
        { id: 'j1', exercises: [{ exId: 'squat', sets: 3, repsMin: 8, repsMax: 10, rest: 90 }] },
      ],
    });
    const ex = exercicesCompacts(
      { muscles: ['epaules'], sansMateriel: true, materiel: [] },
      { nomDe: (id) => `Nom ${id}` }
    );
    expect(ex.length).toBeLessThanOrEqual(80);
    expect(ex[0]).toEqual(expect.objectContaining({ nom: expect.stringContaining('Nom ') }));
    expect(Object.keys(ex[0]).sort()).toEqual(['id', 'materiel', 'muscles', 'nom']);
    const c = contexteMuscu({ profil: null, exercices: ex, programme });
    expect(c.programme).toEqual([{ jour: 'j1', exercices: ['squat'] }]);
  });
});
