// Fêtes du suivi : objectif d'eau (règle unique Muscu et suivi du jour), belle journée, paliers 7, 30 et 100 jours.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
}));
const fs = require('fs');
const path = require('path');
const S = require('../lib/menus/suivi');
const { waterGoalL, verresEau } = require('../lib/menus/muscu');
const F = require('../lib/menus/fetesSuivi');
const M = require('../services/fetesSuivi');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const JOUR = '2026-12-10'; // jeudi
const etat = (o) => ({
  date: JOUR, eau: false, journee: false, verres: 0, repas: 0, seance: false, serie: 0, ...o,
});
const vide = { eau: null, journee: null, paliers: [] };
const jouer = (memoire, etats, o = {}) => {
  const fetes = [];
  let avant = null;
  for (const e of etats) {
    const r = F.deciderFete({ avant, etat: e, memoire, ...o });
    if (r.fete) fetes.push(r.fete);
    memoire = r.memoire;
    avant = e;
  }
  return { fetes, memoire };
};

describe("objectif d'eau : une seule règle", () => {
  const fiche = {
    sex: 'm', age: 30, heightCm: 178, weightKg: 75, trainDays: 3, trainMin: 60, trainWeekdays: [0, 3],
  };
  const verres = (f, log, date = JOUR) =>
    S.contexteJour(S.defaultSuivi(), date, { muscu: f, log }).objectifs.eauVerres;
  test('séance prévue, faite, passée ou déplacée ; verre du dessus', () => {
    const repos = verresEau(waterGoalL(fiche, false));
    const seance = verresEau(waterGoalL(fiche, true));
    expect(seance).toBeGreaterThan(repos);
    expect(verres(fiche, [])).toBe(seance);
    expect(verres(fiche, [], '2026-12-11')).toBe(repos);
    expect(verres(fiche, [{ date: '2026-12-11' }], '2026-12-11')).toBe(seance);
    expect(verres({ ...fiche, moves: { [JOUR]: 'skip' } }, [])).toBe(repos);
    expect(verres({ ...fiche, moves: { [JOUR]: 'rest' } }, [])).toBe(repos);
    expect(verres({ ...fiche, moves: { '2026-12-11': 'j1' } }, [], '2026-12-11')).toBe(seance);
    expect(verresEau(2.5)).toBe(10);
    expect(verresEau(2.6)).toBe(11);
    expect(verresEau(null)).toBe(0);
    // Sans poids : 2 L, la carte Eau reste visible (sinon la journée ne pourrait jamais être réussie).
    expect(S.eauViseeLe({}, [], JOUR)).toBe(2);
    expect(S.eauViseeLe(null, [], JOUR)).toBeNull();
  });
  test('la carte Eau de Muscu lit la même fonction', () => {
    const w = lire('components/menus/muscu/WeekPanel.js');
    expect(w).toContain('eauViseeLe(profile, log, dates[sel])');
    expect(w).toContain('objectif={waterGoal}');
    expect(lire('components/menus/muscu/CarteEau.js')).toContain('verresEau(objectif)');
    expect(w).not.toContain('waterGoalL');
  });
});

