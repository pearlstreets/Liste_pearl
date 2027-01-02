// Moments d'achat animés (ajout au panier, pourboire et note, commande confirmée, « Me prévenir ») : lecture de source.
import fs from 'fs';
import path from 'path';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('ajout au panier : vibration après l’écriture réussie, les deux bandeaux rebondissent à chaque ajout', () => {
  const src = lire('screens/shop/ShopsScreen.js');
  expect(src).toMatch(/enregistrerDansPanier\([^\n]+\)\)\) return;\s+leger\(\);/);
  expect(src).toMatch(/setRebond\(false\);\s+requestAnimationFrame\(\(\) => setRebond\(true\)\);/);
  expect(src.match(/scale: popToast/g)).toHaveLength(2);
});

test('pourboire et note : bandeau dans la fenêtre du détail, échecs en alerte, pas d’avis juste après', () => {
  const src = lire('screens/cart/orders/useCommandes.js');
  const bloc = src.slice(src.indexOf('const submitPostTip'), src.indexOf('const submitReport'));
  expect(bloc.match(/remercier\(t\(/g)).toHaveLength(2);
  expect(bloc).not.toMatch(/tipAdded|rating\.saved/);
  // Détail fermé avant la réponse : la réussite reste dite, en alerte.
  expect(bloc.match(/'\), orderId\);/g)).toHaveLength(2);
  expect(src).toContain('if (detailIdRef.current !== orderId) { Alert.alert(texte); return; }');
  expect(bloc.match(/tipFailed/g)).toHaveLength(1);
  expect(bloc.match(/pourboireIncertain/g)).toHaveLength(1);
  expect(bloc.match(/rating\.failed/g)).toHaveLength(2);
  const detail = lire('screens/cart/orders/DetailCommande.js');
  const fenetre = detail.slice(detail.indexOf('visible={!!detailOrder}'), detail.indexOf('</Modal>'));
  expect(fenetre).toContain('<Toast visible={!!merci && merci.visible}');
  expect(detail).toContain('if (!livree || tipLoading || merci) return undefined;');
});

describe('commande confirmée', () => {
  const src = lire('screens/cart/OrderTracker.js');

  test('« confirmée » et la fête seulement si la commande est payée', () => {
    expect(src).toContain('if (!visible || !paid || !orderNo) return undefined;');
    expect(src).toContain("const premiere = paid ? t('orderStatus.confirmed') : t('commande.enregistree'");
    expect(src).toContain("{paid ? t('cart.orderConfirmedTitle', 'Commande confirmée') : premiere}");
    expect(src.match(/t\('orderStatus\.confirmed'\)/g)).toHaveLength(1);
  });

  test('un seul son et une seule vibration par commande, calés sur la coche', () => {
    expect(src.match(/succes\(\)/g)).toHaveLength(1);
    expect(src.match(/jouerSon\(/g)).toHaveLength(1);
    expect(src).toContain('if (derniereFetee === orderNo)');
    expect(lire('screens/cart/CartScreen.js')).not.toMatch(/jouerSon|succes\(\)/);
  });

  test('confettis aux couleurs de la palette, lues au rendu', () => {
    expect(src).toContain('couleurs={[MARCHE.accent, MARCHE.terra, THEME.ink]}');
  });

  test('« Me prévenir » : au-dessus du pied, fenêtre système au toucher seulement, plus rien à la connexion', () => {
    expect(src.indexOf('<CartePrevenir t=')).toBeGreaterThan(src.lastIndexOf('</ScrollView>'));
    expect(src.indexOf('<CartePrevenir t=')).toBeLessThan(src.indexOf('cartStyles.trackerFooter'));
    expect(src).toMatch(/const prevenir = \(\) => \{\s+onFini\(\);\s+demanderPermission\(\)/);
    expect(src).toContain('if (connecte) proposerPermission(orderNo)');
    const racine = lire('app/Racine.js');
    expect(racine).not.toContain('demanderPermission');
    expect(racine).toContain('enregistrerAppareil().catch(');
  });
});
