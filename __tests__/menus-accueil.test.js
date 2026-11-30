// Accueil de l'onglet Menus : fonctions pures (lib/menus/accueil.js).
import {
  nombreDeRepas,
  nombreRecettes,
  ajusterRecettes,
  selectionsAccueil,
  promosReperees,
  modesBoutique,
  codePostalPropre,
  prenomDuCompte,
} from '../lib/menus/accueil';

const repas = (day, slot, extra) => ({
  key: `${day}-${slot}`,
  day,
  slot,
  recipeId: `r${day}${slot}`,
  ...extra,
});
const libre = (plan, key, free) => ({
  ...plan,
  meals: plan.meals.map((x) =>
    x.key === key
      ? free
        ? { ...x, free: true, locked: true }
        : { ...x, free: false, locked: false, recipeId: `n-${key}` }
      : x
  ),
});

describe('nombre de repas', () => {
  test('plan prioritaire, sinon créneaux cochés du profil', () => {
    expect(nombreDeRepas({ slots: { '0-midi': true, '0-soir': false } }, null)).toBe(1);
    expect(nombreDeRepas({}, { meals: [repas(0, 'midi'), repas(0, 'soir')] })).toBe(2);
    expect(nombreDeRepas(null, null)).toBe(0);
  });
});

describe('ajuster le nombre de recettes', () => {
  const plan = { meals: [repas(1, 'soir'), repas(0, 'midi'), repas(0, 'soir'), repas(1, 'midi')] };

  test('moins de plats : les derniers repas non verrouillés deviennent libres', () => {
    const p = ajusterRecettes(plan, 2, libre);
    expect(nombreRecettes(p)).toBe(2);
    expect(
      p.meals
        .filter((x) => x.free)
        .map((x) => x.key)
        .sort()
    ).toEqual(['1-midi', '1-soir']);
  });

  test('repas verrouillé gardé', () => {
    const p = ajusterRecettes(
      { meals: [repas(0, 'midi'), repas(1, 'soir', { locked: true })] },
      1,
      libre
    );
    expect(p.meals.find((x) => x.key === '0-midi').free).toBe(true);
    expect(p.meals.find((x) => x.key === '1-soir').free).toBeFalsy();
  });

  test('plus de plats : les premiers repas libres reçoivent un plat', () => {
    const base = ajusterRecettes(plan, 0, libre);
    expect(nombreRecettes(base)).toBe(0);
    const p = ajusterRecettes(base, 3, libre);
    expect(nombreRecettes(p)).toBe(3);
    expect(p.meals.find((x) => x.key === '1-soir').free).toBe(true);
  });

  test('rien ne change : plan rendu, jamais de boucle', () => {
    expect(ajusterRecettes(plan, 4, libre)).toBe(plan);
    const fige = () => plan;
    expect(nombreRecettes(ajusterRecettes(plan, 1, fige))).toBe(4);
    expect(ajusterRecettes(null, 2, libre)).toBe(null);
  });
});

describe('sélections de recettes', () => {
  const groupeDe = (id) =>
    ({ a: 'desserts', b: 'desserts', c: 'soupes', d: 'viandes', e: 'petit-dejeuner' })[id];

  test('groupes avec photo, dans l ordre, au plus max', () => {
    const r = selectionsAccueil({ photoIds: ['a', 'b', 'c', 'd', 'e'], groupeDe, max: 2 });
    expect(r).toEqual([
      { group: 'petit-dejeuner', recipeId: 'e' },
      { group: 'desserts', recipeId: 'a' },
    ]);
  });

  test('groupe non visible ou sans photo écarté, photo qui tourne avec le jour', () => {
    const r = selectionsAccueil({
      photoIds: ['a', 'b', 'c'],
      groupeDe,
      visibles: ['desserts', 'soupes'],
      jour: 1,
    });
    expect(r).toEqual([
      { group: 'desserts', recipeId: 'b' },
      { group: 'soupes', recipeId: 'c' },
    ]);
  });

  test('aucune donnée : liste vide', () => {
    expect(selectionsAccueil({})).toEqual([]);
  });
});

describe('promotions repérées', () => {
  const offre = (price, basePrice, promo, qty = 1) => ({
    qty,
    offer: { price, product: { basePrice, promo } },
  });

  test('seulement un vrai prix promo plus bas que le prix normal', () => {
    expect(
      promosReperees({
        a: offre(2, 3, true),
        b: offre(2, 2, true),
        c: offre(2, 3, false),
        d: offre(1, 3, true, 0),
        e: null,
      })
    ).toBe(1);
    expect(promosReperees(null)).toBe(0);
  });
});

describe('modes d une boutique', () => {
  test('retrait, livraison, les deux ou rien', () => {
    expect(
      modesBoutique({ data: { serviceTypes: { clickAndCollect: true, delivery: true } } }).mode
    ).toBe('both');
    expect(modesBoutique({ serviceTypes: { clickAndCollect: true } }).mode).toBe('pickup');
    expect(modesBoutique({ serviceTypes: { delivery: true, clickAndCollect: false } }).mode).toBe(
      'delivery'
    );
    expect(modesBoutique({ serviceTypes: {} }).mode).toBe(null);
    expect(modesBoutique(null)).toEqual({ logo: '', mode: null });
    expect(modesBoutique({ profilePhoto: ' https://x/l.png ' }).logo).toBe('https://x/l.png');
  });
});

describe('code postal et prénom', () => {
  test('code postal nettoyé', () => {
    expect(codePostalPropre(' 75 011 ')).toBe('75011');
    expect(codePostalPropre('12')).toBe('');
    expect(codePostalPropre('ab!')).toBe('');
  });

  test('prénom du compte', () => {
    expect(prenomDuCompte({ prenom: ' Léa ' })).toBe('Léa');
    expect(prenomDuCompte({ firstName: 'Tom' })).toBe('Tom');
    expect(prenomDuCompte(null)).toBe('');
  });
});
