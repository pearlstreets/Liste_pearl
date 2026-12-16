// Carte « Récupération par muscle » : corps réaliste (homme / femme, face / dos) fait de calques PNG
// teintés. Chaque muscle du corps cliquable doit avoir son calque, son contour et sa zone touchable,
// et la silhouette de femme s'affiche quand le profil indique une femme.
const fs = require('fs');
const path = require('path');
const { musclesDe } = require('../lib/menus/sport');

const RACINE = path.join(__dirname, '..');
const DOSSIER = path.join(RACINE, 'components/menus/muscu/progres');
const src = fs.readFileSync(path.join(DOSSIER, 'corpsRealiste.js'), 'utf8');
const carte = fs.readFileSync(path.join(DOSSIER, 'CarteRecup.js'), 'utf8');

// Lecture du fichier généré sans passer par Metro (les require de PNG ne se chargent pas sous Jest).
const images = {};
for (const [, cle, chemin] of src.matchAll(/'?([\w-]+)'?: require\('([^']+)'\)/g))
  images[cle] = chemin;
const zones = {};
for (const [, cle, corps] of src.matchAll(/ {2}(\w_\w+): \[\n([\s\S]*?)\n {2}\],/g)) {
  zones[cle] = [...corps.matchAll(/\['([^']+)', ([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)\]/g)].map(
    (z) => [z[1], ...z.slice(2).map(Number)]
  );
}

describe('corps réaliste de la carte de récupération', () => {
  test('chaque image citée existe dans assets', () => {
    expect(Object.keys(images).length).toBeGreaterThan(70);
    for (const chemin of Object.values(images)) {
      expect(fs.existsSync(path.resolve(DOSSIER, chemin))).toBe(true);
    }
  });

  test.each(['m_face', 'm_dos', 'f_face', 'f_dos'])(
    '%s : tous les muscles, calque + contour + zone',
    (cle) => {
      const face = cle.slice(2);
      const muscles = musclesDe(face);
      expect(images[`${cle}_corps`]).toBeTruthy();
      const deZones = [...new Set((zones[cle] || []).map((z) => z[0]))];
      expect(deZones.sort()).toEqual([...muscles].sort());
      for (const m of muscles) {
        expect(images[`${cle}_${m}`]).toBeTruthy();
        expect(images[`${cle}_${m}_contour`]).toBeTruthy();
      }
      for (const [, x, y, w, h] of zones[cle]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(200);
        expect(y + h).toBeLessThanOrEqual(440);
        expect(w * h).toBeGreaterThan(0);
      }
    }
  );

  test('la femme a ses cheveux, l’homme non', () => {
    expect(images.f_face_cheveux0).toBeTruthy();
    expect(images.f_face_cheveux1).toBeTruthy();
    expect(images.f_dos_cheveux1).toBeTruthy();
    expect(Object.keys(images).some((k) => k.startsWith('m_') && k.includes('cheveux'))).toBe(
      false
    );
  });

  test('la carte prend la silhouette de femme selon le sexe du profil', () => {
    expect(carte).toContain("ctx.profile.sex === 'f'");
    expect(carte).toContain("`${femme ? 'f' : 'm'}_${face}`");
    expect(carte).toContain('femme={femme}');
  });
});
