// Notes et avis des recettes : logique pure et textes des 13 langues.
import {
  moyenneDe,
  partsRepartition,
  etoiles,
  noteTexte,
  texteAEnvoyer,
  resumePropre,
  notesPropres,
  fusionnerPages,
  appliquerUtile,
  recetteNotable,
  TEXTE_AVIS_MAX,
} from '../lib/menus/avis';

const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];

describe('moyenne et répartition', () => {
  test('moyenne au dixième, null sans avis', () => {
    expect(moyenneDe({ 5: 2, 3: 1 })).toBe(4.3);
    expect(moyenneDe({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 })).toBeNull();
    expect(moyenneDe(null)).toBeNull();
    expect(moyenneDe({ 5: -3, 4: 'x', 2: 1 })).toBe(2);
  });

  test('parts de 5 à 1, jamais plus de 1, zéro sans avis', () => {
    const p = partsRepartition({ 1: 0, 2: 0, 3: 1, 4: 0, 5: 3 }, 4);
    expect(p.map((x) => x.note)).toEqual([5, 4, 3, 2, 1]);
    expect(p[0]).toEqual({ note: 5, nombre: 3, part: 0.75 });
    expect(p[2].part).toBe(0.25);
    expect(partsRepartition({}, 0).every((x) => x.part === 0)).toBe(true);
  });

  test('étoiles arrondies au demi', () => {
    expect(etoiles(4.7)).toEqual(['star', 'star', 'star', 'star', 'star-half']);
    expect(etoiles(4.2)).toEqual(['star', 'star', 'star', 'star', 'star-outline']);
    expect(etoiles(0)).toEqual(Array(5).fill('star-outline'));
    expect(etoiles(5)).toEqual(Array(5).fill('star'));
  });
});

describe('formatage', () => {
  test('virgule selon la langue', () => {
    expect(noteTexte(4.66, 'fr')).toBe('4,7');
    expect(noteTexte(4.66, 'en')).toBe('4.7');
    expect(noteTexte(5, 'fr')).toBe('5');
    expect(noteTexte(3.0, 'de')).toBe('3');
  });

  test('texte envoyé resserré et borné', () => {
    expect(texteAEnvoyer('  Très   bon \r\n\r\n\r\n\n Merci  ')).toBe('Très bon\n\nMerci');
    expect(texteAEnvoyer(null)).toBe('');
    expect(texteAEnvoyer('a'.repeat(1200))).toHaveLength(TEXTE_AVIS_MAX);
    const coupe = texteAEnvoyer(`${'a'.repeat(TEXTE_AVIS_MAX - 1)}😀`);
    expect(() => encodeURIComponent(coupe)).not.toThrow();
  });

  test('recettes personnelles sans avis', () => {
    expect(recetteNotable('g-12')).toBe(true);
    expect(recetteNotable('sn-3_b')).toBe(true);
    expect(recetteNotable('my-1')).toBe(false);
    expect(recetteNotable('a/b')).toBe(false);
    expect(recetteNotable(null)).toBe(false);
  });
});

describe('réponses du serveur', () => {
  const brut = {
    nombre: 3,
    moyenne: 4.33,
    repartition: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 2 },
    page_suivante: null,
    avis: [
      {
        id: 1,
        prenom: 'Alice',
        note: 5,
        texte: 'Top',
        created_at: '2026-11-30T10:00:00Z',
        utile_count: 2,
        je_trouve_utile: true,
      },
      { id: 2, prenom: null, note: 9, texte: 'faux' },
      { id: 3, prenom: '  ', note: 3, texte: '', est_le_mien: true },
    ],
    mon_avis: { id: 3, note: 3, texte: '' },
  };

  test('résumé vérifié, avis invalides écartés', () => {
    const r = resumePropre(brut);
    expect(r.nombre).toBe(3);
    expect(r.moyenne).toBe(4.3);
    expect(r.avis.map((a) => a.id)).toEqual([1, 3]);
    expect(r.avis[0]).toMatchObject({
      prenom: 'Alice',
      utile: 2,
      jeTrouveUtile: true,
      estLeMien: false,
    });
    expect(r.avis[1].prenom).toBeNull();
    expect(r.monAvis.note).toBe(3);
    expect(resumePropre({})).toBeNull();
    expect(resumePropre(null)).toBeNull();
  });

  test('aucun avis : aucune moyenne', () => {
    const r = resumePropre({ nombre: 0, moyenne: null, repartition: {}, avis: [] });
    expect(r.moyenne).toBeNull();
    expect(r.nombre).toBe(0);
  });

  test('notes des cartes : seulement les vraies', () => {
    expect(
      notesPropres({
        notes: {
          'g-1': { moyenne: 4.46, nombre: 2 },
          'g-2': { moyenne: 4, nombre: 0 },
          'my-3': { moyenne: 5, nombre: 1 },
          'g-4': { moyenne: 7, nombre: 1 },
        },
      })
    ).toEqual({ 'g-1': { moyenne: 4.5, nombre: 2 } });
    expect(notesPropres(null)).toEqual({});
  });

  test('pages fusionnées sans doublon, bascule utile', () => {
    const a = [{ id: 1 }, { id: 2 }];
    expect(fusionnerPages(a, [{ id: 2 }, { id: 3 }]).map((x) => x.id)).toEqual([1, 2, 3]);
    const u = appliquerUtile([{ id: 1, utile: 0, jeTrouveUtile: false }], 1, true, 1);
    expect(u[0]).toEqual({ id: 1, utile: 1, jeTrouveUtile: true });
  });
});

describe('textes des avis', () => {
  const fr = require('../locales/fr.json').menus.avis;
  test.each(LANGUES)('%s : mêmes clés de base que le français, sans tiret long ni flèche', (l) => {
    const av = require(`../locales/${l}.json`).menus.avis;
    const base = (o) =>
      Object.keys(o)
        .filter((k) => !/_(zero|one|two|few|many|other)$/.test(k))
        .sort();
    expect(base(av)).toEqual(base(fr));
    for (const v of Object.values(av)) {
      expect(v).not.toMatch(/[—→]/);
      expect(v.trim()).toBe(v);
    }
  });
});
