// Suivi au quotidien (MENUS_SUIVI) : nettoyage tolérant, modifications pures, agrégations, file d'écriture.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
}));

const S = require('../lib/menus/suivi');

beforeEach(() => {
  mockStore.clear();
  S._reinitialiserSuivi();
});

describe('cleanSuivi', () => {
  test('valeurs absurdes ou illisibles : valeur par défaut, jamais d’exception', () => {
    expect(S.cleanSuivi(null)).toEqual(S.defaultSuivi());
    expect(S.cleanSuivi('pas du json')).toEqual(S.defaultSuivi());
    expect(S.cleanSuivi([1, 2])).toEqual(S.defaultSuivi());
    const c = S.cleanSuivi({
      jours: {
        '2026-12-01': {
          poids: '72,46',
          eau: 3.4,
          sommeilH: 7.3,
          humeur: 9,
          repas: [{ id: 'a', kcal: 500 }, { id: 'a' }, {}],
        },
        '2026-13-01': { poids: 70 },
        '2026-12-02': { poids: 5 },
      },
      mesures: [
        { date: '2026-12-01', tourTaille: 80 },
        { date: 'x', tourTaille: 80 },
        { date: '2026-12-02' },
      ],
      photos: [
        { date: '2026-12-01', uri: 'file:///a.jpg', vue: 'cote' },
        { date: '2026-12-01', uri: 'data:image/png;base64,xx' },
      ],
    });
    expect(Object.keys(c.jours)).toEqual(['2026-12-01']);
    const j = c.jours['2026-12-01'];
    expect(j.poids).toBe(72.5);
    expect(j.eau).toBe(3);
    expect(j.sommeilH).toBe(7.5);
    expect(j.humeur).toBeUndefined();
    expect(j.repas).toHaveLength(1);
    expect(j.repas[0]).toMatchObject({ id: 'a', kcal: 500, source: 'libre', mange: true });
    expect(c.mesures).toEqual([{ date: '2026-12-01', tourTaille: 80 }]);
    expect(c.photos).toEqual([{ date: '2026-12-01', uri: 'file:///a.jpg', vue: 'face' }]);
  });

  test('enveloppe { v, data } tolérée', () => {
    const c = S.cleanSuivi({ v: 1, data: { jours: { '2026-12-01': { eau: 2 } } } });
    expect(c.jours['2026-12-01'].eau).toBe(2);
  });
});

