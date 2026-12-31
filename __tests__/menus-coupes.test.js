// Coupes lues dans les étapes françaises : ce qu'on coupe, comment, et ce qui n'en est pas une.
import { FORMES, coupesDeRecette, couleursDe } from '../lib/menus/coupes';

const NOMS = {
  oignon: 'Oignon',
  carotte: 'Carotte',
  courgette: 'Courgette',
  gingembre: 'Gingembre',
  tomate: 'Tomate',
  aubergine: 'Aubergine',
  'pomme-de-terre': 'Pomme de terre',
  ail: 'Ail',
  persil: 'Persil',
  menthe: 'Menthe',
  banane: 'Banane',
  noix: 'Noix',
  beurre: 'Beurre',
  emmental: 'Emmental',
  bouillon: 'Bouillon cube',
  'boeuf-hache': 'Bœuf haché',
  'jambon-blanc': 'Jambon blanc',
  'poulet-filet': 'Filet de poulet',
  'pois-chiches': 'Pois chiches',
  oeuf: 'Œufs',
};

const lire = (frSteps, cles, nomFr = (k) => NOMS[k]) =>
  coupesDeRecette({ frSteps, ingredients: cles.map((key) => ({ key })), nomFr });
const formes = (etape) => Object.fromEntries(etape.lignes.map((l) => [l.key, l.forme]));
const une = (texte, ...cles) => formes(lire([texte], cles)[0]);

describe('coupesDeRecette : ce qui est coupé', () => {
  test('chaque aliment garde sa propre forme', () => {
    expect(une('Couper les carottes en rondelles et les courgettes en dés.', 'carotte', 'courgette')).toEqual({
      carotte: 'rondelles',
      courgette: 'des',
    });
    expect(une("Émincer l'oignon, râper le gingembre.", 'oignon', 'gingembre')).toEqual({
      oignon: 'lamelles',
      gingembre: 'rape',
    });
  });

  test('participes, listes et pronoms', () => {
    expect(une('Ajouter les oignons hachés.', 'oignon')).toEqual({ oignon: 'hache' });
    expect(une('Parsemer de persil et de menthe ciselés.', 'persil', 'menthe')).toEqual({
      persil: 'hache',
      menthe: 'hache',
    });
    expect(une("Faire revenir l'ail et le reste du gingembre hachés 2 minutes.", 'ail', 'gingembre')).toEqual({
      ail: 'hache',
      gingembre: 'hache',
    });
    expect(une('Éplucher les carottes et les couper en rondelles.', 'carotte')).toEqual({ carotte: 'rondelles' });
    expect(une('Servir avec le jus du citron et le persil ciselé.', 'persil')).toEqual({ persil: 'hache' });
  });

  test('« en fines tranches », « en deux », forme sans verbe', () => {
    expect(une('Couper la courgette en fines tranches.', 'courgette')).toEqual({ courgette: 'tranches' });
    expect(une('Couper les tomates en deux.', 'tomate')).toEqual({ tomate: 'moitie' });
    expect(une('Ajouter la tomate en dés.', 'tomate')).toEqual({ tomate: 'des' });
    expect(une('Hacher les noix au couteau.', 'noix')).toEqual({ noix: 'hache' });
  });

  test('« les légumes en gros morceaux (…) » vise la liste', () => {
    const [, e] = lire(
      ["Émincer l'oignon.", 'Ajouter les légumes coupés en gros morceaux (pommes de terre, aubergine).'],
      ['oignon', 'pomme-de-terre', 'aubergine']
    );
    expect(formes(e)).toEqual({ 'pomme-de-terre': 'morceaux', aubergine: 'morceaux' });
  });

  test('taille écrite', () => {
    const [e] = lire(['Couper la carotte en dés de 1,5 cm et la courgette en bâtonnets de 2 à 3 cm.'], ['carotte', 'courgette']);
    expect(e.lignes.map((l) => l.taille)).toEqual(['1,5 cm', '2 à 3 cm']);
  });
});

describe("coupesDeRecette : ce qui n'est pas une coupe", () => {
  test('produits achetés hachés, râpés ou blancs', () => {
    expect(une("Ajouter le bœuf haché, l'emmental râpé et le jambon blanc.", 'boeuf-hache', 'emmental', 'jambon-blanc')).toEqual({
      'boeuf-hache': null,
      emmental: null,
      'jambon-blanc': null,
    });
  });

  test('bouillon de volaille, couper le feu, moule beurré', () => {
    const [e] = lire(['Couper le feu et verser le bouillon de volaille.'], ['poulet-filet', 'bouillon']);
    expect(formes(e)).toEqual({ bouillon: null });
    expect(e.geste).not.toBe('couper');
    expect(une('Verser dans un moule beurré.', 'beurre')).toEqual({});
  });

  test('une coupe sans dessin reste sans forme', () => {
    expect(une('Couper la tomate.', 'tomate')).toEqual({ tomate: null });
    expect(une('Laisser tiédir puis couper en parts.', 'tomate')).toEqual({});
  });
});

