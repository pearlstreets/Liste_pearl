// Profil (C7) : liens typés vers les onglets, cache des chargements, carnet
// d'adresses, sélecteur de langue partagé, aucune fonction perdue.
jest.mock('react-native', () => ({
  FlatList: 'FlatList',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  Image: 'Image',
  View: 'View',
  StyleSheet: { create: (x) => x, hairlineWidth: 1 },
  DeviceEventEmitter: { emit: jest.fn(), addListener: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() } }));
jest.mock('../assets/icon.png', () => 1);
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TAILLES: { marge: 20 } }));
jest.mock('../components/commun/theme', () => ({ THEME: { terra: '#000' } }));

const fs = require('fs');
const path = require('path');
const { lienVers, ouvrirLien, DELAI_SECOURS_PARTAGE, EVT_OUVRIR_MES_COMMANDES, EVT_OUVRIR_FAVORIS, EVT_OUVRIR_DEMANDES_PARTAGE } = require('../screens/profile/navigationInterne');
const { doitRecharger, toutCharger, DUREE_CACHE_PROFIL } = require('../screens/profile/modales/chargement');
const A = require('../screens/profile/modales/adresseLogique');
const { nomLangue, drapeauLangue, estLangueCourante } = require('../components/commun/SelecteurLangue');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function faux() {
  const appels = [];
  const emis = [];
  const nav = { navigate: (n, p) => appels.push([n, p]) };
  const emetteur = { emit: (e) => emis.push(e) };
  return { appels, emis, nav, emetteur };
}

describe('liens du Profil (navigationInterne)', () => {
  test('Mes commandes : Acheter > Panier, vue commandes, évènement de secours tout de suite', () => {
    const { appels, emis, nav, emetteur } = faux();
    const r = ouvrirLien(nav, 'commandes', { emetteur });
    expect(r.ok).toBe(true);
    expect(appels[0][0]).toBe('acheter');
    expect(appels[0][1]).toMatchObject({ segment: 'panier', vue: 'commandes' });
    expect(typeof appels[0][1].n).toBe('number');
    expect(emis).toEqual([EVT_OUVRIR_MES_COMMANDES]);
  });

  test('Favoris : Acheter sans paramètre + OUVRIR_FAVORIS', () => {
    const { appels, emis, nav, emetteur } = faux();
    ouvrirLien(nav, 'favoris', { emetteur });
    expect(appels).toEqual([['acheter', undefined]]);
    expect(emis).toEqual([EVT_OUVRIR_FAVORIS]);
  });

  test('Partage : Ma liste ouvrir=partage, évènement différé et annulable', () => {
    const { appels, emis, nav, emetteur } = faux();
    let rappel = null;
    let delai = null;
    const r = ouvrirLien(nav, 'partage', { emetteur, planifier: (f, d) => { rappel = f; delai = d; return 1; }, deplanifier: () => { rappel = null; } });
    expect(appels[0][0]).toBe('myList');
    expect(appels[0][1]).toMatchObject({ ouvrir: 'partage' });
    expect(emis).toEqual([]);
    expect(delai).toBe(DELAI_SECOURS_PARTAGE);
    rappel();
    expect(emis).toEqual([EVT_OUVRIR_DEMANDES_PARTAGE]);
    const r2 = ouvrirLien(nav, 'partage', { emetteur, planifier: (f) => { rappel = f; return 2; }, deplanifier: () => { rappel = null; } });
    r2.annuler();
    expect(rappel).toBeNull();
    expect(typeof r.annuler).toBe('function');
  });

  test('Retour au Panier : ancien nom cart (redirigé vers Acheter > Panier par app/onglets)', () => {
    const { appels, emis, nav, emetteur } = faux();
    ouvrirLien(nav, 'panier', { emetteur });
    expect(appels[0][0]).toBe('acheter');
    expect(appels[0][1].segment).toBe('panier');
    expect(emis).toEqual([]);
  });

  test('navigation en échec ou cible inconnue : ok faux, aucun évènement, ne lève pas', () => {
    const { emis, emetteur } = faux();
    const nav = { navigate: () => { throw new Error('x'); } };
    expect(ouvrirLien(nav, 'commandes', { emetteur }).ok).toBe(false);
    expect(ouvrirLien(null, 'commandes', { emetteur }).ok).toBe(false);
    expect(ouvrirLien(faux().nav, 'inconnu', { emetteur }).ok).toBe(false);
    expect(lienVers('inconnu')).toBeNull();
    expect(emis).toEqual([]);
  });
});

