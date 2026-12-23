import { hauteurPhotoDiapo } from '../components/menus/hauteurPhotoDiapo';

describe('photo des diapos de Menus', () => {
  test('grand écran : taille voulue gardée quand la place suffit', () => {
    expect(hauteurPhotoDiapo({ width: 402, height: 874, zoneH: 700 })).toBe(437);
  });
  test('barre du bas et deux boutons : la photo laisse la place du titre et du texte', () => {
    const zoneH = 555;
    const h = hauteurPhotoDiapo({ width: 402, height: 874, zoneH });
    expect(zoneH - h).toBeGreaterThanOrEqual(172);
  });
  test('gros caractères : plus de place pour le texte', () => {
    const p = { width: 402, height: 874, zoneH: 555 };
    expect(hauteurPhotoDiapo({ ...p, fontScale: 1.4 })).toBeLessThan(hauteurPhotoDiapo(p));
  });
  test('tant que la place n\'est pas mesurée : taille voulue', () => {
    expect(hauteurPhotoDiapo({ width: 402, height: 874 })).toBe(437);
  });
});
