import {
  cleanMuscu,
  bodyStats,
  muscuNeeds,
  daySchedule,
  dayPlan,
  recipesForMeal,
  weightTrend,
  addWeight,
  hourLabel,
  proteinSwaps,
} from '../lib/menus/muscu';
import RECIPES from '../data/menus/recipes.json';

const homme = {
  sex: 'm',
  age: 28,
  heightCm: 178,
  weightKg: 72,
  trainDays: 4,
  trainHour: 18,
  goal: 'masse',
  meals: 5,
};

describe('muscu', () => {
  test('fiche vide : aucun calcul, jamais d exception', () => {
    expect(bodyStats({})).toBeNull();
    expect(muscuNeeds(null)).toBeNull();
    expect(dayPlan(undefined)).toEqual([]);
    expect(cleanMuscu({ age: 'abc', weightKg: '72,5' }).weightKg).toBe(72.5);
  });
  test('corps et poids idéal', () => {
    const b = bodyStats(homme);
    expect(b.bmi).toBeCloseTo(22.7, 1);
    expect(b.healthyMin).toBeGreaterThan(55);
    expect(b.healthyMax).toBeLessThan(80);
    expect(b.ideal).toBeGreaterThan(65);
    expect(b.ideal).toBeLessThan(75);
  });
  test('prise de masse : surplus, protéines 1,8 g/kg, poids cible au-dessus', () => {
    const n = muscuNeeds(homme);
    expect(n.kcal).toBeGreaterThan(n.maintenance);
    expect(n.protein).toBe(Math.round(72 * 1.8));
    expect(n.target).toBeGreaterThan(72);
    expect(n.weeklyKg).toBeGreaterThan(0);
    expect(n.weeks).toBeGreaterThan(0);
    // moyenne de la semaine conservée
    expect(Math.abs(n.train.kcal * 4 + n.rest.kcal * 3 - n.kcal * 7)).toBeLessThan(80);
  });
  test('sèche : déficit, jamais sous le plancher', () => {
    const n = muscuNeeds({ ...homme, weightKg: 90, goal: 'seche', pace: 'rapide' });
    expect(n.kcal).toBeLessThan(n.maintenance);
    expect(n.kcal).toBeGreaterThanOrEqual(1600);
    expect(n.target).toBeLessThan(90);
  });
  test('journée : repas avant et après la séance, aucun pendant', () => {
    const s = daySchedule(homme, true);
    const start = 18 * 60,
      end = start + 60;
    expect(s.some((x) => x.kind === 'pre' || x.pre)).toBe(true);
    expect(s.some((x) => x.kind === 'post' || x.post)).toBe(true);
    expect(s.every((x) => x.at <= start - 30 || x.at >= end)).toBe(true);
    expect(s.reduce((t, x) => t + x.share, 0)).toBeCloseTo(1, 5);
  });
  test('grammes : le total de la journée tombe près de la cible', () => {
    const n = muscuNeeds(homme);
    for (const [training, meals] of [
      [true, 4],
      [false, 4],
      [true, 5],
      [false, 6],
      [true, 3],
    ]) {
      const day = dayPlan({ ...homme, meals }, { training });
      const tot = day.reduce(
        (t, x) => ({ kcal: t.kcal + x.total.kcal, p: t.p + x.total.protein }),
        { kcal: 0, p: 0 }
      );
      const ref = training ? n.train : n.rest;
      expect(Math.abs(tot.kcal - ref.kcal) / ref.kcal).toBeLessThan(0.06);
      // protéines : au moins la cible, jamais plus de 30 % au-dessus
      expect(tot.p).toBeGreaterThanOrEqual(ref.protein * 0.95);
      expect(tot.p).toBeLessThanOrEqual(ref.protein * 1.3);
      day.forEach((x) => expect(x.foods.length).toBeGreaterThan(0));
    }
  });
  test('végan : aucune viande ni produit laitier', () => {
    const day = dayPlan(homme, { training: true, diets: ['vegan'] });
    const keys = day.flatMap((x) => x.foods.map((f) => f.key));
    ['poulet-filet', 'saumon', 'oeuf', 'fromage-blanc', 'yaourt-grec'].forEach((k) =>
      expect(keys).not.toContain(k)
    );
  });
  test('recettes adaptées', () => {
    const l = recipesForMeal(RECIPES, { kcal: 800, protein: 45 }, { diets: ['vegetarien'] });
    expect(l.length).toBe(4);
    l.forEach((x) => expect(x.recipe.tags).toContain('vegetarien'));
    expect(proteinSwaps('poulet-filet', 150, []).length).toBeGreaterThan(0);
  });
  test('suivi du poids', () => {
    let m = homme;
    m = addWeight(m, '2026-11-01', 72);
    m = addWeight(m, '2026-11-08', 72);
    m = addWeight(m, '2026-11-15', 72.1);
    m = addWeight(m, '2026-11-15', 72.05);
    expect(m.weights.length).toBe(3);
    const t = weightTrend(m);
    expect(t.advice).toBe('plus');
    expect(hourLabel(7 * 60 + 30)).toBe('7h30');
  });
});

describe('idealDay jour de repos', () => {
  const { idealDay } = require('../lib/menus/muscu');
  it('sans séance ni douche, avec réveil, repas et coucher', () => {
    const v = { sex: 'h', age: 30, heightCm: 180, weightKg: 80, trainDays: 3, wakeHour: 7, sleepHour: 23 };
    const kinds = idealDay(v, { training: false }).map((x) => x.kind);
    expect(kinds).not.toContain('seance');
    expect(kinds).not.toContain('douche');
    expect(kinds[0]).toBe('reveil');
    expect(kinds[kinds.length - 1]).toBe('dodo');
    expect(idealDay(v).map((x) => x.kind)).toContain('seance');
  });
});
