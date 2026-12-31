// Étape de cuisine : une ligne par aliment (à couper, à ajouter, simple), geste en titre et consigne entière.
import React from 'react';
import fs from 'fs';
import path from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import LignesAliments, {
  commenceParLeGeste,
  clesDeLEtape,
  coupesDesEtapes,
  gesteSur,
  lignesAMontrer,
  quantiteEtNom,
  tailleVue,
  LIGNES_MAX,
} from '../components/menus/cuisine/LignesAliments';
import Maintenant from '../components/menus/cuisine/Maintenant';
import { getRecipes, getTexts } from '../lib/menus/recipes';

jest.mock('react-native', () => {
  const R = require('react');
  const boite = (p) =>
    R.createElement(
      'div',
      {
        role: p.accessibilityRole,
        'aria-label': p.accessibilityLabel,
        'data-ok': p.accessibilityState && String(p.accessibilityState.checked),
      },
      p.children
    );
  return {
    View: boite,
    ScrollView: boite,
    TouchableOpacity: boite,
    Text: (p) => R.createElement('span', null, p.children),
    Animated: { View: boite, Value: function Value() {} },
    I18nManager: { isRTL: false },
    Platform: { OS: 'ios' },
    useWindowDimensions: () => ({ width: 375, height: 667, fontScale: 1 }),
  };
});
jest.mock('../components/ui/IoniconsSens', () => ({
  Ionicons: (p) => require('react').createElement('i', { 'data-i': p.name }),
}));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/ui/anim', () => ({ useMouvementReduit: () => true, SORTIE: null }));
jest.mock('../components/ui/TexteEquilibre', () => ({
  __esModule: true,
  default: (p) => require('react').createElement('h1', null, p.children),
}));
jest.mock('../components/menus/theme', () => ({ TAILLES: { marge: 20 } }));
jest.mock('../components/menus/useT', () => {
  const m = require('../locales/fr.json').menus;
  const t = (k) => k.split('.').reduce((o, x) => (o == null ? o : o[x]), m) || k;
  return { __esModule: true, default: () => t };
});
jest.mock('../components/menus/BoutonLectureVoix', () => ({
  __esModule: true,
  default: () => 'VOIX',
}));
jest.mock('../components/menus/RecipeVisual', () => ({
  IngredientThumb: (p) => require('react').createElement('img', { alt: `photo-${p.ingKey}` }),
}));
jest.mock('../components/menus/cuisine/DessinCoupe', () => ({
  __esModule: true,
  LARGEUR_COUPE: 78,
  HAUTEUR_COUPE: 68,
  default: (p) => require('react').createElement('img', { alt: `${p.forme}-${p.cle}` }),
}));
jest.mock('../components/menus/cuisine/ui', () => ({
  C: {},
  Progression: () => 'BARRE',
  RappelRemplacement: (p) => p.texte || null,
  toucher: () => {},
}));
jest.mock('../services/photoManifest', () => ({ useManifestVersion: () => 0 }));
jest.mock('../lib/menus/photoManifest', () => ({ remoteIngredientSource: () => ({ uri: 'x' }) }));

const rendu = (p) => renderToStaticMarkup(<LignesAliments onCocher={() => {}} {...p} />);
const images = (html) => [...html.matchAll(/alt="([^"]+)"/g)].map((m) => m[1]);
const cases = (html) => (html.match(/role="checkbox"/g) || []).length;

const carotte = { key: 'carotte', nom: 'Carottes', qte: '3' };
const navet = { key: 'navet', nom: 'Navets', qte: '2' };
const coupee = (key, o) => ({
  key,
  forme: 'rondelles',
  nouvelle: true,
  taille: '1 cm',
  premiere: true,
  ...o,
});

describe('étape de coupe', () => {
  test('photo, flèche, dessin, quantité, forme, taille et pastille', () => {
    const h = rendu({
      lignes: [carotte],
      coupes: [coupee('carotte')],
      geste: 'couper',
      lang: 'fr',
    });
    expect(images(h)).toEqual(['photo-carotte', 'rondelles-carotte']);
    expect(h).toContain('arrow-forward');
    expect(h).toContain('3 carottes');
    expect(h).toContain('En rondelles');
    expect(h).toMatch(/1\s?cm/);
    expect(h).toContain('data-ok="false"');
  });

  test('pastille cochée ; aliment non coupé : photo seule, cochable aussi', () => {
    const h = rendu({
      lignes: [carotte, navet],
      coupes: [coupee('carotte')],
      geste: 'couper',
      faits: { carotte: true },
    });
    expect(cases(h)).toBe(2);
    expect(h).toContain('data-ok="true"');
    expect(images(h)).toEqual(['photo-carotte', 'rondelles-carotte', 'photo-navet']);
  });

  test('deux colonnes : le dessin seul, toujours cochable', () => {
    const lignes = [carotte, navet, { key: 'oignon', nom: 'Oignon', qte: '1' }];
    const h = rendu({ lignes, coupes: lignes.map((l) => coupee(l.key)), geste: 'couper', max: 44 });
    expect(images(h)).toEqual(['rondelles-carotte', 'rondelles-navet', 'rondelles-oignon']);
    expect(cases(h)).toBe(3);
  });

  test('ingrédient remplacé : retrouvé par sa clé d’origine, dessiné à ses couleurs', () => {
    const h = rendu({
      lignes: [{ ...navet, origine: 'carotte' }],
      coupes: [coupee('carotte')],
      geste: 'couper',
    });
    expect(images(h)).toEqual(['photo-navet', 'rondelles-navet']);
  });
});

