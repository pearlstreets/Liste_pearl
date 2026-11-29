// Liste les doublons probables : titres fr proches entre lots, et avec recipes.json.
'use strict';
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '../..');
const LOTS = path.join(__dirname, 'lots');
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, ' ')
  .split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['aux', 'les', 'des', 'facon', 'avec', 'sauce', 'maison', 'style', 'une'].includes(w));
const ent = [];
const fr = JSON.parse(fs.readFileSync(path.join(R, 'data/menus/i18n/fr.json'), 'utf8')).recipes;
for (const [id, v] of Object.entries(fr)) ent.push({ src: 'base', id, t: v.title });
for (const d of fs.readdirSync(LOTS)) for (const f of fs.readdirSync(path.join(LOTS, d))) if (/^recettes-/.test(f))
  for (const x of require(path.join(LOTS, d, f))) ent.push({ src: d, id: x.id, t: x.t.fr[0] });
const mots = ent.map((e) => new Set(norm(e.t)));
const out = [];
for (let i = 0; i < ent.length; i++) for (let j = i + 1; j < ent.length; j++) {
  if (ent[i].src === 'base' && ent[j].src === 'base') continue;
  const a = mots[i], b = mots[j]; if (!a.size || !b.size) continue;
  const tete = [...a][0] === [...b][0];
  let c = 0; for (const w of a) if (b.has(w)) c++;
  const sim = c / Math.min(a.size, b.size);
  if ((tete && c >= 1 && sim >= 0.5) || sim >= 0.8) out.push(`${ent[i].src}/${ent[i].id} « ${ent[i].t} »  ~  ${ent[j].src}/${ent[j].id} « ${ent[j].t} »`);
}
console.log(out.join('\n')); console.error(out.length + ' paires');
