#!/usr/bin/env node
// Animations 3D des exercices, en deux séries : femme (f) et homme (m). Rien ne part dans le paquet de
// l'application : affiche et images de la boucle sont en ligne, adresse versionnée par série.
//   <SERIES>/femme/<id>/{affiche,fNN}.webp  ->  <ANIM_ROOT>/v<VERSIONS.f>/<id>/...
//   <SERIES>/homme/<id>/{affiche,fNN}.webp  ->  <ANIM_ROOT>/v<VERSIONS.m>/<id>/...
// VERSION = court hachage du contenu : un nouvel envoi n'écrase jamais l'ancien, le cache reste juste.
// Écrit lib/menus/muscuAnim.js (animations et sons du lecteur) et prépare <SERIES>/envoi/v<VERSION> (liens),
// à mettre en ligne avec scripts/muscu-anim-envoi.sh AVANT toute publication de l'application.
//   node scripts/gen-muscu-anim.js <SERIES>
/* global __dirname */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SERIES = process.argv[2];
const DEST_AUDIO = path.join(ROOT, 'assets/muscu/audio');
const OUT = path.join(ROOT, 'lib/menus/muscuAnim.js');
const ANIM_ROOT = 'https://d24hrna6wu3lb7.cloudfront.net/uploads/list-muscu/anim';
const FPS = 10;
// Yoga : posture tenue, boucle de 4 s au rythme d'une respiration calme.
const FPS_YOGA = 6;
const DOSSIERS = { f: 'femme', m: 'homme' };

// Exercice sans animation -> animation du mouvement le plus proche (posée seulement si elle existe).
// Seulement quand le geste est le même (variante d'appui, d'aide ou de charge) : jamais un autre mouvement.
const PROCHE = {
  'tractions-elastique': 'tractions',
  'tractions-negatives': 'tractions',
  'pompes-genoux': 'pompes',
  'pompes-declinees': 'pompes',
  'pompes-archer': 'pompes',
  'pompes-pike-surelevees': 'pompes-pike',
  'dips-banc-tendu': 'dips-banc',
  'squat-bulgare-poids-corps': 'squat-bulgare',
  'squat-sumo-haltere': 'goblet-squat',
  'mollets-une-jambe': 'mollets-poids-corps',
  'gainage-dynamique': 'gainage',
  'good-morning': 'souleve-roumain',
  'developpe-couche-pause': 'developpe-couche',
  'pompes-lestees': 'pompes',
  'pompes-lentes': 'pompes',
  'dips-lestes': 'dips',
  'dips-triceps': 'dips',
  'tractions-lestees': 'tractions',
  'tractions-supination-lestees': 'chin-up',
  'tractions-supination-negatives': 'chin-up',
  'curl-barre-ez': 'curl-barre',
  'curl-21': 'curl-barre',
  'curl-alterne': 'curl-halteres',
  'squat-pause': 'squat',
  'squat-barre-basse': 'squat',
  'squat-pulse': 'squat-poids-corps',
  'pont-fessier-tenu': 'pont-fessier',
  'mollets-tenus': 'mollets-poids-corps',
  'gainage-contracte': 'gainage',
  'gainage-leste': 'gainage',
  'descente-jambes-lente': 'releve-jambes',
  // Cardio : même geste, seule la séance change (durée, allure, répétitions).
  'course-recuperation': 'course-footing',
  'course-sortie-longue': 'course-footing',
  'course-marche': 'course-footing',
  'course-tempo': 'course-footing',
  'course-seuil': 'course-footing',
  'course-progressive': 'course-footing',
  'course-fartlek': 'course-footing',
  'course-pyramide': 'course-footing',
  'course-fractionne-long': 'course-footing',
  'course-allure-10k': 'course-footing',
  'course-allure-semi': 'course-footing',
  'course-allure-marathon': 'course-footing',
  'course-orientation': 'course-footing',
  'course-chien': 'course-footing',
  'course-sable': 'course-footing',
  'course-30-30': 'sprints',
  'course-fractionne-court': 'sprints',
  'course-lignes-droites': 'sprints',
  'course-tours-piste': 'sprints',
  'course-cotes-longues': 'course-cotes-courtes',
  'course-sprint-cote': 'course-cotes-courtes',
  'tapis-fractionne': 'tapis-course',
  'marche-digestive': 'marche-tranquille',
  'marche-afghane': 'marche-tranquille',
  'marche-meditative': 'marche-tranquille',
  'marche-sable': 'marche-tranquille',
  'marche-fractionnee': 'marche-rapide',
  'marche-lestee': 'marche-randonnee',
  'corde-lestee': 'corde-a-sauter',
  'corde-30-30': 'corde-a-sauter',
  'corde-endurance': 'corde-a-sauter',
  'velo-electrique': 'velo-balade',
  'velo-fractionne': 'velo-spinning',
  'velo-sprint': 'velo-spinning',
  'velo-tabata': 'velo-spinning',
  'rameur-endurance': 'rameur',
  'rameur-fractionne': 'rameur',
  'rameur-500': 'rameur',
  'rameur-sprint': 'rameur',
  'elliptique-fractionne': 'elliptique',
  'escalier-fractionne': 'escalier-machine',
  'ski-ergometre-fractionne': 'ski-ergometre',
  'velo-air-fractionne': 'velo-air',
  'nage-fractionne': 'nage-crawl',
  'nage-eau-libre': 'nage-crawl',
  'nage-quatre-nages': 'nage-papillon',
};

