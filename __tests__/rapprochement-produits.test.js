// Rapprochement article de liste -> produit d'une vraie boutique (lib/matchProduct.js).
// Les noms viennent du catalogue de PRODUCTION (recherche publique, 12/12/2026) ; les cas
// « sûr » absents de ce catalogue (lait, oeufs, oignon...) reprennent des noms usuels d'épicerie.
import {
  norm,
  nameMatches,
  matchProduct,
  matchProducts,
  matchProductsScored,
  scoreMatch,
  racine,
  SEUIL_ACCEPTE,
  SEUIL_SUR,
} from '../lib/matchProduct';

const P = (name, sous = 'grocery', extra = {}) => ({ id: name, name, price: 2, subcategorySlug: sous, ...extra });

// [article, nom du produit, rayon, attendu] : sur = panier d'office, moyen = proposé mais pas au panier, non = refusé
const CAS = [
  // ── faux positifs signalés lors de l'essai Android ──
  ['patate douce', 'COSMOS Snack en forme de patate douce 60 g', 'grocery', 'non'],
  ['patate douce', 'Boong e ppang à la patate douce 350 g', 'grocery', 'non'],
  ['patate douce', 'Patates douces 1 kg', 'grocery', 'sur'],
  ['patates douces', 'Patate douce bio', 'grocery', 'sur'],
  ['citron', 'Granola bio Citron & Cranberries, vegan-sans gluten', 'artisan', 'non'],
  ['citron', 'Boisson Healthy citron-gingembre bio B Fresh', 'grocery', 'non'],
  ['citron', 'Jus de citron', 'grocery', 'non'],
  ['citron', 'Citron jaune bio', 'grocery', 'sur'],
  ['citrons', 'Bio citrons de Menton', 'grocery', 'sur'],
  ['citron', 'Lot de 3 citrons', 'grocery', 'sur'],
  // ── mots courts et pluriels, auparavant jamais trouvés ──
  ['lait', 'Lait demi-écrémé 1 L', 'grocery', 'sur'],
  ['oeufs', 'Oeufs en chocolat 150 g', 'grocery', 'non'],
  ['oeufs', 'Œufs de poule bio x6', 'grocery', 'sur'],
  ['thon', 'Thon au naturel 160 g', 'grocery', 'sur'],
  ['creme fraiche', 'Crème fraîche liquide 30 cl', 'grocery', 'sur'],
  ['sucre', 'Sucre glace 500 g', 'grocery', 'sur'],
  ['eau', 'Eau de Cologne 100 ml', 'grocery', 'non'],
  ['lait', 'Lait entier UHT 6 x 1 L', 'grocery', 'sur'],
  ['lait', 'AROY-D Lait de coco 250 ml', 'grocery', 'non'],
  ['lait', 'Thé au lait au sucre noir, 20 x 18 g', 'grocery', 'non'],
  ['lait', 'POKKA Milk Coffee Gold, café au lait 300 ml', 'grocery', 'non'],
  ['lait', 'Gâteau moelleux au lait 120 g', 'grocery', 'non'],
  ['lait', 'Lait Nettoyant Double Action 100ml', 'cosmetics', 'non'],
  ['lait', 'Crème hydratante au lait de chèvre 40ml', 'cosmetics', 'non'],
  ['riz', 'Riz basmati 1 kg', 'grocery', 'sur'],
  ['riz', 'Riz long grain 5 kg', 'grocery', 'sur'],
  ['riz', 'CJ Hetbahn, riz cuit 210 g', 'grocery', 'moyen'],
  ['riz', 'COCK Poudre de riz gluant 400 g', 'grocery', 'non'],
  ['riz', 'ACECOOK Nouilles de riz instantanées au bœuf 70 g', 'grocery', 'non'],
  ['riz', 'CHONGGA Gâteau de riz en tranches (tteokguk) 500 g', 'grocery', 'non'],
  ['riz', 'MINSOK Sikhye, boisson au riz 238 ml', 'grocery', 'non'],
  ['riz', 'Feuilles de vigne farcies au riz Zenith, 280 g', 'grocery', 'non'],
  ['pain', 'Pain de mie complet 500 g', 'grocery', 'sur'],
  ['pain', 'Pain au chocolat', 'grocery', 'non'],
  ['pain', 'SHINSEGAE Petits pains à la crème, chocolat 100 g', 'grocery', 'non'],
  ['pain', 'Pack planche brut plus un couteau Opinel n° 08 baroudeur', 'artisan', 'non'],
  ['pâtes', 'Pâtes torsades bio', 'grocery', 'sur'],
  ['pâtes', 'PCK Pâtes de riz 5 mm 375 g', 'grocery', 'moyen'],
  ['pâtes', 'CHUNG JUNG ONE Pâte de piment vinaigrée 300 ml', 'grocery', 'non'],
  ['pâtes', 'SEMPIO Pâte de piment gochujang 500 g', 'grocery', 'non'],
  ['tomates', 'Tomates grappe 500 g', 'grocery', 'sur'],
  ['tomates', 'Tomate ronde', 'grocery', 'sur'],
  ['tomate', 'Tomates cerises 250 g', 'grocery', 'sur'],
  ['tomates', 'Crème de tomates séchées et harissa 90 g', 'caterers', 'non'],
  ['tomates', 'Purée de tomates séchées au soleil bio, pot de 100 g', 'grocery', 'non'],
  ['tomates', 'Haricots géants à la tomate Zenith, 280 g', 'grocery', 'non'],
  ['tomates', 'Tomate Lumineuse 31 Comprimés', 'cosmetics', 'non'],
  ['harissa', 'Harissa douce 90 g', 'caterers', 'sur'],
  ['harissa', 'Harissa Prestige 180 g', 'caterers', 'sur'],
  ['harissa', 'Harissa fumée 90 g', 'caterers', 'sur'],
  ['harissa', "Boutargue à l'harissa", 'caterers', 'non'],
  ['harissa', "Crème d'olives noires et harissa 90 g", 'caterers', 'non'],
  ['harissa', "Flocons de sel de Maldon à l'harissa 50 g", 'caterers', 'non'],
  ['harissa', 'Coffret 5 harissas', 'caterers', 'non'],
  ['harissa', "Noix de cajou à l'harissa 90 g", 'caterers', 'non'],
  // ── ingrédients usuels ──
  ['oignon', 'Oignons jaunes 1 kg', 'grocery', 'sur'],
  ['oignons', 'Oignon rouge', 'grocery', 'sur'],
  ['oignon', 'Snack onion rings saveur oignon 50 g', 'grocery', 'non'],
  ['ail', 'Ail violet 250 g', 'grocery', 'sur'],
  ['ail', 'Ail en poudre 100 g', 'grocery', 'sur'],
  ['ail', 'Gant Exfoliant Kessa', 'cosmetics', 'non'],
  ["huile d'olive", "Huile d'olive de Kalamata bio, bouteille 75 cl", 'grocery', 'sur'],
  ["huile d'olive", "Huile d'olive vierge extra 1 L", 'grocery', 'sur'],
  ["huile d'olive", "Bee wax, crème à la cire d'abeille et à l'huile d'olive", 'cosmetics', 'non'],
  ["huile d'olive", "Planche à découper en bois d'olivier 28 cm", 'caterers', 'non'],
  ['oeufs', 'Œufs frais x6', 'grocery', 'sur'],
  ['oeufs', 'Lot de 12 oeufs bio plein air', 'grocery', 'sur'],
  ['oeufs', "Jean-Pierre Magna, « L'oeuf et l'oiseau »", 'decoration', 'non'],
  ['poulet', 'Filets de poulet nature halal 2 kg', 'grocery', 'sur'],
  ['poulet', 'Poulet fermier entier', 'grocery', 'sur'],
  ['poulet', 'Karaage de poulet 500 g', 'grocery', 'non'],
  ['poulet', 'AJINOMOTO Amoy, base de bouillon de poulet en poudre 250 g', 'grocery', 'non'],
  ['poulet', 'NISSIN Demae Ramen, saveur poulet 100 g', 'grocery', 'non'],
  ['poulet', 'Soupe de nouilles au poulet épicée, en bol 100 g', 'grocery', 'non'],
  ['crème fraîche', 'Crème fraîche épaisse 20 cl', 'grocery', 'sur'],
  ['crème fraîche', "Crème de citrons confits à l'harissa 90 g", 'caterers', 'non'],
  ['sucre', 'Sucre en poudre 1 kg', 'grocery', 'sur'],
  ['sucre', 'Sucre semoule', 'grocery', 'sur'],
  ['sucre', "Sucre d'orge", 'art_galleries', 'non'],
  ['sucre', 'Sirop de sucre noir 550 g', 'grocery', 'non'],
  ['sucre', 'OKF Boisson aloe vera King sans sucre 500 ml', 'grocery', 'non'],
  ['farine', 'Farine de blé T55 1 kg', 'grocery', 'sur'],
  ['farine', 'Farine de riz gluant 400 g', 'grocery', 'non'],
  ['farine', 'Farine de tapioca 400 g', 'grocery', 'moyen'],
  ['farine', 'OTTOGI Chapelure 200 g', 'grocery', 'non'],
  ['beurre', 'Beurre doux 250 g', 'grocery', 'sur'],
  ['beurre', 'Beurre demi-sel', 'grocery', 'sur'],
  ['beurre', 'Chips Honey Butter, saveur miel et beurre 60 g', 'grocery', 'non'],
  ['beurre', "Granola Bio Vanille Bourbon & Beurre d'Amande, vegan-sans gluten", 'artisan', 'non'],
  ['beurre', 'Baume à lèvres réparateur', 'cosmetics', 'non'],
  ['eau', 'EVIAN Eau minérale naturelle 50 cl', 'grocery', 'sur'],
  ['eau', 'Eau de parfum', 'perfumery', 'non'],
  ['sel', 'Sel de Guérande 1 kg', 'grocery', 'sur'],
  ['poivre', 'DUCROS Poivre noir en grains 100 g', 'grocery', 'sur'],
  ['champignons', 'Champignons shimeji frais 150 g', 'grocery', 'sur'],
  ['pomme', 'Pommes de terre Charlotte 2,5 kg', 'grocery', 'non'],
  ['pomme', 'Pommes Gala 1 kg', 'grocery', 'sur'],
  ['pommes de terre', 'Pommes de terre Charlotte 2,5 kg', 'grocery', 'sur'],
  ['pommes de terre', 'Pommes Gala 1 kg', 'grocery', 'non'],
  ['carottes', 'Lot de 3 kg carottes', 'grocery', 'sur'],
  ['carottes', 'Carottes râpées 200 g', 'grocery', 'sur'],
  ['sauce soja', 'KIKKOMAN Sauce soja 250 ml', 'grocery', 'sur'],
  ['sauce soja', 'IKARI Sauce soja au sésame 200 ml', 'grocery', 'non'],
  ['soja', 'KIKKOMAN Sauce soja 250 ml', 'grocery', 'non'],
];

