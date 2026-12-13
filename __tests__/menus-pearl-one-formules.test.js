// Pearl One à 3 formules : droits lus sur le statut, repli ancien serveur, limite de personnes par formule,
// formules proposées, mise en forme du pop-up et textes des 13 langues.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
}));
jest.mock('../services/api', () => ({
  apiGet: jest.fn(),
  getTokens: jest.fn(async () => ({ access: 'jeton' })),
}));

import { apiGet, getTokens } from '../services/api';
import {
  droitsDepuisStatut,
  lireDroitsPearlOne,
  estPearlOne,
  chargerFormules,
  formulesDepuisPlans,
  nettoyerFormule,
  urlFormule,
  LIMITE_PERSONNES,
  URL_ABONNEMENT,
  _reinitialiserPearlOne,
} from '../services/pearlOne';
import {
  formaterPrix,
  formaterDate,
  dureeGarantie,
  lignesAvantages,
  lignesEnPlus,
  formuleRecommandee,
} from '../components/menus/pearlOne/formulesLogique';
import { etatPersonnes } from '../lib/menus/personnes';

const AV = {
  essentiel: { personnes: 2, ia_budget_eur: 0.3, sante: true, xp_multiplicateur: 1.5 },
  plus: { personnes: 4, ia_budget_eur: 0.6, sante: true, avant_premiere_heures: 24 },
  ultime: {
    personnes: 6,
    ia_budget_eur: 1.5,
    sante: true,
    livraison_offerte_par_mois: 2,
    sejour_quota: 20,
    sejour_periode: 'jour',
    avant_premiere_heures: 48,
    reduction_boutique: true,
    rencontres: true,
  },
};
const statut = (formule, extra = {}) => ({
  is_member: true,
  formule,
  avantages: AV[formule],
  ...extra,
});

beforeEach(() => {
  mockStore.clear();
  _reinitialiserPearlOne();
  apiGet.mockReset();
  getTokens.mockResolvedValue({ access: 'jeton' });
});

describe('droitsDepuisStatut', () => {
  test('personnes selon la formule du serveur', () => {
    expect(droitsDepuisStatut(statut('essentiel')).personnes).toBe(2);
    expect(droitsDepuisStatut(statut('plus')).personnes).toBe(4);
    expect(droitsDepuisStatut(statut('ultime')).personnes).toBe(6);
  });

  test("la valeur du serveur l'emporte sur les repli (réglage admin)", () => {
    const d = droitsDepuisStatut({ is_member: true, formule: 'plus', avantages: { personnes: 5 } });
    expect(d.personnes).toBe(5);
  });

  test("non membre : 1 personne, pas d'IA, pas de santé", () => {
    const d = droitsDepuisStatut({ is_member: false, formule: null, avantages: { personnes: 1 } });
    expect(d).toEqual({
      membre: false,
      formule: null,
      personnes: 1,
      iaAutorisee: false,
      sante: false,
    });
  });

  test('IA : budget positif seulement', () => {
    expect(droitsDepuisStatut(statut('essentiel')).iaAutorisee).toBe(true);
    const sans = droitsDepuisStatut({
      is_member: true,
      formule: 'essentiel',
      avantages: { personnes: 2, ia_budget_eur: 0 },
    });
    expect(sans.iaAutorisee).toBe(false);
  });

  test('montre et balance : indicateur de la formule', () => {
    expect(droitsDepuisStatut(statut('plus')).sante).toBe(true);
    expect(
      droitsDepuisStatut({
        is_member: true,
        formule: 'x',
        avantages: { personnes: 2, sante: false },
      }).sante
    ).toBe(false);
  });

  test('ancien serveur (sans avantages) : membre = 2 personnes et IA', () => {
    const d = droitsDepuisStatut({ is_member: true, plan: 'monthly', status: 'active' });
    expect(d).toEqual({
      membre: true,
      formule: null,
      personnes: 2,
      iaAutorisee: true,
      sante: false,
    });
  });

  test("entrées absurdes : repli gratuit, jamais d'exception", () => {
    for (const x of [null, undefined, 'x', 42, [], { avantages: 'non' }]) {
      expect(droitsDepuisStatut(x).membre).toBe(false);
      expect(droitsDepuisStatut(x).personnes).toBe(LIMITE_PERSONNES.gratuit);
    }
    expect(
      droitsDepuisStatut({ is_member: true, avantages: { personnes: 'beaucoup' } }).personnes
    ).toBe(2);
  });
});