describe('modifications', () => {
  const D = '2026-12-10';
  test('poids, eau (base Muscu), sommeil, humeur, séance', () => {
    let s = S.defaultSuivi();
    s = S.setPoids(s, D, 71.24);
    s = S.addEau(s, D, 1, 3);
    s = S.addEau(s, D, -10);
    s = S.setSommeil(s, D, 8);
    s = S.setHumeur(s, D, 4);
    s = S.setSeance(s, D, { faite: true, minutes: 45 });
    expect(s.jours[D]).toEqual({
      poids: 71.2,
      eau: 0,
      sommeilH: 8,
      humeur: 4,
      repas: [],
      seance: { faite: true, minutes: 45 },
    });
    s = S.setPoids(s, D, null);
    expect(s.jours[D].poids).toBeUndefined();
  });

  test('jour vidé : retiré', () => {
    let s = S.setHumeur(S.defaultSuivi(), D, 3);
    s = S.setHumeur(s, D, null);
    expect(s.jours[D]).toBeUndefined();
  });

  test('bascule Mangé d’un repas du plan, macros estimées', () => {
    const meal = { key: '2-midi', day: 2, slot: 'midi' };
    const r = S.repasDuPlan(meal, { id: 'r1', kcal: 600, protein: 30 }, 'Poulet', {
      kcal: 100,
      protein: 2,
    });
    expect(r).toMatchObject({
      id: 'menu:2-midi',
      kcal: 700,
      prot: 32,
      source: 'menu',
      recetteId: 'r1',
    });
    expect(r.gluc).toBeCloseTo(((700 - 128) * 0.55) / 4, 0);
    let s = S.basculerRepas(S.defaultSuivi(), D, r);
    expect(S.repasMange(s, D, 'menu:2-midi')).toBe(true);
    s = S.basculerRepas(s, D, r);
    expect(S.repasMange(s, D, 'menu:2-midi')).toBe(false);
    expect(s.jours[D]).toBeUndefined();
  });

  test('repas libre, mesures et photos (une par date et par vue)', () => {
    let s = S.ajouterRepas(
      S.defaultSuivi(),
      D,
      S.repasLibre({ titre: 'Collation', kcal: 250, now: 1 })
    );
    expect(S.totauxJour(s.jours[D]).kcal).toBe(250);
    s = S.ajouterMesure(s, { date: D, tourTaille: '82,5', tourBras: '' });
    s = S.ajouterMesure(s, { date: D, tourTaille: 81 });
    expect(s.mesures).toEqual([{ date: D, tourTaille: 81 }]);
    s = S.ajouterPhoto(s, { date: D, uri: 'file:///1.jpg', vue: 'face' });
    s = S.ajouterPhoto(s, { date: D, uri: 'file:///2.jpg', vue: 'face' });
    expect(s.photos).toEqual([{ date: D, uri: 'file:///2.jpg', vue: 'face' }]);
    s = S.retirerPhoto(s, D, 'face');
    expect(s.photos).toEqual([]);
  });
});

describe('jour effectif et objectifs', () => {
  const D = '2026-12-10';
  const ext = {
    muscu: {
      weights: [
        { date: '2026-12-08', kg: 80 },
        { date: D, kg: 79.5 },
      ],
      water: { [D]: 4 },
    },
    log: [
      { date: D, startedAt: 1e12, endedAt: 1e12 + 50 * 60000 },
      { date: D, startedAt: 1e12, endedAt: null },
    ],
  };
  test('Muscu lu quand le suivi est vide, suivi prioritaire sinon', () => {
    const vide = S.jourEffectif(S.defaultSuivi(), D, ext);
    expect(vide).toMatchObject({
      poids: 79.5,
      poidsSource: 'muscu',
      eau: 4,
      seance: { faite: true, minutes: 50, source: 'muscu' },
    });
    let s = S.setPoids(S.defaultSuivi(), D, 79);
    s = S.addEau(s, D, 1, 4);
    s = S.setSeance(s, D, { faite: false, minutes: 0 });
    const j = S.jourEffectif(s, D, ext);
    expect(j).toMatchObject({
      poids: 79,
      poidsSource: 'suivi',
      eau: 5,
      seance: { faite: false, source: 'suivi' },
    });
  });

  test('dernier poids et points de poids', () => {
    const s = S.setPoids(S.defaultSuivi(), '2026-12-09', 79.8);
    expect(S.pointsPoids(s, ext).map((p) => p.kg)).toEqual([80, 79.8, 79.5]);
    expect(S.dernierPoids(s, '2026-12-09', ext)).toBe(79.8);
    expect(S.dernierPoids(S.defaultSuivi(), '2026-01-01', {}, 70)).toBe(70);
  });

  test('objectifs : besoins Muscu (jour de séance), sans besoins aucun objectif de calories', () => {
    const besoins = {
      kcal: 2500,
      waterL: 2.8,
      train: { kcal: 2700, protein: 150, carbs: 300, fat: 80 },
      rest: { kcal: 2400, protein: 150, carbs: 250, fat: 80 },
    };
    expect(S.objectifsJour(besoins, true, 80, 0, 3.3)).toEqual({
      kcal: 2700,
      prot: 150,
      gluc: 300,
      lip: 80,
      eauVerres: 14,
    });
    expect(S.objectifsJour(besoins, false).kcal).toBe(2400);
    expect(S.objectifsJour(null, false, 70)).toEqual({
      kcal: 0,
      prot: 0,
      gluc: 0,
      lip: 0,
      eauVerres: 10,
    });
  });

  test('accomplissements et jour réussi', () => {
    const obj = { eauVerres: 8 };
    const jour = {
      poids: 70,
      eau: 8,
      repas: [
        { source: 'menu', mange: true },
        { source: 'menu', mange: true },
      ],
      seance: { faite: false },
    };
    const a = S.accomplissements(jour, obj, { prevus: 3, entrainement: true });
    expect(a.items.map((x) => x.ok)).toEqual([false, false, true, true]);
    expect(a.reussi).toBe(false);
    const b = S.accomplissements(jour, obj, { prevus: 2, entrainement: false });
    expect(b.n).toBe(4);
    expect(b.reussi).toBe(true);
    // Séance faite un jour de repos : la coche dit « Séance faite », pas « Jour de repos respecté ».
    const libre = { ...jour, seance: { faite: true } };
    expect(b.items[0]).toMatchObject({ ok: true, repos: true });
    expect(S.accomplissements(libre, obj).items[0]).toMatchObject({ ok: true, repos: false });
    // Trois coches sans les repas ou sans l'eau (repos, pesée) : pas un jour réussi.
    expect(S.accomplissements({ ...jour, repas: [] }, obj, { entrainement: false })).toMatchObject({
      n: 3,
      reussi: false,
    });
    expect(S.accomplissements({ ...jour, eau: 7 }, obj, { prevus: 2 })).toMatchObject({
      n: 3,
      reussi: false,
    });
  });
});

