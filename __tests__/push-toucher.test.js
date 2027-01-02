// Toucher d'une notification de commande (services/pushToucher.js) : lecture
// des données selon la plateforme, rappels et mode cuisine ignorés,
// dédoublonnage, destination en attente, recherche de la commande locale.

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
}));

const mockEcoutes = new Map();
const mockRN = {
  Platform: { OS: 'android' },
  DeviceEventEmitter: {
    addListener: jest.fn((nom, fn) => {
      if (!mockEcoutes.has(nom)) mockEcoutes.set(nom, new Set());
      mockEcoutes.get(nom).add(fn);
      return { remove: () => mockEcoutes.get(nom).delete(fn) };
    }),
    emit: jest.fn((nom, ...args) => {
      (mockEcoutes.get(nom) || new Set()).forEach((fn) => fn(...args));
    }),
  },
};
jest.mock('react-native', () => mockRN);

let mockReponse;
let mockLast = null;
const mockNotif = {
  DEFAULT_ACTION_IDENTIFIER: 'defaut',
  addNotificationResponseReceivedListener: jest.fn((fn) => {
    mockReponse = fn;
    return { remove: jest.fn() };
  }),
  getLastNotificationResponseAsync: jest.fn(async () => mockLast),
  clearLastNotificationResponseAsync: jest.fn(async () => null),
};
jest.mock('expo-notifications', () => mockNotif);

const toucher = require('../services/pushToucher');

const reponse = (requete, action = 'defaut') => ({
  actionIdentifier: action,
  notification: { date: 1, request: { identifier: 'id-1', ...requete } },
});
const donnees = (extra = {}) => ({
  app: 'liste',
  route: 'commande',
  msg_key: 'user_order_accepted',
  order_id: '77',
  external_order_id: 'ORD-77',
  client_order_id: '',
  notification_id: '501',
  ...extra,
});
const flush = () => new Promise((r) => setTimeout(r, 0));

let navPret;
const navRef = { isReady: () => navPret, navigate: jest.fn() };

beforeEach(async () => {
  mockStore.clear();
  mockEcoutes.clear();
  mockLast = null;
  jest.clearAllMocks();
  toucher._resetPushToucherForTests();
  await flush();
  navPret = true;
  toucher.brancherNavigation(navRef);
  toucher.definirConnexion(true);
});

const ouvertures = () =>
  mockRN.DeviceEventEmitter.emit.mock.calls.filter((c) => c[0] === toucher.EVENEMENT_OUVRIR);

describe('lecture des données', () => {
  test('content.data', () => {
    expect(toucher.donneesPushListe({ content: { data: donnees() } }).order_id).toBe('77');
  });
  test('iOS : trigger.payload quand content.data est vide', () => {
    const d = toucher.donneesPushListe({
      content: { data: {} },
      trigger: { payload: donnees({ order_id: '8' }) },
    });
    expect(d.order_id).toBe('8');
  });
  test('content.data réduit sans app : trigger.payload repris', () => {
    const d = toucher.donneesPushListe({
      content: { data: { order_id: '8' } },
      trigger: { payload: donnees({ order_id: '8' }) },
    });
    expect(d.app).toBe('liste');
  });
  test('Android : trigger.remoteMessage.data', () => {
    const d = toucher.donneesPushListe({
      content: { data: null },
      trigger: { remoteMessage: { data: donnees({ order_id: '9' }) } },
    });
    expect(d.order_id).toBe('9');
  });
  test('rappels des menus, mode cuisine et autre app : ignorés', () => {
    expect(
      toucher.donneesPushListe({ content: { data: { source: 'menus', app: 'liste' } } })
    ).toBeNull();
    expect(
      toucher.donneesPushListe({ content: { data: { cuisine: true, app: 'liste' } } })
    ).toBeNull();
    expect(toucher.donneesPushListe({ content: { data: { route: 'OrderDetail/3' } } })).toBeNull();
    expect(toucher.donneesPushListe(null)).toBeNull();
  });
});

