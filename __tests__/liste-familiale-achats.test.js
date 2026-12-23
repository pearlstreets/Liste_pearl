// Liste familiale achetable : provenance d'un article du panier, coche après paiement (la bonne liste
// seulement), listes nommées reçues en lecture seule. Aucun appel réel.
import fs from 'fs';
import path from 'path';

const mockStore = {};
const mockEmis = [];
const mockEdit = jest.fn(async () => ({ ok: true, status: 200 }));
const mockReconcilier = jest.fn(async () => ({ ok: true, changed: false }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
  setItem: jest.fn(async (k, v) => { mockStore[k] = v; }),
  removeItem: jest.fn(async (k) => { delete mockStore[k]; }),
}));
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: (e) => mockEmis.push(e) } }));
jest.mock('../services/sharedLists', () => ({ editSharedList: (...a) => mockEdit(...a) }));
jest.mock('../lib/listesCompte', () => ({ KEY_LISTS: 'SG_LISTS', reconcilierListes: () => mockReconcilier() }));

import { cocherAchats } from '../lib/cocherAchats';
import { DELAI_PROVENANCE_MS, unirProvenance, sansProvenance, provenanceArticle, cochesAFaire } from '../lib/provenanceAchat';
import { ajouterAuPanier, champsCommande } from '../lib/panier';
import { fusionner, reserver, liberer, comparerAvantPaiement, corpsEnvoi, lignesVues, intentions } from '../lib/panierCommun';
import { separerArticlesPayes } from '../lib/commandeRetrait';
import { appliquerEcarts } from '../lib/variantes';
import { lireFile } from '../lib/fileEnvois';
import { listesRecues, partageModifiable, origineListeRecue, articlesAComparer } from '../screens/list/logiqueListe';

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
const art = (productId, o = {}) => ({ name: `Produit ${productId}`, shop: 'B9', productId, companyId: 9, qty: 1, price: 2, ...o });
const recue = (nom, t = Date.now()) => ({ listId: 'partage:4', ownerId: 12, nom, t });
const mienne = (nom, listId = 'default', t = Date.now()) => ({ listId, nom, t });
const ligne = (cartId, productId, o = {}) => ({ cartId, productId, companyId: 9, qty: 1, price: 2, name: 'srv', shop: 'B9', composition: '', orderTypeKey: 2, date: null, creneau: '', ...o });
const poserListe = (id, items) => { mockStore[`SG_ITEMS__${id}`] = JSON.stringify(items); };
const liste = (id) => JSON.parse(mockStore[`SG_ITEMS__${id}`]);

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockEmis.length = 0;
  mockEdit.mockReset().mockResolvedValue({ ok: true, status: 200 });
  mockReconcilier.mockClear();
});

describe('provenance', () => {
  test('posée d\'après l\'article de liste, rien pour une liste nommée reçue', () => {
    expect(provenanceArticle({ name: ' Lait ', listId: 'partage:4', ownerId: 12 }, 5)).toEqual([{ listId: 'partage:4', ownerId: 12, nom: 'Lait', t: 5 }]);
    expect(provenanceArticle({ name: 'Lait', listId: 'default' }, 5)).toEqual([{ listId: 'default', nom: 'Lait', t: 5 }]);
    expect(provenanceArticle({ name: 'Lait', listId: 'partage:4:vac' }, 5)).toEqual([]);
    expect(provenanceArticle({ name: 'Lait' })).toEqual([]);
    expect(provenanceArticle(undefined)).toEqual([]);
  });
  test('réunie sans doublon, la date la plus récente gardée', () => {
    expect(unirProvenance([mienne('Lait', 'default', 1)], [mienne('lait ', 'default', 9), mienne('Lait', 'a', 2), null, {}]))
      .toEqual([mienne('lait ', 'default', 9), mienne('Lait', 'a', 2)]);
    expect(unirProvenance(undefined, 'x')).toEqual([]);
  });
  test('même produit ajouté depuis deux listes : les deux sont gardées', () => {
    const p = ajouterAuPanier([art(1, { achat: [mienne('Lait')] })], [art(1, { achat: [recue('Lait demi')] }), art(2)]);
    expect(p[0].qty).toBe(2);
    expect(p[0].achat.map((a) => a.nom)).toEqual(['Lait', 'Lait demi']);
    expect('achat' in p[1]).toBe(false);
  });
});

