// Écran Boutiques : horaires, distance, zone de livraison, tri, filtre et recherche (logique pure).
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));

const { apiGet } = require('../services/api');
const { champsOuverture, getShopsInfos } = require('../services/shops');
const {
  loadInfosBoutiques,
  hydrateInfosBoutiques,
  peekInfosBoutiques,
  etatDeLaSemaine,
  ajouterInfos,
  distanceKm,
  formatDistance,
  horsZone,
  heureCourte,
  etatOuverture,
  boutiquesPourRecherche,
  trierBoutiques,
  resetShopsCache,
} = require('../lib/shopsCache');

beforeEach(() => {
  apiGet.mockReset();
  resetShopsCache();
});

describe('champsOuverture', () => {
  test('lit les champs du contrat, sur le pro ou sa société', () => {
    expect(champsOuverture({ is_open_now: true, closes_at: '19:00' }, { opens_at: null, latitude: 48.85, longitude: '2.35', delivery_radius_km: 5 })).toEqual({
      isOpenNow: true,
      opensAt: null,
      closesAt: '19:00',
      latitude: 48.85,
      longitude: 2.35,
      deliveryRadiusKm: 5,
    });
  });
  test('ancien serveur ou valeurs illisibles : tout à null, sans plantage', () => {
    const vide = { isOpenNow: null, opensAt: null, closesAt: null, latitude: null, longitude: null, deliveryRadiusKm: null };
    expect(champsOuverture({}, {})).toEqual(vide);
    expect(champsOuverture(null, undefined)).toEqual(vide);
    expect(champsOuverture({ is_open_now: 'oui', opens_at: '25:00', latitude: 0, longitude: 0, delivery_radius_km: 0 }, {})).toEqual(vide);
    expect(champsOuverture({ latitude: 120, longitude: 2 }, {})).toEqual(vide);
  });
});

describe('getShopsInfos / loadInfosBoutiques', () => {
  test('lit la route publique et ne garde que les boutiques avec une info', async () => {
    apiGet.mockResolvedValueOnce({
      status: true,
      data: [
        { id: 10, is_open_now: false, opens_at: '09:00' },
        { id: 11 },
        { id: 12, latitude: 48.8, longitude: 2.3 },
        { id: 10, is_open_now: true },
      ],
    });
    const r = await getShopsInfos();
    expect(r.map((x) => x.id)).toEqual([10, 12]);
    expect(r[0]).toMatchObject({ isOpenNow: false, opensAt: '09:00' });
    expect(apiGet).toHaveBeenCalledTimes(1);
    expect(apiGet.mock.calls[0][0]).toBe('/users/list-shops-infos/');
  });
  test('refus du serveur (403) ou erreur : Map vide, jamais d’erreur', async () => {
    apiGet.mockResolvedValueOnce({ detail: 'forbidden' });
    expect((await loadInfosBoutiques()).size).toBe(0);
    apiGet.mockRejectedValueOnce(new Error('réseau'));
    expect((await loadInfosBoutiques()).size).toBe(0);
  });
  test('réponse gardée en mémoire', async () => {
    apiGet.mockResolvedValueOnce({ status: true, data: [{ id: 10, is_open_now: true }] });
    const a = await loadInfosBoutiques();
    const b = await loadInfosBoutiques();
    expect(a.get('10').isOpenNow).toBe(true);
    expect(b).toEqual(a); // copie remise à l’heure actuelle, sans nouvel appel
    expect(apiGet).toHaveBeenCalledTimes(1);
  });
});

describe('ajouterInfos', () => {
  test('ajoute par id, rend le même tableau sans info', () => {
    const base = [{ id: 10, name: 'A' }, { id: 11, name: 'B' }];
    expect(ajouterInfos(base, null)).toBe(base);
    expect(ajouterInfos(base, new Map())).toBe(base);
    expect(ajouterInfos(base, new Map([['99', { isOpenNow: true }]]))).toBe(base);
    const out = ajouterInfos(base, new Map([['10', { id: 10, isOpenNow: true, closesAt: '19:00', latitude: null }]]));
    expect(out).not.toBe(base);
    expect(out[0]).toEqual({ id: 10, name: 'A', isOpenNow: true, closesAt: '19:00' });
    expect(out[1]).toBe(base[1]);
    expect(base[0].isOpenNow).toBeUndefined();
  });
});

