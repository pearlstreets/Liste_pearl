// Photo Pearl One : lecture tolérante des réponses, raisons d'échec, envoi, repas modifiable, ingrédients -> clés.
jest.mock('../services/api', () => ({ apiUploadWithStatus: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-file-system/legacy', () => ({}), { virtual: true });
import { apiUploadWithStatus } from '../services/api';
import {
  raisonPhoto,
  convertirRepas,
  convertirFrigo,
  analyserPhoto,
  lignesRepas,
  changerGrammes,
  changerKcal,
  totalRepas,
  repasDepuisLignes,
  ENDPOINT_PHOTO,
  DELAI_PHOTO_MS,
} from '../services/photoIA';
import { clesDepuisNoms } from '../lib/menus/demanderRecettes';

const ok = (data) => ({ ok: true, status: 200, data: { statusCode: 200, status: true, data } });
beforeEach(() => apiUploadWithStatus.mockReset());

describe('raisonPhoto', () => {
  test('statuts et codes du contrat', () => {
    expect(raisonPhoto(401, null)).toBe('non_connecte');
    expect(raisonPhoto(402, { data: { code: 'pearl_one_requis' } })).toBe('pearl_one_requis');
    expect(raisonPhoto(429, null)).toBe('quota');
    expect(raisonPhoto(503, null)).toBe('indisponible');
    expect(raisonPhoto(400, { data: { code: 'image_invalide' } })).toBe('image_invalide');
    expect(raisonPhoto(500, null)).toBe('erreur');
  });
});

describe('convertirRepas', () => {
  test('réponse complète', () => {
    const r = convertirRepas({
      aliments: [
        {
          nom: 'Riz',
          grammes: 150,
          kcal: 195,
          proteines: 4,
          glucides: 42,
          lipides: 0.5,
          confiance: 0.9,
        },
        {
          nom: 'Poulet',
          grammes: 100,
          kcal: 165,
          proteines: 31,
          glucides: 0,
          lipides: 3.6,
          confiance: 2,
        },
      ],
      total: { kcal: 360, proteines: 35, glucides: 42, lipides: 4.1 },
      qualite: { note: 7.6, commentaire: 'Bon équilibre.' },
      reponse: 'Voici.',
    });
    expect(r.aliments).toHaveLength(2);
    expect(r.aliments[1].confiance).toBe(1);
    expect(r.total.kcal).toBe(360);
    expect(r.qualite).toEqual({ note: 8, commentaire: 'Bon équilibre.' });
  });
  test('champs absents ou invalides : jamais de plantage', () => {
    expect(convertirRepas(null)).toBeNull();
    expect(convertirRepas('x')).toBeNull();
    const r = convertirRepas({
      aliments: [null, 3, { nom: '' }, { nom: 'Pain', kcal: 'abc' }],
      qualite: 5,
    });
    expect(r.aliments).toEqual([
      { nom: 'Pain', grammes: 0, kcal: 0, proteines: 0, glucides: 0, lipides: 0, confiance: null },
    ]);
    expect(r.qualite.note).toBeNull();
    expect(r.total.kcal).toBe(0);
  });
  test('total absent : somme des aliments', () => {
    const r = convertirRepas({
      aliments: [
        { nom: 'A', kcal: 100 },
        { nom: 'B', kcal: 50 },
      ],
    });
    expect(r.total.kcal).toBe(150);
  });
});

describe('convertirFrigo', () => {
  test('objets, textes simples et doublons', () => {
    const r = convertirFrigo({
      ingredients: [
        { nom: 'Lait', quantite: '1 L' },
        'lait',
        { nom: 'Oeufs', quantite: null },
        {},
        4,
      ],
    });
    expect(r.ingredients).toEqual([
      { nom: 'Lait', quantite: '1 L' },
      { nom: 'Oeufs', quantite: null },
    ]);
    expect(convertirFrigo(undefined)).toBeNull();
  });
});

describe('analyserPhoto', () => {
  test('envoie image, mode et langue sur la bonne route avec 30 s', async () => {
    apiUploadWithStatus.mockResolvedValue(ok({ ingredients: [{ nom: 'Lait' }], reponse: 'ok' }));
    const r = await analyserPhoto({ uri: 'file:///a.jpg', mode: 'frigo', langue: 'fr-FR' });
    expect(r.ok).toBe(true);
    expect(r.donnees.ingredients[0].nom).toBe('Lait');
    const [route, form, opts] = apiUploadWithStatus.mock.calls[0];
    expect(route).toBe(ENDPOINT_PHOTO);
    expect(opts).toEqual({ timeoutMs: DELAI_PHOTO_MS });
    expect(form).toBeInstanceOf(FormData);
  });
  test('échecs serveur et réseau rendus sans lever', async () => {
    apiUploadWithStatus.mockResolvedValueOnce({
      ok: false,
      status: 429,
      data: { data: { code: 'quota' } },
    });
    expect(await analyserPhoto({ uri: 'file:///a.jpg', mode: 'repas' })).toEqual({
      ok: false,
      raison: 'quota',
    });
    apiUploadWithStatus.mockRejectedValueOnce(new Error('coupé'));
    expect(await analyserPhoto({ uri: 'file:///a.jpg', mode: 'repas' })).toEqual({
      ok: false,
      raison: 'reseau',
    });
    apiUploadWithStatus.mockResolvedValueOnce(ok('bizarre'));
    expect((await analyserPhoto({ uri: 'file:///a.jpg', mode: 'repas' })).ok).toBe(false);
    expect((await analyserPhoto({})).ok).toBe(false);
  });
});

describe('repas modifiable', () => {
  const donnees = convertirRepas({
    aliments: [
      { nom: 'Riz', grammes: 100, kcal: 200, proteines: 4, glucides: 40, lipides: 1 },
      { nom: 'Poulet', grammes: 100, kcal: 160, proteines: 30, glucides: 0, lipides: 4 },
    ],
  });
  test('les kcal suivent les grammes, le total suit les kcal', () => {
    let l = lignesRepas(donnees.aliments);
    expect(totalRepas(l).kcal).toBe(360);
    l = l.map((x) => (x.id === '0' ? changerGrammes(x, '50') : x));
    expect(l[0].kcal).toBe(100);
    expect(totalRepas(l)).toEqual({ kcal: 260, proteines: 32, glucides: 20, lipides: 4.5 });
    l = l.map((x) => (x.id === '1' ? changerKcal(x, '80') : x));
    expect(totalRepas(l).kcal).toBe(180);
  });
  test('repas libre au format du suivi', () => {
    const r = repasDepuisLignes(lignesRepas(donnees.aliments), 'Riz, Poulet', 1700000000000);
    expect(r).toMatchObject({
      titre: 'Riz, Poulet',
      kcal: 360,
      prot: 34,
      gluc: 40,
      lip: 5,
      source: 'libre',
      mange: true,
    });
    expect(r.id).toMatch(/^libre:/);
    expect(repasDepuisLignes([], 'x')).toBeNull();
  });
});

describe('clesDepuisNoms', () => {
  test('noms vides ou sans correspondance : inconnus, jamais de plantage', () => {
    const r = clesDepuisNoms(['', 42, 'zzzz qqqq'], { lexique: null, ingredients: [] });
    expect(r.cles).toEqual([]);
    expect(r.inconnus).toEqual(['zzzz qqqq']);
  });
  test("retrouve une clé d'ingrédient par son nom", () => {
    const r = clesDepuisNoms(['Courgettes', 'Riz'], {
      lexique: null,
      ingredients: [
        { key: 'courgette', name: 'courgette' },
        { key: 'riz', name: 'riz' },
      ],
    });
    expect(r.cles.sort()).toEqual(['courgette', 'riz']);
  });
});

describe('refus du serveur (ni repas ni frigo)', () => {
  test('repas : refus lu, note null sans erreur', () => {
    const r = convertirRepas({
      aliments: [],
      total: {},
      qualite: { note: null, commentaire: '' },
      reponse: 'Ceci ne ressemble pas à un repas.',
      refus: true,
    });
    expect(r.refus).toBe(true);
    expect(r.aliments).toEqual([]);
    expect(r.qualite.note).toBeNull();
    expect(r.reponse).toBe('Ceci ne ressemble pas à un repas.');
  });
  test('frigo : refus lu, absent = false', () => {
    expect(convertirFrigo({ ingredients: [], reponse: 'Non.', refus: true }).refus).toBe(true);
    expect(convertirFrigo({ ingredients: [] }).refus).toBe(false);
    expect(convertirRepas({ aliments: [] }).refus).toBe(false);
  });
  test('analyserPhoto transmet le refus', async () => {
    apiUploadWithStatus.mockResolvedValue(ok({ ingredients: [], reponse: 'Non.', refus: true }));
    const r = await analyserPhoto({ uri: 'file:///a.jpg', mode: 'frigo' });
    expect(r.ok).toBe(true);
    expect(r.donnees.refus).toBe(true);
  });
});
