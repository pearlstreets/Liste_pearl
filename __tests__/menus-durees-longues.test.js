// Durées longues lisibles (heures puis jours), langue de l'appareil au premier lancement,
// et contrôle des lots qui suit les réglages de nutrition-portions.json.
import i18next from 'i18next';
import { dureeTexte, phraseDuree } from '../lib/menus/duree';
import { filterRecipes } from '../lib/menus/search';

const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..');
const RECETTES = require('../data/menus/recipes.json');
const recette = (id) => (RECETTES.recipes || RECETTES).find((r) => r.id === id);
const LANGUES = ['fr', 'en', 'de', 'es', 'it', 'pt', 'nl', 'ru', 'zh', 'ja', 'ar', 'sv', 'th'];
const LOCALES = Object.fromEntries(LANGUES.map((l) => [l, require(`../locales/${l}.json`)]));

function tr(lng) {
  const i = i18next.createInstance();
  i.init({
    resources: { [lng]: { translation: LOCALES[lng] } },
    lng,
    fallbackLng: false,
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  return (k, o) => i.t(`menus.${k}`, o);
}
const propre = (s) => s.replace(/[  ]/g, ' ');

describe('durées longues', () => {
  test('minutes, puis heures, puis jours', () => {
    const t = tr('fr');
    expect(dureeTexte(t, 45)).toBe(t('recipe.minutes', { n: 45 }));
    expect(dureeTexte(t, 119)).toBe(t('recipe.minutes', { n: 119 }));
    expect(propre(dureeTexte(t, 120))).toBe('2 h');
    expect(propre(dureeTexte(t, 125))).toBe('2 h 05');
    expect(propre(dureeTexte(t, 2879))).toBe('47 h 59');
    expect(propre(dureeTexte(t, 2880))).toBe('2 jours');
  });

  test('gochujang-maison : 60 jours, minutes brutes gardées pour le filtre', () => {
    const r = recette('gochujang-maison');
    expect(r.timeMin).toBeGreaterThan(80000);
    expect(propre(dureeTexte(tr('fr'), r.timeMin))).toBe('60 jours');
    expect(filterRecipes([r], { maxTimeMin: 30 })).toEqual([]);
  });

  test.each(LANGUES)('%s : jours accordés, aucune clé ni variable brute', (l) => {
    const t = tr(l);
    for (const n of [3, 5, 11, 21, 60, 100]) {
      const s = dureeTexte(t, n * 1440);
      expect(s).toContain(String(n));
      expect(s).not.toMatch(/duree|\{\{/);
    }
    for (const [cle, v] of Object.entries(LOCALES[l].menus.duree)) {
      if (cle.startsWith('jours')) continue;
      const vars = [...v.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
      expect(vars.length).toBeGreaterThan(0);
      const durees = Object.fromEntries(vars.map((x) => [x, 4320]));
      const s = phraseDuree(t, 'recipe.minutes', `duree.${cle}`, durees);
      expect(s).toContain(dureeTexte(t, 4320));
      expect(s).not.toMatch(/\{\{/);
    }
  });

  test('pluriels russes et arabes', () => {
    const ru = tr('ru');
    expect([21, 3, 60].map((n) => propre(dureeTexte(ru, n * 1440)))).toEqual(['21 день', '3 дня', '60 дней']);
    const ar = tr('ar');
    const formes = [3, 11, 100].map((n) => dureeTexte(ar, n * 1440).replace(/\d+/, ''));
    expect(new Set(formes).size).toBe(3);
  });

  test('phrase habituelle quand la durée est courte', () => {
    const t = jest.fn((k) => k);
    expect(phraseDuree(t, 'courte', 'longue', { n: 30 })).toBe('courte');
    expect(phraseDuree(t, 'courte', 'longue', { n: 30, autre: 600 })).toBe('longue');
  });
});

describe('langue de l’appareil au premier lancement', () => {
  const langueInitiale = (getLocales) => {
    let langue;
    jest.isolateModules(() => {
      jest.doMock('expo-localization', () => ({ getLocales }));
      jest.doMock('react-native', () => ({ I18nManager: {}, DevSettings: { reload: () => {} } }));
      jest.doMock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => {} } }));
      jest.doMock('../lib/sensEcriture', () => ({ appliquerSensEcriture: () => Promise.resolve() }));
      jest.doMock('@react-native-async-storage/async-storage', () => ({
        getItem: () => Promise.resolve(null),
        setItem: () => Promise.resolve(),
      }));
      require('../i18n');
      const i = require('i18next');
      langue = (i.default || i).language;
    });
    return langue;
  };

  test.each([
    ['fr-FR', 'fr'],
    ['zh-Hans-CN', 'zh'],
    ['ar-AE', 'ar'],
    ['fi-FI', 'en'],
  ])('%s -> %s', (languageTag, attendu) => {
    expect(langueInitiale(() => [{ languageTag, languageCode: languageTag.split('-')[0] }])).toBe(attendu);
  });

  test('anglais si l’appareil ne répond pas', () => {
    expect(langueInitiale(() => [])).toBe('en');
    expect(
      langueInitiale(() => {
        throw new Error('indisponible');
      })
    ).toBe('en');
  });
});

test('nutri-lot.js suit les portions et parts mangées : skyr-maison juste, seuil gardé', () => {
  const r = spawnSync(
    process.execPath,
    ['scripts/menus-monde/nutri-lot.js', 'scripts/menus-maison/lot-1/recettes-3.js'],
    { cwd: REPO, encoding: 'utf8' }
  );
  const sortie = `${r.stdout}${r.stderr}`;
  expect(sortie).not.toContain('skyr-maison');
  expect(sortie).toContain('burrata-maison : protéines 14 vs Ciqual 18');
  expect(recette('skyr-maison')).toMatchObject({ kcal: 75, protein: 14 });
});
