// Adaptateurs des modules natifs de la 1.0.18 (lib/natif/*) : module présent, absent (ancien binaire,
// code parti en OTA par erreur : tout reste sans effet), et logique pure associée.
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

const absent = (nom) =>
  jest.doMock(nom, () => {
    throw new Error('module natif absent');
  });

beforeEach(() => {
  mockStore.clear();
  jest.resetModules();
});

const attendre = () => new Promise((r) => setTimeout(r, 0));

describe('haptique', () => {
  const hapticsSimule = () => ({
    impactAsync: jest.fn(async () => {}),
    notificationAsync: jest.fn(async () => {}),
    selectionAsync: jest.fn(async () => {}),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
    NotificationFeedbackType: { Success: 'success' },
  });

  test('module présent : léger, succès, sélection', async () => {
    const H = hapticsSimule();
    jest.doMock('expo-haptics', () => H);
    const h = require('../lib/natif/haptique');
    await attendre();
    expect(h.haptiqueDisponible()).toBe(true);
    h.leger();
    h.succes();
    h.selection();
    expect(H.impactAsync).toHaveBeenCalledWith('light');
    expect(H.notificationAsync).toHaveBeenCalledWith('success');
    expect(H.selectionAsync).toHaveBeenCalledTimes(1);
  });

  test('module absent : aucun appel ne plante', async () => {
    absent('expo-haptics');
    const h = require('../lib/natif/haptique');
    await attendre();
    expect(h.haptiqueDisponible()).toBe(false);
    expect(() => {
      h.leger();
      h.succes();
      h.selection();
    }).not.toThrow();
  });

  test('réglage Vibrations : activé par défaut, coupé puis mémorisé', async () => {
    const H = hapticsSimule();
    jest.doMock('expo-haptics', () => H);
    let h = require('../lib/natif/haptique');
    await attendre();
    expect(h.vibrationsActives()).toBe(true);
    const vu = [];
    const fin = h.surVibrations((v) => vu.push(v));
    await h.definirVibrations(false);
    fin();
    expect(vu).toEqual([false]);
    h.leger();
    expect(H.impactAsync).not.toHaveBeenCalled();
    expect(mockStore.get(h.CLE_VIBRATIONS)).toBe('0');
    // Relancement de l'app : le réglage est relu.
    jest.resetModules();
    jest.doMock('expo-haptics', () => H);
    h = require('../lib/natif/haptique');
    await attendre();
    expect(h.vibrationsActives()).toBe(false);
  });

  test('erreur du module natif avalée', async () => {
    jest.doMock('expo-haptics', () => ({
      impactAsync: jest.fn(() => {
        throw new Error('x');
      }),
      notificationAsync: jest.fn(async () => {
        throw new Error('y');
      }),
    }));
    const h = require('../lib/natif/haptique');
    await attendre();
    expect(() => {
      h.leger();
      h.succes();
      h.selection();
    }).not.toThrow();
    await attendre();
  });
});

describe('réseau', () => {
  test('lecture d\'un état : seul un « non » clair vaut hors connexion', () => {
    const { estConnecte } = require('../lib/natif/reseau');
    expect(estConnecte({ isConnected: true, isInternetReachable: true })).toBe(true);
    expect(estConnecte({ isConnected: true, isInternetReachable: null })).toBe(true);
    expect(estConnecte({ isConnected: false })).toBe(false);
    expect(estConnecte({ isConnected: true, isInternetReachable: false })).toBe(false);
    expect(estConnecte(null)).toBe(true);
  });

  test('module présent : écoute sans doublon, désabonnement', async () => {
    let ecouteur = null;
    const fin = jest.fn();
    jest.doMock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: {
        addEventListener: jest.fn((f) => {
          ecouteur = f;
          return fin;
        }),
        fetch: jest.fn(async () => ({ isConnected: false })),
      },
    }));
    const r = require('../lib/natif/reseau');
    expect(r.reseauDisponible()).toBe(true);
    expect(await r.lireConnexion()).toBe(false);
    const vu = [];
    const stop = r.ecouterReseau((c) => vu.push(c));
    ecouteur({ isConnected: false });
    ecouteur({ isConnected: false });
    ecouteur({ isConnected: true, isInternetReachable: true });
    expect(vu).toEqual([false, true]);
    expect(r.connecteMaintenant()).toBe(true);
    stop();
    expect(fin).toHaveBeenCalled();
  });

  test('module absent : toujours connecté, aucune écoute', async () => {
    absent('@react-native-community/netinfo');
    const r = require('../lib/natif/reseau');
    expect(r.reseauDisponible()).toBe(false);
    expect(await r.lireConnexion()).toBe(true);
    const f = jest.fn();
    const stop = r.ecouterReseau(f);
    expect(() => stop()).not.toThrow();
    expect(f).not.toHaveBeenCalled();
  });
});

