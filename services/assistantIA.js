// Assistant « Demander » avec Pearl One : appelle le serveur (POST /users/list-assistant/) et rend toujours un
// résultat simple { ok, ... } sans jamais lever. Le moteur local (lib/menus/demander.js) prend le relais en cas
// d'erreur, de hors ligne, de 402 (abonnement requis) ou de 429 (quota atteint).
import { apiJsonWithStatus } from './api';
import { LIMITES, questionPropre, convertirReponse } from '../lib/menus/demanderIA';

export const ENDPOINT_ASSISTANT = '/users/list-assistant/';
export const DELAI_ASSISTANT_MS = 20000;

/** Raison de l'échec selon le statut HTTP et le code serveur. */
export function raisonDe(status, data) {
  const code = data && data.data && typeof data.data.code === 'string' ? data.data.code : '';
  if (status === 401) return 'non_connecte';
  if (status === 402) return 'pearl_one_requis';
  if (status === 429) return 'quota';
  if (status === 503) return 'indisponible';
  if (code === 'pearl_one_requis' || code === 'quota' || code === 'indisponible') return code;
  return 'erreur';
}

/**
 * Pose la question au serveur. -> { ok:true, reponse, actions, quota } | { ok:false, raison }
 * raison : non_connecte | pearl_one_requis | quota | indisponible | reseau | erreur | reponse_invalide
 * `valid` : { plan, existeRecette, programme } pour valider les identifiants renvoyés.
 */
export async function interrogerAssistant({ domaine, question, langue, contexte, valid } = {}) {
  const dom = domaine === 'muscu' ? 'muscu' : 'recettes';
  const q = questionPropre(question);
  if (!q) return { ok: false, raison: 'erreur' };
  try {
    const body = {
      domaine: dom,
      question: q.slice(0, LIMITES.question),
      langue: String(langue || 'fr')
        .slice(0, 2)
        .toLowerCase(),
      contexte: contexte || {},
    };
    const res = await apiJsonWithStatus('POST', ENDPOINT_ASSISTANT, body, {
      timeoutMs: DELAI_ASSISTANT_MS,
    });
    if (!res || !res.ok)
      return { ok: false, raison: res ? raisonDe(res.status, res.data) : 'reseau' };
    const r = convertirReponse(dom, res.data && res.data.data, valid || {});
    if (!r) return { ok: false, raison: 'reponse_invalide' };
    return { ok: true, reponse: r.reponse, actions: r.actions, quota: r.quota };
  } catch {
    return { ok: false, raison: 'reseau' };
  }
}
