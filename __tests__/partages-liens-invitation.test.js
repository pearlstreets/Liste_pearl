// Partages (toujours un lien), liens entrants, invitation à une liste par un lien, provenance Android.
const mockStock = new Map();
const mockStockage = {
  getItem: jest.fn(async (k) => (mockStock.has(k) ? mockStock.get(k) : null)),
  setItem: jest.fn(async (k, v) => void mockStock.set(k, v)),
  removeItem: jest.fn(async (k) => void mockStock.delete(k)),
};
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: mockStockage }));
const mockShare = { share: jest.fn(), dismissedAction: 'dismissedAction' };
const mockLinking = { getInitialURL: jest.fn(async () => null) };
const mockPlatform = { OS: 'ios' };
jest.mock('react-native', () => ({ Share: mockShare, Linking: mockLinking, Platform: mockPlatform }));
const mockEtape = jest.fn(async () => {});
jest.mock('../services/ecransUsage', () => ({ noterEtape: (e) => mockEtape(e) }));
const mockApi = jest.fn();
const mockJetons = jest.fn(async () => ({ access: 'a' }));
jest.mock('../services/api', () => ({
  apiJsonWithStatus: (...a) => mockApi(...a),
  getTokens: () => mockJetons(),
}));
const mockReferrer = jest.fn(async () => '');
jest.mock('expo-application', () => ({ getInstallReferrerAsync: () => mockReferrer() }));

const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const P = require('../lib/menus/partage');
const L = require('../lib/liensUniversels');
const I = require('../lib/invitationEnAttente');
const S = require('../services/invitationListe');
const { partager } = require('../services/partageApp');

beforeEach(() => {
  mockStock.clear();
  I._reinitialiserInvitation();
  jest.clearAllMocks();
  mockApi.mockReset();
  mockShare.share.mockReset();
  mockJetons.mockResolvedValue({ access: 'a' });
  mockPlatform.OS = 'ios';
});

describe('partages', () => {
  test("l'étape n'est notée que si le partage a eu lieu", async () => {
    mockShare.share.mockResolvedValueOnce({ action: 'sharedAction' });
    expect(await partager({ message: 'x' }, 'partage_liste')).toBe(true);
    mockShare.share.mockResolvedValueOnce({ action: 'dismissedAction' });
    expect(await partager({ message: 'x' }, 'partage_liste')).toBe(false);
    mockShare.share.mockRejectedValueOnce(new Error('x'));
    expect(await partager({ message: 'x' }, 'partage_liste')).toBe(false);
    mockShare.share.mockImplementationOnce(() => {
      throw new Error('x');
    });
    expect(await partager({ message: 'x' }, 'partage_liste')).toBe(false);
    expect(mockEtape.mock.calls).toEqual([['partage_liste']]);
  });

  test('lien de la recette ; recette personnelle : page de l’app', () => {
    expect(P.lienRecette({ id: 'r1' }, 'r1')).toBe('https://pearlstreets.com/list/recette/r1');
    expect(P.lienRecette({ custom: true }, 'my-1')).toBe(P.LIEN_PEARL_LIST);
    expect(P.lienRecette(null, 'r1')).toBe(P.LIEN_PEARL_LIST);
  });

  test('jamais deux liens dans un texte', () => {
    expect(P.avecLienApp('Ma séance').match(/https?:/g)).toHaveLength(1);
    expect(P.avecLienApp(`Ma séance ${P.LIEN_PEARL_LIST}`).match(/https?:/g)).toHaveLength(1);
    expect(P.avecLienApp('')).toBe('');
  });

  test('tous les textes de progrès portent un lien', () => {
    for (const f of [
      'muscu/WorkoutScreen.js',
      'suivi/AujourdhuiScreen.js',
      'muscu/MedaillesSerie.js',
      'muscu/WeekPanel.js',
      'muscu/ProgressPanel.js',
      'WeekScreen.js',
    ]) {
      const src = lire(`components/menus/${f}`);
      for (const bloc of src.split('progressShareText({').slice(1))
        expect(bloc.slice(0, bloc.indexOf('signature:'))).toContain('link: LIEN_PEARL_LIST');
    }
  });
});

