// Écrans ouverts et étapes clés : noms fixes, sans identité, réglage respecté, jamais d'erreur.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
}));
// Mini rendu : useEffect (dépendances, nettoyage) et useRef, dans l'ordre des appels.
const mockRendu = { cases: [], i: 0, apres: [] };
jest.mock('react', () => ({
  useRef: (v) => {
    const c = mockRendu;
    const k = c.i++;
    if (!c.cases[k]) c.cases[k] = { current: v };
    return c.cases[k];
  },
  useEffect: (fn, deps) => {
    const c = mockRendu;
    const k = c.i++;
    const x = c.cases[k] || (c.cases[k] = {});
    if (x.deps && deps.every((d, n) => Object.is(d, x.deps[n]))) return;
    x.deps = deps;
    c.apres.push([x, fn]);
  },
}));
jest.mock('../services/api', () => ({ BASE_URL: 'https://api.test/api/v1' }));

let e;
let m;
const file = () => JSON.parse(mockStore.get('ECRANS_USAGE') || '[]').map((x) => `${x.g}:${x.n}`);
const poser = async () => {
  for (let i = 0; i < 400; i++) await Promise.resolve();
};
const onglet = (name) => e.noterOnglet({ index: 0, routes: [{ name }] });

beforeEach(() => {
  mockStore.clear();
  jest.useFakeTimers();
  jest.resetModules();
  Object.assign(mockRendu, { cases: [], i: 0, apres: [] });
  e = require('../services/ecransUsage');
  m = require('../services/menusUsage');
  global.fetch = jest.fn(async () => ({ status: 204 }));
});
afterEach(() => jest.useRealTimers());

const App = ({ segment = 'panier', fav = false, texte = '', vide = false }) => {
  e.useEcran(segment, true, 'acheter');
  e.useEcran('favoris', fav);
  e.useRechercheVide(vide, texte);
};
const rendre = async (props) => {
  mockRendu.i = 0;
  App(props);
  const faits = mockRendu.apres.splice(0);
  faits.forEach(([x]) => x.fin && x.fin());
  faits.forEach(([x, fn]) => {
    x.fin = fn();
  });
  await poser();
};

test('onglets : comptés à chaque ouverture, écran caché ignoré', async () => {
  await rendre({}); // onglet Acheter préchargé, pas affiché
  onglet('myList');
  onglet('myList');
  onglet('acheter');
  onglet('profile');
  onglet('acheter');
  await poser();
  expect(file()).toEqual(['ecran:ma_liste', 'ecran:panier', 'ecran:profil', 'ecran:panier']);
});

test('segment et fenêtre : ouverture comptée, fermeture non', async () => {
  onglet('acheter');
  await rendre({});
  await rendre({ segment: 'boutiques' });
  await rendre({ segment: 'boutiques', fav: true });
  expect(e.ecranAffiche()).toBe('favoris');
  await rendre({ segment: 'boutiques' });
  expect(e.ecranAffiche()).toBe('boutiques');
  expect(file()).toEqual(['ecran:panier', 'ecran:boutiques', 'ecran:favoris']);
});

test('recherche vide : une fois la saisie posée, une fois par texte', async () => {
  await rendre({ vide: true, texte: 'to' });
  jest.advanceTimersByTime(500);
  await rendre({ vide: true, texte: 'tomat' });
  jest.advanceTimersByTime(1600);
  await rendre({ vide: false, texte: 'tomate' });
  await rendre({ vide: true, texte: 'tomat' });
  jest.advanceTimersByTime(1600);
  await poser();
  expect(file()).toEqual(['etape:recherche_vide']);
});

test('premier article : une seule fois, jamais pour une liste déjà remplie', async () => {
  await e.noterArticleListe(true);
  await e.noterArticleListe(true);
  expect(file()).toEqual(['etape:article_liste', 'etape:premier_article', 'etape:article_liste']);
  mockStore.clear();
  await e.noterArticleListe(false);
  await e.noterArticleListe(true);
  expect(file()).toEqual(['etape:article_liste', 'etape:article_liste']);
});

test('envoi : corps exact, sans jeton ni cookie, file vidée', async () => {
  await e.noterEtape('commande_payee');
  await e.noterEtape('a@b.fr');
  await e.envoyerEcrans();
  const [url, o] = global.fetch.mock.calls[0];
  expect(url).toBe('https://api.test/api/v1/users/app-usage/');
  expect(o.credentials).toBe('omit');
  expect(Object.keys(o.headers)).toEqual(['Content-Type']);
  expect(JSON.parse(o.body)).toEqual({ app: 'list', events: [{ g: 'etape', n: 'commande_payee' }] });
  expect(file()).toEqual([]);
});

test('hors connexion : gardé ; refusé par le serveur : abandonné ; file bornée', async () => {
  for (let i = 0; i < 55; i++) await e.noterEtape('article_liste');
  expect(file()).toHaveLength(50);
  global.fetch = jest.fn(async () => {
    throw new Error('réseau');
  });
  await e.envoyerEcrans();
  expect(file()).toHaveLength(50);
  global.fetch = jest.fn(async () => ({ status: 400 }));
  await e.envoyerEcrans();
  expect(file()).toEqual([]);
});

test('mesure coupée : rien de noté, rien d envoyé', async () => {
  await e.noterEtape('article_liste');
  await m.setMenusUsageEnabled(false);
  await e.viderEcrans();
  await e.noterEtape('article_liste');
  await e.envoyerEcrans();
  expect(file()).toEqual([]);
  expect(global.fetch).not.toHaveBeenCalled();
});

test('app quittée : dernier écran noté une fois, puis envoi', async () => {
  let cb;
  e.demarrerEcransUsage({ addEventListener: (_, f) => ((cb = f), { remove() {} }) });
  onglet('profile');
  cb('inactive');
  cb('background');
  cb('background');
  for (let i = 0; i < 10; i++) await poser();
  expect(JSON.parse(global.fetch.mock.calls[0][1].body).events).toEqual([
    { g: 'ecran', n: 'profil' },
    { g: 'sortie', n: 'profil' },
  ]);
});

test('file pleine : un écran ouvert pendant un envoi n’est pas perdu', async () => {
  for (let i = 0; i < 50; i++) e.noterEtape('article_liste');
  await poser();
  global.fetch = jest.fn(async () => {
    await Promise.all([e.noterEtape('commande_ouverte'), e.noterEtape('commande_payee')]);
    return { status: 204 };
  });
  await e.envoyerEcrans();
  expect(file()).toEqual(['etape:commande_ouverte', 'etape:commande_payee']);
});