// Identifiants connus, lus dans la bibliothèque (E('id', ...) et une ligne = ['id', 'muscle', ...]).
const lire = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const IDS = [
  ...lire('lib/menus/muscuExercises.js').matchAll(/\bE\('([a-z0-9-]+)'/g),
  ...lire('lib/menus/muscuBiblio.js').matchAll(/^ {2}\['([a-z0-9-]+)'/gm),
  ...lire('lib/menus/muscuCardio.js').matchAll(/^ {2}\['([a-z0-9-]+)'/gm),
].map((m) => m[1]);

const stop = (msg) => {
  console.error(msg);
  process.exit(1);
};
const frameName = (n) => `f${String(n).padStart(2, '0')}.webp`;

/** Une série : { version, counts } ; s'arrête si un exercice manque ou si une image est vide. */
function serie(perso) {
  const dir = path.join(SERIES, DOSSIERS[perso]);
  const h = crypto.createHash('sha256');
  const counts = {};
  const manque = [];
  let total = 0;
  for (const id of [...new Set(IDS)].sort()) {
    if (PROCHE[id]) continue;
    const d = path.join(dir, id);
    const files = fs.existsSync(d) ? fs.readdirSync(d) : [];
    const n = files.filter((f) => /^f\d+\.webp$/.test(f)).length;
    const noms = ['affiche.webp', ...Array.from({ length: n }, (_, i) => frameName(i + 1))];
    if (!n || noms.some((f) => !files.includes(f) || !fs.statSync(path.join(d, f)).size)) {
      manque.push(id);
      continue;
    }
    counts[id] = n;
    for (const f of noms) {
      const buf = fs.readFileSync(path.join(d, f));
      h.update(`${id}/${f}`).update('\0').update(buf);
      total += buf.length;
    }
  }
  if (manque.length) stop(`${DOSSIERS[perso]} : ${manque.length} exercice(s) sans images : ${manque.join(' ')}`);
  const version = h.digest('hex').slice(0, 10);
  const envoi = path.join(SERIES, 'envoi', `v${version}`);
  for (const id of Object.keys(counts)) {
    fs.mkdirSync(path.join(envoi, id), { recursive: true });
    for (const f of ['affiche.webp', ...Array.from({ length: counts[id] }, (_, i) => frameName(i + 1))]) {
      const to = path.join(envoi, id, f);
      if (!fs.existsSync(to)) fs.linkSync(path.join(dir, id, f), to);
    }
  }
  console.log(`${DOSSIERS[perso]} : ${Object.keys(counts).length} animations, ${(total / 1048576).toFixed(1)} Mo, v${version}`);
  return { version, counts };
}

if (!SERIES) stop('usage : node scripts/gen-muscu-anim.js <dossier des séries>');
const f = serie('f');
const m = serie('m');
const ids = Object.keys(f.counts);
const ecart = ids.filter((id) => f.counts[id] !== m.counts[id]);
if (ecart.length) stop(`nombre d'images différent entre femme et homme : ${ecart.join(' ')}`);
for (const [de, vers] of Object.entries(PROCHE))
  if (!f.counts[vers]) stop(`mouvement proche sans animation : ${de} -> ${vers}`);

// Sons : décompte 1..20, phrases, musique.
const counts = [];
const phrases = [];
let music = false;
for (const nom of fs.readdirSync(DEST_AUDIO).filter((x) => x.endsWith('.m4a'))) {
  const base = nom.replace(/\.m4a$/, '');
  if (/^\d+$/.test(base)) counts.push(Number(base));
  else if (base === 'music-loop') music = true;
  else if (/^[a-z_]+$/.test(base)) phrases.push(base);
}
counts.sort((a, b) => a - b);
phrases.sort();

const q = (s) => `'${s}'`;
const parNombre = {};
for (const id of ids) (parNombre[f.counts[id]] ||= []).push(id);
const lines = [
  '// Fichier généré par scripts/gen-muscu-anim.js, ne pas modifier à la main.',
  '// Animations 3D des exercices (une répétition en boucle), en deux séries : femme (f) et homme (m). Affiche et',
  '// images en ligne (webp, adresse versionnée par série). Sons du lecteur de séance.',
  '/* eslint-disable */',
  '',
  `export const VERSIONS = { f: ${q(f.version)}, m: ${q(m.version)} };`,
  `export const ANIM_ROOT = ${q(ANIM_ROOT)};`,
  '/** Série montrée sans choix ni sexe connu. */',
  "export const PERSO_DEFAUT = 'f';",
  '',
  "// Nombre d'images de la boucle -> exercices.",
  'const PAR_NOMBRE = {',
];
for (const n of Object.keys(parNombre)) {
  lines.push(`  ${n}: [`);
  for (const id of parNombre[n]) lines.push(`    ${q(id)},`);
  lines.push('  ],');
}
lines.push('};', '');
lines.push('// Exercice sans animation propre : celle du mouvement le plus proche (même geste, autre aide).');
lines.push('const PROCHE = {');
for (const [de, vers] of Object.entries(PROCHE)) lines.push(`  ${q(de)}: ${q(vers)},`);
lines.push('};', '');
lines.push(`const adresse = (perso, id, nom) => \`\${ANIM_ROOT}/v\${VERSIONS[perso]}/\${id}/\${nom}.webp\`;

const serie = (perso) => {
  const out = new Map();
  for (const n of Object.keys(PAR_NOMBRE))
    for (const id of PAR_NOMBRE[n])
      out.set(id, {
        id,
        perso,
        poster: { uri: adresse(perso, id, 'affiche') },
        count: Number(n),
        fps: id.startsWith('yoga-') ? ${FPS_YOGA} : ${FPS},
      });
  return out;
};
const ANIMS = { f: serie('f'), m: serie('m') };

/** Personnage montré : le choix de la fiche, sinon le sexe, sinon PERSO_DEFAUT. */
export const persoDe = (fiche) =>
  (fiche && (ANIMS[fiche.animPerso] ? fiche.animPerso : ANIMS[fiche.sex] ? fiche.sex : null)) || PERSO_DEFAUT;

/** Animation d'un exercice pour un personnage ('f' ou 'm') : { id, perso, poster, count, fps } ou null. */
export const animFor = (exId, perso = PERSO_DEFAUT) => {
  const s = ANIMS[perso] || ANIMS[PERSO_DEFAUT];
  const proche = Object.prototype.hasOwnProperty.call(PROCHE, exId) ? PROCHE[exId] : null;
  return s.get(exId) || (proche && s.get(proche)) || null;
};
/** Vrai quand l'exercice a son animation. */
export const hasAnim = (exId) => !!animFor(exId);
export const ANIM_IDS = [...ANIMS.f.keys()];

/** Adresse en ligne de l'image i (0 = première) de la boucle, ou null (exercice ou index inconnu). */
export function frameUri(exId, i, perso = PERSO_DEFAUT) {
  const a = animFor(exId, perso);
  if (!a || !Number.isInteger(i) || i < 0 || i >= a.count) return null;
  return adresse(a.perso, a.id, \`f\${String(i + 1).padStart(2, '0')}\`);
}
`);
lines.push('/** Sons du lecteur : décompte des répétitions, phrases, musique de fond. */');
lines.push('export const AUDIO = {');
lines.push('  count: {');
for (const n of counts) lines.push(`    ${n}: require('../../assets/muscu/audio/${n}.m4a'),`);
lines.push('  },');
lines.push('  phrase: {');
for (const p of phrases) lines.push(`    ${p}: require('../../assets/muscu/audio/${p}.m4a'),`);
lines.push('  },');
lines.push(`  music: ${music ? "require('../../assets/muscu/audio/music-loop.m4a')" : 'null'},`);
// Bips de rythme (scripts/gen-bips-muscu.py) : hors du dossier source, toujours réécrits ici.
lines.push(
  '  // Repères rythmiques en bips « sport » (demande du 16/12, mêmes dans toutes les langues) : bip aigu au départ',
  "  // de l'aller (début de répétition, « tac »), bip grave au départ du retour (mi-répétition, « tic »), triple bip",
  '  // aigu à la fin de la dernière répétition (« fin »). Fabriqués par scripts/gen-bips-muscu.py.',
  '  beat: {',
  "    tic: require('../../assets/sounds/muscu/bip_descente.m4a'),",
  "    tac: require('../../assets/sounds/muscu/bip_montee.m4a'),",
  "    fin: require('../../assets/sounds/muscu/bip_fin.m4a'),",
  '  },'
);
lines.push('};', '');

fs.writeFileSync(OUT, lines.join('\n'));
console.log(`${ids.length} animations par série, ${counts.length} nombres, ${phrases.length} phrases, musique ${music ? 'oui' : 'non'}`);
