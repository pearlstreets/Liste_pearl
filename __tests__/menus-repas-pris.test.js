// Repas pris par chaque personne (member.repas) : parts, portions, présences, créneaux, apports du jour, et
// « surtout avec ce que j'ai » (prefs.courses).
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
    setItem: jest.fn(async (k, v) => void mockStore.set(k, v)),
    removeItem: jest.fn(async (k) => void mockStore.delete(k)),
    multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.has(k) ? mockStore.get(k) : null])),
    multiSet: jest.fn(async (l) => l.forEach(([k, v]) => mockStore.set(k, v))),
    multiRemove: jest.fn(async (ks) => ks.forEach((k) => mockStore.delete(k))),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
  },
}));

import {
  REPAS_PRIS,
  cleanMember,
  memberWithMoi,
  repasDe,
  partRepas,
  mealShare,
  membersAt,
  householdMealNeeds,
  mealTarget,
  portionTarget,
  portionFactor,
  besoinsDuJour,
  creneauxPourRepas,
  needsOf,
} from '../lib/menus/needs';
import {
  cleanPrefs,
  headsFor,
  mealsForProfile,
  normalizeProfile,
  personsFor,
} from '../lib/menus/profile';
import { dayTotals, sideCandidates } from '../lib/menus/sides';
import { weekTargets } from '../lib/menus/nutrition';
import { generatePlan, setMealGuests } from '../lib/menus/planner';
import { POIDS, creerScoreurPerso } from '../lib/menus/goutsModele';
import { getCatalog, getIngredients } from '../lib/menus/recipes';
import { loadProfile, saveProfile } from '../lib/menus/storage';

const LEA = { id: 'lea', name: 'Léa', age: 32, sex: 'f', heightCm: 165, weightKg: 60 };
const TOM = { id: 'tom', name: 'Tom', age: 28, sex: 'm', heightCm: 180, weightKg: 78 };
const ADO = { id: 'ado', name: 'Max', age: 16, sex: 'm', heightCm: 172, weightKg: 60 };
const KID = { id: 'kid', name: 'Zoé', age: 8, sex: 'f', heightCm: 128, weightKg: 26 };
const avec = (m, ...repas) => ({ ...m, repas });
const perso = (members, extra = {}) => normalizeProfile({ mode: 'perso', members, ...extra });
const meal = (day, slot, extra = {}) => ({
  key: `${day}-${slot}`,
  day,
  slot,
  recipeId: 'plat',
  free: false,
  persons: 2,
  ...extra,
});
const PLAT = [{ id: 'plat', kcal: 700, protein: 40 }];
const SPORT = {
  memberId: 'lea',
  weekdays: [0, 2],
  train: { kcal: 2600, protein: 130, carbs: 320, fat: 80 },
  rest: { kcal: 2000, protein: 120, carbs: 200, fat: 75 },
  avg: { kcal: 2170, protein: 123, carbs: 234, fat: 76 },
};

describe('parts du jour', () => {
  test('non renseigné ou trois repas : exactement les parts actuelles', () => {
    for (const m of [LEA, { ...LEA, repas: null }, { ...LEA, repas: [] }, avec(LEA, ...REPAS_PRIS)])
      for (const s of [...REPAS_PRIS, 'collation']) expect(partRepas(m, s)).toBe(mealShare(s));
    const a = perso([LEA, TOM, KID]);
    const b = perso([avec(LEA, ...REPAS_PRIS), avec(TOM, ...REPAS_PRIS), KID]);
    for (const s of REPAS_PRIS) {
      expect(personsFor(b, 0, s)).toBe(personsFor(a, 0, s));
      expect(householdMealNeeds(b, 0, s)).toEqual(householdMealNeeds(a, 0, s));
    }
  });
  test('deux repas : 0,45 chacun ; un repas : plafonné à 0,60', () => {
    const deux = avec(LEA, 'midi', 'soir');
    expect(partRepas(deux, 'midi')).toBeCloseTo(0.45, 10);
    expect(partRepas(deux, 'soir')).toBeCloseTo(0.45, 10);
    expect(partRepas(deux, 'matin')).toBe(0);
    expect(partRepas(avec(LEA, 'soir'), 'soir')).toBe(0.6);
    expect(partRepas(avec(LEA, 'matin', 'soir'), 'matin')).toBeCloseTo((0.2 / 0.55) * 0.9, 10);
  });
  test('enfant et moins de 18 ans : ignoré', () => {
    for (const m of [
      avec(KID, 'soir'),
      avec(ADO, 'soir'),
      { id: 'x', child: true, repas: ['soir'] },
    ]) {
      expect(repasDe(m)).toBeNull();
      expect(partRepas(m, 'midi')).toBe(mealShare('midi'));
    }
    expect(repasDe({ id: 'x', repas: ['soir'] })).toEqual(['soir']); // sans âge, pas enfant
  });
});

