// Fiche recette (maquette du 31/12) : premier écran, vignettes repliées et fonctions gardées.
const fs = require('fs');
const path = require('path');
const { cesure } = require('../lib/menus/cesure');

const src = fs.readFileSync(
  path.join(__dirname, '..', 'components', 'menus', 'RecipeScreen.js'),
  'utf8'
);
const rang = (x) => {
  const i = src.indexOf(x);
  expect([x, i >= 0]).toEqual([x, true]);
  return i;
};

describe('fiche recette', () => {
  test('ordre : photo, titre, repères, alerte, ingrédients, puis le reste', () => {
    const ordre = [
      '<RecipeVisual',
      '<TexteEquilibre style={s.title} lignesMax={2}>',
      '<Text style={s.reperes}>',
      '{warning ? (',
      '<View style={s.bubbles}>',
      'style={s.personnesRang}',
      '<View style={s.noteRang}>',
      "<Repli titre={t('recipe.steps')} compte={steps.length || null} ouvert nu>",
      '<FicheInfos fiche',
      "<Repli titre={t('recipe.nutrition')}>",
      '<AvisSection',
      '<View style={s.bar}>',
    ].map(rang);
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
  });

  test('4 colonnes, 3 rangées au plus, puis « + N, Tout voir »', () => {
    expect(src).toContain('const COLONNES = 4;');
    expect(src).toContain('const VIGNETTES_MAX = COLONNES * 3;');
    expect(src).toContain('shownLines.length > VIGNETTES_MAX ? VIGNETTES_MAX - 1 : shownLines.length');
    expect(src).toContain('`+ ${nbCaches}`');
    expect(src).toContain("t('muscu.v2_seeAll')");
    expect(src).toContain('shownLines.slice(nbVues)');
  });

  test('photo : plus il y a d’ingrédients, moins elle est haute, mais toujours grande', () => {
    const corps = src.match(/export function hauteurPhoto\([\s\S]*?\n\}/)[0].replace('export ', '');
    const hauteurPhoto = new Function(`const RECOUVRE = 28; ${corps}; return hauteurPhoto;`)();
    for (const [largeur, visible] of [
      [390, 666],
      [375, 523],
    ]) {
      const h = [1, 2, 3].map((n) => hauteurPhoto({ largeur, visible, panneau: 96 + n * 134 }));
      expect(h).toEqual([...h].sort((a, b) => b - a));
      expect(h[2]).toBeGreaterThanOrEqual(Math.round(largeur * 0.55));
      expect(h[0]).toBeGreaterThan(h[2] + 60);
      expect(h[0]).toBeLessThanOrEqual(visible * 0.7 + 1);
    }
  });

  test('nom long : césures entre syllabes, noms courts et autres écritures intacts', () => {
    const vue = (x) => cesure(x).replace(/\u00AD/g, '|');
    expect(vue('Hähnchenbrustfilet')).toBe('Hähn|chen|brust|filet');
    expect(vue('Kichererbsen')).toBe('Kicher|erbsen');
    expect(vue('Cherrytomate')).toBe('Cherry|tomate');
    expect(vue('Hähnchenkeule')).toBe('Hähnchen|keule');
    expect(vue('Tomatenmark')).toBe('Toma|ten|mark');
    expect(vue('Knoblauchzehen')).toMatch(/zehen$/);
    for (const x of ['Carotte', 'Crème fraîche', '鶏むね肉とじゃがいものスープ']) expect(cesure(x)).toBe(x);
    for (const x of ['Rinderhackfleisch', 'Подсолнечное масло']) expect(cesure(x).replace(/\u00AD/g, '')).toBe(x);
  });

  test('« + » : menu, liste et achat ; remplacer et fait maison sur la vignette', () => {
    expect(src).toMatch(
      /actionsAjout = \[[\s\S]*onPress: addToMenu[\s\S]*onPress: openPick[\s\S]*onPress: acheter,/
    );
    expect(src).toContain('onRemplacer={setSubFor}');
    expect(src).toContain('onFaire={setFaitFor}');
  });
});
