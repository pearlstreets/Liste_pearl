import {
  apiPost,
  apiPut,
  apiUpload,
  apiDeleteWithStatus,
  saveTokens,
  clearTokens,
  getTokens,
  apiGet,
  sansFermerLaSession,
} from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearAllMenus,
  hasMuscuData,
  hasMuscuHorsCompte,
  MUSCU_LOG_ARCHIVE_PREFIX,
  MENUS_KEY,
  compterPhotosSuiviPersonnes,
} from '../lib/menus/storage';
import { pseudoAutomatique } from '../lib/pseudoAuto';
import { loadListItems, DEFAULT_LIST_ID } from '../lib/listStore';
import { reconcilierListes } from '../lib/listesCompte';
import { reconcilierFavoris, viderFavoris } from '../lib/favorisCompte';
import { lireFile } from '../lib/fileEnvois';
import { preparerCompte, effacerCopiesAffichage, PREFIXE_ARCHIVE } from '../lib/changementCompte';
import { KEY_FAV_SHOPS, KEY_FAV_PRODUCTS } from '../lib/constants';
import { setSecureItem, removeSecureItem, removeSecureItems, SECURE_KEYS } from './secureStorage';
import { flushMenusSync, resetMenusSyncSession, requestMenusSync } from './menusSync';

const KEY_AUTH = 'KEY_AUTH';
const KEY_PROFILE = 'KEY_PROFILE';

// Statut Pearl One du compte précédent (ou de l'invité) oublié, puis relu pour ce compte, sans retarder
// la connexion. Chargé ici : `auth` reste utilisable sans react-native.
async function relirePearlOne() {
  try {
    const { oublierPearlOne, lireDroitsPearlOne } = require('./pearlOne');
    await oublierPearlOne();
    lireDroitsPearlOne({ forcer: true }).catch(() => {});
  } catch {}
}

// Listes nommées et favoris réunis à la sauvegarde du compte, à faire juste avant le dernier envoi.
// -> { listes, favoris } : faux si l'un n'a pas pu y être mis. Ne lève jamais.
async function preparerSauvegarde() {
  const l = await reconcilierListes();
  if (l.changed) {
    try {
      require('react-native').DeviceEventEmitter.emit('LISTS_UPDATED');
    } catch {}
  }
  const f = await reconcilierFavoris();
  return { listes: l.ok, favoris: f.ok };
}

// Pays réglé sur le téléphone (« FR »), '' si inconnu. Chargé ici : `auth` reste
// utilisable sans react-native (tests).
function paysAppareil() {
  try {
    const [premiere] = require('expo-localization').getLocales();
    return String((premiere && premiere.regionCode) || '').toUpperCase();
  } catch {
    return '';
  }
}

// Téléphone plein : les données du compte précédent n'ont pas pu être mises de côté. Aucune session n'est
// ouverte, sinon elles partiraient sur le nouveau compte (message traduit : screens/auth/validation.js).
const REFUS_STOCKAGE = { success: false, message: 'stockage_plein' };
async function comptePret(id) {
  try {
    await preparerCompte(id);
    return true;
  } catch {
    return false;
  }
}

// Inscription par e-mail, comme la fenêtre « Se connecter » de l'app client :
// adresse + mot de passe seulement (`inscription_fenetre`), pseudo automatique.
// Le compte est créé dans la base Pearl Streets, partagé avec l'app et le site.
// Genre, date de naissance, nom et téléphone ne sont pas demandés ici.
export async function inscrireParEmail({ email, password, termCondition, langue }) {
  const corps = {
    email: String(email || '').trim().toLowerCase(),
    password,
    confirmPassword: password,
    login_type: 'email',
    // Consentement réel : vrai seulement si la case CGU / confidentialité est cochée.
    termCondition: termCondition === true,
    marketingReference: false,
    marketing_email: false,
    marketing_sms: false,
    marketing_push: false,
    inscription_fenetre: true,
  };
  const pays = paysAppareil();
  if (pays) corps.signupCountry = pays;
  // Code de langue (« fr ») : le serveur le range sur le compte.
  if (langue) corps.language = String(langue).toLowerCase().split(/[-_]/)[0];

  let data = {};
  for (let essai = 0; essai < 3; essai++) {
    data = (await apiPost('/users/register/', { ...corps, username: pseudoAutomatique('') })) || {};
    // Pseudo automatique déjà pris (rare) : un autre, sans rien demander.
    if (data.access_token || !(data.username || (data.errors && data.errors.username))) break;
  }

  if (data.status && data.access_token) {
    const user = data.user || {};
    // Avant les jetons : les données d'un autre compte ne doivent jamais partir sur celui-ci.
    if (!(await comptePret(user.id))) return REFUS_STOCKAGE;
    await saveTokens(data.access_token, data.refresh_token);
    const authData = {
      id: user.id,
      username: user.username,
      email: user.email || corps.email,
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      pseudo: user.username,
      prenom: user.firstName || '',
      nom: user.lastName || '',
      photo: user.profileImage || null,
      role: user.role || 'user',
    };
    await setSecureItem(KEY_AUTH, JSON.stringify(authData));
    await setSecureItem(KEY_PROFILE, JSON.stringify(authData));
    requestMenusSync();
    await relirePearlOne();
    return { success: true, user: authData };
  }

  return { success: false, message: data.message || '', refus: data };
}

