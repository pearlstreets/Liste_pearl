// Adaptateur expo-camera (scan de code-barres) : sans effet si le module natif est absent du binaire.
import { chargerNatif } from './charger';

let mod;
const charger = () => {
  if (mod === undefined) mod = chargerNatif('ExpoCamera', () => require('expo-camera'));
  return mod;
};

/** Vue caméra disponible dans ce binaire. */
export const cameraDisponible = () => {
  const m = charger();
  return !!(m && m.CameraView);
};

/** Composant CameraView, ou null. */
export const vueCamera = () => {
  const m = charger();
  return (m && m.CameraView) || null;
};

/** Autorisation de la caméra : 'ok' | 'refus' | 'indisponible'. */
export async function autoriserCamera() {
  const m = charger();
  const api = m && (m.Camera || m);
  if (!api || typeof api.requestCameraPermissionsAsync !== 'function') return 'indisponible';
  try {
    const r = await api.requestCameraPermissionsAsync();
    return r && (r.granted || r.status === 'granted') ? 'ok' : 'refus';
  } catch {
    return 'indisponible';
  }
}
