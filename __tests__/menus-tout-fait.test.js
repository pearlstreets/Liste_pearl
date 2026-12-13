// « Le faire moi-même » ou « L'acheter tout fait » (lib/menus/toutFait.js) et affiliation éteinte par
// défaut (lib/menus/enseignes.js).
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  DeviceEventEmitter: { emit: jest.fn() },
  Linking: { openURL: jest.fn(async () => true) },
}));

// stockage en mémoire (même forme que l'API d'AsyncStorage)
jest.mock('@react-native-async-storage/async-storage', () => {
  let m = {};
  return {
    getItem: jest.fn(async (k) => (k in m ? m[k] : null)),
    setItem: jest.fn(async (k, v) => {
      m[k] = String(v);
    }),
    removeItem: jest.fn(async (k) => {
      delete m[k];
    }),
    clear: jest.fn(async () => {
      m = {};
    }),
    multiGet: jest.fn(async (ks) => ks.map((k) => [k, k in m ? m[k] : null])),
  };
});
import {
  estAchetable,
  termeAchat,
  chargerFavoris,
  basculerFavori,
  enseignesTriees,
  liensEnseigne,
  ajouterToutFait,
  FAVORIS_KEY,
} from '../lib/menus/toutFait';
import {
  ENSEIGNES,
  AWIN,
  AWIN_ANNONCEURS,
  affiliationActive,
  withAffiliate,
  lienAwin,
} from '../lib/menus/enseignes';
import { readMyLists, listItemsKey } from '../lib/menus/listBridge';

beforeEach(async () => {
  await AsyncStorage.clear();
  AWIN.editeur = '';
  AWIN.autorisees = [];
});

describe('recettes concernées', () => {
  test('viennoiseries reconnues au titre, plats non', () => {
    expect(estAchetable({ id: 'x', course: 'petit-dejeuner' }, 'Croissants au beurre')).toBe(true);
    expect(estAchetable({ id: 'x', course: 'petit-dejeuner' }, 'Pains au chocolat maison')).toBe(
      true
    );
    expect(estAchetable({ id: 'x', course: 'dessert' }, 'Kouign-amann breton')).toBe(true);
    expect(
      estAchetable({ id: 'x', course: 'plat', ingredients: [] }, 'Poulet rôti aux herbes')
    ).toBe(false);
    expect(estAchetable({ id: 'x', course: 'boisson' }, 'Chocolat chaud viennois')).toBe(false);
    expect(estAchetable({ id: 'x', course: 'plat', ingredients: [] }, 'Baozi, brioches vapeur au porc')).toBe(false);
    expect(estAchetable(null, 'Croissant')).toBe(false);
  });
  test('gâteau d’après le type de repas et la sous-catégorie', () => {
    expect(estAchetable({ id: 'perso', course: 'dessert', sub: 'gateaux' }, 'Mon gâteau')).toBe(
      true
    );
  });
});

describe('nom à acheter', () => {
  test('coupe à la première virgule ou parenthèse', () => {
    expect(termeAchat('Baguette tradition, au levain')).toBe('Baguette tradition');
    expect(termeAchat('Brioche (version rapide)')).toBe('Brioche');
    expect(termeAchat('')).toBe('');
  });
  test('reste court', () => {
    const t = termeAchat('Gâteau très long avec beaucoup de mots qui ne finit jamais vraiment ici');
    expect(t.length).toBeLessThanOrEqual(48);
    expect(t.endsWith(' ')).toBe(false);
  });
});

describe('favoris', () => {
  test('aucun choix : l’enseigne favorite de Courses devient le premier favori', async () => {
    await AsyncStorage.setItem(
      'menus.enseigne.favorite',
      JSON.stringify({ id: 'leclerc', mode: 'drive' })
    );
    expect(await chargerFavoris()).toEqual(['leclerc']);
  });
  test('ajout, retrait, ordre, ids inconnus écartés', async () => {
    let f = await basculerFavori('coursesu', []);
    f = await basculerFavori('lidl', f);
    expect(f).toEqual(['coursesu', 'lidl']);
    expect(JSON.parse(await AsyncStorage.getItem(FAVORIS_KEY))).toEqual(['coursesu', 'lidl']);
    f = await basculerFavori('coursesu', f);
    expect(await chargerFavoris()).toEqual(['lidl']);
    await AsyncStorage.setItem(FAVORIS_KEY, JSON.stringify(['inconnue', 'auchan', 'auchan']));
    expect(await chargerFavoris()).toEqual(['auchan']);
    await AsyncStorage.setItem(FAVORIS_KEY, '{illisible');
    expect(await chargerFavoris()).toEqual([]);
  });
  test('favorites en tête, toutes les enseignes une fois', () => {
    const l = enseignesTriees(['lidl', 'coursesu']);
    expect(l[0].id).toBe('lidl');
    expect(l[1].id).toBe('coursesu');
    expect(new Set(l.map((e) => e.id)).size).toBe(ENSEIGNES.length);
  });
});