// Adresse e-mail avant l'inscription, même route que l'app client.
// 'compte' : compte client existant (`methode` : google ou apple s'il en vient) ;
// 'pris' : adresse d'un compte pro ; 'libre' : on peut créer le compte.
// Panne réseau : 'inconnu', on demande le mot de passe du compte.
export async function etatEmail(email) {
  try {
    const d = (await apiPost('/users/check-email/', { email }, { timeoutMs: 4000 })) || {};
    if (d.email_exists) return { etat: 'compte', methode: d.methode_connexion || '' };
    return { etat: d.reason === 'email_taken' ? 'pris' : 'libre', methode: '' };
  } catch {
    return { etat: 'inconnu', methode: '' };
  }
}

// Login with username/email and password
export async function loginUser(identifier, password) {
  const data = await apiPost('/users/login/', {
    username: identifier,
    password,
  });

  return finaliserConnexion(data);
}

// Suite commune à la connexion par e-mail et à la connexion avec l'app
// Pearl Streets (même réponse serveur : jetons + `user`).
export async function finaliserConnexion(data) {
  if (data && data.status && data.access_token) {
    const user = data.user || {};
    // Avant les jetons : les données d'un autre compte ne doivent jamais partir sur celui-ci.
    if (!(await comptePret(user.id))) return REFUS_STOCKAGE;
    await saveTokens(data.access_token, data.refresh_token);
    const authData = {
      id: user.id,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      pseudo: user.username,
      prenom: user.firstName,
      nom: user.lastName,
      phone: user.phone,
      photo: user.profileImage || null,
      role: user.role_name || user.role || 'user',
    };
    await setSecureItem(KEY_AUTH, JSON.stringify(authData));
    await setSecureItem(KEY_PROFILE, JSON.stringify(authData));
    requestMenusSync();
    await relirePearlOne();
    return { success: true, user: authData };
  }

  // Message brut du serveur (en anglais) et statut du compte : traduits par l'écran de connexion.
  return {
    success: false,
    message: (data && data.message) || '',
    accountStatus: (data && data.account_status) || '',
  };
}

// Logout
// opts.menusFlushed : l'appelant vient de faire partir les menus (flushMenusSync), inutile d'attendre encore.
export async function logoutUser(opts = {}) {
  // Téléphone retiré des notifications du compte AVANT tout le reste : la
  // route exige la session. Échec : retrait rejoué au prochain enregistrement.
  // Chargé ici, comme les rappels : `auth` reste utilisable sans react-native.
  try {
    await require('./pushDirect').retirerAppareil();
  } catch {}
  // Les menus en attente partent tant que les jetons sont valables.
  if (!(opts && opts.menusFlushed)) {
    await preparerSauvegarde();
    await flushMenusSync();
  }
  try {
    const tokens = await getTokens();
    if (tokens?.refresh) {
      // Le serveur lit `refresh_token` ; `refresh` reste envoyé pour les
      // versions du serveur qui lisaient cette clé.
      await apiPost('/users/logout/', { refresh: tokens.refresh, refresh_token: tokens.refresh });
      // Jeton d'accès expiré : l'appel ci-dessus a d'abord fait tourner la
      // paire (l'ancien refresh est déjà en liste noire). Le refresh NEUF
      // resterait valable côté serveur : on le révoque aussi.
      const after = await getTokens();
      if (after?.refresh && after.refresh !== tokens.refresh) {
        await apiPost('/users/logout/', { refresh: after.refresh, refresh_token: after.refresh });
      }
    }
  } catch {
    // Ignore logout API errors
  }
  await clearTokens();
  await removeSecureItem(KEY_AUTH);
}

