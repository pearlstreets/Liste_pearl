import { lierUnites, lierQuantite } from '../lib/menus/espacesInsecables';

const N = '\u00A0';

describe('lierUnites', () => {
  it('lie le nombre et son unité', () => {
    expect(lierUnites('Préchauffer le four à 190 °C.')).toBe(`Préchauffer le four à 190${N}°C.`);
    expect(lierUnites('précuire 10 min dans')).toBe(`précuire 10${N}min dans`);
    expect(lierUnites('450 g de fenouil, 20 cl de crème, 1 kg, 2 l, 50 %')).toBe(
      `450${N}g de fenouil, 20${N}cl de crème, 1${N}kg, 2${N}l, 50${N}%`
    );
    expect(lierUnites('Bake at 375 °F for 20 minutes')).toBe(`Bake at 375${N}°F for 20${N}minutes`);
    expect(lierUnites('5 Min. backen')).toBe(`5${N}Min. backen`);
    expect(lierUnites('варить 10 мин, 200 г')).toBe(`варить 10${N}мин, 200${N}г`);
  });

  it('lie « 1 h 30 » en entier', () => {
    expect(lierUnites('cuire 1 h 30 au four')).toBe(`cuire 1${N}h${N}30 au four`);
  });

  it('ne touche pas un mot qui commence comme une unité', () => {
    expect(lierUnites('2 gousses, 3 louches, 1 l’eau, 5 heuristiques')).toBe(
      '2 gousses, 3 louches, 1 l’eau, 5 heuristiques'
    );
    expect(lierUnites('7 u 8 huevos')).toBe('7 u 8 huevos');
  });

  it('garde le texte sans unité tel quel et ignore le vide', () => {
    expect(lierUnites('Disposer les légumes dans le plat.')).toBe('Disposer les légumes dans le plat.');
    expect(lierUnites('')).toBe('');
    expect(lierUnites(undefined)).toBe(undefined);
  });

  it('reste compatible avec l’isolement des unités en arabe', () => {
    const lri = '\u2066';
    const pdi = '\u2069';
    expect(lierUnites(`سخّن الفرن على ${lri}190 °C${pdi}`)).toBe(`سخّن الفرن على ${lri}190${N}°C${pdi}`);
  });
});

describe('lierQuantite', () => {
  it('rend toute la quantité insécable', () => {
    expect(lierQuantite('450 g')).toBe(`450${N}g`);
    expect(lierQuantite('1 c. à soupe')).toBe(`1${N}c.${N}à${N}soupe`);
    expect(lierQuantite('')).toBe('');
  });
});
