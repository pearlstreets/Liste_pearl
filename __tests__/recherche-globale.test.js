import {
  SECTIONS,
  MAX_RECENTS,
  CLE_RECENTS,
  scoreTexte,
  chercherArticles,
  scoreArticle,
  motsArticle,
  singulier,
  chercherBoutiques,
  chercherExercices,
  grouperResultats,
  lireRecents,
  ajouterRecent,
  retirerRecent,
  chargerRecents,
  enregistrerRecents,
  ajouterArticle,
  ajouterALaListe,
  demanderFiche,
  prendreFiche,
  DUREE_FICHE_MS,
} from '../lib/rechercheGlobale';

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

const boutiques = [
  {
    id: 1,
    name: 'Épicerie Martin',
    address: '12 rue de Paris',
    products: [
      { id: 10, name: 'Lait demi-écrémé 1 L', price: 1.2 },
      { id: 11, name: 'Pain de campagne', price: 2.5 },
      { id: 12, name: 'Plat du jour', price: 12, surPlaceSeul: true },
    ],
  },
  {
    id: 2,
    name: 'Fromagerie du Lac',
    address: 'Annecy',
    products: [
      { id: 20, name: 'Lait demi-écrémé 1 L', price: 0.95 },
      { id: 21, name: 'Comté 18 mois', price: 6 },
    ],
  },
];

beforeEach(() => mockStore.clear());

describe('recherche', () => {
  test('scoreTexte : debut du nom, debut de mot, contenu, absent', () => {
    expect(scoreTexte('Pain de campagne', [], 'pain')).toBe(3);
    expect(scoreTexte('Pain de campagne', [], 'camp')).toBe(2);
    expect(scoreTexte('Pain de campagne', ['Boulangerie'], 'boulang')).toBe(1);
    expect(scoreTexte('Pain de campagne', [], 'riz')).toBe(-1);
    expect(scoreTexte('Pain', [], '  ')).toBe(-1);
  });

  test('articles : sans accents, un seul resultat par nom, prix le plus bas, sur place exclu', () => {
    const r = chercherArticles(boutiques, 'lait ecreme');
    expect(r).toHaveLength(1);
    expect(r[0].nbBoutiques).toBe(2);
    expect(r[0].prixMin).toBe(0.95);
    expect(chercherArticles(boutiques, 'plat du jour')).toHaveLength(0);
    expect(chercherArticles(boutiques, '')).toEqual([]);
  });

  test('articles « lait » : jamais de bruit (description, boutique, « plaît »)', () => {
    const shops = [
      {
        id: 7,
        name: 'Bazar Laitier',
        products: [
          { id: 1, name: 'Poignée porte-vélo', description: "Si l'article vous plaît", price: 9 },
          { id: 2, name: 'Ave Christ', description: 'Livre, s il vous plait', price: 15 },
          { id: 3, name: 'Il y a 2000 ans', subcategory: 'Livres', price: 12 },
          { id: 4, name: 'Laitue batavia', price: 1.1 },
          { id: 5, name: 'Yaourt nature', subcategory: 'Produits laitiers', price: 2 },
          { id: 6, name: 'Café au lait', price: 3 },
          { id: 7, name: 'Lait entier 1 L', price: 1.3 },
          { id: 8, name: 'Briques de laits', price: 4 },
        ],
      },
    ];
    const noms = chercherArticles(shops, 'lait').map((p) => p.name);
    expect(noms).not.toContain('Poignée porte-vélo');
    expect(noms).not.toContain('Ave Christ');
    expect(noms).not.toContain('Il y a 2000 ans');
    // Exact en tête, puis mot entier ailleurs dans le nom, puis début de mot, puis rayon.
    expect(noms).toEqual([
      'Lait entier 1 L',
      'Café au lait',
      'Briques de laits',
      'Laitue batavia',
      'Yaourt nature',
    ]);
    expect(chercherArticles(shops, 'LAITS').map((p) => p.name)[0]).toBe('Lait entier 1 L');
    expect(chercherArticles(shops, 'ans 2000').map((p) => p.id)).toEqual([3]);
    expect(chercherArticles(shops, 'plait')).toEqual([]);
    expect(chercherArticles(shops, 'zzz')).toEqual([]);
    expect(chercherArticles(shops, 'zzz, lait entier').map((p) => p.id)).toEqual([7]);
  });

  test('articles : oeufs / œuf, accents, casse, ponctuation', () => {
    const shops = [
      {
        id: 1,
        products: [
          { id: 1, name: "Boîte d'œufs x6", price: 3 },
          { id: 2, name: 'Coquetier', description: 'pour oeufs', price: 5 },
        ],
      },
    ];
    expect(chercherArticles(shops, 'oeuf').map((p) => p.id)).toEqual([1]);
    expect(chercherArticles(shops, 'ŒUFS').map((p) => p.id)).toEqual([1]);
    expect(chercherArticles(shops, 'boite').map((p) => p.id)).toEqual([1]);
    expect(motsArticle("Boîte d'Œufs (x6)")).toEqual(['boite', 'd', 'oeufs', 'x6']);
    expect(singulier('laits')).toBe('lait');
    expect(singulier('choux')).toBe('chou');
    expect(singulier('riz')).toBe('riz');
    expect(scoreArticle({ name: 'Lait' }, [])).toBe(-1);
    expect(scoreArticle(null, ['lait'])).toBe(-1);
  });

  test('boutiques : par nom puis adresse, ordre de pertinence', () => {
    expect(chercherBoutiques(boutiques, 'fromagerie').map((b) => b.id)).toEqual([2]);
    expect(chercherBoutiques(boutiques, 'annecy').map((b) => b.id)).toEqual([2]);
    expect(chercherBoutiques(boutiques, 'lac').map((b) => b.id)).toEqual([2]);
    expect(chercherBoutiques(null, 'x')).toEqual([]);
  });

  test('exercices : nom traduit et muscle', () => {
    const ex = [
      { id: 'squat', muscle: 'quadriceps' },
      { id: 'curl', muscle: 'biceps' },
    ];
    const noms = { squat: 'Squat barre', curl: 'Curl haltères' };
    const r = chercherExercices(
      ex,
      'halteres',
      (id) => noms[id],
      (m) => m
    );
    expect(r.map((x) => x.id)).toEqual(['curl']);
    expect(r[0].libelle).toBe('Curl haltères');
    expect(
      chercherExercices(
        ex,
        'quadri',
        (id) => noms[id],
        (m) => m
      ).map((x) => x.id)
    ).toEqual(['squat']);
  });
});

