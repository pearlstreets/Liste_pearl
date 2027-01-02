jest.mock('react-native', () => ({ Alert: { alert: jest.fn() } }), { virtual: false });
jest.mock('../components/ui/ImageCache', () => 'ImageCache');
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TAILLES: {}, RAYON: {}, TYPO: {} }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../components/commun/lstyles', () => ({ lstyles: {} }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/TexteEquilibre', () => 'TexteEquilibre');
jest.mock('../screens/list/InviterParLien', () => 'InviterParLien');
jest.mock('../screens/list/CartePrevenirListe', () => 'CartePrevenirListe');
jest.mock('../screens/list/DemandesPartage', () => ({ DemandesPartageContenu: 'D' }));
jest.mock('../screens/list/FeuilleListes', () => ({ TeteFeuille: 'T', useFocusDiffere: () => {} }));

const { Alert } = require('react-native');
const { confirmerRetrait } = require('../screens/list/FeuillePartage');

const t = (k) => k;

describe('confirmerRetrait', () => {
  beforeEach(() => Alert.alert.mockClear());
  it('demande confirmation et ne retire qu après Retirer', () => {
    const onRetirer = jest.fn();
    confirmerRetrait(t, { user: { username: 'ana', name: 'Ana' } }, onRetirer);
    expect(onRetirer).not.toHaveBeenCalled();
    const boutons = Alert.alert.mock.calls[0][2];
    expect(boutons[0].style).toBe('cancel');
    boutons[1].onPress();
    expect(onRetirer).toHaveBeenCalledWith('ana');
  });
  it('sans pseudo : rien', () => {
    const onRetirer = jest.fn();
    confirmerRetrait(t, { user: {} }, onRetirer);
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});