describe('liens entrants', () => {
  test('pearl-list:// recette, semaine, invitation', () => {
    expect(L.lireLien('pearl-list://recette/r-1')).toEqual({ type: 'recette', id: 'r-1' });
    expect(L.lireLien('pearl-list://semaine/abcd12')).toEqual({ type: 'semaine', id: 'abcd12' });
    expect(L.lireLien('pearl-list://invitation/Ab_9-x?utm_source=partage')).toEqual({ type: 'invitation', id: 'Ab_9-x' });
    expect(L.lireLien('pearl-list://invitation/ab')).toBeNull();
    expect(L.lireLien('pearl-list://partage')).toBeNull();
    expect(L.lireLien('pearl-list://commande/12')).toBeNull();
  });
});

describe('invitation en attente', () => {
  test('gardée, relue après un redémarrage, oubliée une fois répondue', async () => {
    const recu = jest.fn();
    I.onInvitation(recu);
    await I.garderInvitation('code1234');
    expect(recu).toHaveBeenCalledWith(expect.objectContaining({ code: 'code1234' }));
    I._reinitialiserInvitation();
    expect((await I.lireInvitationEnAttente()).code).toBe('code1234');
    await I.oublierInvitation();
    I._reinitialiserInvitation();
    expect(await I.lireInvitationEnAttente()).toBeNull();
  });

  test('valeur corrompue, trop vieille ou code invalide : rien', async () => {
    mockStock.set(I.CLE_INVITATION, '{pas du json');
    expect(await I.lireInvitationEnAttente()).toBeNull();
    const at = Date.now() - I.DUREE_INVITATION_MS - 1;
    expect(I.invitationPropre({ code: 'code1234', at })).toBeNull();
    expect(await I.garderInvitation('a/b')).toBe(false);
  });

  test('« Plus tard » : reproposée une seule fois', async () => {
    const depart = Date.now();
    const horloge = jest.spyOn(Date, 'now').mockReturnValue(depart);
    await I.garderInvitation('code1234');
    await I.reporterInvitation();
    expect(await I.lireInvitationEnAttente()).toBeNull(); // rechargement juste après
    horloge.mockReturnValue(depart + I.RELECTURE_MS + 1);
    expect((await I.lireInvitationEnAttente()).reports).toBe(1);
    await I.reporterInvitation();
    horloge.mockReturnValue(depart + 3 * I.RELECTURE_MS);
    expect(await I.lireInvitationEnAttente()).toBeNull();
    horloge.mockRestore();
  });

  test('adresse de lancement relue après un rechargement : pas montrée deux fois ; lien rouvert : montrée', async () => {
    await I.garderInvitation('code1234', { auLancement: true });
    await I.oublierInvitation();
    I._reinitialiserInvitation();
    expect(await I.garderInvitation('code1234', { auLancement: true })).toBe(false);
    expect(await I.lireInvitationEnAttente()).toBeNull();
    expect(await I.garderInvitation('code1234')).toBe(true);
    expect((await I.lireInvitationEnAttente()).code).toBe('code1234');
  });
});

