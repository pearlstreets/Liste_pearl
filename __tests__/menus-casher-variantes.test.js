// Régime « casher possible » jugé sur les ingrédients, et grands classiques en versions classique, halal et casher.
import fs from 'fs';
import path from 'path';
import {
  getIngredients,
  getRecipe,
  getRecipeIndex,
  getRecipes,
  getTexts,
  resetMenusCache,
} from '../lib/menus/recipes';
import { getCore, idFromRow } from '../lib/menus/catalog';
import { CASHER, estCasher, traitsCasher } from '../lib/menus/casher';
import {
  casherRows,
  eligibleCatalog,
  etiquettesCuisinees,
  recipeConflicts,
} from '../lib/menus/pool';
import { recipeWarnings } from '../lib/menus/allergens';
import { eligibleRecipes } from '../lib/menus/planner';
import { substituerRecette } from '../lib/menus/coursesFoyer';
import { filterRecipes, recipesByPantry, searchRecipes } from '../lib/menus/search';
import { buildSearchIndex, searchCatalog, resultRecipes } from '../lib/menus/searchIndex';
import { recipesForMeal } from '../lib/menus/muscu';
import { estClassique } from '../lib/menus/paysConnus';
import {
  VARIANTES,
  classiqueDe,
  demandeVersion,
  uneParPlat,
  versionPour,
  versionsDe,
} from '../lib/menus/variantes';

const R = require('../scripts/menus-gen/regimes');

const RACINE = path.join(__dirname, '..');
const ing = getIngredients();
afterAll(() => resetMenusCache());

const recette = (cles, tags = ['sans-porc', 'sans-lactose'], plus = {}) => ({
  id: 'essai',
  tags,
  ingredients: cles.map((key) => ({ key, qty: 100, unit: 'g' })),
  ...plus,
});
const PORC_OK = ['sans-porc'];

describe('casher possible : ingrédients', () => {
  test.each([
    'lardons',
    'jambon-cru',
    'sang-porc',
    'crabe',
    'moule',
    'huitre',
    'calamar',
    'poulpe',
    'bulot',
    'lapin',
    'lotte',
    'anguille',
    'aile-raie',
    'cuisse-grenouille',
    'gelatine',
    'cle-inconnue',
  ])('%s : exclu', (k) => {
    expect(estCasher(recette(['riz', k]))).toBe(false);
  });

  test('viande et laitage jamais ensemble, poisson et laitage oui', () => {
    expect(estCasher(recette(['poulet-filet', 'riz']))).toBe(true);
    expect(estCasher(recette(['poulet-filet', 'creme'], PORC_OK))).toBe(false);
    expect(estCasher(recette(['boeuf-hache', 'fromage-rape'], PORC_OK))).toBe(false);
    expect(estCasher(recette(['saumon', 'creme'], PORC_OK))).toBe(true);
    expect(estCasher(recette(['pomme-de-terre', 'fromage-raclette'], PORC_OK))).toBe(true);
  });

  test('bouillon : compté comme viande, sauf recette végétarienne', () => {
    expect(estCasher(recette(['bouillon', 'creme'], PORC_OK))).toBe(false);
    expect(estCasher(recette(['bouillon', 'creme'], ['sans-porc', 'vegetarien']))).toBe(true);
    expect(estCasher(recette(['bouillon', 'poulet-filet'], PORC_OK))).toBe(true);
  });

  test('doute laissé par les étiquettes, recette personnelle ou vide : exclu', () => {
    expect(estCasher(recette(['riz'], []))).toBe(false);
    expect(estCasher(recette(['poulet-filet', 'riz'], PORC_OK))).toBe(false);
    expect(estCasher(recette(['riz'], undefined, { custom: true }))).toBe(false);
    expect(estCasher(recette([]))).toBe(false);
    expect(estCasher(null)).toBe(false);
  });

  test('aucun porc, crustacé ni animal interdit du catalogue ne passe', () => {
    const permis = Object.keys(ing).filter((k) => !(traitsCasher(k) & 1));
    const louches = permis.filter((k) =>
      /porc|lardon|jambon-(?!dinde)|bacon|crevette|crabe|homard|lapin|raie|lotte|anguille|escargot|gelatine|sang$/.test(
        k
      )
    );
    expect(louches).toEqual([]);
    expect(permis.length).toBeGreaterThan(400);
  });
});