describe('toucher', () => {
  test('abonné au chargement : écouteur et dernière réponse', () => {
    expect(mockNotif.addNotificationResponseReceivedListener).toHaveBeenCalled();
    expect(mockNotif.getLastNotificationResponseAsync).toHaveBeenCalled();
  });

  test('ouvre le Panier, range la commande et l oublie système', async () => {
    await mockReponse(reponse({ content: { data: donnees() } }));
    expect(navRef.navigate).toHaveBeenCalledWith('cart');
    expect(ouvertures()).toHaveLength(1);
    expect(mockNotif.clearLastNotificationResponseAsync).toHaveBeenCalled();
    expect(toucher.prendreCommandeAOuvrir()).toEqual({
      route: 'commande',
      client_order_id: '',
      external_order_id: 'ORD-77',
    });
    expect(toucher.prendreCommandeAOuvrir()).toBeNull();
  });

  test('rappel touché : rien, la dernière réponse du système est gardée', async () => {
    await mockReponse(reponse({ content: { data: { source: 'menus', kind: 'plan' } } }));
    expect(navRef.navigate).not.toHaveBeenCalled();
    expect(mockNotif.clearLastNotificationResponseAsync).not.toHaveBeenCalled();
  });

  test('action autre que le toucher simple : ignorée', async () => {
    await mockReponse(reponse({ content: { data: donnees() } }, 'autre'));
    expect(navRef.navigate).not.toHaveBeenCalled();
  });

  test('même toucher deux fois en moins de 5 min : une ouverture, même après rechargement', async () => {
    await mockReponse(reponse({ content: { data: donnees() } }));
    await mockReponse(reponse({ content: { data: donnees() } }));
    expect(navRef.navigate).toHaveBeenCalledTimes(1);
    // Rechargement du JS : la mémoire est vide, le stockage se souvient.
    toucher._resetPushToucherForTests();
    toucher.brancherNavigation(navRef);
    toucher.definirConnexion(true);
    await mockReponse(reponse({ content: { data: donnees() } }));
    expect(navRef.navigate).toHaveBeenCalledTimes(1);
  });

  test('après 5 min, le même toucher est de nouveau traité', async () => {
    mockStore.set(
      toucher.CLE_DERNIER_TAP,
      JSON.stringify({ cle: '501', at: Date.now() - toucher.DUREE_DERNIER_TAP - 1 })
    );
    await mockReponse(reponse({ content: { data: donnees() } }));
    expect(navRef.navigate).toHaveBeenCalledTimes(1);
  });

  test('attente tant que la navigation n est pas prête ou la session pas chargée', async () => {
    navPret = false;
    toucher.definirConnexion(false);
    await mockReponse(reponse({ content: { data: donnees() } }));
    expect(navRef.navigate).not.toHaveBeenCalled();
    navPret = true;
    toucher.consommerDestination();
    expect(navRef.navigate).not.toHaveBeenCalled();
    toucher.definirConnexion(true);
    toucher.consommerDestination();
    expect(navRef.navigate).toHaveBeenCalledTimes(1);
    toucher.consommerDestination();
    expect(navRef.navigate).toHaveBeenCalledTimes(1);
  });

  test('destination expirée après 120 s', async () => {
    navPret = false;
    const maintenant = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(maintenant);
    await mockReponse(reponse({ content: { data: donnees() } }));
    spy.mockReturnValue(maintenant + toucher.DUREE_DESTINATION + 1);
    navPret = true;
    toucher.consommerDestination();
    spy.mockRestore();
    expect(navRef.navigate).not.toHaveBeenCalled();
  });

  test('USER_DATA_CLEARED : destination oubliée', async () => {
    navPret = false;
    await mockReponse(reponse({ content: { data: donnees() } }));
    mockRN.DeviceEventEmitter.emit('USER_DATA_CLEARED');
    navPret = true;
    toucher.consommerDestination();
    expect(navRef.navigate).not.toHaveBeenCalled();
  });

  test('route inconnue : le Panier seul', async () => {
    await mockReponse(reponse({ content: { data: donnees({ route: 'ailleurs' }) } }));
    expect(navRef.navigate).toHaveBeenCalledWith('cart');
    expect(ouvertures()).toHaveLength(0);
    expect(toucher.prendreCommandeAOuvrir()).toBeNull();
  });

  test('lancement à froid : dernière réponse ouverte une fois la session chargée', async () => {
    mockLast = reponse({ content: { data: donnees({ notification_id: '900' }) } });
    toucher._resetPushToucherForTests();
    await flush();
    await flush();
    toucher.brancherNavigation(navRef);
    toucher.definirConnexion(true);
    toucher.consommerDestination();
    expect(navRef.navigate).toHaveBeenCalledWith('cart');
  });
});