// Données de l'utilisateur gardées sur l'appareil, effacées à la déconnexion
// et à la suppression du compte. Les préférences de l'appareil (langue,
// devise) sont conservées.
const USER_KEYS_TO_REMOVE = [
  KEY_AUTH,
  'SG_PENDING_PAYMENT',
  'KEY_CART_OWNER',
  'SG_PAIEMENTS_SUSPENS',
  KEY_PROFILE,
  'KEY_ORDER_HISTORY',
  'MARKETPLACE_TOKENS',
  'KEY_ACCOUNTS', // ancien registre local de comptes (mots de passe en clair)
  'SG_LISTS',
  'SG_ACTIVE_LIST',
  'LISTE_PRESENCE', // départ en courses annoncé (CLE_PRESENCE de presenceCourses)
  'PEARL_DRIVER_MODE',
  'PEARL_DRIVER_EARNINGS',
  'PEARL_DRIVER_COUNTRY',
  'menus.cuisineEnCours', // ancienne sauvegarde unique du mode cuisine (KitchenMode)
  'menus.cuisineLotMinuteurs', // minuteurs de la cuisine en lot (CookMode)
  'menus.cuisineLotMinuteursLibres', // minuteurs libres de la cuisine en lot (CookMode)
  'PEARL_LIST_RECHERCHES_RECENTES', // recherches récentes (CLE_RECENTS de lib/rechercheGlobale)
  'menus_elan_economies', // cumul des économies, médaille des 100 € (CLE_ECONOMIES de useElanMenus)
  'INVITATION_LIEN_CREE', // lien d'invitation de ce compte (CLE_LIEN_CREE de services/invitationListe)
  'AVIS_SIGNALES', // avis signalés par ce compte (CLE_SIGNALES de services/avisRecettes)
  'MENUS_PHOTO_IA_ACCORD', // accord personnel d'envoi des photos à l'analyse (CLE_ACCORD_PHOTO_IA de photoIA)
];
// Remises à vide (et non supprimées) : les écrans relisent ces clés au focus.
const USER_KEYS_TO_EMPTY = [
  'SG_ITEMS',
  'SG_SELECTED_FOR_PRODUCTS',
  'KEY_CART',
  'KEY_FAV_SHOPS',
  'KEY_FAVS',
  'KEY_FAV_PRODUCTS',
];
const isUserScopedKey = (k) =>
  typeof k === 'string' &&
  (k.startsWith('SG_ITEMS__') || // listes nommées
    k.startsWith(PREFIXE_ARCHIVE) || // listes d'un compte précédent, mises de côté
    (k.startsWith('USER_') && k.endsWith('_DATA')) || // anciennes copies par compte
    k.startsWith('__SECURE__') ||
    k.startsWith('menus.cuisineEnCours.') || // cuisine en cours, une sauvegarde par recette (KitchenMode)
    k.startsWith('menus.minuteursLibres.') || // minuteurs libres, un par recette (KitchenMode)
    // Archives du journal Muscu : sinon lisibles par le compte suivant.
    (typeof MUSCU_LOG_ARCHIVE_PREFIX === 'string' && k.startsWith(MUSCU_LOG_ARCHIVE_PREFIX)));

const PHOTOS_FLUSH_MAX_MS = 5000;

/**
 * Avant une déconnexion : fait partir les menus et les photos en attente, puis rend ce qui serait
 * perdu en effaçant l'appareil (données absentes du compte). Ne lève jamais.
 * -> { menusFlushed: true, perdues: [{ type: 'menus' } | { type: 'photos', nombre }
 *      | { type: 'listes', noms } | { type: 'favoris' } | { type: 'maListe' }
 *      | { type: 'envoisPartages' } | { type: 'panier' } | { type: 'muscu' }
 *      | { type: 'photosSuivi', nombre }] }
 * La fiche, le programme et le journal Muscu (120 dernières séances) et le suivi (sans ses photos) font
 * partie des menus sauvegardés : annoncés seulement si la sauvegarde n'est pas confirmée, ou pour ce
 * qui n'y part pas (séance en cours, séances plus anciennes, archives).
 */
