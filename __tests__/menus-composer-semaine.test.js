// Parcours « Composer ma semaine » : étapes et retour, première fois ou récapitulatif, cycle des goûts, allergies
// verrouillées, repas pris et créneaux, fiche « Moi », options transmises à la composition, textes des 13 langues.
import fs from 'fs';
import path from 'path';
import {
  ETAPES,
  RECAP,
  PAGE_FOYER,
  alimentsAllergie,
  alimentsDe,
  basculerRepas,
  changerPersonne,
  compteGouts,
  creneauxApresFiches,
  creneauxApresRepas,
  dejaRegle,
  alimentsAssiette,
  foyerAvecMoi,
  joursComposes,
  joursSport,
  mosaique,
  niveauSuivant,
  niveauxFoyer,
  pageApres,
  pageAvant,
  rayonsDe,
  repasMontres,
  toucherGout,
} from '../components/menus/compose/logique';
import { cleanPrefs } from '../lib/menus/profile';
import { restesDuJour } from '../components/menus/semaine/ApportsJour';
import ingredients from '../data/menus/ingredients.json';

jest.mock('react-native', () => ({
  Text: 'Text',
  View: 'View',
  StyleSheet: { create: (x) => x, hairlineWidth: 1 },
  Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove() {} }) },
  Platform: { OS: 'ios', select: (o) => o.ios },
}));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/menus/muscu/kit', () => ({ A: {}, MAX_FONT: 1.3, useRangeeSens: () => null }));

const RACINE = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');
const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
const creneaux = (...slots) => {
  const out = {};
  for (let d = 0; d < 7; d++) for (const x of ['matin', 'midi', 'soir']) out[`${d}-${x}`] = slots.includes(x);
  return out;
};
const allumes = (slots, x) => [0, 1, 2, 3, 4, 5, 6].filter((d) => slots[`${d}-${x}`]).length;
let nId = 0;
const nouvelId = () => `p${nId++}`;

describe('étapes', () => {
  test('première fois : les cinq étapes puis le récapitulatif, retour = étape précédente', () => {
    const vues = [];
    let p = ETAPES[0];
    while (p !== RECAP) {
      vues.push(p);
      p = pageApres(p, true);
    }
    expect(vues).toEqual(['vous', 'repas', 'gouts', 'chez', 'budget']);
    expect(pageAvant(RECAP, true)).toBe('budget');
    expect(pageAvant('repas', true)).toBe('vous');
    expect(pageAvant('vous', true)).toBeNull();
    expect(pageAvant(PAGE_FOYER, true)).toBe('vous');
  });
  test('habitué : chaque étape revient au récapitulatif, retour du récapitulatif = fermer', () => {
    for (const e of ETAPES) {
      expect(pageApres(e, false)).toBe(RECAP);
      expect(pageAvant(e, false)).toBe(RECAP);
    }
    expect(pageAvant(RECAP, false)).toBeNull();
  });
  test('récapitulatif direct dès que quelque chose est réglé', () => {
    const vide = { mode: 'simple', adults: 2, children: 0, slots: creneaux('soir'), excludedIngredients: [], budget: null };
    expect(dejaRegle(vide, null)).toBe(false);
    expect(dejaRegle({ ...vide, budget: 80 }, null)).toBe(true);
    expect(dejaRegle({ ...vide, prefs: { courses: 'peu' } }, null)).toBe(true);
    expect(dejaRegle(vide, { ingredients: { _: { tomate: 'adore' } } })).toBe(true);
    const moi = { id: 'a', name: '', child: false };
    expect(dejaRegle({ ...vide, mode: 'perso', members: [moi] }, null)).toBe(false);
    expect(dejaRegle({ ...vide, mode: 'perso', members: [{ ...moi, age: 40 }] }, null)).toBe(true);
    expect(dejaRegle({ ...vide, mode: 'perso', members: [{ ...moi, repas: ['soir'] }] }, null)).toBe(true);
  });
});

