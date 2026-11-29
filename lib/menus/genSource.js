// Source des donnees du catalogue genere (data/menus/gen) et du segment monde (data/menus/monde). Les require sont
// statiques (Metro) et executes a la demande. Les tests remplacent la source par un jeu reduit (data/menus/gen-fixture,
// data/menus/monde-fixture) avec setGenSource.

let override = null;
let cached;

function loadMonde() {
  try {
    return {
      meta: require('../../data/menus/monde/meta'),
      loaders: require('../../data/menus/monde/loaders'),
    };
  } catch (_e) {
    return null; // segment monde absent : le segment genere reste seul
  }
}

function loadDefault() {
  try {
    return {
      meta: require('../../data/menus/gen/meta'),
      hdr: require('../../data/menus/gen/hdr'),
      loaders: require('../../data/menus/gen/loaders'),
      monde: loadMonde(),
    };
  } catch (_e) {
    return null;
  }
}

/** { meta, hdr, loaders, monde: { meta, loaders } | null } ou null si les donnees sont absentes (mode degrade). */
export function getGenSource() {
  if (override) return override;
  if (cached === undefined) cached = loadDefault();
  return cached;
}

/** Remplace la source (tests). null revient a la source par defaut. L'appelant vide ensuite les caches. */
export function setGenSource(src) {
  override = src || null;
}

export function resetGenSource() {
  cached = undefined;
}