const niveau = (s) => (s >= SEUIL_SUR ? 'sur' : s >= SEUIL_ACCEPTE ? 'moyen' : 'non');

describe('rapprochement : jeu de cas réels (article -> produit)', () => {
  test('au moins 40 cas', () => {
    expect(CAS.length).toBeGreaterThanOrEqual(40);
  });
  test.each(CAS)('%p / %p (%s) -> %s', (article, nom, sous, attendu) => {
    const s = scoreMatch(article, { name: nom, subcategorySlug: sous });
    expect({ nom, score: s, niveau: niveau(s) }).toEqual({ nom, score: s, niveau: attendu });
  });
});

describe('rapprochement : marque connue, noms équivalents', () => {
  test('marque en minuscules connue du produit (brand) : écartée', () => {
    const avec = { name: 'Lactel Lait demi-écrémé 1 L', subcategorySlug: 'grocery', brand: 'Lactel' };
    const sans = { name: 'Lactel Lait demi-écrémé 1 L', subcategorySlug: 'grocery' };
    expect(scoreMatch('lait', avec)).toBeGreaterThanOrEqual(SEUIL_SUR);
    expect(scoreMatch('lait', sans)).toBeLessThan(SEUIL_ACCEPTE);
  });
  test('plusieurs noms : le meilleur compte (pâtes -> spaghetti)', () => {
    const l = [P('Spaghetti n°5 500 g'), P('Sauce tomate basilic 400 g')];
    expect(matchProduct('pates', l)).toBeUndefined();
    expect(matchProduct(['pates', 'spaghetti'], l).name).toBe('Spaghetti n°5 500 g');
  });
  test('fromage râpé -> emmental râpé', () => {
    const l = [P('Emmental râpé 200 g'), P('Fromage blanc 500 g')];
    expect(matchProduct(['fromage rape', 'emmental rape'], l).name).toBe('Emmental râpé 200 g');
    expect(matchProduct('fromage rape', l)).toBeUndefined();
  });
  test('un produit plus précis ne passe pas devant le produit simple', () => {
    const l = [P('Lait de coco 400 ml'), P('Lait demi-écrémé 1 L'), P('Lait entier 1 L')];
    expect(matchProduct('lait', l).name).toBe('Lait demi-écrémé 1 L');
    expect(matchProducts('lait', l, { seuil: SEUIL_SUR }).map((p) => p.name)).toEqual(['Lait demi-écrémé 1 L', 'Lait entier 1 L']);
  });
  test('matchProductsScored rend le score', () => {
    const r = matchProductsScored('citron', [P('Citrons jaunes x4'), P('Granola au citron', 'artisan')]);
    expect(r).toHaveLength(1);
    expect(r[0].score).toBeGreaterThanOrEqual(SEUIL_SUR);
  });
});

