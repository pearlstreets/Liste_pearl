// Ouverture de l'app : fond vert vide au lancement, « p » dessiné en natif sur iPhone, par OuverturePerle sur Android,
// apps plus anciennes comprises : leur logo de lancement s'efface, puis la perle part du bas et trace le « p ».
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const RACINE = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');
const app = JSON.parse(lire('app.json')).expo;

// Rendu réduit : chaque vue écrit son style, chaque valeur animée vaut sa position de départ.
const rendre = (os, build) => {
  let html;
  jest.isolateModules(() => {
    const React = require('react');
    const vue = (p) => React.createElement('div', { 'data-style': JSON.stringify([p.style].flat(9)) }, p.children);
    class Value {
      interpolate(c) {
        return c.outputRange[0];
      }
    }
    jest.doMock('react-native', () => ({
      View: vue,
      Image: () => null,
      Pressable: vue,
      AccessibilityInfo: {},
      Animated: { View: vue, Value, multiply: () => 1, timing: () => ({ start() {}, stop() {} }) },
      Easing: {},
      PixelRatio: { roundToNearestPixel: (n) => n },
      Platform: { OS: os },
      StyleSheet: { create: (x) => x, absoluteFill: {} },
      useWindowDimensions: () => ({ width: 390, height: 844 }),
    }));
    jest.doMock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null }));
    jest.doMock('../services/otaRapide', () => ({ CLE_RECHARGEMENT: 'x' }));
    jest.doMock('expo-application', () => ({ nativeBuildVersion: build }));
    for (const nom of ['carotte', 'tomate', 'haltere', 'avocat', 'aubergine']) {
      jest.doMock(`../assets/ouverture/${nom}.png`, () => 1);
    }
    const Ouverture = require('../components/ui/OuverturePerle').default;
    html = require('react-dom/server').renderToStaticMarkup(React.createElement(Ouverture));
  });
  return html.replace(/&quot;/g, '"');
};

test('image de lancement : un fond vert, sans aucun logo', () => {
  const [, natif] = app.plugins.find((x) => Array.isArray(x) && x[0] === 'expo-splash-screen');
  expect(natif.image).toBe('./assets/splash-vide.png');
  expect(app.splash.image).toBe(natif.image);
  expect(natif.backgroundColor).toBe('#D7F25C');
  // Image RVBA dont tous les octets valent zéro : entièrement transparente.
  const png = fs.readFileSync(path.join(RACINE, 'assets/splash-vide.png'));
  expect(png[25]).toBe(6);
  const pixels = zlib.inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  expect(pixels.some((o) => o !== 0)).toBe(false);
});

test("iPhone récent : l'ouverture est native, le JavaScript n'en rejoue pas une seconde", () => {
  expect(rendre('ios', '1047')).toBe('');
  expect(rendre('ios', '1046')).toContain('#14160B');
});

test('partout ailleurs, version illisible comprise : écran vide, la perle en bas, le « p » pas encore tracé', () => {
  for (const vu of [rendre('android', '34'), rendre('android', '33'), rendre('ios', '1046'), rendre('android', null)]) {
    expect(vu.match(/"rotate":"-90deg"/g)).toHaveLength(3);
    // Montant et perle tous deux au pied.
    expect(vu.match(/"translateY":18\d/g)).toHaveLength(2);
    expect(vu).toMatch(/"opacity":0\}/);
  }
});

// Joue le composant avec ses effets : mêmes états et mêmes rappels, sans écran.
const jouer = async (os, build, { reduites = false, recharge = null } = {}) => {
  let mod;
  const etats = [];
  const anciens = [];
  const parties = [];
  let rang;
  let file;
  jest.isolateModules(() => {
    const React = jest.requireActual('react');
    jest.doMock('react', () => ({
      ...React,
      memo: (f) => f,
      useRef: (x) => (etats[rang] ? etats[rang++] : (etats[rang++] = { current: x })),
      useState: (x) => {
        const i = rang++;
        if (!etats[i]) etats[i] = { x };
        return [etats[i].x, (y) => { etats[i].x = y; }];
      },
      useEffect: (f, deps) => {
        const i = rang++;
        if (!anciens[i] || deps.some((d, k) => d !== anciens[i][k])) file.push(f);
        anciens[i] = deps;
      },
    }));
    class Value {
      interpolate(x) {
        return x;
      }
    }
    jest.doMock('react-native', () => ({
      View: 'vue',
      Image: 'image',
      Pressable: 'appui',
      AccessibilityInfo: { isReduceMotionEnabled: async () => reduites },
      Animated: {
        View: 'vue',
        Value,
        multiply: (x, y) => y,
        timing: (v, r) => ({ start: (fin) => parties.push({ ...r, fin }), stop() {} }),
      },
      Easing: {},
      PixelRatio: { roundToNearestPixel: (n) => n },
      Platform: { OS: os },
      StyleSheet: { create: (x) => x, absoluteFill: {} },
      useWindowDimensions: () => ({ width: 390, height: 844 }),
    }));
    jest.doMock('@react-native-async-storage/async-storage', () => ({ getItem: async () => recharge }));
    jest.doMock('../services/otaRapide', () => ({ CLE_RECHARGEMENT: 'x' }));
    jest.doMock('expo-application', () => ({ nativeBuildVersion: build }));
    mod = require('../components/ui/OuverturePerle');
  });
  const rendu = () => {
    rang = 0;
    file = [];
    const r = mod.default({});
    file.forEach((f) => f());
    return r;
  };
  let partie = false;
  mod.ouverturePartie.then(() => { partie = true; });
  const avant = mod.avantMontage();
  rendu();
  await new Promise((r) => setTimeout(r, 20));
  const vu = rendu();
  await new Promise((r) => setTimeout(r, 0));
  jest.dontMock('react');
  return { vu: JSON.stringify(vu), parties, partie, avant, reste: mod.avantMontage(), rendu };
};

