// Fiche et choix d'un exercice : exercices proches, zones à ménager, matériel affiché et textes en 13 langues.
import fs from 'fs';
import path from 'path';
import { EXERCISES, exercisesFor, materielAffiche, similairesA } from '../lib/menus/muscuExercises';
import { aEviter, zonesDe, ZONES_DOULEUR } from '../lib/menus/demander';

const parId = (id) => EXERCISES.find((x) => x.id === id);

describe('similairesA', () => {
  it('même muscle, jamais lui-même, faisables avec le matériel', () => {
    const maison = new Set(['poids-corps', 'halteres', 'banc']);
    const faisables = new Set(exercisesFor(maison).map((x) => x.id));
    EXERCISES.forEach((ex) => {
      const l = similairesA(ex.id, maison);
      expect(l.length).toBeLessThanOrEqual(6);
      l.forEach((x) => {
        expect(x.id).not.toBe(ex.id);
        expect(x.muscle).toBe(ex.muscle);
        expect(faisables.has(x.id)).toBe(true);
      });
    });
  });
  it('en salle, chaque exercice a des proches', () => {
    expect(EXERCISES.filter((ex) => similairesA(ex.id, 'salle').length < 3).map((x) => x.id)).toEqual([]);
  });
  it('muscles aidants en commun d’abord ; inconnu : liste vide', () => {
    const base = new Set(parId('developpe-couche').also);
    expect(similairesA('developpe-couche', 'salle')[0].also.some((m) => base.has(m))).toBe(true);
    expect(similairesA('inconnu', 'salle')).toEqual([]);
  });
});

describe('zonesDe', () => {
  it('dit la même chose que les exercices évités en cas de douleur', () => {
    Object.keys(ZONES_DOULEUR).forEach((zone) => {
      const evites = aEviter(zone);
      EXERCISES.forEach((ex) => expect(zonesDe(ex).includes(zone)).toBe(evites.has(ex.id)));
    });
    expect(zonesDe(null)).toEqual([]);
  });
});

describe('textes', () => {
  const dossier = path.join(__dirname, '../locales');
  const langues = fs.readdirSync(dossier).filter((f) => /^[a-z]{2}\.json$/.test(f));
  it.each(langues)('%s : matériel, zones et titres présents', (f) => {
    const m = JSON.parse(fs.readFileSync(path.join(dossier, f), 'utf8')).menus.muscu;
    const cles = [
      'ed_similaires',
      ...Object.keys(ZONES_DOULEUR).map((z) => `zone_${z}`),
      ...new Set(EXERCISES.map((ex) => `equip_${materielAffiche(ex)}`)),
    ];
    cles.forEach((k) => expect([k, typeof m[k]]).toEqual([k, 'string']));
    expect(m.ed_zones).toContain('{{zones}}');
  });
});