describe('casher possible : catalogue', () => {
  test('colonnes et recettes lues une à une donnent le même verdict', () => {
    const c = getCore();
    const rows = casherRows(c);
    const ecarts = [];
    let n = 0;
    for (let i = 0; i < c.N; i++) {
      if (c.cols.flags[i] & 4) continue;
      const id = idFromRow(i);
      if (estCasher(getRecipe(id)) !== !!rows[i]) ecarts.push(id);
      n += rows[i];
    }
    expect(ecarts).toEqual([]);
    expect(n).toBeGreaterThan(1000);
  }, 120000);

  test('aucune étape ne cite un aliment interdit, ni un laitage avec de la viande', () => {
    const registre = JSON.parse(
      fs.readFileSync(path.join(RACINE, 'scripts', 'menus-gen', 'monde', 'registry.json'), 'utf8')
    );
    const lots = path.join(RACINE, 'scripts', 'menus-monde', 'lots');
    const monde = new Map();
    for (const pays of new Set(Object.keys(registre).map((k) => k.split('/')[0]))) {
      const dossier = path.join(lots, pays);
      if (!fs.existsSync(dossier)) continue;
      for (const f of fs.readdirSync(dossier).filter((x) => /^recettes-.*\.js$/.test(x))) {
        const module = { exports: null };
        Function(
          'module',
          'require',
          fs.readFileSync(path.join(dossier, f), 'utf8')
        )(module, require);
        for (const x of module.exports) {
          const n = registre[`${pays}/${x.id}`];
          if (n !== undefined) monde.set(`w-${n.toString(36)}`, x.t.fr.slice(1));
        }
      }
    }
    const fr = getTexts('fr');
    // formes et textures, pas des aliments (« en boudin » et « en escargot » ne sont pas cherchés)
    const FORMES = ['creme lisse', 'poisson lapin en double'];
    const faux = new RegExp(` (${[...R.FAUX_AMIS, ...FORMES].join('|')})(?= )`, 'g');
    const INTERDIT =
      / (lapin|lievre|cheval|sanglier|grenouilles?|gelatine|anguille|lotte|raie|requin|silure|esturgeon|caviar|espadon|porc|lardons?|lard|saindoux|jambon|bacon|chorizo|crevettes?|crabe|homard|calamars?|poulpe|seiche|huitres?|palourdes?|fruits de mer) /;
    const LAITAGE =
      / (creme|beurre|beurrez|beurree?|fromage|parmesan|gruyere|yaourt|mozzarella|feta|ricotta|mascarpone|lait) /;
    const trouvees = [];
    const c = getCore();
    const ids = new Set(getRecipes().map((r) => r.id));
    for (let i = 0; i < c.N; i++) ids.add(idFromRow(i));
    for (const id of ids) {
      const r = getRecipe(id);
      if (!r || !estCasher(r)) continue;
      const etapes = monde.get(id) || (id.startsWith('w-') ? [] : fr.recipeSteps(id));
      const viande = r.ingredients.some((x) => traitsCasher(x.key) & 2);
      const t = ` ${etapes.map((e) => ` ${R.norm(e)} `.replace(faux, ' ')).join(' ')} `;
      const m = INTERDIT.exec(t) || (viande && LAITAGE.exec(t));
      if (m) trouvees.push(`${id} :${t.slice(Math.max(0, m.index - 40), m.index + 30)}`);
    }
    expect(trouvees).toEqual([]);
  }, 120000);

  test('semaine, recherche et sport : seulement des recettes casher possibles', () => {
    const profile = { adults: 2, diets: [CASHER] };
    const el = eligibleCatalog(getRecipeIndex(), ing, profile);
    expect(el.legacyMains.length).toBeGreaterThan(20);
    expect(el.legacyMains.filter((r) => !estCasher(r))).toEqual([]);
    const { mains } = eligibleRecipes({ recipes: getRecipes(), ingredients: ing, profile });
    expect(mains.length).toBeGreaterThan(20);
    expect(mains.filter((r) => !estCasher(r))).toEqual([]);
    const filtrees = filterRecipes(getRecipes(), { tags: [CASHER] });
    expect(filtrees).toEqual(getRecipes().filter((r) => estCasher(r)));
    const sport = recipesForMeal(
      getRecipes(),
      { kcal: 700, p: 40, c: 70, f: 20 },
      { diets: [CASHER] }
    );
    expect(sport.length).toBeGreaterThan(0);
    expect(sport.filter((x) => !estCasher(x.recipe))).toEqual([]);
  });

  test('remplacement : l’alerte casher suit la recette cuisinée', () => {
    const r = recette(['poulet-filet', 'creme', 'riz'], PORC_OK);
    const profile = { diets: [CASHER] };
    expect(recipeConflicts(r, ing, profile)).not.toBeNull();
    const vege = substituerRecette(r, { 'poulet-filet': 'tofu' });
    expect(etiquettesCuisinees(vege, ing).has(CASHER)).toBe(true);
  });

  test('recette personnelle : porc, lapin ou viande avec un laitage signalés', () => {
    const signale = (...cles) =>
      recipeWarnings({
        recipe: { ...recette(cles, []), custom: true, title: '' },
        profile: { diets: [CASHER] },
        ingredients: ing,
        texts: getTexts('fr'),
      }).found;
    expect(signale('lardons')).toBe(true);
    expect(signale('lapin')).toBe(true);
    expect(signale('poulet-filet', 'creme')).toBe(true);
    expect(signale('poulet-filet', 'riz')).toBe(false);
    expect(signale('creme', 'riz')).toBe(false);
  });
});

