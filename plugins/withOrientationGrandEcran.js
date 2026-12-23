// Config plugin Expo : tablette et pliable déplié libres de tourner, téléphone
// toujours en portrait.
//
// app.json garde "orientation": "portrait" (attribut screenOrientation du
// manifeste) ; l'activité le remplace elle-même quand le plus petit côté de
// l'écran fait au moins 600 dp, et le remet quand un pliable est replié
// (onConfigurationChanged, voir withConfigChanges.js). Sur téléphone la valeur
// voulue est déjà celle du manifeste : aucun appel n'est fait.
//
// android/ est GÉNÉRÉ au build : la règle doit vivre ici.

const { withMainActivity } = require('@expo/config-plugins');

const MARQUE = 'Orientation selon la taille de l\'écran';

const IMPORTS = ['android.content.pm.ActivityInfo', 'android.content.res.Configuration'];

const METHODE = `
  // ${MARQUE} (plugins/withOrientationGrandEcran.js).
  private fun appliquerOrientation(configuration: Configuration) {
    val voulue = if (configuration.smallestScreenWidthDp >= 600) {
      ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    } else {
      ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
    }
    try {
      if (requestedOrientation != voulue) requestedOrientation = voulue
    } catch (e: IllegalStateException) {
      // Refusé par le système : l'orientation en cours est gardée.
    }
  }
`;

const SURCHARGE = `
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    appliquerOrientation(newConfig)
  }
`;

function ajouterAuKotlin(source) {
  if (source.includes(MARQUE)) return source;
  let sortie = source;

  const classe = /class MainActivity\s*:\s*ReactActivity\(\)\s*\{/;
  if (!classe.test(sortie)) {
    throw new Error('withOrientationGrandEcran : classe MainActivity introuvable');
  }

  // Ouverture de l'app : juste après super.onCreate(...).
  const creation = /^([ \t]*)super\.onCreate\([^)\n]*\);?[ \t]*$/m;
  if (!creation.test(sortie)) {
    throw new Error('withOrientationGrandEcran : super.onCreate introuvable');
  }
  sortie = sortie.replace(creation, (m, marge) => `${m}\n${marge}appliquerOrientation(resources.configuration)`);

  // Pliage, dépliage : méthode ajoutée, ou complétée si un autre plugin l'a posée.
  let methodes = METHODE;
  if (/override fun onConfigurationChanged\(/.test(sortie)) {
    const appel = /^([ \t]*)super\.onConfigurationChanged\(\s*(\w+)\s*\);?[ \t]*$/m;
    if (!appel.test(sortie)) {
      throw new Error('withOrientationGrandEcran : super.onConfigurationChanged introuvable');
    }
    sortie = sortie.replace(appel, (m, marge, nom) => `${m}\n${marge}appliquerOrientation(${nom})`);
  } else {
    methodes += SURCHARGE;
  }
  sortie = sortie.replace(classe, (m) => `${m}${methodes}`);

  const manquants = IMPORTS.filter(
    (imp) => !new RegExp(`^import ${imp.replace(/\./g, '\\.')}[ \\t]*$`, 'm').test(sortie),
  );
  if (manquants.length) {
    const bloc = manquants.map((imp) => `import ${imp}\n`).join('');
    if (!/^package [^\n]+\n/m.test(sortie)) {
      throw new Error('withOrientationGrandEcran : ligne package introuvable');
    }
    sortie = sortie.replace(/^(package [^\n]+\n)/m, (m) => `${m}\n${bloc}`);
  }
  return sortie;
}

module.exports = function withOrientationGrandEcran(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      throw new Error('withOrientationGrandEcran : MainActivity Kotlin attendue');
    }
    cfg.modResults.contents = ajouterAuKotlin(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.ajouterAuKotlin = ajouterAuKotlin;
