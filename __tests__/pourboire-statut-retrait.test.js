// Pourboire : jamais deux débits pour une commande, quelle que soit l'issue du premier appel. Retrait payé : jamais
// « Retirée » d'après l'heure quand le statut du serveur n'est pas lu.
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { addDeliveryTip, getDeliveryStatus, rateDelivery } from '../services/delivery';
import { envoyerPourboire, pourboireEnvoye, KEY_POURBOIRES } from '../screens/cart/orders/pourboire';
import { lireConnexion } from '../lib/natif/reseau';
import { useCommandes } from '../screens/cart/orders/useCommandes';

// React réduit à un seul composant : états gardés d'un rendu à l'autre, aucun effet joué.
const mockR = { cases: [], i: 0 };
jest.mock('react', () => {
  const vrai = jest.requireActual('react');
  const une = (init) => {
    const k = mockR.i++;
    if (!(k in mockR.cases)) mockR.cases[k] = init();
    return k;
  };
  const faux = {
    ...vrai,
    useRef: (v) => mockR.cases[une(() => ({ current: v }))],
    useMemo: (f) => f(),
    useCallback: (f) => f,
    useState: (v) => {
      const k = une(() => (typeof v === 'function' ? v() : v));
      return [mockR.cases[k], (x) => { mockR.cases[k] = typeof x === 'function' ? x(mockR.cases[k]) : x; }];
    },
    useEffect: () => {},
  };
  return { ...faux, __esModule: true, default: faux };
});
jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() }, Platform: { OS: 'ios' }, AppState: { currentState: 'active' }, DeviceEventEmitter: {},
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/delivery', () => ({
  addDeliveryTip: jest.fn(), getDeliveryStatus: jest.fn(), rateDelivery: jest.fn(),
  DELIVERY_STATUS: {}, getDeliveryStatusInfo: (s) => ({ step: 9, label: s }),
}));
jest.mock('../lib/natif/reseau', () => ({ lireConnexion: jest.fn(async () => true) }));
jest.mock('../services/orders', () => ({}));
jest.mock('../lib/panierServeur', () => ({}));
jest.mock('../lib/historiqueServeur', () => ({}));
jest.mock('../lib/natif/haptique', () => ({ succes: jest.fn() }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/ui/apparence', () => ({ selonMode: (c) => c }));

const t = (cle) => cle;
const Rendre = () => { mockR.i = 0; return useCommandes(t); };
const erreur = (status, body = null) => Object.assign(new Error('x'), { status, body });
const succesServeur = (tip) => ({ status: 'success', data: { tip_amount: tip } });
const cles = () => addDeliveryTip.mock.calls.map((a) => a[2]);

beforeEach(async () => {
  mockR.cases = [];
  [addDeliveryTip, getDeliveryStatus, rateDelivery, Alert.alert].forEach((f) => f.mockReset());
  await AsyncStorage.clear();
});

describe('pourboire', () => {
  test('débit réussi, relecture ratée : remercié, plus aucun débit possible, même après un redémarrage', async () => {
    addDeliveryTip.mockResolvedValue(succesServeur(3));
    getDeliveryStatus.mockRejectedValue(new Error('réseau'));
    await Rendre().submitPostTip(7, 3);
    const h = Rendre();
    expect(h.pourboiresEnvoyes[7]).toBe(3);
    expect(h.tipLoading).toBe(false);
    expect(Alert.alert.mock.calls).toEqual([['commande.pourboireEnvoye']]);
    await h.submitPostTip(7, 3);
    mockR.cases = [];
    await Rendre().submitPostTip(7, 5);
    expect(addDeliveryTip).toHaveBeenCalledTimes(1);
    expect(await pourboireEnvoye(7)).toBe(3);
  });

  test.each([['coupure', new Error('réseau')], ['502', erreur(502)], ['408', erreur(408)],
    ['paiement en cours', erreur(402, { data: { status: 'processing' } })]])(
    'issue inconnue (%s) : même clé au nouvel essai, même après un redémarrage', async (_n, e) => {
      addDeliveryTip.mockRejectedValueOnce(e).mockResolvedValueOnce(succesServeur(3));
      getDeliveryStatus.mockResolvedValue(null);
      await Rendre().submitPostTip(7, 3);
      const [, message, boutons] = Alert.alert.mock.calls[0];
      expect(message).toBe('commande.pourboireIncertain');
      mockR.cases = [];
      await boutons[1].onPress();
      expect(cles()[1]).toBe(cles()[0]);
      expect(await pourboireEnvoye(7)).toBe(3);
    });

  test('issue inconnue : un autre montant ne part pas, le premier est proposé', async () => {
    addDeliveryTip.mockRejectedValueOnce(erreur(502));
    await envoyerPourboire(7, 3);
    expect(await envoyerPourboire(7, 5)).toEqual({ etat: 'inconnu', montant: 3 });
    expect(addDeliveryTip).toHaveBeenCalledTimes(1);
  });

  test('issue inconnue puis 400, 401 ou 429 : la clé reste ; seul un refus de la carte la libère', async () => {
    addDeliveryTip.mockRejectedValueOnce(new Error('délai'));
    await envoyerPourboire(7, 3);
    for (const s of [400, 401, 429]) {
      addDeliveryTip.mockRejectedValueOnce(erreur(s));
      expect((await envoyerPourboire(7, 3)).etat).toBe('inconnu');
    }
    expect(new Set(cles()).size).toBe(1);
    addDeliveryTip.mockRejectedValueOnce(erreur(402));
    expect((await envoyerPourboire(7, 3)).etat).toBe('refuse');
    expect(JSON.parse(await AsyncStorage.getItem(KEY_POURBOIRES))).toEqual({});
  });

  test('refus certain au premier essai : clé oubliée, un autre montant est possible', async () => {
    addDeliveryTip.mockRejectedValueOnce(erreur(402)).mockResolvedValueOnce(succesServeur(5));
    expect((await envoyerPourboire(7, 3)).etat).toBe('refuse');
    expect(await envoyerPourboire(7, 5)).toEqual({ etat: 'envoye', total: 5 });
    expect(cles()[1]).not.toBe(cles()[0]);
  });

  test('hors connexion : rien ne part, un autre montant reste possible au retour du réseau', async () => {
    lireConnexion.mockResolvedValueOnce(false);
    expect((await envoyerPourboire(7, 3)).etat).toBe('refuse');
    expect(addDeliveryTip).not.toHaveBeenCalled();
    addDeliveryTip.mockResolvedValueOnce(succesServeur(5));
    expect(await envoyerPourboire(7, 5)).toEqual({ etat: 'envoye', total: 5 });
  });

  test('double appui : un seul appel ; tentative impossible à écrire : rien ne part', async () => {
    addDeliveryTip.mockResolvedValue(succesServeur(3));
    const [a, b] = await Promise.all([envoyerPourboire(7, 3), envoyerPourboire(7, 5)]);
    expect([a.etat, b.etat]).toEqual(['envoye', 'occupe']);
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('téléphone plein'));
    expect((await envoyerPourboire(8, 3)).etat).toBe('refuse');
    expect(addDeliveryTip).toHaveBeenCalledTimes(1);
  });

  test('le détail retire les boutons une fois le pourboire passé', () => {
    const src = fs.readFileSync(path.join(__dirname, '../screens/cart/orders/DetailCommande.js'), 'utf8');
    expect(src).toMatch(/\{envoye > 0 \? null : \(\s+<View[^>]+>\s+\{\[1, 2, 3, 5\]/);
  });

  test('note enregistrée, relecture ratée : remerciée, pas d’échec annoncé', async () => {
    rateDelivery.mockResolvedValue({ status: 'success' });
    getDeliveryStatus.mockRejectedValue(new Error('réseau'));
    await Rendre().submitRating(7, 5);
    expect(Alert.alert.mock.calls).toEqual([['commande.noteEnregistree']]);
  });
});

test('retrait payé, statut du serveur pas lu : « Confirmée », jamais « Prête » ni « Retirée »', () => {
  const h = Rendre();
  for (const minutes of [1, 10, 20, 40, 60, 900]) {
    const id = Date.now() - minutes * 60000;
    expect(h.getOrderStatus({ id, mode: 'collect', marketplaceOrderIds: [12] })).toMatchObject({ step: 0, label: 'orderStatus.confirmed' });
  }
  h.setMarketplaceStatuses({ 12: { status: 'completed' } });
  expect(Rendre().getOrderStatus({ id: 1, mode: 'collect', marketplaceOrderIds: [12] }).step).toBe(5);
});
