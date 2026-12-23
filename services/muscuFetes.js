// Fêtes Muscu : une seule par visite. La visite se termine quand l'app passe en arrière-plan ou que l'onglet n'est
// plus affiché : une médaille gagnée en fin de séance attend donc la visite suivante, jamais juste après le bilan.
// Mémoire sur l'appareil : dernière série vue par personne, jour de la dernière fenêtre et de la dernière fête.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { claimProposal } from './partageMenus';
import { medaillesAFeter } from '../lib/menus/muscuMedailles';

export const CLE_FETES = 'muscu_fetes';

let feteDansVisite = false;
let jourFete = null;
let file = Promise.resolve();
const ecouteurs = new Set();

/** Une fête (bilan compris) vient d'être montrée pendant cette visite. */
export const feteCetteVisite = () => feteDansVisite;
export function finVisite() {
  feteDansVisite = false;
}

/** Jour ('AAAA-MM-JJ') de la dernière fête : la demande d'avis attend un autre jour. */
export const jourDerniereFete = () => jourFete;
/** Même jour, relu sur l'appareil après un redémarrage de l'app. */
export const lireJourFete = () =>
  enFile(async () => jourFete || (await lire()).jourFete || null, jourFete);
export function ecouterFetes(fn) {
  ecouteurs.add(fn);
  return () => ecouteurs.delete(fn);
}
function poserJourFete(jour) {
  if (!jour || jour === jourFete) return;
  jourFete = jour;
  for (const fn of [...ecouteurs]) fn(jour);
}

const objet = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
async function lire() {
  const brut = await AsyncStorage.getItem(CLE_FETES);
  try {
    return objet(brut ? JSON.parse(brut) : {});
  } catch {
    return {};
  }
}
/** Lecture, changement et écriture à la suite (jamais deux à la fois) ; repli rendu si le stockage échoue. */
function enFile(fn, repli) {
  const run = file.then(fn).catch(() => repli);
  file = run;
  return run;
}

/** Bilan de séance montré : aucune autre fenêtre de fête pendant cette visite. */
export function noterBilan() {
  feteDansVisite = true;
}

/** Fête montrée ce jour-là. */
export function noterFete(jour) {
  feteDansVisite = true;
  poserJourFete(jour);
  return enFile(async () => {
    await AsyncStorage.setItem(CLE_FETES, JSON.stringify({ ...(await lire()), jourFete: jour }));
  });
}

const qui = (personneId) => String(personneId || 'moi');

/** Première lecture : mémorise les médailles déjà obtenues, sans les fêter. Rend le jour de la dernière fête. */
export function initierFetes({ personneId, log, today }) {
  return enFile(async () => {
    const m = await lire();
    if (typeof m.jourFete === 'string' && !jourFete) poserJourFete(m.jourFete);
    const vues = objet(m.vues);
    const cle = qui(personneId);
    if (Number.isFinite(vues[cle])) return;
    const { vu } = medaillesAFeter({ log, today, vu: null });
    await AsyncStorage.setItem(CLE_FETES, JSON.stringify({ ...m, vues: { ...vues, [cle]: vu } }));
  });
}

/**
 * Médailles à montrer maintenant ([palier...], souvent vide) : une fois par palier et par personne, une seule
 * fenêtre par jour. libre() est relu juste avant de réserver : sinon rien n'est consommé.
 */
export function prendreMedailles({ personneId, log, today, libre }) {
  return enFile(async () => {
    const m = await lire();
    const vues = objet(m.vues);
    const cle = qui(personneId);
    if (!Number.isFinite(vues[cle]) || m.jourFenetre === today) return [];
    const { nouveaux, vu } = medaillesAFeter({ log, today, vu: vues[cle] });
    if (feteDansVisite || !libre()) return [];
    if (!nouveaux.length) {
      if (vu !== vues[cle])
        await AsyncStorage.setItem(CLE_FETES, JSON.stringify({ ...m, vues: { ...vues, [cle]: vu } }));
      return [];
    }
    const pris = [];
    for (const p of nouveaux) if (await claimProposal(`muscu-medaille:${cle}:${p}`)) pris.push(p);
    await AsyncStorage.setItem(
      CLE_FETES,
      JSON.stringify({
        ...m,
        vues: { ...vues, [cle]: vu },
        ...(pris.length ? { jourFenetre: today, jourFete: today } : {}),
      })
    );
    if (pris.length) {
      feteDansVisite = true;
      poserJourFete(today);
    }
    return pris;
  }, []);
}

export function _resetFetesForTests() {
  feteDansVisite = false;
  jourFete = null;
  file = Promise.resolve();
  ecouteurs.clear();
}
