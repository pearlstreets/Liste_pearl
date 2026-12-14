// Garde-fous de source : double confirmation de suppression du compte, accueil actualisable,
// carte Objectifs cliquable vers Muscu > Aujourd'hui.
const fs = require('fs');
const path = require('path');
const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('suppression du compte : deux alertes avant l appel au serveur', () => {
  const src = lire('screens/profile/ProfileScreen.js');
  const premier = src.indexOf('const supprimerCompte');
  const fin = src.indexOf('const executerSuppression');
  const bloc = src.slice(premier, fin);
  expect(bloc).toContain('onPress: confirmerSuppression');
  expect(bloc).not.toContain('apiDeleteAccount');
  const conf = src.slice(src.indexOf('const confirmerSuppression'), premier);
  expect(conf).toContain('profile.deleteAccountFinal');
  expect(conf).toContain('onPress: executerSuppression');
  expect(src.slice(fin)).toContain('apiDeleteAccount()');
});

test('accueil : tirer pour actualiser et carte Objectifs cliquable', () => {
  const src = lire('screens/accueil/AccueilScreen.js');
  expect(src).toMatch(/refreshControl=\{\s*<RefreshControl/);
  expect(src).toContain("navigation.navigate('muscu', { volet: 'aujourdhui'");
  expect(src).toMatch(/<Carte compact onPress=\{ouvrirAujourdhui\}/);
});
