// Config plugin Expo : matériel facultatif sur le Play Store.
//
// Les permissions (caméra, micro, position) et le verrou portrait rendent ce
// matériel obligatoire aux yeux du Play Store, qui masque l'app aux appareils
// qui ne l'ont pas (Chromebook, tablette sans caméra arrière). Le scan, la
// dictée et la position sont facultatifs dans l'app. Pose à chaque prebuild.
const { withAndroidManifest } = require('@expo/config-plugins');

const FACULTATIFS = [
  'android.hardware.camera',
  'android.hardware.camera.autofocus',
  'android.hardware.camera.front',
  'android.hardware.microphone',
  'android.hardware.location',
  'android.hardware.location.gps',
  'android.hardware.location.network',
  'android.hardware.screen.portrait',
  'android.hardware.touchscreen',
];

function rendreFacultatif(manifest) {
  if (!Array.isArray(manifest['uses-feature'])) manifest['uses-feature'] = [];
  const liste = manifest['uses-feature'];
  FACULTATIFS.forEach((nom) => {
    const presents = liste.filter((f) => f && f.$ && f.$['android:name'] === nom);
    if (!presents.length) liste.push({ $: { 'android:name': nom, 'android:required': 'false' } });
    presents.forEach((f) => {
      f.$['android:required'] = 'false';
    });
  });
  return manifest;
}

module.exports = function withMaterielFacultatif(config) {
  return withAndroidManifest(config, (cfg) => {
    rendreFacultatif(cfg.modResults.manifest);
    return cfg;
  });
};

module.exports.rendreFacultatif = rendreFacultatif;
