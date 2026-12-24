#!/usr/bin/env node
// Animations 3D des exercices (rendues sur le Mac) : seul le poster de chaque exercice part dans le paquet de
// l'application (assets/muscu/anim/<id>/poster.webp, léger) ; les images de la boucle sont converties en webp
// dans un dossier d'envoi versionné, à mettre en ligne avec scripts/muscu-anim-envoi.sh :
//   <ENVOI>/v<VERSION>/<id>/fNN.webp  ->  <ANIM_ROOT>/v<VERSION>/<id>/fNN.webp
// VERSION = court hachage du contenu envoyé : un nouvel envoi n'écrase jamais l'ancien, le cache reste juste.
// Copie aussi les sons du lecteur dans assets/muscu/audio/, puis écrit lib/menus/muscuAnim.js (require()
// statiques : Metro n'embarque que les fichiers cités en toutes lettres). À relancer quand de nouveaux
// dossiers arrivent :
//   node scripts/gen-muscu-anim.js [dossierSource] [dossierEnvoi]
// Conversion : cwebp (brew install webp).
/* global __dirname */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = process.argv[2] || '/Users/remsko/Builds/muscu3d/app-assets';
const ENVOI = process.argv[3] || '/Users/remsko/Builds/muscu3d/envoi';
const DEST_ANIM = path.join(ROOT, 'assets/muscu/anim');
const DEST_AUDIO = path.join(ROOT, 'assets/muscu/audio');
const OUT = path.join(ROOT, 'lib/menus/muscuAnim.js');
const ANIM_ROOT = 'https://d24hrna6wu3lb7.cloudfront.net/uploads/list-muscu/anim';
const FPS = 10;
// Yoga : posture tenue, boucle de 4 s au rythme d'une respiration calme.
const FPS_YOGA = 6;
// Réglages webp : images de la boucle nettes (640 x 360), poster ramené à 640 x 360 et plus compressé.
const Q_FRAME = 90;
const Q_POSTER = 80;
const POSTER_W = 640;
const POSTER_H = 360;
const MAX_POSTER = 25 * 1024;

// Dossier source dont le nom diffère de l'identifiant de l'exercice.
const ALIAS = { 'squat-goblet': 'goblet-squat' };
const SKIP = new Set(['audio', 'hero']);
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
};

// Identifiants connus, lus dans la bibliothèque (E('id', ...)).
const lib = fs.readFileSync(path.join(ROOT, 'lib/menus/muscuExercises.js'), 'utf8');
// Bibliothèque étendue : une ligne = ['id', 'muscle', ...].
const biblio = fs.readFileSync(path.join(ROOT, 'lib/menus/muscuBiblio.js'), 'utf8');
const IDS = new Set(
  [...lib.matchAll(/\bE\('([a-z0-9-]+)'/g), ...biblio.matchAll(/^ {2}\['([a-z0-9-]+)'/gm)].map((m) => m[1])
);

const frameName = (n) => `f${String(n).padStart(2, '0')}.webp`;

function findCwebp() {
  for (const c of ['/opt/homebrew/bin/cwebp', '/usr/local/bin/cwebp'])
    if (fs.existsSync(c)) return c;
  try {
    return execFileSync('which', ['cwebp'], { encoding: 'utf8' }).trim();
  } catch {
    console.error('cwebp introuvable : brew install webp');
    process.exit(1);
  }
  return null;
}
const CWEBP = findCwebp();

const cwebp = (from, to, args) =>
  new Promise((resolve, reject) => {
    execFile(CWEBP, ['-quiet', '-m', '6', ...args, from, '-o', to], (err) =>
      err ? reject(new Error(`cwebp ${from} : ${err.message}`)) : resolve()
    );
  });

async function pool(jobs, limit) {
  let next = 0;
  const run = async () => {
    while (next < jobs.length) await jobs[next++]();
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, run));
}

function copyDir(from, to, files) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of files) fs.copyFileSync(path.join(from, f), path.join(to, f));
}