describe('limite de personnes suivies par formule', () => {
  const membres = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => ({
    id,
    name: `P${i}`,
    principale: i === 0,
  }));
  test.each([
    ['essentiel', 2],
    ['plus', 4],
    ['ultime', 6],
  ])('%s : %i personnes au plus', (formule, n) => {
    const limite = droitsDepuisStatut(statut(formule)).personnes;
    expect(limite).toBe(n);
    const etat = etatPersonnes(membres, { suivis: [] }, limite);
    expect(etat.suivis.length).toBeLessThanOrEqual(n);
  });

  test('constantes de repli', () => {
    expect(LIMITE_PERSONNES).toMatchObject({
      gratuit: 1,
      pearlOne: 2,
      essentiel: 2,
      plus: 4,
      ultime: 6,
    });
  });
});

describe('lecture du statut', () => {
  test('lireDroitsPearlOne lit le serveur et met en cache', async () => {
    apiGet.mockResolvedValue({ data: statut('plus') });
    expect((await lireDroitsPearlOne()).personnes).toBe(4);
    expect((await lireDroitsPearlOne()).formule).toBe('plus');
    expect(apiGet).toHaveBeenCalledTimes(1);
    expect(await estPearlOne()).toBe(true);
  });

  test('forcer relit le serveur', async () => {
    apiGet.mockResolvedValueOnce({ data: statut('plus') });
    await lireDroitsPearlOne();
    apiGet.mockResolvedValueOnce({ data: { is_member: false } });
    expect((await lireDroitsPearlOne({ forcer: true })).membre).toBe(false);
  });

  test('serveur injoignable sans cache : gratuit ; avec cache : derniers droits', async () => {
    apiGet.mockRejectedValue(new Error('réseau'));
    expect((await lireDroitsPearlOne()).membre).toBe(false);
    _reinitialiserPearlOne();
    mockStore.set(
      'PL_PEARL_ONE_STATUT',
      JSON.stringify({ membre: true, droits: droitsDepuisStatut(statut('ultime')), lu: 1 })
    );
    expect((await lireDroitsPearlOne()).personnes).toBe(6);
  });

  test("ancien cache (membre seul) : repli de l'ancien contrat", async () => {
    apiGet.mockRejectedValue(new Error('réseau'));
    mockStore.set('PL_PEARL_ONE_STATUT', JSON.stringify({ membre: true, lu: 1 }));
    const d = await lireDroitsPearlOne();
    expect(d).toMatchObject({ membre: true, personnes: 2, iaAutorisee: true });
  });

  test('sans compte connecté : gratuit', async () => {
    getTokens.mockResolvedValue(null);
    expect((await lireDroitsPearlOne()).membre).toBe(false);
    expect(apiGet).not.toHaveBeenCalled();
  });
});

describe('formules proposées', () => {
  const brut = (code, ordre, prix, base) => ({
    code,
    nom: code.toUpperCase(),
    ordre,
    prix_cents: prix,
    prix_base_cents: base,
    prix_lancement_cents: prix,
    lancement_actif: true,
    lancement_jusqu_au: '2026-12-31T23:00:00Z',
    garantie_mois: 36,
    avantages: AV[code],
  });

  test('triées par ordre, entrées inutilisables écartées', () => {
    const l = formulesDepuisPlans({
      formules: [
        brut('ultime', 3, 1999, 4999),
        null,
        { code: 'x' },
        brut('essentiel', 1, 499, 999),
        brut('plus', 2, 999, 1999),
      ],
    });
    expect(l.map((f) => f.code)).toEqual(['essentiel', 'plus', 'ultime']);
    expect(l[0]).toMatchObject({
      prix: 499,
      prixBase: 999,
      lancementActif: true,
      garantieMois: 36,
    });
  });

  test('ancien serveur : aucune formule', async () => {
    expect(formulesDepuisPlans({ data: [] })).toEqual([]);
    apiGet.mockResolvedValue({ data: [{ id: 'monthly' }] });
    expect(await chargerFormules()).toEqual([]);
  });

  test("réseau en échec : liste vide, jamais d'exception", async () => {
    apiGet.mockRejectedValue(new Error('réseau'));
    expect(await chargerFormules()).toEqual([]);
  });

  test('chargerFormules met en cache', async () => {
    apiGet.mockResolvedValue({ formules: [brut('plus', 2, 999, 1999)] });
    await chargerFormules();
    await chargerFormules();
    expect(apiGet).toHaveBeenCalledTimes(1);
  });

  test('prix invalide ou absent : formule écartée', () => {
    expect(nettoyerFormule({ code: 'a', prix_cents: 0 })).toBeNull();
    expect(nettoyerFormule({ code: 'a' })).toBeNull();
    expect(nettoyerFormule({ code: 'a', prix_cents: 499 }).prixBase).toBe(499);
  });

  test("lien de la page d'abonnement", () => {
    expect(urlFormule('plus')).toBe(`${URL_ABONNEMENT}?formule=plus`);
    expect(urlFormule()).toBe(URL_ABONNEMENT);
  });
});

