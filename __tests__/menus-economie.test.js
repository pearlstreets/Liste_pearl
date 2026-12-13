// « Économie estimée » de Ma semaine : repas maison face à ~15 €/pers. à l'extérieur, plafond 58 € la semaine.
import {
  economieSemaine,
  PRIX_REPAS_DEHORS_PAR_PERS,
  PLAFOND_SEMAINE,
  PLAFOND_MOIS,
} from '../lib/menus/economie';
import { formatEur } from '../lib/menus/pricing';

const repas = (key, extra = {}) => {
  const [day, slot] = key.split('-');
  return { key, day: Number(day), slot, recipeId: `r${key}`, persons: 2, ...extra };
};

describe('constantes', () => {
  test('15 € dehors, plafond 250 €/mois ramené à 58 €/semaine', () => {
    expect(PRIX_REPAS_DEHORS_PAR_PERS).toBe(15);
    expect(PLAFOND_MOIS).toBe(250);
    expect(PLAFOND_SEMAINE).toBe(58);
  });
});

describe('economieSemaine', () => {
  test('semaine vide, absente ou abîmée : rien à annoncer', () => {
    expect(economieSemaine()).toBeNull();
    expect(economieSemaine({})).toBeNull();
    expect(economieSemaine({ meals: [], costs: {} })).toBeNull();
    expect(economieSemaine({ meals: null, costs: null })).toBeNull();
    expect(economieSemaine({ meals: [null, 3, 'x'], costs: 'x' })).toBeNull();
  });

  test('gain par repas et coût moyen par personne', () => {
    const r = economieSemaine({
      meals: [repas('0-midi'), repas('0-soir')],
      costs: { '0-midi': 3, '0-soir': 5 },
    });
    // (15×2 − 6) + (15×2 − 10) = 24 + 20
    expect(r.economie).toBe(44);
    expect(r.plafonne).toBe(false);
    expect(r.coutParPers).toBe(4);
    expect(r.repas).toBe(2);
    expect(r.portions).toBe(4);
  });

  test('plafond de la semaine', () => {
    const meals = [];
    const costs = {};
    for (let d = 0; d < 7; d++)
      for (const sl of ['midi', 'soir']) {
        meals.push(repas(`${d}-${sl}`, { persons: 4 }));
        costs[`${d}-${sl}`] = 2;
      }
    const r = economieSemaine({ meals, costs });
    expect(r.brut).toBe(14 * (60 - 8));
    expect(r.economie).toBe(PLAFOND_SEMAINE);
    expect(r.plafonne).toBe(true);
    expect(r.coutParPers).toBe(2);
  });

  test('un repas plus cher que dehors ne fait rien perdre (gain jamais négatif)', () => {
    const r = economieSemaine({
      meals: [repas('1-midi'), repas('1-soir')],
      costs: { '1-midi': 20, '1-soir': 5 },
    });
    expect(r.economie).toBe(20);
    expect(r.coutParPers).toBe(12.5);
  });

  test('repas libres et petits-déjeuners exclus', () => {
    const r = economieSemaine({
      meals: [
        repas('2-matin'),
        repas('2-midi', { free: true }),
        { key: '2-soir', day: 2, slot: 'soir', persons: 2, free: true },
        repas('3-midi'),
      ],
      costs: { '2-matin': 1, '2-midi': 1, '3-midi': 4 },
    });
    expect(r.repas).toBe(1);
    expect(r.economie).toBe(22);
    expect(r.coutParPers).toBe(4);
  });

  test('seulement libres et petits-déjeuners : carte cachée', () => {
    expect(
      economieSemaine({
        meals: [repas('2-matin'), repas('2-midi', { free: true })],
        costs: { '2-matin': 1, '2-midi': 1 },
      })
    ).toBeNull();
  });

  test('un reste compte comme repas maison, à sa part de coût (jamais compté deux fois)', () => {
    const r = economieSemaine({
      meals: [repas('4-soir', { cookPersons: 4 }), repas('5-midi', { leftoverOf: '4-soir' })],
      costs: { '4-soir': 3, '5-midi': 3 },
    });
    // coût total = 3 € × 4 portions cuisinées, gain = 15 × 4 − 12
    expect(r.repas).toBe(2);
    expect(r.economie).toBe(48);
    expect(r.coutParPers).toBe(3);
  });

  test('reste : même coût total que le budget (prix × cookPersons du repas source)', () => {
    // lundi soir pour 2 à 6 €/pers., reste mardi midi pour 2 : le budget achète 4 portions au lundi (cookPersons 4)
    const r = economieSemaine({
      meals: [
        repas('0-soir', { persons: 2, cookPersons: 4 }),
        repas('1-midi', { persons: 2, leftoverOf: '0-soir' }),
      ],
      costs: { '0-soir': 6, '1-midi': 6 },
    });
    // coût total 6 × 4 = 24 € (comme le budget), gain 15 × 4 − 24 = 36
    expect(r.portions).toBe(4);
    expect(r.coutParPers).toBe(6);
    expect(r.economie).toBe(36);
  });

  test('convives propres à chaque repas', () => {
    const r = economieSemaine({
      meals: [repas('0-midi', { persons: 1 }), repas('0-soir', { persons: 3 })],
      costs: { '0-midi': 6, '0-soir': 2 },
    });
    // (15 − 6) + (45 − 6) = 9 + 39 ; coût 12 € pour 4 portions
    expect(r.economie).toBe(48);
    expect(r.portions).toBe(4);
    expect(r.coutParPers).toBe(3);
  });

  test('coût ou convives inconnus, nuls ou invalides : repas ignoré, jamais NaN', () => {
    const r = economieSemaine({
      meals: [
        repas('0-midi', { persons: 0 }),
        repas('0-soir', { persons: 'deux' }),
        repas('1-midi'),
        repas('1-soir'),
        repas('2-midi'),
        repas('2-soir'),
      ],
      costs: { '0-midi': 3, '0-soir': 3, '1-midi': NaN, '1-soir': Infinity, '2-midi': -1, '2-soir': 2.5 },
    });
    expect(r.repas).toBe(1);
    expect(r.economie).toBe(25);
    expect(r.coutParPers).toBe(2.5);
    for (const v of Object.values(r)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
  });

  test('coût total nul : rien à annoncer', () => {
    expect(economieSemaine({ meals: [repas('0-midi')], costs: { '0-midi': 0 } })).toBeNull();
  });

  test('devise : montants en euros, affichés comme les autres prix de Menus', () => {
    const r = economieSemaine({
      meals: [repas('0-midi'), repas('0-soir')],
      costs: { '0-midi': 3.3, '0-soir': 4.1 },
    });
    expect(r.coutParPers).toBe(3.7);
    expect(formatEur(r.economie, 'fr')).toBe('45,20 €');
    expect(formatEur(r.coutParPers, 'en')).toBe('€3.70');
    expect(formatEur(r.prixDehors, 'fr')).toBe('15,00 €');
    expect(formatEur(r.economie, 'ar')).not.toMatch(/NaN|Infinity/);
  });
});