describe('distance et zone', () => {
  const paris = { latitude: 48.8566, longitude: 2.3522 };
  test('distanceKm : Paris Versailles ≈ 17 km, null sans coordonnées', () => {
    const d = distanceKm(paris, { latitude: 48.8049, longitude: 2.1204 });
    expect(d).toBeGreaterThan(16);
    expect(d).toBeLessThan(18.5);
    expect(distanceKm(paris, { latitude: null, longitude: 2 })).toBeNull();
    expect(distanceKm(null, paris)).toBeNull();
  });
  test('formatDistance selon la langue', () => {
    expect(formatDistance(1.234, 'fr')).toEqual({ unite: 'km', valeur: '1,2' });
    expect(formatDistance(1.234, 'en')).toEqual({ unite: 'km', valeur: '1.2' });
    expect(formatDistance(0.853, 'fr')).toEqual({ unite: 'm', valeur: '850' });
    expect(formatDistance(0.001, 'fr')).toEqual({ unite: 'm', valeur: '10' });
    expect(formatDistance(23.6, 'fr')).toEqual({ unite: 'km', valeur: '24' });
    expect(formatDistance(null)).toBeNull();
    expect(formatDistance(NaN)).toBeNull();
  });
  test('horsZone seulement si le rayon est connu et dépassé', () => {
    expect(horsZone({ deliveryRadiusKm: 5 }, 6)).toBe(true);
    expect(horsZone({ deliveryRadiusKm: 5 }, 4)).toBe(false);
    expect(horsZone({ deliveryRadiusKm: null }, 60)).toBe(false);
    expect(horsZone({}, 60)).toBe(false);
    expect(horsZone({ deliveryRadiusKm: 5 }, null)).toBe(false);
  });
});

describe('ouverture', () => {
  test('heureCourte', () => {
    expect(heureCourte('09:00')).toBe('9:00');
    expect(heureCourte('19:30')).toBe('19:30');
    expect(heureCourte(null)).toBeNull();
    expect(heureCourte('midi')).toBeNull();
  });
  test('etatOuverture : heure de fermeture si ouvert, d’ouverture si fermé, null si inconnu', () => {
    expect(etatOuverture({ isOpenNow: true, closesAt: '19:00', opensAt: '09:00' })).toEqual({ ouvert: true, minuit: false, heure: '19:00' });
    expect(etatOuverture({ isOpenNow: true, closesAt: '23:59' })).toEqual({ ouvert: true, minuit: true, heure: '23:59' });
    expect(etatOuverture({ isOpenNow: true, closesAt: '00:00' }).minuit).toBe(true);
    expect(etatOuverture({ isOpenNow: false, opensAt: '09:00' })).toEqual({ ouvert: false, minuit: false, heure: '9:00' });
    expect(etatOuverture({ isOpenNow: false })).toEqual({ ouvert: false, minuit: false, heure: null });
    expect(etatOuverture({ isOpenNow: null })).toBeNull();
    expect(etatOuverture({})).toBeNull();
  });
});

describe('boutiquesPourRecherche', () => {
  const shops = [
    { id: 1, name: 'Épicerie Coreewa', address: 'Paris 5e', products: [{ id: 1, name: 'Riz basmati 1 kg' }] },
    { id: 2, name: 'Primeur', address: 'Lyon', products: [{ id: 2, name: 'Tomates cerises' }] },
    { id: 3, name: 'Bazar', address: '', products: [{ id: 3, name: 'Câble USB' }] },
  ];
  test('nom, adresse ou produit, sans accent ni casse', () => {
    expect(boutiquesPourRecherche(shops, 'epicerie').map((s) => s.id)).toEqual([1]);
    expect(boutiquesPourRecherche(shops, 'lyon').map((s) => s.id)).toEqual([2]);
    expect(boutiquesPourRecherche(shops, 'tomate').map((s) => s.id)).toEqual([2]);
    expect(boutiquesPourRecherche(shops, '  ')).toBe(shops);
  });
  test('résultats serveur sans rapport écartés', () => {
    expect(boutiquesPourRecherche(shops, 'chocolat')).toEqual([]);
  });
});

describe('trierBoutiques', () => {
  const pos = { latitude: 48.8566, longitude: 2.3522 };
  const shops = [
    { id: 'loin', name: 'Loin', latitude: 48.8049, longitude: 2.1204, isOpenNow: true },
    { id: 'sans', name: 'Sans position', isOpenNow: false },
    { id: 'pres', name: 'Près', latitude: 48.857, longitude: 2.353 },
    { id: 'fav', name: 'Favori', latitude: 48.9, longitude: 2.5, isOpenNow: true },
  ];
  const fav = (b) => b.name === 'Favori';
  test('favoris en tête, ordre d’origine sans position', () => {
    expect(trierBoutiques(shops, { estFavori: fav }).map((l) => l.boutique.id)).toEqual(['fav', 'loin', 'sans', 'pres']);
  });
  test('position connue : favoris puis plus proches, sans position à la fin', () => {
    const r = trierBoutiques(shops, { estFavori: fav, position: pos });
    expect(r.map((l) => l.boutique.id)).toEqual(['fav', 'pres', 'loin', 'sans']);
    expect(r[1].km).toBeLessThan(0.2);
    expect(r[3].km).toBeNull();
  });
  test('ouvert maintenant : seulement isOpenNow === true', () => {
    expect(trierBoutiques(shops, { ouvertSeul: true }).map((l) => l.boutique.id)).toEqual(['loin', 'fav']);
  });
});

