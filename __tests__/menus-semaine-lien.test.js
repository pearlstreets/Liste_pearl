// Semaine partagée par un lien : contenu envoyé, échecs sans lien, lien reçu, lecture sans toucher au plan.
import fs from 'fs';
import path from 'path';
import { chargeSemaine } from '../lib/menus/partage';
import { joursSemaineRecue } from '../lib/menus/sharedWeek';
import { lireLien } from '../lib/liensUniversels';
import { analyserLien } from '../screens/accueil/liens';
import { creerLienSemaine, lireSemaineRecue, DELAI_CREATION_MS } from '../services/partageSemaine';
import { apiJsonWithStatus, getTokens } from '../services/api';

jest.mock('../services/api', () => ({ apiJsonWithStatus: jest.fn(), getTokens: jest.fn() }));

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const RECETTES = new Map([
  ['g-1', { id: 'g-1' }],
  ['perso', { id: 'perso', custom: true }],
  ['my-2', { id: 'my-2' }],
]);
const REPAS = [{ day: 0, slot: 'matin', recipeId: 'g-1', persons: 4, sideId: 'riz', locked: true }];
const CODE = 'AbCdEfGhIjKlMnOpQrStUv';
const SLOTS = ['matin', 'midi', 'soir'];
const COMPLETE = Array.from({ length: 21 }, (_, i) => ({ day: Math.floor(i / 3), slot: SLOTS[i % 3] }));

beforeEach(() => {
  jest.clearAllMocks();
  getTokens.mockResolvedValue({ access: 'a' });
});

describe('contenu du lien', () => {
  test('jour, créneau et recette seulement', () => {
    expect(chargeSemaine(REPAS, RECETTES)).toEqual([{ day: 0, slot: 'matin', recipe_id: 'g-1' }]);
  });
  test('ni repas libre, ni recette personnelle ou inconnue, ni case en double', () => {
    const r = chargeSemaine(
      [
        ...REPAS,
        { day: 0, slot: 'matin', recipeId: 'g-1' },
        { day: 1, slot: 'midi', recipeId: 'g-1', free: true },
        { day: 1, slot: 'soir', recipeId: 'perso' },
        { day: 2, slot: 'midi', recipeId: 'my-2' },
        { day: 2, slot: 'soir', recipeId: 'absente' },
        { day: 7, slot: 'soir', recipeId: 'g-1' },
        { day: 3, slot: 'gouter', recipeId: 'g-1' },
        null,
      ],
      RECETTES
    );
    expect(r).toHaveLength(1);
    expect(chargeSemaine(null, RECETTES)).toEqual([]);
  });
  test('21 repas passent, restes compris', () => {
    expect(chargeSemaine(COMPLETE.map((x) => ({ ...x, recipeId: 'g-1' })), RECETTES)).toHaveLength(21);
  });
});

