import { poserAlignementArabe, _reinitialiserPourTests } from '../components/ui/alignementArabe';

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useContext: (c) => c.valeur,
}));

// Même forme que l'objet `react-native` de l'app construite : des accesseurs, sans écriture possible.
function fauxRN({ isRTL, OS = 'ios', imbrique = false }) {
  const Texte = () => null;
  const Saisie = Object.assign(() => null, { State: { champ: 1 } });
  return {
    Texte,
    Saisie,
    I18nManager: { isRTL },
    Platform: { OS },
    get Text() { return Texte; },
    get TextInput() { return Saisie; },
    get unstable_TextAncestorContext() { return { valeur: imbrique }; },
  };
}
const aplati = (x) => Object.assign({}, ...[x].flat(Infinity).filter(Boolean));

beforeEach(() => _reinitialiserPourTests());

test('hors arabe : Text et TextInput restent ceux de React Native', () => {
  const RN = fauxRN({ isRTL: false });
  expect(poserAlignementArabe(RN)).toBe(false);
  expect(RN.Text).toBe(RN.Texte);
  expect(RN.TextInput).toBe(RN.Saisie);
});

test('en arabe : le remplacement est réellement pris, le centré reste centré', () => {
  const RN = fauxRN({ isRTL: true });
  expect(poserAlignementArabe(RN)).toBe(true);
  expect(RN.Text).not.toBe(RN.Texte);
  const rendu = RN.Text({ style: { fontSize: 14 }, children: 'بيض' });
  expect(rendu.type).toBe(RN.Texte);
  expect(rendu.props.children).toBe('بيض');
  expect(aplati(rendu.props.style)).toEqual({ textAlign: 'left', fontSize: 14 });
  expect(aplati(RN.Text({ style: { textAlign: 'center' } }).props.style).textAlign).toBe('center');
});

test('un texte dans un autre texte suit son parent', () => {
  const RN = fauxRN({ isRTL: true, imbrique: true });
  poserAlignementArabe(RN);
  expect(RN.Text({ children: 'x' }).props.style).toBeUndefined();
});

test('champ de saisie : à droite sur iOS, inchangé sur Android', () => {
  const ios = fauxRN({ isRTL: true });
  poserAlignementArabe(ios);
  expect(aplati(ios.TextInput({}).props.style).textAlign).toBe('right');
  expect(ios.TextInput.State).toEqual({ champ: 1 });
  _reinitialiserPourTests();
  const android = fauxRN({ isRTL: true, OS: 'android' });
  poserAlignementArabe(android);
  expect(android.TextInput).toBe(android.Saisie);
});
