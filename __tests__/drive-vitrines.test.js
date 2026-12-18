import { vitrinesDrive, driveActifPourCategorie, idInterneCommande, driveDetailCommande, driveComplet, corpsDrive } from '../lib/drive';
import { lireInfosBoutique } from '../screens/cart/parcours/logique';

const details = (vitrines) => ({ status: true, data: { id: 7, companyName: 'B', categoryStores: vitrines } });

describe('drive : boutique qui le propose (vitrines)', () => {
  it('lit categoryStores sous data, slug normalisé', () => {
    expect(vitrinesDrive(details([{ storeCategorySlug: 'Food-Drink', drive_active: true }, null]))).toEqual([{ slug: 'food_drink', drive: true }]);
    expect(vitrinesDrive({ categoryStores: [{ storeCategorySlug: 'x' }] })).toEqual([{ slug: 'x', drive: false }]);
    expect(vitrinesDrive(null)).toEqual([]);
    expect(vitrinesDrive({ data: { categoryStores: 'oups' } })).toEqual([]);
  });

  it('vitrine de la catégorie de l’article, sinon n’importe quelle vitrine', () => {
    const info = lireInfosBoutique(details([
      { storeCategorySlug: 'food_drink', drive_active: false },
      { storeCategorySlug: 'product_purchase', drive_active: true },
    ]));
    expect(driveActifPourCategorie(info, 'product_purchase')).toBe(true);
    expect(driveActifPourCategorie(info, 'food_drink')).toBe(false);
    expect(driveActifPourCategorie(info, 'beauty')).toBe(true);
  });

  it('aucune vitrine au drive (cas actuel) : rien de proposé', () => {
    const info = lireInfosBoutique(details([{ storeCategorySlug: 'product_purchase', drive_active: false }]));
    expect(driveActifPourCategorie(info, 'product_purchase')).toBe(false);
    expect(driveActifPourCategorie(lireInfosBoutique(details([])), 'product_purchase')).toBe(false);
    expect(driveActifPourCategorie(null, 'product_purchase')).toBe(false);
  });
});

describe('drive : validation et corps envoyé', () => {
  it('plaque et véhicule obligatoires, place facultative', () => {
    expect(driveComplet({ plaque: ' ', vehicule: 'Clio' })).toBe(false);
    expect(driveComplet({ plaque: 'ab-1', vehicule: '' })).toBe(false);
    expect(driveComplet({ plaque: 'ab-1', vehicule: 'Clio' })).toBe(true);
    expect(corpsDrive({ plaque: ' ab-123-cd ', vehicule: ' Clio   grise ', place: '' })).toEqual({ plaque: 'AB-123-CD', vehicule: 'Clio grise' });
    expect(corpsDrive({ plaque: 'A'.repeat(20), vehicule: 'V', place: 'P12' })).toEqual({ plaque: 'A'.repeat(15), vehicule: 'V', place: 'P12' });
  });
});

describe('drive : détail serveur de la commande', () => {
  it('identifiant interne et arrivée', () => {
    const res = { statusCode: 200, data: { order_id: 'I6TLE3SJ4P', internal_id: 4512, drive: { plaque: 'AB', vehicule: 'Clio', place: '', arrive_le: '2026-12-18T10:00:00Z' } } };
    expect(idInterneCommande(res)).toBe(4512);
    expect(idInterneCommande({ data: { internal_id: '88' } })).toBe(88);
    expect(idInterneCommande({ data: { internal_id: 'I6TLE3SJ4P' } })).toBeNull();
    expect(idInterneCommande(null)).toBeNull();
    expect(driveDetailCommande(res)).toMatchObject({ plaque: 'AB', vehicule: 'Clio', arrive_le: '2026-12-18T10:00:00Z' });
    expect(driveDetailCommande({ data: { internal_id: 1, drive: null } })).toBeNull();
  });
});
