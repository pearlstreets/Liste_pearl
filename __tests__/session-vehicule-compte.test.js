// « Rester connecté » après une inscription, et véhicule du drive oublié au changement de compte.
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { preparerCompte, effacerCopiesAffichage, EVENEMENT_CHANGEMENT_COMPTE } from '../lib/changementCompte';
import { KEY_DERNIERE_RECEPTION } from '../screens/cart/parcours/memoireCommande';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: jest.fn() } }));
jest.mock('../lib/shopsCache', () => ({}));

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const VEHICULE = JSON.stringify({ mode: 'collect', driveOn: true, drive: { plaque: 'AB-123-CD', vehicule: 'Clio', place: '4' } });

beforeEach(() => AsyncStorage.clear());

test('inscription, Google et Apple (sans la case) : la session est gardée ; la case ne compte qu’avec le mot de passe', () => {
  const src = lire('screens/auth/AuthScreen.js');
  const bloc = (nom) => src.slice(src.indexOf(`const ${nom} = async`), src.indexOf('onLogin();', src.indexOf(`const ${nom} = async`)));
  for (const nom of ['finirInscription', 'connexionSocialeFinie'])
    expect(bloc(nom)).toContain("AsyncStorage.setItem(KEY_RESTER_CONNECTE, 'true')");
  expect(bloc('finirConnexion')).toContain("resterConnecte ? 'true' : 'false'");
});

test('autre compte sans déconnexion : véhicule effacé ; même compte : gardé', async () => {
  await preparerCompte(1);
  await AsyncStorage.setItem(KEY_DERNIERE_RECEPTION, VEHICULE);
  await preparerCompte(1);
  expect(await AsyncStorage.getItem(KEY_DERNIERE_RECEPTION)).toBe(VEHICULE);
  await preparerCompte(2);
  expect(await AsyncStorage.getItem(KEY_DERNIERE_RECEPTION)).toBeNull();
});

test('déconnexion : véhicule effacé de l’appareil, et du panier resté ouvert dans les deux cas', async () => {
  await AsyncStorage.setItem(KEY_DERNIERE_RECEPTION, VEHICULE);
  await effacerCopiesAffichage();
  expect(await AsyncStorage.getItem(KEY_DERNIERE_RECEPTION)).toBeNull();
  const auth = lire('services/auth.js');
  expect(auth.slice(auth.indexOf('export async function clearLocalUserData'))).toContain('await effacerCopiesAffichage();');
  expect(EVENEMENT_CHANGEMENT_COMPTE).toBe('COMPTE_CHANGE');
  const src = lire('screens/cart/CartScreen.js');
  const debut = src.indexOf("['USER_DATA_CLEARED', EVENEMENT_CHANGEMENT_COMPTE]");
  const bloc = src.slice(debut, src.indexOf('subs.forEach', debut));
  expect(debut).toBeGreaterThan(0);
  for (const s of ['receptionMemoRef.current = null', 'setReceptionMemo(null)', "setVehicule({ plaque: '', vehicule: '', place: '' })", 'setDriveOn(false)'])
    expect(bloc).toContain(s);
});