export async function listerDonneesNonSauvegardees() {
  const perdues = [];
  let menusOk = false;
  const prets = await preparerSauvegarde();
  try {
    menusOk = await flushMenusSync();
  } catch {
    menusOk = false;
  }
  if (!menusOk) perdues.push({ type: 'menus' });
  try {
    // Chargé ici : `auth` reste utilisable sans react-native, le module des photos ne l'est pas.
    const photos = require('./recipePhotos');
    let limite;
    await Promise.race([
      Promise.resolve(photos.flushPendingPhotos()).catch(() => null),
      new Promise((r) => {
        limite = setTimeout(r, PHOTOS_FLUSH_MAX_MS);
      }),
    ]);
    clearTimeout(limite);
    const nombre = await photos.countPendingPhotos();
    if (nombre > 0) perdues.push({ type: 'photos', nombre });
  } catch {}
  try {
    const reg = JSON.parse((await AsyncStorage.getItem('SG_LISTS')) || '[]');
    const noms = [];
    for (const l of Array.isArray(reg) ? reg : []) {
      if (!l || !l.id || l.id === DEFAULT_LIST_ID) continue;
      try {
        const r = await loadListItems(l.id, DEFAULT_LIST_ID);
        const nom = String(l.name || '').trim();
        if (nom && r.ok && r.items.length > 0) noms.push(nom);
      } catch {}
    }
    // Listes nommées et favoris font partie de la sauvegarde : annoncés seulement si elle n'est pas confirmée.
    if (noms.length && !(menusOk && prets.listes)) perdues.push({ type: 'listes', noms });
  } catch {}
  try {
    if (!(menusOk && prets.favoris)) {
      const favoris = [
        await AsyncStorage.getItem(KEY_FAV_SHOPS),
        await AsyncStorage.getItem(KEY_FAV_PRODUCTS),
      ];
      if (favoris.some((v) => v && v !== '[]')) perdues.push({ type: 'favoris' });
    }
  } catch {}
  try {
    // Envois restés en attente (hors ligne) : « Ma liste » et changements dans les listes partagées.
    const attente = await lireFile();
    if (attente.maListe) {
      const actif = (await AsyncStorage.getItem('SG_ACTIVE_LIST')) || DEFAULT_LIST_ID;
      const r = await loadListItems(DEFAULT_LIST_ID, actif);
      if (!r.ok || r.items.length > 0) perdues.push({ type: 'maListe' });
    }
    if (attente.lots.length > 0) perdues.push({ type: 'envoisPartages' });
  } catch {}
  try {
    const panier = JSON.parse((await AsyncStorage.getItem('KEY_CART')) || '[]');
    // Panier du compte : il se retrouve en se reconnectant. Seuls les articles restés sur l'appareil sont perdus.
    if (Array.isArray(panier) && panier.some((it) => it && it.cartId == null && it.commande == null)) perdues.push({ type: 'panier' });
  } catch {}
  try {
    // Sauvegarde confirmée : seuls la séance en cours, les séances au-delà des 120 envoyées et les
    // archives du journal restent sur l'appareil.
    if (menusOk ? await hasMuscuHorsCompte() : await hasMuscuData())
      perdues.push({ type: 'muscu' });
  } catch {}
  try {
    // Photos avant / après du suivi : des fichiers de l'appareil, jamais sur le compte.
    const raw = await AsyncStorage.getItem((MENUS_KEY && MENUS_KEY.suivi) || 'MENUS_SUIVI');
    let suivi = raw ? JSON.parse(raw) : null;
    if (suivi && typeof suivi === 'object' && Number.isInteger(suivi.v) && 'data' in suivi)
      suivi = suivi.data;
    let nombre = suivi && Array.isArray(suivi.photos) ? suivi.photos.length : 0;
    // Photos des autres personnes suivies (MENUS_PERSONNES) : aussi des fichiers de l'appareil.
    try {
      nombre +=
        typeof compterPhotosSuiviPersonnes === 'function' ? await compterPhotosSuiviPersonnes() : 0;
    } catch {}
    if (nombre > 0) perdues.push({ type: 'photosSuivi', nombre });
  } catch {}
  return { menusFlushed: true, perdues };
}

