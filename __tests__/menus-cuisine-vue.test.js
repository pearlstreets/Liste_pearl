// Écran de cuisine refait (préparation, une étape à la fois, fin) : calculs purs, sources et textes.
const fs = require('fs');
const path = require('path');

const {
  clesParEtape,
  lignesDeCles,
  aPrevoir,
  sensGlisse,
  gesteHorizontal,
  elanFin,
  progression,
  dureeRecette,
} = require('../lib/menus/cuisineVue');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const L = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt', 'ru', 'sv', 'ar', 'ja', 'zh', 'th'];
const loc = Object.fromEntries(L.map((l) => [l, JSON.parse(lire(`locales/${l}.json`))]));
const get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);

describe('cuisineVue : calculs purs', () => {
  test('clesParEtape regroupe les ingrédients par étape d’origine, sans doublon', () => {
    const r = clesParEtape([
      { src: 0, keys: ['oeuf', 'sucre'] },
      { src: 1, keys: ['farine'] },
      { src: 0, keys: ['sucre', 'beurre'] },
      { src: -1, keys: ['x'] },
      null,
    ]);
    expect(r).toEqual({ 0: ['oeuf', 'sucre', 'beurre'], 1: ['farine'] });
    expect(clesParEtape(undefined)).toEqual({});
  });

  test('lignesDeCles garde l’ordre des clés et ignore les absentes', () => {
    const lines = [
      { key: 'a', amount: 1 },
      { key: 'b', amount: 2 },
    ];
    expect(lignesDeCles(['b', 'z', 'a', 'b'], lines).map((l) => l.key)).toEqual(['b', 'a']);
    expect(lignesDeCles(null, lines)).toEqual([]);
  });

  test('aPrevoir : four avec température, feu, repos minuté, minuteurs', () => {
    const r = aPrevoir({
      ovenTempC: 180,
      stepKinds: { 0: 'feu', 2: 'repos' },
      stepTimers: { 1: 300, 2: 1800 },
    });
    expect(r).toEqual([
      { cle: 'four', temp: 180 },
      { cle: 'feu' },
      { cle: 'repos', min: 30 },
      { cle: 'minuteur' },
    ]);
    expect(aPrevoir({})).toEqual([]);
    expect(aPrevoir(null)).toEqual([]);
  });

  test('sensGlisse : gauche = suivante, droite = précédente, inversé en droite à gauche', () => {
    expect(sensGlisse(-80)).toBe(1);
    expect(sensGlisse(80)).toBe(-1);
    expect(sensGlisse(10)).toBe(0);
    expect(sensGlisse(-30, -1)).toBe(1);
    expect(sensGlisse(-80, 0, true)).toBe(-1);
    expect(sensGlisse(80, 0, true)).toBe(1);
  });

  test('gesteHorizontal ne prend pas un défilement vertical', () => {
    expect(gesteHorizontal(40, 5)).toBe(true);
    expect(gesteHorizontal(20, 30)).toBe(false);
    expect(gesteHorizontal(5, 0)).toBe(false);
  });

  test('elanFin : compte le repas ajouté, semaines seulement à partir de 2', () => {
    const r = elanFin({ jours: {} }, '2026-12-15', true);
    expect(r.n).toBe(1);
    expect(r.semaines).toBe(0);
    expect(r.prochain === null || r.prochain.reste >= 1).toBe(true);
    expect(elanFin(null, 'pas-une-date', false).n).toBe(0);
  });

  test('progression et durée bornées', () => {
    expect(progression(3, 6)).toBe(0.5);
    expect(progression(9, 6)).toBe(1);
    expect(progression(1, 0)).toBe(0);
    expect(dureeRecette({ timeMin: 24.6 })).toBe(25);
    expect(dureeRecette({})).toBe(0);
  });
});

