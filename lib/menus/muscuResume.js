// Section Muscu : reprise d'une séance en cours après un redémarrage (app fermée, mise à jour, page rechargée).
// Lue une seule fois au lancement : la navigation ouvre Menus, l'écran Menus l'onglet Muscu, puis Muscu la
// séance. Rien n'est écrit ; jamais d'exception.
import { loadMuscuActive } from './storage';
import { cleanSession } from './muscuTraining';

/** Au-delà, une séance restée ouverte n'est plus rouverte d'elle-même (elle reste sous « Reprendre »). */
const RESUME_MAX_MS = 12 * 3600000;

let lecture = null;
let enAttente = false;

/** Promesse : une séance en cours est à rouvrir (lue une seule fois par lancement). */
export function muscuResumeAtLaunch() {
  if (!lecture) {
    lecture = Promise.resolve()
      .then(() => loadMuscuActive())
      .then((a) => {
        const s = cleanSession(a);
        enAttente =
          !!s && !s.endedAt && s.startedAt > 0 && Date.now() - s.startedAt < RESUME_MAX_MS;
        return enAttente;
      })
      .catch(() => false);
  }
  return lecture;
}

/** Reprise encore à faire (sans la consommer). */
export const hasMuscuResume = () => enAttente;

/** Consomme la reprise : vrai une seule fois. */
export function takeMuscuResume() {
  const v = enAttente;
  enAttente = false;
  return v;
}
