// Contrôle de solidité du 28/12 : changement de compte, fusion des listes, réponses d'erreur du serveur,
// import de séances, fermeture des écrans.
import fs from 'fs';
import path from 'path';

const mockStore = new Map();
let mockCompteListes = null;
let mockPendantLecture = null;
const mockEmis = [];
const mockApi = {
  getTokens: jest.fn(async () => ({ access: 'jeton' })),
  saveTokens: jest.fn(),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPut: jest.fn(),
  apiDelete: jest.fn(),
  apiJsonWithStatus: jest.fn(),
  apiDeleteWithStatus: jest.fn(),
};
let mockEtatMenus = {};
let mockSeance = null;

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
  multiRemove: jest.fn(async (ks) => {
    ks.forEach((k) => mockStore.delete(k));
  }),
  multiSet: jest.fn(async (p) => {
    p.forEach(([k, v]) => mockStore.set(k, v));
  }),
  multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.get(k) || null])),
  getAllKeys: jest.fn(async () => [...mockStore.keys()]),
}));
jest.mock('react-native', () => ({
  DeviceEventEmitter: {
    emit: (...a) => mockEmis.push(a),
    addListener: () => ({ remove: () => {} }),
  },
  Platform: { OS: 'ios', select: (o) => o.ios },
}));
jest.mock('../lib/menus/storage', () => ({
  MENUS_KEY: { listes: 'MENUS_LISTES' },
  loadMuscuActive: async () => mockSeance,
  readSyncState: async () => mockEtatMenus,
  loadListes: async () => {
    if (mockPendantLecture) mockPendantLecture();
    return mockCompteListes;
  },
  updateListes: async (f) => {
    mockCompteListes = f(mockCompteListes);
    return { ok: true };
  },
}));
jest.mock('../services/api', () => mockApi);
jest.mock('../services/menusSync', () => ({
  flushMenusSync: jest.fn(async () => {}),
  resetMenusSyncSession: jest.fn(),
  requestMenusSync: jest.fn(),
}));
jest.mock('../services/config', () => ({ CONFIG: { API_URL: 'https://api.test/api/v1' } }));

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
const noms = (cle) => JSON.parse(mockStore.get(cle) || '[]').map((a) => a.name);
const poser = (cle, ...liste) =>
  mockStore.set(cle, JSON.stringify(liste.map((name, i) => ({ id: `${name}${i}`, name }))));

beforeEach(() => {
  mockStore.clear();
  mockCompteListes = null;
  mockPendantLecture = null;
  mockEtatMenus = {};
  mockEmis.length = 0;
  Object.values(mockApi).forEach((f) => f.mockReset());
  mockApi.getTokens.mockResolvedValue({ access: 'jeton' });
});