describe('portions et présences', () => {
  test('un repas : seules SES quantités montent, la cible par portion ne bouge pas', () => {
    const avant = perso([LEA, TOM, KID]);
    const apres = perso([avec(LEA, 'soir'), TOM, KID]);
    const plus = portionFactor(LEA) * (0.6 / 0.35 - 1);
    expect(personsFor(apres, 0, 'soir')).toBeCloseTo(personsFor(avant, 0, 'soir') + plus, 1);
    expect(portionTarget(apres)).toEqual(portionTarget(avant));
    const kcal = (p) => mealTarget(p, 0, 'soir').kcal;
    expect(Math.abs(kcal(apres) - kcal(avant)) / kcal(avant)).toBeLessThan(0.03);
  });
  test('absent du créneau, sauf choisi explicitement (part normale)', () => {
    const p = perso([avec(LEA, 'soir'), TOM]);
    expect(membersAt(p, 0, 'midi').map((m) => m.id)).toEqual(['tom']);
    expect(headsFor(p, 0, 'midi')).toEqual({ heads: 1, adults: 1, children: 0 });
    const choisi = { eaters: ['lea', 'tom'] };
    expect(membersAt(p, 0, 'midi', choisi).map((m) => m.id)).toEqual(['lea', 'tom']);
    expect(personsFor(p, 0, 'midi', choisi)).toBe(personsFor(perso([LEA, TOM]), 0, 'midi'));
  });
  test('portionTarget reste juste quand quelqu’un, ou tout le monde, ne dîne pas', () => {
    const ref = portionTarget(perso([LEA, TOM]));
    expect(portionTarget(perso([avec(LEA, 'midi'), TOM]))).toEqual(ref);
    expect(portionTarget(perso([avec(LEA, 'midi'), avec(TOM, 'midi')]))).toEqual(ref);
  });
  test('aucun convive : jamais 0 portion, jamais d’exception', () => {
    const p = perso([avec(LEA, 'soir')]);
    expect(membersAt(p, 0, 'midi')).toEqual([]);
    expect(personsFor(p, 0, 'midi')).toBeGreaterThan(0);
    expect(headsFor(p, 0, 'midi').heads).toBeGreaterThan(0);
    expect(mealsForProfile([meal(0, 'midi')], p)[0].persons).toBeGreaterThan(0);
    expect(() => dayTotals({ meals: [meal(0, 'midi')] }, PLAT, p)).not.toThrow();
  });
  test('« Qui mange ? » : tout le foyer choisi garde celui qui ne prend pas ce repas', () => {
    const plan = { meals: [meal(0, 'midi'), meal(0, 'soir')] };
    const p = perso([avec(LEA, 'soir'), TOM]);
    const faire = (prof, key) =>
      setMealGuests({ plan, profile: prof, mealKey: key, eaters: ['lea', 'tom'] }).meals.find(
        (m) => m.key === key
      );
    expect(faire(p, '0-midi').eaters).toEqual(['lea', 'tom']);
    expect(faire(p, '0-soir').eaters).toBeFalsy();
    expect(faire(perso([LEA, TOM]), '0-midi').eaters).toBeFalsy();
  });
});

