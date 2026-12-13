// « Ce que j'ai déjà » (Ma semaine) : aliment reconnu même écrit autrement, bonus des plats qui l'utilisent,
// courses partagées entre « À acheter » et « Déjà chez vous », idées de « Remplacer » qui l'utilisent d'abord,
// régimes et allergies jamais enfreints.
import {
  formeNom,
  testeurFrigo,
  alimentsUtilises,
  bonusFrigo,
  prefererFrigo,
  partagerCourses,
  lignesCochees,
  basculerAliment,
  sectionsChezVous,
  BONUS_FRIGO,
  MAX_FRIGO,
  ALIMENTS_FREQUENTS,
} from '../lib/menus/dejaChezVous';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { getRecipes, getCatalog, getIngredients, resetMenusCache } from '../lib/menus/recipes';
import { generatePlan, slotIdeas, rejectReason } from '../lib/menus/planner';

describe('formeNom et testeurFrigo', () => {
  test('pluriel, ligature et accents : « oeufs » = « œuf » = « Œufs »', () => {
    expect(formeNom('oeufs')).toBe('oeuf');
    expect(formeNom('œuf')).toBe('oeuf');
    expect(formeNom('Œufs')).toBe('oeuf');
    expect(formeNom('Pommes de terre')).toBe(formeNom('pomme-de-terre'));
    expect(formeNom('riz')).toBe('riz'); // mot court gardé
    expect(formeNom('')).toBe('');
    expect(formeNom(null)).toBe('');
  });

  test('clé exacte, ingrédient libre, ligne scindée « clé|famille »', () => {
    const t = testeurFrigo(['oeuf', 'pomme-de-terre']);
    expect(t.has('oeuf')).toBe(true);
    expect(t.has('libre:Œufs')).toBe(true);
    expect(t.has('libre:oeufs|u')).toBe(true);
    expect(t.has('libre:pommes de terre')).toBe(true);
    expect(t.has('pomme')).toBe(false); // jamais « pomme » pour « pomme de terre »
    expect(t.has('poulet-filet')).toBe(false);
    expect(t.has('')).toBe(false);
    expect(t.has(null)).toBe(false);
  });

  test('nom affiché (nomDe) : « Filet de poulet » écrit librement', () => {
    const t = testeurFrigo(['poulet-filet'], (k) => (k === 'poulet-filet' ? 'Filet de poulet' : k));
    expect(t.has('libre:filets de poulet')).toBe(true);
  });

  test('entrées invalides ignorées, doublons retirés, nomDe qui lève sans effet', () => {
    const t = testeurFrigo(['riz', 'riz', 42, null, ''], () => {
      throw new Error('x');
    });
    expect(t.size).toBe(1);
    expect(t.cles).toEqual(['riz']);
    expect(t.has('riz')).toBe(true);
    expect(testeurFrigo(undefined).size).toBe(0);
  });
});

describe('bonus des plats', () => {
  const recette = {
    ingredients: [
      { key: 'poulet-filet', qty: 400, unit: 'g' },
      { key: 'riz', qty: 300, unit: 'g' },
      { key: 'riz', qty: 50, unit: 'g' },
      { key: 'persil', qty: 1, unit: 'u', optional: true },
      { key: 'carotte', qty: 2, unit: 'u' },
      { key: 'oignon', qty: 1, unit: 'u' },
      null,
    ],
  };
  test('aliments utilisés : ordre de la recette, sans doublon ni facultatif, au plus 3', () => {
    expect(alimentsUtilises(recette, ['riz', 'persil', 'poulet-filet'])).toEqual(['poulet-filet', 'riz']);
    expect(alimentsUtilises(recette, ['riz', 'carotte', 'oignon', 'poulet-filet'])).toHaveLength(MAX_FRIGO);
    expect(alimentsUtilises(recette, [])).toEqual([]);
    expect(alimentsUtilises(null, ['riz'])).toEqual([]);
    expect(alimentsUtilises(recette, new Set(['riz']))).toEqual(['riz']);
  });
  test('bonus : BONUS_FRIGO par aliment, plafonné', () => {
    expect(bonusFrigo(recette, ['riz'])).toBe(BONUS_FRIGO);
    expect(bonusFrigo(recette, ['riz', 'carotte', 'oignon', 'poulet-filet'])).toBe(BONUS_FRIGO * MAX_FRIGO);
    expect(bonusFrigo(recette, ['tofu'])).toBe(0);
    expect(bonusFrigo({ ingredients: [{ key: 'libre:oeufs', qty: 3 }] }, ['oeuf'])).toBe(BONUS_FRIGO);
  });
});

describe('courses : À acheter / Déjà chez vous', () => {
  const lignes = [
    { key: 'oeuf', qty: 6, unit: 'u' },
    { key: 'riz', qty: 500, unit: 'g' },
    { key: 'libre:tomates|u', qty: 3, unit: 'u' },
    { key: 'lait', qty: 1, unit: 'l' },
    null,
  ];
  test('rien de perdu : chaque ligne valide est dans l’une des deux listes, intacte et dans l’ordre', () => {
    const { aAcheter, dejaLa } = partagerCourses(lignes, ['œufs', 'tomate']);
    // « œufs » (saisi) n'est pas une clé du catalogue : reconnu par sa forme
    expect(dejaLa.map((l) => l.key)).toEqual(['oeuf', 'libre:tomates|u']);
    expect(aAcheter.map((l) => l.key)).toEqual(['riz', 'lait']);
    expect(aAcheter[0]).toBe(lignes[1]);
    expect(aAcheter.length + dejaLa.length).toBe(4);
  });
  test('frigo vide : tout est à acheter', () => {
    const { aAcheter, dejaLa } = partagerCourses(lignes, []);
    expect(aAcheter).toHaveLength(4);
    expect(dejaLa).toHaveLength(0);
  });
  test('lignes cochées : ordre des lignes gardé', () => {
    expect(lignesCochees(lignes, ['lait', 'oeuf']).map((l) => l.key)).toEqual(['oeuf', 'lait']);
    expect(lignesCochees(lignes, new Set())).toEqual([]);
  });
});

