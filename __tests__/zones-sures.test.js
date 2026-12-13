const { basSur, hautSur, BAS_MIN } = require('../components/ui/zonesSures');

describe('zones sûres (encoche, barre d accueil, barre Android)', () => {
  test('bas : jamais sous la barre, minimum sinon', () => {
    expect(basSur({ bottom: 34 })).toBe(34);
    expect(basSur({ bottom: 48 })).toBe(48);
    expect(basSur({ bottom: 0 })).toBe(BAS_MIN);
    expect(basSur(null)).toBe(BAS_MIN);
    expect(basSur({ bottom: 0 }, 0)).toBe(0);
    expect(basSur({ bottom: 8 }, 16)).toBe(16);
  });
  test('haut : sous la barre d état / Dynamic Island', () => {
    expect(hautSur({ top: 59 })).toBe(59);
    expect(hautSur({ top: 0 }, 20)).toBe(20);
    expect(hautSur(undefined)).toBe(0);
  });
});
