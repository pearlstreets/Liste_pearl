// Musique et Voix de la séance Muscu : un seul état partagé (lecteur plein écran, écran portrait, feuille
// Musique), gardé sur l'appareil, et repris tel quel à la réouverture du lecteur.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
  multiRemove: jest.fn(async (ks) => {
    ks.forEach((k) => mockStore.delete(k));
  }),
}));

import {
  loadSoundPrefs,
  readSoundPrefs,
  toggleSoundPref,
  resetSoundPrefsForTests,
} from '../services/muscuAudio';
import { loadMeta, setMeta } from '../lib/menus/storage';

beforeEach(() => {
  mockStore.clear();
  resetSoundPrefsForTests();
});

describe('Musique et Voix partagées', () => {
  test('allumées par défaut', async () => {
    expect(await readSoundPrefs()).toEqual({ music: true, voice: true });
  });

  test('coupées dans le lecteur : même état pour les autres écrans et gardé sur l’appareil', async () => {
    await readSoundPrefs();
    await toggleSoundPref('music');
    await toggleSoundPref('voice');
    // Autre écran (portrait, feuille Musique, lecteur rouvert) : même état en mémoire.
    expect(await readSoundPrefs()).toEqual({ music: false, voice: false });
    // Appareil : relu après redémarrage de l'app.
    expect(await loadSoundPrefs()).toEqual({ music: false, voice: false });
    const meta = await loadMeta();
    expect(meta.muscuMusic).toBe(false);
    expect(meta.muscuVoice).toBe(false);
    resetSoundPrefsForTests();
    expect(await readSoundPrefs()).toEqual({ music: false, voice: false });
  });

  test('changements rapides écrits dans l’ordre', async () => {
    toggleSoundPref('music');
    toggleSoundPref('music');
    await toggleSoundPref('music');
    expect((await loadMeta()).muscuMusic).toBe(false);
  });

  test('réglage déjà gardé repris à la première lecture', async () => {
    await setMeta({ muscuMusic: false, muscuVoice: true });
    expect(await readSoundPrefs()).toEqual({ music: false, voice: true });
  });
});