describe('agrégations', () => {
  test('série de jours réussis (aujourd’hui pas encore fait ne casse pas la série)', () => {
    const ok = new Set(['2026-12-07', '2026-12-08', '2026-12-09']);
    expect(S.serieJours((d) => ok.has(d), '2026-12-10')).toBe(3);
    ok.add('2026-12-10');
    expect(S.serieJours((d) => ok.has(d), '2026-12-10')).toBe(4);
    expect(S.serieJours((d) => ok.has(d), '2026-12-12')).toBe(0);
  });

  test('tendance du poids lissée sur 7 jours', () => {
    const t = S.tendancePoids([
      { date: '2026-12-01', kg: 80 },
      { date: '2026-12-03', kg: 79 },
      { date: '2026-12-08', kg: 78 },
    ]);
    expect(t.map((x) => x.lisse)).toEqual([80, 79.5, 78.5]);
  });

  test('tranches des vues', () => {
    expect(S.tranches('jour', '2026-12-10')).toHaveLength(1);
    const sem = S.tranches('semaine', '2026-12-10');
    expect(sem).toHaveLength(7);
    expect(sem[0].debut).toBe('2026-12-04');
    expect(S.tranches('mois', '2026-12-10')).toHaveLength(30);
    const an = S.tranches('annee', '2026-12-10');
    expect(an).toHaveLength(12);
    expect(an[0]).toMatchObject({ cle: '2026-01', debut: '2026-01-01', fin: '2026-01-31' });
    expect(an[11]).toMatchObject({ cle: '2026-12', fin: '2026-12-10' });
    expect(S.tranches('x', '2026-12-10')).toEqual([]);
  });

  test('moyennes d’une tranche : jours renseignés seulement', () => {
    let s = S.defaultSuivi();
    s = S.setPoids(s, '2026-12-01', 80);
    s = S.setPoids(s, '2026-12-03', 79);
    s = S.addEau(s, '2026-12-01', 6);
    s = S.setSeance(s, '2026-12-02', { faite: true, minutes: 60 });
    s = S.ajouterRepas(s, '2026-12-02', S.repasLibre({ kcal: 2000, now: 1 }));
    const a = S.agregerTranche(
      { debut: '2026-12-01', fin: '2026-12-31' },
      (d) => S.jourEffectif(s, d, {}),
      () => 2200
    );
    expect(a).toMatchObject({
      poids: 79.5,
      kcal: 2000,
      kcalObjectif: 2200,
      seances: 1,
      minutes: 60,
      eau: 6,
      jours: 3,
    });
    const serie = S.serieVue('annee', '2026-12-10', (d) => S.jourEffectif(s, d, {}));
    expect(serie[11].seances).toBe(1);
    expect(serie[0].jours).toBe(0);
  });

  test('avant / après : écarts et mesure la plus proche', () => {
    expect(
      S.comparer({ tourTaille: 85, poids: 80 }, { tourTaille: 82.5, poids: 78.2 }).ecarts
    ).toEqual({ tourTaille: -2.5, poids: -1.8 });
    const s = S.ajouterMesure(
      S.ajouterMesure(S.defaultSuivi(), { date: '2026-11-01', tourTaille: 85 }),
      { date: '2026-12-01', tourTaille: 83 }
    );
    expect(S.mesureVers(s, '2026-11-20').date).toBe('2026-11-01');
    expect(S.mesureVers(s, '2026-10-01').date).toBe('2026-11-01');
    expect(S.datesAvantApres(s)).toEqual(['2026-11-01', '2026-12-01']);
  });

  test('avant / après : jamais la même date des deux côtés', () => {
    const [a, b, c] = ['2026-11-01', '2026-12-01', '2026-12-23'];
    expect(S.choisirAvantApres([c], null, c)).toEqual({ avant: c, apres: null });
    expect(S.choisirAvantApres([a, b, c], null, null)).toEqual({ avant: a, apres: c });
    expect(S.choisirAvantApres([a, b, c], b, b)).toEqual({ avant: b, apres: c });
    expect(S.choisirAvantApres([a, b, c], c, a)).toEqual({ avant: a, apres: c });
    expect(S.choisirAvantApres([a, b, c], a, b)).toEqual({ avant: a, apres: b });
  });

  test('date du repas d’un plan', () => {
    expect(S.dateDuRepas('2026-12-07', 3)).toBe('2026-12-10');
    expect(S.dateDuRepas(null, 3)).toBeNull();
  });
});

