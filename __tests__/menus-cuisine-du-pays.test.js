// Recettes du pays où se trouve la personne, repas de la journée (petit-déjeuner, midi, soir) et « N repas par jour ».
import { choisirPays, paysConnu, nomPays, repasDeLHeure, REPAS_PAYS } from '../lib/menus/paysIci';
import { CODES, NOMS } from '../lib/menus/paysDonnees';
import { connusEnPremier, estClassique, vraiPays } from '../lib/menus/paysConnus';
import { CONNUS } from '../lib/menus/paysConnusDonnees';
import { creneauxDuRepas, repasParJour, repasPrevu, repasGardes } from '../lib/menus/accueil';
import { normalizeProfile, defaultSlots } from '../lib/menus/profile';
import { getCore, rowFromId, idFromRow } from '../lib/menus/catalog';
import { GROUPS, groupColumn } from '../lib/menus/groups';
import { filterMask } from '../lib/menus/searchIndex';
import { filterRecipes } from '../lib/menus/search';
import { filtresInitiaux, pucesActives, retirerPuce } from '../lib/menus/filtresRecettes';

describe('pays où se trouve la personne', () => {
  test('le fuseau passe avant la région, puis la langue', () => {
    expect(choisirPays({ fuseau: 'Europe/Paris', region: 'US', langue: 'en' })).toBe('fr');
    expect(choisirPays({ fuseau: 'Asia/Calcutta' })).toBe('in');
    expect(choisirPays({ fuseau: 'America/Argentina/Buenos_Aires' })).toBe('ar');
    expect(choisirPays({ fuseau: 'UTC', region: 'IT', langue: 'fr' })).toBe('it');
    expect(choisirPays({ fuseau: '', region: '', langue: 'ja' })).toBe('jp');
    expect(choisirPays({})).toBe('fr');
  });
  test('territoire sans recettes : la cuisine la plus proche', () => {
    expect(paysConnu('MQ')).toBe('gp');
    expect(choisirPays({ fuseau: 'Indian/Mayotte' })).toBe('re');
    expect(paysConnu('AQ')).toBe(null);
  });
  test('un nom par pays dans les 13 langues', () => {
    const n = CODES.split(' ').length;
    expect(Object.keys(NOMS)).toHaveLength(13);
    for (const l of Object.values(NOMS)) {
      expect(l.split('|')).toHaveLength(n);
      expect(l.split('|').every(Boolean)).toBe(true);
    }
    expect(nomPays('jp', 'fr')).toBe('Japon');
    expect(nomPays('ma', 'ar')).toBe('المغرب');
  });
  test('repas selon l’heure', () => {
    expect([8, 12, 16, 20, 2].map(repasDeLHeure)).toEqual(['matin', 'plat', 'dessert', 'plat', 'plat']);
  });
});

