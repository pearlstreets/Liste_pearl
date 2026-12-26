// Configuration Metro : celle d'Expo, avec une seule différence, inlineRequires activé.
// Un module n'est alors évalué qu'à la première utilisation de ce qu'il exporte, au lieu
// de l'être au chargement du fichier qui l'importe : démarrage et ouverture des onglets
// plus rapides. Les modules dont l'effet de bord doit avoir lieu au démarrage (i18n, sons,
// vibrations, synchro des menus, provenance) sont chargés explicitement dans App.js.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const optionsExpo = config.transformer.getTransformOptions;

config.transformer.getTransformOptions = async (...args) => {
  // On garde les options d'Expo (experimentalImportSupport, etc.) et on ne change que inlineRequires.
  const de = typeof optionsExpo === 'function' ? await optionsExpo(...args) : {};
  return {
    ...de,
    transform: {
      ...(de && de.transform),
      // Pas sur le web : react-native-worklets y lit sa plateforme avant de l'avoir fixée,
      // et l'app s'arrêtait sur « Un problème est survenu ».
      inlineRequires: !(args[1] && args[1].platform === 'web'),
    },
  };
};

module.exports = config;
