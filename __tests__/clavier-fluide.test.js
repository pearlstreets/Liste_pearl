// Toucher une case faisait sauter l'écran au lieu de glisser avec le clavier (user 02/01/2027).
const fs = require('fs');
const path = require('path');
const racine = path.join(__dirname, '..');

// Fichiers qui écoutent le clavier sans changer de taille à l'écran, ou en l'animant.
const PERMIS = ['utils/suivreClavier.js', 'utils/evitementClavier.js', 'utils/clavierRemonteCases.js'];
const ECOUTE = /['"`]keyboard(?:Will|Did|\$\{[^}]*\})(?:Show|Hide|ChangeFrame)['"`]|\bLayoutAnimation\.|scheduleLayoutAnimation/;
const fichiers = (d) =>
  fs.readdirSync(path.join(racine, d), { withFileTypes: true }).flatMap((e) => {
    const f = d ? `${d}/${e.name}` : e.name;
    if (e.isDirectory()) return fichiers(f);
    return /\.jsx?$/.test(e.name) ? [f] : [];
  });

describe('clavier fluide', () => {
  test('aucun écran n’écoute le clavier lui-même : passer par utils/suivreClavier.js', () => {
    const code = ['app', 'components', 'screens', 'lib', 'services', 'utils'].flatMap(fichiers);
    expect(code.length).toBeGreaterThan(100);
    const fautes = code.filter(
      (f) =>
        !PERMIS.includes(f) &&
        ECOUTE.test(fs.readFileSync(path.join(racine, f), 'utf8').replace(/^\s*(\/\/|\*).*$/gm, ''))
    );
    expect(fautes).toEqual([]);
  });

  test('le correctif du KeyboardAvoidingView est chargé par App.js', () => {
    expect(fs.readFileSync(path.join(racine, 'App.js'), 'utf8')).toMatch(/require\("\.\/utils\/evitementClavier"\)/);
  });
});

describe('suivi du mouvement', () => {
  let suivi;
  beforeEach(() => {
    jest.resetModules();
    jest.doMock('react-native', () => ({ Platform: { OS: 'ios' }, Keyboard: {}, View: 'View' }));
    suivi = require('../utils/suivreClavier');
    jest.spyOn(Date, 'now').mockReturnValue(1000);
  });
  afterEach(() => jest.restoreAllMocks());

  test('part avec le clavier, finit avec lui, puis plus rien à suivre', () => {
    suivi.noterClavier({ duration: 383 });
    expect(suivi.reglageClavier().duration).toBe(383);
    Date.now.mockReturnValue(1100);
    expect(suivi.reglageClavier().duration).toBe(283);
    Date.now.mockReturnValue(1400);
    expect(suivi.reglageClavier()).toBeNull();
  });

  test('courbe : départ à 0, arrivée à 1, sans rebond', () => {
    const p = Array.from({ length: 21 }, (_, i) => suivi.courbeClavier(i / 20));
    expect([p[0], p[20]]).toEqual([0, 1]);
    p.slice(1).forEach((x, i) => expect(x).toBeGreaterThan(p[i]));
  });
});
