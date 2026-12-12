// Assistant « Demander » avec Pearl One : appel serveur, erreurs, validation des identifiants renvoyés.
jest.mock('../services/api', () => ({ apiJsonWithStatus: jest.fn() }));
import { apiJsonWithStatus } from '../services/api';
import {
  interrogerAssistant,
  raisonDe,
  ENDPOINT_ASSISTANT,
  DELAI_ASSISTANT_MS,
} from '../services/assistantIA';

const valid = { plan: null, existeRecette: (id) => id === 'poulet-roti', programme: null };
const ok = (data) => ({
  ok: true,
  status: 200,
  data: { statusCode: 200, status: true, message: '', data },
});

beforeEach(() => apiJsonWithStatus.mockReset());

describe('interrogerAssistant', () => {
  test('envoie le corps du contrat sur la bonne route avec 20 s de délai', async () => {
    apiJsonWithStatus.mockResolvedValue(
      ok({
        reponse: 'Voici.',
        actions: [{ type: 'voir_recette', recetteId: 'poulet-roti' }],
        quota_restant: 9,
      })
    );
    const r = await interrogerAssistant({
      domaine: 'recettes',
      question: 'x'.repeat(700),
      langue: 'fr-FR',
      contexte: { semaine: [] },
      valid,
    });
    expect(r).toEqual({
      ok: true,
      reponse: 'Voici.',
      actions: [{ type: 'voir_recette', recetteId: 'poulet-roti' }],
      quota: 9,
    });
    const [methode, route, corps, opts] = apiJsonWithStatus.mock.calls[0];
    expect([methode, route]).toEqual(['POST', ENDPOINT_ASSISTANT]);
    expect(ENDPOINT_ASSISTANT).toBe('/users/list-assistant/');
    expect(corps).toEqual({
      domaine: 'recettes',
      question: 'x'.repeat(500),
      langue: 'fr',
      contexte: { semaine: [] },
    });
    expect(opts).toEqual({ timeoutMs: DELAI_ASSISTANT_MS });
    expect(DELAI_ASSISTANT_MS).toBe(20000);
  });

  test('identifiants inconnus ignorés ; réponse sans rien d’utilisable = invalide', async () => {
    apiJsonWithStatus.mockResolvedValue(
      ok({ reponse: '', actions: [{ type: 'voir_recette', recetteId: 'inventee' }] })
    );
    expect(await interrogerAssistant({ domaine: 'recettes', question: 'idée', valid })).toEqual({
      ok: false,
      raison: 'reponse_invalide',
    });
    apiJsonWithStatus.mockResolvedValue(
      ok({ reponse: 'Texte seul', actions: [{ type: 'voir_recette', recetteId: 'inventee' }] })
    );
    const r = await interrogerAssistant({ domaine: 'recettes', question: 'idée', valid });
    expect(r.ok).toBe(true);
    expect(r.actions).toEqual([]);
  });

  test.each([
    [401, null, 'non_connecte'],
    [402, { data: { code: 'pearl_one_requis' } }, 'pearl_one_requis'],
    [429, { data: { code: 'quota' } }, 'quota'],
    [503, { data: { code: 'indisponible' } }, 'indisponible'],
    [500, null, 'erreur'],
    [400, { data: { code: 'quota' } }, 'quota'],
  ])('statut %s : raison %s', async (status, data, raison) => {
    apiJsonWithStatus.mockResolvedValue({ ok: false, status, data });
    expect(await interrogerAssistant({ domaine: 'muscu', question: 'séance', valid })).toEqual({
      ok: false,
      raison,
    });
    expect(raisonDe(status, data)).toBe(raison);
  });

  test('hors ligne ou délai dépassé : « reseau », jamais d’exception', async () => {
    apiJsonWithStatus.mockRejectedValue(new Error('Network request failed'));
    expect(await interrogerAssistant({ domaine: 'muscu', question: 'séance' })).toEqual({
      ok: false,
      raison: 'reseau',
    });
  });

  test('question vide : aucun appel réseau', async () => {
    expect(await interrogerAssistant({ domaine: 'recettes', question: '   ' })).toEqual({
      ok: false,
      raison: 'erreur',
    });
    expect(await interrogerAssistant()).toEqual({ ok: false, raison: 'erreur' });
    expect(apiJsonWithStatus).not.toHaveBeenCalled();
  });

  test('domaine inconnu : traité comme recettes', async () => {
    apiJsonWithStatus.mockResolvedValue(ok({ reponse: 'ok' }));
    await interrogerAssistant({ domaine: 'autre', question: 'a' });
    expect(apiJsonWithStatus.mock.calls[0][2].domaine).toBe('recettes');
  });
});