describe('regroupement', () => {
  test('ordre fixe, sections vides retirees, 4 au plus, « Voir tout » au dela', () => {
    const r = grouperResultats({
      exercices: [1],
      produits: [1, 2, 3, 4, 5],
      boutiques: [],
      recettes: [1, 2],
    });
    expect(r.map((g) => g.cle)).toEqual(['produits', 'recettes', 'exercices']);
    expect(r[0]).toEqual({ cle: 'produits', items: [1, 2, 3, 4], total: 5, plus: true });
    expect(r[1].plus).toBe(false);
    expect(SECTIONS).toEqual(['produits', 'boutiques', 'recettes', 'exercices']);
  });

  test('total fourni plus grand que la liste (recettes du catalogue)', () => {
    const r = grouperResultats({ recettes: [1, 2] }, 4, { recettes: 120 });
    expect(r[0]).toEqual({ cle: 'recettes', items: [1, 2], total: 120, plus: true });
  });

  test('entrees invalides', () => {
    expect(grouperResultats(null)).toEqual([]);
    expect(grouperResultats({ produits: 'x' })).toEqual([]);
  });
});

describe('recherches recentes', () => {
  test('ajout en tete, doublon (casse, accents) retire, 8 au plus', () => {
    let l = [];
    for (let i = 0; i < 10; i++) l = ajouterRecent(l, `mot ${i}`);
    expect(l).toHaveLength(MAX_RECENTS);
    expect(l[0]).toBe('mot 9');
    l = ajouterRecent(['Crème', 'pain'], '  creme ');
    expect(l).toEqual(['creme', 'pain']);
    expect(ajouterRecent(['a'], '   ')).toEqual(['a']);
  });

  test('retrait et lecture tolerante', () => {
    expect(retirerRecent(['pain', 'Lait'], 'lait')).toEqual(['pain']);
    expect(lireRecents('pas du json')).toEqual([]);
    expect(lireRecents('{"a":1}')).toEqual([]);
    expect(lireRecents(['a', '', 3, 'A', 'b'])).toEqual(['a', 'b']);
  });

  test('stockage : enregistre, relit, efface', async () => {
    await enregistrerRecents(['pain', 'lait']);
    expect(await chargerRecents()).toEqual(['pain', 'lait']);
    await enregistrerRecents([]);
    expect(mockStore.has(CLE_RECENTS)).toBe(false);
    expect(await chargerRecents()).toEqual([]);
  });
});

describe('ajout a Ma liste', () => {
  test('nouvel article, meme nom additionne, article barre remis a 1', () => {
    const idGen = () => 'id1';
    let r = ajouterArticle([], ' Pain ', idGen);
    expect(r.ajoute).toBe(true);
    expect(r.items).toEqual([
      { id: 'id1', name: 'Pain', qty: 1, unit: 'u', crossed: false, selected: true },
    ]);
    r = ajouterArticle(r.items, 'pain', idGen);
    expect(r.ajoute).toBe(false);
    expect(r.items[0].qty).toBe(2);
    r = ajouterArticle([{ id: 'x', name: 'Lait', qty: 3, crossed: true }], 'lait');
    expect(r.items[0]).toMatchObject({ qty: 1, crossed: false, selected: true });
    expect(ajouterArticle([], '').items).toEqual([]);
  });

  test('ecrit la liste active et son miroir ; refuse une liste partagee', async () => {
    expect(await ajouterALaListe('Pain')).toBe('ok');
    expect(JSON.parse(mockStore.get('SG_ITEMS__default'))[0].name).toBe('Pain');
    expect(JSON.parse(mockStore.get('SG_ITEMS'))[0].name).toBe('Pain');

    mockStore.set('SG_ACTIVE_LIST', 'p1');
    mockStore.set('SG_LISTS', JSON.stringify([{ id: 'p1', shared: true }]));
    expect(await ajouterALaListe('Lait')).toBe('partagee');
    expect(await ajouterALaListe('  ')).toBe('vide');
  });
});

describe('fiche demandee', () => {
  test('gardee jusqu a ce que Menus la prenne, filtree par type', () => {
    expect(demanderFiche('autre', 'x')).toBe(false);
    expect(demanderFiche('recette', 'r1')).toBe(true);
    expect(prendreFiche('exercice')).toBeNull();
    expect(prendreFiche('recette')).toEqual({ type: 'recette', id: 'r1' });
    expect(prendreFiche()).toBeNull();
  });

  test('expire si personne ne la prend a temps', () => {
    expect(demanderFiche('exercice', 'e1', 1000)).toBe(true);
    expect(prendreFiche('exercice', 1000 + DUREE_FICHE_MS + 1)).toBeNull();
    expect(prendreFiche('exercice', 1000)).toBeNull();
    demanderFiche('exercice', 'e2', 1000);
    expect(prendreFiche('exercice', 1000 + DUREE_FICHE_MS)).toEqual({ type: 'exercice', id: 'e2' });
  });
});
