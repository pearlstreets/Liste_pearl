// Règle des calories actives (50 % au plus), intégration au besoin du jour, règle de la demande d'avis.
const mockStore = new Map();
jest.mock('../services/partageMenus', () => ({ claimProposal: jest.fn(async () => true) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  removeItem: jest.fn(async (k) => mockStore.delete(k)),
  multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.has(k) ? mockStore.get(k) : null])),
}));

const { bonusKcalActives, kcalAvecActives, BONUS_KCAL_MAX } = require('../lib/menus/santeRegles');
const {
  objectifsJour,
  jourEffectif,
  pointsPoids,
  setPoids,
  setPas,
  setSommeil,
  addEau,
  agregerTranche,
  defaultSuivi,
} = require('../lib/menus/suivi');
const { doitDemanderAvis } = require('../lib/menus/avisStoreRegle');

describe('calories actives', () => {
  test('moitié des calories mesurées, arrondie', () => {
    expect(bonusKcalActives(400)).toBe(200);
    expect(bonusKcalActives(333)).toBe(167);
    expect(bonusKcalActives(1)).toBe(1);
  });
  test('plafonné, jamais négatif ni invalide', () => {
    expect(bonusKcalActives(50000)).toBe(BONUS_KCAL_MAX);
    for (const v of [0, -5, NaN, null, undefined, 'abc', Infinity * 0]) expect(bonusKcalActives(v)).toBe(0);
  });
  test("ne crée pas d'objectif quand la base est inconnue", () => {
    expect(kcalAvecActives(0, 600)).toBe(0);
    expect(kcalAvecActives(2000, 600)).toBe(2300);
  });
  test('objectifsJour : Muscu, sans besoins, sans calories actives', () => {
    const besoins = { rest: { kcal: 2000, protein: 100, carbs: 250, fat: 70 }, train: { kcal: 2300 } };
    expect(objectifsJour(besoins, false, 70, 400).kcal).toBe(2200);
    // jour de séance : le surplus Muscu (300) est déjà dans la base, seul l'excédent de 200 - 300 < 0 => rien
    expect(objectifsJour(besoins, true, 70, 400).kcal).toBe(2300);
    expect(objectifsJour(besoins, true, 70, 1000).kcal).toBe(2500);
    expect(objectifsJour(null, false, 70, 200).kcal).toBe(0);
    expect(objectifsJour(besoins, false, 70).kcal).toBe(2000);
    expect(objectifsJour(null, false, 70, 500).kcal).toBe(0);
  });
});

