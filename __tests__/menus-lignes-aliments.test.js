// Étape de cuisine : une ligne par aliment (à couper, à ajouter, simple), geste en titre, repères, sans paragraphe.
import React from 'react';
import fs from 'fs';
import path from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import LignesAliments, {
  actionsDesEtapes,
  clesDeLAction,
  debutDe,
  nomEtQuantite,
  pastilles,
  phrasesDe,
  suiteCourte,
  disposition,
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
// découpe en actions : une par étape, module testé de son côté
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
jest.mock('../components/ui/ImageCache', () => ({
  __esModule: true,
  default: (p) => require('react').createElement('img', { alt: p.source.uri }),
}));
jest.mock('../components/menus/cuisine/ui', () => ({
  C: {},
  Progression: () => 'BARRE',
  RappelRemplacement: (p) => p.texte || null,
  toucher: () => {},
}));
jest.mock('../services/photoManifest', () => ({ useManifestVersion: () => 0 }));
jest.mock('../lib/menus/photoManifest', () => ({
  remoteIngredientSource: (k) => (k === 'inconnu' ? null : { uri: `photo-${k}` }),
  remoteCoupeSource: (k, f) => (k === 'carotte' ? { uri: `${f}-${k}` } : null),
}));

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
  ...o,
});

describe('étape de coupe', () => {
  test('photo de l’aliment coupé, nom, quantité, forme et taille', () => {
    const h = rendu({
      lignes: [carotte],
      coupes: [coupee('carotte')],
      geste: 'couper',
      lang: 'fr',
    });
    expect(images(h)).toEqual(['rondelles-carotte']);
    expect(h).toContain('>Carottes<');
    expect(h).toContain('<span>3</span>');
    expect(h).toMatch(/En rondelles · 1\s?cm/);
    expect(h).toContain('data-ok="false"');
  });

  test('photo coupée pas encore en ligne : l’aliment entier ; aucune photo : une icône', () => {
    const lignes = [navet, { key: 'inconnu', nom: 'Panais', qte: '1' }];
    const h = rendu({ lignes, coupes: lignes.map((l) => coupee(l.key)), geste: 'couper' });
    expect(images(h)).toEqual(['photo-navet']);
    expect(h).toContain('nutrition-outline');
  });

  test('carte touchée : cochée ; aliment sans coupe connue, cochable aussi', () => {
    const h = rendu({
      lignes: [carotte, navet],
      coupes: [coupee('carotte')],
      geste: 'couper',
      faits: { carotte: true },
    });
    expect(cases(h)).toBe(2);
    expect(h).toContain('data-ok="true"');
    expect(h.match(/data-i="checkmark"/g)).toHaveLength(1);
  });

  test('plus d’aliments : cartes moins hautes, puis deux colonnes ; jamais plus hautes au cran suivant', () => {
    expect(disposition(4)).toEqual({ deux: false, hauteur: 126 });
    expect(disposition(6).deux).toBe(false);
    expect(disposition(6).hauteur).toBeLessThan(126);
    expect(disposition(7).deux).toBe(true);
    for (const n of [1, 5, 9])
      for (let c = 0; c < 5; c++)
        expect(disposition(n, c + 1).hauteur).toBeLessThan(disposition(n, c).hauteur);
    expect(disposition(4, 5)).toEqual({ deux: false, hauteur: 68 });
    expect(disposition(4, 99)).toEqual({ deux: true, hauteur: 62 });
  });
});

