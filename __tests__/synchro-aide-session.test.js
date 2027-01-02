// Aide ouverte du Profil (sujet du ticket, sous-titre de la ligne) et session expirée (Pearl One oublié) :
// les vrais composants sont appelés avec un petit moteur de hooks, leurs dépendances d'affichage sont neutres.
const fs = require('fs');
const path = require('path');

const mockStore = new Map();
const mockMoteur = { cases: [], i: 0, effets: [] };
const mockEcouteurs = new Map();

// Module neutre : toute valeur importée est une fonction qui se laisse lire et appeler.
const neutre = () => {
  const p = new Proxy(function Neutre() {}, {
    get: (_, k) => (k === 'then' || typeof k === 'symbol' ? undefined : k === '__esModule' ? true : p),
    apply: () => p,
  });
  return p;
};
const avec = (valeurs) => new Proxy(valeurs, { get: (o, k) => (k in o ? o[k] : k === '__esModule' ? true : neutre()) });

const pareils = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
const faireReact = () => {
  const m = mockMoteur;
  const useRef = (v) => (m.cases[m.i] = m.cases[m.i] || { current: v }) && m.cases[m.i++];
  const useMemo = (f, deps) => {
    const i = m.i++;
    if (!m.cases[i] || !pareils(m.cases[i].deps, deps)) m.cases[i] = { deps, v: f() };
    return m.cases[i].v;
  };
  const hooks = {
    useRef,
    useMemo,
    useCallback: (f, deps) => useMemo(() => f, deps),
    useState: (v) => {
      const i = m.i++;
      if (!m.cases[i]) {
        const c = { v: typeof v === 'function' ? v() : v };
        c.poser = (n) => { c.v = typeof n === 'function' ? n(c.v) : n; };
        m.cases[i] = c;
      }
      return [m.cases[i].v, m.cases[i].poser];
    },
    useEffect: (f, deps) => {
      const i = m.i++;
      if (m.cases[i] && pareils(m.cases[i].deps, deps)) return;
      m.cases[i] = { deps };
      m.effets.push(f);
    },
  };
  const React = { ...jest.requireActual('react'), ...hooks };
  return { ...React, __esModule: true, default: React };
};

// Charge un écran : ses imports relatifs et natifs sont neutres, sauf ceux de `vrais` et de `poses`.
const charger = (fichier, { vrais = [], poses = {} } = {}) => {
  jest.resetModules();
  Object.assign(mockMoteur, { cases: [], i: 0, effets: [] });
  mockEcouteurs.clear();
  const abs = path.join(__dirname, '..', fichier);
  const src = fs.readFileSync(abs, 'utf8');
  const noms = [...src.matchAll(/^(?:import|export)[^;]*?from\s+["']([^"']+)["']/gm)].map((x) => x[1]);
  for (const nom of new Set(noms)) {
    if (vrais.includes(nom)) continue;
    const cible = nom.startsWith('.') ? path.resolve(path.dirname(abs), nom) : nom;
    jest.doMock(cible, () => (nom in poses ? avec(poses[nom]) : neutre()));
  }
  jest.doMock('react', faireReact);
  jest.doMock('react-native', () => avec({
    Platform: { OS: 'ios', select: (o) => o.ios },
    StyleSheet: { create: (s) => s, hairlineWidth: 1 },
    DeviceEventEmitter: {
      emit: (n, ...a) => [...(mockEcouteurs.get(n) || [])].forEach((f) => f(...a)),
      addListener: (n, f) => {
        if (!mockEcouteurs.has(n)) mockEcouteurs.set(n, new Set());
        mockEcouteurs.get(n).add(f);
        return { remove: () => mockEcouteurs.get(n).delete(f) };
      },
    },
    TextInput: 'TextInput',
    TouchableOpacity: 'TouchableOpacity',
  }));
  jest.doMock('@react-native-async-storage/async-storage', () => ({
    getItem: async (k) => (mockStore.has(k) ? mockStore.get(k) : null),
    setItem: async (k, v) => { mockStore.set(k, v); },
    removeItem: async (k) => { mockStore.delete(k); },
  }));
  return require(abs).default;
};
const rendre = (Ecran, props) => {
  mockMoteur.i = 0;
  const arbre = Ecran(props);
  mockMoteur.effets.splice(0).forEach((f) => f());
  return arbre;
};
const calme = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
// Tous les éléments, y compris ceux passés en propriété (LegalLinks : `avant`).
const elements = (n, out = []) => {
  if (Array.isArray(n)) n.forEach((x) => elements(x, out));
  else if (n && typeof n === 'object' && n.props) {
    out.push(n);
    Object.values(n.props).forEach((v) => elements(v, out));
  }
  return out;
};
const t = (cle) => cle;

