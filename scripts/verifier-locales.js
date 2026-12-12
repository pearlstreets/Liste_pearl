#!/usr/bin/env node
// Contrôle des traductions : toute clé présente dans locales/fr.json (langue de
// référence) doit exister dans les 12 autres locales. Échoue (code 1) sinon.
// Usage : node scripts/verifier-locales.js
/* global __dirname */
const fs = require('fs');
const path = require('path');

const DOSSIER = path.join(__dirname, '..', 'locales');
const REFERENCE = 'fr';
const LOCALES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];

// Aplati un objet de traduction en liste de chemins « a.b.c » (feuilles seulement).
function clesFeuilles(objet, prefixe = '') {
  const cles = [];
  Object.keys(objet || {}).forEach((cle) => {
    const valeur = objet[cle];
    const chemin = prefixe ? `${prefixe}.${cle}` : cle;
    if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
      cles.push(...clesFeuilles(valeur, chemin));
    } else {
      cles.push(chemin);
    }
  });
  return cles;
}

// Rend { locale: [clés de la référence absentes] } pour les dictionnaires donnés.
function clesManquantes(dictionnaires, reference = REFERENCE) {
  const attendues = clesFeuilles(dictionnaires[reference]);
  const resultat = {};
  Object.keys(dictionnaires).forEach((locale) => {
    if (locale === reference) return;
    const presentes = new Set(clesFeuilles(dictionnaires[locale]));
    resultat[locale] = attendues.filter((cle) => !presentes.has(cle));
  });
  return resultat;
}

function chargerLocales(dossier = DOSSIER) {
  const dictionnaires = {};
  LOCALES.forEach((locale) => {
    dictionnaires[locale] = JSON.parse(
      fs.readFileSync(path.join(dossier, `${locale}.json`), 'utf8')
    );
  });
  return dictionnaires;
}

function verifier(dossier = DOSSIER) {
  const manquantes = clesManquantes(chargerLocales(dossier));
  const total = Object.values(manquantes).reduce((somme, liste) => somme + liste.length, 0);
  return { ok: total === 0, total, manquantes };
}

if (require.main === module) {
  const { ok, total, manquantes } = verifier();
  if (ok) {
    console.log('Locales complètes : aucune clé de fr.json ne manque.');
    process.exit(0);
  }
  Object.entries(manquantes).forEach(([locale, liste]) => {
    if (!liste.length) return;
    console.error(`${locale} : ${liste.length} clé(s) manquante(s)`);
    liste.forEach((cle) => console.error(`  ${cle}`));
  });
  console.error(`Total : ${total} clé(s) manquante(s).`);
  process.exit(1);
}

module.exports = { clesFeuilles, clesManquantes, chargerLocales, verifier, LOCALES };
