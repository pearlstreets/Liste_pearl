// Invitation à une liste reçue par un lien, gardée sur l'appareil tant qu'on n'y a pas répondu : 7 jours au plus,
// le temps de choisir la langue, de créer un compte ou de se connecter. Aucun réseau, jamais d'exception.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLE_INVITATION = 'INVITATION_EN_ATTENTE';
export const DUREE_INVITATION_MS = 7 * 24 * 60 * 60 * 1000;
// Le lien d'ouverture de l'app est relu quand elle se recharge (langue, mise à jour) : la même invitation, déjà
// répondue depuis moins de 10 minutes, n'est pas montrée une nouvelle fois.
export const RELECTURE_MS = 10 * 60 * 1000;
const JOUR_MS = 24 * 60 * 60 * 1000;
const CODE = /^[A-Za-z0-9_-]{4,64}$/;

let etat; // undefined = pas encore lu ; sinon { code, at, reports, reponduLe, close } ou null
let lecture = null;
const abonnes = new Set();

export const codeInvitationValide = (code) => typeof code === 'string' && CODE.test(code);

/** Valeur stockée vérifiée, ou null (illisible, plus de 7 jours, date impossible). */
export function invitationPropre(brut, maintenant = Date.now()) {
  let v = brut;
  if (typeof brut === 'string') {
    try {
      v = JSON.parse(brut);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object' || !codeInvitationValide(v.code) || !Number.isFinite(v.at)) return null;
  const age = maintenant - v.at;
  if (age > DUREE_INVITATION_MS || age < -JOUR_MS) return null;
  return {
    code: v.code,
    at: v.at,
    reports: Number.isInteger(v.reports) && v.reports > 0 ? v.reports : 0,
    reponduLe: Number.isFinite(v.reponduLe) ? v.reponduLe : 0,
    close: v.close === true,
  };
}

const recente = (e) => e.reponduLe > 0 && Math.abs(Date.now() - e.reponduLe) < RELECTURE_MS;
const aMontrer = (e) => {
  const v = e && invitationPropre(e);
  return v && !v.close && !recente(v) ? v : null;
};

function prevenir() {
  const inv = aMontrer(etat);
  for (const fn of [...abonnes]) {
    try {
      fn(inv);
    } catch {
      /* un abonné défaillant n'arrête pas les autres */
    }
  }
}

async function poser(valeur) {
  etat = valeur;
  try {
    await AsyncStorage.setItem(CLE_INVITATION, JSON.stringify(valeur));
  } catch {
    /* stockage indisponible : gardée pour cette ouverture de l'app */
  }
}

async function charger() {
  if (etat !== undefined) return;
  if (!lecture) {
    lecture = (async () => {
      let lu = null;
      try {
        lu = invitationPropre(await AsyncStorage.getItem(CLE_INVITATION));
      } catch {
        lu = null;
      }
      if (etat === undefined) etat = lu;
    })();
  }
  await lecture;
}

/** Invitation à montrer, ou null. */
export async function lireInvitationEnAttente() {
  await charger();
  return aMontrer(etat);
}

/**
 * Lien d'invitation reçu : gardé et montré. auLancement : adresse d'ouverture de l'app, relue à chaque rechargement ;
 * siAucune : ne remplace pas une invitation déjà en attente (provenance de l'installation).
 */
export async function garderInvitation(code, { auLancement = false, siAucune = false } = {}) {
  if (!codeInvitationValide(code)) return false;
  if (auLancement || siAucune) {
    await charger();
    if (siAucune && aMontrer(etat)) return false;
    if (auLancement && etat && etat.code === code && (recente(etat) || aMontrer(etat))) return false;
  }
  const fin = poser({ code, at: Date.now(), reports: 0, reponduLe: 0, close: false });
  prevenir();
  await fin;
  return true;
}

/** « Plus tard » : proposée une dernière fois à un prochain lancement, puis oubliée (le lien reçu reste valable). */
export async function reporterInvitation() {
  await charger();
  if (!etat) return;
  await poser({ ...etat, reports: etat.reports + 1, reponduLe: Date.now(), close: etat.close || etat.reports >= 1 });
}

/** Réponse donnée (rejointe, ou lien qui ne marche plus). */
export async function oublierInvitation() {
  await charger();
  if (etat) await poser({ ...etat, reponduLe: Date.now(), close: true });
}

/** fn(invitation) quand un lien d'invitation arrive. Renvoie le désabonnement. */
export function onInvitation(fn) {
  abonnes.add(fn);
  return () => abonnes.delete(fn);
}

export function _reinitialiserInvitation() {
  etat = undefined;
  lecture = null;
  abonnes.clear();
}
