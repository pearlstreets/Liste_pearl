// Fichier genere par scripts/menus-gen/build-monde.js : ne pas modifier a la main.
/* eslint-disable global-require */
const NB_BLOCS = 2;
function hdr(k) {
  switch (k) {
    case 0:
      return require('./hdr-0');
    case 1:
      return require('./hdr-1');
    default:
      return null;
  }
}
function lines(k) {
  switch (k) {
    case 0:
      return require('./lines-0');
    case 1:
      return require('./lines-1');
    default:
      return null;
  }
}
function timers(k) {
  switch (k) {
    case 0:
      return require('./minuteurs-0');
    case 1:
      return require('./minuteurs-1');
    default:
      return null;
  }
}
function titles(lang, k) {
  switch (lang) {
    case 'fr':
      switch (k) {
        case 0:
          return require('./titres-fr-0');
        case 1:
          return require('./titres-fr-1');
        default:
          return null;
      }
    case 'en':
      switch (k) {
        case 0:
          return require('./titres-en-0');
        case 1:
          return require('./titres-en-1');
        default:
          return null;
      }
    default:
      return null;
  }
}
module.exports = { LANGS: ['fr', 'en'], NB_BLOCS, hdr, lines, timers, titles };