describe('liens publics', () => {
  test('Courses U : recherche, drive, livraison, magasin', () => {
    const l = liensEnseigne('coursesu', 'Pain de mie');
    expect(l.chercher).toBe('https://www.coursesu.com/recherche?q=Pain%20de%20mie');
    expect(l.drive).toBe('https://www.coursesu.com/');
    expect(l.livraison).toBe('https://www.coursesu.com/');
    expect(l.magasin).toMatch(/Courses%20U/);
  });
  test('Lidl : magasin seulement', () => {
    const l = liensEnseigne('lidl', 'Croissant');
    expect(l).toMatchObject({ chercher: null, drive: null, livraison: null });
    expect(l.magasin).toMatch(/Lidl/);
  });
  test('chaque enseigne a au moins un moyen de commander ou d’y aller', () => {
    for (const e of ENSEIGNES) {
      const l = liensEnseigne(e, 'Baguette');
      expect(l.magasin).toBeTruthy();
      for (const u of [l.chercher, l.drive, l.livraison].filter(Boolean))
        expect(u).toMatch(/^https:\/\//);
    }
  });
  test('enseigne inconnue : aucun lien', () => {
    expect(liensEnseigne('nulle', 'x')).toEqual({
      chercher: null,
      drive: null,
      livraison: null,
      magasin: null,
    });
  });
});

describe('affiliation éteinte par défaut', () => {
  test('sans identifiant d’éditeur : lien direct, rien d’affilié', () => {
    for (const e of ENSEIGNES) expect(affiliationActive(e.id)).toBe(false);
    expect(withAffiliate('coursesu', 'https://www.coursesu.com/')).toBe(
      'https://www.coursesu.com/'
    );
  });
  test('identifiant sans candidature acceptée : toujours éteint', () => {
    AWIN.editeur = '12345';
    expect(affiliationActive('coursesu')).toBe(false);
    expect(liensEnseigne('coursesu', 'Pain').drive).toBe('https://www.coursesu.com/');
  });
  test('identifiant et candidature acceptée : lien Awin officiel', () => {
    AWIN.editeur = '12345';
    AWIN.autorisees = ['coursesu'];
    expect(AWIN_ANNONCEURS.coursesu).toBe(13594);
    expect(affiliationActive('coursesu')).toBe(true);
    expect(liensEnseigne('coursesu', 'Pain').drive).toBe(
      `https://www.awin1.com/cread.php?awinmid=13594&awinaffid=12345&ued=${encodeURIComponent('https://www.coursesu.com/')}`
    );
    // enseigne sans annonceur Awin connu : jamais de faux lien affilié
    AWIN.autorisees = ['leclerc'];
    expect(affiliationActive('leclerc')).toBe(false);
    expect(withAffiliate('leclerc', 'https://www.e.leclerc/')).toBe('https://www.e.leclerc/');
  });
  test('lienAwin refuse un éditeur vide', () => {
    expect(lienAwin(13594, '  ', 'https://x.test/')).toBeNull();
  });
});

describe('Ma Liste', () => {
  test('l’article tout fait part dans la liste active, sa quantité monte s’il y est déjà', async () => {
    expect(await ajouterToutFait('g-1', 'Baguette')).toBe('ok');
    expect(await ajouterToutFait('g-1', 'Baguette')).toBe('ok');
    const { activeId } = await readMyLists();
    const items = JSON.parse(await AsyncStorage.getItem(listItemsKey(activeId)));
    const b = items.filter((x) => x.name === 'Baguette');
    expect(b).toHaveLength(1);
    expect(b[0].qty).toBe(2);
  });
  test('nom vide : rien n’est ajouté', async () => {
    expect(await ajouterToutFait('g-1', '  ')).toBe('empty');
  });
});
