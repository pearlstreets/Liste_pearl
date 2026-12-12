import { libelleDetail } from '../lib/libelleDetail';
import { sansMotRepete } from '../lib/adresse';
import { formatSavedAddress } from '../screens/cart/adresses';
import { rayonsDuPanier, panierNonVide } from '../screens/cart/parcours/rayonsPanier';
import fr from '../locales/fr.json';

describe('catégorie anglaise dans le panier', () => {
  const t = (key, opts) => {
    const [ns, ...reste] = key.split('.');
    const v = (fr[ns] || {})[reste.join('.')];
    return typeof v === 'string' ? v : opts.defaultValue;
  };
  it('traduit « Grocery » par la clé de sous-catégorie', () => {
    expect(libelleDetail('Grocery', t)).toBe(fr.subcategories.grocery);
    expect(libelleDetail('Art galleries', t)).toBe(fr.subcategories.art_galleries);
  });
  it('laisse intact un format ou un libellé inconnu', () => {
    expect(libelleDetail('Pièce', t)).toBe('Pièce');
    expect(libelleDetail('1kg', t)).toBe('1kg');
    expect(libelleDetail('Truc inconnu', t)).toBe('Truc inconnu');
  });
});

describe('adresse sans doublon', () => {
  it('retire une ville de plusieurs mots répétée', () => {
    expect(sansMotRepete('12 rue X 94170 Le Perreux-sur-Marne Le Perreux-sur-Marne')).toBe('12 rue X 94170 Le Perreux-sur-Marne');
    expect(sansMotRepete('Saint Denis Saint Denis, France')).toBe('Saint Denis, France');
    expect(sansMotRepete('69003 Lyon Lyon France')).toBe('69003 Lyon France');
  });
  it('ne touche pas aux nombres répétés', () => {
    expect(sansMotRepete('11 11 rue Paix')).toBe('11 11 rue Paix');
  });
  it('formatSavedAddress ne répète pas la ville déjà dans la ligne', () => {
    const a = { house_building: '5 rue Carnot, 94170 Le Perreux-sur-Marne', city: 'Le Perreux-sur-Marne', pincode: '94170' };
    expect(formatSavedAddress(a)).toBe('5 rue Carnot, 94170 Le Perreux-sur-Marne');
    const b = { house_building: '5 rue Carnot, Le Perreux-sur-Marne', city: 'Le Perreux-sur-Marne', pincode: '94170' };
    expect((formatSavedAddress(b).match(/Perreux/g) || []).length).toBe(1);
  });
  it('formatSavedAddress garde la ville quand seule la rue la contient', () => {
    const a = { house_building: '12 rue de Paris', city: 'Paris', pincode: '75001' };
    expect(formatSavedAddress(a)).toBe('12 rue de Paris, 75001 Paris');
  });
});

describe('rayons du panier', () => {
  const produits = [
    { cle: '1:1', subcategorySlug: 'grocery' },
    { cle: '1:2', subcategorySlug: 'decoration' },
  ];
  it('ne garde que le rayon des articles au panier', () => {
    const r = rayonsDuPanier(produits, { '1:1': 2 });
    expect(r.has('grocery')).toBe(true);
    expect(r.has('decoration')).toBe(false);
  });
  it('panier vide ou inconnu', () => {
    expect(panierNonVide({})).toBe(false);
    expect(panierNonVide({ '9:9': 1 })).toBe(true);
    expect(rayonsDuPanier(produits, { '9:9': 1 }).size).toBe(0);
  });
});
