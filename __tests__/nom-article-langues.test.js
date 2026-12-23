// Ma Liste dans la langue de l'app : essentiels et ingrédients de Menus traduits à l'affichage, nom enregistré
// inchangé, produits toujours cherchés en français.
import { NOMS_ESSENTIELS, champsCorrespondance, nomAffiche, nomEssentiel, reprendreNoms } from '../lib/nomArticle';
import { texteListe } from '../screens/list/logiqueListe';

const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
const CLES = ['lait', 'oeufs', 'pain', 'beurre', 'pates', 'riz', 'fruits', 'legumes'];
const essentiel = (langue, i) => {
  const name = NOMS_ESSENTIELS[langue][i];
  return { id: `${langue}${i}`, name, qty: 1, unit: 'u', essentiel: CLES[i], matchNames: [NOMS_ESSENTIELS.fr[i]], matchFor: name };
};

test('la table suit les 13 fichiers de langue', () => {
  expect(Object.keys(NOMS_ESSENTIELS).sort()).toEqual(LANGUES);
  LANGUES.forEach((l) => {
    const e = require(`../locales/${l}.json`).listScreen.essentiels;
    expect(CLES.map((k) => e[k])).toEqual(NOMS_ESSENTIELS[l]);
  });
});

test('un essentiel ajouté dans une langue se lit dans toutes les autres', () => {
  LANGUES.forEach((de) =>
    LANGUES.forEach((vers) =>
      CLES.forEach((_, i) => expect(nomAffiche(essentiel(de, i), vers)).toBe(NOMS_ESSENTIELS[vers][i]))
    )
  );
});

test('anciens articles sans marque : traduits par leur nom, sauf les mots ambigus et les noms tapés', () => {
  expect(['Leite', 'Ovos', 'Pão', 'Manteiga', 'Massa'].map((name) => nomAffiche({ name }, 'fr'))).toEqual([
    'Lait', 'Oeufs', 'Pain', 'Beurre', 'Pâtes',
  ]);
  expect(nomAffiche({ name: 'Latte' }, 'fr')).toBe('Latte');
  expect(nomAffiche({ name: 'Café Bio' }, 'de')).toBe('Café Bio');
  expect(nomEssentiel('Pasta', 'it')).toBe('Pasta');
  // Renommé après l'ajout : c'est le nom de la personne.
  expect(nomAffiche({ ...essentiel('pt', 0), name: 'Lait de chèvre' }, 'de')).toBe('Lait de chèvre');
});

test('ingrédient de Menus : nom de la langue de l’app, sauf s’il a été renommé', () => {
  const { getTexts } = require('../lib/menus/recipes');
  const k = Object.keys(require('../lib/menus/ingredients').INGREDIENTS || {})[0] || 'tomate';
  const pt = getTexts('pt').ingredientName(k);
  const fr = getTexts('fr').ingredientName(k);
  expect(nomAffiche({ name: pt, menusKey: k, matchFor: pt }, 'fr')).toBe(fr);
  expect(nomAffiche({ name: 'Autre chose', menusKey: k, matchFor: pt }, 'fr')).toBe('Autre chose');
});

test('les produits se cherchent en français', () => {
  expect(champsCorrespondance({ name: 'Leite' })).toEqual({ matchNames: ['Lait'], matchFor: 'Leite' });
  expect(champsCorrespondance({ name: 'Lait' })).toEqual({});
  expect(champsCorrespondance({ name: 'Piles' })).toEqual({});
});

test('pas de doublon quand l’article est déjà là dans une autre langue', () => {
  const items = [{ id: 1, name: 'Leite' }];
  expect(reprendreNoms([{ name: 'Lait', qty: 1 }, { name: 'Miel' }], items, 'fr')).toEqual([
    { name: 'Leite', qty: 1 }, { name: 'Miel' },
  ]);
});

test('liste envoyée par message : dans la langue de l’app', () => {
  const texte = texteListe([{ id: 1, name: 'Leite', qty: 2, unit: 'u' }], { titre: 'Courses', lien: '', langue: 'fr' });
  expect(texte).toContain('• 2 Lait');
  expect(texte).not.toContain('Leite');
});