describe('article confié dans une liste reçue', () => {
  const confie = (extra = {}) =>
    reponse({ content: { data: { app: 'liste', type: 'list_item_assigned', screen: 'liste', list_owner_id: '42', ...extra } } });
  const evenements = () =>
    mockRN.DeviceEventEmitter.emit.mock.calls.filter((c) => c[0] === toucher.EVENEMENT_LISTE_CONFIEE);

  test('Ma Liste ouverte, propriétaire gardé jusqu à la lecture des listes', async () => {
    await toucher.traiterReponse(confie());
    expect(evenements()).toHaveLength(1);
    expect(navRef.navigate).toHaveBeenCalled();
    expect(JSON.stringify(navRef.navigate.mock.calls)).toContain('myList');
    expect(toucher.listeConfieeAOuvrir()).toBe('42');
    expect(toucher.listeConfieeAOuvrir()).toBe('42');
    toucher.oublierListeConfiee();
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
  });

  test('liste nommée visée gardée avec son propriétaire, vide sans list_id', async () => {
    await toucher.traiterReponse(confie({ type: 'list_item_added', list_id: 'bbq' }));
    expect([toucher.listeConfieeAOuvrir(), toucher.listeNommeeAOuvrir()]).toEqual(['42', 'bbq']);
    toucher.oublierListeConfiee();
    expect(toucher.listeNommeeAOuvrir()).toBe('');
  });

  test('sans propriétaire ou autre notification : rien à ouvrir', async () => {
    await toucher.traiterReponse(confie({ list_owner_id: undefined }));
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
    expect(evenements()).toHaveLength(0);
  });

  test('oubliée après 120 s et à la déconnexion', async () => {
    await toucher.traiterReponse(confie());
    const maintenant = Date.now();
    const horloge = jest.spyOn(Date, 'now').mockReturnValue(maintenant + 121000);
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
    horloge.mockRestore();
    await toucher.traiterReponse(
      { ...confie(), notification: { ...confie().notification, request: { ...confie().notification.request, identifier: 'id-2' } } },
    );
    expect(toucher.listeConfieeAOuvrir()).toBe('42');
    mockRN.DeviceEventEmitter.emit('USER_DATA_CLEARED');
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
  });
});

describe('recherche de la commande locale', () => {
  const historique = [
    { id: 'local-1', marketplaceOrderIds: ['ORD-1', 'ORD-2'] },
    { id: 'local-2', marketplaceOrderIds: [42] },
  ];
  beforeEach(() => {
    mockStore.set('KEY_ORDER_HISTORY', JSON.stringify(historique));
  });

  test('client_order_id d abord', async () => {
    expect(
      (await toucher.trouverCommande({ client_order_id: 'local-2', external_order_id: 'ORD-1' })).id
    ).toBe('local-2');
  });
  test('sinon external_order_id dans marketplaceOrderIds', async () => {
    expect(
      (await toucher.trouverCommande({ client_order_id: '', external_order_id: 'ORD-2' })).id
    ).toBe('local-1');
    expect(
      (await toucher.trouverCommande({ client_order_id: 'inconnu', external_order_id: '42' })).id
    ).toBe('local-2');
  });
  test('introuvable ou historique illisible : null', async () => {
    expect(
      await toucher.trouverCommande({ client_order_id: 'x', external_order_id: 'y' })
    ).toBeNull();
    mockStore.set('KEY_ORDER_HISTORY', '{pas du json');
    expect(await toucher.trouverCommande({ external_order_id: 'ORD-1' })).toBeNull();
  });
});