describe('goûts', () => {
  test('un toucher : adore, évite, jamais, neutre', () => {
    expect(niveauSuivant(undefined)).toBe('adore');
    expect(['neutre', 'adore', 'evite', 'jamais'].map(niveauSuivant)).toEqual(['adore', 'evite', 'jamais', 'neutre']);
  });
  test('allergie : aliments verrouillés, jamais modifiés ni comptés', () => {
    const profile = { excludedIngredients: ['lait'] };
    const verrous = alimentsAllergie(profile, ingredients);
    expect(verrous.has('lait')).toBe(true);
    expect(verrous.has('beurre')).toBe(true);
    expect(verrous.has('tomate')).toBe(false);
    expect(toucherGout('beurre', undefined, verrous, profile.excludedIngredients)).toBeNull();
    expect(niveauxFoyer(null, profile)).toEqual({});
    expect(compteGouts({ beurre: 'jamais', tomate: 'adore', riz: 'evite', oignon: 'jamais' }, verrous)).toEqual({
      aimes: 1,
      evites: 2,
    });
    expect(alimentsAllergie({ excludedIngredients: ['tomate'] }, ingredients).size).toBe(0);
  });
  test('ancien « à éviter » : montré Jamais, levé au toucher sans toucher aux allergies', () => {
    const ex = ['lait', 'tomate'];
    expect(niveauxFoyer({ ingredients: { _: { riz: 'adore' } } }, { excludedIngredients: ex })).toEqual({
      riz: 'adore',
      tomate: 'jamais',
    });
    expect(toucherGout('tomate', 'jamais', new Set(), ex)).toEqual({ niveau: 'neutre', exclus: ['lait'] });
    expect(toucherGout('riz', 'adore', new Set(), ex)).toEqual({ niveau: 'evite', exclus: null });
  });
});

describe('aliments', () => {
  test('tous les aliments sont dans un rayon, un seul rayon à la fois, recherche partout', () => {
    const rayons = rayonsDe(ingredients);
    const total = rayons.reduce((s, rayon) => s + alimentsDe(ingredients, { rayon }).length, 0);
    expect(total).toBe(Object.keys(ingredients).length);
    const l = alimentsDe(ingredients, { rayon: 'fruits-legumes', frequents: ['tomate'] });
    expect(l[0].cle).toBe('tomate');
    expect(l.every((x) => ingredients[x.cle].aisle === 'fruits-legumes')).toBe(true);
    const q = alimentsDe(ingredients, { rayon: 'boissons', q: 'TOMÂTE' });
    expect(q.map((x) => x.cle)).toContain('tomate');
    const garder = (k, i) => !i.pantry;
    expect(alimentsDe(ingredients, { rayon: 'epicerie', garder }).some((x) => ingredients[x.cle].pantry)).toBe(false);
  });
  test("courses 'peu' est gardé avec les autres préférences", () => {
    expect(cleanPrefs({ ...cleanPrefs({}), courses: 'peu' }).courses).toBe('peu');
    expect(cleanPrefs({}).courses || null).toBeNull();
    expect(cleanPrefs({ ...cleanPrefs({ courses: 'peu' }), courses: null }).courses || null).toBeNull();
  });
});