describe('recettes du pays par repas', () => {
  test('le catalogue filtré ne rend que ce pays et ces groupes, et chaque pays a de quoi manger', () => {
    const c = getCore();
    const gc = groupColumn(c);
    for (const l of Object.values(REPAS_PAYS)) expect(l.every((g) => GROUPS.includes(g))).toBe(true);
    const mask = filterMask(c, { pays: 'fr', groups: REPAS_PAYS.matin });
    let n = 0;
    for (let i = 0; i < c.N; i++)
      if (mask[i]) {
        n++;
        expect(c.PAYS[c.cols.pays[i] - 1]).toBe('fr');
        expect(GROUPS[gc[i]]).toBe('petit-dejeuner');
      }
    expect(n).toBeGreaterThan(5);
    expect(filterMask(c, { pays: 'xx' }).some(Boolean)).toBe(false);
    const plats = new Set(REPAS_PAYS.plat.map((g) => GROUPS.indexOf(g)));
    const servis = new Set();
    for (let i = 0; i < c.N; i++) if (plats.has(gc[i])) servis.add(c.PAYS[c.cols.pays[i] - 1]);
    expect(CODES.split(' ').filter((p) => !servis.has(p))).toEqual([]);
  });
  test('recettes écrites à la main : même filtre', () => {
    const r = (id, pays) => ({ id, pays, course: 'plat', tags: [], ingredients: [] });
    expect(filterRecipes([r('a', 'fr'), r('b', 'it'), r('c')], { pays: 'it' }).map((x) => x.id)).toEqual(['b']);
  });
  test('les plats les plus connus d’abord, identifiants tous valides', () => {
    const c = getCore();
    const { getCatalog } = require('../lib/menus/recipes');
    const cat = getCatalog();
    expect(Object.keys(CONNUS).sort()).toEqual(CODES.split(' ').sort());
    for (const [pays, listes] of Object.entries(CONNUS)) {
      expect(listes.split('|')).toHaveLength(3);
      for (const id of listes.split(/[ |]/).filter(Boolean)) {
        if (id.startsWith('w-')) expect(vraiPays(id) || c.PAYS[c.cols.pays[rowFromId(id)] - 1]).toBe(pays);
        else expect([id, !!cat.get(id)]).toEqual([id, true]);
      }
    }
    const [premier, second] = CONNUS.fr.split('|')[0].split(' ');
    const legacy = [{ id: 'inconnue' }];
    const refs = [-1, rowFromId(second), rowFromId(premier)];
    expect(connusEnPremier(refs, legacy, 'fr', idFromRow)).toEqual([rowFromId(premier), rowFromId(second), -1]);
    expect(estClassique('fr', premier)).toBe(true);
    // plat afghan rangé sous le Bangladesh dans le catalogue
    expect(filterMask(c, { pays: 'af' })[rowFromId('w-33')]).toBe(1);
    expect(filterMask(c, { pays: 'bd' })[rowFromId('w-33')]).toBe(0);
  });
  test('puces retirables', () => {
    const f = { ...filtresInitiaux(null), pays: 'fr', repas: 'matin' };
    expect(pucesActives(f).map((p) => p.id)).toEqual(['pays:fr', 'repas:matin']);
    expect(pucesActives(retirerPuce(f, { kind: 'pays' })).map((p) => p.id)).toEqual(['repas:matin']);
    expect(pucesActives(retirerPuce(f, { kind: 'repas' })).map((p) => p.id)).toEqual(['pays:fr']);
  });
});

describe('repas de la journée', () => {
  const p = normalizeProfile({ slots: defaultSlots() });
  test('un appui ajoute ou retire le repas toute la semaine, jamais le dernier', () => {
    expect(repasParJour(p)).toBe('2');
    const avec = normalizeProfile({ ...p, ...creneauxDuRepas(p, 'matin') });
    expect(repasParJour(avec)).toBe('3');
    const soir = normalizeProfile({ ...p, ...creneauxDuRepas(p, 'midi') });
    expect(repasParJour(soir)).toBe('1');
    expect(repasPrevu(soir, 'midi')).toBe(false);
    expect(creneauxDuRepas(soir, 'soir')).toBe(null);
    const matin = normalizeProfile({ ...avec, ...creneauxDuRepas(avec, 'matin') });
    expect(repasPrevu(matin, 'matin')).toBe(false);
  });
  test('jours différents : « 1-2 »', () => {
    const slots = { ...p.slots, '0-midi': false };
    expect(repasParJour({ slots })).toBe('1-2');
    expect(repasParJour(p, [{ day: 0 }, { day: 0 }, { day: 1 }])).toBe('1-2');
    expect(repasParJour({ slots: {} })).toBe('0');
  });
  test('repas que personne ne prenait : ajouté, il reste allumé', () => {
    const q = normalizeProfile({ ...p, members: [{ id: 'a', age: 30, repas: ['midi', 'soir'] }] });
    const r = normalizeProfile({ ...q, ...creneauxDuRepas(q, 'matin') });
    expect(repasPrevu(r, 'matin')).toBe(true);
    expect(r.members[0].repas).toEqual(['matin', 'midi', 'soir']);
  });
  test('semaine déjà composée : les plats des repas encore prévus sont gardés', () => {
    const plan = {
      meals: [
        { key: '0-midi', day: 0, slot: 'midi', recipeId: 'x' },
        { key: '0-soir', day: 0, slot: 'soir', recipeId: 'y' },
        { key: '1-soir', day: 1, slot: 'soir', recipeId: 'x', leftoverOf: '0-midi' },
      ],
    };
    const soir = { ...p, ...creneauxDuRepas(p, 'midi') };
    expect(Object.keys(repasGardes(plan, soir))).toEqual(['0-soir']);
    expect(Object.keys(repasGardes(plan, p))).toEqual(['0-midi', '0-soir', '1-soir']);
    // plat déjà préparé (batchOf = numéro de la session de cuisine) : gardé avec sa marque
    const prepare = { meals: [{ key: '0-soir', day: 0, slot: 'soir', recipeId: 'y', batchOf: 's1' }] };
    expect(repasGardes(prepare, soir)['0-soir']).toMatchObject({ recipeId: 'y', batchOf: 's1' });
  });
});