describe('provenance dans le panier du compte', () => {
  const achat = [recue('Lait', 1)];
  test('survit à la relecture, même quand deux lignes se rejoignent', () => {
    const out = fusionner([art(1, { achat }), art(1, { achat: [mienne('Lait', 'default', 2)] })], [ligne(5, 1)], [], '7');
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ cartId: 5, achat: [achat[0], mienne('Lait', 'default', 2)] });
  });
  test('survit à la mise de côté d\'une commande et à sa reprise', () => {
    const mis = reserver([art(1, { cartId: 5, achat })], [5], 88);
    expect(mis[0]).toMatchObject({ commande: 88, achat });
    expect(liberer(mis, [])[0].achat).toEqual(achat);
    const rejoint = liberer([...mis, art(1, { achat: [mienne('Lait', 'default', 2)] })], []);
    expect(rejoint).toHaveLength(1);
    expect(rejoint[0].achat).toHaveLength(2);
  });
  test('survit à la vérification avant paiement et aux écarts de stock', () => {
    const { articles } = comparerAvantPaiement([art(1, { achat })], [ligne(5, 1)]);
    expect(articles[0].achat).toEqual(achat);
    expect(appliquerEcarts([art(1, { achat })], null).commandes[0].achat).toEqual(achat);
  });
  test('n\'est jamais envoyée', () => {
    const it = art(1, { achat });
    expect(JSON.stringify([corpsEnvoi(it, null, 1, 2), lignesVues([it]), intentions([], [it], '7').entrees])).not.toMatch(/achat|partage:/);
  });
  test('articles payés : la provenance suit, la quantité restante ne coche plus', () => {
    const r = separerArticlesPayes([art(1, { qty: 3, achat })], { 0: true }, { companyId: 9, orderId: 1 }, [{ product_id: 1, quantity: 1, unit_price: 2 }]);
    expect(r.commandes[0].achat).toEqual(achat);
    expect(r.restants[0].qty).toBe(2);
    expect('achat' in r.restants[0]).toBe(false);
  });
  test('historique et « commander à nouveau » : aucune provenance', () => {
    expect('achat' in sansProvenance(art(1, { achat }))).toBe(false);
    expect('achat' in champsCommande(art(1, { achat }))).toBe(false);
  });
});

describe('coche après paiement', () => {
  test('liste reçue : une opération chez son propriétaire, ma liste intacte', async () => {
    poserListe('default', [{ id: 1, name: 'Lait' }]);
    await cocherAchats([art(1, { name: 'Lait bio 1 L', achat: [recue('Lait')] })]);
    expect(mockEdit.mock.calls).toEqual([[12, [{ op: 'toggle', name: 'Lait', crossed: true }]]]);
    expect(liste('default')[0].crossed).toBeUndefined();
    expect(mockEmis).toEqual([]);
  });
  test('ma liste : cochée et datée, le même nom ailleurs ne bouge pas', async () => {
    mockStore.SG_LISTS = JSON.stringify([{ id: 'default' }, { id: 'vac' }]);
    poserListe('default', [{ id: 1, name: 'Lait', selected: true }, { id: 2, name: 'Lait de coco' }]);
    poserListe('vac', [{ id: 3, name: 'Lait' }]);
    await cocherAchats([art(1, { achat: [mienne('lait')] })]);
    expect(liste('default')[0]).toMatchObject({ crossed: true, selected: false, crossedAt: expect.any(Number) });
    expect(liste('default')[1].crossed).toBeUndefined();
    expect(liste('vac')[0].crossed).toBeUndefined();
    expect(JSON.parse(mockStore.SG_ITEMS)).toEqual(liste('default'));
    expect((await lireFile()).maListe).toBe(true);
    expect(mockEmis).toEqual(['LISTS_UPDATED']);
    expect(mockEdit).not.toHaveBeenCalled();
  });
  test('liste nommée non ouverte : écrite sans toucher la liste active', async () => {
    mockStore.SG_LISTS = JSON.stringify([{ id: 'default' }, { id: 'vac' }]);
    mockStore.SG_ITEMS = 'intact';
    poserListe('vac', [{ id: 3, name: 'Lait' }]);
    await cocherAchats([art(1, { achat: [mienne('Lait', 'vac')] })]);
    expect(liste('vac')[0].crossed).toBe(true);
    expect(mockStore.SG_ITEMS).toBe('intact');
    expect(mockReconcilier).toHaveBeenCalledTimes(1);
  });
  test('liste supprimée, provenance trop ancienne ou article sans liste : rien', async () => {
    poserListe('default', [{ id: 1, name: 'Lait' }]);
    const vieux = Date.now() - DELAI_PROVENANCE_MS - 1;
    await cocherAchats([art(1, { achat: [mienne('Lait', 'partie'), mienne('Lait', 'default', vieux), recue('Lait', vieux)] }), art(2), null]);
    expect(liste('default')[0].crossed).toBeUndefined();
    expect(mockStore.SG_ITEMS__partie).toBeUndefined();
    expect(mockEdit).not.toHaveBeenCalled();
    expect(mockEmis).toEqual([]);
  });
  test('hors ligne : gardée ; partage retiré (403) : abandonnée', async () => {
    mockEdit.mockRejectedValueOnce(new Error('réseau'));
    await cocherAchats([art(1, { achat: [recue('Lait')] })]);
    expect((await lireFile()).lots).toHaveLength(1);
    mockEdit.mockResolvedValue({ ok: false, status: 403 });
    await cocherAchats([art(2, { achat: [recue('Pain')] })]);
    expect((await lireFile()).lots).toEqual([]);
  });
  test('liste illisible : ni écriture ni erreur', async () => {
    mockStore.SG_ITEMS__default = '{casse';
    await expect(cocherAchats([art(1, { achat: [mienne('Lait')] })])).resolves.toBeUndefined();
    expect(mockStore.SG_ITEMS__default).toBe('{casse');
  });
  test('regroupe par liste', () => {
    const r = cochesAFaire([art(1, { achat: [recue('Lait'), mienne('Lait')] }), art(2, { achat: [recue('Pain')] })]);
    expect(r).toEqual({ recues: [{ ownerId: 12, noms: ['Lait', 'Pain'] }], miennes: [{ listId: 'default', noms: ['Lait'] }] });
  });
});

