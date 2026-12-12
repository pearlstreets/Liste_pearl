jest.mock('../services/api', () => ({ apiGet: jest.fn(), apiPost: jest.fn(), apiJsonWithStatus: jest.fn() }));
import { nettoyerDrive, driveComplet, corpsDrive, arriveePossible, driveActifBoutique, lireDriveCommande } from '../lib/drive';
import { fusionnerHistorique, commandeDepuisServeur } from '../lib/historiqueServeur';
import { listeCommandesServeur } from '../services/orders';
import { cleanListes, fusionnerListes, unirListes } from '../lib/menus/listes';

describe('drive', () => {
  test('saisie nettoyée et bornée', () => {
    const d = nettoyerDrive({ plaque: ' ab-123-cd  ', vehicule: 'x'.repeat(80), place: null });
    expect(d.plaque).toBe('AB-123-CD');
    expect(d.vehicule).toHaveLength(40);
    expect(driveComplet({ plaque: 'A', vehicule: '' })).toBe(false);
    expect(corpsDrive({ plaque: 'A', vehicule: 'B' })).toEqual({ plaque: 'A', vehicule: 'B' });
    expect(driveActifBoutique({})).toBe(false);
    expect(driveActifBoutique({ drive_active: true })).toBe(true);
  });
  test('bouton arrivé', () => {
    const o = { marketplaceOrderIds: [5], drive: { plaque: 'A', vehicule: 'B', arrive_le: null } };
    expect(arriveePossible(o, {})).toBe(true);
    expect(arriveePossible(o, { 5: { status: 'completed' } })).toBe(false);
    expect(arriveePossible({ ...o, drive: { ...o.drive, arrive_le: '2026-01-01' } }, {})).toBe(false);
    expect(arriveePossible({ marketplaceOrderIds: [5] }, {})).toBe(false);
    expect(lireDriveCommande({ drive: 'oups' })).toBeNull();
  });
});

describe('historique serveur', () => {
  const srv = (id, extra = {}) => ({ order_id: id, status: 'accepted', created_at: '2026-12-01T10:00:00Z', total_price: 12.5, delivery_method: 'click_collect', company: { company_id: 3, company_name: 'Boutique' }, products: [{ product_id: 9, product_name: 'Pain', quantity: 2, price: 1.5 }], ...extra });
  test('format réel { orders } lu', () => {
    expect(listeCommandesServeur({ orders: [srv(1)] })).toHaveLength(1);
    expect(listeCommandesServeur(null)).toEqual([]);
  });
  test('fusion sans doublon ni perte', () => {
    const local = [{ id: 111, date: '2026-12-05T10:00:00Z', marketplaceOrderIds: [1], items: [] }, { id: 222, date: '2026-12-06T10:00:00Z', items: [] }];
    const r = fusionnerHistorique(local, [srv(1), srv(2), srv(3, { status: 'awaiting_payment' })]);
    expect(r.change).toBe(true);
    expect(r.liste.map((o) => o.id)).toEqual([222, 111, 2]);
    expect(fusionnerHistorique(r.liste, [srv(1), srv(2)]).change).toBe(false);
  });
  test('limite 200 et drive complété', () => {
    const local = Array.from({ length: 205 }, (_, i) => ({ id: i, date: new Date(2026, 0, 1 + (i % 28)).toISOString() }));
    expect(fusionnerHistorique(local, []).liste.length).toBe(200);
    const r = fusionnerHistorique([{ id: 1, date: 'x', marketplaceOrderIds: [7] }], [srv(7, { drive: { plaque: 'A', vehicule: 'B', place: '', arrive_le: null } })]);
    expect(r.liste[0].drive.plaque).toBe('A');
    expect(commandeDepuisServeur({})).toBeNull();
  });
});

describe('listes nommées sur le compte', () => {
  const art = (id, name, qty = 1) => ({ id, name, qty, unit: 'u', crossed: false, selected: true });
  test('fusion par liste et par article, suppression marquée', () => {
    const B = cleanListes({ listes: { a: { name: 'A', items: [art('1', 'lait'), art('2', 'pain')] }, b: { name: 'B', items: [] } } });
    const L = cleanListes({ listes: { a: { name: 'A', items: [art('1', 'lait')] } } }); // pain et liste b supprimés ici
    const S = cleanListes({ listes: { a: { name: 'A', items: [art('1', 'lait'), art('2', 'pain'), art('3', 'riz')] }, b: { name: 'B', items: [] }, c: { name: 'C', items: [] } } });
    const R = fusionnerListes(L, S, B, 1000);
    expect(Object.keys(R.listes).sort()).toEqual(['a', 'c']);
    expect(R.supprimees.b).toBe(1000);
    expect(R.listes.a.items.map((i) => i.name)).toEqual(['lait', 'riz']);
  });
  test('union de deux versions et formats illisibles', () => {
    const u = unirListes({ listes: { a: { name: 'A', items: [art('1', 'lait')] } } }, { listes: { a: { name: 'A', items: [art('2', 'pain')] } }, supprimees: { z: 5 } });
    expect(u.listes.a.items).toHaveLength(2);
    expect(cleanListes('oups')).toEqual({ v: 1, listes: {}, supprimees: {} });
    expect(Object.keys(cleanListes({ listes: { default: { items: [] }, __proto__: { x: 1 } } }).listes)).toEqual([]);
  });
});
