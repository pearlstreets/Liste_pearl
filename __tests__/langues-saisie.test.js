// Saisie, dictée, messages et prix dans les 13 langues.
import { parseMulti } from '../lib/parseMulti';
import { articlesDictes } from '../lib/dicteeTexte';
import { decouperSaisie } from '../screens/list/logiqueListe';
import { messageServeur, messageRefusCode } from '../lib/messageServeur';
import { formatEuros, virguleDecimale } from '../lib/rates';
import { nomAffiche } from '../lib/nomArticle';

const un = (texte, langue) => parseMulti(texte, langue)[0];
const noms = (texte, langue) => articlesDictes(texte, langue).map((a) => a.name);

describe('correcteur : français seulement', () => {
  test.each([['Latte', 'it'], ['Pan', 'es'], ['Mehl', 'de'], ['Arroz', 'pt'], ['Milk', 'en']])('%s (%s) reste tel quel', (nom, l) => {
    expect(un(nom, l).name).toBe(nom);
  });
  test('en français une faute est toujours corrigée', () => {
    expect(un('tomatte', 'fr').name.toLowerCase()).toContain('tomate');
  });
});

describe('unités des 13 langues', () => {
  test.each([
    ['2 kg Mehl', 'de', 'Mehl', 2, 'kg'],
    ['3 Stück Seife', 'de', 'Seife', 3, 'u'],
    ['2 litros leche', 'es', 'leche', 2, 'L'],
    ['2 litri latte', 'it', 'latte', 2, 'L'],
    ['2 chili mele', 'it', 'mele', 2, 'kg'],
    ['2 quilos arroz', 'pt', 'arroz', 2, 'kg'],
    ['2 st äpplen', 'sv', 'äpplen', 2, 'u'],
    ['2 stuks appels', 'nl', 'appels', 2, 'u'],
    ['2 кг яблок', 'ru', 'яблок', 2, 'kg'],
    ['молоко 1,5 л', 'ru', 'молоко', 1.5, 'L'],
    ['٢ كيلو تفاح', 'ar', 'تفاح', 2, 'kg'],
    ['2公斤苹果', 'zh', '苹果', 2, 'kg'],
    ['りんご2個', 'ja', 'りんご', 2, 'u'],
    ['500グラムの牛肉', 'ja', '牛肉', 500, 'g'],
    ['ไข่ 12 ฟอง', 'th', 'ไข่', 12, 'u'],
  ])('%s (%s)', (texte, l, name, qty, unit) => {
    expect(un(texte, l)).toEqual({ name, qty, unit });
  });
  test('« 2 chili peppers » en anglais ne devient pas des kilos', () => {
    expect(un('2 chili peppers', 'en')).toEqual({ name: 'chili peppers', qty: 2, unit: 'u' });
  });
});

describe('séparateurs', () => {
  test.each([['牛奶，鸡蛋、米饭', 'zh'], ['牛乳、卵、パン', 'ja'], ['حليب، بيض؛ خبز', 'ar'], ['Milch, Eier; Brot', 'de']])('%s = 3 articles', (s, l) => {
    expect(parseMulti(s, l)).toHaveLength(3);
  });
  test('la saisie en cours se coupe aussi au dernier séparateur', () => {
    expect(decouperSaisie('牛乳、た').avant).toBe('牛乳');
  });
});

describe('dictée japonaise et chinoise', () => {
  test('la liaison coupe', () => {
    expect(noms('りんごと牛乳', 'ja')).toEqual(['りんご', '牛乳']);
    expect(noms('牛奶和鸡蛋', 'zh')).toEqual(['牛奶', '鸡蛋']);
  });
  test('les mots qui la contiennent restent entiers', () => {
    expect(noms('とうふとなっとう', 'ja')).toEqual(['とうふ', 'なっとう']);
    expect(noms('とりんご', 'ja')).toHaveLength(1);
    expect(noms('和牛', 'zh')).toEqual(['和牛']);
  });
});

describe('messages du serveur', () => {
  const t = (k, o) => (o ? `${k}:${JSON.stringify(o)}` : k);
  test('connu : traduit dans toutes les langues', () => {
    expect(messageServeur('Code introuvable.', 'ja', t, 'repli')).toBe('erreursServeur.codeInconnu');
    expect(messageServeur('Minimum 2 item(s) required.', 'fr', t, 'repli')).toContain('"n":"2"');
  });
  test('inconnu : jamais de français dans une autre langue', () => {
    expect(messageServeur('Demande refusée.', 'de', t, 'repli')).toBe('repli');
    expect(messageServeur('Demande refusée.', 'fr', t, 'repli')).toBe('Demande refusée.');
    expect(messageServeur(null, 'fr', t, 'repli')).toBe('repli');
  });
  test('montant minimum du code', () => {
    const r = { reason: 'promo_min_basket', message: 'x', data: { min_amount: '30.50' } };
    expect(messageRefusCode(r, 'en', t, (n) => `€${n}`, 'repli')).toContain('€30.5');
  });
});

test('prix : virgule ou point selon la langue', () => {
  expect(virguleDecimale('de-DE')).toBe(true);
  expect(virguleDecimale('en')).toBe(false);
  expect(formatEuros(2.5, 'de')).toContain('2,50');
  expect(formatEuros(2.5, 'en')).toContain('2.50');
});

test('un article tapé « verdure » n’est jamais pris pour un essentiel', () => {
  expect(nomAffiche({ name: 'Verdure' }, 'fr')).toBe('Verdure');
});
