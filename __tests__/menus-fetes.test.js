// Menus par fête : dates, ordre, recettes existantes, repas complet et textes dans toutes les langues.
import fs from 'fs';
import path from 'path';
import donnees from '../lib/menus/fetesDonnees';
import {
  presDeChezSoi,
  FETE_ICONE,
  ROLES,
  ROLES_REPAS,
  fetesTriees,
  joursAvant,
  paques,
  recettesDeFete,
  repasDeFete,
} from '../lib/menus/fetes';

const maison = require('../data/menus/recipes.json');
const registre = require('../scripts/menus-gen/monde/registry.json');
const LANGUES = fs
  .readdirSync(path.join(__dirname, '../locales'))
  .filter((f) => f.endsWith('.json'));
const glyphes = require('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json');

const connues = new Set((Array.isArray(maison) ? maison : Object.values(maison)).map((r) => r.id));
for (const n of Object.values(registre)) connues.add(`w-${n.toString(36)}`);

describe('Menus par fête', () => {
  test('chaque recette citée existe, une seule fois par fête', () => {
    for (const roles of Object.values(donnees)) {
      const ids = Object.values(roles).flat();
      expect(ids.filter((id) => !connues.has(id))).toEqual([]);
      expect(new Set(ids).size).toBe(ids.length);
      expect(Object.keys(roles).filter((r) => !ROLES.includes(r))).toEqual([]);
    }
  });

  test('chaque fête a son icône et son nom dans les 13 langues', () => {
    expect(LANGUES).toHaveLength(13);
    for (const fete of Object.keys(donnees)) {
      expect(glyphes[FETE_ICONE[fete]]).toBeDefined();
      for (const f of LANGUES) {
        const { fetes } = require(`../locales/${f}`).menus;
        expect(fetes.nom[fete]).toBeTruthy();
        for (const r of ROLES) expect(fetes.roles[r]).toBeTruthy();
        for (const r of ROLES_REPAS) expect(fetes.role[r]).toBeTruthy();
      }
    }
  });

  test('Pâques tombe à la bonne date', () => {
    const jour = (a) => {
      const d = new Date(paques(a) * 86400000);
      return `${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
    };
    expect([2026, 2027, 2028, 2030].map(jour)).toEqual(['4-5', '3-28', '4-16', '4-21']);
  });

  test('la fête la plus proche passe en premier', () => {
    expect(fetesTriees(new Date(2026, 11, 20), donnees)[0]).toBe('noel');
    expect(joursAvant('noel', new Date(2026, 11, 25))).toBe(0);
    expect(fetesTriees(new Date(2027, 0, 3), donnees)[0]).toBe('epiphanie');
    expect(fetesTriees(new Date(2027, 9, 30), donnees)[0]).toBe('halloween');
    expect([...fetesTriees(new Date(2027, 5, 1), donnees)].sort()).toEqual(
      Object.keys(donnees).sort()
    );
  });

  test('le repas proposé suit l’ordre du repas et change au tirage suivant', () => {
    const r = (id) => ({ id });
    const d = { noel: { dessert: ['a', 'b'], plat: ['c'], aperitif: ['x'], boisson: ['z'] } };
    const sections = recettesDeFete('noel', (id) => (id === 'x' ? undefined : r(id)), undefined, d);
    expect(sections.map((x) => x.role)).toEqual(['plat', 'dessert', 'boisson']);
    const un = repasDeFete(sections, 0);
    const deux = repasDeFete(sections, 1);
    expect(un.map((x) => x.role)).toEqual(['plat', 'dessert']);
    expect(deux.map((x) => x.recette.id)).not.toEqual(un.map((x) => x.recette.id));
  });

  test('les recettes des pays de la langue passent devant, sans en perdre', () => {
    const l = [
      { id: 'q', pays: 'ca' },
      { id: 'm' },
      { id: 'j', pays: 'JP' },
      { id: 'f', pays: 'fr' },
    ];
    const ids = (langue) =>
      presDeChezSoi(l, langue)
        .map((r) => r.id)
        .join('');
    expect(ids('fr')).toBe('mfqj');
    expect(ids('ja')).toBe('jqmf');
    expect(ids('xx')).toBe('qmjf');
  });
});