describe('stockage', () => {
  test('écritures en file sans course, écouteurs prévenus', async () => {
    const vus = [];
    S.ecouterSuivi((v) => vus.push(v));
    await Promise.all([
      S.modifierSuivi((s) => S.addEau(s, '2026-12-10', 1)),
      S.modifierSuivi((s) => S.addEau(s, '2026-12-10', 1)),
      S.modifierSuivi((s) => S.addEau(s, '2026-12-10', 1)),
    ]);
    const lu = JSON.parse(mockStore.get(S.SUIVI_KEY));
    expect(lu.v).toBe(1);
    expect(lu.jours['2026-12-10'].eau).toBe(3);
    expect(vus).toHaveLength(3);
    expect(S.suiviEnMemoire().jours['2026-12-10'].eau).toBe(3);
  });

  test('donnée illisible : copie de secours, puis valeur par défaut', async () => {
    mockStore.set(S.SUIVI_KEY, '{oups');
    const v = await S.lireSuivi();
    expect(v).toEqual(S.defaultSuivi());
    expect([...mockStore.keys()].some((k) => k.startsWith(`${S.SUIVI_KEY}_BAK_`))).toBe(true);
  });

  test('version plus récente : rien n’est écrit', async () => {
    mockStore.set(S.SUIVI_KEY, JSON.stringify({ v: 9, jours: {} }));
    await S.modifierSuivi((s) => S.addEau(s, '2026-12-10', 1));
    expect(JSON.parse(mockStore.get(S.SUIVI_KEY)).v).toBe(9);
  });

  test('bascule Mangé partagée', async () => {
    await S.basculerRepasPlan(
      '2026-12-10',
      { key: '3-soir' },
      { id: 'r', kcal: 500, protein: 20 },
      'Soupe'
    );
    expect(S.repasMange(S.suiviEnMemoire(), '2026-12-10', 'menu:3-soir')).toBe(true);
    await S.basculerRepasPlan(
      '2026-12-10',
      { key: '3-soir' },
      { id: 'r', kcal: 500, protein: 20 },
      'Soupe'
    );
    expect(S.repasMange(S.suiviEnMemoire(), '2026-12-10', 'menu:3-soir')).toBe(false);
  });
});

