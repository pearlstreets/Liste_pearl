// Chaque message de refus ou d'annulation utilisé par le code a un texte dans les 13 langues.
const fs = require('fs');
const path = require('path');

const RACINE = path.join(__dirname, '..');
const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
const DOSSIERS = ['lib', 'components', 'screens', 'services', 'contexts', 'hooks'];

const fichiers = (dossier) =>
  !fs.existsSync(dossier)
    ? []
    : fs.readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dossier, e.name);
        if (e.isDirectory()) return fichiers(p);
        return p.endsWith('.js') ? [p] : [];
      });

const cles = [
  ...new Set(
    DOSSIERS.flatMap((d) => fichiers(path.join(RACINE, d))).flatMap((f) =>
      [...fs.readFileSync(f, 'utf8').matchAll(/['"`]((?:refus|cancel)\.[A-Za-z0-9_]+)['"`]/g)].map((m) => m[1])
    )
  ),
].sort();

const lire = (objet, cle) => cle.split('.').reduce((o, k) => (o == null ? undefined : o[k]), objet);

test('le code utilise bien des messages de refus et d’annulation', () => {
  expect(cles.length).toBeGreaterThan(20);
});

test.each(LANGUES)('%s : aucun message de refus ou d’annulation sans texte', (langue) => {
  const textes = JSON.parse(fs.readFileSync(path.join(RACINE, 'locales', `${langue}.json`), 'utf8'));
  const absents = cles.filter((c) => {
    const v = lire(textes, c) ?? lire(textes, `${c}_other`);
    return typeof v !== 'string' || !v.trim();
  });
  expect(absents).toEqual([]);
});
