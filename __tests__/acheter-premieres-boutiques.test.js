// Boutiques : les premières cartes (1re page) s'affichent sans attendre les pages suivantes ;
// rangée des filtres jamais tassée ; onglet Muscu sans la présentation de Menus.
const fs = require('fs');
const path = require('path');

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));

const { apiGet } = require('../services/api');
const { getShopsByCategory } = require('../services/products');
const { loadShops, resetShopsCache } = require('../lib/shopsCache');

const ligne = (id, shop) => ({ id, name: `P${id}`, price: 1, company_id: shop, company_name: `B${shop}` });
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// Page 1 tout de suite ; pages suivantes retenues jusqu'à libererSuite().
function serveur() {
  let liberer;
  const suite = new Promise((r) => { liberer = r; });
  apiGet.mockImplementation((url) => {
    const page = Number(/page=(\d+)/.exec(url)[1]);
    if (page === 1) return Promise.resolve({ count: 250, results: [ligne(1, 10), ligne(2, 11)] });
    return suite.then(() => ({ count: 250, results: [ligne(page * 10, 11), ligne(page * 10 + 1, 20 + page)] }));
  });
  return () => liberer();
}

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  apiGet.mockReset();
  resetShopsCache();
});

test('getShopsByCategory : onPremiere reçoit la 1re page avant la fin, copie non modifiée ensuite', async () => {
  const libererSuite = serveur();
  const premiere = jest.fn();
  const fin = getShopsByCategory('product_purchase', { pages: 100, onPremiere: premiere });
  await tick();
  await tick();
  expect(premiere).toHaveBeenCalledTimes(1);
  const partiel = premiere.mock.calls[0][0];
  expect(partiel.map((s) => s.id)).toEqual([10, 11]);
  libererSuite();
  const tout = await fin;
  expect(tout.map((s) => s.id)).toEqual([10, 11, 22, 23]);
  expect(tout.find((s) => s.id === 11).products).toHaveLength(3);
  expect(partiel.find((s) => s.id === 11).products).toHaveLength(1);
});

test('une seule page : pas de onPremiere', async () => {
  apiGet.mockResolvedValue({ count: 2, results: [ligne(1, 10)] });
  const premiere = jest.fn();
  await getShopsByCategory('product_purchase', { pages: 100, onPremiere: premiere });
  expect(premiere).not.toHaveBeenCalled();
});

test('loadShops : onPartiel pour chaque écran, même arrivé après la 1re page', async () => {
  const libererSuite = serveur();
  const a = jest.fn();
  const b = jest.fn();
  const pa = loadShops('product_purchase', { onPartiel: a });
  await tick();
  await tick();
  expect(a).toHaveBeenCalledTimes(1);
  const pb = loadShops('product_purchase', { onPartiel: b });
  expect(b).toHaveBeenCalledTimes(1);
  libererSuite();
  const [da, db] = await Promise.all([pa, pb]);
  expect(da).toBe(db);
  expect(da).toHaveLength(4);
  // Donnée complète en mémoire : plus de partiel.
  const c = jest.fn();
  await loadShops('product_purchase', { onPartiel: c });
  expect(c).not.toHaveBeenCalled();
});

