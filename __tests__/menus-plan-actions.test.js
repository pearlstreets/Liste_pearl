// Plan de cuisson découpé : un minuteur par cuisson, la suite après elle (lib/menus/planActions.js).
import { getRecipes, getRecipe, getCatalog, getTexts } from '../lib/menus/recipes';
import { idFromRow } from '../lib/menus/catalog';
import { buildCookPlan } from '../lib/menus/cookPlan';
import { actionsDeRecette } from '../lib/menus/actions';
import { actionsDeTache, decouperPlan, etatDecoupe, morceaux } from '../lib/menus/planActions';
import { current, finish, advance, initState, launch, simulate } from '../lib/menus/cookEngine';

const fr = getTexts('fr');
const plans = (recipe, frSteps = fr.recipeSteps(recipe.id)) => {
  const avant = buildCookPlan({
    recipe,
    steps: frSteps,
    frSteps,
    ingredientName: fr.ingredientName,
  });
  const actions = actionsDeRecette({
    frSteps,
    ingredients: recipe.ingredients,
    nomFr: (k) => fr.ingredientName(k),
  });
  const actionsDe = actionsDeTache(avant, actions, frSteps.length);
  return { avant, actions, plan: decouperPlan(avant, actionsDe), actionsDe };
};
const faux = (steps, cles = ['poulet-filet']) =>
  plans({ id: 'x', timeMin: 40, ingredients: cles.map((key) => ({ key, qty: 1 })) }, steps);