describe('écran de cuisine : sources', () => {
  const cook =
    lire('components/menus/CookMode.js') + lire('components/menus/cuisine/Maintenant.js');
  // la voix est dans la grande carte, commune aux deux modes
  const carte = lire('components/menus/cuisine/Maintenant.js');
  const kitchen = lire('components/menus/KitchenMode.js') + carte;
  const ui = lire('components/menus/cuisine/ui.js');

  test('plein écran (sans barre d’onglets), retour Android géré', () => {
    expect(ui).toMatch(/onRequestClose/);
    expect(ui).toMatch(/statusBarTranslucent/);
    expect(cook).toMatch(/<PleinEcran onRetour=\{onRetour\}>/);
    expect(kitchen).toMatch(/<PleinEcran onRetour=\{onRetour\}>/);
  });

  test('écran gardé allumé, minuteurs, préparation et fin conservés', () => {
    for (const src of [cook, kitchen]) {
      expect(src).toMatch(/keepScreenOn\(true\)/);
      expect(src).toMatch(/<Prep/);
      expect(src).toMatch(/<Fin/);
      expect(src).toMatch(/MinuteursLibres/);
      expect(src).toMatch(/BoutonLectureVoix/);
      expect(src).toMatch(/toucher\(/);
    }
    expect(cook).toMatch(/PanResponder/);
    // pas à pas : quitter l'écran de fin enregistre le repas comme Terminer (plat cuisiné, « Mangé »)
    expect(cook).toMatch(/<PleinEcran onRetour=\{finish\}>/);
    expect(cook).toMatch(/onFermer=\{finish\}/);
    expect(cook).toMatch(/if \(enFin\.current\) return;/);
    expect(kitchen).toMatch(/noterMange\(\)/);
    expect(kitchen).toMatch(/onUndo/);
    expect(kitchen).toMatch(/onAll/);
  });

  test('aucun bouton du bas sous la barre système (marge basse unique)', () => {
    expect(ui).toMatch(/Math\.max\(insets\.bottom, 12\)/);
    expect(cook).toMatch(/paddingBottom: bas/);
    expect(kitchen).toMatch(/paddingBottom: bas/);
  });
});

describe('écran de cuisine : textes dans les 13 langues', () => {
  const simples = [
    'menus.cook.v2.allSteps',
    'menus.cook.v2.next',
    'menus.cook.v2.finish',
    'menus.cook.v2.waiting',
    'menus.cook.v2.timerKeepsRunning',
    'menus.cook.v2.meta.min',
    'menus.cook.v2.prep.ahead',
    'menus.cook.v2.prep.ovenTemp',
    'menus.cook.v2.prep.ready',
    'menus.cook.v2.prep.tickHint',
    'menus.cook.v2.prep.start',
    'menus.cook.v2.end.photo',
    'menus.cook.v2.end.share',
    'menus.cook.v2.end.shareMsg',
    'menus.cook.v2.quit.title',
    'menus.cook.v2.quit.body',
    'menus.cook.v2.quit.stay',
  ];
  const pluriels = [
    'menus.cook.v2.doneSteps',
    'menus.cook.v2.moreSteps',
    'menus.cook.v2.meta.steps',
    'menus.cook.v2.end.meals',
    'menus.cook.v2.end.weeks',
    'menus.cook.v2.end.shareMsgN',
    'menus.cook.v2.end.nextMilestone',
  ];

  test.each(L)('%s : clés simples présentes et non vides', (l) => {
    for (const k of simples) expect([k, typeof get(loc[l], k)]).toEqual([k, 'string']);
  });

  test.each(L)('%s : pluriels complets', (l) => {
    const formes =
      l === 'ru'
        ? ['one', 'few', 'many', 'other']
        : l === 'ar'
          ? ['zero', 'one', 'two', 'few', 'many', 'other']
          : ['one', 'other'];
    for (const k of pluriels)
      for (const f of formes)
        expect([k, f, typeof get(loc[l], `${k}_${f}`)]).toEqual([k, f, 'string']);
  });

  test('variables conservées dans toutes les langues', () => {
    for (const l of L) {
      expect(get(loc[l], 'menus.cook.v2.prep.ready')).toMatch(
        /\{\{n\}\}[\s\S]*\{\{total\}\}|\{\{total\}\}[\s\S]*\{\{n\}\}/
      );
      expect(get(loc[l], 'menus.cook.v2.end.shareMsg')).toMatch(/\{\{recipe\}\}/);
      expect(get(loc[l], 'menus.cook.v2.prep.ovenTemp')).toMatch(/\{\{temp\}\}/);
    }
  });
});
