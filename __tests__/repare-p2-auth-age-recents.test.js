// Constats 83 et 9 (groupe p2-auth) : roulette de date de naissance limitée à 16 ans
// et recherches récentes effacées par clearLocalUserData.
const fs = require('fs');
const path = require('path');

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('repare p2 auth', () => {
  test("la roulette ne propose pas d'année donnant moins de 16 ans", () => {
    const src = lire('screens/auth/WheelDatePicker.js');
    expect(src).toMatch(/const maxYear = now\.getFullYear\(\) - 16;/);
    expect(src).not.toMatch(/getFullYear\(\) - 13/);
  });

  test('les recherches récentes font partie des clés effacées', () => {
    const recherche = lire('lib/rechercheGlobale.js');
    const m = /export const CLE_RECENTS = '([^']+)'/.exec(recherche);
    expect(m).not.toBeNull();
    const auth = lire('services/auth.js');
    const bloc = /const USER_KEYS_TO_REMOVE = \[([\s\S]*?)\];/.exec(auth);
    expect(bloc).not.toBeNull();
    expect(bloc[1]).toContain(`'${m[1]}'`);
  });
});
