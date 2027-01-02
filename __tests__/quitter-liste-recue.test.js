// « Quitter la liste » : geste sur chaque liste reçue principale, confirmé ; rien ne change si le serveur refuse.
import fs from 'fs';
import path from 'path';
import React from 'react';

jest.mock('react-native', () => ({ Alert: { alert: jest.fn() }, View: 'View', Text: 'Text', TextInput: 'TextInput', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView' }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));
jest.mock('../components/commun/lstyles', () => ({ lstyles: {} }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/TexteEquilibre', () => 'TexteEquilibre');
jest.mock('../services/api', () => ({ apiGet: jest.fn(), apiPost: jest.fn(), apiDelete: jest.fn(), apiJsonWithStatus: jest.fn(async () => ({ ok: true, status: 200, data: null })) }));

import { Alert } from 'react-native';
import FeuilleListes from '../screens/list/FeuilleListes';
import { listesRecues } from '../screens/list/logiqueListe';
import { quitterListe } from '../services/sharedLists';
import { apiJsonWithStatus } from '../services/api';

const t = (k, o) => (o && o.name ? `${k}:${o.name}` : k);
const partages = [
  { share_id: 1, owner: { id: 7, name: 'Ana' }, items: [], named_lists: [{ id: 'n', name: 'Fête', items: [] }] },
  { share_id: 12, owner: { id: 8, name: 'Léo' }, items: [] },
];
const deplier = (n, out = []) => {
  if (Array.isArray(n)) n.forEach((x) => deplier(x, out));
  else if (n && typeof n === 'object') {
    if (typeof n.type === 'function') deplier(n.type(n.props), out);
    else { out.push(n); deplier(n.props.children, out); }
  }
  return out;
};

beforeEach(() => Alert.alert.mockClear());

test('un bouton par liste reçue principale, aucun sur ses listes nommées ; rien avant la confirmation', () => {
  const onQuitter = jest.fn();
  const recues = listesRecues(partages);
  expect(recues).toHaveLength(3);
  const boutons = deplier(<FeuilleListes t={t} mode="listes" myLists={[]} sharedLists={recues} onQuitter={onQuitter} />)
    .filter((e) => String(e.props.accessibilityLabel).startsWith('listScreen.quitterListe'));
  expect(boutons.map((b) => b.props.accessibilityLabel)).toEqual(['listScreen.quitterListe, Ana', 'listScreen.quitterListe, Léo']);
  boutons[0].props.onPress();
  expect(onQuitter).not.toHaveBeenCalled();
  const [, message, choix] = Alert.alert.mock.calls[0];
  expect(message).toBe('listScreen.quitterListeMsg:Ana');
  expect(choix[0].style).toBe('cancel');
  choix[1].onPress();
  expect(onQuitter).toHaveBeenCalledWith(recues[0]);
});

test('route du serveur', async () => {
  await quitterListe(7);
  expect(apiJsonWithStatus).toHaveBeenCalledWith('POST', '/users/list-share/leave/', { owner_id: 7 });
});

// La fonction de l'écran, telle quelle.
const src = fs.readFileSync(path.join(__dirname, '../screens/list/ListScreen.js'), 'utf8').replace(/\r/g, '');
const debut = src.indexOf('const quitterRecue = async');
const corps = src.slice(debut, src.indexOf('\n  };\n', debut) + 5);
const ecran = (reponse, vue) => {
  const e = { lists: partages, numero: { current: 0 }, garder: jest.fn(), bascule: jest.fn() };
  // eslint-disable-next-line no-new-func
  e.quitter = new Function('quitterListe', 'Alert', 't', 'numeroOpsRef', 'garderRecues', 'recuesRef', 'viewingShareIdRef', 'switchOwnListRef', 'DEFAULT_LIST_ID', 'setSharedLists',
    `${corps}\nreturn quitterRecue;`)(reponse, Alert, t, e.numero, e.garder, { current: partages }, { current: vue }, { current: e.bascule }, 'default', (f) => { e.lists = f(e.lists); });
  return e;
};
const ids = (l) => l.map((x) => x.share_id);

test.each([['la liste', 1, 1], ['une de ses listes nommées', '1:n', 1], ['une autre liste reçue', 12, 0], ['la mienne', null, 0]])('quittée en regardant %s', async (_, vue, retours) => {
  const e = ecran(async () => ({ ok: true, status: 200, data: { status: true } }), vue);
  await e.quitter(partages[0]);
  expect(ids(e.lists)).toEqual([12]);
  expect(ids(e.garder.mock.calls[0][0])).toEqual([12]); // copie de l'appareil
  expect(e.numero.current).toBe(1); // lecture déjà partie ignorée
  expect(e.bascule.mock.calls).toEqual(retours ? [['default']] : []);
  expect(Alert.alert).not.toHaveBeenCalled();
});

test.each([
  ['404 (serveur plus ancien)', async () => ({ ok: false, status: 404, data: null })],
  ['hors connexion', async () => { throw new Error('reseau'); }],
])('%s : message, rien ne change', async (_, reponse) => {
  const e = ecran(reponse, 1);
  await e.quitter(partages[0]);
  expect(Alert.alert).toHaveBeenCalledWith('listScreen.shareFailedTitle', 'listScreen.shareActionFailed');
  expect(e.lists).toBe(partages);
  expect(e.garder).not.toHaveBeenCalled();
  expect(e.bascule).not.toHaveBeenCalled();
});

test('textes dans les 13 langues, avec le nom de la personne', () => {
  const dir = path.join(__dirname, '../locales');
  const langues = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  expect(langues).toHaveLength(13);
  for (const f of langues) {
    const l = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).listScreen;
    expect(l.quitterListe && l.quitter).toBeTruthy();
    expect(l.quitterListeMsg).toContain('{{name}}');
    expect(l.quitterListe + l.quitterListeMsg + l.quitter).not.toMatch(/[–—]/);
  }
});
