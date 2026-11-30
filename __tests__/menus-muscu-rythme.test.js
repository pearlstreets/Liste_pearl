// Séance Muscu sonore : repères rythmiques (« tic » à mi-répétition, « tac » en fin) calés sur l'horloge,
// voix et repères joués même en mode silencieux pendant la séance, mode d'avant rendu à la fin, et aucun
// plantage sans module audio (binaire 1.0.14, web).
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async () => {}),
  getItem: jest.fn(async () => null),
  removeItem: jest.fn(async () => {}),
  multiRemove: jest.fn(async () => {}),
}));
const mockPlatform = { OS: 'ios' };
jest.mock('react-native', () => ({ Platform: mockPlatform }));

const mockModes = [];
const mockPlayed = [];
let mockAudioMissing = false;
const mockFaux = () => ({
  createAudioPlayer: (src) => ({
    src,
    play() {
      mockPlayed.push(src);
    },
    pause() {},
    seekTo: () => Promise.resolve(),
    remove() {},
  }),
  setAudioModeAsync: (m) => {
    mockModes.push(m);
    return Promise.resolve();
  },
});

const { beatBetween, repClock } = require('../lib/menus/muscuTempo');

const charger = () => {
  jest.resetModules();
  jest.doMock('expo-audio', () => {
    if (mockAudioMissing) throw new Error('module natif absent');
    return mockFaux();
  });
  return require('../services/muscuAudio');
};

beforeEach(() => {
  jest.useFakeTimers();
  mockModes.length = 0;
  mockPlayed.length = 0;
  mockAudioMissing = false;
  mockPlatform.OS = 'ios';
});
afterEach(() => jest.useRealTimers());

describe('repères rythmiques', () => {
  test('tic à mi-boucle, tac en fin de boucle', () => {
    expect(beatBetween(0, 0.4)).toBeNull();
    expect(beatBetween(0.4, 0.5)).toBe('tic');
    expect(beatBetween(0.9, 1.05)).toBe('tac');
    expect(beatBetween(0.5, 0.5)).toBeNull();
    expect(beatBetween(NaN, 1)).toBeNull();
  });

  test('horloge de 3 s, minuterie de 100 ms : deux repères par répétition, au bon moment', () => {
    const repMs = 3000;
    let start = 0;
    let frac = 0;
    const events = [];
    for (let now = 100; now <= 3 * repMs; now += 100) {
      const r = repClock(start, now, repMs);
      const b = beatBetween(frac, r.done + r.phase);
      if (b) events.push([b, now]);
      if (r.done) events.push(['voix', now]);
      start = r.start;
      frac = r.phase;
    }
    expect(events).toEqual([
      ['tic', 1500],
      ['tac', 3000],
      ['voix', 3000],
      ['tic', 4500],
      ['tac', 6000],
      ['voix', 6000],
      ['tic', 7500],
      ['tac', 9000],
      ['voix', 9000],
    ]);
  });

  test('minuterie en retard : un seul son, jamais une rafale', () => {
    expect(beatBetween(0.1, 2.7)).toBe('tic');
    expect(beatBetween(0.1, 3)).toBe('tac');
  });

  test('playBeat joue le tic et le tac du registre', () => {
    const a = charger();
    const { AUDIO } = require('../lib/menus/muscuAnim');
    a.beginSoundSession();
    a.playBeat('tic');
    a.playBeat('tac');
    a.playBeat('inconnu');
    expect(mockPlayed).toEqual([AUDIO.beat.tic, AUDIO.beat.tac]);
  });
});

describe('mode silencieux pendant la séance', () => {
  test('séance : joué en mode silencieux, musique des autres apps gardée ; fin : mode d’avant rendu', () => {
    const a = charger();
    a.beginSoundSession();
    expect(mockModes[mockModes.length - 1]).toEqual({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    });
    a.endSoundSession();
    jest.advanceTimersByTime(6000);
    expect(mockModes[mockModes.length - 1]).toEqual({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
    });
  });

  test('écran portrait et lecteur ouverts : rien n’est rendu tant que l’un reste ouvert', () => {
    const a = charger();
    a.beginSoundSession(); // écran portrait
    a.beginSoundSession(); // lecteur plein écran
    a.endSoundSession(); // lecteur fermé
    a.releaseSoon();
    jest.advanceTimersByTime(6000);
    expect(mockModes[mockModes.length - 1].playsInSilentMode).toBe(true);
    a.endSoundSession(); // séance réduite
    jest.advanceTimersByTime(6000);
    expect(mockModes[mockModes.length - 1].playsInSilentMode).toBe(false);
  });

  test('séance rouverte juste après : le mode séance reste posé', () => {
    const a = charger();
    a.beginSoundSession();
    a.endSoundSession();
    jest.advanceTimersByTime(1000);
    a.beginSoundSession();
    jest.advanceTimersByTime(6000);
    expect(mockModes[mockModes.length - 1].playsInSilentMode).toBe(true);
  });
});

describe('sans module audio', () => {
  test.each([
    ['binaire sans expo-audio', 'ios', true],
    ['web', 'web', false],
  ])('%s : rien ne plante, tout reste muet', (_nom, os, absent) => {
    mockPlatform.OS = os;
    mockAudioMissing = absent;
    const a = charger();
    expect(a.muscuAudioAvailable()).toBe(false);
    expect(() => {
      a.beginSoundSession();
      a.setMusic(true);
      a.playBeat('tic');
      a.sayCount(3);
      a.stopAll();
      a.endSoundSession();
      jest.advanceTimersByTime(6000);
    }).not.toThrow();
    expect(mockModes).toEqual([]);
    expect(mockPlayed).toEqual([]);
  });
});