describe('creerLienSemaine', () => {
  test('rend le code du serveur', async () => {
    apiJsonWithStatus.mockResolvedValue({ ok: true, status: 200, data: { code: CODE } });
    expect(await creerLienSemaine(REPAS, RECETTES)).toBe(CODE);
    expect(apiJsonWithStatus).toHaveBeenCalledWith(
      'POST',
      '/users/list-menus/week-share/',
      { meals: [{ day: 0, slot: 'matin', recipe_id: 'g-1' }] },
      { timeoutMs: DELAI_CREATION_MS }
    );
  });
  test('sans compte ou sans plat du catalogue : aucun appel', async () => {
    expect(await creerLienSemaine([], RECETTES)).toBe('');
    getTokens.mockResolvedValue(null);
    expect(await creerLienSemaine(REPAS, RECETTES)).toBe('');
    expect(apiJsonWithStatus).not.toHaveBeenCalled();
  });
  test.each([400, 401, 403, 413, 429, 500])('refus %i : sans lien', async (status) => {
    apiJsonWithStatus.mockResolvedValue({ ok: false, status, data: { code: 'week_share_limit_reached' } });
    expect(await creerLienSemaine(REPAS, RECETTES)).toBe('');
  });
  test('hors ligne : sans lien', async () => {
    apiJsonWithStatus.mockRejectedValue(new Error('x'));
    expect(await creerLienSemaine(REPAS, RECETTES)).toBe('');
  });
  test('réponse qui ne vient pas : sans lien après 4 s', async () => {
    jest.useFakeTimers();
    try {
      getTokens.mockReturnValue(new Promise(() => {}));
      const p = creerLienSemaine(REPAS, RECETTES);
      jest.advanceTimersByTime(DELAI_CREATION_MS);
      expect(await p).toBe('');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('lien reçu', () => {
  test('les deux formes, code gardé tel quel', () => {
    const dest = { type: 'semaine', id: CODE };
    expect(lireLien(`https://pearlstreets.com/list/semaine/${CODE}`)).toEqual(dest);
    expect(lireLien(`pearl-list://semaine/${CODE}`)).toEqual(dest);
    expect(lireLien(`pearl-list:///semaine/${CODE}/`)).toEqual(dest);
  });
  test('code mal formé ou autre lien de l’app : ignoré ici', () => {
    for (const u of ['pearl-list://semaine/abc', 'pearl-list://semaine/a b c d', 'pearl-list://semaine/', 'pearl-list://recette/g-1'])
      expect(lireLien(u)).toBeNull();
    expect(analyserLien(`pearl-list://semaine/${CODE}`)).toBeNull();
  });
});

describe('lireSemaineRecue', () => {
  test('21 repas, rangés par jour puis créneau, sans date ni convives', async () => {
    const meals = COMPLETE.map((x) => ({ ...x, recipe_id: 'g-1' })).reverse();
    apiJsonWithStatus.mockResolvedValue({ ok: true, status: 200, data: { meals } });
    const r = await lireSemaineRecue(CODE);
    expect(apiJsonWithStatus.mock.calls[0].slice(0, 2)).toEqual(['GET', `/users/list-menus/week-share/${CODE}/`]);
    expect(r.etat).toBe('ok');
    expect(r.jours.map((j) => j.day)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(r.jours.flatMap((j) => j.meals)).toHaveLength(21);
    expect(r.jours[0].meals[0]).toEqual({ key: '0-matin', day: 0, slot: 'matin', recipeId: 'g-1' });
  });
  test('404 = expiré ; 429, panne et hors ligne ne le sont jamais', async () => {
    const etat = async (status) => {
      apiJsonWithStatus.mockResolvedValue({ ok: false, status, data: null });
      return (await lireSemaineRecue(CODE)).etat;
    };
    expect(await etat(404)).toBe('expire');
    expect(await etat(429)).toBe('occupe');
    expect(await etat(502)).toBe('occupe');
    apiJsonWithStatus.mockRejectedValue(new Error('x'));
    expect((await lireSemaineRecue(CODE)).etat).toBe('horsLigne');
  });
  test('réponse abîmée : lignes illisibles écartées', () => {
    expect(joursSemaineRecue(null)).toEqual([]);
    expect(joursSemaineRecue({ meals: [null, { day: true, slot: 'midi', recipe_id: 'a' }, { day: 1, slot: 'midi', recipe_id: '../a' }] })).toEqual([]);
  });
});

describe('écrans', () => {
  test('le lien ouvre la semaine reçue, l’invitation garde la semaine familiale', () => {
    const src = lire('components/menus/MenusScreen.js');
    expect(src).toMatch(/d\.type === 'semaine'\) \{\s*setStack\(\[\{ type: 'receivedWeek', code: d\.id \}\]\);\s*\} else \{\s*setStack\(\[\{ type: 'sharedWeek' \}\]\)/);
  });
  test('la réception n’écrit rien elle-même et ne montre ni date ni prénom', () => {
    const src = lire('components/menus/SemaineRecueScreen.js');
    expect(src).not.toMatch(/\bswap\b|\brefaire\b|\bpersist\b|weekLabel|shared\.weekOf|cleanSharedWeeks/);
    expect(src).toContain('<PlanPickSheet');
    expect(src).toContain('confirmConflict(conflit');
  });
  test('message de la semaine : plats et jours, sans kcal ni prix, un seul partage à la fois', () => {
    const src = lire('components/menus/WeekScreen.js');
    expect(src).not.toMatch(/viral\.weekKcal|viral\.weekPrice/);
    expect(src).toContain('if (partageEnCours.current) return;');
    expect(src).toContain('weekLink(await creerLienSemaine(plan.meals, m.recipeById))');
  });
});