describe('étape d’ajout et lignes simples', () => {
  const dejaCoupe = coupee('carotte', { nouvelle: false, premiere: false });
  test('numéros dès 2 aliments, dessin si déjà coupé, quantité à la première apparition seulement', () => {
    const h = rendu({
      lignes: [carotte, navet],
      coupes: [
        dejaCoupe,
        { key: 'navet', forme: null, nouvelle: false, taille: null, premiere: true },
      ],
      geste: 'ajouter',
      lang: 'fr',
    });
    expect(images(h)).toEqual(['rondelles-carotte', 'photo-navet']);
    expect(h).toContain('<span>1</span>');
    expect(h).toContain('<span>2</span>');
    expect(h).toContain('>Carottes<');
    expect(h).toContain('2 navets');
    expect(cases(h)).toBe(0);
  });

  test('un seul aliment : pas de numéro', () => {
    expect(rendu({ lignes: [carotte], coupes: [dejaCoupe], geste: 'ajouter' })).not.toContain(
      '<span>1</span>'
    );
  });

  test('sans coupe connue : photo, quantité, nom, rien à cocher', () => {
    const h = rendu({ lignes: [carotte], coupes: null, geste: null, lang: 'de' });
    expect(images(h)).toEqual(['photo-carotte']);
    expect(h).toContain('3 Carottes');
    expect(cases(h)).toBe(0);
  });

  test('« au goût » passe sous le nom ; très longue liste : « + N »', () => {
    expect(rendu({ lignes: [{ key: 'sel', nom: 'Sel', qte: 'au goût', gout: true }] })).toMatch(
      /Sel<\/span><span>au\sgoût/
    );
    const lignes = Array.from({ length: LIGNES_MAX + 3 }, (_, i) => ({
      key: `k${i}`,
      nom: `N${i}`,
      qte: '',
    }));
    expect(rendu({ lignes, onPlus: () => {} })).toContain('+ 3');
    expect(rendu({ lignes })).not.toContain('+ 3');
    expect(rendu({ lignes: [] })).toBe('');
  });
});

describe('aliments déjà dans le plat', () => {
  const lignes = [{ key: 'miel' }, { key: 'pomme' }];
  const coupe = (dedans) => ({ dedans: new Set(dedans) });
  const cles = (...a) => lignesAMontrer(...a).map((l) => l.key);

  it('ajouter : seulement ce qui est nouveau', () => {
    expect(cles(lignes, coupe(['pomme']), 'ajouter')).toEqual(['miel']);
    expect(cles(lignes, coupe(['pomme']), 'cuire')).toEqual(['miel', 'pomme']);
    expect(cles(lignes, coupe(['miel', 'pomme']), 'ajouter')).toEqual(['miel', 'pomme']);
    expect(cles(lignes, null, 'ajouter')).toEqual(['miel', 'pomme']);
  });

  it('recettes réelles : une étape d’ajout garde toujours au moins un aliment', () => {
    let filtrees = 0;
    getRecipes().forEach((r) => {
      const steps = getTexts('fr').recipeSteps(r.id) || [];
      coupesDesEtapes(r, steps, 'fr').forEach((c) => {
        const vues = lignesAMontrer(c.lignes, c, c.geste);
        if (c.lignes.length) expect(vues.length).toBeGreaterThan(0);
        if (vues.length < c.lignes.length) filtrees += 1;
      });
    });
    expect(filtrees).toBeGreaterThan(20);
  });
});

describe('quantité et nom', () => {
  test('français : liaison après une unité, nom qui porte son unité', () => {
    expect(quantiteEtNom('300 g', 'Riz', 'fr')).toBe('300 g de riz');
    expect(quantiteEtNom('4 c. à soupe', "Huile d'olive", 'fr')).toBe(
      "4 c. à soupe d'huile d'olive"
    );
    expect(quantiteEtNom('250 g', 'Haricots verts', 'fr')).toBe('250 g de haricots verts');
    expect(quantiteEtNom('200 g', 'Épinards', 'fr')).toBe("200 g d'épinards");
    expect(quantiteEtNom('2', 'Ail (gousses)', 'fr')).toBe("2 gousses d'ail");
    expect(quantiteEtNom('1', 'Laurier (feuille)', 'fr')).toBe('1 feuille de laurier');
    expect(quantiteEtNom('', 'Ail (gousses)', 'fr')).toBe('Ail');
    expect(quantiteEtNom('20 g', 'Ail (gousses)', 'fr')).toBe("20 g d'ail");
    expect(quantiteEtNom('3', 'Carottes', 'fr')).toBe('3 carottes');
    expect(quantiteEtNom('', 'Riz', 'fr')).toBe('Riz');
    expect(quantiteEtNom('300 g', 'Reis', 'de')).toBe('300 g Reis');
  });
});