describe('rapprochement : normalisation et API historique', () => {
  test('norm : accents, casse', () => {
    expect(norm('  Crème FRAÎCHE ')).toBe('creme fraiche');
    expect(norm(null)).toBe('');
  });
  test('racine : s, x, aux', () => {
    expect(racine('tomates')).toBe('tomate');
    expect(racine('noix')).toBe('noi');
    expect(racine('pruneaux')).toBe('pruneau');
    expect(racine('chevaux')).toBe('cheval');
    expect(racine('riz')).toBe('riz');
    expect(racine('ananas')).toBe('anana');
    expect(racine('glass')).toBe('glass');
  });
  test('nameMatches : mêmes cas qu avant et nouveaux', () => {
    expect(nameMatches('citron', 'Granola bio Citron & Cranberries')).toBe(false);
    expect(nameMatches('citron', 'Citron jaune bio')).toBe(true);
    expect(nameMatches('tomates', 'Tomate')).toBe(true);
    expect(nameMatches('lait', 'Lait')).toBe(true);
    expect(nameMatches('pain', 'Pain au chocolat')).toBe(false);
    expect(nameMatches('', 'Lait')).toBe(false);
    expect(nameMatches('lait', '')).toBe(false);
  });
  test('entrées invalides : jamais d erreur', () => {
    expect(matchProduct(null, null)).toBeUndefined();
    expect(matchProduct('lait', [null, undefined, {}, { name: null }, 5])).toBeUndefined();
    expect(matchProducts(undefined, [P('Lait')])).toEqual([]);
    expect(matchProducts(['', '  '], [P('Lait')])).toEqual([]);
    expect(scoreMatch('lait', null)).toBe(0);
    expect(scoreMatch('lait', { name: 123 })).toBe(0);
  });
  test('égalité exacte = 100', () => {
    expect(scoreMatch('Crème fraîche', 'creme fraiche')).toBe(100);
    expect(scoreMatch('œufs', 'Oeuf')).toBe(100);
  });
  test('qualificatifs facultatifs de l article', () => {
    expect(nameMatches('lait demi-écrémé', 'Lait 1 L')).toBe(true);
    expect(nameMatches('tomates fraîches', 'Tomates grappe')).toBe(true);
  });
});