describe('créneaux et besoins du jour', () => {
  const slots = { '0-matin': true, '0-midi': true, '0-soir': true, '1-midi': false };
  test('un créneau que personne ne prend est éteint, jamais rallumé', () => {
    const p = { mode: 'perso', members: [avec(LEA, 'soir')], slots };
    const out = creneauxPourRepas(p);
    expect(out).toEqual({ '0-matin': false, '0-midi': false, '0-soir': true, '1-midi': false });
    expect(p.slots).toBe(slots);
    expect(slots['0-midi']).toBe(true);
  });
  test('un enfant ou une personne sans repas renseigné garde midi et soir', () => {
    for (const autre of [KID, TOM]) {
      const out = creneauxPourRepas({ mode: 'perso', members: [avec(LEA, 'soir'), autre], slots });
      expect(out['0-midi']).toBe(true);
      expect(out['0-soir']).toBe(true);
    }
    expect(creneauxPourRepas({ mode: 'perso', members: [LEA], slots })).toEqual(slots);
  });
  test('besoinsDuJour : repas pris, couvert et reste montré', () => {
    const b = besoinsDuJour(perso([avec(LEA, 'soir')]), avec(LEA, 'soir'), 0);
    expect(b.repas.map((r) => r.slot)).toEqual(['soir']);
    expect(b.couvert).toBe(Math.round(b.kcal * 0.6));
    expect(b.reste).toBe(b.kcal - b.couvert);
    expect(b.sport).toBe(false);
    expect(b.entrainement).toBeNull();
    const s = perso([LEA], { sport: SPORT });
    expect(besoinsDuJour(s, LEA, 0)).toMatchObject({ kcal: 2600, sport: true, entrainement: true });
    expect(besoinsDuJour(s, LEA, 1)).toMatchObject({
      kcal: 2000,
      sport: true,
      entrainement: false,
    });
  });
});

describe('apports du jour : fiche Sport et repas pris', () => {
  const plan = { meals: [meal(0, 'soir'), meal(1, 'soir')] };
  test('dayTotals : entraînement contre repos, besoins du jour et reste', () => {
    const p = perso([LEA], { sport: SPORT });
    const [lun, mar, mer] = dayTotals(plan, PLAT, p);
    expect([lun.entrainement, mar.entrainement, mer.entrainement]).toEqual([true, false, true]);
    const [a, b] = [lun.members[0], mar.members[0]];
    expect([a.jourKcal, a.jourProtein, b.jourKcal, b.jourProtein]).toEqual([2600, 130, 2000, 120]);
    expect([a.targetKcal, b.targetKcal]).toEqual([910, 700]);
    expect(a.kcal).toBeGreaterThan(b.kcal);
    expect(a.reste).toBe(a.jourKcal - a.kcal);
    expect(dayTotals(plan, PLAT, perso([LEA]))[0].entrainement).toBeNull();
  });
  test('un seul repas par jour : la portion et la cible montent ensemble', () => {
    const n = dayTotals(plan, PLAT, perso([LEA]))[0].members[0];
    const u = dayTotals(plan, PLAT, perso([avec(LEA, 'soir')]))[0].members[0];
    expect(u.kcal / n.kcal).toBeCloseTo(0.6 / 0.35, 1);
    expect(u.targetKcal / n.targetKcal).toBeCloseTo(0.6 / 0.35, 1);
  });
  test('weekTargets : mêmes besoins que les courses', () => {
    const p = perso([avec(LEA, 'soir'), TOM], { sport: SPORT });
    const { days } = weekTargets(plan, PLAT, p);
    expect([days[0].entrainement, days[1].entrainement]).toEqual([true, false]);
    const lea = days[0].members.find((m) => m.id === 'lea');
    expect(lea).toMatchObject({
      jourKcal: needsOf(p, LEA, 0).kcal,
      jourProtein: 130,
      targetKcal: 1560,
    });
    expect(lea.reste).toBe(lea.jourKcal - lea.kcal);
  });
});

describe('persistance', () => {
  test('cleanMember et memberWithMoi : ordre fixe, sans doublon, vide = non renseigné', () => {
    expect(cleanMember({ id: 'a', repas: ['soir', 'midi', 'soir', 'gouter'] }).repas).toEqual([
      'midi',
      'soir',
    ]);
    for (const r of [null, [], 'soir', ['gouter']])
      expect(cleanMember({ id: 'a', repas: r }).repas).toBeUndefined();
    expect(memberWithMoi(avec(LEA, 'soir'), { age: 40 }).repas).toEqual(['soir']);
  });
  test('gardé à l’enregistrement et à la relecture', async () => {
    await saveProfile(perso([avec(LEA, 'soir'), TOM], { prefs: { courses: 'peu' } }));
    const p = await loadProfile();
    expect(p.members[0].repas).toEqual(['soir']);
    expect(p.members[1].repas).toBeUndefined();
    expect(p.prefs.courses).toBe('peu');
  });
});

