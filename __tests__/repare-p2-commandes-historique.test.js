// Constat 96 : historique local borné à 200, mention affichée quand la liste est pleine.
jest.mock('react-native', () => ({
  View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView',
  RefreshControl: 'RefreshControl', Animated: { View: 'AnimatedView' },
}));
jest.mock('../components/DeuxEcrans', () => 'Modal');
jest.mock('../components/ui/GlisserPourFermer', () => ({ ZoneFermer: 'ZoneFermer' }));
jest.mock('../screens/cart/orders/PoigneePage', () => ({ usePoigneePage: () => ({ glisser: { style: {} }, zoneStyle: {}, paddingTopEntete: 0 }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../screens/profile/profStyles', () => ({ profStyles: new Proxy({}, { get: () => ({}) }) }));
jest.mock('../screens/cart/orders/useCommandes', () => ({ fmtDate: () => '', MAX_HISTORIQUE: 200 }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/ui/squelettes/Panier', () => ({ SqueletteCommandes: 'SqueletteCommandes' }));
jest.mock('../components/ui/TexteEquilibre', () => 'TexteEquilibre');

const { historiquePlein, MentionAnciennes } = require('../screens/cart/orders/HistoriqueCommandes');

const commandes = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, date: '2026-01-01', total: 1 }));
const t = (k, o) => (o && o.count != null ? `${k}:${o.count}` : k);

describe('historiquePlein', () => {
  it('vrai à 200 commandes et plus, faux en dessous', () => {
    expect(historiquePlein(commandes(199))).toBe(false);
    expect(historiquePlein(commandes(200))).toBe(true);
    expect(historiquePlein(commandes(3), 3)).toBe(true);
    expect(historiquePlein(null)).toBe(false);
  });
});

describe('MentionAnciennes', () => {
  it('affiche la mention traduite quand la borne est atteinte', () => {
    const el = MentionAnciennes({ orders: commandes(200), t });
    expect(el).not.toBeNull();
    expect(el.props.children).toBe('profile.olderOrdersOnAccount:200');
  });
  it('rien sous la borne', () => {
    expect(MentionAnciennes({ orders: commandes(5), t })).toBeNull();
  });
});