describe('santé connectée dans le jour', () => {
  const sante = { '2026-12-10': { pas: 9000, sommeilH: 7.2, poidsKg: 72.4, kcalActives: 350 } };
  test('rempli tout seul', () => {
    const j = jourEffectif(defaultSuivi(), '2026-12-10', { sante });
    expect(j).toMatchObject({ pas: 9000, sommeilH: 7.2, poids: 72.4, poidsSource: 'sante', kcalActives: 350 });
  });
  test('la saisie à la main reste prioritaire', () => {
    let s = setPoids(defaultSuivi(), '2026-12-10', 73.1);
    s = setPas(s, '2026-12-10', 4000);
    s = setSommeil(s, '2026-12-10', 6);
    const j = jourEffectif(s, '2026-12-10', { sante });
    expect(j).toMatchObject({ pas: 4000, sommeilH: 6, poids: 73.1, poidsSource: 'suivi' });
  });
  test('la pesée Muscu passe avant la balance', () => {
    const muscu = { weights: [{ date: '2026-12-10', kg: 74 }] };
    expect(jourEffectif(defaultSuivi(), '2026-12-10', { sante, muscu }).poids).toBe(74);
  });
  test('sans données : rien', () => {
    const j = jourEffectif(defaultSuivi(), '2026-12-11', { sante });
    expect(j.pas).toBeUndefined();
    expect(j.poids).toBeUndefined();
    expect(j.kcalActives).toBe(0);
    expect(jourEffectif(defaultSuivi(), '2026-12-10').kcalActives).toBe(0);
  });
  test('eau de la santé : reprise seulement si rien n’a été noté ce jour-là, jamais additionnée', () => {
    const avecEau = { '2026-12-10': { eauMl: 1500 } };
    const j = jourEffectif(defaultSuivi(), '2026-12-10', { sante: avecEau });
    expect(j.eau).toBe(6);
    expect(j.eauSource).toBe('sante');
    // un verre ajouté part de la valeur affichée : 7, pas 6 + 7
    const s = addEau(defaultSuivi(), '2026-12-10', 1, j.eau);
    expect(jourEffectif(s, '2026-12-10', { sante: avecEau })).toMatchObject({ eau: 7, eauSource: 'suivi' });
    // saisie plus basse que la santé : la saisie gagne
    const bas = addEau(defaultSuivi(), '2026-12-10', 2);
    expect(jourEffectif(bas, '2026-12-10', { sante: avecEau }).eau).toBe(2);
    // verres notés dans Muscu : prioritaires
    const muscu = { water: { '2026-12-10': 3 } };
    expect(jourEffectif(defaultSuivi(), '2026-12-10', { sante: avecEau, muscu })).toMatchObject({ eau: 3, eauSource: 'muscu' });
    expect(jourEffectif(defaultSuivi(), '2026-12-11', { sante: avecEau })).toMatchObject({ eau: 0, eauSource: null });
  });
  test('séances montre à part des séances Muscu, FC, masse grasse, distance', () => {
    const san = {
      '2026-12-10': { fcRepos: 58, masseGrasse: 22.4, distanceKm: 6.24, seances: { nombre: 2, minutes: 50, kcal: 250 } },
      '2026-12-11': { fcRepos: 62, seances: { nombre: 1, minutes: 30, kcal: 0 } },
    };
    const j = jourEffectif(defaultSuivi(), '2026-12-10', { sante: san });
    expect(j).toMatchObject({
      fcRepos: 58,
      masseGrasse: 22.4,
      distanceKm: 6.24,
      seancesMontre: { nombre: 2, minutes: 50, kcal: 250 },
      seance: { faite: false, minutes: 0, source: null },
    });
    const vide = jourEffectif(defaultSuivi(), '2026-12-12', { sante: san });
    expect(vide.fcRepos).toBeUndefined();
    expect(vide.seancesMontre).toBeUndefined();
    const a = agregerTranche({ debut: '2026-12-10', fin: '2026-12-12' }, (d) =>
      jourEffectif(defaultSuivi(), d, { sante: san })
    );
    expect(a).toMatchObject({
      fcRepos: 60,
      masseGrasse: 22.4,
      distance: 6.2,
      seancesMontre: 3,
      minutesMontre: 80,
      seances: 0,
      minutes: 0,
      jours: 0,
    });
  });
  test('points de poids : la balance complète, la saisie gagne', () => {
    const s = setPoids(defaultSuivi(), '2026-12-10', 73);
    const l = pointsPoids(s, { sante: { ...sante, '2026-12-09': { poidsKg: 72 } } });
    expect(l).toEqual([
      { date: '2026-12-09', kg: 72 },
      { date: '2026-12-10', kg: 73 },
    ]);
  });
});

describe("règle de l'avis", () => {
  const JOUR = 86400000;
  const now = Date.UTC(2026, 11, 12);
  const base = { lancements: 4, semaines: 3, seances: 0, dernier: 0, now };
  test('3 semaines composées OU 5 séances', () => {
    expect(doitDemanderAvis(base)).toBe(true);
    expect(doitDemanderAvis({ ...base, semaines: 2 })).toBe(false);
    expect(doitDemanderAvis({ ...base, semaines: 0, seances: 5 })).toBe(true);
    expect(doitDemanderAvis({ ...base, semaines: 2, seances: 4 })).toBe(false);
  });
  test('jamais au premier lancement', () => {
    expect(doitDemanderAvis({ ...base, lancements: 1 })).toBe(false);
    expect(doitDemanderAvis({ ...base, lancements: 0 })).toBe(false);
    expect(doitDemanderAvis({ ...base, lancements: 2 })).toBe(true);
  });
  test('au plus une fois tous les 120 jours', () => {
    expect(doitDemanderAvis({ ...base, dernier: now - 119 * JOUR })).toBe(false);
    expect(doitDemanderAvis({ ...base, dernier: now - 120 * JOUR })).toBe(true);
    expect(doitDemanderAvis({ ...base, dernier: now + JOUR })).toBe(false);
  });
  test('entrées invalides : non', () => {
    expect(doitDemanderAvis()).toBe(false);
    expect(doitDemanderAvis({ lancements: 'x', semaines: NaN })).toBe(false);
  });
});