describe('le logo animé se voit au lancement', () => {
  test("rien ne bouge tant que l'image de lancement s'efface, et l'app est montée une fois le logo dessiné", async () => {
    const fondu = Number(lire('App.js').match(/fade: true, duration: (\d+)/)[1]);
    const r = await jouer('ios', '1046');
    expect(r.parties).toHaveLength(1);
    expect(r.parties[0]).toMatchObject({ duration: 1750, useNativeDriver: true });
    const premiers = [...r.vu.matchAll(/"inputRange":\[([\d.e-]+)/g)].map((m) => Number(m[1]) * r.parties[0].duration);
    expect(Math.min(...premiers)).toBeGreaterThanOrEqual(fondu);
    expect(r.partie).toBe(true);
    expect(r.avant).toBe(0);
    expect(r.reste).toBeGreaterThan(900);
    expect(r.reste).toBeLessThan(1340);
    r.parties[0].fin();
    expect(r.rendu()).toBeNull();
  });

  test('animations réduites : le « p » se trace aussi, sans zoom ni saut', async () => {
    for (const [os, build] of [['ios', '1046'], ['android', '34']]) {
      const doux = await jouer(os, build, { reduites: true });
      const normal = await jouer(os, build);
      expect(doux.parties).toHaveLength(1);
      for (const r of [doux, normal]) expect(r.vu).toMatch(/270deg/);
      for (const r of [doux, normal]) expect(r.vu.match(/"-90deg","0deg"/g)).toHaveLength(3);
      expect(doux.vu).not.toMatch(/-50deg|1\.18/);
      expect(normal.vu).toMatch(/-50deg.*|1\.18/);
    }
  });

  test("rechargée par une mise à jour, ou ouverture native : rien de rejoué, l'app se charge aussitôt", async () => {
    for (const r of [await jouer('ios', '1046', { recharge: String(Date.now()) }), await jouer('ios', '1047')]) {
      expect(r.parties).toHaveLength(0);
      expect(r.partie).toBe(true);
      expect(r.reste).toBe(0);
      expect(r.vu).toBe('null');
    }
  });

  test("App.js : code chargé après le départ de l'animation, écrans montés après le dessin", () => {
    const src = lire('App.js');
    const ordre = ['ouverturePartie.then', 'try { racine(); }', 'setCharger(true), avantMontage()'].map((x) => src.indexOf(x));
    expect(ordre[0]).toBeGreaterThan(0);
    expect(ordre).toEqual([...ordre].sort((x, y) => x - y));
  });
});

describe('plugin iPhone', () => {
  const { ajouterLancement } = require('../plugins/withLancementAnime');
  const source = lire('plugins/withUIScene.js');
  const modele = source.slice(source.indexOf('// Cycle UIScene : crée'), source.indexOf('`;\n\nfunction withUIScene'));
  test("ouverture montrée avant le démarrage de l'app, une seule fois", () => {
    const src = ajouterLancement(modele);
    const appel = src.indexOf('LancementAnime.montrer(dans: windowScene)');
    expect(appel).toBeGreaterThan(-1);
    expect(appel).toBeLessThan(src.indexOf('startReactNative('));
    expect(src).toContain('final class LancementAnime');
    expect(ajouterLancement(src)).toBe(src);
    expect(() => ajouterLancement('class Autre {}')).toThrow('withUIScene');
  });
  test('animations réduites : le « p » se trace aussi en natif, jamais déjà posé', () => {
    const swift = lire('plugins/lancement/LancementAnime.swift');
    const reglages = swift.match(/isReduceMotionEnabled/g);
    expect(reglages).toHaveLength(2); // sans saut ni zoom, mais jamais sans tracé
    const trace = swift.indexOf('lancer(encrage, sur: ligne');
    expect(trace).toBeGreaterThan(-1);
    expect(swift.indexOf('if calme { return }')).toBeGreaterThan(trace);
  });
  test("la perle part du bas une fois l'image de lancement effacée", () => {
    const swift = lire('plugins/lancement/LancementAnime.swift');
    expect(Number(swift.match(/let attente = ([\d.]+)/)[1])).toBeGreaterThanOrEqual(0.3);
    expect(swift).toContain('CACurrentMediaTime() + attente');
    expect(swift).toContain('.now() + attente + fin + tenue');
  });
  test('placé avant withUIScene, images présentes', () => {
    expect(app.plugins).toContain('./plugins/withLancementAnime');
    expect(app.plugins.indexOf('./plugins/withLancementAnime')).toBeLessThan(app.plugins.indexOf('./plugins/withUIScene'));
    const images = [...lire('plugins/lancement/LancementAnime.swift').matchAll(/\("Ouverture(\w+)"/g)];
    expect(images).toHaveLength(5);
    for (const [, nom] of images) {
      expect(fs.existsSync(path.join(RACINE, `assets/ouverture/${nom.toLowerCase()}.png`))).toBe(true);
    }
  });
});
