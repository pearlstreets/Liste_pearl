// Android 7 (API 24 et 25) gardé avec Health Connect : la bibliothèque et son client androidx déclarent
// minSdk 26. Le manifest de l'app autorise leur fusion (tools:overrideLibrary) ; à l'exécution,
// services/sante.js ne charge Health Connect qu'à partir d'Android 8 (Platform.Version >= 26).
// Pose à chaque prebuild.
const { withAndroidManifest } = require('@expo/config-plugins');

const BIBLIOTHEQUES = ['dev.matinzd.healthconnect', 'expo.modules.healthconnect', 'androidx.health.connect.client'];

module.exports = function withHealthConnectAndroid7(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    if (!Array.isArray(manifest['uses-sdk']) || !manifest['uses-sdk'].length) manifest['uses-sdk'] = [{ $: {} }];
    const usesSdk = manifest['uses-sdk'][0];
    usesSdk.$ = usesSdk.$ || {};
    const actuelles = (usesSdk.$['tools:overrideLibrary'] || '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    BIBLIOTHEQUES.forEach((b) => {
      if (!actuelles.includes(b)) actuelles.push(b);
    });
    usesSdk.$['tools:overrideLibrary'] = actuelles.join(',');
    return cfg;
  });
};
