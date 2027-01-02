// Précision facultative d'un article (« demi-écrémé ») : gardée partout, jamais mêlée au nom.
import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

jest.mock('react-native', () => {
  const { createElement } = jest.requireActual('react');
  // Balise native : seuls le texte lu et la ligne grise comptent ici.
  const el = (nom) => ({ style, accessibilityLabel, children }) => createElement(nom, { 'data-lu': accessibilityLabel, 'data-gris': style && style.id }, children);
  const valeur = () => ({ setValue() {}, interpolate: () => 1 });
  return {
    View: el('View'), Text: el('Text'), TextInput: 'TextInput', Pressable: el('Pressable'), TouchableOpacity: el('TouchableOpacity'), ScrollView: el('ScrollView'),
    useWindowDimensions: () => ({ height: 800 }),
    Animated: { View: el('AnimatedView'), Value: function V() { return valeur(); }, timing: () => ({ start() {}, stop() {} }) },
  };
});
let mockPaquet = null;
jest.mock('../lib/menus/shopping', () => {
  const vrai = jest.requireActual('../lib/menus/shopping');
  return { ...vrai, listItemPack: (...a) => mockPaquet || vrai.listItemPack(...a) };
});
jest.mock('../components/ui/ImageCache', () => 'ImageCache');
jest.mock('../components/ui/marche', () => ({ TYPO: { corps: {} }, MARCHE: {} }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../components/commun/lstyles', () => ({ lstyles: { itemPack: { id: 'itemPack' } } }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/anim', () => ({ usePop: () => 1, useMouvementReduit: () => true, DUREES: {}, SORTIE: null }));
jest.mock('../screens/list/FeuilleListes', () => ({ TeteFeuille: 'TeteFeuille' }));

import { fusionnerArticles, fusionnerSynchro, memeContenuListe, precisionPropre } from '../lib/fusionListe';
import { ajouterArticle } from '../lib/rechercheGlobale';
import { toListItems } from '../lib/menus/shopping';
import {
  appliquerOps, articlesAComparer, cleAjout, fusionConflit, opsArticleRecu, partagePrecisable, preciser, renommerArticle,
  restaurerArticles, retirerArticles,
} from '../screens/list/logiqueListe';
import LigneArticle from '../screens/list/LigneArticle';
import { FeuilleConfier } from '../screens/list/Personnes';

const t = (k) => k;
const lait = (x = {}) => ({ id: 'a', name: 'Lait', qty: 1, unit: 'u', crossed: false, selected: true, ...x });
const P = { precision: 'demi-écrémé' };

describe('valeur', () => {
  test('une ligne, rognée, 60 caractères au plus', () => {
    expect(precisionPropre('  bien \n mûres ')).toBe('bien mûres');
    expect(precisionPropre('x'.repeat(80))).toHaveLength(60);
    expect([undefined, null, 4, '  '].map(precisionPropre)).toEqual(['', '', '', '']);
  });
  test('posée, changée, retirée ; le nom ne bouge pas', () => {
    expect(preciser(lait(), ' demi-écrémé ')).toEqual(lait(P));
    expect('precision' in preciser(lait(P), '')).toBe(false);
  });
});

describe('conservée', () => {
  test('renommage, fusion de deux lignes, suppression annulée', () => {
    expect(renommerArticle([lait(P)], 'a', 'lait entier')[0]).toEqual(lait({ ...P, name: 'Lait entier' }));
    const deux = [lait(), lait({ id: 'b', name: 'Lai', ...P })];
    expect(renommerArticle(deux, 'a', 'Lai')).toEqual([lait({ name: 'Lai', qty: 2, ...P })]);
    const { items, retires } = retirerArticles([lait(P)], () => true);
    expect(restaurerArticles(items, retires)).toEqual([lait(P)]);
  });
  test('même article ajouté de nouveau (saisie, recherche, Menus), acheté ou non : une ligne, précision gardée', () => {
    for (const crossed of [false, true]) {
      const r = fusionnerArticles([lait({ ...P, crossed })], [{ name: 'laits', qty: 1, unit: 'u' }]);
      expect(r).toHaveLength(1);
      expect(r[0].precision).toBe('demi-écrémé');
      expect(ajouterArticle([lait({ ...P, crossed })], 'lait').items).toMatchObject([P]);
      expect(toListItems([{ key: 'lait', qty: 1, packs: 1 }], () => 'Lait', [lait({ ...P, crossed })]).items).toMatchObject([P]);
    }
  });
  test('jamais dans le nom envoyé aux boutiques ni dans la clé de doublon', () => {
    expect(articlesAComparer([lait(P)], {})[0].name).toBe('Lait');
    expect(JSON.stringify(articlesAComparer([lait(P)], {}))).not.toContain('demi');
    expect(cleAjout(lait(P))).toBe(cleAjout(lait()));
  });
});

describe('fusion entre deux appareils', () => {
  test('précision changée d’un côté, quantité de l’autre : les deux ; retirée : reste retirée', () => {
    expect(fusionnerSynchro([lait({ qty: 3 })], [lait(P)], [lait()])[0]).toMatchObject({ qty: 3, ...P });
    expect(fusionnerSynchro([lait(P)], [lait({ crossed: true })], [lait()])[0]).toMatchObject({ crossed: true, ...P });
    expect('precision' in fusionnerSynchro([lait()], [lait({ ...P, qty: 2 })], [lait(P)])[0]).toBe(false);
  });
  test('changée des deux côtés : celle d’ici, comme la quantité', () => {
    expect(fusionnerSynchro([lait({ precision: 'entier' })], [lait(P)], [lait()])[0].precision).toBe('entier');
  });
  test('première lecture, ajout des deux côtés, conflit sans base : celle qui existe est gardée', () => {
    expect(fusionnerSynchro([lait({ precision: '' })], [lait(P)], null)[0]).toMatchObject(P);
    expect(fusionnerSynchro([lait()], [lait({ id: 'z', ...P })], [])[0]).toMatchObject(P);
    expect(fusionConflit([lait()], [lait(P)])[0]).toMatchObject(P);
    expect(fusionConflit([lait()], [lait({ ...P, crossed: true, crossedAt: 9 })])[0]).toMatchObject({ ...P, crossed: true });
  });
  test('article supprimé ailleurs mais précisé ici : gardé', () => {
    expect(fusionnerSynchro([lait(P)], [], [lait()])).toHaveLength(1);
  });
  test('une précision vide vaut absente : aucun renvoi sans fin', () => {
    expect(memeContenuListe([lait()], [lait({ precision: '' })])).toBe(true);
    expect(memeContenuListe([lait()], [lait(P)])).toBe(false);
  });
});

describe('liste reçue', () => {
  const liste = { can_edit: true, precisions: true };
  test('permise seulement si le serveur la connaît et si la liste est modifiable', () => {
    expect([liste, { can_edit: true }, { precisions: true }, null].map(partagePrecisable)).toEqual([true, false, false, false]);
  });
  test('opération precision seulement si elle a changé, avec la personne choisie', () => {
    expect(opsArticleRecu(lait(), liste, { precision: ' demi-écrémé ', qui: 7 })).toEqual([
      { op: 'precision', name: 'Lait', unit: 'u', precision: 'demi-écrémé' }, { op: 'assign', name: 'Lait', unit: 'u', to: 7 },
    ]);
    expect(opsArticleRecu(lait(P), liste, { precision: '' })).toEqual([{ op: 'precision', name: 'Lait', unit: 'u', precision: '' }]);
    expect(opsArticleRecu(lait(P), liste, { precision: 'demi-écrémé' })).toEqual([]);
    expect(opsArticleRecu(lait(), { can_edit: true }, { precision: 'x' })).toEqual([]);
  });
  test('appliquée tout de suite ; quantité, coche et nouvel ajout la gardent', () => {
    let r = appliquerOps([lait()], [{ op: 'precision', name: 'LAIT', precision: 'demi-écrémé' }]);
    r = appliquerOps(r, [{ op: 'qty', name: 'Lait', qty: 3 }, { op: 'toggle', name: 'Lait', crossed: true }, { op: 'add', item: { name: 'Lait' } }]);
    expect(r[0]).toMatchObject({ ...P, crossed: false });
    expect('precision' in appliquerOps(r, [{ op: 'precision', name: 'Lait', precision: '' }])[0]).toBe(false);
    expect(appliquerOps([], [{ op: 'add', item: { name: 'Lait', ...P } }])[0]).toMatchObject(P);
  });
  test('même nom dans deux unités : départagé par l’unité', () => {
    const r = appliquerOps([lait(), lait({ id: 'b', unit: 'L' })], [{ op: 'precision', name: 'Lait', unit: 'L', precision: 'bio' }]);
    expect(r.map((x) => x.precision)).toEqual([undefined, 'bio']);
  });
});

describe('affichage', () => {
  let erreurs;
  beforeAll(() => { erreurs = jest.spyOn(console, 'error').mockImplementation(() => {}); }); // balises natives inconnues du rendu web
  afterAll(() => erreurs.mockRestore());
  const ligne = (item, plus) => renderToStaticMarkup(<LigneArticle item={item} t={t} tMenus={t} langue="fr" {...plus} />);
  const grise = (html) => (html.match(/<Text[^>]*data-gris="itemPack"[^>]*>([^<]*)</) || [])[1];
  test('ligne grise sous le nom : à acheter, cochée et en lecture seule ; rien quand elle est vide', () => {
    expect(grise(ligne(lait(P)))).toBe('demi-écrémé');
    expect(grise(ligne(lait({ ...P, crossed: true })))).toBe('demi-écrémé');
    expect(grise(ligne(lait(P), { readOnly: true }))).toBe('demi-écrémé');
    expect(grise(ligne(lait()))).toBeUndefined();
  });
  test('détail du paquet et précision sur la même ligne', () => {
    mockPaquet = { name: 'Lait', detail: '1 brique' };
    expect(grise(ligne(lait(P)))).toBe('1 brique · demi-écrémé');
    expect(grise(ligne(lait()))).toBe('1 brique');
    mockPaquet = null;
  });
  test('lue par le lecteur d’écran', () => {
    expect(ligne(lait(P), { onOpenEdit: () => {} })).toMatch(/listScreen\.editItem, Lait, demi-écrémé, /);
  });
  test('LigneArticle reste mémoïsée', () => {
    expect(LigneArticle.$$typeof).toBe(Symbol.for('react.memo'));
  });
});

// Arbre déplié : tous les éléments, composants de fonction rendus.
const deplier = (n, out = []) => {
  if (Array.isArray(n)) n.forEach((x) => deplier(x, out));
  else if (n && typeof n === 'object') {
    if (typeof n.type === 'function') deplier(n.type(n.props), out);
    else { out.push(n); deplier(n.props.children, out); }
  }
  return out;
};

describe('feuille d’un article reçu', () => {
  const champ = (plus) => deplier(<FeuilleConfier t={t} nom="Lait" personnes={[]} moi={1} choisie={null} onChoisir={() => {}} onFermer={() => {}} {...plus} />).find((e) => e.type === 'TextInput');
  test('champ facultatif : la frappe reste dans la référence, Enregistrer valide', () => {
    const precisionRef = { current: 'bio' };
    const onEnregistrer = jest.fn();
    const c = champ({ precisionRef, onEnregistrer });
    expect(c.props).toMatchObject({ defaultValue: 'bio', maxLength: 60, placeholder: 'listScreen.precisionExemple' });
    expect(c.props.value).toBeUndefined();
    c.props.onChangeText('entier');
    expect(precisionRef.current).toBe('entier');
    c.props.onSubmitEditing();
    expect(onEnregistrer).toHaveBeenCalledTimes(1);
  });
  test('serveur qui ne la connaît pas : aucun champ', () => {
    expect(champ()).toBeUndefined();
  });
});

test('ListScreen : précision notée à l’ouverture, écrite par Enregistrer seulement', () => {
  const src = fs.readFileSync(path.join(__dirname, '../screens/list/ListScreen.js'), 'utf8');
  expect(src).toMatch(/precision !== editOrigRef\.current\.precision\)\s*setItems\(prev => prev\.map\(it => \(it && it\.id === editId \? preciser/);
  expect(src).toMatch(/onOpenEdit=\{personnes\.length > 0 \|\| precisable \? ouvrirConfier/);
  // Première personne qui accepte : ma propre liste s’ouvre même si une liste nommée était affichée.
  expect(src).toMatch(/if \(monId == null\) getMyList\(\)\.then\(noterMembres\)/);
});

test('textes dans les 13 langues, sans tiret long', () => {
  const dir = path.join(__dirname, '../locales');
  const langues = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  expect(langues).toHaveLength(13);
  const exemples = langues.map((f) => {
    const { precision, precisionExemple } = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).listScreen;
    expect(precision).toBeTruthy();
    expect(precisionExemple).not.toMatch(/[–—]/);
    return precisionExemple;
  });
  expect(new Set(exemples).size).toBe(13);
});
