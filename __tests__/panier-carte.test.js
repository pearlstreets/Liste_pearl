// Carte du panier : une ligne d'article claire (nom et prix alignés, quantité, « Changer »), sans doublon.
// Le composant n'a pas de hook : on appelle sa fonction et on parcourt l'arbre rendu.
import LigneProduit from '../screens/cart/parcours/LigneProduit';

jest.mock('react-native', () => ({ View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity' }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/RepeatButton', () => ({ __esModule: true, default: 'RepeatButton' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../screens/shop/ImageProduit', () => ({ VignetteProduit: 'VignetteProduit' }));
jest.mock('../screens/cart/cartStyles', () => ({ cartStyles: {} }));
jest.mock('../screens/cart/parcours/styles', () => ({ ps: {} }));

const t = (cle, d) => (typeof d === 'string' ? d : (d && d.defaultValue) || cle);
const aplatir = (n) => {
  if (Array.isArray(n)) return n.flatMap(aplatir);
  if (n == null || typeof n === 'boolean') return [];
  return typeof n === 'object' ? [n, ...aplatir(n.props.children)] : [String(n)];
};
const monter = (props) => {
  const f = { onCocher: jest.fn(), onQuantite: jest.fn(), onRetirer: jest.fn(), onChanger: jest.fn() };
  const noeuds = aplatir(LigneProduit.type({ coche: true, t, fmtPrice: (n) => `${n.toFixed(2)} €`, ...f, ...props }));
  return {
    f,
    bouton: (nom) => noeuds.find((n) => n.props && n.props.accessibilityLabel === nom && n.props.onPress),
    texte: noeuds.filter((n) => typeof n === 'string').join('|'),
  };
};
const article = { name: "Huile d'olive", shop: 'Boutique essai', price: 13.4, qty: 1 };

test('un seul article : la corbeille remplace le moins', () => {
  const { f, bouton } = monter({ item: article });
  expect(bouton('moins')).toBeUndefined();
  bouton("Supprimer, Huile d'olive").props.onPress();
  expect(f.onRetirer).toHaveBeenCalledTimes(1);
  expect(f.onQuantite).not.toHaveBeenCalled();
});

test('plusieurs : le moins retire un article, le prix suit la quantité', () => {
  const { f, bouton, texte } = monter({ item: { ...article, qty: 2 } });
  bouton('moins').props.onPress();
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