describe('rapprochement : catalogue réel de production (aucun faux « sûr »)', () => {
  // Échantillon de vrais noms (boutiques Coreewa, Saveurs de Grèce, L'Artisan Pimenté, La Boutik Labo...).
  const REEL = [
    ['AROY-D Lait de coco 250 ml', 'grocery'],
    ['COSMOS Snack en forme de patate douce 60 g', 'grocery'],
    ['Boong e ppang à la patate douce 350 g', 'grocery'],
    ['ACECOOK Nouilles de riz instantanées au poulet 71 g', 'grocery'],
    ['AJINOMOTO Gyoza au poulet et aux légumes 600 g', 'grocery'],
    ['BIBIGO Chips d\'algue et riz, original 40 g', 'grocery'],
    ['CJ Hetbahn, riz brun cuit 210 g', 'grocery'],
    ['COCK Poudre de riz gluant 400 g', 'grocery'],
    ['Farine de tapioca 400 g', 'grocery'],
    ['VINH THUAN Farine pour cuisson 400 g', 'grocery'],
    ['Granola bio Citron & Cranberries, vegan-sans gluten', 'artisan'],
    ['Granola bio Chocolat & Noisettes-vegan-sans gluten', 'artisan'],
    ['Boisson Healthy citron-gingembre bio B Fresh', 'grocery'],
    ['Boutargue citron confit et harissa', 'caterers'],
    ['Harissa douce 90 g', 'caterers'],
    ['Harissa à la rose 90 g', 'caterers'],
    ['Crème de tomates séchées et harissa 90 g', 'caterers'],
    ["Huile d'olive pimentée 100 ml", 'caterers'],
    ["Huile d'olive de Kalamata bio, bouteille 75 cl", 'grocery'],
    ['Houmous Ergon', 'grocery'],
    ['Caviar d\'aubergine Ergon', 'grocery'],
    ['Tarama Ergon', 'grocery'],
    ['Filets de poulet nature halal 2 kg', 'grocery'],
    ['Karaage de poulet 500 g', 'grocery'],
    ['EVIAN Eau minérale naturelle 50 cl', 'grocery'],
    ['KIKKOMAN Sauce soja 250 ml', 'grocery'],
    ['Champignons enoki 100 g', 'grocery'],
    ['Assam en vrac, 100 g', 'grocery'],
    ['SHINSEGAE Petits pains à la crème, fraise 100 g', 'grocery'],
    ['Sucre d\'orge', 'art_galleries'],
    ['Bougie ANTI STRESS', 'artisan'],
    ['Crème hydratante au lait de chèvre 40ml', 'cosmetics'],
  ].map(([name, sous], i) => ({ id: i + 1, name, subcategorySlug: sous, price: 3 }));

  const SURS = {
    lait: [],
    'patate douce': [],
    citron: [],
    riz: [],
    pain: [],
    pates: [],
    tomates: [],
    harissa: ['Harissa douce 90 g'],
    "huile d'olive": ["Huile d'olive pimentée 100 ml", "Huile d'olive de Kalamata bio, bouteille 75 cl"],
    poulet: ['Filets de poulet nature halal 2 kg'],
    eau: ['EVIAN Eau minérale naturelle 50 cl'],
    champignons: ['Champignons enoki 100 g'],
    'sauce soja': ['KIKKOMAN Sauce soja 250 ml'],
    beurre: [],
    sucre: [],
    oeufs: [],
    ail: [],
  };
  test.each(Object.keys(SURS))('%s : seuls les produits attendus sont « sûrs »', (article) => {
    const surs = matchProductsScored(article, REEL, SEUIL_SUR).map((x) => x.product.name).sort();
    expect(surs).toEqual([...SURS[article]].sort());
  });
  test('farine : aucun produit transformé ni sans rapport au panier', () => {
    const surs = matchProductsScored('farine', REEL, SEUIL_SUR).map((x) => x.product.name);
    expect(surs).not.toContain('Farine de tapioca 400 g');
  });
  test('rapidité : 4000 produits x 30 articles', () => {
    const gros = [];
    for (let i = 0; i < 4000; i++) gros.push(REEL[i % REEL.length] && { ...REEL[i % REEL.length], id: i });
    const t0 = Date.now();
    for (let k = 0; k < 30; k++) matchProductsScored(['lait', 'riz', 'tomates', 'patate douce'][k % 4], gros);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});