describe('coupesDeRecette : fil de la recette', () => {
  test('ordre du texte, première fois, forme retenue', () => {
    const [a, b] = lire(
      ["Émincer l'oignon et couper la carotte en rondelles.", "Faire revenir la carotte avec l'oignon et l'ail."],
      ['ail', 'carotte', 'oignon']
    );
    expect(a.lignes).toEqual([
      { key: 'oignon', forme: 'lamelles', nouvelle: true, taille: null, premiere: true },
      { key: 'carotte', forme: 'rondelles', nouvelle: true, taille: null, premiere: true },
    ]);
    expect(b.lignes).toEqual([
      { key: 'carotte', forme: 'rondelles', nouvelle: false, taille: null, premiere: false },
      { key: 'oignon', forme: 'lamelles', nouvelle: false, taille: null, premiere: false },
      { key: 'ail', forme: null, nouvelle: false, taille: null, premiere: true },
    ]);
  });

  test('des rondelles de banane après une banane écrasée', () => {
    const [a, b] = lire(['Écraser les bananes.', 'Servir garni de rondelles de banane.'], ['banane']);
    expect(formes(a)).toEqual({ banane: 'ecrase' });
    expect(formes(b)).toEqual({ banane: 'rondelles' });
  });
});

test.each([
  ['Couper les carottes en rondelles.', 'couper'],
  ['Ajouter les carottes.', 'ajouter'],
  ['Faire revenir les carottes 5 minutes.', 'cuire'],
  ['Enfourner 20 minutes à 180 °C.', 'four'],
  ['Cuire 20 minutes au four à 180 °C.', 'four'],
  ['Laisser reposer 10 minutes.', 'repos'],
  ['Servir aussitôt.', 'servir'],
  ['Mélanger le tout.', 'autre'],
])('geste de « %s » : %s', (texte, geste) => {
  expect(lire([texte], ['carotte'])[0].geste).toBe(geste);
});

test('« tremper » : repos dans l’eau, pas dans la sauce', () => {
  const [a, b] = lire(['Faire tremper les pois chiches 12 h.', 'Tremper le poulet dans les œufs battus.'], ['pois-chiches', 'poulet-filet', 'oeuf']);
  expect(a.geste).toBe('repos');
  expect(b.geste).not.toBe('repos');
});

test('entrées vides ou étranges : jamais d’exception, tableau aligné', () => {
  [undefined, null, {}, 3, { frSteps: 'x', ingredients: 'y', nomFr: {} }].forEach((x) =>
    expect(coupesDeRecette(x)).toEqual([])
  );
  const vide = { geste: 'autre', lignes: [] };
  expect(coupesDeRecette({ frSteps: [null, 3, {}], ingredients: [null, {}, { key: 5 }] })).toEqual([vide, vide, vide]);
  const casse = () => {
    throw new Error('non');
  };
  expect(lire(['Couper la tomate en dés.'], ['tomate'], casse)).toEqual([vide]);
  // sans noms, la clé suffit ; une table de noms convient aussi
  expect(formes(coupesDeRecette({ frSteps: ['Couper la tomate en dés.'], ingredients: ['tomate'] })[0])).toEqual({ tomate: 'des' });
  expect(formes(lire(['Couper la tomate en dés.'], ['tomate'], NOMS)[0])).toEqual({ tomate: 'des' });
});

test('toutes les recettes de base : aligné, formes connues, chaque ligne vient des ingrédients', () => {
  const fr = require('../data/menus/i18n/fr.json');
  let avecForme = 0;
  require('../data/menus/recipes.json').forEach((r) => {
    const { steps } = fr.recipes[r.id];
    const cles = new Set(r.ingredients.map((x) => x.key));
    const e = coupesDeRecette({ frSteps: steps, ingredients: r.ingredients, nomFr: fr.ingredients });
    expect(e).toHaveLength(steps.length);
    e.forEach(({ lignes }) => {
      expect(new Set(lignes.map((l) => l.key)).size).toBe(lignes.length);
      lignes.forEach((l) => {
        if (!cles.has(l.key) || (l.forme !== null && !FORMES.includes(l.forme)))
          throw new Error(`${r.id} : ${JSON.stringify(l)}`);
        if (l.forme) avecForme++;
      });
    });
  });
  expect(avecForme).toBeGreaterThan(1500);
});

test('couleursDe : trois couleurs pour tout aliment, connu ou non', () => {
  const HEX = /^#[0-9a-f]{6}$/i;
  ['carotte', 'oignon', 'courgette', 'poulet-filet', 'inconnu', '', null, undefined].forEach((k) => {
    const c = couleursDe(k);
    expect(Object.keys(c).sort()).toEqual(['clair', 'cote', 'dessus']);
    Object.values(c).forEach((v) => expect(v).toMatch(HEX));
  });
  expect(couleursDe('carotte')).not.toEqual(couleursDe('courgette'));
});