export async function clearLocalUserData(opts = {}) {
  if (!(opts && opts.menusFlushed)) await flushMenusSync();
  resetMenusSyncSession();
  // Jetons, compte et profil : stockage chiffré ET ancienne copie AsyncStorage.
  await removeSecureItems(SECURE_KEYS);
  try {
    await AsyncStorage.multiRemove(USER_KEYS_TO_REMOVE);
  } catch {}
  try {
    await AsyncStorage.multiSet(USER_KEYS_TO_EMPTY.map((k) => [k, '[]']));
  } catch {}
  try {
    const all = await AsyncStorage.getAllKeys();
    const scoped = (all || []).filter(isUserScopedKey);
    if (scoped.length) await AsyncStorage.multiRemove(scoped);
  } catch {}
  await effacerCopiesAffichage();
  try {
    await viderFavoris(clearAllMenus);
  } catch {}
  try {
    // Photos avant / après du suivi (components/menus/suivi/photosSuivi.js) : leurs références viennent
    // d'être effacées, et l'alerte de déconnexion annonce leur effacement.
    const fs = require('expo-file-system/legacy');
    if (fs.documentDirectory)
      await fs.deleteAsync(`${fs.documentDirectory}suivi-photos/`, { idempotent: true });
  } catch {}
  try {
    await require('./pearlOne').oublierPearlOne();
  } catch {}
  try {
    // Santé du téléphone (choix « connectée » et valeurs gardées) : propre au compte, jamais laissée au suivant.
    await require('./sante').deconnecter();
  } catch {}
  try {
    await require('./sante').arreterEcriture();
  } catch {}
  try {
    // Chargé ici : `auth` reste utilisable sans react-native, le module des rappels ne l'est pas.
    await require('./menuReminders').cancelMenuReminders();
  } catch {}
  try {
    // Sans groupe : toutes les alarmes de cuisson (recettes et cuisine en lot).
    await require('./cookAlerts').cancelCookAlarms();
  } catch {}
}

// Ancien registre local `KEY_ACCOUNTS` : il pouvait contenir des mots de passe
// en clair (comptes de démonstration, repli local du changement de mot de
// passe). Plus rien ne le lit : effacé au démarrage.
export async function purgeLegacyLocalAccounts() {
  try {
    await AsyncStorage.removeItem('KEY_ACCOUNTS');
  } catch {}
}

// Delete the account on the Marketplace backend (RGPD soft-delete, data purged after legal retention).
// Requires a valid session (tokens sent by apiFetch). Endpoint: DELETE /api/v1/users/delete-user/
// Suppression du compte (DELETE /users/delete-user/, vue UserSoftDeleteView).
// Succès SEULEMENT si la réponse HTTP est OK ET `status === true` : le serveur
// renvoie aussi un `message` en cas d'échec (403 « Only customer accounts can
// delete their account. », et l'erreur interne arrive en HTTP 200 avec
// `status: false`). Avant, la seule présence d'un `message` suffisait : la
// session était effacée et « Compte supprimé » affiché alors que le compte
// existait toujours. Session et données locales ne sont effacées qu'en cas de
// vrai succès ; réseau coupé = échec, rien n'est effacé.
export async function deleteAccount() {
  // Téléphone retiré des notifications AVANT la suppression, tant que la
  // session est valable : le serveur ne révoque pas lui-même les appareils
  // d'un compte supprimé (UserSoftDeleteView), qui recevrait sinon encore les
  // push de ses commandes en cours sur un téléphone déconnecté. Suppression
  // échouée : le téléphone est enregistré de nouveau (révocation en attente
  // rejouée d'abord, puis la même ligne réactivée).
  const reEnregistrer = async () => {
    try {
      await require('./pushDirect').enregistrerAppareil();
    } catch {}
  };
  try {
    await require('./pushDirect').retirerAppareil();
  } catch {}
  let res;
  try {
    res = await apiDeleteWithStatus('/users/delete-user/');
  } catch {
    await reEnregistrer();
    return { success: false, message: 'Account deletion failed' };
  }
  const data = res && res.data;
  if (res && res.ok && data && data.status === true) {
    await clearTokens();
    await clearLocalUserData();
    // Digicodes et accès des adresses : gardés à la déconnexion, effacés avec le compte.
    try {
      await AsyncStorage.removeItem('PL_INSTRUCTIONS_ADRESSE');
    } catch {}
    return { success: true, message: data.message };
  }
  await reEnregistrer();
  return { success: false, message: (data && data.message) || 'Account deletion failed' };
}