describe('image', () => {
  test('module présent ou absent', () => {
    const Img = () => null;
    jest.doMock('expo-image', () => ({ Image: Img }));
    expect(require('../lib/natif/image').ExpoImage).toBe(Img);
    jest.resetModules();
    absent('expo-image');
    const m = require('../lib/natif/image');
    expect(m.ExpoImage).toBeNull();
    expect(m.imageCacheDisponible()).toBe(false);
  });

  test('ImageCache : cache mémoire et disque, fondu 150 ms, adresses web seulement', () => {
    jest.doMock('expo-image', () => ({ Image: () => null }));
    jest.doMock('react-native', () => ({ Image: () => null }));
    const I = require('../components/ui/ImageCache');
    expect(I.cacheDisponible()).toBe(true);
    expect(I.estSourceDistante({ uri: 'https://x.fr/a.webp' })).toBe(true);
    expect(I.estSourceDistante({ uri: 'file:///photo.jpg' })).toBe(false);
    expect(I.estSourceDistante(12)).toBe(false);
    expect(I.estSourceDistante(null)).toBe(false);
    const p = I.proprietesExpoImage({ source: { uri: 'https://x' }, resizeMode: 'contain', style: { a: 1 } });
    expect(p).toMatchObject({ cachePolicy: 'memory-disk', transition: 150, contentFit: 'contain', style: { a: 1 } });
    expect(p.resizeMode).toBeUndefined();
    expect(I.proprietesExpoImage({ source: {} }).contentFit).toBe('cover');
  });

  test('ancien emplacement components/commun/ImageCache : même composant', () => {
    jest.doMock('expo-image', () => ({ Image: () => null }));
    jest.doMock('react-native', () => ({ Image: () => null }));
    expect(require('../components/commun/ImageCache').default).toBe(
      require('../components/ui/ImageCache').default
    );
  });
});

describe('avis (adaptateur)', () => {
  test('module présent', async () => {
    const S = { isAvailableAsync: jest.fn(async () => true), requestReview: jest.fn(async () => {}) };
    jest.doMock('expo-store-review', () => S);
    const a = require('../lib/natif/avis');
    expect(a.avisDisponible()).toBe(true);
    expect(await a.avisPossible()).toBe(true);
    expect(await a.demanderAvisSysteme()).toBe(true);
    expect(S.requestReview).toHaveBeenCalledTimes(1);
  });

  test('module absent ou en erreur : false, jamais d\'exception', async () => {
    absent('expo-store-review');
    let a = require('../lib/natif/avis');
    expect(a.avisDisponible()).toBe(false);
    expect(await a.avisPossible()).toBe(false);
    expect(await a.demanderAvisSysteme()).toBe(false);
    jest.resetModules();
    jest.doMock('expo-store-review', () => ({
      isAvailableAsync: jest.fn(async () => {
        throw new Error('x');
      }),
      requestReview: jest.fn(async () => {
        throw new Error('y');
      }),
    }));
    a = require('../lib/natif/avis');
    expect(await a.avisPossible()).toBe(false);
    expect(await a.demanderAvisSysteme()).toBe(false);
  });
});