describe('liens profonds', () => {
  // Segment de Menus renvoyé 500 ms plus tard : minuteries simulées, vidées à la fin de chaque test.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });
  const segments = () =>
    mockRN.DeviceEventEmitter.emit.mock.calls.filter((c) => c[0] === 'MENUS_OUVRIR_SEGMENT');

  test('liste et séance : sans session, onglet et segment Muscu', () => {
    toucher.definirConnexion(false);
    expect(toucher.ouvrirLien({ type: 'liste' })).toBe(true);
    expect(navRef.navigate).toHaveBeenCalledWith('myList');
    toucher.ouvrirLien({ type: 'seance' });
    expect(navRef.navigate).toHaveBeenCalledWith('menus');
    expect(segments()[0][1]).toEqual({ tab: 'muscu' });
  });

  test('recette : gardée pour Menus, évènement envoyé', () => {
    toucher.ouvrirLien({ type: 'recette', id: 'r9' });
    expect(navRef.navigate).toHaveBeenCalledWith('menus');
    expect(
      mockRN.DeviceEventEmitter.emit.mock.calls.some(
        (c) => c[0] === toucher.EVENEMENT_RECETTE && c[1].id === 'r9'
      )
    ).toBe(true);
    expect(toucher.prendreRecetteAOuvrir()).toBe('r9');
    expect(toucher.prendreRecetteAOuvrir()).toBeNull();
  });

  test('commande : attend la session, sauf depuis l Accueil', () => {
    toucher.definirConnexion(false);
    toucher.ouvrirLien({ type: 'commande', id: '123' });
    expect(navRef.navigate).not.toHaveBeenCalled();
    toucher.definirConnexion(true);
    toucher.consommerDestination();
    expect(navRef.navigate).toHaveBeenCalledWith('cart');
    expect(toucher.prendreCommandeAOuvrir()).toEqual({
      route: 'commande',
      client_order_id: '123',
      external_order_id: '123',
    });
    navRef.navigate.mockClear();
    toucher.definirConnexion(false);
    toucher.ouvrirLien({ type: 'commande', id: '456' }, { compte: false });
    expect(navRef.navigate).toHaveBeenCalledWith('cart');
    expect(toucher.prendreCommandeAOuvrir().client_order_id).toBe('456');
  });

  test('navigation pas prête : ouvert au onReady', () => {
    navPret = false;
    toucher.ouvrirLien({ type: 'liste' });
    expect(navRef.navigate).not.toHaveBeenCalled();
    navPret = true;
    toucher.consommerDestination();
    expect(navRef.navigate).toHaveBeenCalledWith('myList');
  });

  test('lien vide : rien', () => {
    expect(toucher.ouvrirLien(null)).toBe(false);
    expect(navRef.navigate).not.toHaveBeenCalled();
  });

  test('push avec data.url ou data.screen : la bonne page', async () => {
    await mockReponse(
      reponse({
        content: { data: { app: 'liste', notification_id: 'u1', url: 'pearl-list://liste' } },
      })
    );
    expect(navRef.navigate).toHaveBeenCalledWith('myList');
    navRef.navigate.mockClear();
    await mockReponse(
      reponse({ content: { data: { app: 'liste', notification_id: 'u2', screen: 'seance' } } })
    );
    expect(navRef.navigate).toHaveBeenCalledWith('menus');
  });

  test('push de commande avec data.url : reste une commande', async () => {
    await mockReponse(
      reponse({ content: { data: donnees({ url: 'pearl-list://liste', notification_id: 'u3' }) } })
    );
    expect(navRef.navigate).toHaveBeenCalledWith('cart');
    expect(navRef.navigate).not.toHaveBeenCalledWith('myList');
  });
});

describe('article confié dans une liste reçue', () => {
  const push = (plus) => reponse({ content: { data: { app: 'liste', type: 'list_item_assigned', screen: 'liste', list_owner_id: 42, notification_id: 'c1', ...plus } } });
  beforeEach(() => toucher.oublierListeConfiee());
  test('ouvre Ma Liste et garde la liste concernée jusqu\'à son ouverture', async () => {
    toucher.brancherNavigation(navRef);
    toucher.definirConnexion(true);
    navPret = true;
    await toucher.traiterReponse(push());
    expect(navRef.navigate).toHaveBeenCalledWith('myList');
    expect(mockRN.DeviceEventEmitter.emit).toHaveBeenCalledWith(toucher.EVENEMENT_LISTE_CONFIEE);
    expect(toucher.listeConfieeAOuvrir()).toBe('42');
    expect(toucher.listeConfieeAOuvrir()).toBe('42');
    toucher.oublierListeConfiee();
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
  });
  test('oubliée après 120 s et à la déconnexion', async () => {
    await toucher.traiterReponse(push({ notification_id: 'c2' }));
    const maintenant = Date.now();
    const horloge = jest.spyOn(Date, 'now').mockReturnValue(maintenant + toucher.DUREE_DESTINATION + 1);
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
    horloge.mockRestore();
    await toucher.traiterReponse(push({ notification_id: 'c3' }));
    toucher.oublierDestination();
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
  });
  test('sans propriétaire : aucune liste à ouvrir', async () => {
    await toucher.traiterReponse(push({ notification_id: 'c4', list_owner_id: undefined }));
    expect(toucher.listeConfieeAOuvrir()).toBeNull();
  });
});