describe('listes reçues', () => {
  const partages = [{ share_id: 4, can_edit: true, owner: { id: 12, name: 'Léa' }, items: [{ name: 'Lait' }],
    named_lists: [{ id: 'vac', name: 'Vacances', items: [{ id: null, name: 'Riz', qty: '2 kg', unit: '', crossed: false }, null] }, null] }];
  test('les listes nommées suivent leur propriétaire, en lecture seule', () => {
    const [ma, vac, ...reste] = listesRecues(partages);
    expect(reste).toEqual([]);
    expect(ma).toBe(partages[0]);
    expect(vac).toMatchObject({ share_id: '4:vac', nommee: true, nom: 'Vacances', owner: { name: 'Léa' } });
    expect(vac.items).toHaveLength(1);
    expect(partageModifiable(ma)).toBe(true);
    expect(partageModifiable(vac)).toBe(false);
    expect(listesRecues(null)).toEqual([]);
    expect(listesRecues([{ share_id: 1 }])).toEqual([{ share_id: 1 }]);
  });
  test('envoi vers Acheter : la liste d\'origine, une nommée ne coche rien', () => {
    const [ma, vac] = listesRecues(partages);
    expect(articlesAComparer(ma.items, origineListeRecue(ma))).toEqual([{ name: 'Lait', qty: 1, unit: 'u', listId: 'partage:4', ownerId: 12 }]);
    const [riz] = articlesAComparer(vac.items, origineListeRecue(vac));
    expect(riz).toEqual({ name: 'Riz', qty: 1, unit: 'u', listId: 'partage:4:vac' });
    expect(provenanceArticle(riz)).toEqual([]);
  });
});

describe('branchements', () => {
  test('Acheter ne coche plus rien à l\'ajout et garde la provenance', () => {
    const s = lire('screens/shop/ProductsScreen.js');
    expect(s).not.toMatch(/rayerDansLaListe|nomsDeListe|crossed: true/);
    expect(s).toMatch(/\}, si\.achat\);/);
    expect(s).toMatch(/if \(picked\.some\(x => x\.shopKey === shopKey && x\.name === real\.name\)\) return;/);
  });
  test('Panier : coche seulement une fois payé, historique sans provenance, « Changer » la garde', () => {
    const s = lire('screens/cart/CartScreen.js');
    expect(s.match(/cocherAchats\(/g)).toHaveLength(2);
    expect(s).toMatch(/if \(opts\.paid === true\) cocherAchats\(commandes\);/);
    expect(s.match(/items: commandes\.map\(sansProvenance\)/g)).toHaveLength(2);
    expect(s).toMatch(/\}, ancien\.achat\);/);
    const paye = s.slice(s.indexOf('const enregistrerCommandePayee'));
    expect(paye.indexOf('lot.ids.has(')).toBeLessThan(paye.indexOf('cocherAchats(commandes)'));
  });
  test('Ma liste : le bouton compare aussi une liste reçue, jamais avec mes articles', () => {
    const s = lire('screens/list/ListScreen.js');
    expect(s).toMatch(/itemsToSend = readOnly \? articlesAEnvoyer\(sourceItems, null\)/);
    expect(s).toMatch(/const barreBasVisible = itemsToSend\.length > 0 && !clavierOuvert;/);
    expect(s).toMatch(/if \(!readOnly\) return articlesAComparer\(itemsToSend, \{ listId: activeListId \}\);/);
  });
  test('partager une liste nommée : listes puis « Ma liste » envoyées avant l\'activation', () => {
    const s = lire('screens/list/ListScreen.js');
    const f = s.slice(s.indexOf('const changerPartageListe'));
    const ordre = ['reconcilierListes()', 'flushMenusSync(', 'reprendreMaListe()', 'partagerListeNommee('].map((x) => f.indexOf(x));
    expect(ordre.every((i) => i > 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    expect(lire('services/sharedLists.js')).toMatch(/apiPost\('\/users\/list-share\/lists\/'/);
  });
});