describe('deciderFete', () => {
  test("eau : une fois par jour, même après un verre retiré puis remis", () => {
    const a = etat({ verres: 9 });
    const b = etat({ verres: 10, eau: true });
    const r = jouer(vide, [a, b, a, b]);
    expect(r.fetes).toEqual([{ type: 'eau' }]);
    expect(r.memoire.eau).toBe(JOUR);
    // Le lendemain : de nouveau.
    const d = '2026-12-11';
    expect(jouer(r.memoire, [{ ...a, date: d }, { ...b, date: d }]).fetes).toEqual([{ type: 'eau' }]);
  });
  test("déjà atteint à l'arrivée ou objectif baissé par une pesée : rien", () => {
    expect(jouer(vide, [etat({ verres: 10, eau: true })], { ouverture: true }).fetes).toEqual([]);
    expect(jouer(vide, [etat({ verres: 9 }), etat({ verres: 9, eau: true })]).fetes).toEqual([]);
  });
  test("l'eau complète la journée : une seule fête, la journée", () => {
    const r = jouer(vide, [
      etat({ verres: 9, repas: 3 }),
      etat({ verres: 10, repas: 3, eau: true, journee: true, serie: 2 }),
    ]);
    expect(r.fetes).toEqual([{ type: 'journee' }]);
    expect(r.memoire).toMatchObject({ eau: JOUR, journee: JOUR });
  });
  test('la pesée seule ne déclenche rien, ni journée ni palier', () => {
    const a = etat({ verres: 10, repas: 3, eau: true });
    expect(jouer(vide, [a, { ...a, journee: true, serie: 7 }]).fetes).toEqual([]);
  });
  test('palier : le plus grand, une fois, à la place de la journée', () => {
    const a = etat({ verres: 10, repas: 2, eau: true });
    const b = { ...a, repas: 3, journee: true, serie: 30 };
    const r = jouer(vide, [a, b, a, b]);
    expect(r.fetes).toEqual([{ type: 'palier', palier: 30 }]);
    expect(r.memoire.paliers).toEqual([7, 30]);
    expect(jouer(r.memoire, [b], { ouverture: true }).fetes).toEqual([]);
  });
  test("juste après un bilan : rien, le palier attend l'arrivée suivante", () => {
    const a = etat({ verres: 10, repas: 3, eau: true });
    const b = { ...a, seance: true, journee: true, serie: 7 };
    const r = jouer(vide, [a, b], { dejaFete: true });
    expect(r.fetes).toEqual([]);
    expect(jouer(r.memoire, [b], { ouverture: true }).fetes).toEqual([{ type: 'palier', palier: 7 }]);
  });
  test('après un bilan : un verre ou un repas ajouté ensuite est fêté, sans page de palier', () => {
    const a = etat({ verres: 9, seance: true });
    const b = { ...a, verres: 10, eau: true };
    expect(jouer(vide, [a, b, a, b], { dejaFete: true }).fetes).toEqual([{ type: 'eau' }]);
    const r = jouer(vide, [b, { ...b, repas: 3, journee: true, serie: 7 }], { dejaFete: true });
    expect(r.fetes).toEqual([{ type: 'journee' }]);
    expect(r.memoire.paliers).toEqual([]);
  });
  test('palier déjà dépassé (suivi reçu en retard) : noté sans fête', () => {
    const m = F.memoireInitiale(etat(), 0);
    const tard = etat({ verres: 10, repas: 3, eau: true, journee: true, serie: 110 });
    const r = jouer(m, [tard], { ouverture: true });
    expect(r.fetes).toEqual([]);
    expect(r.memoire.paliers).toEqual([7, 30, 100]);
    // Franchi aujourd'hui : fêté, les plus petits notés avec lui.
    expect(jouer(m, [{ ...tard, serie: 100 }], { ouverture: true })).toMatchObject({
      fetes: [{ type: 'palier', palier: 100 }],
      memoire: { paliers: [7, 30, 100] },
    });
  });
  test("sans poids connu : 2 L, coche et fête d'eau ; sans fiche : la coche seule", () => {
    const s = { ...S.defaultSuivi(), jours: { [JOUR]: { eau: 16 } } };
    const eau = (fiche) => {
      const ctx = S.contexteJour(s, JOUR, { muscu: fiche, log: [] });
      return [ctx.acc.items.find((x) => x.cle === 'eau').ok, F.etatFetes(ctx, JOUR).eau];
    };
    expect(eau({ sex: 'f', trainDays: 3 })).toEqual([true, true]);
    expect(eau(null)).toEqual([true, false]);
    expect(eau({ sex: 'f', age: 30, heightCm: 165, weightKg: 60, trainDays: 3 })).toEqual([true, true]);
  });
  test('première lecture : anciens paliers notés sans fête, même série rompue', () => {
    const ok = new Set();
    for (let i = 20; i < 28; i++) ok.add(S.decaler(JOUR, -i));
    ok.add(JOUR);
    const record = F.meilleureSerie([...ok, '2026-12-01'], (d) => ok.has(d), JOUR);
    expect(record).toBe(8);
    const m = F.memoireInitiale(etat({ journee: true, eau: true, serie: 1 }), record);
    expect(m).toEqual({ eau: JOUR, journee: JOUR, paliers: [7] });
    expect(F.memoireInitiale(etat({ serie: 0 })).paliers).toEqual([]);
  });
});

test('mémoire par personne, gardée sur l’appareil', async () => {
  M._resetFetesSuiviForTests();
  expect(await M.lireFetesSuivi(null)).toBeNull();
  await M.noterFetesSuivi(null, { ...vide, paliers: [7] });
  await M.noterFetesSuivi('p2', vide);
  M._resetFetesSuiviForTests();
  expect((await M.lireFetesSuivi(null)).paliers).toEqual([7]);
  expect(await M.lireFetesSuivi('p2')).toEqual(vide);
  expect(await M.lireFetesSuivi('p3')).toBeNull();
});

describe('écran', () => {
  const f = lire('components/menus/suivi/FetesSuivi.js');
  test('monté une seule fois, avis repoussé, page au fond de l’app sans voile', () => {
    expect(lire('components/menus/MuscuScreen.js').match(/<FetesSuivi/g)).toHaveLength(1);
    expect(f).toContain('noterFeteAvis()');
    expect(f).toContain('backgroundColor: MARCHE.bg');
    expect(f).not.toMatch(/rgba\(|voile:/);
    expect(f).toContain('useGlisserPourFermer');
  });
  test("retour sur l'onglet ou dans l'app : l'état d'avant est oublié, sauf saisie en cours", () => {
    expect(f).toMatch(/avant\.current = null;\s+ouverture\.current = true;/);
    expect(f).toMatch(/if \(libreRef\.current\) avant\.current = null;\s+ouverture\.current = true;/);
  });
  test('confettis pour l’eau et les paliers seulement, aux couleurs de la fête', () => {
    expect(f).toContain("visible={bandeau === 'eau'}");
    expect(f.match(/<Celebration/g)).toHaveLength(2);
    expect(f.match(/couleurs=\{couleursFete\(\)\}/g)).toHaveLength(2);
  });
  test('coches et rebonds : rien au montage ni en mouvement réduit', () => {
    const a = lire('components/menus/suivi/AnimationsSuivi.js');
    expect(a).toContain('jouer={signal !== depart}');
    expect(a.match(/reduit === false/g)).toHaveLength(2);
  });
});