describe('un autre compte se connecte sans déconnexion', () => {
  const C = require('../lib/changementCompte');
  const { KEY_ITEMS } = require('../lib/listStore');

  test('les listes du précédent sont mises de côté, puis rendues à son retour', async () => {
    await C.preparerCompte(7);
    poser(KEY_ITEMS, 'Lait');
    poser('SG_ITEMS__l_vac', 'Tente');
    mockStore.set(
      'SG_LISTS',
      JSON.stringify([{ id: 'default' }, { id: 'l_vac', name: 'Vacances' }])
    );
    mockStore.set('MENUS_LISTES', '{}');

    expect(await C.preparerCompte(8)).toBe(true);
    for (const k of [KEY_ITEMS, 'SG_ITEMS__l_vac', 'SG_LISTS', 'MENUS_LISTES'])
      expect(mockStore.has(k)).toBe(false);
    expect(mockEmis.map((e) => e[0])).toEqual([C.EVENEMENT_CHANGEMENT_COMPTE]);

    poser(KEY_ITEMS, 'Pain');
    expect(await C.preparerCompte(7)).toBe(true);
    expect(noms(KEY_ITEMS)).toEqual(['Lait']);
    expect(noms('SG_ITEMS__l_vac')).toEqual(['Tente']);
    await C.preparerCompte(8);
    expect(noms(KEY_ITEMS)).toEqual(['Pain']);
  });

  test('même compte ou invité : rien ne bouge', async () => {
    poser(KEY_ITEMS, 'Lait');
    expect(await C.preparerCompte(7)).toBe(false); // invité qui crée son compte
    expect(await C.preparerCompte('7')).toBe(false);
    expect(noms(KEY_ITEMS)).toEqual(['Lait']);
    expect(mockEmis).toEqual([]);
  });

  test('appareil mis à jour : le propriétaire est celui de la dernière sauvegarde', async () => {
    mockEtatMenus = { owner: 7 };
    poser(KEY_ITEMS, 'Lait');
    expect(await C.preparerCompte(8)).toBe(true);
    expect(mockStore.has(KEY_ITEMS)).toBe(false);
  });

  test.each([1, 2, 3, 4, 5, 6, 7, 8, 9])(
    'app fermée à l’écriture n° %i du changement : aucune liste perdue',
    async (n) => {
      const AS = require('@react-native-async-storage/async-storage');
      await C.preparerCompte(8);
      poser(KEY_ITEMS, 'Pain');
      await C.preparerCompte(7);
      poser(KEY_ITEMS, 'Lait');
      const ecritures = ['setItem', 'removeItem', 'multiRemove', 'multiSet'];
      const vraies = ecritures.map((m) => AS[m]);
      let reste = n;
      ecritures.forEach((m, i) => {
        AS[m] = async (...a) => {
          reste -= 1;
          if (reste <= 0) throw new Error('app fermée');
          return vraies[i](...a);
        };
      });
      await C.preparerCompte(8).catch(() => {});
      ecritures.forEach((m, i) => {
        AS[m] = vraies[i];
      });
      // Relancée : l'écran écrit une liste vide là où il n'y a rien.
      if (!mockStore.has(KEY_ITEMS)) mockStore.set(KEY_ITEMS, '[]');
      await C.preparerCompte(8);
      expect(noms(KEY_ITEMS)).toEqual(['Pain']);
      await C.preparerCompte(7);
      expect(noms(KEY_ITEMS)).toEqual(['Lait']);
      expect(mockStore.has(C.KEY_BASCULE)).toBe(false);
    }
  );

  test('téléphone plein : la connexion est refusée et les listes du précédent restent en place', async () => {
    const AS = require('@react-native-async-storage/async-storage');
    const { finaliserConnexion } = require('../services/auth');
    await C.preparerCompte(7);
    poser(KEY_ITEMS, 'Lait');
    const vrai = AS.setItem;
    AS.setItem = async (k, v) => {
      if (k.startsWith(C.PREFIXE_ARCHIVE)) throw new Error('disque plein');
      return vrai(k, v);
    };
    const reponse = { status: true, access_token: 'a', refresh_token: 'b', user: { id: 8 } };
    const refus = await finaliserConnexion(reponse);
    AS.setItem = vrai;
    expect(refus).toEqual({ success: false, message: 'stockage_plein' });
    expect(mockApi.saveTokens).not.toHaveBeenCalled();
    expect(noms(KEY_ITEMS)).toEqual(['Lait']);
    expect(mockStore.get(C.KEY_PROPRIETAIRE)).toBe('7');

    const { cleMessageServeur, cleRefusInscription } = require('../screens/auth/validation');
    const [cle] = cleMessageServeur(refus.message);
    expect(cleRefusInscription(refus)[0]).toBe(cle);
    for (const l of ['fr', 'en', 'ar', 'zh'])
      expect(cle.split('.').reduce((o, k) => o[k], require(`../locales/${l}.json`))).toBeTruthy();

    // De la place est faite : la connexion passe et rien n'est mélangé.
    expect((await finaliserConnexion(reponse)).success).toBe(true);
    expect(mockApi.saveTokens).toHaveBeenCalledTimes(1);
    expect(mockStore.has(KEY_ITEMS)).toBe(false);
  });

  test('le panier et les favoris restent à leurs modules', async () => {
    const { KEY_CART_FILE } = require('../lib/constants');
    await C.preparerCompte(7);
    mockStore.set(KEY_CART_FILE, '[1]');
    await C.preparerCompte(8);
    expect(mockStore.get(KEY_CART_FILE)).toBe('[1]');
  });

  test('préparé avant les jetons dans toutes les connexions, effacé à la déconnexion', () => {
    const src = lire('services/auth.js');
    expect(src.match(/if \(!\(await comptePret\(user\.id\)\)\) return REFUS_STOCKAGE;\n\s*await saveTokens\(/g)).toHaveLength(3);
    // Le changement de mot de passe garde le même compte.
    expect(src.split('await saveTokens(').length - 1).toBe(4);
    expect(src).toContain('PREFIXE_ARCHIVE');
  });
});

describe('listes : fusion avec le compte', () => {
  const { reconcilierListes } = require('../lib/listesCompte');

  test('un article ajouté pendant la lecture du compte est gardé', async () => {
    mockStore.set(
      'SG_LISTS',
      JSON.stringify([
        { id: 'default', name: '' },
        { id: 'l_vac', name: 'Vacances' },
      ])
    );
    poser('SG_ITEMS__l_vac', 'Tente');
    await reconcilierListes();
    const compte = JSON.parse(JSON.stringify(mockCompteListes));
    // Un autre appareil a ajouté « Duvet » ; ici « Lampe » arrive pendant la lecture.
    const l = compte.listes.l_vac;
    const cle = Object.keys(l).find(
      (k) => Array.isArray(l[k]) && l[k].some((a) => a && a.name === 'Tente')
    );
    l[cle].push({ id: 'Duvet1', name: 'Duvet' });
    mockCompteListes = compte;
    let fait = false;
    mockPendantLecture = () => {
      if (fait) return;
      fait = true;
      poser('SG_ITEMS__l_vac', 'Tente', 'Lampe');
    };
    const r = await reconcilierListes();
    expect(r.ok).toBe(true);
    expect(noms('SG_ITEMS__l_vac').sort()).toEqual(['Duvet', 'Lampe', 'Tente']);
  });
});

describe("une réponse d'erreur du serveur n'est pas une réponse vide", () => {
  test('cartes enregistrées : un refus est signalé, aucune carte reste une liste vide', async () => {
    const pay = require('../services/payment');
    mockApi.apiGet.mockResolvedValueOnce({ detail: 'Trop de demandes' });
    await expect(pay.getSavedCardsApi()).rejects.toThrow('Trop de demandes');
    mockApi.apiGet.mockResolvedValueOnce({ data: [] });
    expect(await pay.getSavedCardsApi()).toEqual([]);
    mockApi.apiDeleteWithStatus.mockResolvedValueOnce({ ok: false, status: 503, data: {} });
    await expect(pay.deleteSavedCardApi(5)).rejects.toThrow();
  });

  test('Pearl One : un membre garde ses droits', async () => {
    const one = require('../services/pearlOne');
    mockApi.apiGet.mockResolvedValueOnce({ data: { is_member: true } });
    expect(await one.estPearlOne({ forcer: true })).toBe(true);
    mockApi.apiGet.mockResolvedValueOnce({ detail: 'Trop de demandes' });
    expect(await one.estPearlOne({ forcer: true })).toBe(true);
    mockApi.apiGet.mockResolvedValueOnce({ data: { is_member: false } });
    expect(await one.estPearlOne({ forcer: true })).toBe(false);
  });

  test('rayons : relus après une erreur', async () => {
    const { resolveCategoryId } = require('../services/products');
    mockApi.apiGet.mockResolvedValueOnce({ detail: 'Trop de demandes' });
    expect(await resolveCategoryId('product_purchase')).toBe(null);
    mockApi.apiGet.mockResolvedValueOnce([{ id: 4, slug: 'product_purchase' }]);
    expect(await resolveCategoryId('product_purchase')).toBe(4);
  });

  test("adresse refusée : pas d'enregistrement annoncé", () => {
    expect(lire('screens/profile/modales/ModaleAdresses.js')).toMatch(
      /const r = editionId \?[^;]+;\n[^\n]*\n\s*if \(!r \|\| r\.status !== true\) throw/
    );
  });
});

describe('import de séances (CSV)', () => {
  const { exercicePourNom } = require('../lib/menus/muscuStatsCsv');
  const id = (nom) => {
    const r = exercicePourNom(nom, new Map());
    return r && typeof r === 'object' ? r.id || r.ex : r;
  };
  test.each([
    ['Narrow Stance Squat (Barbell)', 'squat'],
    ['Narrow Stance Leg Press', 'presse'],
    ['Calf Press on Leg Press', 'mollets-debout'],
    ['Seated Calf Raise (Machine)', 'mollets-assis'],
    ['Leg Press', 'presse'],
    ['Bent Over Row (Barbell)', 'rowing-barre'],
    ['Seated Cable Row', 'tirage-horizontal'],
    ['Rowing barre', 'rowing-barre'],
  ])('%s', (nom, attendu) => expect(id(nom)).toBe(attendu));
});

describe('recherche dans une boutique', () => {
  const src = lire('components/SearchPopup.js');
  test("ni origine ni poids inventés ; ouverte sans la recherche d'avant", () => {
    expect(src).not.toContain('Origine France');
    expect(src).toMatch(
      /if \(!visible\) return;\n\s*setSelectedItems\(\{\}\);\n\s*setQuery\(initialQuery \|\| ''\)/
    );
  });
});

test('cartes : le refus du serveur, même avec une liste vide, est une erreur', async () => {
  mockApi.apiGet.mockResolvedValue({ status: false, message: 'Compte requis', data: [] });
  await expect(require('../services/payment').getSavedCardsApi()).rejects.toThrow('Compte requis');
});

describe('écrans', () => {
  test('changement de compte : la saisie proposée est relue, jamais remise à zéro', () => {
    const src = lire('screens/list/ListScreen.js');
    const bloc = src.slice(src.indexOf('addListener(EVENEMENT_CHANGEMENT_COMPTE'));
    expect(bloc.slice(0, 1800)).toContain('setHistorique(await loadHistorique())');
  });
  test('connexion sur tablette : la fenêtre affichée n’est pas remontée', () => {
    expect(lire('app/Racine.js')).toContain('if (!authVisible) authEtat.current.montree = false;');
  });
  test('mode cuisine : toute fermeture de la fin enregistre le plat, une seule fois', () => {
    const src = lire('components/menus/KitchenMode.js');
    expect(src).toMatch(/<PleinEcran onRetour=\{onFinish\}>\s*<Fin/);
    expect(src).toContain('onFermer={onFinish}');
    expect(src).toMatch(/const onFinish = async \(\) => \{\n\s*if \(enFin\.current\) return;/);
  });
  test('retour Android : ferme la feuille ouverte (Ma semaine, Découvrir)', () => {
    expect(lire('components/menus/WeekScreen.js')).toMatch(/antiGaspiOpen \|\|\n\s*budgetAsk/);
    const d = lire('components/menus/DiscoverScreen.js');
    expect(d).toMatch(/feuilleOuverte = !!\(addRecipe \|\| filtresOuverts \|\| frigoOuvert\)/);
    expect(d).toContain("addEventListener('hardwareBackPress'");
  });
  test('semaine rouverte : recalculée pour le foyer actuel', () => {
    expect(lire('components/menus/MenusContext.js')).toContain(
      'recomputeCooking(mealsForProfile(entry.meals, profileRef.current))'
    );
  });
  test('paiement : la fenêtre ne se ferme pas pendant un débit', () => {
    expect(lire('components/CardPaymentModal.js')).toContain(
      'if (!occupeRef.current && onCancel) onCancel();'
    );
  });
  test('session expirée : la connexion attend la fermeture des fenêtres du compte', () => {
    expect(lire('app/Racine.js')).toContain('ouvrirAuth(false, true)');
    expect(lire('screens/profile/ProfileScreen.js')).toMatch(
      /setErreurProfil\(false\); fermerFeuille\(\);/
    );
  });
  test('liste : rien à enregistrer avant la lecture, reprise réservée à la liste principale', () => {
    const src = lire('screens/list/ListScreen.js');
    expect(src).toContain(
      'activeListIdRef.current === DEFAULT_LIST_ID ? synchroRef.current() : reprendreMaListe()'
    );
    expect(src).toContain('EVENEMENT_CHANGEMENT_COMPTE');
  });
});

describe('séance de sport remise à plus tard', () => {
  const seance = {
    id: 's1',
    date: '2026-12-28',
    startedAt: Date.now() - 60000,
    exercises: [{ exId: 'developpe-couche', sets: [{ kg: 20, reps: 8 }] }],
  };
  const lancement = async () => {
    const R = require('../lib/menus/muscuResume');
    R._resetMuscuResumeForTests();
    return R.muscuResumeAtLaunch();
  };
  test('ne se rouvre pas d’elle-même, sauf après une fermeture subite', async () => {
    const R = require('../lib/menus/muscuResume');
    mockSeance = seance;
    expect(await lancement()).toBe(true);
    await R.noterPlusTard('s1');
    expect(await lancement()).toBe(false);
    await R.oublierPlusTard();
    expect(await lancement()).toBe(true);
  });
  test('l’écran de séance note le choix et l’oublie à la réouverture', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    expect(src).toMatch(/quitterPlusTard = \(\) => \{\s*if \(!personneId\) noterPlusTard\(active && active\.id\)/);
    expect(src).toMatch(/if \(!personneId\) oublierPlusTard\(\)/);
  });
});