describe('geste en titre', () => {
  const etape = (texte, coupe, lignes) =>
    renderToStaticMarkup(
      <Maintenant etiquette="Maintenant" texte={texte} lang="fr" coupe={coupe} lignes={lignes} />
    );
  test('geste sûr seulement', () => {
    expect(gesteSur(null)).toBe(null);
    expect(gesteSur({ geste: 'autre', lignes: [] })).toBe(null);
    expect(gesteSur({ geste: 'couper', lignes: [coupee('x', { nouvelle: false })] })).toBe(null);
    expect(gesteSur({ geste: 'couper', lignes: [coupee('x')] })).toBe('couper');
    expect(gesteSur({ geste: 'ajouter', lignes: [] })).toBe(null);
    expect(gesteSur({ geste: 'four', lignes: [] })).toBe('four');
  });

  test('l’étape doit commencer par ce geste, sinon sa première phrase sert de titre', () => {
    expect(commenceParLeGeste('Ajouter le riz.', 'ajouter')).toBe(true);
    expect(commenceParLeGeste('Hors du feu, ajouter la crème.', 'ajouter')).toBe(true);
    expect(commenceParLeGeste('Battre les œufs, puis verser.', 'ajouter')).toBe(false);
    expect(commenceParLeGeste('Égoutter les pâtes et servir.', 'servir')).toBe(false);
    expect(commenceParLeGeste('Éplucher et couper les carottes.', 'couper')).toBe(true);
    expect(gesteSur({ geste: 'four', lignes: [], sur: false })).toBe(null);
  });

  test('« Coupez » et la consigne entière dessous, voix gardée', () => {
    const texte = 'Couper les carottes en rondelles. Réserver au frais.';
    const h = etape(texte, { geste: 'couper', lignes: [coupee('carotte')] }, [carotte]);
    expect(h).toContain('<h1>Coupez</h1>');
    expect(h).toContain(texte);
    expect(h).toContain('Touchez chaque aliment une fois prêt.');
    expect(h).toContain('VOIX');
  });

  test('geste inconnu : la première phrase en titre, la suite dessous', () => {
    const h = etape('Mélanger le tout. Goûter.', { geste: 'autre', lignes: [] }, []);
    expect(h).toContain('<h1>Mélanger le tout</h1>');
    expect(h).toContain('Goûter.');
    expect(h).toContain('Maintenant');
  });
});

describe('recettes réelles', () => {
  test('coupes alignées sur les étapes affichées, sinon aucune', () => {
    const recette = getRecipes().find((r) => getTexts('fr').recipeSteps(r.id).length > 2);
    const { id } = recette;
    const steps = getTexts('en').recipeSteps(id);
    expect(coupesDesEtapes(recette, steps, 'en')).toHaveLength(steps.length);
    expect(coupesDesEtapes(recette, steps.slice(1), 'en')).toEqual([]);
    expect(coupesDesEtapes({ id: 'w-1', ingredients: [] }, steps, 'en')).toEqual([]);
    expect(coupesDesEtapes(null, null, 'fr')).toEqual([]);
  });

  test('clés dans l’ordre du texte, puis celles du plan, sans doublon', () => {
    expect(clesDeLEtape({ lignes: [{ key: 'b' }, { key: 'a' }] }, ['a', 'c'])).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(clesDeLEtape(null, ['a'])).toEqual(['a']);
  });

  test('taille écrite dans la langue', () => {
    const net = (s) => s.replace(/[\u00a0\u2066-\u2069]/g, ' ').trim();
    expect(net(tailleVue('2 à 3 cm', 'fr'))).toBe('2 à 3 cm');
    expect(net(tailleVue('2 à 3 cm', 'de'))).toBe('2-3 cm');
    expect(net(tailleVue('0,5 cm', 'en'))).toBe('0.5 cm');
    expect(net(tailleVue('5 mm', 'ru'))).toBe('5 мм');
    expect(tailleVue(null, 'fr')).toBe('');
  });
});

test('flèche retournée en arabe, mosaïque retirée, coupes branchées dans les deux modes', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '../components/menus', f), 'utf8');
  expect(lire('cuisine/LignesAliments.js')).toContain("from '../../ui/IoniconsSens'");
  expect(lire('cuisine/Maintenant.js')).not.toContain('GrandesVignettes');
  for (const f of ['KitchenMode.js', 'CookMode.js']) {
    expect(lire(f)).toContain('coupesDesEtapes(recipe, steps, lang)');
    expect(lire(f)).toMatch(/coupe=\{/);
  }
});
