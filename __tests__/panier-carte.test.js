// Carte du panier : une ligne d'article claire (nom et prix alignés, quantité, « Changer »), sans doublon.
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import LigneProduit from '../screens/cart/parcours/LigneProduit';

jest.mock('../screens/shop/ImageProduit', () => ({ VignetteProduit: () => null }));

const t = (cle, d) => (typeof d === 'string' ? d : (d && d.defaultValue) || cle);
const monter = (props) => {
  const f = { onCocher: jest.fn(), onQuantite: jest.fn(), onRetirer: jest.fn(), onChanger: jest.fn() };
  let arbre;
  act(() => {
    arbre = renderer.create(
      <LigneProduit coche t={t} fmtPrice={(n) => `${n.toFixed(2)} €`} {...f} {...props} />
    );
  });
  const bouton = (nom) =>
    arbre.root.findAll((n) => n.props.accessibilityLabel === nom && typeof n.props.onPress === 'function')[0];
  return { f, bouton, texte: JSON.stringify(arbre.toJSON()) };
};
const article = { name: "Huile d'olive", shop: 'Boutique essai', price: 13.4, qty: 1 };

test('un seul article : la corbeille remplace le moins', () => {
  const { f, bouton } = monter({ item: article });
  expect(bouton('moins')).toBeUndefined();
  act(() => bouton("Supprimer, Huile d'olive").props.onPress());
  expect(f.onRetirer).toHaveBeenCalledTimes(1);
  expect(f.onQuantite).not.toHaveBeenCalled();
});

test('plusieurs : le moins retire un article, le prix suit la quantité', () => {
  const { f, bouton, texte } = monter({ item: { ...article, qty: 2 } });
  act(() => bouton('moins').props.onPress());
  expect(f.onQuantite).toHaveBeenCalledWith(-1);
  expect(texte).toContain('26.80 €');
});

test('la boutique, déjà en titre, n’est pas répétée ; une vraie marque reste', () => {
  expect(monter({ item: article }).texte).not.toContain('Boutique essai');
  expect(monter({ item: { ...article, brand: 'Puget' } }).texte).toContain('Puget');
});

test('article bloqué : la raison et la corbeille, sans quantité', () => {
  const { bouton, texte } = monter({ item: article, motif: 'Indisponible' });
  expect(texte).toContain('Indisponible');
  expect(bouton('plus')).toBeUndefined();
  expect(bouton("Supprimer, Huile d'olive")).toBeTruthy();
});