describe('service invitation', () => {
  const rep = (status, data) => ({ ok: status < 300, status, data });

  test('créer : lien, étape notée une fois par code, désactiver', async () => {
    mockApi.mockResolvedValue(rep(200, { status: true, data: { code: 'abcd1234', url: 'x', expires_at: '2999-01-01T00:00:00Z' } }));
    expect(await S.creerLienInvitation()).toEqual({ etat: 'ok', url: 'https://pearlstreets.com/list/invitation/abcd1234' });
    await S.creerLienInvitation();
    expect(mockEtape.mock.calls).toEqual([['invitation_creee']]);
    expect(await S.lienCreeActif()).toBe(true);
    mockApi.mockResolvedValue(rep(200, {}));
    expect(await S.desactiverLienInvitation()).toEqual({ etat: 'ok' });
    expect(mockApi).toHaveBeenLastCalledWith('DELETE', '/users/list-share/invite-link/', undefined, expect.anything());
    expect(await S.lienCreeActif()).toBe(false);
  });

  test('sans compte : aucun appel ; hors ligne : dit, sans exception', async () => {
    mockJetons.mockResolvedValue(null);
    expect(await S.creerLienInvitation()).toEqual({ etat: 'auth' });
    expect(await S.rejoindreInvitation('abcd1234')).toEqual({ etat: 'auth' });
    expect(mockApi).not.toHaveBeenCalled();
    mockJetons.mockResolvedValue({ access: 'a' });
    mockApi.mockRejectedValue(new Error('reseau'));
    for (const r of [await S.creerLienInvitation(), await S.lireInvitation('abcd1234'), await S.rejoindreInvitation('abcd1234'), await S.desactiverLienInvitation()])
      expect(r.etat).toBe('horsLigne');
  });

  test('serveur muet : réponse en temps borné', async () => {
    jest.useFakeTimers();
    mockApi.mockReturnValue(new Promise(() => {}));
    const p = S.lireInvitation('abcd1234');
    await jest.advanceTimersByTimeAsync(S.DELAI_INVITATION_MS + 1000);
    expect(await p).toEqual({ etat: 'horsLigne' });
    jest.useRealTimers();
  });

  test('lire : nom et photo, 404 = expirée', async () => {
    mockApi.mockResolvedValueOnce(rep(200, { data: { name: ' Anna ', profileImage: 'javascript:x' } }));
    expect(await S.lireInvitation('abcd1234')).toEqual({ etat: 'ok', nom: 'Anna', photo: '' });
    mockApi.mockResolvedValueOnce(rep(404, null));
    expect(await S.lireInvitation('abcd1234')).toEqual({ etat: 'expire' });
  });

  test.each([
    [404, 'expired', 'expire'],
    [400, 'own', 'own'],
    [403, 'blocked', 'blocked'],
    [409, 'full', 'full'],
    [403, '', 'compte'],
    [401, '', 'auth'],
    [500, '', 'erreur'],
  ])('rejoindre : %s %s', async (status, code, etat) => {
    mockApi.mockResolvedValueOnce(rep(status, { status: false, data: { code } }));
    expect((await S.rejoindreInvitation('abcd1234')).etat).toBe(etat);
  });

  test('rejoindre : propriétaire de la liste à ouvrir', async () => {
    mockApi.mockResolvedValueOnce(rep(200, { data: { owner: { id: 7 }, status: 'accepted' } }));
    expect(await S.rejoindreInvitation('abcd1234')).toEqual({ etat: 'ok', proprietaire: '7' });
  });
});

describe('installation Android depuis un partage', () => {
  const attendre = () => new Promise((r) => setTimeout(r, 30));
  test('invitation gardée sans partir au serveur, installation comptée une seule fois', async () => {
    mockPlatform.OS = 'android';
    mockReferrer.mockResolvedValue('utm_source=partage&utm_medium=lien&utm_campaign=invitation&invitation=abcd1234');
    let m;
    let inv;
    jest.isolateModules(() => {
      inv = require('../lib/invitationEnAttente');
      m = require('../services/provenanceInstall');
    });
    await attendre();
    expect(m.provenanceInstallation()).toBe('app=list&utm_source=partage&utm_medium=lien&utm_campaign=invitation');
    expect((await inv.lireInvitationEnAttente()).code).toBe('abcd1234');
    jest.isolateModules(() => {
      require('../services/provenanceInstall');
    });
    await attendre();
    expect(mockEtape.mock.calls).toEqual([['installation_partage']]);
  });
});

test('invitation prise par Racine et non par Menus ; un seul traitement des liens partagés', () => {
  const racine = lire('app/Racine.js');
  expect(racine).toContain("partageRecu.type === 'invitation') garderInvitation(");
  expect(racine).toContain('lienPourNavigation(url) && !lireLien(url)');
  expect(racine).toContain('<PorteInvitation');
  expect(lire('services/auth.js')).toContain("'INVITATION_LIEN_CREE'");
});