describe('repas pris', () => {
  const adulte = { id: 'a', name: '', child: false };
  test('ordre fixe, jamais vide, sans réponse = les trois', () => {
    expect(repasMontres(adulte)).toEqual(['matin', 'midi', 'soir']);
    expect(basculerRepas(['soir'], 'matin')).toEqual(['matin', 'soir']);
    const seul = ['soir'];
    expect(basculerRepas(seul, 'soir')).toBe(seul);
  });
  test('repas retiré : ses créneaux s’éteignent, puis reviennent à l’identique', () => {
    const slots = { ...creneaux('midi', 'soir'), '2-midi': false };
    const p = { mode: 'perso', members: [{ ...adulte, repas: ['soir'] }], adults: 1, children: 0, slots };
    const r = creneauxApresRepas(p);
    expect(allumes(r.slots, 'midi')).toBe(0);
    expect(allumes(r.slots, 'soir')).toBe(7);
    const retour = creneauxApresRepas(
      { ...p, slots: r.slots, members: [{ ...adulte, repas: ['midi', 'soir'] }] },
      { ajoute: 'midi', eteints: r.eteints }
    );
    expect(retour.slots).toEqual(slots);
  });
  test('repas mangé sans l’app : jamais allumé tout seul, sauf si la semaine se retrouvait vide', () => {
    const p = {
      mode: 'perso',
      members: [{ ...adulte, repas: ['matin', 'soir'] }],
      adults: 1,
      children: 0,
      slots: creneaux('soir'),
    };
    expect(allumes(creneauxApresRepas(p).slots, 'matin')).toBe(0);
    const r = creneauxApresRepas(p, { ajoute: 'matin' });
    expect(allumes(r.slots, 'matin')).toBe(0);
    expect(allumes(r.slots, 'soir')).toBe(7);
    // le seul repas préparé n'est plus mangé : celui qui reste prend sa place, la semaine n'est jamais vide
    const autre = creneauxApresRepas({ ...p, members: [{ ...adulte, repas: ['matin'] }] });
    expect(allumes(autre.slots, 'matin')).toBe(7);
    expect(allumes(autre.slots, 'soir')).toBe(0);
  });
});

describe('repas pris changés dans la fiche d’une personne', () => {
  const adulte = { id: 'a', name: '', child: false };
  const base = { mode: 'perso', adults: 1, children: 0, slots: { ...creneaux('midi', 'soir'), '2-midi': false } };
  test('retiré puis remis : créneaux éteints, puis remis à l’identique', () => {
    const avant = { ...base, members: [adulte] };
    const sans = { ...base, members: [{ ...adulte, repas: ['matin', 'soir'] }] };
    const r = creneauxApresFiches(avant, sans, new Set());
    expect(allumes(r.slots, 'midi')).toBe(0);
    const retour = creneauxApresFiches({ ...sans, slots: r.slots }, { ...avant, slots: r.slots }, r.eteints);
    expect(retour.slots).toEqual(base.slots);
  });
  test('autre champ changé, ou repas encore pris par quelqu’un : rien ne bouge', () => {
    const avant = { ...base, members: [adulte] };
    expect(creneauxApresFiches(avant, { ...base, members: [{ ...adulte, age: 40 }] })).toBeNull();
    const deux = { ...base, adults: 2, members: [adulte, { ...adulte, id: 'b' }] };
    const un = { ...deux, members: [{ ...adulte, repas: ['soir'] }, { ...adulte, id: 'b' }] };
    expect(creneauxApresFiches(deux, un)).toBeNull();
  });
});

describe('fiche « Moi »', () => {
  test('mode simple : créée sans changer le nombre de convives', () => {
    const f = foyerAvecMoi({ mode: 'simple', adults: 2, children: 1 }, { age: 30, weightKg: 70 }, nouvelId);
    expect(f).toMatchObject({ mode: 'perso', adults: 2, children: 1 });
    expect(f.members).toHaveLength(3);
    expect(f.members[0]).toMatchObject({ age: 30, weightKg: 70 });
    expect(new Set(f.members.map((x) => x.id)).size).toBe(3);
    const memes = foyerAvecMoi({ mode: 'simple', adults: 4, children: 2 }, null, () => 'x');
    expect(new Set(memes.members.map((x) => x.id)).size).toBe(6);
  });
  test('fiches gardées de côté : reprises, jamais supprimées', () => {
    const dormant = [
      { id: 'a', name: 'A', child: false, age: 41 },
      { id: 'b', name: 'B', child: false },
    ];
    const f = foyerAvecMoi({ mode: 'simple', adults: 2, children: 0, dormant }, { age: 30 }, nouvelId);
    expect(f.members.map((x) => [x.id, x.age])).toEqual([
      ['a', 41],
      ['b', null],
    ]);
    expect(foyerAvecMoi({ mode: 'simple', adults: 1, children: 0, dormant }, null, nouvelId)).toBeNull();
  });
  test('changement sur une personne : les autres et le compte suivent', () => {
    const members = [
      { id: 'a', child: false },
      { id: 'b', child: true },
    ];
    const r = changerPersonne(members, 'a', { sex: 'f' });
    expect(r).toMatchObject({ adults: 1, children: 1 });
    expect(r.members[0].sex).toBe('f');
    expect(r.members[1]).toBe(members[1]);
  });
});