describe('courses, goûts', () => {
  test('prefs.courses : peu ou rien', () => {
    expect(cleanPrefs({ courses: 'peu' }).courses).toBe('peu');
    for (const v of [null, 'beaucoup', 1])
      expect(cleanPrefs({ courses: v }).courses).toBeUndefined();
  });
  test('« surtout avec ce que j’ai » : au moins autant de plats avec le frigo', () => {
    const fridge = ['courgette', 'oeuf', 'pois-chiche'];
    const compte = (courses) => {
      let n = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const profile = {
          ...normalizeProfile({ adults: 2, month: 9, prefs: { courses } }),
          fridge,
        };
        const cat = getCatalog();
        const plan = generatePlan({
          recipes: cat,
          ingredients: getIngredients(),
          profile,
          seed,
          weekStart: '2026-10-05',
        });
        for (const m of plan.meals.filter((x) => x.recipeId && !x.leftoverOf)) {
          const r = cat.get ? cat.get(m.recipeId) : cat.find((x) => x.id === m.recipeId);
          if (r.ingredients.some((i) => fridge.includes(i.key))) n++;
        }
      }
      return n;
    };
    expect(compte('peu')).toBeGreaterThan(compte(null));
  });
  test('accompagnements : un ingrédient « jamais » n’est jamais proposé', () => {
    const faire = (profile) => sideCandidates(getCatalog(), getIngredients(), profile, { n: 6 });
    const p = normalizeProfile({ adults: 2 });
    const libres = faire(p);
    expect(libres.length).toBeGreaterThan(0);
    const key = libres[0].ingredients.find((i) => !i.optional).key;
    const gouts = { ingredients: { _: { [key]: 'jamais' } } };
    const filtres = faire({ ...p, perso: { gouts } });
    for (const r of filtres)
      expect(r.ingredients.some((i) => !i.optional && i.key === key)).toBe(false);
  });
  test('aliments adorés exposés au générateur, sans doublon', () => {
    const s = creerScoreurPerso(
      {
        gouts: {
          ingredients: {
            _: { riz: 'adore', tomate: 'jamais' },
            lea: { riz: 'adore', oeuf: 'adore' },
          },
        },
      },
      { members: ['lea'] }
    );
    expect(s.adores).toEqual(['oeuf', 'riz']);
    // au-delà de trois plats, le riz ne rapporte plus ; l'œuf, encore frais, continue
    const r = (...ks) => ({ id: ks.join('-'), ingredients: ks.map((key) => ({ key })) });
    expect(s.lassitude(r('riz'), new Map([['riz', 2]]))).toBe(0);
    expect(s.lassitude(r('riz'), new Map([['riz', 3]]))).toBe(-POIDS.adore);
    expect(s.lassitude(r('oeuf'), new Map([['riz', 3]]))).toBe(0);
    // une variante compte pour l'aliment adoré : le score et la lassitude parlent du même riz
    expect(s.adoresDe(r('riz-basmati'))).toEqual(['riz']);
    expect(s.lassitude(r('riz-basmati'), new Map([['riz', 3]]))).toBe(-POIDS.adore);
  });
  test('convives : les présents habituels ne sont pas enregistrés, un autre choix si', () => {
    const p = perso([avec(LEA, 'soir'), TOM]);
    const plan = { meals: [meal(0, 'midi')] };
    const de = (eaters) => setMealGuests({ plan, profile: p, mealKey: '0-midi', eaters }).meals[0].eaters;
    expect(de(['tom'])).toBeUndefined();
    expect(de(['lea', 'tom'])).toEqual(['lea', 'tom']);
  });
});

describe('trois repas mangés, un seul préparé avec l’app', () => {
  const soirs = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [`${d}-soir`, true]));
  const tous = { ...soirs };
  for (let d = 0; d < 7; d++) tous[`${d}-midi`] = true;
  test('la part du soir ne dépend pas du nombre de repas préparés', () => {
    for (const membre of [TOM, avec(TOM, 'matin', 'midi', 'soir'), avec(TOM, 'midi', 'soir')]) {
      const seul = householdMealNeeds(perso([membre], { slots: soirs }), 2, 'soir');
      const complet = householdMealNeeds(perso([membre], { slots: tous }), 2, 'soir');
      expect(seul).toEqual(complet);
      expect(personsFor(perso([membre], { slots: soirs }), 2, 'soir')).toBe(
        personsFor(perso([membre], { slots: tous }), 2, 'soir')
      );
    }
  });
  test('seul un repas vraiment unique est agrandi', () => {
    const kcal = (m) => householdMealNeeds(perso([m], { slots: soirs }), 2, 'soir').kcal;
    expect(kcal(avec(TOM, 'soir'))).toBeGreaterThan(kcal(avec(TOM, 'midi', 'soir')));
    expect(kcal(avec(TOM, 'matin', 'midi', 'soir'))).toBe(kcal(TOM));
  });
});
