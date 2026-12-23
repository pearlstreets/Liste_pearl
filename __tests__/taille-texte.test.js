import { largeurEm, tailleQuiTient } from '../lib/menus/tailleTexte';

describe('taille des chiffres dans les tuiles', () => {
  test('un texte court garde sa taille, dans toutes les écritures', () => {
    for (const x of ['0', '1 Tag', '1 jour', '1日', '1 день', '١ يوم']) expect(tailleQuiTient(x, 81, 20)).toBe(20);
  });
  test('un texte long rétrécit, jamais sous la limite', () => {
    expect(tailleQuiTient('365 jours', 81, 20)).toBeLessThan(20);
    expect(tailleQuiTient('x'.repeat(200), 81, 20)).toBe(13);
  });
  test('texte absent : taille normale', () => {
    expect(tailleQuiTient(undefined, 81, 20)).toBe(20);
    expect(tailleQuiTient('', 81, 20)).toBe(20);
  });
  test('signes thaïs combinés sans largeur, idéogrammes pleins', () => {
    expect(largeurEm('ที่')).toBeCloseTo(0.6);
    expect(largeurEm('日')).toBe(1);
  });
});
