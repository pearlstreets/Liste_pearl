// Connexion et inscription avec Google ou Apple, en un geste (même parcours que
// l'app client) : le fournisseur donne un jeton signé, le serveur le vérifie,
// ouvre le compte existant ou le crée, puis la suite est celle de la connexion
// par e-mail (finaliserConnexion).
// Les modules natifs sont absents des versions installées avant leur ajout :
// tout est chargé à la demande et les boutons restent alors cachés.
import { Platform, TurboModuleRegistry, NativeModules } from 'react-native';
import Constants from 'expo-constants';
import { chargerNatif } from '../lib/natif/charger';
import { apiPost } from './api';
import { finaliserConnexion } from './auth';

const DELAI_MS = 20000;

const reglagesGoogle = () => Constants?.expoConfig?.extra?.connexionGoogle || {};

const moduleApple = () => (Platform.OS === 'ios'
  ? chargerNatif('ExpoAppleAuthentication', () => require('expo-apple-authentication')) : null);

function moduleGoogle() {
  const g = reglagesGoogle();
  // Sans identifiant déclaré chez Google pour cette plateforme, la connexion
  // échouerait à coup sûr : pas de bouton.
  if (!g.webClientId || !(Platform.OS === 'ios' ? g.iosClientId : g.android === true)) return null;
  try {
    if (!(TurboModuleRegistry?.get?.('RNGoogleSignin') || NativeModules?.RNGoogleSignin)) return null;
    return require('@react-native-google-signin/google-signin').GoogleSignin || null;
  } catch {
    return null;
  }
}

export const appleDisponible = () => !!moduleApple();
export const googleDisponible = () => !!moduleGoogle();

// Chaque fournisseur rend { jeton, prenom, nom }, ou null si la personne annule.
async function demanderApple() {
  const Apple = moduleApple();
  let r;
  try {
    r = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if (e && e.code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
  // Le nom n'est donné par Apple qu'à la première autorisation.
  return { jeton: r?.identityToken || '', prenom: r?.fullName?.givenName || '', nom: r?.fullName?.familyName || '' };
}

async function demanderGoogle() {
  const Google = moduleGoogle();
  const g = reglagesGoogle();
  Google.configure({ webClientId: g.webClientId, iosClientId: g.iosClientId || undefined, offlineAccess: false });
  try {
    if (Platform.OS === 'android') await Google.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const r = await Google.signIn();
    if (r?.type !== 'success') return null;
    const u = r.data?.user || {};
    // Compte oublié sur l'appareil : au prochain essai, Google propose le choix.
    try { await Google.signOut(); } catch {}
    return { jeton: r.data?.idToken || '', prenom: u.givenName || '', nom: u.familyName || '' };
  } catch (e) {
    if (e && (e.code === 'SIGN_IN_CANCELLED' || e.code === 'IN_PROGRESS')) return null;
    throw e;
  }
}

// Rend { annule: true }, { success: true, nouveau } ou { success: false, message, accountStatus }.
export async function connecterAvec(fournisseur, { langue } = {}) {
  const identite = await (fournisseur === 'apple' ? demanderApple() : demanderGoogle());
  if (!identite) return { annule: true };
  if (!identite.jeton) return { success: false, message: '', accountStatus: '' };
  const data = await apiPost('/users/login/', {
    login_type: fournisseur,
    social_token: identite.jeton,
    // Compte inconnu : créé tout de suite, sans formulaire. Conditions acceptées
    // par la phrase affichée sous les boutons.
    creer_si_absent: true,
    termCondition: true,
    firstName: identite.prenom,
    lastName: identite.nom,
    language: String(langue || 'fr').toLowerCase().split(/[-_]/)[0],
  }, { timeoutMs: DELAI_MS });
  const r = await finaliserConnexion(data);
  return r.success ? { ...r, nouveau: data?.nouveau_compte === true } : r;
}
