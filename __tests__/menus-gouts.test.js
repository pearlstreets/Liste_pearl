// Goûts du foyer (lib/menus/goutsModele.js, lib/menus/gouts.js) : forme stockée tolérante, modifications pures,
// signaux de classement du générateur (favori, récent, refus qui s'efface, « jamais », goûts d'une personne),
// équipement, objectifs, frigo d'abord et anti-gaspi, raisons d'un repas, duels, semaine type, stockage.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
  multiSet: jest.fn(async (items) => {
    for (const [k, v] of items) mockStore.set(k, v);
  }),
  multiRemove: jest.fn(async (ks) => {
    ks.forEach((k) => mockStore.delete(k));
  }),
  getAllKeys: jest.fn(async () => [...mockStore.keys()]),
}));

import { INGREDIENTS, RECIPES } from './menus-fixtures';
import { generatePlan, slotIdeas } from '../lib/menus/planner';
import {
  cleanGouts,
  goutsVides,
  avecNote,
  avecRefus,
  sansRefus,
  avecPreference,
  avecDuel,
  avecRecurrent,
  sansRecurrent,
  refusDefinitifs,
  recentsDepuisHistorique,
  lireStock,
  creerScoreurPerso,
  POIDS,
  REFUS_JOURS,
} from '../lib/menus/goutsModele';
import {
  noterRecette,
  refuserRecette,
  effacerRefus,
  annulerRefus,
  listeRefusDefinitifs,
  preferenceIngredient,
  lireGouts,
  chargerGouts,
  oublierGouts,
  raisonsRepas,
  duelSuivant,
  choisirDuel,
  enregistrerDuel,
  definirContexteGouts,
} from '../lib/menus/gouts';
import { loadFridge, loadFridgeDetails, saveFridge, loadGouts } from '../lib/menus/storage';

const JOUR = 86400000;
const NOW = new Date(2026, 11, 13, 12).getTime();
const iso = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const SOIR = { '0-soir': true };
const tousSoirs = {
  '0-soir': true,
  '1-soir': true,
  '2-soir': true,
  '3-soir': true,
  '4-soir': true,
};
const ids = (list) => list.map((r) => r.id);
// Classement complet d'un créneau (même score que la génération), hasard fixe.
const classement = (profile, extra = {}) =>
  ids(
    slotIdeas({
      plan: { meals: [] },
      mealKey: '0-soir',
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile: { adults: 2, slots: SOIR, ...profile },
      n: 50,
      rng: () => 0.5,
      ...extra,
    })
  );
const rang = (list, id) => list.indexOf(id);
// Recette classée en bas sans personnalisation (cible des tests « monte »).
const dernier = (list) => list[list.length - 1];

afterEach(() => mockStore.clear());

