// Retire des recettes (doublons) des lots : node retirer.js <id> [<id>…]
'use strict';
const fs = require('fs'), path = require('path');
const ids = new Set(process.argv.slice(2));
const LOTS = path.join(__dirname, 'lots');
for (const d of fs.readdirSync(LOTS)) for (const f of fs.readdirSync(path.join(LOTS, d))) {
  if (!/^recettes-/.test(f)) continue;
  const p = path.join(LOTS, d, f); const arr = require(p);
  const reste = arr.filter((x) => !ids.has(x.id));
  if (reste.length === arr.length) continue;
  if (!reste.length) fs.unlinkSync(p);
  else fs.writeFileSync(p, 'module.exports = ' + JSON.stringify(reste, null, 2) + ';\n');
  console.log(`${d}/${f} : ${arr.length - reste.length} retirée(s)`);
}
