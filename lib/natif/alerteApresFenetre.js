// Alerte ouverte juste après la fermeture d'une fenêtre plein écran (Modal) : sur iOS, une alerte présentée
// pendant que la fenêtre se retire disparaît avec elle ou n'apparaît jamais. Elle attend donc la fin de
// l'animation de fermeture (glissement, environ 300 ms). Android affiche l'alerte tout de suite.
import { Alert, Platform } from 'react-native';

export const DELAI_FERMETURE_IOS_MS = 500;

export function alerteApresFenetre(...args) {
  const ouvrir = () => {
    try {
      Alert.alert(...args);
    } catch {
      /* rien */
    }
  };
  if (Platform.OS === 'ios') setTimeout(ouvrir, DELAI_FERMETURE_IOS_MS);
  else ouvrir();
}