describe('forme stockée', () => {
  test('cleanGouts : vide, invalide ou ancienne forme -> jamais d exception', () => {
    expect(cleanGouts(null)).toEqual(goutsVides());
    expect(cleanGouts('x')).toEqual(goutsVides());
    const g = cleanGouts({
      notes: { a: 'aime', b: { n: 'zz' }, __proto__: { n: 'aime' }, c: { p: { k: 'pasAime' } } },
      refus: { d: { u: 5, c: 'x' }, e: 'non' },
      ingredients: { _: { porc: 'jamais', riz: 'neutre', x: 'bizarre' }, k: { tomate: 'evite' } },
      duels: { a: { g: 2, p: 1 }, z: { g: 0, p: 0 } },
      traits: { 'p:volaille': 50, mauvais: 3 },
      vus: ['a|b', 4, 'sans-barre'],
      semaine: {
        convives: { '1-soir': { heads: 4 }, 'pas-une-cle': { heads: 2 }, '2-midi': { heads: 99 } },
        verrous: { '4-soir': { free: true }, '5-soir': { recipeId: 'poulet-riz', x: 1 } },
      },
    });
    expect(g.notes).toEqual({
      a: { n: 'aime', u: 0 },
      c: { u: 0, p: { k: { n: 'pasAime', u: 0 } } },
    });
    expect(g.refus).toEqual({ d: { u: 5, c: 1 } });
    expect(g.ingredients).toEqual({ _: { porc: 'jamais' }, k: { tomate: 'evite' } });
    expect(g.duels).toEqual({ a: { g: 2, p: 1, u: 0 } });
    expect(g.traits).toEqual({ 'p:volaille': 10 });
    expect(g.vus).toEqual(['a|b']);
    expect(g.semaine).toEqual({
      convives: { '1-soir': { heads: 4 } },
      verrous: { '4-soir': { free: true }, '5-soir': { recipeId: 'poulet-riz' } },
    });
  });

  test('modifications pures : note, refus, préférence, semaine type (entrée intacte)', () => {
    const g0 = goutsVides();
    const g1 = avecNote(g0, 'r1', 'aime', { now: 10, traits: { protein: 'volaille' } });
    expect(g0.notes).toEqual({});
    expect(g1.notes.r1).toEqual({ n: 'aime', u: 10 });
    expect(g1.traits['p:volaille']).toBe(1);
    const g2 = avecNote(g1, 'r1', 'pasAime', { personId: 'kid', now: 11 });
    expect(g2.notes.r1.p.kid.n).toBe('pasAime');
    expect(avecNote(g2, 'r1', null, { now: 12 }).notes.r1.n).toBeUndefined();
    const g3 = avecRefus(g0, 'r2', { now: 1, slot: 'soir' });
    expect(g3.refus.r2).toEqual({ u: 1, c: 1, slots: ['soir'] });
    expect(avecRefus(g3, 'r2', { now: 2 }).refus.r2.c).toBe(2);
    const g4 = avecRefus(g3, 'r3', { definitif: true, now: 5 });
    expect(refusDefinitifs(g4)).toEqual([{ id: 'r3', u: 5 }]);
    expect(sansRefus(g4, 'r3').refus.r3).toBeUndefined();
    const g5 = avecPreference(g0, null, 'porc', 'jamais');
    expect(g5.ingredients._).toEqual({ porc: 'jamais' });
    expect(avecPreference(g5, null, 'porc', 'neutre').ingredients).toEqual({});
    const g6 = avecRecurrent(g0, '1-soir', { convives: { heads: 4 }, verrou: { free: true } });
    expect(g6.semaine.convives['1-soir']).toEqual({ heads: 4 });
    expect(sansRecurrent(g6, '1-soir', 'convives').semaine).toEqual({
      convives: {},
      verrous: { '1-soir': { free: true } },
    });
    expect(sansRecurrent(g6).semaine).toEqual({ convives: {}, verrous: {} });
  });

  test('historique : semaines écoulées, restes et repas libres ignorés', () => {
    const h = [
      {
        weekStart: '2026-12-07',
        meals: [
          { key: '0-soir', recipeId: 'a' },
          { key: '1-midi', recipeId: 'a', leftoverOf: '0-soir' },
        ],
      },
      {
        weekStart: '2026-11-30',
        meals: [
          { key: '0-soir', recipeId: 'b' },
          { key: '1-soir', free: true, recipeId: 'c' },
        ],
      },
      { weekStart: '2026-10-05', meals: [{ key: '0-soir', recipeId: 'vieux' }] },
      'illisible',
    ];
    expect(recentsDepuisHistorique(h, '2026-12-14')).toEqual({ a: 1, b: 2 });
    expect(recentsDepuisHistorique(null, '2026-12-14')).toEqual({});
  });

  test('stock : clés, objets, détails ; périmé écarté ; quantité connue gardée à part', () => {
    const s = lireStock(
      [
        'riz',
        { key: 'saumon', expires: iso(NOW + JOUR) },
        { key: 'lait', expires: iso(NOW - 2 * JOUR) },
        'oeuf',
      ],
      { oeuf: { qty: 2, unit: 'u' } },
      NOW
    );
    expect(s.cles).toEqual(['riz', 'saumon', 'oeuf']);
    expect(s.sansQuantite).toEqual(['riz', 'saumon']);
    expect(s.jours.get('saumon')).toBe(1);
    expect(s.quantites.get('oeuf')).toEqual({ qty: 2, unit: 'u' });
    expect(s.quantites.has('riz')).toBe(false);
  });
});

