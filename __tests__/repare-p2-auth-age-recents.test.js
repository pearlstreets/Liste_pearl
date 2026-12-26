// Constat 9 (groupe p2-auth) : recherches récentes effacées par clearLocalUserData.
const fs = require('fs');
const path = require('path');

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('repare p2 auth', () => {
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
