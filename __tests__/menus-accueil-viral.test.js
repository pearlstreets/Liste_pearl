// Accueil Menus (Ma semaine) : élan (série de semaines, repas faits / prévus), médailles, 7 ronds, message,
// reprise de cuisine et repas coché à la fin du mode cuisine.
import {
  semainesDAffilee,
  faitsSurPrevus,
  etatsSemaine,
  totalFaitsMaison,
  medaillesMenus,
  medaillesObtenuesMenus,
  messageMenus,
  cuisineEnCours,
  repasCuisineFinie,
  cumulerEconomies,
  totalEconomies,
  prochainPalierRepas,
  lundiDe,
} from '../lib/menus/menusElan';
import { repasDuPlan } from '../lib/menus/suivi';

// Lundi 14/12/2026.
const LUNDI = '2026-12-14';
const plan = {
  weekStart: LUNDI,
  meals: [
    { key: '0-soir', day: 0, recipeId: 'r1', persons: 2 },
    { key: '1-soir', day: 1, recipeId: 'r2', persons: 2 },
    { key: '2-soir', day: 2, recipeId: 'r3', persons: 2 },
    { key: '3-soir', day: 3, free: true },
    { key: '4-midi', day: 4 },
  ],
};
const mange = (meal, recipeId) => repasDuPlan(meal, { id: recipeId }, 'Plat');
const suiviAvec = (jours) => ({ jours });

describe('menusElan : semaines d’affilée', () => {
  it('lundiDe donne le lundi de la semaine', () => {
    expect(lundiDe('2026-12-17')).toBe(LUNDI);
    expect(lundiDe('pas une date')).toBe(null);
  });
  it('0 sans repas fait maison', () => {
    expect(semainesDAffilee(suiviAvec({}), '2026-12-16')).toBe(0);
  });
  it('compte les semaines consécutives, la semaine en cours vide ne casse pas la série', () => {
    // 17/11 puis 01/12 : 14 jours sans repas, absence gelée (lib/menus/reprise.js), la série continue.
    const s = suiviAvec({
      '2026-12-08': { repas: [{ id: 'menu:x', source: 'menu', mange: true }] },
      '2026-12-01': { repas: [{ id: 'libre:a', recetteId: 'r9', mange: true }] },
      '2026-11-17': { repas: [{ id: 'menu:y', source: 'menu', mange: true }] },
    });
    expect(semainesDAffilee(s, '2026-12-16')).toBe(3);
    const avecSemaine = {
      jours: { ...s.jours, '2026-12-15': { repas: [{ id: 'menu:z', source: 'menu', mange: true }] } },
    };
    expect(semainesDAffilee(avecSemaine, '2026-12-16')).toBe(4);
  });
  it('un repas saisi à la main (sans recette) ne compte pas comme fait maison', () => {
    const s = suiviAvec({ '2026-12-15': { repas: [{ id: 'libre:k', kcal: 500, mange: true }] } });
    expect(semainesDAffilee(s, '2026-12-16')).toBe(0);
    expect(totalFaitsMaison(s)).toBe(0);
  });
});

describe('menusElan : repas faits / prévus et 7 ronds', () => {
  const s = suiviAvec({ '2026-12-14': { repas: [mange(plan.meals[0], 'r1')] } });
  it('anneau = repas cochés sur repas prévus avec un plat', () => {
    expect(faitsSurPrevus(plan, s)).toEqual({ faits: 1, prevus: 3 });
    expect(faitsSurPrevus(plan, suiviAvec({}))).toEqual({ faits: 0, prevus: 3 });
  });
  it('un repas coché avec une autre recette ne compte pas', () => {
    const autre = suiviAvec({ '2026-12-14': { repas: [mange(plan.meals[0], 'autre')] } });
    expect(faitsSurPrevus(plan, autre).faits).toBe(0);
  });
  it('les 4 états : fait, aujourd’hui, prévu, libre', () => {
    const e = etatsSemaine(plan, s, '2026-12-15');
    expect(e).toHaveLength(7);
    expect(e.map((x) => x.etat)).toEqual(['fait', 'aujourdhui', 'prevu', 'libre', 'libre', 'libre', 'libre']);
    expect(e[0]).toMatchObject({ date: LUNDI, faits: 1, prevus: 1 });
    expect(e[1].aujourdhui).toBe(true);
  });
  it('aujourd’hui déjà fait reste « fait »', () => {
    const e = etatsSemaine(plan, s, LUNDI);
    expect(e[0].etat).toBe('fait');
    expect(e[0].aujourdhui).toBe(true);
  });
  it('sans plan : 7 ronds libres', () => {
    expect(etatsSemaine(null, s, LUNDI).every((x) => x.etat === 'libre')).toBe(true);
  });
});