test('ShopsScreen : premières cartes affichées, liste virtualisée par petits lots, filtres jamais tassés', () => {
  const src = lire('screens/shop/ShopsScreen.js');
  expect(src).toMatch(/onPartiel: partiel/);
  expect(src).toMatch(/initialNumToRender=\{5\}/);
  expect(src).toMatch(/pucesWrap: \{ flexGrow: 0, flexShrink: 0/);
});

test('onglet Muscu : son propre démarrage, jamais la présentation de Menus', () => {
  const src = lire('components/menus/MuscuOnglet.js');
  expect(src).not.toMatch(/import Onboarding from '\.\/Onboarding'/);
  expect(src).not.toMatch(/<Onboarding \/>/);
  expect(src).toMatch(/<MuscuScreen/);
  expect(lire('components/menus/MuscuScreen.js')).toMatch(/import Onboarding from '\.\/muscu\/Onboarding'/);
});

test('cartes boutique : Livraison orange, Click & Collect vert, pastille produits inchangée', () => {
  const src = lire('screens/shop/CarteBoutique.js');
  expect(src).toMatch(/delivery: \{ fond: \{ backgroundColor: '#FFF0E6' \}/);
  expect(src).toMatch(/const LIVRAISON = '#E85D0C'/);
  expect(src).toMatch(/collect: \{ fond: \{ backgroundColor: '#E6F6F2' \}/);
  expect(src).toMatch(/const COLLECT = '#00876E'/);
  expect(src).toMatch(/badge: \{ flexShrink: 1, backgroundColor: THEME\.terraSoft/);
});

test('horaire sous le nom : rond et texte vert ou rouge, sans pastille encadrée', () => {
  const infos = lire('screens/shop/InfosCarteBoutique.js');
  expect(infos).toMatch(/const VERT_OUVERT = '#1E9E5A'/);
  expect(infos).toMatch(/const ROUGE_FERME = '#D64545'/);
  expect(infos).toMatch(/ouvertureTxt: \{ fontSize: 14, fontWeight: '500'/);
  expect(infos).not.toMatch(/puceOuverte/);
  const carte = lire('screens/shop/CarteBoutique.js');
  expect(carte).toMatch(/\{sousNom\}\s*\{ligneAdresse \?/);
  expect(lire('screens/shop/ShopsScreen.js')).toMatch(/sousNom=\{<LigneOuverture boutique=\{item\} enAttente=\{!infosFinies\} \/>\}/);
});

test('carte Boutiques compacte : marges égales à 16, flèche sous le cœur, vignette en haut, cœur 32', () => {
  const ecran = lire('screens/shop/ShopsScreen.js');
  expect(ecran).toMatch(/carteBoutique: \{ backgroundColor: THEME\.card, borderRadius: RAYON\.carte, padding: 16, marginBottom: 8,/);
  expect(ecran).toMatch(/enCarte=\{false\}\s*chevron\s*compacte\s*taille=\{76\}\s*sousNom/);
  const carte = lire('screens/shop/CarteBoutique.js');
  expect(carte).toMatch(/zoneHaut: \{ alignItems: 'center' \}/);
  expect(carte).toMatch(/coeurPetit: \{ width: 32, height: 32/);
  expect(carte).toMatch(/size=\{compacte \? 16 : 17\}/);
  expect(carte).toMatch(/<View style=\{st\.colonneDroite\}>\s*\{onFavori \? coeur : null\}\s*\{chevron && onPress/);
});

test('carte Boutiques compacte : pastilles sous l\'image sur une seule ligne, service de droite en icône seule si trop étroit', () => {
  const carte = lire('screens/shop/CarteBoutique.js');
  expect(carte).toMatch(/metaUneLigne: \{ flexWrap: 'nowrap'/);
  expect(carte).toMatch(/pastilleCompacte: \{ paddingVertical: 2, marginRight: ECART_PASTILLES, flexShrink: 0 \}/);
  expect(carte).toMatch(/\{compacte \? null : \(/);
  expect(carte).toMatch(/<View style=\{st\.haut\}>\{haut\}<\/View>/);
  expect(carte).toMatch(/iconeSeule \? null : <Text/);
});

test('démarrage Muscu : cartes et ronds blancs à fin contour, cochés vert citron, ombre courte sans couleur', () => {
  const onb = lire('components/menus/muscu/Onboarding.js');
  expect(onb).toMatch(/choiceClipOn: \{ backgroundColor: MARCHE\.accent, borderWidth: 1, borderColor: MARCHE\.accent \}/);
  expect(onb).toMatch(/choiceClipOff: \{ backgroundColor: MARCHE\.card, borderWidth: 1, borderColor: selonMode\('#ECECE8'/);
  expect(onb).toMatch(/dotOn: \{ backgroundColor: '#141610', borderColor: '#141610' \}/);
  expect(onb).toMatch(/name="checkmark" size=\{14\} color="#DAF25C"/);
  expect(onb).toMatch(/shadowColor: '#000',\s*shadowOpacity: 0\.06,\s*shadowRadius: 6,\s*shadowOffset: \{ width: 0, height: 2 \},\s*elevation: 2/);
  expect(onb).not.toMatch(/choiceShadowOn/);
  expect(onb).toMatch(/color: selonMode\('#5C6058', MARCHE\.muted\)/);
  expect(onb).toMatch(/borderColor: selonMode\('#B8BBB0', MARCHE\.caseVide\)/);
  expect(onb).toMatch(/choiceAppui: \{ transform: \[\{ scale: 0\.98 \}\] \}/);
  const kit = lire('components/menus/muscu/kit.js');
  expect(kit).toMatch(/roundOmbre: \{ shadowColor: '#000', shadowOpacity: 0\.06, shadowRadius: 6, shadowOffset: \{ width: 0, height: 2 \}, elevation: 2 \}/);
  expect(kit).toMatch(/roundOn: \{ backgroundColor: MARCHE\.accent, borderColor: MARCHE\.accent \}/);
  expect(kit).toMatch(/roundTxtOn: \{ color: MARCHE\.surAccent \}/);
  expect(kit).toMatch(/borderColor: selonMode\('#ECECE8', MARCHE\.border\)/);
});