// Forgot password
export async function forgotPassword(email) {
  const data = await apiPost('/users/forgot-password/', { email });
  return data;
}

// Reset password
export async function resetPassword(email, otp, newPassword) {
  const data = await apiPost('/users/reset-password/', {
    email,
    otp,
    new_password: newPassword,
  });
  return data;
}

// Update password (authenticated). Uniquement par le serveur : la vue
// n'accepte que PUT et exige `confirm_password`. En cas de succès elle invalide
// les jetons antérieurs et renvoie une nouvelle paire, à enregistrer pour
// rester connecté.
export async function updatePassword(oldPassword, newPassword) {
  return sansFermerLaSession(async () => {
    const data = await apiPut('/users/update-password/', {
      old_password: oldPassword,
      new_password: newPassword,
      confirm_password: newPassword,
    });
    if (data && data.status && data.access_token) {
      await saveTokens(data.access_token, data.refresh_token);
    }
    return data;
  });
}

// Verify OTP
export async function verifyOTP(otp) {
  const data = await apiPost('/users/verify-otp/', { otp });
  return data;
}

// Register a professional user with company details and documents
export async function registerProfessional({
  email,
  password,
  phone,
  phoneCode,
  companyName,
  managerFullName,
  siret,
  vatNumber,
  sector,
  address,
  documents,
}) {
  const { apiUpload } = require('./api');

  const formData = new FormData();
  formData.append('email', email);
  formData.append('password', password);
  formData.append('confirm_password', password);
  formData.append('phone', phone || '');
  formData.append('phoneCode', phoneCode || '+33');
  formData.append('term_condition', 'true');
  formData.append('companyName', companyName || '');
  formData.append('managerFullName', managerFullName || '');
  formData.append('siret', siret || '');
  formData.append('vatNumber', vatNumber || '');
  formData.append('sectorofActivity', sector || '');
  formData.append(
    'manual_address',
    JSON.stringify(address || { address1: '', city: '', postalCode: '', country: 'France' })
  );

  // Documents obligatoires
  if (documents.kbiss)
    formData.append('kbiss', { uri: documents.kbiss, type: 'application/pdf', name: 'kbiss.pdf' });
  if (documents.iban)
    formData.append('iban', { uri: documents.iban, type: 'application/pdf', name: 'iban.pdf' });
  if (documents.identityFront)
    formData.append('identityCardFront', {
      uri: documents.identityFront,
      type: 'image/jpeg',
      name: 'id_front.jpg',
    });
  if (documents.identityBack)
    formData.append('identityCardBack', {
      uri: documents.identityBack,
      type: 'image/jpeg',
      name: 'id_back.jpg',
    });
  if (documents.proofOfAddress)
    formData.append('proofOfAddress', {
      uri: documents.proofOfAddress,
      type: 'image/jpeg',
      name: 'proof_address.jpg',
    });

  const data = await apiUpload('/userprofessional/register/', formData);

  if (data.status && data.access_token) {
    const user = data.user || {};
    // Avant les jetons : les données d'un autre compte ne doivent jamais partir sur celui-ci.
    if (!(await comptePret(user.id))) return REFUS_STOCKAGE;
    await saveTokens(data.access_token, data.refresh_token);
    const authData = {
      id: user.id,
      email: user.email || email,
      username: user.userName || email,
      pseudo: user.userName || companyName,
      prenom: managerFullName,
      nom: companyName,
      phone: user.phone || phone,
      photo: null,
      role: 'professionaluser',
      isVerified: false,
      companyName: companyName,
    };
    await setSecureItem(KEY_AUTH, JSON.stringify(authData));
    await setSecureItem(KEY_PROFILE, JSON.stringify(authData));
    requestMenusSync();
    await relirePearlOne();
    return { success: true, user: authData };
  }

  return { success: false, message: data.message || data.error || 'Registration failed' };
}

// Get document verification status (professional users)
export async function getDocumentStatus() {
  return apiGet('/userprofessional/document-status/');
}

// Check if user is authenticated (has valid tokens)
export async function isAuthenticated() {
  const tokens = await getTokens();
  if (!tokens?.access) return false;
  try {
    const data = await apiGet('/users/get-users-profile/');
    return data.statusCode === 200 || !!data.id;
  } catch {
    return false;
  }
}
