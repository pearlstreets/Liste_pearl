// Barres Semaine / Recettes et Muscu : appui long puis glisser-déposer pour changer l'ordre.
import fs from 'fs';
import path from 'path';
import { ordreValable, deplacer } from '../lib/ordreOnglets';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const TROIS = ['a', 'b', 'c'];
const P = { a: { x: 0, width: 100 }, b: { x: 100, width: 60 }, c: { x: 160, width: 140 } };

describe('deplacer', () => {
  test('sous la moitié du voisin : rien ne change, l’onglet suit le doigt', () => {
    const r = deplacer(TROIS, P, 'a', 30);
    expect(r).toEqual({ dx: 30, fin: 0, decalages: {}, ordre: TROIS });
    expect(r.ordre).toBe(TROIS);
  });
  test('un cran, puis deux, vers la droite', () => {
    expect(deplacer(TROIS, P, 'a', 31)).toEqual({ dx: 31, fin: 60, decalages: { b: -100 }, ordre: ['b', 'a', 'c'] });
    expect(deplacer(TROIS, P, 'a', 131)).toEqual({
      dx: 131, fin: 200, decalages: { b: -100, c: -100 }, ordre: ['b', 'c', 'a'],
    });
  });
  test('vers la gauche', () => {
    expect(deplacer(TROIS, P, 'c', -31)).toEqual({ dx: -31, fin: -60, decalages: { b: 140 }, ordre: ['a', 'c', 'b'] });
    expect(deplacer(TROIS, P, 'c', -115).ordre).toEqual(['c', 'a', 'b']);
  });
  test('ne sort jamais de la barre', () => {
    expect(deplacer(TROIS, P, 'a', 900).dx).toBe(200);
    expect(deplacer(TROIS, P, 'a', -900)).toEqual({ dx: 0, fin: 0, decalages: {}, ordre: TROIS });
    expect(deplacer(TROIS, P, 'b', -900).dx).toBe(-100);
  });
  test('de droite à gauche : le premier est à droite', () => {
    const R = { a: { x: 200, width: 100 }, b: { x: 140, width: 60 }, c: { x: 0, width: 140 } };
    expect(deplacer(TROIS, R, 'a', -40).ordre).toEqual(['b', 'a', 'c']);
    expect(deplacer(TROIS, R, 'c', 40).ordre).toEqual(['a', 'c', 'b']);
  });
  test('les décalages affichés sont ceux de la vraie place une fois rangé', () => {
    TROIS.forEach((x) =>
      [-260, -90, -40, 40, 90, 260].forEach((dx) => {
        const r = deplacer(TROIS, P, x, dx);
        let gauche = 0;
        r.ordre.forEach((y) => {
          expect(P[y].x + (y === x ? r.fin : r.decalages[y] || 0)).toBe(gauche);
          gauche += P[y].width;
        });
      })
    );
  });
  test('onglets pas encore mesurés : rien', () => {
    expect(deplacer(TROIS, { a: P.a }, 'a', 90).ordre).toBe(TROIS);
  });
});

test('ordreValable : valeur abîmée ou incomplète = ordre d’origine', () => {
  expect(ordreValable('["c","a","b"]', TROIS)).toEqual(['c', 'a', 'b']);
  ['', '{', 'null', '["a","b"]', '["a","a","b"]', '["a","b","z"]', null].forEach((x) =>
    expect(ordreValable(x, TROIS)).toBe(TROIS)
  );
});

test('les deux barres sont branchées, avec chacune sa mémoire et les mêmes arrondis', () => {
  const menus = lire('components/menus/MenusScreen.js');
  expect(menus).toMatch(/useOngletsDeplacables\(CLE_ORDRE_ONGLETS, TABS\)/);
  expect(menus).not.toMatch(/RAYON\.pilule/);
  expect(lire('components/menus/MuscuScreen.js')).toMatch(/cle=\{CLE_ORDRE_VOLETS\}/);
  expect(lire('components/menus/muscu/kit.js')).toMatch(/useOngletsDeplacables\(cle, onglets\)/);
});
