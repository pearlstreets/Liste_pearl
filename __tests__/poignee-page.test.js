import { calculerPoigneePage } from '../screens/cart/orders/poigneePageCalcul';

describe('poignée en haut des pages plein écran', () => {
  test('la barre ne passe jamais sous l\'encoche et la page ne raccourcit pas', () => {
    [0, 24, 47, 59].forEach((top) => {
      const c = calculerPoigneePage(top, 56, false);
      expect(c.zoneStyle.paddingTop).toBeGreaterThanOrEqual(Math.max(top - 4, 16));
      const total = c.zoneStyle.paddingTop + 5 + c.zoneStyle.paddingBottom + c.paddingTopEntete;
      expect(total).toBeGreaterThanOrEqual(56);
    });
  });
  test('page déjà sous la zone sûre : la poignée reprend la marge de l\'en-tête', () => {
    const c = calculerPoigneePage(59, 54, true);
    expect(c.zoneStyle.paddingTop + 5 + c.zoneStyle.paddingBottom + c.paddingTopEntete).toBe(54);
    expect(calculerPoigneePage(59, 8, true).paddingTopEntete).toBe(0);
  });
  test('valeurs absentes : aucun plantage', () => {
    const c = calculerPoigneePage(undefined, undefined, false);
    expect(c.paddingTopEntete).toBeGreaterThanOrEqual(4);
    expect(c.zoneStyle.paddingTop).toBe(16);
  });
});
