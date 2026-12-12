// Onglet Muscu en volets : une source par donnée (pesées et eau du suivi du jour d'abord, Muscu en secours,
// chaque saisie écrite dans les deux) et reprise de séance au lancement consommée une seule fois.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));

const mockActive = { value: null };
jest.mock('../lib/menus/storage', () => ({
  loadMuscuActive: jest.fn(async () => mockActive.value),
}));

const S = require('../lib/menus/suivi');

describe('pesées réunies (carte Poids du volet Progrès)', () => {
  const fiche = {
    weights: [
      { date: '2026-12-01', kg: 80 },
      { date: '2026-12-05', kg: 79.4 },
    ],
  };

  test('Muscu seul : ses pesées, triées', () => {
    expect(S.pointsPoids(S.defaultSuivi(), { muscu: fiche })).toEqual([
      { date: '2026-12-01', kg: 80 },
      { date: '2026-12-05', kg: 79.4 },
    ]);
  });

  test('pesée du suivi le même jour : elle l’emporte ; autre jour : ajoutée', () => {
    let s = S.setPoids(S.defaultSuivi(), '2026-12-05', 79);
    s = S.setPoids(s, '2026-12-08', 78.6);
    expect(S.pointsPoids(s, { muscu: fiche })).toEqual([
      { date: '2026-12-01', kg: 80 },
      { date: '2026-12-05', kg: 79 },
      { date: '2026-12-08', kg: 78.6 },
    ]);
  });

  test('pesée retirée des deux côtés : plus aucune trace de ce jour', () => {
    let s = S.setPoids(S.defaultSuivi(), '2026-12-05', 79);
    s = S.setPoids(s, '2026-12-05', null);
    const sansJour = { weights: fiche.weights.filter((x) => x.date !== '2026-12-05') };
    expect(S.pointsPoids(s, { muscu: sansJour })).toEqual([{ date: '2026-12-01', kg: 80 }]);
    expect(s.jours['2026-12-05']).toBeUndefined();
  });

  test('données absentes ou abîmées : liste vide, jamais d’exception', () => {
    expect(S.pointsPoids(null, {})).toEqual([]);
    expect(S.pointsPoids(S.defaultSuivi(), { muscu: { weights: [null, { date: 'x', kg: 3 }] } })).toEqual([]);
  });
});

describe('eau écrite en double (carte Eau du volet Aujourd’hui)', () => {
  test('premier verre ajouté au suivi : part des verres déjà comptés dans Muscu', () => {
    const s = S.addEau(S.defaultSuivi(), '2026-12-12', 1, 3);
    expect(s.jours['2026-12-12'].eau).toBe(4);
  });

  test('le suivi a déjà sa valeur : la base Muscu est ignorée', () => {
    let s = S.addEau(S.defaultSuivi(), '2026-12-12', 1, 2);
    s = S.addEau(s, '2026-12-12', 1, 9);
    expect(s.jours['2026-12-12'].eau).toBe(4);
  });

  test('jamais sous zéro', () => {
    const s = S.addEau(S.defaultSuivi(), '2026-12-12', -1, 0);
    expect(S.jourEffectif(s, '2026-12-12', {}).eau).toBe(0);
  });
});

describe('reprise de séance au lancement', () => {
  beforeEach(() => jest.resetModules());

  test('séance ouverte récente : rouverte une seule fois', async () => {
    mockActive.value = { id: 'a', startedAt: Date.now() - 60000, exercises: [] };
    const R = require('../lib/menus/muscuResume');
    await expect(R.muscuResumeAtLaunch()).resolves.toBe(true);
    expect(R.takeMuscuResume()).toBe(true);
    expect(R.takeMuscuResume()).toBe(false);
    // Relue (même promesse) : pas de seconde reprise.
    await R.muscuResumeAtLaunch();
    expect(R.takeMuscuResume()).toBe(false);
  });

  test('pas de séance, ou séance trop ancienne : rien à rouvrir', async () => {
    mockActive.value = null;
    let R = require('../lib/menus/muscuResume');
    await expect(R.muscuResumeAtLaunch()).resolves.toBe(false);
    expect(R.takeMuscuResume()).toBe(false);
    jest.resetModules();
    mockActive.value = { id: 'b', startedAt: Date.now() - 13 * 3600000, exercises: [] };
    R = require('../lib/menus/muscuResume');
    await expect(R.muscuResumeAtLaunch()).resolves.toBe(false);
  });
});