describe('cache des chargements (60 s)', () => {
  test('relit si jamais lu, forcé, périmé ou horloge reculée', () => {
    expect(doitRecharger(0, 1000)).toBe(true);
    expect(doitRecharger(1000, 1000 + DUREE_CACHE_PROFIL - 1)).toBe(false);
    expect(doitRecharger(1000, 1000 + DUREE_CACHE_PROFIL)).toBe(true);
    expect(doitRecharger(1000, 1001, true)).toBe(true);
    expect(doitRecharger(5000, 1000)).toBe(true);
    expect(doitRecharger(undefined, 1000)).toBe(true);
  });

  test('toutCharger : en parallèle, un échec n arrête pas les autres', async () => {
    const vus = [];
    await toutCharger([
      async () => vus.push('a'),
      () => { throw new Error('sync'); },
      async () => { throw new Error('async'); },
      async () => vus.push('d'),
      null,
    ]);
    expect(vus.sort()).toEqual(['a', 'd']);
    await expect(toutCharger(undefined)).resolves.toEqual([]);
  });
});

describe('carnet d adresses', () => {
  test('formulaire depuis une adresse ancienne ou incomplète', () => {
    const f = A.formulaireDepuisAdresse({ id: 3, first_name: 'Ana', city: 'Paris', address_type: 'office', lat: 0 });
    expect(f.first_name).toBe('Ana');
    expect(f.phone_code).toBe('+33');
    expect(f.address_type).toBe('home');
    expect(f.countryFlag).toBe('FR');
    expect(f.lat).toBe(0);
    expect(f.lang).toBeNull();
    expect(A.formulaireDepuisAdresse(null)).toMatchObject({ first_name: '', address_type: 'home' });
  });

  test('champs obligatoires et corps envoyé nettoyé', () => {
    expect(A.adresseComplete(A.FORMULAIRE_ADRESSE_VIDE)).toBe(false);
    const f = { ...A.FORMULAIRE_ADRESSE_VIDE, first_name: ' Léa ', house_building: ' 3 rue X ', city: ' Lyon ', phone_code: ' ', address_type: 'work' };
    expect(A.adresseComplete(f)).toBe(true);
    const c = A.corpsAdresse(f);
    expect(c).toMatchObject({ first_name: 'Léa', house_building: '3 rue X', city: 'Lyon', phone_code: '+33', address_type: 'work', countryFlag: 'FR' });
  });

  test('adresse par défaut, adresse d inscription, choix par défaut par id', () => {
    const l = [{ id: 1 }, { id: 2, is_default: true }, null];
    expect(A.adresseParDefaut(l).id).toBe(2);
    expect(A.adresseParDefaut([{ id: 7 }]).id).toBe(7);
    expect(A.adresseParDefaut(null)).toBeNull();
    expect(A.adresseInscription({ manualAddress: { address1: '1 rue A', postalCode: '75001', city: 'Paris' } })).toBe('1 rue A, 75001, Paris');
    expect(A.adresseInscription(null)).toBe('');
    expect(A.marquerParDefaut([{ id: 1, is_default: true }, { id: 2 }], 2).map((a) => a.is_default)).toEqual([false, true]);
  });
});

describe('sélecteur de langue partagé', () => {
  test('nom et drapeau, repli sur le code et le globe', () => {
    expect(nomLangue('fr')).toBe('Français');
    expect(nomLangue('xx')).toBe('xx');
    expect(drapeauLangue('ja')).toBe('🇯🇵');
    expect(drapeauLangue('xx')).toBe('🌐');
  });
  test('langue courante : égalité (connexion) ou préfixe (Profil)', () => {
    expect(estLangueCourante('fr', 'fr')).toBe(true);
    expect(estLangueCourante('fr-FR', 'fr')).toBe(false);
    expect(estLangueCourante('fr-FR', 'fr', true)).toBe(true);
    expect(estLangueCourante(undefined, 'fr', true)).toBe(false);
  });
});

