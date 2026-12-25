// Fichier genere par scripts/menus-gen/build-monde.js : ne pas modifier a la main.
/* eslint-disable global-require */
const NB_BLOCS = 3;
function hdr(k) {
  switch (k) {
    case 0:
      return require('./hdr-0');
    case 1:
      return require('./hdr-1');
    case 2:
      return require('./hdr-2');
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
    case 2:
      return require('./lines-2');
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
    case 2:
      return require('./minuteurs-2');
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
        case 2:
          return require('./titres-fr-2');
        default:
          return null;
      }
    case 'en':
      switch (k) {
        case 0:
          return require('./titres-en-0');
        case 1:
          return require('./titres-en-1');
        case 2:
          return require('./titres-en-2');
        default:
          return null;
      }
    default:
      return null;
  }
}
module.exports = { LANGS: ['fr', 'en'], NB_BLOCS, hdr, lines, timers, titles };