describe('Ma semaine', () => {
  test('reste hors repas prévus : seulement pour qui a dit ses repas, arrondi, au-dessus de 0', () => {
    const jour = { meals: 1, members: [{ id: 'a', n: 1, name: 'Ana', reste: 1234 }, { id: 'b', n: 2, name: '', reste: 900 }] };
    expect(restesDuJour(jour, ['a'])).toEqual([{ n: 1, nom: 'Ana', kcal: 1230 }]);
    expect(restesDuJour({ meals: 1, members: [{ id: 'a', n: 1, name: 'Ana', reste: 3 }] }, ['a'])).toEqual([]);
    expect(restesDuJour(jour, [])).toEqual([]);
    expect(restesDuJour(null, ['a'])).toEqual([]);
  });
  test('sport : jours connus, ou aucun', () => {
    expect(joursSport({ sport: { weekdays: [0, 3] } })).toEqual([0, 3]);
    expect(joursSport({ sport: null })).toEqual([]);
  });
  test('chaque entrée ouvre le parcours et garde les options de composition', () => {
    const src = lire('components/menus/WeekScreen.js');
    expect(src).toContain('parcours(() => m.generate({ fresh: true, count: n }))');
    expect(src).toContain('parcours(() => m.generate({ fresh: true }))');
    expect(src).toContain(
      "parcours(flux === 'suivante' ? () => m.generate({ fresh: true, weekStart: target0.next }) : regenerate)"
    );
    expect(src.match(/setFlux\('vide'\)/g)).toHaveLength(2);
    expect(src).toContain("onPress: () => setFlux('recomposer')");
    expect(src).toContain("onPress={() => setFlux('suivante')}");
    // Réessayer reste direct
    expect(src).toContain('onRetry={() => m.generate({ fresh: true, count: n })}');
    expect(src).toContain('onRetry={() => m.generate({ fresh: true })}');
    expect(src).toContain('onRetry={() => m.generate()}');
  });
});

