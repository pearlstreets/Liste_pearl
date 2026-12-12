import { decisionRelacher } from '../components/ui/GlisserPourFermer';

describe('glisser pour fermer', () => {
  test('simple toucher du haut de la feuille : ferme', () => {
    expect(decisionRelacher(0, 0, 0)).toBe('toucher');
    expect(decisionRelacher(3, -2, 0)).toBe('toucher');
  });
  test('glissé vers le bas au-delà du seuil, ou geste rapide : ferme', () => {
    expect(decisionRelacher(0, 120, 0.1)).toBe('fermer');
    expect(decisionRelacher(5, 30, 1.2)).toBe('fermer');
  });
  test('petit glissé, glissé vers le haut ou de côté : revient', () => {
    expect(decisionRelacher(0, 40, 0.2)).toBe('revenir');
    expect(decisionRelacher(0, -90, -1.5)).toBe('revenir');
    expect(decisionRelacher(60, 4, 0)).toBe('revenir');
  });
  test('valeurs illisibles : jamais de plantage', () => {
    expect(decisionRelacher(undefined, null, 'x')).toBe('toucher');
  });
});
