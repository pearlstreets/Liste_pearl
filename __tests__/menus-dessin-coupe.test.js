// Aliments coupés : 3 calques teintés par forme, photo en ligne quand le manifeste la liste, champ « coupes »
// facultatif, fichiers présents, à la bonne taille et légers.
import React from 'react';
import fs from 'fs';
import path from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import DessinCoupe, {
  calquesDe,
  tailleEnCm,
  teintesDe,
} from '../components/menus/cuisine/DessinCoupe';
import {
  parseManifest,
  serializeManifest,
  setManifest,
  resetManifest,
  remoteCoupeSource,
} from '../lib/menus/photoManifest';

jest.mock('react-native', () => {
  const R = require('react');
  return {
    View: (p) => R.createElement('div', null, p.children),
    Image: (p) =>
      R.createElement('img', { 'data-t': Object.assign({}, ...[p.style].flat()).tintColor }),
  };
});
jest.mock('../components/ui/ImageCache', () => ({
  __esModule: true,
  default: (p) => require('react').createElement('img', { src: p.source.uri }),
}));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/menus/cuisine/ui', () => ({ C: { filet: '#eee', carte: '#fff' } }));
jest.mock('../services/photoManifest', () => ({ useManifestVersion: () => 0 }));
jest.mock(
  '../lib/menus/coupes',
  () => ({ couleursDe: () => ({ dessus: '#F58A2B', cote: '#D96C12', clair: '#FBB066' }) }),
  { virtual: true }
);

const FORMES = [
  'rondelles',
  'demi-rondelles',
  'des',
  'lamelles',
  'batonnets',
  'quartiers',
  'morceaux',
  'tranches',
  'fleurettes',
  'hache',
  'rape',
  'ecrase',
  'moitie',
];
const RACINE = path.join(__dirname, '..');
const DOSSIER = path.join(RACINE, 'assets', 'menus', 'coupes');
const BASE = { v: 3, gen: '', recettes: [], ingredients: ['carotte'] };
const rendu = (p) => renderToStaticMarkup(<DessinCoupe {...p} />);

afterEach(() => resetManifest());

describe('dessins', () => {
  test.each(FORMES)('%s : côté, dessus puis clair, aux couleurs de l’aliment', (forme) => {
    const teintes = [...rendu({ forme, cle: 'carotte' }).matchAll(/data-t="([^"]*)"/g)];
    expect(teintes.map((x) => x[1])).toEqual(['#D96C12', '#F58A2B', '#FBB066']);
  });

  test('forme absente ou inconnue : rien', () => {
    for (const forme of [null, undefined, 'julienne', 'toString'])
      expect(rendu({ forme, cle: 'carotte' })).toBe('');
  });

  test('chaque forme a ses 3 fichiers : 280 x 224, transparents, moins de 6 Ko', () => {
    const src = fs.readFileSync(
      path.join(RACINE, 'components/menus/cuisine/DessinCoupe.js'),
      'utf8'
    );
    const cites = [...src.matchAll(/coupes\/([a-z-]+\.webp)'/g)].map((m) => m[1]);
    expect([...cites].sort()).toEqual(fs.readdirSync(DOSSIER).sort());
    for (const f of FORMES)
      for (const c of ['cote', 'dessus', 'clair']) expect(cites).toContain(`${f}-${c}.webp`);
    for (const f of cites) {
      const b = fs.readFileSync(path.join(DOSSIER, f));
      expect(b.length).toBeLessThan(6 * 1024);
      expect(b.toString('latin1', 12, 16)).toBe('VP8L');
      const bits = b.readUInt32LE(21);
      expect([(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]).toEqual([280, 224]);
      expect((bits >> 28) & 1).toBe(1);
    }
  });
});

describe('aliments pâles', () => {
  test('contour assombri sur le blanc, cœur jamais plus sombre que le côté', () => {
    const [cote, dessus, clair] = teintesDe({
      dessus: '#FFFDF4',
      cote: '#D9CFB0',
      clair: '#C2B791',
    });
    expect(cote).toBe('#ada58d');
    expect(dessus).toBe('#FFFDF4');
    expect(clair).toBe('#FFFFFF');
    const carotte = { dessus: '#F58A2B', cote: '#D96C12', clair: '#FBB066' };
    expect(teintesDe(carotte)).toEqual(['#D96C12', '#F58A2B', '#FBB066']);
  });
});

describe('taille de la coupe', () => {
  test('lue en centimètres', () => {
    expect(tailleEnCm('1 cm')).toBe(1);
    expect(tailleEnCm('1,5 cm')).toBe(1.5);
    expect(tailleEnCm('5 mm')).toBe(0.5);
    expect(tailleEnCm('2 à 3 cm')).toBe(2);
    for (const t of [null, undefined, '', 'fines', 78]) expect(tailleEnCm(t)).toBeNull();
  });

  test('gros cubes à partir de 2 cm, seulement pour les dés', () => {
    // les webp sont simulés par Jest : on compare les listes de calques elles-mêmes
    expect(calquesDe('des', '3 cm')).not.toBe(calquesDe('des', null));
    expect(calquesDe('des', '1 cm')).toBe(calquesDe('des', null));
    expect(calquesDe('rondelles', '3 cm')).toBe(calquesDe('rondelles', null));
  });
});

describe('manifeste : champ « coupes »', () => {
  test('absent, vide ou mal écrit : ignoré, le reste du manifeste est gardé', () => {
    for (const coupes of [undefined, [], 'carotte--des', { a: 1 }, ['carotte', '../x--des', 4]]) {
      const m = parseManifest({ ...BASE, coupes });
      expect(m).not.toBeNull();
      expect(m.ingredients.has('carotte')).toBe(true);
      expect(m).not.toHaveProperty('coupes');
      expect(JSON.parse(serializeManifest(m))).not.toHaveProperty('coupes');
      expect(remoteCoupeSource('carotte', 'des', m)).toBeNull();
    }
    expect(remoteCoupeSource('carotte', 'des')).toBeNull();
  });

  test('photo listée : elle remplace le dessin, et survit à l’enregistrement', () => {
    const brut = { ...BASE, coupes: ['carotte--rondelles', 'pomme-de-terre--demi-rondelles'] };
    const m = parseManifest(serializeManifest(parseManifest(brut)));
    expect([...m.coupes]).toEqual(brut.coupes);
    setManifest(m);
    expect(rendu({ forme: 'rondelles', cle: 'carotte' })).toContain(
      '/uploads/list-menus/v3/coupes/carotte--rondelles.webp'
    );
    expect(rendu({ forme: 'des', cle: 'carotte' })).toContain('data-t');
  });
});