describe('menusElan : médailles', () => {
  it('palier suivant visible même à zéro', () => {
    const m = medaillesMenus({ total: 0, semaines: 0, economie: 0 });
    expect(m[0]).toMatchObject({ cle: 'repas-proche', valeur: 10, reste: 10, progres: 0 });
    expect(m.find((x) => x.cle === 'serie')).toMatchObject({ etat: 'proche', reste: 4 });
    expect(m.find((x) => x.cle === 'economie')).toMatchObject({ etat: 'proche', reste: 100 });
    expect(m.find((x) => x.cle === 'repas-verrou')).toMatchObject({ etat: 'verrou', valeur: 25 });
    expect(m.some((x) => x.etat === 'atteint')).toBe(false);
    expect(medaillesObtenuesMenus({})).toBe(0);
  });
  it('paliers 10 / 25 / 50, série de 4 semaines, 100 € économisés', () => {
    const m = medaillesMenus({ total: 27, semaines: 4, economie: 120 });
    expect(m.find((x) => x.cle === 'repas-proche')).toMatchObject({ valeur: 50, reste: 23 });
    expect(m.find((x) => x.cle === 'repas-atteint')).toMatchObject({ valeur: 25, etat: 'atteint' });
    expect(m.find((x) => x.cle === 'serie').etat).toBe('atteint');
    expect(m.find((x) => x.cle === 'economie').etat).toBe('atteint');
    expect(medaillesObtenuesMenus({ total: 27, semaines: 4, economie: 120 })).toBe(4);
    expect(medaillesObtenuesMenus({ total: 50, semaines: 9, economie: 100 })).toBe(5);
    expect(prochainPalierRepas(50)).toBe(null);
  });
  it('économies mémorisées par semaine, même référence si rien ne change', () => {
    const a = cumulerEconomies({}, LUNDI, 12.345);
    expect(a).toEqual({ [LUNDI]: 12.35 });
    expect(cumulerEconomies(a, LUNDI, 12.35)).toBe(a);
    const b = cumulerEconomies(a, '2026-12-07', 30);
    expect(totalEconomies(b)).toBe(42.35);
    expect(cumulerEconomies(b, 'x', 5)).toBe(b);
  });
});

describe('menusElan : message du ruban', () => {
  it('semaine finie', () => {
    expect(messageMenus({ faits: 3, prevus: 3 }).cle).toBe('accueilSemaine.msg_bravo');
  });
  it('série en danger quand rien n’est fait cette semaine', () => {
    const m = messageMenus({ semaines: 2, faits: 0, prevus: 3, total: 5, faitsSemaine: 0 });
    expect(m).toMatchObject({ cle: 'accueilSemaine.msg_danger', danger: true, opts: { count: 2 } });
  });
  it('médaille toute proche', () => {
    const m = messageMenus({ semaines: 1, faits: 1, prevus: 3, total: 8, faitsSemaine: 1 });
    expect(m).toMatchObject({ cle: 'accueilSemaine.msg_medaille', opts: { count: 2, p: 10 } });
  });
  it('repas qui restent, rien sans plan', () => {
    expect(messageMenus({ faits: 1, prevus: 4, total: 1, faitsSemaine: 1 })).toMatchObject({
      cle: 'accueilSemaine.msg_reste',
      opts: { count: 3 },
    });
    expect(messageMenus({})).toBe(null);
  });
});

describe('menusElan : cuisine en cours et repas coché en fin de cuisine', () => {
  const now = Date.parse('2026-12-14T19:00:00Z');
  it('Reprendre : mode cuisine ou pas à pas de moins de 12 h', () => {
    expect(cuisineEnCours('r1', { cuisine: JSON.stringify({ id: 'r1', at: now - 1000 }) }, now)).toBe('cuisine');
    expect(cuisineEnCours('r1', { pasAPas: JSON.stringify({ idx: 2, at: now - 1000 }) }, now)).toBe('pasAPas');
    expect(cuisineEnCours('r1', { pasAPas: JSON.stringify({ idx: 0, at: now }) }, now)).toBe(null);
    expect(cuisineEnCours('r1', { cuisine: JSON.stringify({ id: 'r1', at: now - 13 * 3600e3 }) }, now)).toBe(null);
    expect(cuisineEnCours('r1', { cuisine: JSON.stringify({ id: 'r2', at: now }) }, now)).toBe(null);
    expect(cuisineEnCours('r1', { cuisine: '{abîmé' }, now)).toBe(null);
  });
  it('repas du plan coché seulement si le plat correspond et le jour est passé ou aujourd’hui', () => {
    expect(repasCuisineFinie(plan, '1-soir', 'r2', '2026-12-15')).toMatchObject({
      date: '2026-12-15',
      meal: { key: '1-soir' },
    });
    expect(repasCuisineFinie(plan, '2-soir', 'r3', '2026-12-15')).toBe(null);
    expect(repasCuisineFinie(plan, '1-soir', 'autre', '2026-12-15')).toBe(null);
    expect(repasCuisineFinie(plan, '3-soir', 'r1', '2026-12-20')).toBe(null);
    expect(repasCuisineFinie(plan, null, 'r1', '2026-12-20')).toBe(null);
  });
});
