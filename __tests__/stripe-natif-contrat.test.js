// Contrat de l'isolation du SDK Stripe natif (services/stripeNative.js) :
// Expo Go sans module natif, build natif avec SDK, 3DS annulé par l'utilisateur.
let mockConstants;
jest.mock('expo-constants', () => ({
  __esModule: true,
  get default() {
    return mockConstants;
  },
}));

function charger(sdk) {
  let mod;
  jest.isolateModules(() => {
    if (sdk === 'absent') {
      jest.doMock('@stripe/stripe-react-native', () => {
        throw new Error('module natif absent');
      });
    } else if (sdk) {
      jest.doMock('@stripe/stripe-react-native', () => sdk);
    }
    mod = require('../services/stripeNative');
  });
  return mod;
}

function sdkFactice(handleNextAction) {
  const StripeProvider = ({ children }) => children;
  return {
    StripeProvider,
    CardField: 'CardField',
    CardForm: 'CardForm',
    useStripe: () => ({ handleNextAction, createPaymentMethod: jest.fn() }),
  };
}

afterEach(() => jest.resetModules());

describe('services/stripeNative', () => {
  it('Expo Go : aucun natif, fournisseur neutre, useStripe rend null', () => {
    mockConstants = { executionEnvironment: 'storeClient' };
    const m = charger(sdkFactice(jest.fn()));
    expect(m.StripeAvailable).toBe(false);
    expect(m.useStripe()).toBeNull();
    expect(m.CardField).toBeNull();
    expect(m.CardForm).toBeNull();
    expect(m.StripeProvider({ children: 'enfant' })).toBe('enfant');
  });

  it('Expo Go ancien signal (appOwnership) : aussi neutre', () => {
    mockConstants = { appOwnership: 'expo' };
    expect(charger(sdkFactice(jest.fn())).StripeAvailable).toBe(false);
  });

  it('build natif sans module lié : repli neutre sans planter', () => {
    mockConstants = { executionEnvironment: 'standalone' };
    const m = charger('absent');
    expect(m.StripeAvailable).toBe(false);
    expect(m.useStripe()).toBeNull();
  });

  it('build natif : expose le SDK (paiement carte actif)', () => {
    mockConstants = { executionEnvironment: 'standalone' };
    const sdk = sdkFactice(jest.fn());
    const m = charger(sdk);
    expect(m.StripeAvailable).toBe(true);
    expect(m.StripeProvider).toBe(sdk.StripeProvider);
    expect(m.CardField).toBe('CardField');
    expect(typeof m.useStripe().createPaymentMethod).toBe('function');
  });

  it('3DS annulé : l’erreur Canceled du SDK parvient intacte à l’appelant', async () => {
    mockConstants = { executionEnvironment: 'standalone' };
    const annule = { error: { code: 'Canceled', message: 'The payment has been canceled' } };
    const handleNextAction = jest.fn().mockResolvedValue(annule);
    const m = charger(sdkFactice(handleNextAction));
    const res = await m
      .useStripe()
      .handleNextAction('pi_1_secret_2', 'pearl-list://stripe-redirect');
    expect(handleNextAction).toHaveBeenCalledWith('pi_1_secret_2', 'pearl-list://stripe-redirect');
    expect(res.error.code).toBe('Canceled');
    expect(res.paymentIntent).toBeUndefined();
  });
});