describe('signaux de classement', () => {
  const r = (id, ing = []) => ({ id, ingredients: ing.map((key) => ({ key, qty: 1, unit: 'u' })) });

  test('rien de réglé : aucun scoreur (coût nul)', () => {
    expect(creerScoreurPerso({})).toBeNull();
    expect(creerScoreurPerso(null)).toBeNull();
  });

  test('favori et aimé montent, récent et refus descendent', () => {
    const s = creerScoreurPerso({
      now: NOW,
      favorites: ['f'],
      gouts: { notes: { a: { n: 'aime' }, p: { n: 'pasAime' } } },
      recents: { x: 1, y: 3 },
      cooked: { c: { count: 4, last: NOW - 30 * JOUR } },
    });
    expect(s.score(r('f'))).toBe(POIDS.favori);
    expect(s.score(r('a'))).toBe(POIDS.aime);
    expect(s.score(r('p'))).toBe(POIDS.pasAime);
    expect(s.score(r('x'))).toBe(POIDS.recent[1]);
    expect(s.score(r('y'))).toBeGreaterThan(s.score(r('x')));
    expect(s.score(r('c'))).toBe(8);
    expect(s.score(r('neutre'))).toBe(0);
  });

  test('refus doux : pénalité qui s efface sur 6 semaines, moitié dans un autre créneau', () => {
    const avec = (age, slots) =>
      creerScoreurPerso({
        now: NOW,
        gouts: { refus: { z: { u: NOW - age * JOUR, c: 1, slots } } },
      });
    expect(avec(0).score(r('z'))).toBeCloseTo(POIDS.refus, 5);
    expect(avec(REFUS_JOURS / 2).score(r('z'))).toBeCloseTo(POIDS.refus / 2, 5);
    expect(avec(REFUS_JOURS + 1).score(r('z'))).toBe(0);
    expect(avec(0, ['soir']).score(r('z'), null, 'midi')).toBeCloseTo(POIDS.refus / 2, 5);
    expect(avec(0, ['soir']).score(r('z'), null, 'soir')).toBeCloseTo(POIDS.refus, 5);
  });

  test('refus répétés : pénalité plafonnée (plusieurs « Changer » du même plat)', () => {
    const avec = (c) =>
      creerScoreurPerso({ now: NOW, gouts: { refus: { z: { u: NOW, c } } } }).score(r('z'));
    expect(avec(2)).toBeLessThan(avec(1));
    expect(avec(3)).toBe(POIDS.refusMax);
    expect(avec(9)).toBe(POIDS.refusMax);
    expect(POIDS.refusMax).toBeGreaterThanOrEqual(-60);
  });

  test('« jamais » exclut (foyer, ou personne qui mange) ; « évite » pénalise', () => {
    const s = creerScoreurPerso(
      {
        gouts: {
          ingredients: { _: { porc: 'jamais' }, kid: { champignon: 'jamais', tomate: 'evite' } },
          refus: { def: { u: 1, c: 1, def: true } },
        },
      },
      { members: ['moi', 'kid'] }
    );
    expect(s.exclu(r('a', ['porc-echine']))).toBe(true);
    expect(s.exclu(r('b', ['champignon']))).toBe(true);
    expect(s.exclu(r('b', ['champignon']), ['moi'])).toBe(false);
    expect(s.exclu(r('def'))).toBe(true);
    expect(s.exclu(r('c', ['riz']))).toBe(false);
    expect(s.score(r('t', ['tomate']))).toBe(POIDS.evite);
    expect(s.score(r('t', ['tomate']), ['moi'])).toBe(0);
  });

  test('plat que l enfant n aime pas : malus pour les repas en famille seulement', () => {
    const s = creerScoreurPerso(
      { gouts: { notes: { d: { p: { kid: { n: 'pasAime' } } } } } },
      { members: ['moi', 'kid'] }
    );
    expect(s.score(r('d'))).toBe(POIDS.personnePasAime);
    expect(s.score(r('d'), ['moi'])).toBe(0);
  });

  test('duels : signal faible borné', () => {
    const s = creerScoreurPerso({ gouts: { duels: { w: { g: 10, p: 0 }, l: { g: 0, p: 1 } } } });
    expect(s.score(r('w'))).toBe(POIDS.duelMax);
    expect(s.score(r('l'))).toBe(-POIDS.duel);
  });
});

