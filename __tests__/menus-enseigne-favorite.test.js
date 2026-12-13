jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));

import {
  FAVORITE_KEY,
  EXPRESS_STORE_KEY,
  normalizeFavorite,
  loadFavorite,
  saveFavorite,
  onFavoriteChange,
  favoriteActions,
} from '../lib/menus/enseigneFavorite';
import { registerPartner, unregisterPartner } from '../lib/menus/enseignes';

function memoire(init = {}) {
  const data = { ...init };
  return {
    data,
    getItem: jest.fn(async (k) => (k in data ? data[k] : null)),
    setItem: jest.fn(async (k, v) => {
      data[k] = v;
    }),
  };
}

describe('normalizeFavorite', () => {
  test('valeurs propres', () => {
    expect(normalizeFavorite({ id: 'auchan', mode: 'drive' })).toEqual({ id: 'auchan', mode: 'drive' });
    expect(normalizeFavorite({ id: 'pearl', mode: 'magasin' })).toEqual({ id: 'pearl', mode: 'magasin' });
  });
  test('mode absent ou non proposé par l’enseigne : premier mode de l’enseigne', () => {
    expect(normalizeFavorite({ id: 'lidl', mode: 'drive' })).toEqual({ id: 'lidl', mode: 'magasin' });
    expect(normalizeFavorite({ id: 'monoprix' })).toEqual({ id: 'monoprix', mode: 'livraison' });
    expect(normalizeFavorite({ id: 'pearl' })).toEqual({ id: 'pearl', mode: 'livraison' });
  });
  test('id inconnu ou retiré : le mode reste, l’id tombe', () => {
    expect(normalizeFavorite({ id: 'casino', mode: 'drive' })).toEqual({ id: null, mode: 'drive' });
    expect(normalizeFavorite({ id: 'casino' })).toBeNull();
  });
  test('données abîmées', () => {
    expect(normalizeFavorite(null)).toBeNull();
    expect(normalizeFavorite('auchan')).toBeNull();
    expect(normalizeFavorite({ id: 3, mode: 'x' })).toBeNull();
  });
});

describe('loadFavorite', () => {
  test('rien d’enregistré : null', async () => {
    expect(await loadFavorite(memoire())).toBeNull();
  });
  test('ancien choix du Menu en une phrase repris (rien n’est perdu)', async () => {
    const st = memoire({ [EXPRESS_STORE_KEY]: JSON.stringify({ mode: 'drive', id: 'leclerc' }) });
    expect(await loadFavorite(st)).toEqual({ id: 'leclerc', mode: 'drive' });
  });
  test('la favorite passe avant l’ancien choix', async () => {
    const st = memoire({
      [FAVORITE_KEY]: JSON.stringify({ mode: 'livraison', id: 'monoprix' }),
      [EXPRESS_STORE_KEY]: JSON.stringify({ mode: 'drive', id: 'leclerc' }),
    });
    expect(await loadFavorite(st)).toEqual({ id: 'monoprix', mode: 'livraison' });
  });
  test('favorite retirée : ancien choix valable, sinon le mode seul', async () => {
    const st = memoire({
      [FAVORITE_KEY]: JSON.stringify({ mode: 'drive', id: 'disparue' }),
      [EXPRESS_STORE_KEY]: JSON.stringify({ mode: 'livraison', id: 'auchan' }),
    });
    expect(await loadFavorite(st)).toEqual({ id: 'auchan', mode: 'livraison' });
    const st2 = memoire({ [FAVORITE_KEY]: JSON.stringify({ mode: 'drive', id: 'disparue' }) });
    expect(await loadFavorite(st2)).toEqual({ id: null, mode: 'drive' });
  });
  test('JSON cassé ou stockage qui jette : jamais d’erreur', async () => {
    expect(await loadFavorite(memoire({ [FAVORITE_KEY]: '{oups', [EXPRESS_STORE_KEY]: 'null' }))).toBeNull();
    const casse = { getItem: jest.fn(async () => { throw new Error('io'); }) };
    expect(await loadFavorite(casse)).toBeNull();
  });
  test('stockage par défaut (AsyncStorage) utilisable', async () => {
    expect(await loadFavorite()).toBeNull();
  });
});

describe('saveFavorite', () => {
  test('écrit les deux clés et prévient les écrans', async () => {
    const st = memoire();
    const vus = [];
    const off = onFavoriteChange((v) => vus.push(v));
    const v = await saveFavorite({ id: 'carrefour', mode: 'drive' }, st);
    off();
    expect(v).toEqual({ id: 'carrefour', mode: 'drive' });
    expect(JSON.parse(st.data[FAVORITE_KEY])).toEqual(v);
    expect(JSON.parse(st.data[EXPRESS_STORE_KEY])).toEqual(v);
    expect(vus).toEqual([v]);
    expect(await loadFavorite(st)).toEqual(v);
  });
  test('id inconnu : rien d’écrit', async () => {
    const st = memoire();
    expect(await saveFavorite({ id: 'inconnue', mode: 'drive' }, st)).toBeNull();
    expect(st.setItem).not.toHaveBeenCalled();
  });
  test('écriture qui échoue ou écouteur qui plante : pas d’erreur', async () => {
    const st = { setItem: jest.fn(async () => { throw new Error('plein'); }) };
    const off = onFavoriteChange(() => { throw new Error('écran'); });
    await expect(saveFavorite({ id: 'pearl', mode: 'livraison' }, st)).resolves.toEqual({
      id: 'pearl',
      mode: 'livraison',
    });
    off();
  });
  test('désabonnement', async () => {
    const fn = jest.fn();
    const off = onFavoriteChange(fn);
    off();
    await saveFavorite({ id: 'auchan', mode: 'drive' }, memoire());
    expect(fn).not.toHaveBeenCalled();
    expect(typeof onFavoriteChange(null)).toBe('function');
  });
});

describe('favoriteActions', () => {
  test('Pearl ou rien : comportement Pearl, aucune action enseigne', () => {
    for (const f of [null, { id: 'pearl', mode: 'drive' }, { id: 'disparue', mode: 'drive' }]) {
      expect(favoriteActions(f)).toEqual({ kind: 'pearl', enseigne: null, searchUrl: null, siteUrl: null });
    }
  });
  test('enseigne avec site de courses : recherche par article et site', () => {
    const a = favoriteActions({ id: 'auchan', mode: 'drive' });
    expect(a.kind).toBe('enseigne');
    expect(a.enseigne.name).toBe('Auchan');
    expect(a.searchUrl('crème fraîche')).toBe('https://www.auchan.fr/recherche?text=cr%C3%A8me%20fra%C3%AEche');
    expect(a.siteUrl).toBe('https://www.auchan.fr/');
  });
  test('magasin ou enseigne sans recherche : pas de recherche, site gardé', () => {
    const lidl = favoriteActions({ id: 'lidl', mode: 'magasin' });
    expect(lidl.searchUrl).toBeNull();
    expect(lidl.siteUrl).toBe('https://www.lidl.fr/');
  });
  test('partenaire sans recherche ni site : aucune action proposée', () => {
    registerPartner('carrefour', { capabilities: { cart: true } });
    try {
      const a = favoriteActions({ id: 'carrefour', mode: 'drive' });
      expect(a.searchUrl).toBeNull();
      expect(a.siteUrl).toBeNull();
    } finally {
      unregisterPartner('carrefour');
    }
  });
});
