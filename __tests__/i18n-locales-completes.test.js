// Le secours anglais n'est chargé qu'après le démarrage : chaque locale doit donc avoir
// toutes les clés de en.json (pluriels compris) pour ne jamais en avoir besoin.
const fs = require('fs');
const path = require('path');

const DOSSIER = path.join(__dirname, '..', 'locales');
const aplatir = (o, p = '', r = []) => {
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) aplatir(v, `${p}${k}.`, r);
    else r.push(p + k);
  }
  return r;
};
const lire = (f) => JSON.parse(fs.readFileSync(path.join(DOSSIER, f), 'utf8'));
const cles = aplatir(lire('en.json'));
const autres = fs.readdirSync(DOSSIER).filter((f) => f.endsWith('.json') && f !== 'en.json');

describe('locales complètes par rapport à en.json', () => {
  it.each(autres)('%s a toutes les clés de en.json', (f) => {
    const ici = new Set(aplatir(lire(f)));
    expect(cles.filter((k) => !ici.has(k))).toEqual([]);
  });
});