describe('générateur : goûts appliqués', () => {
  test('favori monte dans le classement du créneau', () => {
    const avant = classement({});
    const cible = dernier(avant);
    const apres = classement({
      perso: { favorites: [cible], gouts: { notes: { [cible]: 'aime' } } },
    });
    expect(rang(apres, cible)).toBeLessThan(rang(avant, cible));
  });

  test('plat mangé la semaine d avant ou refusé : descend', () => {
    const avant = classement({});
    const cible = avant[0];
    expect(rang(classement({ perso: { recents: { [cible]: 1 } } }), cible)).toBeGreaterThan(0);
    const refus = { [cible]: { u: Date.now(), c: 2 } };
    expect(rang(classement({ perso: { gouts: { refus } } }), cible)).toBeGreaterThan(0);
  });

  test('refus définitif et ingrédient « jamais » : jamais proposés ni composés', () => {
    const perso = {
      gouts: {
        refus: { 'poulet-riz': { u: 1, c: 1, def: true } },
        ingredients: { _: { saumon: 'jamais' } },
      },
    };
    const liste = classement({ perso });
    expect(liste).not.toContain('poulet-riz');
    expect(liste).not.toContain('saumon-riz');
    const plan = generatePlan({
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile: { adults: 2, slots: tousSoirs, perso },
      seed: 3,
    });
    const pris = plan.meals.map((m) => m.recipeId);
    expect(pris).not.toContain('poulet-riz');
    expect(pris).not.toContain('saumon-riz');
    expect(plan.meals.length).toBe(5);
  });

  test('goûts d une personne : écarté si elle mange, gardé sinon', () => {
    const members = [
      { id: 'moi', name: 'Moi', age: 35 },
      { id: 'kid', name: 'Kid', age: 6 },
    ];
    const perso = { gouts: { ingredients: { kid: { saumon: 'jamais' } } } };
    const fam = classement({ members, perso });
    expect(fam).not.toContain('saumon-riz');
    const seul = ids(
      slotIdeas({
        plan: { meals: [{ key: '0-soir', day: 0, slot: 'soir', eaters: ['moi'] }] },
        mealKey: '0-soir',
        recipes: RECIPES,
        ingredients: INGREDIENTS,
        profile: { slots: SOIR, members, perso },
        n: 50,
        rng: () => 0.5,
      })
    );
    expect(seul).toContain('saumon-riz');
  });

  test('équipement : sans four, une étape au four écarte le plat même sans le tag', () => {
    const recettes = RECIPES.map((r) =>
      r.id === 'riz-courgette' ? { ...r, tags: [], stepKinds: { 1: 'four' } } : r
    );
    const avec = classement({ equipment: ['four', 'plaques'] }, { recipes: recettes });
    expect(avec).toContain('riz-courgette');
    const sans = classement({ equipment: ['plaques'] }, { recipes: recettes });
    expect(sans).not.toContain('riz-courgette');
  });

  test('objectif « moins de viande » : les plats végétariens montent', () => {
    const avant = classement({});
    const apres = classement({ objectives: ['moins-viande'] });
    const vege = (l) =>
      l.slice(0, 4).filter((id) => /lentilles-tomate|riz-courgette|omelette/.test(id)).length;
    expect(vege(apres)).toBeGreaterThanOrEqual(vege(avant));
    expect(rang(apres, 'boeuf-pates')).toBeGreaterThanOrEqual(rang(avant, 'boeuf-pates'));
  });

  test('frigo d abord : un aliment à finir demain fait passer son plat en tête', () => {
    const cible = 'saumon-riz';
    const liste = classement({ fridge: [{ key: 'saumon', expires: iso(Date.now() + JOUR) }] });
    expect(liste[0]).toBe(cible);
    // périmé : ignoré
    const perime = classement({ fridge: [{ key: 'saumon', expires: iso(Date.now() - 3 * JOUR) }] });
    expect(perime).toEqual(classement({}));
  });

  test('budget du plan : le frigo couvre un repas (sans quantité) ou la quantité saisie, jamais tout', () => {
    const gen = (fridge, locked = { '0-soir': 'poulet-riz' }) =>
      generatePlan({
        recipes: RECIPES,
        ingredients: INGREDIENTS,
        profile: { adults: 2, slots: SOIR, fridge },
        locked,
        seed: 1,
      });
    const sans = gen([]);
    const avec = gen(['poulet']);
    expect(avec.budget.estimated).toBeLessThan(sans.budget.estimated);
    // quantité saisie suffisante : même remise ; quantité minuscule : remise moindre (jamais négative)
    const beaucoup = gen([{ key: 'poulet', qty: 5, unit: 'kg' }]);
    expect(beaucoup.budget.estimated).toBeLessThanOrEqual(avec.budget.estimated);
    const peu = gen([{ key: 'poulet', qty: 1, unit: 'g' }]);
    expect(peu.budget.estimated).toBeGreaterThanOrEqual(avec.budget.estimated);
    expect(peu.budget.estimated).toBeLessThanOrEqual(sans.budget.estimated);
    // un poulet sans quantité, deux repas au poulet pour 4 (un paquet chacun) : le second reste à acheter
    const deux = (fridge) =>
      generatePlan({
        recipes: RECIPES,
        ingredients: INGREDIENTS,
        profile: { adults: 4, slots: { '0-soir': true, '1-soir': true }, fridge },
        locked: { '0-soir': 'poulet-riz', '1-soir': 'poulet-riz' },
        seed: 1,
      });
    const deuxSans = deux([]);
    const deuxAvec = deux(['poulet']);
    const deuxTout = deux([{ key: 'poulet', qty: 5, unit: 'kg' }]);
    expect(deuxAvec.budget.estimated).toBeGreaterThan(deuxTout.budget.estimated);
  });
});