describe('contexte d’une journée', () => {
  test('repas prévus, séance prévue, objectifs et coches', () => {
    const plan = {
      weekStart: '2026-12-07',
      meals: [
        { key: '3-midi', day: 3, slot: 'midi', recipeId: 'a' },
        { key: '3-soir', day: 3, slot: 'soir', recipeId: 'b' },
        { key: '3-matin', day: 3, slot: 'matin', free: true },
        { key: '2-soir', day: 2, slot: 'soir', recipeId: 'c' },
      ],
    };
    const R = { a: { kcal: 600, protein: 30 }, b: { kcal: 700, protein: 35 } };
    const fiche = {
      sex: 'm',
      age: 30,
      heightCm: 180,
      weightKg: 80,
      trainDays: 3,
      trainWeekdays: [3],
    };
    expect(S.rangSemaine('2026-12-10')).toBe(3);
    expect(S.repasPrevus(plan, '2026-12-10').map((m) => m.key)).toEqual(['3-midi', '3-soir']);
    expect(S.entrainementLe(fiche, '2026-12-10')).toBe(true);
    expect(S.entrainementLe(fiche, '2026-12-11')).toBe(false);
    expect(S.entrainementLe({}, '2026-12-10')).toBe(false);
    const c = S.contexteJour(S.defaultSuivi(), '2026-12-10', {
      muscu: fiche,
      log: [],
      plan,
      recetteDe: (id) => R[id],
    });
    expect(c.entrainement).toBe(true);
    expect(c.prevus).toHaveLength(2);
    expect(c.objectifs.kcal).toBeGreaterThan(1500);
    expect(c.acc.reussi).toBe(false);
    const sansFiche = S.contexteJour(S.defaultSuivi(), '2026-12-10', {
      plan,
      recetteDe: (id) => R[id],
    });
    // Le menu prévu (1300 kcal) n'est pas un objectif personnel.
    expect(sansFiche.objectifs.kcal).toBe(0);
    expect(sansFiche.prevus).toHaveLength(2);
  });

  test('sans besoins personnels : kcal mangées et repas prévus, aucun objectif', () => {
    const t = (k, o) => `${k}(${Object.entries(o || {}).filter(([c]) => c !== 'defaultValue').map(([c, v]) => `${c}=${v}`)})`;
    const prevus = [
      { key: '3-midi', recipeId: 'a' },
      { key: '3-soir', recipeId: 'b' },
    ];
    const D10 = '2026-12-10';
    const vide = S.defaultSuivi();
    expect(S.repasPrevusManges(vide, D10, prevus)).toBe(0);
    expect(S.texteKcalSansObjectif(t, 0, 0, 2)).toBe(
      'suivi.kcalSeul(mange=0) · suivi.repasSur(x=0,count=2)'
    );
    const un = S.basculerRepas(vide, D10, S.repasDuPlan(prevus[0], { id: 'a', kcal: 600 }, 'A'));
    expect(S.repasPrevusManges(un, D10, prevus)).toBe(1);
    // Aucun repas prévu : les kcal seules.
    expect(S.texteKcalSansObjectif(t, 450, 0, 0)).toBe('suivi.kcalSeul(mange=450)');
  });
});