async function main() {
  const anims = [];
  const jobs = [];
  const tmp = path.join(ENVOI, `.en-cours-${process.pid}`);
  fs.rmSync(tmp, { recursive: true, force: true });

  if (fs.existsSync(SRC)) {
    for (const dir of fs.readdirSync(SRC).sort()) {
      const from = path.join(SRC, dir);
      if (SKIP.has(dir) || !fs.statSync(from).isDirectory()) continue;
      const id = ALIAS[dir] || dir;
      if (!IDS.has(id)) {
        console.warn(`ignoré : ${dir} (aucun exercice « ${id} »)`);
        continue;
      }
      const frames = fs
        .readdirSync(from)
        .filter((f) => /^f\d+\.jpg$/.test(f))
        .sort();
      if (!frames.length || !fs.existsSync(path.join(from, 'poster.jpg'))) {
        console.warn(`ignoré : ${dir} (images ou poster.jpg manquants)`);
        continue;
      }
      // Paquet : le poster webp seul (les anciennes images jpg sont retirées).
      const to = path.join(DEST_ANIM, id);
      fs.rmSync(to, { recursive: true, force: true });
      fs.mkdirSync(to, { recursive: true });
      jobs.push(() =>
        cwebp(path.join(from, 'poster.jpg'), path.join(to, 'poster.webp'), [
          '-q',
          String(Q_POSTER),
          '-resize',
          String(POSTER_W),
          String(POSTER_H),
        ])
      );
      // Envoi : la boucle d'images en webp.
      const up = path.join(tmp, id);
      fs.mkdirSync(up, { recursive: true });
      frames.forEach((f, i) =>
        jobs.push(() =>
          cwebp(path.join(from, f), path.join(up, frameName(i + 1)), ['-q', String(Q_FRAME)])
        )
      );
      anims.push({ id, count: frames.length });
    }
  }

  await pool(jobs, Math.max(2, os.cpus().length));

  // VERSION : hachage des fichiers envoyés (chemin + contenu), 10 caractères.
  const h = crypto.createHash('sha256');
  let total = 0;
  let nFiles = 0;
  for (const { id, count } of anims) {
    for (let i = 1; i <= count; i++) {
      const rel = `${id}/${frameName(i)}`;
      const buf = fs.readFileSync(path.join(tmp, rel));
      h.update(rel).update('\0').update(buf);
      total += buf.length;
      nFiles++;
    }
  }
  const VERSION = h.digest('hex').slice(0, 10);
  const dest = path.join(ENVOI, `v${VERSION}`);
  if (anims.length) {
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(tmp, dest);
  } else fs.rmSync(tmp, { recursive: true, force: true });

  const lourds = anims
    .map(({ id }) => [id, fs.statSync(path.join(DEST_ANIM, id, 'poster.webp')).size])
    .filter(([, n]) => n > MAX_POSTER);
  for (const [id, n] of lourds) console.warn(`poster lourd : ${id} (${Math.round(n / 1024)} Ko)`);

  // Sons : décompte 1..20, phrases, musique.
  const audioSrc = path.join(SRC, 'audio');
  const counts = [];
  const phrases = [];
  let music = false;
  if (fs.existsSync(audioSrc)) {
    const files = fs.readdirSync(audioSrc).filter((f) => f.endsWith('.m4a'));
    copyDir(audioSrc, DEST_AUDIO, files);
    // Licences complétées à la main dans le dépôt : jamais écrasées.
    const licSrc = path.join(audioSrc, 'LICENCES.txt');
    const licDest = path.join(DEST_AUDIO, 'LICENCES.txt');
    if (fs.existsSync(licSrc) && !fs.existsSync(licDest)) fs.copyFileSync(licSrc, licDest);
    for (const f of files) {
      const base = f.replace(/\.m4a$/, '');
      if (/^\d+$/.test(base)) counts.push(Number(base));
      else if (base === 'music-loop') music = true;
      else if (/^[a-z_]+$/.test(base)) phrases.push(base);
    }
    counts.sort((a, b) => a - b);
    phrases.sort();
  }

  const q = (s) => `'${s}'`;
  const lines = [
    '// Fichier généré par scripts/gen-muscu-anim.js, ne pas modifier à la main.',
    '// Animations 3D des exercices (une répétition en boucle) : poster dans le paquet, images de la boucle en',
    '// ligne (webp, adresse versionnée par VERSION). Sons du lecteur de séance.',
    '/* eslint-disable */',
    '',
    `export const VERSION = ${q(VERSION)};`,
    `export const ANIM_ROOT = ${q(ANIM_ROOT)};`,
    '',
    'const ANIMS = {',
  ];
  for (const { id, count } of anims) {
    lines.push(`  ${q(id)}: {`);
    lines.push(`    id: ${q(id)},`);
    lines.push(`    poster: require('../../assets/muscu/anim/${id}/poster.webp'),`);
    lines.push(`    count: ${count},`);
    lines.push(`    fps: ${id.startsWith('yoga-') ? FPS_YOGA : FPS},`);
    lines.push('  },');
  }
  lines.push('};', '');
  lines.push(
    "// Exercice sans animation propre : celle du mouvement le plus proche (même geste, autre aide).",
    'const PROCHE = {'
  );
  for (const [from, to] of Object.entries(PROCHE))
    if (anims.some((a) => a.id === to) && !anims.some((a) => a.id === from))
      lines.push(`  ${q(from)}: ${q(to)},`);
  lines.push('};', '');
  lines.push("/** Animation d'un exercice : { id, poster, count, fps } ou null. */");
  lines.push(
    'const own = (id) =>',
    "  typeof id === 'string' && Object.prototype.hasOwnProperty.call(ANIMS, id) ? ANIMS[id] : null;",
    'export const animFor = (exId) =>',
    "  own(exId) || (typeof exId === 'string' && Object.prototype.hasOwnProperty.call(PROCHE, exId) ? own(PROCHE[exId]) : null);"
  );
  lines.push("/** Vrai quand l'exercice a son animation. */");
  lines.push('export const hasAnim = (exId) => !!animFor(exId);');
  lines.push('export const ANIM_IDS = Object.keys(ANIMS);', '');
  lines.push(
    "/** Adresse en ligne de l'image i (0 = première) de la boucle, ou null (exercice ou index inconnu). */"
  );
  lines.push('export function frameUri(exId, i) {');
  lines.push('  const a = animFor(exId);');
  lines.push('  if (!a || !Number.isInteger(i) || i < 0 || i >= a.count) return null;');
  lines.push(
    "  return `${ANIM_ROOT}/v${VERSION}/${a.id}/f${String(i + 1).padStart(2, '0')}.webp`;"
  );
  lines.push('}', '');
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
  console.log(
    `${anims.length} animation(s), ${nFiles} images à envoyer (${(total / 1048576).toFixed(1)} Mo) ; ` +
      `VERSION ${VERSION} ; envoi : ${dest} ; ` +
      `${counts.length} nombres, ${phrases.length} phrases, musique ${music ? 'oui' : 'non'}`
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