beforeEach(() => {
  mockStore.clear();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('sujet du ticket ouvert par le chat', () => {
  const envoyerQuestion = async (props) => {
    const ouvrirTicket = jest.fn(async () => 'TCKT-1');
    const ChatAide = charger('screens/cart/parcours/ChatAide.js', {
      vrais: ['../../../lib/chatAide'],
      poses: {
        '../../../services/supportChat': {
          jetonAcces: async () => 'jeton',
          ticketEnCours: async () => null,
          oublierTicket: async () => {},
          ouvrirTicket,
          ouvrirSalon: () => ({}),
        },
        '../orders/PoigneePage': { usePoigneePage: () => ({ glisser: {} }) },
        'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
      },
    });
    const p = { onFermer: () => {}, t, ...props };
    rendre(ChatAide, p);
    await calme();
    elements(rendre(ChatAide, p)).find((e) => e.type === 'TextInput').props.onChangeText('Bonjour');
    const bouton = elements(rendre(ChatAide, p)).find((e) => e.props.accessibilityLabel === 'commande.chatEnvoyer');
    await bouton.props.onPress();
    return ouvrirTicket.mock.calls;
  };
  test('au paiement : question sur la commande', async () => {
    expect(await envoyerQuestion({})).toEqual([['commande.chatSujet', 'Bonjour']]);
  });
  test('sujet donné par l écran qui ouvre le chat', async () => {
    expect(await envoyerQuestion({ sujet: 'Aide' })).toEqual([['Aide', 'Bonjour']]);
  });
});

describe('ticket d une notification de l assistance', () => {
  const ouvrir = async (garde, ticket) => {
    const salons = [];
    const appels = { oublierTicket: jest.fn(async () => {}), garderTicket: jest.fn(async () => {}), ouvrirTicket: jest.fn(async () => 'TCKT-NEUF') };
    const ChatAide = charger('screens/cart/parcours/ChatAide.js', {
      vrais: ['../../../lib/chatAide'],
      poses: {
        '../../../services/supportChat': {
          jetonAcces: async () => 'jeton',
          ticketEnCours: async () => garde,
          ouvrirSalon: (id) => { const ws = { id, close() {}, send: jest.fn(), readyState: 0 }; salons.push(ws); return ws; },
          ...appels,
        },
        '../orders/PoigneePage': { usePoigneePage: () => ({ glisser: {} }) },
        'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
      },
    });
    const p = { onFermer: () => {}, t, ticket };
    rendre(ChatAide, p);
    await calme();
    return { salons, ...appels, ChatAide, p };
  };
  test('salon de ce ticket, gardé une fois ouvert', async () => {
    const r = await ouvrir('TCKT-A', { id: 'TCKT-B' });
    expect(r.salons.map((s) => s.id)).toEqual(['TCKT-B']);
    expect(r.garderTicket).not.toHaveBeenCalled();
    r.salons[0].onopen();
    expect(r.garderTicket).toHaveBeenCalledWith('TCKT-B');
  });
  test('ticket refusé : celui de l appareil rouvre, jamais oublié', async () => {
    const r = await ouvrir('TCKT-A', { id: 'TCKT-B' });
    r.salons[0].onclose();
    await calme();
    expect(r.salons.map((s) => s.id)).toEqual(['TCKT-B', 'TCKT-A']);
    expect(r.oublierTicket).not.toHaveBeenCalled();
    expect(r.garderTicket).not.toHaveBeenCalled();
  });
  test('ticket refusé sans autre ticket : une question peut être posée', async () => {
    const r = await ouvrir(null, { id: 'TCKT-B' });
    r.salons[0].onclose();
    await calme();
    elements(rendre(r.ChatAide, r.p)).find((e) => e.type === 'TextInput').props.onChangeText('Bonjour');
    await elements(rendre(r.ChatAide, r.p)).find((e) => e.props.accessibilityLabel === 'commande.chatEnvoyer').props.onPress();
    expect(r.ouvrirTicket).toHaveBeenCalledTimes(1);
  });
  test('nouveau toucher, chat déjà ouvert : le salon est rouvert', async () => {
    const r = await ouvrir('TCKT-B', { id: 'TCKT-B' });
    rendre(r.ChatAide, { ...r.p, ticket: { id: 'TCKT-B' } });
    await calme();
    expect(r.salons).toHaveLength(2);
  });
  test('sans notification : le ticket de l appareil, oublié si refusé', async () => {
    const r = await ouvrir('TCKT-A', null);
    r.salons[0].onclose();
    expect(r.oublierTicket).toHaveBeenCalledTimes(1);
  });
});

const ouvrirProfil = () =>
  charger('screens/profile/ProfileScreen.js', {
    poses: {
      'react-i18next': { useTranslation: () => ({ t, i18n: { language: 'fr' } }) },
      '../../components/commun/devise': { useCurrency: () => ({ currency: null }) },
      '../../components/ui/apparence': { PREFERENCE_APPARENCE: 'clair' },
      '../../components/commun/SelecteurLangue': { nomLangue: () => '', drapeauLangue: () => '' },
      '../list/DemandesPartage': { useDemandesPartage: () => ({ shareRequests: [], loadShareData: async () => {} }) },
      '../cart/parcours/ChatAide': { default: 'ChatAide' },
      '../../services/pushToucher': { EVENEMENT_ASSISTANCE: 'PUSH_OUVRIR_ASSISTANCE', prendreTicketAOuvrir: jest.fn(() => ({ id: 'TCKT-9' })) },
      './RowReglage': { default: 'RowReglage' },
      './modales/ModaleApparence': { default: 'ModaleApparence', LIBELLE_APPARENCE: {}, ICONE_APPARENCE: {} },
      './modales/adresseLogique': { adresseParDefaut: () => null, adresseInscription: () => '' },
    },
  });

describe('ligne d aide du Profil', () => {
  const ligneAide = (arbre) =>
    elements(arbre).find((e) => e.type === 'RowReglage' && e.props.libelle === 'commande.besoinAide');

  test('sans compte : contact par e-mail annoncé ; avec un compte : le chat', () => {
    expect(ligneAide(rendre(ouvrirProfil(), { isAuth: false })).props.valeur).toBe('commande.besoinAideTexte');
    expect(ligneAide(rendre(ouvrirProfil(), { isAuth: true })).props.valeur).toBe('commande.besoinAideChat');
  });
  test('chat ouvert avec un sujet neutre, pas celui d une commande', () => {
    const Profil = ouvrirProfil();
    ligneAide(rendre(Profil, { isAuth: true })).props.onPress();
    const chat = elements(rendre(Profil, { isAuth: true })).find((e) => e.type === 'ChatAide');
    expect(chat.props.sujet).toBe('profile.aideSujet');
  });
});

describe('réponse de l assistance touchée, Profil', () => {
  const touche = () => {
    const Profil = ouvrirProfil();
    const toucher = require('../services/pushToucher');
    return { Profil, toucher };
  };
  const chatAffiche = (Profil, isAuth) => elements(rendre(Profil, { isAuth })).find((e) => e.type === 'ChatAide');

  test('le chat d aide s ouvre sur ce ticket', () => {
    const { Profil } = touche();
    rendre(Profil, { isAuth: true });
    [...mockEcouteurs.get('PUSH_OUVRIR_ASSISTANCE')].forEach((f) => f());
    expect(chatAffiche(Profil, true).props.ticket).toEqual({ id: 'TCKT-9' });
  });
  test('sans compte : rien', () => {
    const { Profil, toucher } = touche();
    rendre(Profil, { isAuth: false });
    [...mockEcouteurs.get('PUSH_OUVRIR_ASSISTANCE')].forEach((f) => f());
    expect(chatAffiche(Profil, false)).toBeUndefined();
    expect(toucher.prendreTicketAOuvrir).not.toHaveBeenCalled();
  });
});

test('carte « Me prévenir » des listes : rien avant un partage, le téléphone ne demande qu au toucher', async () => {
  const push = {
    proposerPermissionListe: jest.fn(async () => true),
    demanderPermission: jest.fn(async () => true),
    enregistrerAppareil: jest.fn(async () => {}),
  };
  const Carte = charger('screens/list/CartePrevenirListe.js', { poses: { '../../services/pushDirect': push } });
  jest.doMock('../components/ui/anim', () => avec({ useMouvementReduit: () => false }));
  jest.doMock('../screens/cart/cartStyles', () => ({ cartStyles: {} }));
  expect(rendre(Carte, { t, moment: 0 })).toBeNull();
  await calme();
  expect(push.proposerPermissionListe).not.toHaveBeenCalled();
  rendre(Carte, { t, moment: 1 });
  await calme();
  const carte = rendre(Carte, { t, moment: 1 });
  expect(push.demanderPermission).not.toHaveBeenCalled();
  mockMoteur.i = 10; // états de la carte affichée, à part de ceux de son parent
  const vue = carte.type(carte.props);
  elements(vue).find((e) => e.type === 'TouchableOpacity').props.onPress();
  await calme();
  expect(push.demanderPermission).toHaveBeenCalledTimes(1);
  expect(push.enregistrerAppareil).toHaveBeenCalledTimes(1);
  expect(rendre(Carte, { t, moment: 1 })).toBeNull();
});

test('session expirée : les droits Pearl One du compte sont oubliés', async () => {
  mockStore.set('PL_PEARL_ONE_STATUT', JSON.stringify({ membre: true, lu: Date.now() }));
  const App = charger('app/Racine.js', {
    vrais: ['../services/pearlOne'],
    poses: {
      'react-i18next': { useTranslation: () => ({ t, i18n: { language: 'fr', on: () => {}, off: () => {} } }) },
      '../lib/rates': { RATES_CACHE_MS: 1800000 },
      '../lib/useFenetreLibre': { DELAI_FERMETURE: 0 },
    },
  });
  jest.doMock('../services/api', () => ({ apiGet: jest.fn(), getTokens: async () => null }));
  const pearlOne = require('../services/pearlOne');
  rendre(App, {});
  expect(await pearlOne.estPearlOne()).toBe(true);
  require('react-native').DeviceEventEmitter.emit('SESSION_EXPIREE');
  await calme();
  expect(await pearlOne.estPearlOne()).toBe(false);
});