describe('service avisStore', () => {
  const charger = (module) => {
    jest.resetModules();
    mockStore.clear();
    if (module === 'absent')
      jest.doMock('expo-store-review', () => {
        throw new Error('module natif absent');
      });
    else jest.doMock('expo-store-review', () => module);
    return require('../services/avisStore');
  };
  const pret = () => ({ isAvailableAsync: jest.fn(async () => true), requestReview: jest.fn(async () => {}) });

  test('module absent : rien, sans exception', async () => {
    const A = charger('absent');
    await A.noterLancement();
    expect(await A.demanderAvisSiOpportun({ semaines: 9, seances: 9 })).toBe(false);
  });
  test('premier lancement : pas de demande ; deuxième : oui, puis plus pendant 120 jours', async () => {
    const m = pret();
    const A = charger(m);
    await A.noterLancement();
    expect(await A.demanderAvisSiOpportun({ semaines: 3, seances: 0 })).toBe(false);
    A._reinitialiser();
    await A.noterLancement();
    const now = Date.now();
    expect(await A.demanderAvisSiOpportun({ semaines: 3, seances: 0, now })).toBe(true);
    expect(m.requestReview).toHaveBeenCalledTimes(1);
    expect(await A.demanderAvisSiOpportun({ semaines: 3, seances: 0, now: now + 10 * 86400000 })).toBe(false);
    expect(await A.demanderAvisSiOpportun({ semaines: 3, seances: 0, now: now + 121 * 86400000 })).toBe(true);
  });
  test('fête Muscu le même jour : la demande attend un autre jour', async () => {
    const m = pret();
    const A = charger(m);
    const { dateKey } = require('../lib/menus/muscuTraining');
    const now = Date.now();
    mockStore.set(A.CLE_AVIS, JSON.stringify({ lancements: 4, dernier: 0 }));
    mockStore.set('muscu_fetes', JSON.stringify({ jourFete: dateKey(now) }));
    expect(await A.demanderAvisSiOpportun({ semaines: 3, seances: 0, now })).toBe(false);
    expect(m.requestReview).not.toHaveBeenCalled();
    expect(await A.demanderAvisSiOpportun({ semaines: 3, seances: 0, now: now + 86400000 * 2 })).toBe(true);
  });
  test("fenêtre non disponible (TestFlight) : pas d'écriture, pas de demande", async () => {
    const m = { ...pret(), isAvailableAsync: jest.fn(async () => false) };
    const A = charger(m);
    await A.noterLancement();
    A._reinitialiser();
    await A.noterLancement();
    expect(await A.demanderAvisSiOpportun({ semaines: 5, seances: 5 })).toBe(false);
    expect(m.requestReview).not.toHaveBeenCalled();
  });
  test('requestReview qui échoue : pas d exception', async () => {
    const m = { ...pret(), requestReview: jest.fn(async () => { throw new Error('x'); }) };
    const A = charger(m);
    await A.noterLancement();
    A._reinitialiser();
    await A.noterLancement();
    expect(await A.demanderAvisSiOpportun({ semaines: 5, seances: 5 })).toBe(false);
  });
});

describe('liens universels', () => {
  const L = require('../lib/liensUniversels');
  test('lecture des adresses', () => {
    expect(L.lireLien('https://pearlstreets.com/list/recette/r_123')).toEqual({ type: 'recette', id: 'r_123' });
    expect(L.lireLien('https://www.pearlstreets.com/list/semaine/AB12cd/?x=1')).toEqual({ type: 'semaine', id: 'AB12cd' });
    expect(L.lireLien('https://pearlstreets.com/list/invitation/code-9#a')).toEqual({ type: 'invitation', id: 'code-9' });
  });
  test('refus du reste', () => {
    for (const u of [
      'http://pearlstreets.com/list/recette/1',
      'https://evil.com/list/recette/1',
      'https://pearlstreets.com.evil.com/list/recette/1',
      'https://pearlstreets.com/shop/recette/1',
      'https://pearlstreets.com/list/recette',
      'https://pearlstreets.com/list/recette/a/b',
      'https://pearlstreets.com/list/inconnu/1',
      'https://pearlstreets.com/list/recette/%E0%A4%A',
      'https://pearlstreets.com/list/recette/a b',
      null,
      42,
    ])
      expect(L.lireLien(u)).toBe(null);
  });
  test('destination en attente prise une seule fois', () => {
    L._reinitialiser();
    const vus = [];
    L.onLienOuvert((d) => vus.push(d));
    expect(L.recevoirUrl('https://pearlstreets.com/list/recette/x1')).toBe(true);
    expect(L.recevoirUrl('https://autre.com/')).toBe(false);
    expect(vus).toEqual([{ type: 'recette', id: 'x1' }]);
    expect(L.lienEnAttente()).toBe(true);
    expect(L.prendreLien()).toEqual({ type: 'recette', id: 'x1' });
    expect(L.prendreLien()).toBe(null);
  });
});