describe('versions des grands classiques', () => {
  const TROIS = ['raclette-complete', 'raclette-halal', 'raclette-casher'];
  const tout = () => true;

  test('classique sans régime, version du régime choisi sinon', () => {
    expect(versionPour('raclette-complete', [], tout)).toBe('raclette-complete');
    expect(versionPour('raclette-complete', undefined, tout)).toBe('raclette-complete');
    expect(versionPour('raclette-complete', ['sans-porc'], tout)).toBe('raclette-complete');
    expect(versionPour('raclette-complete', ['halal-possible'], tout)).toBe('raclette-halal');
    expect(versionPour('raclette-complete', [CASHER], tout)).toBe('raclette-casher');
    expect(versionPour('raclette-halal', [CASHER], tout)).toBe('raclette-halal');
    expect(versionPour('inconnue', [CASHER], tout)).toBe('inconnue');
    expect(versionPour('raclette-complete', [CASHER], (x) => x !== 'raclette-casher')).toBe(
      'raclette-complete'
    );
  });

  test('sélecteur : versions présentes seulement, rien quand le plat convient tel quel', () => {
    for (const id of TROIS) expect(versionsDe(id, tout).map((x) => x.id)).toEqual(TROIS);
    expect(
      versionsDe('raclette-complete', (x) => x !== 'raclette-casher').map((x) => x.version)
    ).toEqual(['classique', 'halal']);
    expect(versionsDe('raclette-complete', (x) => x === 'raclette-complete')).toEqual([]);
    expect(versionsDe('pierrade-complete', tout)).toEqual([]);
    expect(versionsDe('inconnue', tout)).toEqual([]);
  });

  test('une seule carte par plat', () => {
    const list = [...TROIS, 'autre'].map((id) => ({ id }));
    const ids = (diets, l = list) => uneParPlat(l, diets).map((r) => r.id);
    expect(ids([])).toEqual(['raclette-complete', 'autre']);
    expect(ids(['halal-possible'])).toEqual(['raclette-halal', 'autre']);
    expect(ids([CASHER])).toEqual(['raclette-casher', 'autre']);
    expect(ids([CASHER], [{ id: 'raclette-complete' }])).toEqual(['raclette-complete']);
    expect(ids([], [{ id: 'raclette-halal' }])).toEqual([]);
  });

  test('versions écrites : chacune convient au régime qu’elle annonce', () => {
    let vues = 0;
    for (const [id, v] of Object.entries(VARIANTES)) {
      expect(classiqueDe(v.halal)).toBe(id);
      const halal = v.halal !== id && getRecipe(v.halal);
      const casher = v.casher !== id && getRecipe(v.casher);
      if (halal) expect([v.halal, halal.tags.includes('halal-possible')]).toEqual([v.halal, true]);
      if (casher) expect([v.casher, estCasher(casher)]).toEqual([v.casher, true]);
      vues += (halal ? 1 : 0) + (casher ? 1 : 0);
    }
    expect(vues).toBeGreaterThanOrEqual(2);
  });

  test('mots de recherche qui montrent les versions', () => {
    for (const q of [
      'raclette halal',
      'Casher',
      'kosher raclette',
      'راكليت حلال',
      '清真',
      'コーシャ',
      'кошерная',
    ])
      expect([q, demandeVersion(q)]).toEqual([q, true]);
    for (const q of ['raclette', '', undefined, 'chalet'])
      expect([q, demandeVersion(q)]).toEqual([q, false]);
  });

  test('recherche : une carte selon le profil, toutes les versions avec « halal » ou « casher »', async () => {
    const fr = getTexts('fr');
    await buildSearchIndex('fr');
    const base = {
      filters: {},
      titleOf: (r) => fr.recipeTitle(r.id),
      ingredientNameOf: (k) => fr.ingredientName(k),
    };
    const garde = (l) => l.map((r) => r.id).filter((id) => TROIS.includes(id));
    const cherche = (o) => garde(searchRecipes(getRecipes(), { ...base, ...o }));
    const catalogue = (o) => {
      const catalog = getRecipeIndex();
      return garde(resultRecipes(searchCatalog({ ...base, ...o, catalog, lang: 'fr' }), catalog));
    };
    for (const f of [cherche, catalogue]) {
      expect(f({ query: 'raclette' })).toEqual(['raclette-complete']);
      expect(f({ query: 'raclette', diets: ['halal-possible'] })).toEqual(['raclette-halal']);
      expect(f({ query: 'raclette', diets: [CASHER] })).toEqual(['raclette-casher']);
      expect(f({ query: 'raclette', filters: { tags: [CASHER] } })).toEqual(['raclette-casher']);
      expect(f({ query: 'raclette halal' })).toContain('raclette-halal');
      expect(f({ query: 'raclette casher' })).toContain('raclette-casher');
    }
    const frigo = recipesByPantry(
      getRecipes(),
      getRecipe('raclette-casher').ingredients.map((i) => i.key),
      {
        ...base,
        ingredients: ing,
        diets: [CASHER],
      }
    );
    expect(garde(frigo.map((x) => x.recipe))).toEqual(['raclette-casher']);
  });

  test('plat connu d’un pays : ses versions aussi', () => {
    const pays = ['fr', 'FR'].find((p) => estClassique(p, 'raclette-complete'));
    if (pays) expect(estClassique(pays, 'raclette-casher')).toBe(true);
  });

  test('fiche : la version du profil s’ouvre, sauf pour un repas déjà prévu ; textes dans les 13 langues', () => {
    const fiche = fs.readFileSync(
      path.join(RACINE, 'components', 'menus', 'RecipeScreen.js'),
      'utf8'
    );
    expect(fiche).toMatch(/props\.mealKey \? props\.id : versionPour\(props\.id/);
    expect(fiche).toContain('onPress={() => onVersion(x.id)}');
    const langues = fs.readdirSync(path.join(RACINE, 'locales')).filter((x) => x.endsWith('.json'));
    expect(langues).toHaveLength(13);
    for (const f of langues) {
      const { menus } = JSON.parse(fs.readFileSync(path.join(RACINE, 'locales', f), 'utf8'));
      expect([f, !!menus.tags[CASHER]]).toEqual([f, true]);
      expect(Object.keys(menus.recipe.version)).toEqual(['label', 'classique', 'halal', 'casher']);
    }
  });
});