describe('horaires de la semaine calculés sur le téléphone', () => {
  // Lundi 9 h à 19 h, mardi 20 h à 2 h (nuit), samedi 10 h à 12 h puis 14 h à 18 h ; Paris l'hiver (UTC+1).
  const semaine = [[[540, 1140]], [[1200, 1560]], [], [], [], [[600, 720], [840, 1080]], []];
  const x = { semaine, decalageMin: 60 };
  const a = (iso) => etatDeLaSemaine(x, new Date(iso));

  test('ouvert, fermé, pause, plage de nuit et prochaine ouverture', () => {
    expect(a('2026-12-21T09:00:00Z')).toEqual({ isOpenNow: true, opensAt: null, closesAt: '19:00' });
    expect(a('2026-12-21T07:00:00Z')).toEqual({ isOpenNow: false, opensAt: '09:00', closesAt: null });
    expect(a('2026-12-21T18:00:00Z')).toEqual({ isOpenNow: false, opensAt: '20:00', closesAt: null });
    expect(a('2026-12-23T00:30:00Z')).toEqual({ isOpenNow: true, opensAt: null, closesAt: '02:00' });
    expect(a('2026-12-23T01:00:00Z')).toEqual({ isOpenNow: false, opensAt: '10:00', closesAt: null });
    expect(a('2026-12-26T12:00:00Z')).toEqual({ isOpenNow: false, opensAt: '14:00', closesAt: null });
    expect(a('2026-12-27T12:00:00Z')).toEqual({ isOpenNow: false, opensAt: '09:00', closesAt: null });
  });
  test('sans plages : null', () => {
    expect(etatDeLaSemaine({}, new Date())).toBeNull();
    expect(etatDeLaSemaine({ semaine, decalageMin: null }, new Date())).toBeNull();
  });
  test('serveur : plages lues, illisibles écartées ; mémoire remise à l’heure', async () => {
    apiGet.mockResolvedValueOnce({
      status: true,
      data: [
        { id: 1, is_open_now: true, closes_at: '19:00', semaine, decalage_min: 60 },
        { id: 2, is_open_now: true, closes_at: '19:00', semaine: [[1]], decalage_min: 60 },
      ],
    });
    expect(peekInfosBoutiques()).toBeNull();
    const map = await loadInfosBoutiques();
    expect([...map.values()].map((v) => !!v.semaine)).toEqual([true, false]);
    const plusTard = [...peekInfosBoutiques(new Date('2026-12-21T07:00:00Z')).values()];
    expect(plusTard[0]).toMatchObject({ isOpenNow: false, opensAt: '09:00' });
    expect(plusTard[1]).toMatchObject({ isOpenNow: true, closesAt: '19:00' });
  });
  test('réponse en mémoire rendue à l’heure actuelle, jamais l’état reçu avant la fermeture', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-21T17:58:00Z') });
    try {
      apiGet.mockResolvedValueOnce({ status: true, data: [{ id: 1, is_open_now: true, closes_at: '19:00', semaine, decalage_min: 60 }] });
      expect([...(await loadInfosBoutiques()).values()][0].isOpenNow).toBe(true);
      jest.setSystemTime(new Date('2026-12-21T18:01:00Z'));
      expect([...(await loadInfosBoutiques()).values()][0]).toMatchObject({ isOpenNow: false, opensAt: '20:00' });
      expect(apiGet).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
  test('changement d’heure depuis l’enregistrement : plages écartées', async () => {
    const AS = require('@react-native-async-storage/async-storage');
    const quand = new Date('2027-03-29T16:30:00Z');
    AS.getItem.mockResolvedValueOnce(JSON.stringify({ jour: '2027-03-27', utc: quand.getTimezoneOffset() + 60, liste: [{ id: 1, isOpenNow: true, closesAt: '18:00', semaine, decalageMin: 60 }] }));
    const [v] = [...(await hydrateInfosBoutiques(quand)).values()];
    expect(v.isOpenNow).toBeNull();
    expect(v.semaine).toBeUndefined();
  });
  test('gardés d’un autre jour : horaires affichés quand même, sans réseau', async () => {
    const AS = require('@react-native-async-storage/async-storage');
    apiGet.mockResolvedValueOnce({ status: true, data: [{ id: 1, is_open_now: true, closes_at: '19:00', semaine, decalage_min: 60 }] });
    await loadInfosBoutiques();
    const ecrit = AS.setItem.mock.calls[AS.setItem.mock.calls.length - 1][1];
    resetShopsCache();
    AS.getItem.mockResolvedValueOnce(ecrit);
    const map = await hydrateInfosBoutiques(new Date('2027-01-02T12:30:00Z'));
    expect([...map.values()][0]).toMatchObject({ isOpenNow: false, opensAt: '14:00' });
    expect(peekInfosBoutiques()).not.toBeNull();
  });
});
