// « Qui s'en occupe ? » : choix d'une personne, pastille, traductions dans toutes les langues.
import fs from 'fs';
import path from 'path';

jest.mock('react-native', () => ({
  View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', useWindowDimensions: () => ({ height: 800 }),
}));
jest.mock('../components/ui/ImageCache', () => 'ImageCache');
jest.mock('../components/ui/marche', () => ({ TYPO: { corps: {} } }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../components/commun/lstyles', () => ({ lstyles: { suggestAvatar: {}, modalBox: {} } }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../screens/list/FeuilleListes', () => ({ TeteFeuille: 'TeteFeuille' }));

import { FeuilleConfier, PastillePersonne } from '../screens/list/Personnes';

// Arbre déplié : tous les éléments, composants de fonction rendus.
const deplier = (n, out = []) => {
  if (Array.isArray(n)) n.forEach((x) => deplier(x, out));
  else if (n && typeof n === 'object') {
    if (typeof n.type === 'function') deplier(n.type(n.props), out);
    else { out.push(n); deplier(n.props.children, out); }
  }
  return out;
};
const LEA = { id: 2, display_name: 'Léa', profileImage: 'https://x/l.jpg' };
const MOI = { id: 1, username: 'moi' };
const TOM = { id: 3, name: 'tom' };
const ouvrir = (plus) => {
  const onChoisir = jest.fn();
  const arbre = deplier(<FeuilleConfier t={(k) => k} nom="Lait" personnes={[LEA, MOI, TOM]} moi={1} choisie={null} onChoisir={onChoisir} onFermer={() => {}} {...plus} />);
  return { onChoisir, arbre, choix: arbre.filter((e) => e.props.accessibilityRole === 'radio') };
};

test('Personne, Moi, puis les autres ; un appui choisit', () => {
  const { choix, onChoisir, arbre } = ouvrir();
  expect(choix.map((c) => c.props.accessibilityLabel)).toEqual(['listeDirect.personne', 'listeDirect.moi', 'Léa', 'tom']);
  choix.forEach((c) => c.props.onPress());
  expect(onChoisir.mock.calls.map((c) => c[0])).toEqual([null, 1, 2, 3]);
  expect(arbre.find((e) => e.type === 'TeteFeuille').props.titre).toBe('listeDirect.qui');
  expect(arbre.some((e) => e.type === 'Text' && e.props.children === 'Lait')).toBe(true);
});
test('la personne choisie est cochée ; partie de la liste : Personne', () => {
  const coches = (choisie) => ouvrir({ choisie }).choix.filter((c) => c.props.accessibilityState.checked).map((c) => c.props.accessibilityLabel);
  expect(coches(2)).toEqual(['Léa']);
  expect(coches(99)).toEqual(['listeDirect.personne']);
  expect(coches(undefined)).toEqual(['listeDirect.personne']);
});
test('photo, sinon initiale', () => {
  expect(deplier(<PastillePersonne personne={LEA} />)[0].type).toBe('ImageCache');
  expect(deplier(<PastillePersonne personne={TOM} petite />).find((e) => e.type === 'Text').props.children).toBe('T');
});
test('textes traduits dans les 13 langues', () => {
  const dir = path.join(__dirname, '..', 'locales');
  const fichiers = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const avec = fichiers.map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).listeDirect).filter(Boolean);
  expect(avec).toHaveLength(13);
  avec.forEach((d) => {
    expect(Object.keys(d).sort()).toEqual(['confieA', 'confieAMoi', 'moi', 'personne', 'qui']);
    expect(d.confieA).toMatch(/\{\{\s*nom\s*\}\}/);
    expect(d.confieAMoi).toBeTruthy();
  });
});