describe('courses d’une liste partagée, invitation acceptée', () => {
  for (const type of ['list_presence', 'list_invite_joined']) {
    test(`${type} : Ma Liste, sur la liste de owner_id`, async () => {
      const data = { app: 'liste', type, owner_id: 12 };
      await toucher.traiterReponse(reponse({ identifier: `p-${type}`, content: { data } }));
      expect(navRef.navigate).toHaveBeenCalledWith('myList');
      expect(navRef.navigate).not.toHaveBeenCalledWith('cart');
      expect(toucher.listeConfieeAOuvrir()).toBe('12');
    });
    test(`${type} sans owner_id : Ma Liste seule`, async () => {
      await toucher.traiterReponse(reponse({ identifier: `s-${type}`, content: { data: { app: 'liste', type } } }));
      expect(navRef.navigate).toHaveBeenCalledWith('myList');
      expect(toucher.listeConfieeAOuvrir()).toBeNull();
    });
  }
  test('notification locale de retour (liste) : Ma Liste', async () => {
    const data = { app: 'liste', url: 'pearl-list://liste' };
    await toucher.traiterReponse(reponse({ identifier: 'menus-rappel-retour-7', content: { data } }));
    expect(navRef.navigate).toHaveBeenCalledWith('myList');
  });
});

describe('types réellement envoyés par le serveur (list_owner_id)', () => {
  for (const type of ['list_courses_depart', 'list_courses_fini', 'list_courses_ajout', 'list_invite_joined', 'list_item_added', 'list_share_accepted']) {
    test(`${type} : la liste de cette personne`, async () => {
      const data = { app: 'liste', screen: 'liste', type, list_owner_id: '34' };
      await toucher.traiterReponse(reponse({ identifier: `r-${type}`, content: { data } }));
      expect(navRef.navigate).toHaveBeenCalledWith('myList');
      expect(toucher.listeConfieeAOuvrir()).toBe('34');
    });
  }
});

describe('réponse de l assistance', () => {
  const aide = (extra = {}) => ({ type: 'assistance', ticket_id: 'TCKT-9', notification_id: '900', ...extra });
  const evenements = () => mockRN.DeviceEventEmitter.emit.mock.calls.filter((c) => c[0] === toucher.EVENEMENT_ASSISTANCE);

  test('ouvre le Profil et garde le ticket, une seule fois', async () => {
    await mockReponse(reponse({ content: { data: aide() } }));
    expect(navRef.navigate.mock.calls).toEqual([['profile']]);
    expect(evenements()).toHaveLength(1);
    expect(toucher.prendreTicketAOuvrir()).toEqual({ id: 'TCKT-9' });
    expect(toucher.prendreTicketAOuvrir()).toBeNull();
  });
  test('avec app liste et un lien : le chat quand même, pas le lien', async () => {
    await mockReponse(reponse({ content: { data: aide({ app: 'liste', route: 'assistance', url: 'pearl-list://liste' }) } }));
    expect(navRef.navigate.mock.calls).toEqual([['profile']]);
  });
  test('app fermée : ouvert quand la navigation et la session sont prêtes', async () => {
    navPret = false;
    toucher.definirConnexion(false);
    await mockReponse(reponse({ content: { data: aide() } }));
    navPret = true;
    toucher.consommerDestination();
    expect(navRef.navigate).not.toHaveBeenCalled();
    toucher.definirConnexion(true);
    toucher.consommerDestination();
    expect(toucher.prendreTicketAOuvrir()).toEqual({ id: 'TCKT-9' });
  });
  test('déconnexion : ticket oublié', async () => {
    await mockReponse(reponse({ content: { data: aide() } }));
    toucher.oublierDestination();
    expect(toucher.prendreTicketAOuvrir()).toBeNull();
  });
});

test('liste rejointe par un lien : signalée une seule fois à Ma Liste', () => {
  expect(toucher.prendrePartageAccepte()).toBe(false);
  toucher.ouvrirListeDe(5);
  expect(toucher.prendrePartageAccepte()).toBe(true);
  expect(toucher.prendrePartageAccepte()).toBe(false);
});
