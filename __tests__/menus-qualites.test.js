// Qualités d'un ingrédient (bio, AOP, halal...) : proposées là où elles ont un sens, mémorisées par recette.
import {
  QUALITES,
  choisirQualite,
  cleanQualites,
  nomAvecQualite,
  qualiteDe,
  qualitesDe,
  qualitesDesRecettes,
} from '../lib/menus/qualites';
import { traitsCasher } from '../lib/menus/casher';

const fiches = require('../data/menus/ingredients.json');
const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
const cles = Object.keys(fiches);

describe('qualités proposées', () => {
  test('listes explicites : chaque clé existe au catalogue', () => {
    const src = require('fs').readFileSync(require.resolve('../lib/menus/qualites'), 'utf8');
    const bloc = src.slice(src.indexOf('const VOLAILLE'), src.indexOf('const RAYONS_BIO'));
    const chaines = [...bloc.matchAll(/`([^`]*)`|'([a-z][^'\n]*)'(?!:)/g)].map((m) => m[1] || m[2]);
    const mots = chaines.flatMap((x) => x.trim().split(/\s+/));
    expect(mots.length).toBeGreaterThan(300);
    expect(mots.filter((x) => !fiches[x])).toEqual([]);
  });

  test('chaque qualité sert, et seulement où elle a un sens', () => {
    for (const q of QUALITES)
      expect([q, cles.some((k) => qualitesDe(k).includes(q))]).toEqual([q, true]);
    for (const k of cles) {
      const l = qualitesDe(k);
      const a = fiches[k].allergens || [];
      if (a.includes('porc'))
        expect([k, l.includes('halal') || l.includes('casher')]).toEqual([k, false]);
      if (l.includes('casher') && k !== 'merguez') expect([k, traitsCasher(k) & 1]).toEqual([k, 0]);
      // viande séchée et graisse de canard : rangées à l'épicerie
      if (l.includes('halal') && !['khlii', 'graisse-canard'].includes(k))
        expect([k, fiches[k].aisle]).toEqual([k, 'viandes-poissons']);
      if (l.includes('peche-durable'))
        expect([k, a.some((x) => x === 'poisson' || x === 'crustaces')]).toEqual([k, true]);
    }
    expect(qualitesDe('poulet-filet')).toEqual(
      expect.arrayContaining(['bio', 'plein-air', 'label-rouge', 'halal', 'casher'])
    );
    expect(qualitesDe('lardons')).not.toContain('halal');
    expect(qualitesDe('cabillaud')).not.toContain('bio');
    expect(qualitesDe('cabillaud')).toContain('peche-durable');
    expect(qualitesDe('sel')).toEqual([]);
    expect(qualitesDe('banane')).not.toContain('local');
    expect(qualitesDe('inconnu')).toEqual([]);
    expect(qualitesDe('constructor')).toEqual([]);
  });

  test('libellés dans les 13 langues', () => {
    for (const l of LANGUES) {
      const q = require(`../locales/${l}.json`).menus.recettesPlus.qualites;
      for (const id of [...QUALITES, 'title', 'a11y', 'aide'])
        expect([l, id, !!q[id]]).toEqual([l, id, true]);
    }
  });
});

describe('mémorisation', () => {
  test('choisir, changer, retirer', () => {
    let s = choisirQualite({}, 'r1', 'poulet-filet', 'bio');
    s = choisirQualite(s, 'r1', 'poulet-filet', 'halal');
    s = choisirQualite(s, 'r2', 'poulet-filet', 'bio');
    expect(s).toEqual({ r1: { 'poulet-filet': 'halal' }, r2: { 'poulet-filet': 'bio' } });
    expect(qualiteDe(s, 'r1', 'poulet-filet')).toBe('halal');
    expect(qualiteDe(s, 'r3', 'poulet-filet')).toBeNull();
    expect(qualitesDesRecettes(s, ['r1', 'r2', 'r2'], 'poulet-filet')).toEqual(['bio', 'halal']);
    s = choisirQualite(s, 'r1', 'poulet-filet', null);
    expect(s).toEqual({ r2: { 'poulet-filet': 'bio' } });
    // sans objet pour cet ingrédient : rien
    expect(choisirQualite({}, 'r1', 'lardons', 'halal')).toEqual({});
  });

  test('sauvegarde ancienne, abîmée ou trop longue', () => {
    for (const v of [undefined, null, [], 'x', 3]) expect(cleanQualites(v)).toEqual({});
    expect(cleanQualites({ a: { lait: 'bio', sel: 'bio', oeuf: 'x' }, b: null, c: {} })).toEqual({
      a: { lait: 'bio' },
    });
    const long = Object.fromEntries(
      Array.from({ length: 400 }, (_, i) => [`r${i}`, { lait: 'bio' }])
    );
    expect(Object.keys(cleanQualites(long))).toHaveLength(300);
    // le dernier choix entre toujours
    expect(choisirQualite(long, 'nouvelle', 'lait', 'bio').nouvelle).toEqual({ lait: 'bio' });
  });

  test('nom affiché', () => {
    const t = (k) => k.split('.').pop();
    expect(nomAvecQualite('Poulet', 'bio', t)).toBe('Poulet · bio');
    expect(nomAvecQualite('Poulet', ['bio', 'halal'], t)).toBe('Poulet · bio, halal');
    expect(nomAvecQualite('Poulet', null, t)).toBe('Poulet');
    expect(nomAvecQualite('Poulet', [], t)).toBe('Poulet');
  });
});
