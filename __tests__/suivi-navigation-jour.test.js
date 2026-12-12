import { jourVoisin } from '../components/menus/suivi/navigationJour';

describe('jourVoisin (flèches ‹ › du suivi du jour)', () => {
  test('veille et lendemain dans le passé', () => {
    expect(jourVoisin('2026-12-10', -1, '2026-12-12')).toBe('2026-12-09');
    expect(jourVoisin('2026-12-10', 1, '2026-12-12')).toBe('2026-12-11');
  });
  test("jamais après aujourd'hui", () => {
    expect(jourVoisin('2026-12-12', 1, '2026-12-12')).toBe(null);
    expect(jourVoisin('2026-12-11', 1, '2026-12-12')).toBe('2026-12-12');
  });
  test('aucune limite dans le passé, changement de mois et d’année', () => {
    expect(jourVoisin('2026-01-01', -1, '2026-12-12')).toBe('2025-12-31');
    expect(jourVoisin('2024-03-01', -1, '2026-12-12')).toBe('2024-02-29');
  });
  test('date illisible : null', () => {
    expect(jourVoisin('nimporte', -1, '2026-12-12')).toBe(null);
    expect(jourVoisin(undefined, 1, '2026-12-12')).toBe(null);
  });
});
