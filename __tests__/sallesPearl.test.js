// Salles et studios de l'accueil Muscu : regroupement, filtres, adresse de la boutique et recherche sur le plan.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Linking } from 'react-native';
import { SOURCES, GENRES, cheminLieux, genresPresents, kmLisible, regrouper, urlItineraire, zoneCarte } from '../lib/menus/salles';
import { trierParProximite, urlCoach } from '../lib/menus/coachs';
import SallesPearl, { lireSalles } from '../components/menus/muscu/SallesPearl';
import { getShopsByCategory } from '../services/products';

const mockAppuis = [];
jest.mock('react-native', () => {
  const R = require('react');
  const hote =
    (tag) =>
    ({ children }) =>
      R.createElement(tag, null, children);
  return {
    Platform: { OS: 'android' },
    Linking: { openURL: jest.fn(() => Promise.resolve(true)) },
    View: hote('div'),
    Text: hote('span'),
    Image: ({ source }) => R.createElement('img', { src: source.uri }),
    ScrollView: hote('div'),
    TouchableOpacity: (p) => {
      mockAppuis.push(p);
      return R.createElement('button', null, p.children);
    },
  };
});
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, ESPACE: {}, TAILLES: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../services/products', () => ({ getShopsByCategory: jest.fn() }));
jest.mock('../components/menus/usePearl', () => ({ useKnownPlace: () => ({ city: 'Paris' }) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/commun/devise', () => ({ useCurrency: () => ({}) }));
jest.mock(
  '../components/menus/muscu/SectionAccueil',
  () =>
    ({ children }) =>
      children
);
jest.mock('../components/menus/muscu/kit', () => ({ MAX_FONT: 1.3 }));
jest.mock('../components/menus/muscu/LieuxAutour', () => () => null);

const boutique = (id, sous, plus = {}) => ({
  id,
  name: `Studio ${id}`,
  refCode: `AB${id}`,
  address: '1 rue X, 75002 Paris France',
  products: [{ id: `${id}-${sous}`, subcategorySlug: sous, price: 0, image: '' }],
  ...plus,
});
const listes = (par) => SOURCES.map((x) => par[x.sous] || []);

describe('regrouper', () => {
  it('une seule carte par boutique, avec tous ses genres', () => {
    const r = regrouper(listes({ yoga: [boutique(1, 'yoga')], pilates: [boutique(1, 'pilates')] }));
    expect(r).toHaveLength(1);
    expect(r[0].genres).toEqual(['yoga', 'pilates']);
    expect(r[0].categorie).toBe('relaxation');
    expect(r[0].products).toHaveLength(2);
  });
  it('écarte les coachs déjà montrés, les autres sous-catégories et une liste illisible', () => {
    const l = listes({ yoga: [boutique(1, 'yoga'), boutique(2, 'massage')] });
    l[0] = null;
    expect(regrouper(l, [1])).toEqual([]);
  });
  it('genres présents seulement, dans l’ordre', () => {
    const r = regrouper(
      listes({
        dance_classes: [boutique(3, 'dance_classes')],
        gym_fitness: [boutique(4, 'gym_fitness')],
      })
    );
    expect(genresPresents(r)).toEqual(['salle', 'danse']);
    expect(genresPresents(null)).toEqual([]);
  });
});

it('la page de la boutique garde sa propre catégorie', () => {
  expect(urlCoach('Pain Studio', '2TDxx', 'relaxation')).toBe(
    'https://pearlstreets.com/relaxation/pain_studio_2TD'
  );
});

it('les plus proches d’abord, ordre reçu ensuite', () => {
  const l = [{ address: '1 rue A, 69001 Lyon' }, { address: '1 rue B, 75002 Paris' }];
  expect(trierParProximite(l, { city: 'Paris' })[0]).toBe(l[1]);
  expect(trierParProximite(l, null)).toEqual(l);
});

describe('lieux autour de soi, dans l’app', () => {
  it('position arrondie, sinon la ville', () => {
    expect(cheminLieux('salle', { lat: 48.856614, lng: 2.352222 })).toBe(
      '/users/sejours/lieux-sport/?genre=salle&lat=48.857&lng=2.352'
    );
    expect(cheminLieux('yoga', { ville: 'Aix en Provence' })).toContain(
      'genre=yoga&ville=Aix%20en%20Provence'
    );
  });
  it('distance lisible', () => {
    expect(kmLisible(20, 'en')).toBe('0.1');
    expect(kmLisible(1240, 'en')).toBe('1.2');
    expect(kmLisible(12600, 'en')).toBe('13');
  });
  it('carte cadrée sur les plus proches, jamais trop serrée', () => {
    const z = zoneCarte({ lat: 48, lng: 2 }, [{ lat: 48.1, lng: 2.2 }]);
    expect(z.latitude).toBeCloseTo(48.05);
    expect(z.longitudeDelta).toBeCloseTo(0.28);
    expect(zoneCarte({ lat: 48, lng: 2 }, []).latitudeDelta).toBe(0.01);
    expect(zoneCarte(null, [])).toBeNull();
  });
  it('itinéraire du téléphone', () => {
    const l = { nom: 'Gym A', lat: 48.1, lng: 2.2 };
    expect(urlItineraire(l, 'ios')).toBe('https://maps.apple.com/?daddr=48.1,2.2&q=Gym%20A');
    expect(urlItineraire(l, 'android')).toContain('destination=48.1,2.2');
  });
});

it('tous les textes existent dans les 13 langues', () => {
  const cles = [
    'titre',
    'sous',
    'sous_plan',
    'tout',
    'plan_salle',
    'plan_yoga',
    'q_salle',
    'q_yoga',
    ...'liste carte autour aucune ville panne position perle source'.split(' '),
  ];
  for (const l of 'ar de en es fr it ja nl pt ru sv th zh'.split(' ')) {
    const m = require(`../locales/${l}.json`).menus.muscu;
    for (const c of [...cles, ...GENRES.map((g) => `g_${g}`)])
      expect(m[`salles_${c}`]).toBeTruthy();
  }
});

describe('SallesPearl', () => {
  const rendre = () => {
    mockAppuis.length = 0;
    return renderToStaticMarkup(<SallesPearl t={(k) => k} />);
  };
  it('rien reçu : les deux listes restent, sans quitter l’app', async () => {
    getShopsByCategory.mockRejectedValue(new Error('hors ligne'));
    expect(await lireSalles()).toEqual([]);
    expect(rendre()).toContain('muscu.salles_sous_plan');
    expect(mockAppuis).toHaveLength(2);
    mockAppuis[0].onPress();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });
  it('cartes avec leur activité, filtres, sans prix à zéro ; un coach n’y est pas', async () => {
    getShopsByCategory.mockImplementation(
      async (c, { subcategory }) =>
        ({
          sports_coaching: [boutique(9, 'sports_coaching')],
          yoga: [boutique(1, 'yoga'), boutique(9, 'yoga')],
          dance_classes: [boutique(2, 'dance_classes')],
        })[subcategory] || []
    );
    expect((await lireSalles()).map((x) => x.id)).toEqual([1, 2]);
    const html = rendre();
    expect(html).toContain('Studio 1');
    expect(html).toContain('Studio 2');
    expect(html).not.toContain('Studio 9');
    expect(html).not.toContain('muscu.coachs_des');
    // Tout, Yoga, Danse + 2 cartes + 2 recherches
    expect(mockAppuis).toHaveLength(7);
    mockAppuis[3].onPress();
    expect(Linking.openURL).toHaveBeenLastCalledWith(
      'https://pearlstreets.com/relaxation/studio_1_AB1'
    );
  });
});
