// Préchargement des images en ligne d'une animation Muscu (components/menus/muscu/AnimLoop.js), sans React :
// quelques téléchargements à la fois, arrêt dès qu'un échoue ou que l'appelant n'en veut plus.

/** Animations déjà prêtes (clé = première adresse) : un nouvel affichage ne refait aucun travail. */
const READY = new Set();
/** Chargements en cours (clé = première adresse) : { promise, wants }. */
const INFLIGHT = new Map();

export const isReady = (key) => READY.has(key);

function withTimeout(p, ms) {
  let id;
  const t = new Promise((_, reject) => {
    id = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(id));
}

/**
 * Précharge toutes les adresses avec `prefetch` (Image.prefetch), `limit` à la fois. Résout true quand tout est
 * prêt, false en cas d'échec, d'abandon (isCancelled() vrai : plus aucun téléchargement n'est lancé) ou de liste
 * vide. Ne rejette jamais.
 */
export async function prefetchAll(
  uris,
  prefetch,
  { limit = 4, isCancelled = () => false, timeoutMs = 15000 } = {}
) {
  if (!uris || !uris.length || typeof prefetch !== 'function') return false;
  const key = uris[0];
  if (READY.has(key)) return true;
  // Même animation déjà en cours de chargement (fiche et lecteur) : un seul chargement partagé, arrêté
  // seulement quand plus aucun affichage n'en veut.
  let run = INFLIGHT.get(key);
  if (!run) {
    const wants = new Set([isCancelled]);
    run = { wants };
    run.promise = runAll(uris, prefetch, {
      limit,
      timeoutMs,
      isCancelled: () => [...wants].every((f) => f()),
    }).finally(() => {
      if (INFLIGHT.get(key) === run) INFLIGHT.delete(key);
    });
    INFLIGHT.set(key, run);
  } else run.wants.add(isCancelled);
  const ok = await run.promise;
  return ok && !isCancelled();
}

async function runAll(uris, prefetch, { limit, isCancelled, timeoutMs }) {
  const key = uris[0];
  let next = 0;
  let ok = true;
  const worker = async () => {
    while (ok && next < uris.length) {
      if (isCancelled()) {
        ok = false;
        return;
      }
      const uri = uris[next++];
      try {
        const r = await withTimeout(Promise.resolve(prefetch(uri)), timeoutMs);
        if (r === false) ok = false;
      } catch {
        ok = false;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, uris.length) }, worker));
  if (ok && !isCancelled()) {
    READY.add(key);
    return true;
  }
  return false;
}