describe('relecture', () => {
  test('coche posée sur une autre recette du même créneau : ne compte pas, la bascule la remplace', () => {
    const meal = { key: 'd0-midi', day: 0 };
    let s = S.basculerRepas(
      S.defaultSuivi(),
      '2026-12-07',
      S.repasDuPlan(meal, { id: 'r1', kcal: 500 }, 'A')
    );
    expect(S.repasMange(s, '2026-12-07', 'menu:d0-midi', 'r1')).toBe(true);
    expect(S.repasMange(s, '2026-12-07', 'menu:d0-midi', 'r2')).toBe(false);
    s = S.basculerRepas(s, '2026-12-07', S.repasDuPlan(meal, { id: 'r2', kcal: 300 }, 'B'));
    expect(s.jours['2026-12-07'].repas).toHaveLength(1);
    expect(s.jours['2026-12-07'].repas[0]).toMatchObject({ recetteId: 'r2', kcal: 300 });
  });

  test('donnée illisible relue plusieurs fois : une seule copie de secours', async () => {
    mockStore.set(S.SUIVI_KEY, '{abîmé');
    await S.lireSuivi();
    await S.lireSuivi();
    await S.lireSuivi();
    expect([...mockStore.keys()].filter((k) => k.startsWith(`${S.SUIVI_KEY}_BAK_`))).toHaveLength(
      1
    );
  });
});

describe('kcal d’un repas du plan pour la personne suivie, comme Ma semaine', () => {
  const { dayTotals } = require('../lib/menus/sides');
  const profile = {
    members: [
      { id: 'a', name: 'A', sex: 'm', age: 30, heightCm: 185, weightKg: 90 },
      { id: 'b', name: 'B', sex: 'f', age: 35, heightCm: 160, weightKg: 52 },
    ],
  };
  const recette = { id: 'r', kcal: 400, protein: 20, servings: 2, ingredients: [] };
  const cote = { id: 'c', kcal: 90, protein: 3, servings: 2, ingredients: [] };
  const meal = { key: '2-soir', day: 2, slot: 'soir', recipeId: 'r', persons: 2, sideId: 'c' };
  const jour = dayTotals({ meals: [meal] }, [recette, cote], profile)[2];
  const ligne = (id) => jour.members.find((x) => x.id === id);

  test('principale et autre personne : mêmes kcal et protéines que dayTotals', () => {
    expect(jour.members).toHaveLength(2);
    expect(ligne('a').kcal).not.toBe(ligne('b').kcal);
    const moi = S.repasDuPlan(meal, recette, 'R', cote, { profile });
    expect(moi.kcal).toBe(ligne('a').kcal);
    expect(Math.round(moi.prot)).toBe(ligne('a').protein);
    expect(S.repasDuPlan(meal, recette, 'R', cote, { profile, personneId: 'b' }).kcal).toBe(ligne('b').kcal);
  });
  test('sans personne renseignée : valeurs de la recette, inchangées', () => {
    const brut = S.repasDuPlan(meal, recette, 'R', cote);
    expect(brut.kcal).toBe(490);
    expect(S.repasDuPlan(meal, recette, 'R', cote, { profile: {} })).toEqual(brut);
    expect(S.repasDuPlan(meal, recette, 'R', cote, { profile: null })).toEqual(brut);
  });
  test('repas enregistré avant : gardé tel quel, décoché par le même appui', async () => {
    const d = '2026-12-23';
    await S.basculerRepasPlan(d, meal, recette, 'R', cote);
    const s = await S.marquerRepasPlan(d, meal, recette, 'R', cote, null, profile);
    expect(s.jours[d].repas.map((x) => x.kcal)).toEqual([490]);
    await S.basculerRepasPlan(d, meal, recette, 'R', cote, null, profile);
    expect(S.repasMange(S.suiviEnMemoire(), d, 'menu:2-soir', 'r')).toBe(false);
    const apres = await S.basculerRepasPlan(d, meal, recette, 'R', cote, null, profile);
    expect(apres.jours[d].repas[0].kcal).toBe(ligne('a').kcal);
  });
});