describe('decouperPlan', () => {
  test('deux cuissons d’une étape : deux minuteurs', () => {
    const { plan } = faux(['Cuire le poulet 6 minutes à 170 °C, puis 2 minutes à 180 °C. Servir.']);
    expect(plan.tasks.map((x) => x.d).slice(0, 2)).toEqual([360, 120]);
    expect(simulate(plan, initState(plan)).done).toBe(true);
  });

  test('« mijoter 15 minutes. Servir » : servir vient après la cuisson, pas avant', () => {
    const { plan } = faux([
      'Couper le poulet en dés.',
      'Laisser mijoter le poulet 15 minutes. Servir.',
    ]);
    const cuit = plan.tasks.findIndex((x) => x.cook);
    const servir = plan.tasks[cuit + 1];
    expect(servir.actions.map((a) => a.geste)).toEqual(['servir']);
    expect(servir.need).toEqual([plan.tasks[cuit].cook.k]);
    let S = finish(plan, initState(plan), 0);
    expect(current(plan, S)).toBe(cuit);
    S = launch(plan, S, cuit);
    expect(current(plan, S)).toBe(-1);
    S = advance(plan, S, 15 * 60).S;
    expect(current(plan, S)).toBe(cuit + 1);
  });

  test('four déjà allumé par le plan : pas redemandé, sa température passe à la cuisson', () => {
    const { plan, actionsDe } = faux([
      'Couper le poulet en dés.',
      'Préchauffer le four à 200 °C, étaler le poulet sur une plaque et enfourner 20 minutes.',
    ]);
    const l = plan.tasks.flatMap(actionsDe).filter(Boolean);
    expect(plan.tasks.filter((x) => x.cook && x.cook.kind === 'four')).toHaveLength(1);
    expect(l.filter((x) => x.geste === 'prechauffer')).toEqual([]);
    expect(l.find((x) => x.geste === 'four').reperes).toMatchObject({ min: 20, temp: 200 });
  });

  test('« 2 minutes par face » : les deux faces sont comptées', () => {
    const { plan } = faux([
      'Dorer le poulet 12 minutes à feu moyen, puis ajouter le bacon et cuire 2 minutes par face.',
    ]);
    expect(plan.tasks.map((x) => x.d).slice(0, 2)).toEqual([720, 240]);
  });

  test('séance de la version d’avant : reprise sur le plan découpé, rien n’est redemandé', () => {
    const { avant, plan } = faux([
      'Couper le poulet en dés.',
      'Laisser mijoter le poulet 15 minutes. Servir.',
    ]);
    let V = finish(avant, initState(avant), 0);
    V = launch(avant, V, 1);
    V = advance(avant, V, 300).S;
    const S = etatDecoupe(avant, plan, V);
    const cuit = plan.tasks.findIndex((x) => x.cook);
    expect(S.cooks).toHaveLength(1);
    expect(S.cooks[0]).toMatchObject({ task: cuit, r: 600 });
    expect(S.st.map((x) => x.s)).toEqual(plan.tasks.map((_, i) => (i <= cuit ? 'done' : 'todo')));
    expect(simulate(plan, S).done).toBe(true);
    expect(etatDecoupe(avant, plan, { st: [] })).toBe(null);
  });

  test('une étape simple reste telle quelle', () => {
    const { avant, plan } = faux(['Couper le poulet en dés.', 'Cuire le poulet 10 minutes.']);
    expect(plan).toBe(avant);
  });

  test('entrées étranges', () => {
    expect(decouperPlan(null, () => [])).toBe(null);
    expect(morceaux(null)).toEqual([]);
    const p = { tasks: [{ src: 0 }] };
    expect(
      decouperPlan(p, () => {
        throw new Error('x');
      })
    ).toBe(p);
    expect(actionsDeTache(p, null, 1)({ src: 0 })).toEqual([null]);
  });

  test('catalogue : chaque plan va au bout, dans l’ordre, sans action perdue ni durée après le minuteur', () => {
    const cat = getCatalog();
    const pas = Math.max(1, Math.floor(cat.count / 1200));
    const ids = [
      ...getRecipes().map((r) => r.id),
      ...Array.from({ length: Math.floor(cat.count / pas) }, (_, i) => idFromRow(cat, i * pas)),
    ];
    const vus = new Set();
    const soucis = [];
    let decoupes = 0;
    let refus = 0;
    ids.forEach((id) => {
      const r = getRecipe(id);
      const steps = r && fr.recipeSteps(id);
      if (!steps || !steps.length || vus.has(id)) return;
      vus.add(id);
      const { avant, plan, actionsDe } = plans(r);
      const voulu = avant.tasks.some(
        (x) =>
          x.src != null &&
          (!x.cook || x.cook.kind === 'cuisson') &&
          morceaux(actionsDe(x)).length > 1
      );
      if (plan === avant) {
        if (voulu) refus += 1;
        return;
      }
      decoupes += 1;
      const n = (p) => p.tasks.flatMap(actionsDe).filter(Boolean).length;
      if (n(plan) !== n(avant)) soucis.push(`${id} : action perdue`);
      const cles = plan.tasks.filter((x) => x.cook).map((x) => x.cook.k);
      if (new Set(cles).size !== cles.length) soucis.push(`${id} : clé double`);
      plan.tasks.forEach((x, i) => {
        if (x.need.some((k) => !cles.includes(k))) soucis.push(`${id} : attente inconnue`);
        if (x.after.some((a) => !(a >= 0 && a < plan.tasks.length && a !== i)))
          soucis.push(`${id} : ordre`);
      });
      // séance d'avant laissée à la première cuisson : elle doit pouvoir se finir
      const c = avant.tasks.findIndex((x) => x.cook);
      if (c >= 0) {
        let V = initState(avant);
        for (let i = 0; i < c; i++) V = finish(avant, V, i);
        const R = etatDecoupe(avant, plan, launch(avant, V, c));
        if (!R || !simulate(plan, R).done) soucis.push(`${id} : reprise impossible`);
      }
      const a = simulate(avant, initState(avant)).sec;
      const b = simulate(plan, initState(plan)).sec;
      if (b > a * 1.6 + 600) soucis.push(`${id} : ${a} -> ${b} s`);
    });
    console.log(
      `plans ${vus.size}, découpés ${decoupes}, refusés ${refus}, soucis ${soucis.length}`,
      soucis.slice(0, 15)
    );
    expect(decoupes).toBeGreaterThan(300);
    expect(refus).toBeLessThan(10);
    expect(soucis.filter((x) => !/->/.test(x))).toEqual([]);
    expect(soucis.length).toBeLessThan(vus.size / 50);
  }, 40000);
});
