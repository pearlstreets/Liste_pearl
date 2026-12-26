// Config plugin Expo : schéma d'URL de retour de la connexion Google sur iOS,
// tiré de extra.connexionGoogle.iosClientId (app.json). Sans identifiant : rien,
// et le bouton Google reste caché (services/connexionSociale.js).
const { withInfoPlist } = require('expo/config-plugins');

const SUFFIXE = '.apps.googleusercontent.com';

module.exports = function withConnexionGoogle(config) {
  const id = String(config.extra?.connexionGoogle?.iosClientId || '');
  if (!id.endsWith(SUFFIXE)) return config;
  const schema = `com.googleusercontent.apps.${id.slice(0, -SUFFIXE.length)}`;
  return withInfoPlist(config, (c) => {
    const types = c.modResults.CFBundleURLTypes || [];
    if (!types.some((x) => (x.CFBundleURLSchemes || []).includes(schema))) {
      c.modResults.CFBundleURLTypes = [...types, { CFBundleURLSchemes: [schema] }];
    }
    return c;
  });
};
