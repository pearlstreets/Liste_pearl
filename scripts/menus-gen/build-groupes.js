#!/usr/bin/env node
// Groupes de l'écran Découvrir : écrit data/menus/groupes.js (un caractère base64 par case du catalogue généré et du
// segment monde, un par recette écrite à la main, dans l'ordre de recipes.json), calculé par groupes.js. Déterministe, rapide (2 à 3 s).
//
// Usage : node scripts/menus-gen/build-groupes.js [--check] [--fixture]
//   --check    recalcule et compare avec le fichier du dépôt (code 1 s'il diffère), n'écrit rien
//   --fixture  jeux de test (data/menus/gen-fixture, monde-fixture) : écrit data/menus/groupes-fixture.js
// Relancé par build-monde.js après chaque écriture du segment monde ; à relancer après build-menus.js.
'use strict';

const fs = require('fs');
const path = require('path');
const { GROUPES, groupeDe } = require('./groupes');

const ALPHA64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Empreinte (FNV-1a 32 bits) des colonnes course et sub : la même est recalculée par lib/menus/groups.js pour
// reconnaître des groupes calculés sur d'autres données (le repli d'après course et sub prend alors le relais).
function empreinte(courses, subs) {
  let h = 0x811c9dc5;
  for (let i = 0; i < courses.length; i++) {
    h ^= courses[i] * 64 + subs[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// Empreinte des identifiants des recettes écrites, dans l'ordre de recipes.json (même calcul dans lib/menus/groups.js).
function empreinteIds(ids) {
  let h = 0x811c9dc5;
  for (const id of ids)
    for (let i = 0; i <= id.length; i++) {
      h ^= i < id.length ? id.charCodeAt(i) : 10;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  return h >>> 0;
}

function lireCol(s, w, n) {
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let k = 0; k < w; k++) v = v * 64 + ALPHA64.indexOf(s[i * w + k]);
    out[i] = v;
  }
  return out;
}

function segment(rows, infos, monde) {
  // rows : [{ course, sub, titre, cles, retiree }]
  let s = '';
  for (const r of rows) {
    const g = r.retiree ? 0 : GROUPES.indexOf(groupeDe({ ...r, monde }, infos));
    if (g < 0) throw new Error(`groupe inconnu pour ${r.titre}`);
    s += ALPHA64[g];
  }
  return s;
}

function construire(racine, fixture) {
  const DATA = path.join(racine, 'data', 'menus');
  const GEN = path.join(DATA, fixture ? 'gen-fixture' : 'gen');
  const MONDE = path.join(DATA, fixture ? 'monde-fixture' : 'monde');
  const infos = JSON.parse(fs.readFileSync(path.join(DATA, 'ingredients.json'), 'utf8'));
  const req = (f) => {
    delete require.cache[require.resolve(f)];
    return require(f);
  };

  // segment généré
  const gm = req(path.join(GEN, 'meta.js'));
  const gh = req(path.join(GEN, 'hdr.js'));
  const W = Object.fromEntries(gm.FIELDS);
  const col = (h, name, n) => lireCol(h[name], W[name], n);
  const N = gm.N;
  let titres = [];
  for (let k = 0; k < Math.ceil(N / gm.SHARD); k++)
    titres = titres.concat(String(req(path.join(GEN, 'lang', `fr-titles-${k}.js`))).split('\n'));
  const ING = gm.ING_KEYS.split('\n');
  const gc = col(gh, 'course', N);
  const gs = col(gh, 'sub', N);
  const gf = col(gh, 'flags', N);
  const g1 = col(gh, 'main1', N);
  const g2 = col(gh, 'main2', N);
  const rowsGen = [];
  for (let i = 0; i < N; i++)
    rowsGen.push({
      course: gm.COURSES[gc[i]],
      sub: gm.SUBS[gs[i]],
      titre: titres[i],
      cles: [g1[i], g2[i]].filter((x) => x > 0).map((x) => ING[x - 1]),
      retiree: (gf[i] & 4) !== 0,
    });

  // segment monde (facultatif)
  let rowsMonde = [];
  let mc = [];
  let ms = [];
  const mMeta = path.join(MONDE, 'meta.js');
  if (fs.existsSync(mMeta)) {
    const mm = req(mMeta);
    const MW = Object.fromEntries(mm.FIELDS);
    const MI = mm.ING_KEYS.split('\n');
    for (let k = 0; k < Math.ceil(mm.N / mm.SHARD); k++) {
      const h = req(path.join(MONDE, `hdr-${k}.js`));
      const t = String(req(path.join(MONDE, `titres-fr-${k}.js`))).split('\n');
      const n = Math.min(mm.SHARD, mm.N - k * mm.SHARD);
      const rd = (name) => lireCol(h[name], MW[name], n);
      const c = rd('course');
      const s = rd('sub');
      const f = rd('flags');
      const m1 = rd('main1');
      const m2 = rd('main2');
      for (let i = 0; i < n; i++) {
        mc.push(c[i]);
        ms.push(s[i]);
        rowsMonde.push({
          course: mm.COURSES[c[i]],
          sub: mm.SUBS[s[i]],
          titre: t[i],
          cles: [m1[i], m2[i]].filter((x) => x > 0).map((x) => MI[x - 1]),
          retiree: (f[i] & 4) !== 0,
        });
      }
    }
  }

  // recettes écrites à la main (data/menus/recipes.json, titres de i18n/fr.json)
  let ecrites = '';
  let ecritesCle = 0;
  if (!fixture) {
    const rec = JSON.parse(fs.readFileSync(path.join(DATA, 'recipes.json'), 'utf8'));
    const fr = JSON.parse(fs.readFileSync(path.join(DATA, 'i18n', 'fr.json'), 'utf8')).recipes || {};
    for (const r of rec) {
      const g = groupeDe(
        {
          course: r.course,
          sub: r.sub || (r.side ? 'accompagnements' : ''),
          titre: (fr[r.id] || {}).title || r.id.replace(/-/g, ' '),
          cles: (r.ingredients || []).map((x) => x.key),
          side: r.side === true,
        },
        infos
      );
      ecrites += ALPHA64[GROUPES.indexOf(g)];
    }
    ecritesCle = empreinteIds(rec.map((r) => r.id));
  }

  const gen = segment(rowsGen, infos, false);
  const monde = segment(rowsMonde, infos, true);
  const comptes = GROUPES.map(() => 0);
  const compter = (s, rows) => {
    for (let i = 0; i < s.length; i++) if (!rows[i].retiree) comptes[ALPHA64.indexOf(s[i])]++;
  };
  compter(gen, rowsGen);
  compter(monde, rowsMonde);
  for (const v of ecrites) comptes[ALPHA64.indexOf(v)]++;
  return {
    GROUPES,
    COMPTES: comptes,
    GEN_N: N,
    GEN_CLE: empreinte(gc, gs),
    MONDE_N: rowsMonde.length,
    MONDE_CLE: empreinte(mc, ms),
    gen,
    monde,
    ECRITES_CLE: ecritesCle,
    ecrites,
  };
}

function texte(v) {
  return `// Fichier genere par scripts/menus-gen/build-groupes.js : ne pas modifier a la main.\nmodule.exports = ${JSON.stringify(v)};\n`;
}

function main(argv) {
  const racine = path.resolve(__dirname, '..', '..');
  const fixture = argv.includes('--fixture');
  const fichier = path.join(racine, 'data', 'menus', fixture ? 'groupes-fixture.js' : 'groupes.js');
  const v = construire(racine, fixture);
  const t = texte(v);
  const resume = GROUPES.map((g, i) => `${g} ${v.COMPTES[i]}`).join(', ');
  if (argv.includes('--check')) {
    const avant = fs.existsSync(fichier) ? fs.readFileSync(fichier, 'utf8') : '';
    if (avant !== t) {
      console.error(`${path.relative(racine, fichier)} a regenerer (node scripts/menus-gen/build-groupes.js${fixture ? ' --fixture' : ''})`);
      return 1;
    }
    console.log(`${path.relative(racine, fichier)} a jour : ${resume}`);
    return 0;
  }
  fs.writeFileSync(fichier, t);
  console.log(`Ecrit ${path.relative(racine, fichier)} (${Buffer.byteLength(t)} octets) : ${resume}`);
  return 0;
}

module.exports = { construire, empreinte, empreinteIds, main };

if (require.main === module) process.exit(main(process.argv.slice(2)));
