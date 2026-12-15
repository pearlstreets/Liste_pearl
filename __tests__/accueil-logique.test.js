// Accueil (screens/accueil/logique.js) : ce que chaque carte a à dire.
import {
  commandeEnCours,
  repasAVenir,
  seanceDuJour,
  articlesRestants,
  ligneObjectifs,
  accueilVide,
  COMMANDE_RECENTE_MS,
} from '../screens/accueil/logique';

const NOW = new Date(2026, 11, 14, 10, 0, 0).getTime(); // lundi 14 décembre 2026, 10 h

describe('commandeEnCours', () => {
  const statut = (o) => ({ step: o.step, label: `s${o.step}` });
  test('la plus récente pas encore livrée', () => {
    const orders = [
      { id: NOW - 3600000, step: 1 },
      { id: NOW - 60000, step: 4 },
      { id: NOW - 120000, step: 2 },
    ];
    const r = commandeEnCours(orders, statut, NOW);
    expect(r.order.id).toBe(NOW - 120000);
    expect(r.status.label).toBe('s2');
  });
  test('annulée, terminée, trop ancienne ou future : rien', () => {
    expect(commandeEnCours([{ id: NOW - 1000, step: -1 }], statut, NOW)).toBeNull();
    expect(commandeEnCours([{ id: NOW - 1000, step: 5 }], statut, NOW)).toBeNull();
    expect(
      commandeEnCours([{ id: NOW - COMMANDE_RECENTE_MS - 1, step: 0 }], statut, NOW)
    ).toBeNull();
    expect(commandeEnCours([{ id: NOW + 60000, step: 0 }], statut, NOW)).toBeNull();
  });
  test('date ISO quand id n est pas un horodatage', () => {
    const o = { id: 'abc', date: new Date(NOW - 5000).toISOString(), step: 0 };
    expect(commandeEnCours([o], statut, NOW).order).toBe(o);
  });
  test('entrées illisibles et statut qui lève : ignorés', () => {
    expect(commandeEnCours(null, statut, NOW)).toBeNull();
    expect(commandeEnCours([null, {}], statut, NOW)).toBeNull();
    expect(
      commandeEnCours(
        [{ id: NOW - 1 }],
        () => {
          throw new Error('x');
        },
        NOW
      )
    ).toBeNull();
    expect(commandeEnCours([{ id: NOW - 1, step: 0 }], null, NOW)).toBeNull();
  });
});

describe('repasAVenir', () => {
  const prevus = [
    { key: '0-matin', day: 0, slot: 'matin', recipeId: 'a' },
    { key: '0-midi', day: 0, slot: 'midi', recipeId: 'b' },
    { key: '0-soir', day: 0, slot: 'soir', recipeId: 'c' },
  ];
  test('le matin : midi et soir', () => {
    expect(repasAVenir(prevus, 9).map((r) => r.slot)).toEqual(['midi', 'soir']);
  });
  test('après 15 h : le soir seul ; après 22 h : rien', () => {
    expect(repasAVenir(prevus, 16)).toEqual([{ slot: 'soir', recipeId: 'c', key: '0-soir' }]);
    expect(repasAVenir(prevus, 22)).toEqual([]);
  });
  test('repas libre ou sans recette : ignoré', () => {
    expect(repasAVenir([{ slot: 'midi', free: true, recipeId: 'x' }, { slot: 'soir' }], 9)).toEqual(
      []
    );
    expect(repasAVenir(null, 9)).toEqual([]);
  });
});

