// Saisie : virgule décimale et nombres qui font partie du nom.
import { parseMulti } from '../lib/parseMulti';
import { texteDicteVersListe } from '../lib/dicteeTexte';
import { decouperSaisie } from '../screens/list/logiqueListe';

jest.mock('../utils/spellcheck', () => ({ autocorrectName: (n) => n }));

describe('parseMulti : virgule décimale', () => {
  test('« 1,5 kg de farine » reste UN article de 1,5 kg', () => {
    expect(parseMulti('1,5 kg de farine')).toEqual([{ name: 'de farine', qty: 1.5, unit: 'kg' }]);
  });
  test('décimale au milieu d’une liste séparée par des virgules', () => {
    const a = parseMulti('lait, 1,5 kg farine, 2 pommes');
    expect(a).toHaveLength(3);
    expect(a[1]).toEqual({ name: 'farine', qty: 1.5, unit: 'kg' });
    expect(a[2]).toEqual({ name: 'pommes', qty: 2, unit: 'u' });
  });
  test('nom puis quantité décimale : « farine 0,5 kg »', () => {
    expect(parseMulti('farine 0,5 kg')).toEqual([{ name: 'farine', qty: 0.5, unit: 'kg' }]);
  });
  test('virgule suivie d’un espace : toujours un séparateur', () => {
    expect(parseMulti('pommes, 3 kiwis')).toHaveLength(2);
    expect(parseMulti('pain,2 œufs')).toHaveLength(2);
  });
});

describe('parseMulti : nombre dans le nom', () => {
  test('« Vitamine B12 » garde son nom, quantité 1', () => {
    expect(parseMulti('Vitamine B12')).toEqual([{ name: 'Vitamine B12', qty: 1, unit: 'u' }]);
  });
  test('« Omega 3 » sans unité reste dans le nom', () => {
    expect(parseMulti('Omega 3')).toEqual([{ name: 'Omega 3', qty: 1, unit: 'u' }]);
  });
  test('« Mix 3 » n’est pas lu comme « Mi » x 3', () => {
    expect(parseMulti('Mix 3')).toEqual([{ name: 'Mix', qty: 3, unit: 'u' }]);
  });
  test('mots de compléments suivis d’un nombre, multilingue', () => {
    expect(parseMulti('Oméga 3')[0]).toEqual({ name: 'Oméga 3', qty: 1, unit: 'u' });
    expect(parseMulti('vitamin 3')[0]).toEqual({ name: 'vitamin 3', qty: 1, unit: 'u' });
    expect(parseMulti('Vitamina 3')[0]).toEqual({ name: 'Vitamina 3', qty: 1, unit: 'u' });
    expect(parseMulti('Омега 3')[0]).toEqual({ name: 'Омега 3', qty: 1, unit: 'u' });
    expect(parseMulti('Витамин 3')[0]).toEqual({ name: 'Витамин 3', qty: 1, unit: 'u' });
    expect(parseMulti('Vitamin D3')[0]).toEqual({ name: 'Vitamin D3', qty: 1, unit: 'u' });
    expect(parseMulti('Zinc Q10')[0]).toEqual({ name: 'Zinc Q10', qty: 1, unit: 'u' });
  });
});

describe('parseMulti : « nom N » = quantité N', () => {
  test('« pommes 3 », « oeufs 12 »', () => {
    expect(parseMulti('pommes 3')).toEqual([{ name: 'pommes', qty: 3, unit: 'u' }]);
    expect(parseMulti('oeufs 12')).toEqual([{ name: 'oeufs', qty: 12, unit: 'u' }]);
    expect(parseMulti('lait, pommes 3')[1]).toEqual({ name: 'pommes', qty: 3, unit: 'u' });
  });
  test('autres langues', () => {
    expect(parseMulti('apples 3')[0]).toEqual({ name: 'apples', qty: 3, unit: 'u' });
    expect(parseMulti('Äpfel 4')[0]).toEqual({ name: 'Äpfel', qty: 4, unit: 'u' });
    expect(parseMulti('яблоки 5')[0]).toEqual({ name: 'яблоки', qty: 5, unit: 'u' });
  });
  test('nombre 0 ou décimale sans unité : rien de perdu, il reste dans le nom', () => {
    expect(parseMulti('Pepsi 0')[0]).toEqual({ name: 'Pepsi 0', qty: 1, unit: 'u' });
    expect(parseMulti('Coca 1,5')[0]).toEqual({ name: 'Coca 1,5', qty: 1, unit: 'u' });
  });
  test('les formes de quantité explicites marchent encore', () => {
    expect(parseMulti('Omega 3 x 2')[0]).toEqual({ name: 'Omega 3', qty: 2, unit: 'u' });
    expect(parseMulti('pommes x4')[0]).toEqual({ name: 'pommes', qty: 4, unit: 'u' });
    expect(parseMulti('pommes 3x')[0]).toEqual({ name: 'pommes', qty: 3, unit: 'u' });
    expect(parseMulti('2 Vitamine B12')[0]).toEqual({ name: 'Vitamine B12', qty: 2, unit: 'u' });
    expect(parseMulti('pommes 250 g')[0]).toEqual({ name: 'pommes', qty: 250, unit: 'g' });
  });
  test('autres langues', () => {
    expect(parseMulti('2 apples, milk')).toEqual([
      { name: 'apples', qty: 2, unit: 'u' },
      { name: 'milk', qty: 1, unit: 'u' },
    ]);
    expect(parseMulti('2 Äpfel')[0]).toEqual({ name: 'Äpfel', qty: 2, unit: 'u' });
    expect(parseMulti('鸡蛋6')[0]).toEqual({ name: '鸡蛋', qty: 6, unit: 'u' });
    expect(parseMulti('牛乳, 卵')).toHaveLength(2);
  });
});

describe('virgule décimale : saisie en cours et dictée', () => {
  test('decouperSaisie ne coupe pas « 1,5 » et garde la décimale', () => {
    expect(decouperSaisie('2 pommes, 1,5 kg far')).toEqual({
      avant: '2 pommes',
      qty: 1.5,
      nom: 'kg far',
    });
    expect(decouperSaisie('1,5 far')).toEqual({ avant: '', qty: 1.5, nom: 'far' });
    expect(decouperSaisie('2 pommes, 3 poi')).toEqual({ avant: '2 pommes', qty: 3, nom: 'poi' });
  });
  test('dictée : « 1,5 kg de farine » reste un article, « une pomme, deux poires » reste coupé', () => {
    expect(texteDicteVersListe('1,5 kg de farine et 2 pommes', 'fr')).toBe(
      '1,5 kg de farine, 2 pommes'
    );
    expect(texteDicteVersListe('une pomme, deux poires', 'fr')).toBe('pomme, 2 poires');
  });
});