describe('étape d’ajout et lignes simples', () => {
  const dejaCoupe = coupee('carotte', { nouvelle: false });
  test('numéros dès 2 aliments, photo coupée si déjà coupé, avec sa quantité', () => {
    const h = rendu({
      lignes: [carotte, navet],
      coupes: [dejaCoupe, { key: 'navet', forme: null, nouvelle: false, taille: null }],
      geste: 'ajouter',
      lang: 'fr',
    });
    expect(images(h)).toEqual(['rondelles-carotte', 'photo-navet']);
    expect(h).toContain('<span>1</span>');
    expect(h).toContain('<span>2</span>');
    expect(h).toContain('>Carottes</span><span>3</span>');
    expect(h).toContain('>Navets</span><span>2</span>');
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
    expect(h).toContain('>Carottes</span><span>3</span>');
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

test('nom et quantité séparés : l’unité portée par le nom passe à la quantité', () => {
  const lu = (...a) => Object.values(nomEtQuantite(...a));
  expect(lu('300 g', 'Riz', 'fr')).toEqual(['Riz', '300 g']);
  expect(lu('2', 'Ail (gousses)', 'fr')).toEqual(['Ail', '2 gousses']);
  expect(lu('1', 'Laurier (feuille)', 'fr')).toEqual(['Laurier', '1 feuille']);
  expect(lu('20 g', 'Ail (gousses)', 'fr')).toEqual(['Ail', '20 g']);
  expect(lu('', 'Ail (gousses)', 'fr')).toEqual(['Ail', '']);
  expect(lu('3', 'Karotten', 'de')).toEqual(['Karotten', '3']);
});

describe('geste en titre', () => {
  const etape = (texte, action, lignes) =>
    renderToStaticMarkup(
      <Maintenant texte={texte} lang="fr" action={action} lignes={lignes} onConsigne={() => {}} />
    );
  const texte = 'Couper les carottes en rondelles. Réserver au frais.';

  test('« Coupez », la coupe sur la carte, aucun paragraphe, consigne derrière un bouton, voix gardée', () => {
    const h = etape(texte, { geste: 'couper', lignes: [coupee('carotte')] }, [carotte]);
    expect(h).toContain('<h1>Coupez</h1>');
    expect(h).toMatch(/En rondelles · 1\s?cm/);
    expect(h).not.toContain('Réserver');
    expect(h).toContain('aria-label="Voir la consigne"');
    expect(h).toContain('VOIX');
  });

  test('autres gestes : pas de coupe écrite, photo de l’aliment coupé, repères', () => {
    const reperes = { min: 60, frais: true };
    const h = etape(texte, { geste: 'melanger', lignes: [coupee('carotte')], reperes }, [carotte]);
    expect(h).not.toContain('En rondelles');
    expect(images(h)).toEqual(['rondelles-carotte']);
    expect(h).toContain('time-outline');
    expect(h).toContain('Au frais');
  });

  test('geste « autre » : la phrase de même rang, sinon la première ; sans action : la première', () => {
    const autre = (o) => ({ geste: 'autre', lignes: [], phrase: 1, phrases: 2, ...o });
    expect(etape(texte, autre(), [])).toContain('<h1>Réserver au frais</h1>');
    expect(etape(texte, autre({ phrases: 3 }), [])).toContain('<h1>Couper les carottes en');
    const h = etape(texte, null, []);
    expect(h).toContain('<h1>Couper les carottes en rondelles</h1>');
    expect(h).toContain('Voir la consigne');
    // rien de plus à lire : pas de bouton
    expect(etape('Goûter.', null, [])).not.toContain('Voir la consigne');
  });

  test('repères et suite courte', () => {
    const t = (k, o) => (o ? `${k} ${Object.values(o)}` : k);
    const lu = (r) => pastilles(r, t, 'de').map((x) => x.texte.replace(/\s/g, ' '));
    expect(lu({ min: 10, minMax: 12 })).toEqual(['cook.k.min 10-12']);
    expect(lu({ min: 0.5 })).toEqual(['cook.repere.secondes 30']);
    expect(lu({ temp: 200, feu: 'vif' })).toEqual(['200 °C', 'cook.repere.vif']);
    expect(pastilles(null, t)).toEqual([]);
    expect(suiteCourte({ geste: 'cuire' }, texte, ['Riz', 'Sel'], 'fr', t)).toBe(
      'cook.geste.cuire · Riz'
    );
    const long = 'Mettre tout ce qui reste dans le grand plat creux.';
    expect(suiteCourte(null, long, ['Riz', 'Sel', 'Ail'], 'fr', t)).toBe('Riz, Sel');
    expect(phrasesDe('Cuire 5 min. Servir. Goûter.', 'fr')).toHaveLength(3);
  });
});

describe('recettes réelles', () => {
  test('actions alignées sur les étapes affichées, sinon aucune', () => {
    const recette = getRecipes().find((r) => getTexts('fr').recipeSteps(r.id).length > 2);
    const { id } = recette;
    const steps = getTexts('en').recipeSteps(id);
    expect(actionsDesEtapes(recette, steps, 'en')).toHaveLength(steps.length);
    expect(actionsDesEtapes(recette, steps.slice(1), 'en')).toEqual([]);
    expect(actionsDesEtapes({ id: 'w-1', ingredients: [] }, steps, 'en')).toEqual([]);
    expect(actionsDesEtapes(null, null, 'fr')).toEqual([]);
  });

  test('part de chaque aliment à l’étape, eau pour le nombre de personnes', () => {
    const recette = { id: 'w-1', servings: 2, ingredients: [{ key: 'oignon', qty: 2, unit: 'u' }] };
    const vues = (persons, ...steps) => actionsDesEtapes(recette, steps, 'fr', persons);
    const [e1, e2] = vues(4, 'Couper l’oignon.', 'Verser 50 cl d’eau et cuire 10 minutes.');
    expect(e1[0].parts.oignon).toBe(1);
    expect(e2.map((x) => x.reperes.eau).filter(Boolean)).toEqual([1000]);
    // la moitié d'un côté, la moitié de l'autre : jamais le total
    vues(2, 'Couper l’oignon.', 'Ajouter la moitié de l’oignon.')[1].forEach((x) =>
      expect(x.parts.oignon).toBe(0.5)
    );
  });

  test('clés d’une action ; celles du plan seulement si elle est seule, jamais à couper', () => {
    const a = (geste) => ({ geste, lignes: [{ key: 'b' }, { key: 'a' }] });
    expect(clesDeLAction(a('cuire'), ['a', 'c'], true)).toEqual(['b', 'a', 'c']);
    expect(clesDeLAction(a('cuire'), ['a', 'c'], false)).toEqual(['b', 'a']);
    expect(clesDeLAction(a('couper'), ['a', 'c'], true)).toEqual(['b', 'a']);
    expect(clesDeLAction(null, ['a'])).toEqual(['a']);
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

test('flèche retournée en arabe, actions branchées dans les deux modes', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '../components/menus', f), 'utf8');
  expect(lire('cuisine/LignesAliments.js')).toContain("from '../../ui/IoniconsSens'");
  expect(lire('cuisine/Maintenant.js')).not.toContain('GrandesVignettes');
  for (const f of ['KitchenMode.js', 'CookMode.js']) {
    expect(lire(f)).toContain('actionsDesEtapes(recipe, steps, lang, persons)');
    expect(lire(f)).toMatch(/action=\{/);
  }
});

describe('titre court d’une phrase longue', () => {
  test('le geste, la suite reste dans la consigne', () => {
    const d = (x) => debutDe(x, 'fr');
    expect(
      d('Remplir la volaille avec la farce sans trop tasser, puis recoudre et ficeler les cuisses')
    ).toBe('Remplir la volaille avec la farce…');
    const halal = 'Choisir volaille, foies, jambon de dinde et cube de bouillon certifiés halal';
    expect(d(halal)).toBe(halal);
    expect(d('Poser la pâte dans le moule')).toBe('Poser la pâte dans le moule');
    const lieu = 'Dans un grand saladier, mélanger l’huile, le paprika et les herbes fraîches';
    expect(d(lieu)).toBe(lieu);
    const en = 'Fill the bird with the stuffing without packing it, then sew it closed';
    expect(debutDe(en, 'en')).toBe(en);
  });
});