describe('mise en forme du pop-up', () => {
  test('prix et date', () => {
    expect(formaterPrix(499, 'fr').replace(/\s/g, ' ')).toMatch(/^4,99 €$/);
    expect(formaterPrix(1999, 'en')).toContain('19.99');
    expect(formaterDate('2026-12-31T23:00:00Z', 'fr')).toMatch(/1er janvier 2027|1 janvier 2027/);
    expect(formaterDate("n'importe quoi", 'fr')).toBe('');
  });

  test('durée de garantie', () => {
    expect(dureeGarantie(36)).toEqual({ cle: 'dureeAns', count: 3 });
    expect(dureeGarantie(18)).toEqual({ cle: 'dureeMois', count: 18 });
    expect(dureeGarantie(0)).toBeNull();
  });

  test('avantages cités selon la formule', () => {
    expect(lignesAvantages(AV.essentiel, 'fr').map((l) => l.cle)).toEqual([
      'personnes',
      'ia',
      'xp',
      'sante',
    ]);
    const u = lignesAvantages(AV.ultime, 'fr').map((l) => l.cle);
    expect(u).toContain('livraison');
    expect(u).toContain('sejourJour');
    expect(u).toContain('rencontres');
    expect(lignesAvantages(AV.ultime, 'fr', 5)).toHaveLength(5);
    expect(lignesAvantages(null)).toEqual([]);
    expect(lignesAvantages({ avant_premiere_heures: -1 }).map((l) => l.cle)).toEqual([
      'avantPremiere',
    ]);
  });

  test('formule plus chère : seulement ce qu\'elle ajoute à la précédente', () => {
    const fs = [
      { code: 'ultime', nom: 'Ultime', prix: 1999, avantages: AV.ultime },
      { code: 'essentiel', nom: 'Essentiel', prix: 499, avantages: AV.essentiel },
      { code: 'plus', nom: 'Plus', prix: 999, avantages: AV.plus },
    ];
    // La moins chère : tout.
    expect(lignesEnPlus(fs, 'essentiel', 'fr')).toEqual({ base: null, lignes: lignesAvantages(AV.essentiel, 'fr') });
    // Plus : comparée à Essentiel (tri par prix), sans les lignes identiques (assistant, santé).
    const p = lignesEnPlus(fs, 'plus', 'fr');
    expect(p.base).toBe('Essentiel');
    expect(p.lignes.map((l) => l.cle)).toEqual(['personnes', 'avantPremiereH']);
    // Ultime : comparée à Plus ; l'avance passe de 24 h à 48 h, donc citée.
    const u = lignesEnPlus(fs, 'ultime', 'fr');
    expect(u.base).toBe('Plus');
    expect(u.lignes.map((l) => l.cle)).toContain('avantPremiereH');
    expect(u.lignes.map((l) => l.cle)).not.toContain('sante');
    // Formule inconnue ou liste vide : rien, sans planter.
    expect(lignesEnPlus(fs, 'x', 'fr')).toEqual({ base: null, lignes: [] });
    expect(lignesEnPlus(null, 'plus', 'fr')).toEqual({ base: null, lignes: [] });
  });

  test('formule mise en avant : Plus, sinon celle du milieu', () => {
    const f = (...codes) => codes.map((code) => ({ code }));
    expect(formuleRecommandee(f('essentiel', 'plus', 'ultime'))).toBe('plus');
    expect(formuleRecommandee(f('a', 'b', 'c'))).toBe('b');
    expect(formuleRecommandee([])).toBeNull();
  });
});

describe('textes des formules', () => {
  const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
  const fr = require('../locales/fr.json').menus.formules;
  const base = (o, pref = '') =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object'
        ? base(v, `${pref}${k}.`)
        : [`${pref}${k.replace(/_(zero|one|two|few|many|other)$/, '')}`]
    );
  const uniques = (o) => [...new Set(base(o))].sort();
  const textes = (o) =>
    Object.values(o).flatMap((v) => (v && typeof v === 'object' ? textes(v) : [v]));
  test.each(LANGUES)('%s : mêmes clés que le français, sans tiret long ni flèche', (l) => {
    const x = require(`../locales/${l}.json`).menus.formules;
    expect(uniques(x)).toEqual(uniques(fr));
    for (const v of textes(x)) {
      expect(v).not.toMatch(/[—→]/);
      expect(v.trim()).toBe(v);
    }
  });

  test.each(LANGUES)('%s : marqueurs de variables identiques au français', (l) => {
    const x = require(`../locales/${l}.json`).menus.formules;
    for (const k of ['puis', 'garantie', 'choisir']) {
      const vars = (s) => (s.match(/\{\{\w+\}\}/g) || []).sort();
      expect(vars(x[k])).toEqual(vars(fr[k]));
    }
  });
});
