/* global __dirname */
// Ouverture animée native (iPhone, iPad) : l'image de lancement est un fond vert vide (assets/splash-vide.png) et le
// « p » se dessine dès la première image de l'app, sans attendre le JavaScript. Le code est dans
// lancement/LancementAnime.swift. Sur Android, le dessin est fait par components/ui/OuverturePerle.js.
// À placer AVANT withUIScene dans app.json : les modifications d'AppDelegate s'appliquent de la dernière à la première.
const fs = require('fs');
const path = require('path');
const { withAppDelegate, withDangerousMod } = require('@expo/config-plugins');

const IMAGES = ['carotte', 'tomate', 'haltere', 'avocat', 'aubergine'];
const APPEL = 'LancementAnime.montrer(dans: windowScene)';
const REPERE = '    let window = UIWindow(windowScene: windowScene)\n';

function ajouterLancement(src) {
  if (src.includes(APPEL)) return src;
  if (!src.includes(REPERE)) {
    throw new Error('withLancementAnime : SceneDelegate introuvable (placer ce plugin avant withUIScene)');
  }
  const code = fs.readFileSync(path.join(__dirname, 'lancement', 'LancementAnime.swift'), 'utf8');
  return src.replace(REPERE, `    ${APPEL}\n${REPERE}`) + code;
}

function copierImages(racine, projet) {
  for (const nom of IMAGES) {
    const jeu = `Ouverture${nom[0].toUpperCase()}${nom.slice(1)}`;
    const dossier = path.join(projet, 'Images.xcassets', `${jeu}.imageset`);
    fs.mkdirSync(dossier, { recursive: true });
    fs.copyFileSync(path.join(racine, 'assets', 'ouverture', `${nom}.png`), path.join(dossier, 'image.png'));
    fs.writeFileSync(
      path.join(dossier, 'Contents.json'),
      JSON.stringify({ images: [{ idiom: 'universal', filename: 'image.png' }], info: { version: 1, author: 'expo' } }, null, 2)
    );
  }
}

function withLancementAnime(config) {
  config = withDangerousMod(config, [
    'ios',
    (c) => {
      copierImages(c.modRequest.projectRoot, c.modRequest.platformProjectRoot + '/' + c.modRequest.projectName);
      return c;
    },
  ]);
  return withAppDelegate(config, (c) => {
    c.modResults.contents = ajouterLancement(c.modResults.contents);
    return c;
  });
}

module.exports = withLancementAnime;
module.exports.ajouterLancement = ajouterLancement;
module.exports.copierImages = copierImages;
