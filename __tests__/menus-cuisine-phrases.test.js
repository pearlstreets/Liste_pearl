// Mode cuisine : première phrase d'une étape en grand (13 langues), vignettes, nom court d'une cuisson.
import { premierePhrase, longueurVue } from '../lib/menus/phrases';
import { tailleVignettes, clesNomCuisson, partRestante } from '../lib/menus/cuisineVue';

const coupe = (texte, lang) => {
  const p = premierePhrase(texte, lang);
  return [p.titre, p.suite];
};

describe('premierePhrase', () => {
  test('première phrase sans son point, le reste à part', () => {
    expect(coupe("Coupez en lamelles. Fines, d'environ 1 cm.")).toEqual([
      'Coupez en lamelles',
      "Fines, d'environ 1 cm.",
    ]);
    expect(coupe('Couvrir et enfourner 1 h 15.')).toEqual(['Couvrir et enfourner 1 h 15', '']);
    expect(coupe('Prêt ! Servez chaud.')).toEqual(['Prêt !', 'Servez chaud.']);
    expect(coupe('Première ligne\nDeuxième ligne')).toEqual(['Première ligne', 'Deuxième ligne']);
  });

  test('abréviations, unités et décimales ne coupent pas', () => {
    expect(coupe("Ajouter 2 c. à soupe d'huile et 1 c. à café de sel. Mélanger.")).toEqual([
      "Ajouter 2 c. à soupe d'huile et 1 c. à café de sel",
      'Mélanger.',
    ]);
    expect(coupe('Cuire env. 5 min. à feu doux.')).toEqual(['Cuire env. 5 min. à feu doux', '']);
    expect(coupe('Cuire 5 min. Servir.')).toEqual(['Cuire 5 min', 'Servir.']);
    expect(coupe('Verser 1.5 l de lait. Chauffer.')).toEqual(['Verser 1.5 l de lait', 'Chauffer.']);
    expect(coupe('Four à 180\u00a0°C. Enfourner.')).toEqual(['Four à 180\u00a0°C', 'Enfourner.']);
    expect(coupe('Saler (sel fin. Pas trop). Poivrer.')).toEqual([
      'Saler (sel fin. Pas trop)',
      'Poivrer.',
    ]);
    expect(coupe('1. Couper le poulet.')).toEqual(['1. Couper le poulet', '']);
    expect(coupe("Ajouter l'huile, 2 c. à s.")).toEqual(["Ajouter l'huile, 2 c. à s.", '']);
  });

  test('allemand : une majuscule après « Min. » ou « z. B. » ne ferme pas la phrase', () => {
    expect(coupe('Nach 5 Min. Backzeit wenden. Servieren.', 'de')).toEqual([
      'Nach 5 Min. Backzeit wenden',
      'Servieren.',
    ]);
    expect(coupe('Mit z. B. Butter bestreichen.', 'de')).toEqual([
      'Mit z. B. Butter bestreichen',
      '',
    ]);
  });

  test('russe, arabe, japonais, chinois, thaï', () => {
    expect(coupe('Добавьте 2 ст. л. масла. Перемешайте.', 'ru')).toEqual([
      'Добавьте 2 ст. л. масла',
      'Перемешайте.',
    ]);
    expect(coupe('قطّع البصل. أضف الزيت.', 'ar')).toEqual(['قطّع البصل', 'أضف الزيت.']);
    expect(coupe('هل نضج؟ قدّمه.', 'ar')).toEqual(['هل نضج؟', 'قدّمه.']);
    expect(coupe('ご飯を炊く。たれを作る。', 'ja')).toEqual(['ご飯を炊く', 'たれを作る。']);
    expect(coupe('烤箱预热至180°C。4个鸡蛋打发。', 'zh')).toEqual([
      '烤箱预热至180°C',
      '4个鸡蛋打发。',
    ]);
    const th = 'ปิดฝาแล้วเคี่ยวไฟอ่อน 1 ชม. 15 นาที';
    expect(coupe(th, 'th')).toEqual([th, '']);
  });

  test('vide, null : rien', () => {
    expect(coupe('')).toEqual(['', '']);
    expect(coupe(null)).toEqual(['', '']);
  });

  test('aucun mot perdu, dans les 13 langues', () => {
    const sansPonct = (s) => s.replace(/[\s.。]/g, '');
    for (const l of [
      'fr',
      'en',
      'de',
      'es',
      'it',
      'nl',
      'pt',
      'ru',
      'sv',
      'ar',
      'ja',
      'zh',
      'th',
    ]) {
      const recettes = require(`../data/menus/i18n/${l}.json`).recipes;
      for (const id of Object.keys(recettes))
        for (const s of recettes[id].steps || []) {
          const p = premierePhrase(s, l);
          if (sansPonct(p.titre + p.suite) !== sansPonct(s)) throw new Error(`${l} ${id} : ${s}`);
          // jamais une suite qui commence en milieu de phrase
          if (/^[\p{Ll},;:)]/u.test(p.suite)) throw new Error(`${l} ${id} : ${p.suite}`);
        }
    }
  });
});

test('longueurVue : un idéogramme compte double, les accents arabes et signes invisibles zéro', () => {
  expect(longueurVue('abc')).toBe(3);
  expect(longueurVue('炊く')).toBe(4);
  expect(longueurVue('\u2066a\u2069')).toBe(1);
});

describe('vignettes et cuissons', () => {
  test('taille selon le nombre et la place', () => {
    expect(tailleVignettes(1, 325)).toEqual({ colonnes: 1, taille: 128, cellule: 128 });
    expect(tailleVignettes(2, 325)).toEqual({ colonnes: 2, taille: 128, cellule: 128 });
    expect(tailleVignettes(5, 325, 60)).toEqual({ colonnes: 3, taille: 60, cellule: 84 });
    expect(tailleVignettes(3, 325).taille).toBeLessThan(128);
    expect(tailleVignettes(4, 325).colonnes).toBe(4);
    expect(tailleVignettes(4, 260).colonnes).toBe(2);
    expect(tailleVignettes(9, 325).colonnes).toBe(3);
    for (let n = 1; n <= 6; n++)
      for (const l of [248, 325, 400]) {
        const { colonnes, taille } = tailleVignettes(n, l);
        expect(colonnes * taille + 12 * (colonnes - 1)).toBeLessThanOrEqual(l);
      }
  });

  test('nom court : jamais un assaisonnement', () => {
    expect(clesNomCuisson(['sel', 'huile-olive', 'poulet-filet'])).toEqual(['poulet-filet']);
    expect(clesNomCuisson(['ailes-poulet'])).toEqual(['ailes-poulet']);
    expect(clesNomCuisson(['beurre'])).toEqual([]);
    expect(clesNomCuisson(null)).toEqual([]);
  });

  test("l'anneau se vide", () => {
    expect(partRestante(30, 60)).toBe(0.5);
    expect(partRestante(0, 60)).toBe(0);
    expect(partRestante(90, 60)).toBe(1);
    expect(partRestante(5, 0)).toBe(0);
  });
});
