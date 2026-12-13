// Image avec cache (expo-image). Module natif chargé dans un try/catch : sur un ancien binaire sans
// expo-image, ExpoImage vaut null et components/ui/ImageCache.js retombe sur l'Image de react-native.
let ExpoImage = null;
try {
  const m = require('expo-image');
  ExpoImage = m && m.Image ? m.Image : null;
} catch {
  ExpoImage = null;
}

export { ExpoImage };
export const imageCacheDisponible = () => !!ExpoImage;
