// Ouverture de l'app : fond vert vide au lancement, « p » dessiné en natif sur iPhone, par OuverturePerle sur Android,
// logo jamais montré deux fois sur les apps plus anciennes (leur image de lancement le porte déjà).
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
  expect(lire('components/ui/OuverturePerle.js')).toContain(`const LARGEUR_ANDROID = ${natif.imageWidth};`);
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

test('Android récent : le « p » part de rien', () => {
  const vu = rendre('android', '34');
  expect(vu.match(/"rotate":"-90deg"/g)).toHaveLength(3);
  expect(vu).toMatch(/"translateY":18\d/);
});

test('app plus ancienne, ou version illisible : le « p » du lancement reste entier', () => {
  for (const vu of [rendre('android', '33'), rendre('ios', '1044'), rendre('android', null)]) {
    expect(vu).toContain('#14160B');
    expect(vu).not.toContain('-90deg');
  }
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