describe('seanceDuJour', () => {
  const program = {
    days: [
      { id: 'j1', split: 'full', exercises: [] },
      { id: 'j2', split: 'upper', exercises: [] },
    ],
  };
  const fiche = { trainDays: 3, trainWeekdays: [0, 2, 4] };
  test('séance en cours prioritaire', () => {
    const active = { id: 's1', startedAt: NOW - 600000, exercises: [] };
    expect(seanceDuJour({ program, log: [], fiche: null, active, now: NOW })).toEqual({
      etat: 'enCours',
    });
  });
  test('séance en cours déjà au journal : plus en cours', () => {
    const active = { id: 's1', startedAt: NOW - 600000, exercises: [] };
    const r = seanceDuJour({
      program,
      log: [{ id: 's1', dayId: 'j1', date: '2026-12-13', startedAt: 1, endedAt: 2 }],
      fiche,
      active,
      now: NOW,
    });
    expect(r && r.etat).toBe('aFaire');
  });
  test('jour d entraînement : la journée suivante du programme', () => {
    const r = seanceDuJour({
      program,
      log: [{ id: 'x', dayId: 'j1', date: '2026-12-12', startedAt: 1, endedAt: 2 }],
      fiche,
      active: null,
      now: NOW,
    });
    expect(r.etat).toBe('aFaire');
    expect(r.day.id).toBe('j2');
  });
  describe('même séance que l onglet Muscu (plan de la semaine)', () => {
    const mardi = NOW + 86400000;
    const tous = { trainDays: 3, trainWeekdays: [0, 1, 3] };
    const jour = (f, log = [], now = mardi) =>
      seanceDuJour({ program, log, fiche: f, active: null, now });

    test('programme composé un mardi, journal vide : la journée du mardi, pas la première', () => {
      expect(jour(tous).day.id).toBe('j2');
      expect(jour(tous, [], NOW).day.id).toBe('j1');
    });
    test('séance faite lundi : mardi prend la suivante', () => {
      const log = [{ id: 'x', dayId: 'j2', date: '2026-12-14', startedAt: 1, endedAt: 2 }];
      expect(jour(tous, log).day.id).toBe('j1');
    });
    test('séance déplacée à aujourd hui, même un jour de repos', () => {
      const moves = { '2026-12-14': 'rest', '2026-12-15': 'j1' };
      expect(jour({ ...fiche, moves }).day.id).toBe('j1');
      expect(jour({ ...tous, moves }).day.id).toBe('j1');
    });
    test('séance du jour passée ou déplacée ailleurs : rien', () => {
      expect(jour({ ...tous, moves: { '2026-12-15': 'skip' } })).toBeNull();
      expect(jour({ ...tous, moves: { '2026-12-15': 'rest', '2026-12-16': 'j2' } })).toBeNull();
    });
  });
  test('jour de repos, séance déjà faite, sans programme ou sans fiche : rien', () => {
    const mardi = NOW + 86400000;
    expect(seanceDuJour({ program, log: [], fiche, now: mardi })).toBeNull();
    const faite = [
      {
        id: 'x',
        dayId: 'j1',
        date: '2026-12-14',
        startedAt: NOW - 7200000,
        endedAt: NOW - 3600000,
      },
    ];
    expect(seanceDuJour({ program, log: faite, fiche, now: NOW })).toBeNull();
    expect(seanceDuJour({ program: null, log: [], fiche, now: NOW })).toBeNull();
    expect(seanceDuJour({ program, log: [], fiche: null, now: NOW })).toBeNull();
    expect(seanceDuJour()).toBeNull();
  });
});

describe('articlesRestants', () => {
  test('articles non barrés', () => {
    expect(
      articlesRestants([{ id: 1 }, { id: 2, crossed: true }, null, { id: 3, crossed: false }])
    ).toBe(2);
    expect(articlesRestants('x')).toBe(0);
  });
});

describe('ligneObjectifs', () => {
  test('kcal mangées et cible, eau bue et cible', () => {
    const ctx = { objectifs: { kcal: 2100.4, eauVerres: 8 }, jour: { eau: 3 } };
    expect(ligneObjectifs(ctx, { kcal: 1240.6 })).toEqual({
      kcal: 1241,
      kcalCible: 2100,
      eau: 3,
      eauCible: 8,
    });
  });
  test('objectif kcal inconnu : rien', () => {
    expect(ligneObjectifs({ objectifs: { kcal: 0, eauVerres: 8 }, jour: {} }, {})).toBeNull();
    expect(ligneObjectifs(null, null)).toBeNull();
  });
});

describe('accueilVide', () => {
  test('rien à dire : vide', () => {
    expect(
      accueilVide({ commande: null, repas: [], seance: null, restants: 0, objectifs: null })
    ).toBe(true);
    expect(accueilVide()).toBe(true);
  });
  test('une seule carte suffit', () => {
    expect(accueilVide({ restants: 2 })).toBe(false);
    expect(accueilVide({ repas: [{}] })).toBe(false);
    expect(accueilVide({ seance: { etat: 'enCours' } })).toBe(false);
  });
});
