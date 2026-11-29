#!/usr/bin/env node
// Copie les animations 3D des exercices (rendues sur le Mac) dans assets/muscu/anim/<idExercice>/ et les sons du
// lecteur dans assets/muscu/audio/, puis écrit lib/menus/muscuAnim.js : un registre en require() statiques (Metro
// n'embarque que les fichiers cités en toutes lettres). À relancer quand de nouveaux dossiers arrivent :
//   node scripts/gen-muscu-anim.js [dossierSource]
/* global __dirname */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = process.argv[2] || '/Users/remsko/Builds/muscu3d/app-assets';
const DEST_ANIM = path.join(ROOT, 'assets/muscu/anim');
const DEST_AUDIO = path.join(ROOT, 'assets/muscu/audio');
const OUT = path.join(ROOT, 'lib/menus/muscuAnim.js');
const FPS = 10;

// Dossier source dont le nom diffère de l'identifiant de l'exercice.
const ALIAS = { 'squat-goblet': 'goblet-squat' };
const SKIP = new Set(['audio']);

// Identifiants connus, lus dans la bibliothèque (E('id', ...)).
const lib = fs.readFileSync(path.join(ROOT, 'lib/menus/muscuExercises.js'), 'utf8');
const IDS = new Set([...lib.matchAll(/\bE\('([a-z0-9-]+)'/g)].map((m) => m[1]));

const frameName = (n) => `f${String(n).padStart(2, '0')}.jpg`;

function copyDir(from, to, files) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of files) fs.copyFileSync(path.join(from, f), path.join(to, f));
}

const anims = [];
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
    const names = frames.map((_, i) => frameName(i + 1));
    const to = path.join(DEST_ANIM, id);
    fs.rmSync(to, { recursive: true, force: true });
    fs.mkdirSync(to, { recursive: true });
    frames.forEach((f, i) => fs.copyFileSync(path.join(from, f), path.join(to, names[i])));
    fs.copyFileSync(path.join(from, 'poster.jpg'), path.join(to, 'poster.jpg'));
    anims.push({ id, names });
  }
}

// Sons : décompte 1..20, phrases, musique.
const audioSrc = path.join(SRC, 'audio');
const counts = [];
const phrases = [];
let music = false;
if (fs.existsSync(audioSrc)) {
  const files = fs.readdirSync(audioSrc).filter((f) => f.endsWith('.m4a'));
  copyDir(audioSrc, DEST_AUDIO, files);
  if (fs.existsSync(path.join(audioSrc, 'LICENCES.txt')))
    fs.copyFileSync(path.join(audioSrc, 'LICENCES.txt'), path.join(DEST_AUDIO, 'LICENCES.txt'));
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
  '// Animations 3D des exercices (une répétition en boucle) et sons du lecteur de séance.',
  '/* eslint-disable */',
  '',
  'const ANIMS = {',
];
for (const { id, names } of anims) {
  lines.push(`  ${q(id)}: {`);
  lines.push(`    poster: require('../../assets/muscu/anim/${id}/poster.jpg'),`);
  lines.push('    frames: [');
  for (const n of names) lines.push(`      require('../../assets/muscu/anim/${id}/${n}'),`);
  lines.push('    ],');
  lines.push(`    fps: ${FPS},`);
  lines.push('  },');
}
lines.push('};', '');
lines.push("/** Animation d'un exercice : { poster, frames, fps } ou null. */");
lines.push('export const animFor = (exId) => (exId && ANIMS[exId]) || null;');
lines.push("/** Vrai quand l'exercice a son animation. */");
lines.push('export const hasAnim = (exId) => !!animFor(exId);');
lines.push('export const ANIM_IDS = Object.keys(ANIMS);', '');
lines.push('/** Sons du lecteur : décompte des répétitions, phrases, musique de fond. */');
lines.push('export const AUDIO = {');
lines.push('  count: {');
for (const n of counts) lines.push(`    ${n}: require('../../assets/muscu/audio/${n}.m4a'),`);
lines.push('  },');
lines.push('  phrase: {');
for (const p of phrases) lines.push(`    ${p}: require('../../assets/muscu/audio/${p}.m4a'),`);
lines.push('  },');
lines.push(`  music: ${music ? "require('../../assets/muscu/audio/music-loop.m4a')" : 'null'},`);
lines.push('};', '');

fs.writeFileSync(OUT, lines.join('\n'));
console.log(
  `${anims.length} animation(s) : ${anims.map((a) => a.id).join(', ') || 'aucune'} ; ` +
    `${counts.length} nombres, ${phrases.length} phrases, musique ${music ? 'oui' : 'non'}`
);