describe('aucune fonction perdue (sources)', () => {
  const profil = lire('screens/profile/ProfileScreen.js');
  const langue = lire('screens/profile/modales/ModaleLangue.js');
  const adresses = lire('screens/profile/modales/ModaleAdresses.js');

  test('déconnexion : alerte des données non sauvegardées et évènements gardés', () => {
    expect(profil).toContain('listerDonneesNonSauvegardees');
    expect(profil).toContain("t('profile.logoutUnsavedMsg'");
    for (const type of ['menus', 'photos', 'listes', 'panier', 'muscu', 'photosSuivi']) expect(profil).toMatch(new RegExp(`\\b${type}:`));
    expect((profil.match(/USER_DATA_CLEARED/g) || []).length).toBe(2);
    expect((profil.match(/CART_COUNT_CHANGED/g) || []).length).toBe(2);
    expect(profil).toContain('apiDeleteAccount');
  });

  test('anciens évènements exportés et écouteur des adresses gardé', () => {
    expect(profil).toMatch(/export \{ EVT_OUVRIR_MES_COMMANDES, EVT_OUVRIR_FAVORIS, EVT_OUVRIR_DEMANDES_PARTAGE, EVT_OUVRIR_ADRESSES \}/);
    expect(profil).toContain('addListener(EVT_OUVRIR_ADRESSES');
    expect(profil).toContain("emit('OPEN_AUTH')");
  });

  test('KYC pro : 5 documents ; Pearl One ; livreur ; paiement', () => {
    for (const k of ['kbiss_status', 'iban_status', 'identityCardFront_status', 'identityCardBack_status', 'proofOfAddress_status']) expect(profil).toContain(k);
    expect(profil).toContain('<CartePearlOne integre connecte={!!isAuth} />');
    expect(profil).toContain('ModaleLivreur');
    expect(profil).toContain('PaymentMethodsModal');
    expect(profil).not.toMatch(/OrderSteps/);
  });

  test('langue : rechargement sur le Profil ; adresses : géoloc et Photon', () => {
    expect(langue).toContain("definirOngletApresRechargement('profile')");
    expect(langue).toContain("AsyncStorage.setItem('APP_LANGUAGE'");
    expect(adresses).toContain('fetchPhotonSuggestions');
    expect(adresses).toContain('reverseGeocodeAsync');
    expect(langue).toContain('<SelecteurLangue');
  });

  test('groupes dans l ordre : Mes achats, Mon compte, Préférences, Plus', () => {
    const ordre = ["'profile.groupeAchats'", "'profile.groupeCompte'", "'profile.preferences'", "'profile.groupePlus'"].map((k) => profil.indexOf(k));
    ordre.forEach((i) => expect(i).toBeGreaterThan(-1));
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    // Plus de groupe « Mes listes » ni de carte Pearl One isolée.
    expect(profil).not.toContain("'profile.groupeListes'");
    expect(profil).not.toMatch(/<CartePearlOne \/>/);
  });

  test('Mes commandes : visible avec ou sans compte, connexion demandée sans compte', () => {
    expect((profil.match(/'profile\.myOrders'/g) || []).length).toBe(1);
    expect(profil).toContain('onPress={isAuth ? ouvrirCommandes : demanderConnexion}');
    const debut = profil.indexOf("'profile.groupeAchats'");
    const fin = profil.indexOf("'profile.groupeCompte'");
    const achats = profil.slice(debut, fin);
    expect(achats).toContain("'profile.myOrders'");
    expect(achats).toContain("t('tabs.favorites')");
  });

  test('invité : une seule action pleine, inscription en lien', () => {
    expect(profil).toContain('psDisponible ? profStyles.guestHeroBtnAlt : profStyles.guestHeroBtn');
    expect(profil).toContain("emit('OPEN_AUTH', { signup: true })");
  });

  test('aucun minuteur 350 ms de navigation dans le Profil', () => {
    expect(profil).not.toMatch(/setTimeout\([^)]*350/);
    expect(profil).not.toContain('allerVers');
  });
});
