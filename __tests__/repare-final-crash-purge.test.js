// Cumul des économies (médaille des 100 €) et accord photo IA : propres au compte, effacés par
// clearLocalUserData à la déconnexion et à la suppression du compte.
const fs = require('fs');
const path = require('path');

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const clesEffacees = () => {
  const bloc = /const USER_KEYS_TO_REMOVE = \[([\s\S]*?)\];/.exec(lire('services/auth.js'));
  expect(bloc).not.toBeNull();
  return bloc[1];
};

describe('purge des données du compte', () => {
  test('le cumul des économies fait partie des clés effacées', () => {
    const m = /export const CLE_ECONOMIES = '([^']+)'/.exec(lire('components/menus/semaine/useElanMenus.js'));
    expect(m).not.toBeNull();
    expect(clesEffacees()).toContain(`'${m[1]}'`);
  });

  test("l'accord photo IA fait partie des clés effacées", () => {
    const m = /export const CLE_ACCORD_PHOTO_IA = '([^']+)'/.exec(lire('services/photoIA.js'));
    expect(m).not.toBeNull();
    expect(clesEffacees()).toContain(`'${m[1]}'`);
  });
});