describe('animation de composition', () => {
  test('assiette : aimés puis maison, sans aliment évité ni allergène, complétée par des fruits et légumes', () => {
    const e = (k) => ingredients[k].emoji;
    const niveaux = { riz: 'adore', oignon: 'evite', carotte: 'jamais' };
    const verrous = new Set(['lait']);
    const assiette = alimentsAssiette({ niveaux, verrous, chez: ['lait', 'tomate'], ingredients });
    const r = assiette.map((x) => x.emoji);
    expect(assiette.slice(0, 2).map((x) => x.cle)).toEqual(['riz', 'tomate']);
    for (const x of assiette) expect(ingredients[x.cle].emoji).toBe(x.emoji);
    expect(r.slice(0, 2)).toEqual([e('riz'), e('tomate')]);
    for (const k of ['oignon', 'carotte', 'lait']) expect(r).not.toContain(e(k));
    expect(r).toHaveLength(10);
    expect(new Set(r).size).toBe(10);
    // rien de connu : que des fruits et légumes, jamais de viande
    const verts = new Set(Object.values(ingredients).filter((x) => x.aisle === 'fruits-legumes').map((x) => x.emoji));
    expect(alimentsAssiette({ ingredients }).every((x) => verts.has(x.emoji))).toBe(true);
  });
  test('jours : seulement ceux qui ont une recette, le soir d’abord', () => {
    const plan = {
      meals: [
        { day: 0, slot: 'midi', recipeId: 'a' },
        { day: 0, slot: 'soir', recipeId: 'b' },
        { day: 2, slot: 'soir', free: true },
        { day: 4, slot: 'matin', recipeId: 'c' },
      ],
    };
    expect(joursComposes(plan)).toEqual([{ day: 0, recipeId: 'b', soir: true }, { day: 4, recipeId: 'c', soir: false }]);
    expect(joursComposes(null)).toEqual([]);
  });
  test('mosaïque : de 0 à 7 plats, cases dans le cadre et sans chevauchement', () => {
    for (let n = 0; n <= 7; n++) {
      const c = mosaique(n, 360, 460, 8);
      expect(c).toHaveLength(n);
      c.forEach((a, i) => {
        expect(Math.abs(a.x) + a.w / 2).toBeLessThanOrEqual(180.01);
        expect(Math.abs(a.y) + a.h / 2).toBeLessThanOrEqual(230.01);
        for (const b of c.slice(i + 1))
          expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2).toBe(true);
      });
      if (n) expect(c[n - 1].w).toBe(360);
    }
  });
  test('le parcours vit au-dessus de l’écran, et aucune animation ne retarde le calcul', () => {
    const semaine = lire('components/menus/WeekScreen.js');
    expect(semaine.indexOf('<ComposerSemaine')).toBeLessThan(semaine.indexOf('function EcranSemaine('));
    const src = lire('components/menus/compose/Composition.js');
    const lancees = src.match(/Animated\.(timing|spring)\(|Animated\.loop\(/g).length;
    expect(src.match(/isInteraction: false/g)).toHaveLength(lancees);
  });
});

describe('textes', () => {
  const locales = Object.fromEntries(LANGUES.map((l) => [l, JSON.parse(lire(`locales/${l}.json`))]));
  test('onglet Recettes et rappel des courses dans les 13 langues', () => {
    for (const l of LANGUES) {
      const d = locales[l];
      expect(d.tabs.menus).toBe(d.menus.navCourt.discover);
      expect(d.menus.reminders.shopBody).toContain(d.tabs.acheter);
    }
    expect(locales.fr.tabs.menus).toBe('Recettes');
  });
  test('mêmes clés, traduites, sans tiret long', () => {
    const cles = Object.keys(locales.fr.menus.composer);
    for (const l of LANGUES) {
      const c = locales[l].menus.composer;
      expect(Object.keys(c)).toEqual(cles);
      for (const k of cles) expect(c[k]).toMatch(/^[^\u2013\u2014]+$/);
      if (l !== 'fr') expect(cles.filter((k) => c[k] === locales.fr.menus.composer[k]).length).toBeLessThan(4);
    }
  });
  test('toutes les clés composer.* employées existent', () => {
    const dir = path.join(RACINE, 'components/menus/compose');
    const src = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    for (const [, k] of src.matchAll(/'composer\.(\w+)'/g)) expect(locales.fr.menus.composer).toHaveProperty(k);
  });
});

describe('ouverture « La perle qui court »', () => {
  test('une seule valeur native, jamais rejouée après une mise à jour, sans retarder le calcul', () => {
    const src = lire('components/ui/OuverturePerle.js');
    expect(src).toContain('if (jouee) return undefined;');
    expect(src).toContain('CLE_RECHARGEMENT');
    expect(src.match(/isInteraction: false/g)).toHaveLength(src.match(/Animated\.(timing|spring|loop)\(/g).length);
    const ota = lire('services/otaRapide.js');
    expect(ota.indexOf('setItem(CLE_RECHARGEMENT')).toBeLessThan(ota.indexOf('await U.reloadAsync()'));
  });
  test('un seul logo : celui du lancement reste affiché, rien ne le redessine ni ne le cache', () => {
    const src = lire('components/ui/OuverturePerle.js');
    // Seuls la perle, les aliments et l'ensemble bougent : le « p » est fait de vues fixes, à l'encre dès la première image.
    expect(src).not.toMatch(/<Animated\.View[^>]*(s\.encre|ENCRE)/);
    expect(src).toMatch(/translateY: suivre\(\[DEPART, PIED, ARC\], \[0,/);
    const app = JSON.parse(lire('app.json')).expo;
    const [, natif] = app.plugins.find((x) => Array.isArray(x) && x[0] === 'expo-splash-screen');
    expect(src).toContain(`const LARGEUR_ANDROID = ${natif.imageWidth};`);
  });
});
