// Séance Muscu, demande du 16/12 : bips « sport » à la place de la voix « un / deux » (bip aigu au départ de
// l'aller, bip grave au départ du retour, triple bip à la fin de la dernière répétition), mêmes dans toutes les
// langues ; triple bip une seule fois, portrait et plein écran, coupé avec le son, rien en secondes.
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async () => {}),
  getItem: jest.fn(async () => null),
  removeItem: jest.fn(async () => {}),
  multiRemove: jest.fn(async () => {}),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const fs = require('fs');
const path = require('path');
const { pasSerie } = require('../lib/menus/muscuSerieAuto');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('fichiers des bips', () => {
  test('les 3 bips existent, en AAC, avec leur script générateur', () => {
    for (const n of ['bip_montee', 'bip_descente', 'bip_fin']) {
      const b = fs.readFileSync(path.join(__dirname, '..', 'assets/sounds/muscu', `${n}.m4a`));
      expect(b.length).toBeGreaterThan(1000);
      expect(b.toString('latin1', 4, 8)).toBe('ftyp');
    }
    const g = lire('scripts/gen-bips-muscu.py');
    expect(g).toContain('import wave');
    expect(g).not.toContain('import numpy');
    // Lames de bois douces, notes d'une même famille (31/12) : plus de bips carrés.
    expect(g).toContain("ecrire('bip_montee', phrase([(0, SOL5, 1)], 320))");
    expect(g).toContain("ecrire('bip_descente', phrase([(0, DO5, 1)], 320))");
    expect(g).toContain("ecrire('bip_fin', phrase([(0, DO5, 0.8)");
    expect(g).not.toContain('def bip(');
    expect(g).toContain("'afconvert', '-f', 'm4af', '-d', 'aac'");
  });
  test('AUDIO.beat pointe vers les bips, plus vers la voix « un / deux »', () => {
    const src = lire('lib/menus/muscuAnim.js');
    const b = src.slice(src.indexOf('  beat: {'), src.indexOf('},', src.indexOf('  beat: {')));
    expect(b).toContain("tac: require('../../assets/sounds/muscu/bip_montee.m4a')");
    expect(b).toContain("tic: require('../../assets/sounds/muscu/bip_descente.m4a')");
    expect(b).toContain("fin: require('../../assets/sounds/muscu/bip_fin.m4a')");
    expect(b).not.toContain('audio/1.m4a');
    expect(b).not.toContain('audio/2.m4a');
  });
});

describe('triple bip de fin (horloge)', () => {
  test('une seule fois, au pas où la dernière répétition se termine', () => {
    let c = { start: 0, frac: 0, count: 0 };
    const fins = [];
    for (let now = 100; now <= 15000; now += 100) {
      const r = pasSerie({ start: c.start, frac: c.frac, now, tempo: 3000, count: c.count, target: 3 });
      if (r.bipFin) fins.push(now);
      c = { start: r.start, frac: r.frac, count: r.count };
    }
    expect(fins).toEqual([9000]);
  });
  test('minuterie en retard : triple bip quand même, sans bip aigu', () => {
    const r = pasSerie({ start: 0, frac: 0.9, now: 3200, tempo: 3000, count: 5, target: 6 });
    expect(r.bipFin).toBe(true);
    expect(r.beat).toBeNull();
  });
  test('série déjà au compte : pas de second triple bip', () => {
    const r = pasSerie({ start: 0, frac: 0.9, now: 3200, tempo: 3000, count: 6, target: 6 });
    expect(r.bipFin).toBe(false);
  });
});

describe('écrans câblés', () => {
  test('portrait : triple bip à l’horloge et au compte à la main, coupé avec le son, rien en secondes', () => {
    const src = lire('components/menus/muscu/WorkoutScreen.js');
    expect(src).toContain("if (r.bipFin && voiceOn.current && !cSec) playBeat('fin')");
    const m = src.slice(src.indexOf('const onRepDone = '), src.indexOf('const repsReached'));
    expect(m).toContain('if (!repRunning || cSec) return;');
    expect(m).toContain("if (repCountRef.current + 1 >= repTarget && voiceOn.current) playBeat('fin')");
  });
  test('plein écran couché : même triple bip, une seule fois, coupé avec le son', () => {
    const src = lire('components/menus/muscu/PlayerLandscape.js');
    expect(src).toContain(
      '!sec && countRef.current < targetRef.current && countRef.current + r.done >= targetRef.current'
    );
    expect(src).toContain("if (bipFin && voiceRef.current) playBeat('fin')");
    const m = src.slice(src.indexOf('const repDone = '));
    expect(m.slice(0, 500)).toContain('if (!running || sec) return;');
    expect(m.slice(0, 500)).toContain("playBeat('fin')");
  });
});

describe('lecture', () => {
  test('playBeat(\'fin\') joue le triple bip du registre', () => {
    jest.resetModules();
    const joues = [];
    jest.doMock('expo-audio', () => ({
      createAudioPlayer: (src) => ({
        play() {
          joues.push(src);
        },
        pause() {},
        seekTo: () => Promise.resolve(),
        remove() {},
      }),
      setAudioModeAsync: () => Promise.resolve(),
    }));
    const a = require('../services/muscuAudio');
    const { AUDIO } = require('../lib/menus/muscuAnim');
    a.beginSoundSession();
    a.playBeat('fin');
    expect(joues).toEqual([AUDIO.beat.fin]);
    a.endSoundSession();
  });
});
