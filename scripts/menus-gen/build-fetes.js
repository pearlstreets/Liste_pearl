/* global __dirname */
// Écrit lib/menus/fetesDonnees.js : les recettes de chaque fête, rangées par moment du repas.
// Sources : scripts/menus-gen/sources/fetes/*.json, { "<pays/id> ou <id maison>": { fetes: [...], role } }.
// Usage : node scripts/menus-gen/build-fetes.js (après build-monde.js, qui attribue les numéros w-…).
const fs = require('fs');
const path = require('path');

const RACINE = path.join(__dirname, '..', '..');
const SOURCES = path.join(__dirname, 'sources', 'fetes');
const SORTIE = path.join(RACINE, 'lib', 'menus', 'fetesDonnees.js');
const registre = require('./monde/registry.json');
const maison = require('../../data/menus/recipes.json');
const ORDRE_ROLES = [
  'petit-dejeuner',
  'aperitif',
  'entree',
  'plat',
  'accompagnement',
  'dessert',
  'boisson',
];

const idsMaison = new Set(
  (Array.isArray(maison) ? maison : Object.values(maison)).map((r) => r.id)
);
const manquants = [];
const idDe = (cle) => {
  if (!cle.includes('/')) return idsMaison.has(cle) ? cle : null;
  return cle in registre ? `w-${registre[cle].toString(36)}` : null;
};

// Plats emblématiques, dans l'ordre : ils ouvrent leur rubrique, donc le premier repas complet proposé.
const EN_TETE = {
  noel: `fr/toasts-foie-gras-chutney-figues-pain-epices fr/blinis-saumon-fume-creme-ciboulette
    fr/gougeres-bourguignonnes-comte foie-gras-mi-cuit-maison fr/huitres-sauce-mignonnette-echalote
    fr/coquilles-saint-jacques-gratinees-normande fr/dinde-de-noel-farcie-aux-marrons
    fr/chapon-roti-farci-champignons fr/oie-de-noel-rotie-aux-pommes buche-de-noel-chocolat
    fr/buche-roulee-creme-marrons fr/buche-glacee-vanille-framboise`,
  'nouvel-an': `fr/blinis-saumon-fume-creme-ciboulette fr/toasts-foie-gras-chutney-figues-pain-epices
    fr/huitres-gratinees-au-champagne fr/foie-gras-poele-pommes-caramelisees
    fr/homard-thermidor fr/saint-jacques-poelees-fondue-poireaux-sante
    fr/paris-brest-creme-mousseline-praline-noisette fr/omelette-norvegienne-glace-vanille-meringue-doree`,
  paques: `fr/asperges-sauce-hollandaise fr/gigot-agneau-flageolets-ail-thym-sante
    fr/nid-de-paques-gateau-chocolat fr/agneau-pascal-alsacien-lammele`,
  carnaval: 'fr/bugnes-lyonnaises-fleur-oranger fr/beignets-carnaval-confiture',
  anniversaire: `fr/gateau-anniversaire-chocolat-ganache
    fr/fraisier-genoise-creme-mousseline-vanille`,
};
const enTete = (fete) =>
  (EN_TETE[fete] || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((c) => [c, idDe(c)]);

const parFete = {};
for (const f of fs
  .readdirSync(SOURCES)
  .filter((x) => x.endsWith('.json'))
  .sort()) {
  const lot = JSON.parse(fs.readFileSync(path.join(SOURCES, f), 'utf8'));
  for (const [cle, { fetes, role }] of Object.entries(lot)) {
    if (!ORDRE_ROLES.includes(role)) throw new Error(`${f} ${cle} : moment inconnu « ${role} »`);
    const id = idDe(cle);
    if (!id) {
      manquants.push(`${f} ${cle}`);
      continue;
    }
    for (const fete of fetes) {
      const roles = (parFete[fete] = parFete[fete] || {});
      // Une recette ne paraît qu'une fois par fête.
      if (!Object.values(roles).some((l) => l.includes(id)))
        (roles[role] = roles[role] || []).push(id);
    }
  }
}
for (const [fete, roles] of Object.entries(parFete)) {
  const tete = enTete(fete);
  for (const [c, id] of tete)
    if (!id || !Object.values(roles).some((l) => l.includes(id)))
      manquants.push(`EN_TETE ${fete} ${c}`);
  const rang = new Map(tete.map(([, id], i) => [id, i]));
  const place = (id) => (rang.has(id) ? rang.get(id) : Infinity);
  for (const role of Object.keys(roles))
    roles[role].sort((x, y) => (place(x) === place(y) ? 0 : place(x) - place(y)));
}
if (manquants.length) {
  console.error(`Recettes introuvables (${manquants.length}) :\n${manquants.join('\n')}`);
  process.exit(1);
}
const cle = (k) => (/^[a-z]+$/.test(k) ? k : `'${k}'`);
let js =
  '// Généré par scripts/menus-gen/build-fetes.js : ne pas modifier à la main.\nexport default {\n';
for (const fete of Object.keys(parFete).sort()) {
  js += `  ${cle(fete)}: {\n`;
  for (const role of ORDRE_ROLES)
    if (parFete[fete][role])
      js += `    ${cle(role)}: '${parFete[fete][role].join(' ')}'.split(' '),\n`;
  js += '  },\n';
}
fs.writeFileSync(SORTIE, `${js}};\n`);
console.log(
  Object.entries(parFete)
    .map(
      ([k, r]) =>
        `${k} ${Object.entries(r)
          .map(([a, l]) => `${a}:${l.length}`)
          .join(' ')}`
    )
    .join('\n')
);
