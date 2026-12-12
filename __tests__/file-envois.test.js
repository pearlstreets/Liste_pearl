// File d'attente des envois de Ma Liste rejouée au retour du réseau (lib/fileEnvois.js).
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
}));

const F = require('../lib/fileEnvois');
const op = (n) => ({ op: 'toggle', name: `a${n}`, crossed: true });

beforeEach(() => mockStore.clear());

describe('logique pure', () => {
  test('fileValide écarte le reste', () => {
    expect(F.fileValide(null)).toEqual({ maListe: false, lots: [] });
    expect(
      F.fileValide({ maListe: true, lots: [{ ownerId: 1, ops: [op(1), 3] }, { ops: [op(2)] }, { ownerId: 2, ops: [] }] })
    ).toEqual({ maListe: true, lots: [{ ownerId: 1, ops: [op(1)] }] });
  });

  test('ajouterOps : même propriétaire collé, ordre gardé, 50 par lot', () => {
    let f = F.ajouterOps(null, 7, [op(1)]);
    f = F.ajouterOps(f, 7, [op(2)]);
    f = F.ajouterOps(f, 8, [op(3)]);
    f = F.ajouterOps(f, 7, [op(4)]);
    expect(f.lots.map((l) => [l.ownerId, l.ops.map((o) => o.name)])).toEqual([
      [7, ['a1', 'a2']],
      [8, ['a3']],
      [7, ['a4']],
    ]);
    const gros = F.ajouterOps(null, 1, Array.from({ length: 120 }, (_, i) => op(i)));
    expect(gros.lots.map((l) => l.ops.length)).toEqual([50, 50, 20]);
    expect(F.ajouterOps(f, null, [op(9)])).toEqual(f);
  });

  test('retirerEnvoye garde les opérations ajoutées pendant l\'envoi', () => {
    const lot = { ownerId: 7, ops: [op(1)] };
    const f = { maListe: false, lots: [{ ownerId: 7, ops: [op(1), op(2)] }, { ownerId: 8, ops: [op(3)] }] };
    expect(F.retirerEnvoye(f, lot).lots).toEqual([{ ownerId: 7, ops: [op(2)] }, { ownerId: 8, ops: [op(3)] }]);
    expect(F.retirerEnvoye(f, { ownerId: 9, ops: [op(1)] }).lots).toHaveLength(2);
  });
});

describe('stockage et rejeu', () => {
  test('rejeu dans l\'ordre, synchro de Ma liste relancée, file vidée', async () => {
    await F.mettreOpsEnAttente(7, [op(1)]);
    await F.mettreOpsEnAttente(8, [op(2)]);
    await F.marquerSynchroMaListe(true);
    const vus = [];
    const envoyerOps = jest.fn(async (o, ops) => {
      vus.push([o, ops[0].name]);
      return { ok: true, status: 200 };
    });
    const synchroniser = jest.fn();
    const r = await F.rejouerFile({ envoyerOps, synchroniser });
    expect(vus).toEqual([
      [7, 'a1'],
      [8, 'a2'],
    ]);
    expect(synchroniser).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ envoyes: 2, abandonnes: 0, restants: 0, maListe: true });
    expect(mockStore.has(F.CLE_FILE_ENVOIS)).toBe(false);
  });

  test('toujours hors ligne : la file est gardée', async () => {
    await F.mettreOpsEnAttente(7, [op(1)]);
    await F.mettreOpsEnAttente(8, [op(2)]);
    const envoyerOps = jest.fn(async () => {
      throw new Error('Network request failed');
    });
    const r = await F.rejouerFile({ envoyerOps });
    expect(envoyerOps).toHaveBeenCalledTimes(1);
    expect(r.restants).toBe(2);
    expect((await F.lireFile()).lots).toHaveLength(2);
  });

  test('erreur serveur 5xx gardée, refus 403 abandonné', async () => {
    await F.mettreOpsEnAttente(7, [op(1)]);
    await F.mettreOpsEnAttente(8, [op(2)]);
    let r = await F.rejouerFile({ envoyerOps: async () => ({ ok: false, status: 502 }) });
    expect(r.restants).toBe(2);
    r = await F.rejouerFile({
      envoyerOps: async (o) => (o === 7 ? { ok: false, status: 403 } : { ok: true, status: 200 }),
    });
    expect(r).toMatchObject({ envoyes: 1, abandonnes: 1, restants: 0 });
  });

  test.each([401, 408, 429, 500, 503])('statut %i : file gardée', async (status) => {
    await F.mettreOpsEnAttente(7, [op(1)]);
    const r = await F.rejouerFile({ envoyerOps: async () => ({ ok: false, status }) });
    expect(r).toMatchObject({ envoyes: 0, abandonnes: 0, restants: 1 });
  });

  test.each([400, 403, 404, 409, 410])('statut %i : opération abandonnée', async (status) => {
    await F.mettreOpsEnAttente(7, [op(1)]);
    const r = await F.rejouerFile({ envoyerOps: async () => ({ ok: false, status }) });
    expect(r).toMatchObject({ envoyes: 0, abandonnes: 1, restants: 0 });
  });

  test('deux rejeux simultanés : un seul passage', async () => {
    await F.mettreOpsEnAttente(7, [op(1)]);
    const envoyerOps = jest.fn(async () => ({ ok: true, status: 200 }));
    const [a, b] = await Promise.all([F.rejouerFile({ envoyerOps }), F.rejouerFile({ envoyerOps })]);
    expect(a).toBe(b);
    expect(envoyerOps).toHaveBeenCalledTimes(1);
  });

  test('stockage illisible : file vide', async () => {
    mockStore.set(F.CLE_FILE_ENVOIS, '{oups');
    expect(await F.lireFile()).toEqual({ maListe: false, lots: [] });
  });
});