describe('basculerAliment', () => {
  test('ajoute, retire, sans toucher aux autres ni doublon', () => {
    expect(basculerAliment(['riz'], 'oeuf')).toEqual(['riz', 'oeuf']);
    expect(basculerAliment(['riz', 'oeuf'], 'riz')).toEqual(['oeuf']);
    expect(basculerAliment(['riz', 'riz', 3], null)).toEqual(['riz']);
    expect(basculerAliment(undefined, 'riz')).toEqual(['riz']);
  });
});

describe('sectionsChezVous', () => {
  const ings = { brocoli: {}, riz: {}, oeuf: {}, poulet: {}, sel: { pantry: true } };
  test('un aliment retiré quitte « Chez vous » (nombre et liste) et retrouve sa section', () => {
    const avec = basculerAliment([], 'brocoli');
    const a = sectionsChezVous(avec, ['poulet|viande', 'sel'], ings);
    expect(a.chezVous).toEqual(['brocoli']);
    expect(a.frequents).not.toContain('brocoli');
    const sans = basculerAliment(avec, 'brocoli');
    const b = sectionsChezVous(sans, ['poulet|viande', 'sel'], ings);
    expect(b.chezVous).toEqual([]);
    expect(b.chezVous.length).toBe(0);
    expect(b.duMenu).toEqual(['poulet']);
    expect(b.frequents).toContain('brocoli');
  });
  test('aucun recouvrement entre les sections, placard et inconnus écartés', () => {
    const r = sectionsChezVous(['riz', 'libre:Pesto'], ['brocoli', 'brocoli', 'riz', 'inconnu', 'sel'], ings, {
      max: 5,
    });
    expect(r.chezVous).toEqual(['riz', 'libre:Pesto']);
    expect(r.duMenu).toEqual(['brocoli']);
    expect(r.frequents).toEqual(ALIMENTS_FREQUENTS.filter((k) => k === 'oeuf'));
    const tout = [...r.chezVous, ...r.duMenu, ...r.frequents];
    expect(new Set(tout).size).toBe(tout.length);
  });
});

describe('planificateur : ce qui est déjà là passe devant', () => {
  beforeAll(() => {
    setGenSource(null);
    resetGenSource();
    resetMenusCache();
  });
  afterAll(() => {
    setGenSource(null);
    resetMenusCache();
  });

  test('aliments fréquents : tous dans la table d’ingrédients', () => {
    const ings = getIngredients();
    for (const k of ALIMENTS_FREQUENTS) expect(ings[k]).toBeTruthy();
  });

  test.each([
    ['recettes écrites à la main', () => getRecipes()],
    ['catalogue complet', () => getCatalog()],
  ])('Remplacer (%s) : les idées utilisent plus souvent le frigo, sans enfreindre le régime', (_n, source) => {
    const recipes = source();
    const ings = getIngredients();
    const base = { adults: 2, children: 0, diets: ['vegetarien'] };
    const frigo = ['courgette', 'oeuf', 'riz'];
    const uses = (r) => alimentsUtilises(r, frigo).length;
    let sans = 0;
    let avec = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const plan = generatePlan({ recipes, ingredients: ings, profile: base, seed });
      const key = plan.meals.find((m) => m.slot === 'soir' && m.recipeId && !m.leftoverOf).key;
      const a = slotIdeas({ plan, mealKey: key, recipes, ingredients: ings, profile: base, n: 3, seed: `s${seed}` });
      const b = slotIdeas({
        plan,
        mealKey: key,
        recipes,
        ingredients: ings,
        profile: { ...base, fridge: frigo },
        n: 3,
        seed: `s${seed}`,
      });
      for (const r of a) sans += uses(r);
      for (const r of b) {
        avec += uses(r);
        // végétarien : jamais un plat que le profil écarte, frigo ou pas
        expect(rejectReason(r, ings, base)).toBeNull();
      }
    }
    expect(avec).toBeGreaterThan(sans);
  });
});

describe('prefererFrigo (tirage de secours de « Remplacer »)', () => {
  const plat = (id, keys) => ({ id, ingredients: keys.map((key) => ({ key })) });
  const a = plat('a', ['tomate']);
  const b = plat('b', ['poulet-filet', 'riz']);
  const c = plat('c', ['riz']);
  it('fait passer devant les plats qui utilisent le frigo, ordre stable sinon', () => {
    expect(prefererFrigo([a, b, c], ['riz', 'poulet-filet'], 2).map((r) => r.id)).toEqual(['b', 'c']);
  });
  it('sans frigo : ordre d origine, n plats', () => {
    expect(prefererFrigo([a, b, c], [], 2).map((r) => r.id)).toEqual(['a', 'b']);
  });
  it('entrées invalides : aucune erreur', () => {
    expect(prefererFrigo(null, ['riz'], 3)).toEqual([]);
    expect(prefererFrigo([null, a], undefined).map((r) => r.id)).toEqual(['a']);
  });
});
