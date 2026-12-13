// File d'attente des envois de Ma Liste vers le compte, rejouée au retour du réseau (lib/natif/reseau.js).
// - « Ma liste » (syncMyList) : l'envoi est une fusion complète avec la liste du serveur, on ne garde donc
//   pas de copies de la liste : un drapeau « synchro en attente » suffit, la synchro est relancée au retour.
// - Listes reçues modifiables (editSharedList) : les opérations non parties sont gardées dans l'ordre, par
//   propriétaire, puis renvoyées par lots de 50 au plus.
// Clé préfixée SG_ITEMS__ : effacée à la déconnexion, comme les listes.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLE_FILE_ENVOIS = 'SG_ITEMS__FILE_ENVOIS';
export const OPS_PAR_LOT = 50;
export const LOTS_MAX = 200; // au-delà, les plus anciens partent (liste très ancienne, hors ligne longtemps)

const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Nettoie une file lue du stockage (pure). */
export function fileValide(v) {
  const o = estObjet(v) ? v : {};
  const lots = Array.isArray(o.lots)
    ? o.lots
        .filter((l) => estObjet(l) && l.ownerId != null && Array.isArray(l.ops) && l.ops.length > 0)
        .map((l) => ({ ownerId: l.ownerId, ops: l.ops.filter(estObjet).slice(0, OPS_PAR_LOT) }))
        .filter((l) => l.ops.length > 0)
    : [];
  return { maListe: o.maListe === true, lots: lots.slice(-LOTS_MAX) };
}

/**
 * Ajoute des opérations à la file (pure) : collées au dernier lot du même propriétaire tant qu'il reste de
 * la place (50 par lot), sinon nouveau lot. L'ordre des opérations est toujours gardé.
 */
export function ajouterOps(file, ownerId, ops) {
  const f = fileValide(file);
  const liste = (Array.isArray(ops) ? ops : []).filter(estObjet);
  if (ownerId == null || liste.length === 0) return f;
  const lots = f.lots.map((l) => ({ ...l, ops: [...l.ops] }));
  for (const op of liste) {
    const dernier = lots[lots.length - 1];
    if (dernier && String(dernier.ownerId) === String(ownerId) && dernier.ops.length < OPS_PAR_LOT)
      dernier.ops.push(op);
    else lots.push({ ownerId, ops: [op] });
  }
  return { ...f, lots: lots.slice(-LOTS_MAX) };
}

/**
 * Retire de la tête de file les opérations d'un lot rejoué (pure). Des opérations ajoutées pendant l'envoi
 * au même lot (même propriétaire) sont gardées.
 */
export function retirerEnvoye(file, lot) {
  const f = fileValide(file);
  const tete = f.lots[0];
  if (!tete || !lot || String(tete.ownerId) !== String(lot.ownerId)) return f;
  const n = Array.isArray(lot.ops) ? lot.ops.length : 0;
  if (JSON.stringify(tete.ops.slice(0, n)) !== JSON.stringify(lot.ops)) return f;
  const reste = tete.ops.slice(n);
  return { ...f, lots: reste.length ? [{ ...tete, ops: reste }, ...f.lots.slice(1)] : f.lots.slice(1) };
}

async function lire() {
  try {
    const raw = await AsyncStorage.getItem(CLE_FILE_ENVOIS);
    return fileValide(raw ? JSON.parse(raw) : null);
  } catch {
    return fileValide(null);
  }
}

async function ecrire(f) {
  try {
    const v = fileValide(f);
    if (!v.maListe && v.lots.length === 0) await AsyncStorage.removeItem(CLE_FILE_ENVOIS);
    else await AsyncStorage.setItem(CLE_FILE_ENVOIS, JSON.stringify(v));
  } catch {
    /* au pire, l'envoi part à la prochaine modification */
  }
}

// Écritures sérialisées : deux ajouts rapprochés ne s'écrasent pas.
let chaine = Promise.resolve();
const enFile = (fn) => {
  const p = chaine.then(fn, fn);
  chaine = p.catch(() => {});
  return p;
};

/** Lit la file (copie nettoyée). */
export const lireFile = () => enFile(lire);

/** Garde des opérations de liste reçue non envoyées. */
export const mettreOpsEnAttente = (ownerId, ops) =>
  enFile(async () => ecrire(ajouterOps(await lire(), ownerId, ops)));

/** Note (true) ou efface (false) la synchro de « Ma liste » en attente. */
export const marquerSynchroMaListe = (v = true) =>
  enFile(async () => ecrire({ ...(await lire()), maListe: !!v }));

/**
 * Rejoue la file. envoyerOps(ownerId, ops) -> { ok, status } (comme editSharedList) ; synchroniser() relance
 * la synchro de « Ma liste ». Un lot refusé pour de bon (4xx : plus de partage, données refusées) est
 * abandonné ; une erreur réseau ou serveur (exception, 5xx, statut absent) arrête le rejeu et garde le reste.
 * -> { envoyes, abandonnes, restants, maListe } (maListe : la synchro a été relancée).
 */
let rejeuEnCours = null;
// Seuls ces refus abandonnent une opération (elle ne passera jamais telle quelle).
const REFUS_DEFINITIFS = new Set([400, 403, 404, 409, 410]);

export function rejouerFile({ envoyerOps, synchroniser } = {}) {
  if (rejeuEnCours) return rejeuEnCours;
  rejeuEnCours = (async () => {
    let envoyes = 0;
    let abandonnes = 0;
    let synchro = false;
    const depart = await lireFile();
    if (depart.maListe && typeof synchroniser === 'function') {
      await marquerSynchroMaListe(false);
      synchro = true;
      try {
        synchroniser();
      } catch {
        /* la synchro se replanifie d'elle-même */
      }
    }
    if (typeof envoyerOps === 'function') {
      for (;;) {
        const f = await lireFile();
        const lot = f.lots[0];
        if (!lot) break;
        let r = null;
        try {
          r = await envoyerOps(lot.ownerId, lot.ops);
        } catch {
          r = null;
        }
        const status = r && Number(r.status);
        const reussi = !!(r && r.ok);
        const refusDefinitif = !reussi && REFUS_DEFINITIFS.has(status);
        // 401 (jeton à rafraîchir), 408, 429, 5xx, réseau : on garde pour le prochain retour.
        if (!reussi && !refusDefinitif) break;
        await enFile(async () => {
          const cur = await lire();
          await ecrire(retirerEnvoye(cur, lot));
        });
        if (reussi) envoyes += 1;
        else abandonnes += 1;
      }
    }
    const fin = await lireFile();
    return { envoyes, abandonnes, restants: fin.lots.length, maListe: synchro };
  })().finally(() => {
    rejeuEnCours = null;
  });
  return rejeuEnCours;
}