describe('raisons et duels', () => {
  const poulet = RECIPES.find((r) => r.id === 'poulet-riz');

  test('raisonsRepas : anti-gaspi d abord, puis favori ; deux raisons au plus', () => {
    const r = raisonsRepas(poulet, {
      fridge: [{ key: 'poulet', expires: iso(Date.now()) }],
      favorites: ['poulet-riz'],
      ingredients: INGREDIENTS,
      profile: {},
      gouts: goutsVides(),
    });
    expect(r.length).toBe(2);
    expect(r[0]).toMatchObject({ type: 'frigo', key: 'menus.raisons.frigoUrgent' });
    expect(r[1].type).toBe('favori');
    expect(typeof r[0].label).toBe('string');
    expect(raisonsRepas(null)).toEqual([]);
  });

  test('raisonsRepas : restes et plat aimé', () => {
    const meal = { key: '0-soir', day: 0, recipeId: 'poulet-riz' };
    const plan = { meals: [meal, { key: '1-midi', recipeId: 'poulet-riz', leftoverOf: '0-soir' }] };
    const r = raisonsRepas(poulet, {
      meal,
      plan,
      gouts: { notes: { 'poulet-riz': 'aime' } },
      ingredients: INGREDIENTS,
      profile: {},
      max: 3,
    });
    expect(r.map((x) => x.type)).toEqual(expect.arrayContaining(['aime', 'restes']));
  });

  test('choisirDuel : deux plats différents, ni notés ni refusés, paire vue écartée', () => {
    const g = { notes: { 'poulet-riz': 'aime' }, refus: { 'boeuf-pates': { u: 1, c: 1 } } };
    let i = 0;
    const rng = () => ((i++ * 7) % 10) / 10;
    const d = choisirDuel(RECIPES, g, { rng });
    expect(d).not.toBeNull();
    expect(d.a.id).not.toBe(d.b.id);
    for (const x of [d.a, d.b]) {
      expect(['poulet-riz', 'boeuf-pates', 'tarte-dessert']).not.toContain(x.id);
    }
    expect(choisirDuel([RECIPES[0]], {})).toBeNull();
    const vus = { vus: [`${[d.a.id, d.b.id].sort().join('|')}`] };
    const seul = choisirDuel([d.a, d.b], vus, { rng: () => 0.1 });
    expect(seul).toBeNull();
  });

  test('avecDuel : gagnant et perdant comptés, repères appris', () => {
    const g = avecDuel(goutsVides(), 'a', 'b', {
      now: 3,
      traitsG: { cuisine: 'italienne' },
      traitsP: { protein: 'porc' },
    });
    expect(g.duels.a).toEqual({ g: 1, p: 0, u: 3 });
    expect(g.duels.b).toEqual({ g: 0, p: 1, u: 3 });
    expect(g.traits).toEqual({ 'c:italienne': 0.5, 'p:porc': -0.5 });
    expect(g.vus).toEqual(['a|b']);
  });
});

