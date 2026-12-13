// Bande de repos par-dessus la liste de la séance : la liste défile exactement de la hauteur gagnée ou
// perdue, le contenu ne bouge pas à l'écran (apparition, puces d'effort, disparition).
import { defilementBande } from '../lib/menus/muscuSeance';

describe('bande de repos sans saut', () => {
  test('apparition : la liste descend de la hauteur de la bande', () => {
    expect(defilementBande(0, 0, 120)).toBe(120);
    expect(defilementBande(40, 0, 120)).toBe(160);
  });
  test('puces d’effort ajoutées : seul l’écart compte', () => {
    expect(defilementBande(120, 80, 120)).toBe(160);
  });
  test('disparition : la liste remonte, jamais sous zéro', () => {
    expect(defilementBande(160, 120, 0)).toBe(40);
    expect(defilementBande(30, 120, 0)).toBe(0);
  });
  test('valeurs absurdes : aucun crash, décalage sûr', () => {
    expect(defilementBande(NaN, undefined, 50)).toBe(50);
    expect(defilementBande(undefined, null, undefined)).toBe(0);
  });
});
