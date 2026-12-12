// Photos « Avant / après » : prise ou choix d'une photo (expo-image-picker), copiée dans le dossier de
// l'application (expo-file-system). Le suivi garde un chemin relatif « suivi-photos/xxx.jpg » : le dossier de
// l'app peut changer d'adresse après une mise à jour iOS, le chemin relatif reste juste.
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';

const DOSSIER = 'suivi-photos';

/** Adresse affichable d'une photo du suivi. */
export function adressePhoto(uri) {
  if (typeof uri !== 'string' || !uri) return null;
  if (/^(file|https?|content|ph|assets-library):/i.test(uri)) return uri;
  return FileSystem.documentDirectory ? FileSystem.documentDirectory + uri : null;
}

/** source 'camera' | 'galerie' -> { statut: 'ok', uri (relatif) } | { statut: 'annule' | 'refuse' | 'erreur' } */
export async function nouvellePhoto(source) {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') return { statut: 'refuse' };
    } else if (Platform.OS === 'ios') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') return { statut: 'refuse' };
    }
    const options = { mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.6 };
    const r =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (r.canceled || !r.assets || !r.assets[0] || !r.assets[0].uri) return { statut: 'annule' };
    const tmp = r.assets[0].uri;
    if (!FileSystem.documentDirectory) return { statut: 'erreur' };
    await FileSystem.makeDirectoryAsync(FileSystem.documentDirectory + DOSSIER, {
      intermediates: true,
    });
    const ext = /\.(jpe?g|png|webp|heic)(\?|$)/i.exec(tmp);
    const nom = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const fichier = `${DOSSIER}/${nom}.${ext ? ext[1].toLowerCase() : 'jpg'}`;
    await FileSystem.copyAsync({ from: tmp, to: FileSystem.documentDirectory + fichier });
    return { statut: 'ok', uri: fichier };
  } catch {
    return { statut: 'erreur' };
  }
}

/** Efface le fichier d'une photo retirée du suivi (sans erreur si elle n'existe plus). */
export async function effacerPhoto(uri) {
  const a = adressePhoto(uri);
  if (!a || !/^file:/i.test(a) || !a.includes(DOSSIER)) return;
  try {
    await FileSystem.deleteAsync(a, { idempotent: true });
  } catch {
    /* déjà effacée */
  }
}