describe('API et stockage', () => {
  beforeEach(() => oublierGouts());

  test('noter, refuser, préférer : mémoire tout de suite, disque ensuite', async () => {
    const p = noterRecette('poulet-riz', 'aime');
    expect(lireGouts().notes['poulet-riz'].n).toBe('aime');
    await p;
    await refuserRecette('boeuf-pates', { definitif: true });
    await preferenceIngredient('kid', 'champignon', 'jamais');
    const disque = await loadGouts();
    expect(disque.notes['poulet-riz'].n).toBe('aime');
    expect(disque.refus['boeuf-pates'].def).toBe(true);
    expect(disque.ingredients.kid).toEqual({ champignon: 'jamais' });
    expect(listeRefusDefinitifs().map((x) => x.id)).toEqual(['boeuf-pates']);
    await effacerRefus('boeuf-pates');
    expect((await loadGouts()).refus).toEqual({});
  });

  test('annuler un « Changer » : le refus d avant revient tel quel (ou disparaît)', async () => {
    await refuserRecette('poulet-riz', { slot: 'soir' });
    const avant = lireGouts().refus['poulet-riz'];
    await refuserRecette('poulet-riz', { slot: 'midi' });
    expect(lireGouts().refus['poulet-riz'].c).toBe(2);
    await annulerRefus('poulet-riz', avant);
    expect((await loadGouts()).refus['poulet-riz']).toEqual(avant);
    await refuserRecette('boeuf-pates');
    await annulerRefus('boeuf-pates', null);
    expect((await loadGouts()).refus['boeuf-pates']).toBeUndefined();
  });

  test('donnée illisible sur le disque : valeurs par défaut, puis réécrite proprement', async () => {
    mockStore.set('MENUS_GOUTS', '{pas du json');
    expect(await chargerGouts({ force: true })).toEqual(goutsVides());
    await noterRecette('x', 'bof');
    expect((await loadGouts()).notes.x.n).toBe('bof');
  });

  test('duel enregistré avec le contexte courant (repères lus dans les recettes)', async () => {
    definirContexteGouts({ recipes: RECIPES, profile: { adults: 2 }, ingredients: INGREDIENTS });
    const d = duelSuivant({ rng: () => 0.3 });
    expect(d).not.toBeNull();
    await enregistrerDuel(d.a.id, d.b.id);
    expect(lireGouts().duels[d.a.id].g).toBe(1);
    definirContexteGouts({});
  });

  test('frigo : objets acceptés, clés gardées, quantités et dates à part ; ancienne forme intacte', async () => {
    mockStore.set('MENUS_FRIDGE', JSON.stringify({ v: 1, data: ['riz', 'oeuf'] }));
    expect(await loadFridge()).toEqual(['riz', 'oeuf']);
    await saveFridge(['riz', { key: 'saumon', qty: 2, unit: 'u', expires: '2026-12-15' }]);
    expect(await loadFridge()).toEqual(['riz', 'saumon']);
    expect(await loadFridgeDetails()).toEqual({
      saumon: { qty: 2, unit: 'u', expires: '2026-12-15' },
    });
    // ancien appel (clés seules) : détail gardé tant que l'aliment reste, retiré avec lui
    await saveFridge(['saumon']);
    expect((await loadFridgeDetails()).saumon.qty).toBe(2);
    await saveFridge([]);
    expect(await loadFridgeDetails()).toEqual({});
    // objet écrit directement dans MENUS_FRIDGE : la clé n'est jamais perdue
    mockStore.set('MENUS_FRIDGE', JSON.stringify({ v: 1, data: [{ key: 'lait' }, 'riz'] }));
    expect(await loadFridge()).toEqual(['lait', 'riz']);
  });
});
