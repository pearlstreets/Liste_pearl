import React from "react";
import { logoutUser, deleteAccount as apiDeleteAccount, getDocumentStatus, clearLocalUserData, listerDonneesNonSauvegardees } from "../../services/auth";
import { getProfile as apiGetProfile, updateProfile as apiUpdateProfile, uploadProfilePhoto } from "../../services/profile";
import { fetchAddresses } from "../../services/addresses";
import { getSecureItem, setSecureItem } from "../../services/secureStorage";
import { isDriverMode, getDriverEarnings, getDriverCountry } from "../../services/delivery";
import PaymentMethodsModal from "../../components/PaymentMethodsModal";
import { useTranslation } from 'react-i18next';
import { DeviceEventEmitter, InteractionManager, RefreshControl, View, Text, TouchableOpacity, Alert, ActivityIndicator, ScrollView, Platform } from 'react-native';
import ImageCache from "../../components/ui/ImageCache";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "../../components/ui/IoniconsSens";
import * as ImagePicker from 'expo-image-picker';
import { MARCHE, ETATS } from "../../components/ui/marche";
import { PREFERENCE_APPARENCE } from "../../components/ui/apparence";
import { BRAND, THEME } from "../../components/commun/theme";
import { useCurrency } from "../../components/commun/devise";
import { nomLangue, drapeauLangue } from "../../components/commun/SelecteurLangue";
import { KEY_PROFILE, KEY_AUTH, KEY_ORDER_HISTORY } from "../../lib/constants";
import { formatSavedAddress } from "../cart/adresses";
import { cleRefusProfil } from "../auth/validation";
import { profStyles } from "./profStyles";
import LegalLinks from "./LegalLinks";
import RowReglage from "./RowReglage";
import Modal from "../../components/DeuxEcrans";
import ChatAide from "../cart/parcours/ChatAide";
import { EVENEMENT_ASSISTANCE, prendreTicketAOuvrir } from "../../services/pushToucher";
import { useDemandesPartage } from "../list/DemandesPartage";
import BoutonPearlStreets from "../../components/auth/BoutonPearlStreets";
import { connexionPearlStreetsDisponible } from "../../services/connexionPearlStreets";
import CartePearlOne from "./CartePearlOne";
import SqueletteProfil from "../../components/ui/squelettes/SqueletteProfil";
import TexteEquilibre from "../../components/ui/TexteEquilibre";
import { ouvrirLien, EVT_OUVRIR_ADRESSES } from "./navigationInterne";
import ModaleEditionProfil from "./modales/ModaleEditionProfil";
import ModaleAdresses from "./modales/ModaleAdresses";
import ModaleLangue from "./modales/ModaleLangue";
import ModaleDevise from "./modales/ModaleDevise";
import ModaleProfilSport from './modales/ModaleProfilSport';
import { lireProfilSport } from './profilSport';
import ModaleReglagesRepas from "./modales/ModaleReglagesRepas";
import ModaleConfidentialite from "./modales/ModaleConfidentialite";
import ModaleApparence, { LIBELLE_APPARENCE, ICONE_APPARENCE } from "./modales/ModaleApparence";
import ModaleLivreur from "./modales/ModaleLivreur";
import CarteErreur from "./modales/CarteErreur";
import { adresseParDefaut, adresseInscription } from "./modales/adresseLogique";
import { doitRecharger, toutCharger } from "./modales/chargement";
import { useEcran } from '../../services/ecransUsage';

// Profil rangé en groupes : Mes achats (commandes, favoris, Pearl One),
// Mon compte (adresse, paiement, partage de listes), Préférences, puis Plus
// (livreur, pages légales). Les commandes vivent dans Acheter > Panier > Mes
// commandes, les favoris dans Acheter, les demandes de partage dans Ma liste :
// les lignes du Profil ouvrent l'onglet par un lien typé (navigationInterne.js),
// l'ancien évènement d'ouverture restant émis en secours. Noms gardés ici pour
// les anciens importeurs.
export { EVT_OUVRIR_MES_COMMANDES, EVT_OUVRIR_FAVORIS, EVT_OUVRIR_DEMANDES_PARTAGE, EVT_OUVRIR_ADRESSES } from "./navigationInterne";

const LIBELLES_DONNEES = {
  menus: (t) => t('profile.unsavedMenus', 'Vos menus'),
  photos: (t, p) => t('profile.unsavedPhotos', { count: p.nombre, defaultValue: 'Photos de vos recettes ({{count}})' }),
  listes: (t, p) => t('profile.unsavedLists', { names: (p.noms || []).join(', '), defaultValue: 'Vos listes {{names}}' }),
  favoris: (t) => t('favorites.manageHint', 'Vos boutiques et produits favoris'),
  maListe: (t) => t('tabs.myList', 'Ma Liste'),
  envoisPartages: (t) => t('profile.unsavedSharedChanges', 'Vos derniers changements dans les listes partagées'),
  panier: (t) => t('profile.unsavedCart', 'Votre panier'),
  muscu: (t) => t('profile.unsavedMuscu', 'Votre section Muscu'),
  photosSuivi: (t, p) => t('profile.unsavedPhotosSuivi', { count: p.nombre, defaultValue: 'Vos photos avant / après ({{count}})' }),
};

export default function FakeProfileScreen({ onLogout, isAuth }) {
  const { t, i18n: i18nInstance } = useTranslation();
  const { currency } = useCurrency();
  const navigation = useNavigation();
  const vivant = React.useRef(true);
  const [profile, setProfile] = React.useState({ nom: '', prenom: '', pseudo: '', photo: null });
  // Faux tant que le profil n'est lu ni dans le cache ni sur le serveur : la
  // carte d'en-tête montre alors son squelette au lieu d'un nom vide.
  const [profilConnu, setProfilConnu] = React.useState(false);
  // Serveur injoignable et aucun profil en cache : carte d'erreur avec Réessayer.
  const [erreurProfil, setErreurProfil] = React.useState(false);
  const [actualisation, setActualisation] = React.useState(false);
  // Suppression du compte en cours : bloque un second envoi pendant l'appel.
  const [deletingAccount, setDeletingAccount] = React.useState(false);
  const deletingAccountRef = React.useRef(false);
  const loggingOutRef = React.useRef(false);
  // Nombre de commandes de l'appareil : seul usage restant ici, la couleur de
  // l'anneau de l'avatar (bleu tant qu'aucune commande).
  const [nbCommandes, setNbCommandes] = React.useState(0);
  // Partage de listes : seul le nombre de demandes reçues reste ici (pastille).
  const { shareRequests, loadShareData } = useDemandesPartage(t, { chargerAuMontage: false });
  const nbDemandes = Array.isArray(shareRequests) ? shareRequests.length : 0;
  const [addresses, setAddresses] = React.useState([]);
  const [addressLoading, setAddressLoading] = React.useState(false);
  const [erreurAdresses, setErreurAdresses] = React.useState(false);
  const [vueAdresses, setVueAdresses] = React.useState('liste');
  // Formulaire ouvert directement depuis le Panier : le retour ferme la fenêtre,
  // une nouvelle adresse enregistrée ramène au Panier.
  const [adressesDirect, setAdressesDirect] = React.useState(false);
  const [docStatuses, setDocStatuses] = React.useState(null);
  // Mode livreur (lu comme avant, gardé pour l'écran livreur).
  const [, setDriverMode] = React.useState(false);
  const [, setDriverCountryState] = React.useState('FR');
  const [, setDriverEarnings] = React.useState({ total_year: 0, remaining: 3000, limit: 3000 });
  const [, setDriverBlocked] = React.useState(false);
  // Bouton « Continuer avec Pearl Streets » présent : il devient l'action
  // principale de l'invité, « Se connecter » passe en bouton secondaire.
  const [psDisponible] = React.useState(() => {
    try { return connexionPearlStreetsDisponible(); } catch { return false; }
  });

  // --- Une seule fenêtre à la fois (iOS n'empile pas deux Modal) ---
  // feuille : null | 'edition' | 'adresses' | 'paiement' | 'langue' | 'devise' | 'apparence' | 'livreur' | 'sport' | 'repas' | 'aide'.
  // Passer d'une fenêtre ouverte à une autre : la première se ferme, la suivante
  // s'ouvre à son onDismiss (iOS) ; filet si onDismiss ne vient pas.
  const [feuille, setFeuille] = React.useState(null);
  useEcran(feuille && `profil_${feuille}`, !!feuille);
  const feuilleRef = React.useRef(null);
  const suivanteRef = React.useRef(null);
  const filetRef = React.useRef(null);
  const annulerLienRef = React.useRef(() => {});
  const poserFeuille = React.useCallback((f) => { feuilleRef.current = f; setFeuille(f); }, []);
  const passerALaSuivante = React.useCallback(() => {
    if (filetRef.current) { clearTimeout(filetRef.current); filetRef.current = null; }
    const n = suivanteRef.current;
    suivanteRef.current = null;
    if (n && vivant.current) poserFeuille(n);
  }, [poserFeuille]);
  const ouvrirFeuille = React.useCallback((nom) => {
    const c = feuilleRef.current;
    if (!c || c === nom) { poserFeuille(nom); return; }
    suivanteRef.current = nom;
    poserFeuille(null);
    if (filetRef.current) clearTimeout(filetRef.current);
    filetRef.current = setTimeout(passerALaSuivante, Platform.OS === 'ios' ? 600 : 0);
  }, [poserFeuille, passerALaSuivante]);
  const fermerFeuille = React.useCallback(() => {
    suivanteRef.current = null;
    poserFeuille(null);
  }, [poserFeuille]);
  React.useEffect(() => () => {
    vivant.current = false;
    if (filetRef.current) clearTimeout(filetRef.current);
    try { annulerLienRef.current(); } catch {}
  }, []);

  // --- Chargements ---
  const loadOrders = React.useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY_ORDER_HISTORY);
      const list = raw ? JSON.parse(raw) : [];
      if (vivant.current) setNbCommandes(Array.isArray(list) ? list.length : 0);
    } catch (e) {}
  }, []);

  const loadProfile = React.useCallback(async () => {
    // Le cache local est lu EN MÊME TEMPS que l'appel serveur et affiché tout
    // de suite ; la réponse du serveur le remplace dès qu'elle arrive (un cache
    // lu après elle est ignoré).
    let serveurRepondu = false;
    let cacheLu = false;
    const lectureCache = getSecureItem(KEY_PROFILE)
      .then((raw) => {
        if (!raw || serveurRepondu || !vivant.current) return;
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') { setProfile(p); setProfilConnu(true); cacheLu = true; }
      })
      .catch(() => {});
    try {
      const apiProfile = await apiGetProfile();
      if (apiProfile && apiProfile.id) {
        serveurRepondu = true;
        if (!vivant.current) return;
        setProfile(apiProfile);
        setProfilConnu(true);
        setErreurProfil(false);
        return;
      }
    } catch (e) {}
    await lectureCache;
    if (!vivant.current) return;
    setProfilConnu(true);
    setErreurProfil(!cacheLu);
  }, []);

  const loadAddresses = React.useCallback(async () => {
    setAddressLoading(true);
    try {
      const list = await fetchAddresses();
      if (vivant.current) { setAddresses(Array.isArray(list) ? list : []); setErreurAdresses(false); }
    } catch (e) {
      if (vivant.current) setErreurAdresses(true);
    }
    if (vivant.current) setAddressLoading(false);
  }, []);

  const chargerLivreur = React.useCallback(async () => {
    try {
      const [dm, cc] = await Promise.all([isDriverMode(), getDriverCountry()]);
      if (!vivant.current) return;
      setDriverMode(dm);
      setDriverCountryState(cc);
      if (dm) {
        const earnings = await getDriverEarnings();
        if (!vivant.current || !earnings) return;
        setDriverEarnings(earnings);
        // Même calcul que canDeliver(), sur les gains déjà reçus.
        setDriverBlocked(!((earnings.total_year || 0) < earnings.limit));
      }
    } catch (e) {}
  }, []);

  // Statut des documents (compte pro) : KYC, 5 documents.
  const chargerDocuments = React.useCallback(async () => {
    try {
      const authRaw = await getSecureItem(KEY_AUTH);
      const auth = authRaw ? JSON.parse(authRaw) : {};
      if (!auth || auth.role !== 'professionaluser') return;
      const data = await getDocumentStatus();
      if (!vivant.current || !data || !data.status || !data.document_status) return;
      setDocStatuses(data.document_status);
      if (data.document_status.is_verified) {
        const profRaw = await getSecureItem(KEY_PROFILE);
        const prof = profRaw ? JSON.parse(profRaw) : {};
        if (prof && !prof.isVerified) {
          prof.isVerified = true;
          await setSecureItem(KEY_PROFILE, JSON.stringify(prof));
          if (vivant.current) setProfile(prof);
        }
      }
    } catch (e) {}
  }, []);

  const dernierChargement = React.useRef(0);
  const chargerTout = React.useCallback(async ({ force = false } = {}) => {
    const maintenant = Date.now();
    if (!doitRecharger(dernierChargement.current, maintenant, force)) return;
    dernierChargement.current = maintenant;
    await toutCharger([loadProfile, loadOrders, loadAddresses, loadShareData, chargerLivreur, chargerDocuments]);
  }, [loadProfile, loadOrders, loadAddresses, loadShareData, chargerLivreur, chargerDocuments]);

  // Connexion / déconnexion : tout est relu (cache oublié).
  React.useEffect(() => {
    dernierChargement.current = 0;
    if (isAuth) chargerTout({ force: true });
    // Session finie : ses fenêtres se ferment, sinon celle de connexion ne s'affiche pas (iOS).
    else { setProfilConnu(false); setErreurProfil(false); fermerFeuille(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuth]);

  useFocusEffect(React.useCallback(() => { chargerTout(); }, [chargerTout]));

  const actualiser = React.useCallback(async () => {
    setActualisation(true);
    try { await chargerTout({ force: true }); } catch {}
    if (vivant.current) setActualisation(false);
  }, [chargerTout]);

  // --- Gestionnaire d'adresses demandé par le Panier (« Ajouter une adresse ») ---
  // Formulaire ouvert directement ; invité : la page de connexion (les adresses
  // sont rattachées au compte).
  const isAuthRef = React.useRef(isAuth);
  isAuthRef.current = isAuth;
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener(EVT_OUVRIR_ADRESSES, () => {
      if (!isAuthRef.current) { DeviceEventEmitter.emit('OPEN_AUTH'); return; }
      setAdressesDirect(true);
      setVueAdresses('formulaire');
      loadAddresses();
      ouvrirFeuille('adresses');
    });
    return () => sub.remove();
  }, [loadAddresses, ouvrirFeuille]);

  // --- Réponse de l'assistance touchée (notification) : le chat d'aide sur ce ticket ---
  const [ticketAide, setTicketAide] = React.useState(null);
  const voirTicketAide = React.useCallback(() => {
    const ticket = isAuth ? prendreTicketAOuvrir() : null;
    if (!ticket) return;
    setTicketAide(ticket);
    ouvrirFeuille('aide');
  }, [isAuth, ouvrirFeuille]);
  useFocusEffect(voirTicketAide);
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener(EVENEMENT_ASSISTANCE, voirTicketAide);
    return () => sub.remove();
  }, [voirTicketAide]);

  const ouvrirAdresses = React.useCallback(() => {
    setAdressesDirect(false);
    setVueAdresses('liste');
    loadAddresses();
    ouvrirFeuille('adresses');
  }, [loadAddresses, ouvrirFeuille]);

  const adresseEnregistree = React.useCallback(({ nouvelle, direct }) => {
    dernierChargement.current = 0;
    if (direct) {
      fermerFeuille();
      // Nouvelle adresse demandée par le Panier : retour au Panier.
      if (nouvelle) {
        const r = ouvrirLien(navigation, 'panier');
        if (!r.ok) Alert.alert(t('common.erreurTitre', 'Un problème est survenu'), t('profile.lienErreur', "Impossible d'ouvrir cette page. Réessayez."));
      }
    } else {
      setVueAdresses('liste');
    }
  }, [fermerFeuille, navigation, t]);

  // --- Liens vers les autres onglets ---
  const ouvrir = React.useCallback((cible) => {
    try { annulerLienRef.current(); } catch {}
    const r = ouvrirLien(navigation, cible);
    annulerLienRef.current = r.annuler;
    if (!r.ok) Alert.alert(t('common.erreurTitre', 'Un problème est survenu'), t('profile.lienErreur', "Impossible d'ouvrir cette page. Réessayez."));
  }, [navigation, t]);
  const ouvrirCommandes = React.useCallback(() => ouvrir('commandes'), [ouvrir]);
  const ouvrirFavoris = React.useCallback(() => ouvrir('favoris'), [ouvrir]);
  // Ligne d'un compte touchée sans connexion : la page de connexion.
  const demanderConnexion = React.useCallback(() => DeviceEventEmitter.emit('OPEN_AUTH'), []);
  const ouvrirPartage = React.useCallback(() => ouvrir('partage'), [ouvrir]);
  const ouvrirEdition = React.useCallback(() => ouvrirFeuille('edition'), [ouvrirFeuille]);
  const ouvrirPaiement = React.useCallback(() => ouvrirFeuille('paiement'), [ouvrirFeuille]);
  const ouvrirLangue = React.useCallback(() => ouvrirFeuille('langue'), [ouvrirFeuille]);
  const ouvrirDevise = React.useCallback(() => ouvrirFeuille('devise'), [ouvrirFeuille]);
  const ouvrirApparence = React.useCallback(() => ouvrirFeuille('apparence'), [ouvrirFeuille]);
  const ouvrirAide = React.useCallback(() => { setTicketAide(null); ouvrirFeuille('aide'); }, [ouvrirFeuille]);
  const ouvrirConfidentialite = React.useCallback(() => ouvrirFeuille('confidentialite'), [ouvrirFeuille]);
  const ouvrirLivreur = React.useCallback(() => ouvrirFeuille('livreur'), [ouvrirFeuille]);
  // Mon profil sport : résumé de la fiche commune (relu à l'affichage du Profil et après l'enregistrement).
  const [sport, setSport] = React.useState(null);
  const lireSport = React.useCallback(() => {
    lireProfilSport().then((x) => { if (vivant.current) setSport(x); });
  }, []);
  useFocusEffect(React.useCallback(() => {
    const tache = InteractionManager.runAfterInteractions(lireSport);
    return () => tache.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lireSport, isAuth]));
  const ouvrirSport = React.useCallback(() => ouvrirFeuille('sport'), [ouvrirFeuille]);
  // Réglages des repas et du sport : les Réglages des menus, ouverts ici. Menus pas encore
  // configurés : l'onglet Menus, où se fait la présentation.
  const ouvrirReglagesRepas = React.useCallback(() => ouvrirFeuille('repas'), [ouvrirFeuille]);
  const menusPasPrets = React.useCallback(() => {
    fermerFeuille();
    try { navigation.navigate('menus'); } catch (e) {}
  }, [fermerFeuille, navigation]);

  // --- Profil ---
  const enregistrerProfil = React.useCallback(async (champs) => {
    const updated = { ...profile, ...champs };
    try {
      const res = await apiUpdateProfile(champs);
      // Refus du serveur (compte connecté) : on le dit et on garde la fenêtre
      // ouverte, sans enregistrer localement ce qui n'a pas été accepté.
      if (isAuth && res && res.success === false && res.message) {
        Alert.alert(t('profile.editProfile'), t(...cleRefusProfil(res)));
        return;
      }
    } catch (e) {
      // Compte connecté : l'envoi a échoué (réseau coupé, délai dépassé ou
      // réponse illisible du serveur). On le dit et on garde la fenêtre ouverte
      // avec les saisies, pour réessayer avec le bouton Enregistrer.
      if (isAuth) {
        if (!vivant.current) return;
        const erreurServeur = !!(e && e.status);
        Alert.alert(
          t('common.erreurTitre', 'Un problème est survenu'),
          erreurServeur
            ? t('profile.enregistrementErreurServeur', "Le serveur n'a pas pu enregistrer votre profil. Vos saisies sont conservées, réessayez dans un instant.")
            : t('profile.enregistrementErreurReseau', "Profil non enregistré : connexion impossible. Vos saisies sont conservées, vérifiez votre réseau puis réessayez."),
        );
        return;
      }
    }
    dernierChargement.current = 0;
    if (!vivant.current) return;
    setProfile(updated);
    try { await setSecureItem(KEY_PROFILE, JSON.stringify(updated)); } catch (e) {}
    fermerFeuille();
  }, [profile, isAuth, t, fermerFeuille]);

  const pickPhoto = async () => {
    try {
      // Android : sélecteur de photos du système, aucune permission (règle Google Play
      // sur READ_MEDIA_IMAGES, bloquée dans app.json). iOS : autorisation demandée.
      if (Platform.OS !== 'android') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(t('profile.photoPermissionTitle'), t('profile.photoPermissionMsg'));
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
      });
      if (!result || result.canceled || !result.assets || result.assets.length === 0) return;
      const uri = result.assets[0].uri;
      const updated = { ...profile, photo: uri };
      if (vivant.current) setProfile(updated);
      try { await setSecureItem(KEY_PROFILE, JSON.stringify(updated)); } catch (e) {}
      // Photo envoyée sur le compte Marketplace.
      let envoyee = false;
      try {
        const res = await uploadProfilePhoto(uri);
        // Un refus du serveur en JSON ne lève pas : même critère de succès que
        // updateProfile. Visiteur sans compte : rien à envoyer, donc aucune alerte.
        envoyee = !isAuth || !!(res && (res.status || res.id));
      } catch (e) {}
      if (!envoyee) {
        Alert.alert(t('profile.editProfile'), t('profile.photoEnvoiErreur', "La photo est gardée sur ce téléphone mais n'a pas pu être envoyée sur votre compte. Réessayez plus tard."));
      }
    } catch (e) {}
  };

  // --- Déconnexion (texte de l'alerte inchangé) ---
  const seDeconnecter = async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    // Menus et photos en attente partent d'abord (jetons encore valables) ; ce qui
    // n'est pas sur le compte (menus non envoyés, photos, listes nommées, panier,
    // Muscu) est annoncé AVANT tout effacement.
    let perdues = [];
    try { perdues = (await listerDonneesNonSauvegardees()).perdues || []; } catch (e) { perdues = []; }
    loggingOutRef.current = false;
    const libelles = perdues.map((p) => {
      const f = p && LIBELLES_DONNEES[p.type];
      return f ? f(t, p) : null;
    }).filter(Boolean);
    const msgDeconnexion = libelles.length
      ? t('profile.logoutUnsavedMsg', { items: libelles.map((l) => '• ' + l).join('\n'), defaultValue: 'Ces données ne sont pas sauvegardées sur votre compte et seront effacées de ce téléphone :\n\n{{items}}\n\nSe déconnecter quand même ?' })
      : t('profile.logoutConfirm');
    Alert.alert(t('profile.logoutTitle'), msgDeconnexion, [
      { text: t('profile.cancel'), style: 'cancel' },
      { text: t('profile.logoutAction'), style: 'destructive', onPress: async () => {
        if (loggingOutRef.current) return;
        loggingOutRef.current = true;
        // Déconnexion du serveur Marketplace d'abord (jetons nécessaires).
        try { await logoutUser({ menusFlushed: true }); } catch (e) {}
        // Effacer TOUTES les données du compte gardées sur l'appareil
        // (jetons, profil, listes, panier, favoris, commandes).
        try {
          await clearLocalUserData({ menusFlushed: true });
          DeviceEventEmitter.emit('USER_DATA_CLEARED');
          DeviceEventEmitter.emit('CART_COUNT_CHANGED');
        } catch (e) {}
        loggingOutRef.current = false;
        if (onLogout) onLogout();
      } },
    ]);
  };

  // --- Suppression du compte (obligatoire App Store 5.1.1(v)) ---
  // Seconde confirmation : le compte est partagé avec l'app et le site Marketplace, jamais supprimé en deux touchers.
  const confirmerSuppression = () => {
    if (deletingAccountRef.current) return;
    Alert.alert(
      t('profile.deleteAccountFinalTitle', 'Dernière confirmation'),
      t('profile.deleteAccountFinal', "Votre compte Pearl Streets sera supprimé ici, sur l'app Marketplace et sur le site. Voulez-vous vraiment continuer ?"),
      [
        { text: t('profile.cancel', 'Annuler'), style: 'cancel' },
        { text: t('profile.deleteAccountFinalAction', 'Oui, supprimer mon compte'), style: 'destructive', onPress: executerSuppression },
      ]
    );
  };

  const supprimerCompte = () => {
    if (deletingAccountRef.current) return;
    Alert.alert(
      t('profile.deleteAccountTitle', 'Supprimer mon compte'),
      t('profile.deleteAccountConfirm', "Attention : votre compte est un compte Pearl Streets partagé. Le supprimer ici le supprime aussi sur l'app et le site Marketplace Pearl Streets (commandes, favoris, fidélité). Vos données sont conservées le temps requis par la loi puis effacées. Vous pouvez restaurer votre compte pendant 30 jours ; ensuite, la suppression est définitive."),
      [
        { text: t('profile.cancel', 'Annuler'), style: 'cancel' },
        { text: t('profile.deleteAccountAction', 'Supprimer'), style: 'destructive', onPress: confirmerSuppression },
      ]
    );
  };

  const executerSuppression = async () => {
    if (deletingAccountRef.current) return;
    deletingAccountRef.current = true;
    setDeletingAccount(true);
    let res;
    try { res = await apiDeleteAccount(); } catch (e) { res = { success: false }; }
    deletingAccountRef.current = false;
    if (vivant.current) setDeletingAccount(false);
    if (!res || !res.success) {
      Alert.alert(
        t('profile.deleteAccountErrTitle', 'Suppression impossible'),
        t('profile.deleteAccountErr', 'La suppression du compte a échoué. Vérifiez votre connexion et réessayez.')
      );
      return;
    }
    // Effacer toutes les données locales (comme à la déconnexion)
    try {
      await clearLocalUserData();
      DeviceEventEmitter.emit('USER_DATA_CLEARED');
      DeviceEventEmitter.emit('CART_COUNT_CHANGED');
    } catch (e) {}
    Alert.alert(
      t('profile.deleteAccountDoneTitle', 'Compte supprimé'),
      t('profile.deleteAccountDone', 'Votre compte a bien été supprimé.')
    );
    if (onLogout) onLogout();
  };

  const defaultAddress = adresseParDefaut(addresses);
  // Repli : si le carnet d'adresses est vide, on affiche l'adresse donnée à
  // l'inscription (stockée sur le profil) plutôt que « Non définie ».
  const registrationAddress = React.useMemo(() => adresseInscription(profile), [profile]);
  const valeurAdresse = defaultAddress ? formatSavedAddress(defaultAddress) : (registrationAddress || t('profile.noAddress'));

  // « Femme · 32 ans · 168 cm · 62 kg · Yoga » dès que la taille ou le poids est connu.
  const resumeSport = sport && (sport.heightCm || sport.weightKg) ? [
    sport.sex ? t(sport.sex === 'f' ? 'menus.nutri.female' : 'menus.nutri.male') : null,
    sport.age ? `${sport.age} ${t('menus.muscu.compo_unitAns')}` : null,
    sport.heightCm ? `${sport.heightCm} ${t('menus.muscu.compo_unitCm')}` : null,
    sport.weightKg ? `${sport.weightKg} ${t('menus.muscu.compo_unitKg')}` : null,
    t(`menus.muscu.ac_${sport.activite}`),
  ].filter(Boolean).join(' · ') : '';

  const p = profile || {};
  const nomComplet = (p.prenom || '') + ' ' + (p.nom || '');
  // Sans prénom ni nom : le pseudo, sinon l'e-mail (jamais une ligne vide).
  const nomAffiche = nomComplet.trim() || (p.pseudo ? '@' + p.pseudo : '') || p.email || '';
  const initials = (p.prenom || p.nom || '').trim().charAt(0).toUpperCase();
  // Anneau de l'avatar : bleu tant qu'aucune commande.
  const statusRingColor = (nbCommandes === 0) ? THEME.info : BRAND;
  const langue = i18nInstance.language;
  const valeurLangue = `${drapeauLangue(langue)} ${nomLangue(langue)}`;
  const libelleApparence = t(LIBELLE_APPARENCE[PREFERENCE_APPARENCE] || LIBELLE_APPARENCE.clair);
  const valeurDevise = currency ? `${currency.flag || ''} ${currency.code || ''}`.trim() : '';

  return (
    <SafeAreaView style={profStyles.screen} edges={['top']}>
      <View style={profStyles.header}>
        <Text style={profStyles.title}>{t('tabs.profile')}</Text>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={actualisation} onRefresh={actualiser} tintColor={THEME.ink} colors={[THEME.ink]} />}
      >
        {!isAuth ? (
          <>
            {/* Invité : une action principale (Pearl Streets, sinon Se connecter), puis le lien d'inscription */}
            <View style={profStyles.guestHero}>
              <View style={profStyles.guestHeroIcon}>
                <Ionicons name="person-circle-outline" size={54} color={MARCHE.ink} />
              </View>
              <TexteEquilibre style={profStyles.guestHeroTitle}>{t('profile.guestTitle', 'Vous n\'êtes pas connecté')}</TexteEquilibre>
              <TexteEquilibre style={profStyles.guestHeroHint}>{t('profile.guestHint', 'Connectez-vous pour gérer votre profil, vos commandes et la livraison.')}</TexteEquilibre>
              <BoutonPearlStreets style={{ alignSelf: 'stretch', marginTop: 16 }} />
              <TouchableOpacity activeOpacity={0.85} onPress={demanderConnexion} style={psDisponible ? profStyles.guestHeroBtnAlt : profStyles.guestHeroBtn} accessibilityRole="button">
                <Ionicons name="log-in-outline" size={18} color={psDisponible ? MARCHE.ink : MARCHE.blanc} />
                <Text numberOfLines={1} style={psDisponible ? profStyles.guestHeroBtnAltTxt : profStyles.guestHeroBtnTxt}>{t('auth.loginBtn', 'Se connecter')}</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.7} onPress={() => DeviceEventEmitter.emit('OPEN_AUTH', { signup: true })} style={profStyles.guestHeroLien} accessibilityRole="button"
                hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}>
                <Text style={profStyles.guestHeroLienTxt}>
                  {t('auth.noAccountPearl', 'Pas de compte ? ')}
                  <Text style={profStyles.guestHeroLienFort}>{t('auth.signupBtn', "S'inscrire")}</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            {erreurProfil ? (
              <CarteErreur texte={t('profile.chargementErreur', 'Impossible de charger votre profil. Vérifiez votre connexion.')} onReessayer={actualiser} />
            ) : null}
            {/* Carte identité : l'avatar change la photo, le bouton ouvre « Modifier le profil » */}
            {!profilConnu ? <SqueletteProfil style={profStyles.profileCard} /> : (
              <View style={profStyles.profileCard}>
                <TouchableOpacity onPress={pickPhoto} activeOpacity={0.8} style={profStyles.avatarWrap}
                  accessibilityRole="button" accessibilityLabel={t('profile.photoPermissionTitle', 'Photo')}>
                  <View style={[profStyles.avatar, { borderColor: statusRingColor }]}>
                    {typeof p.photo === 'string' && p.photo && (/^(https?:|data:|file:|content:)/i.test(p.photo) || p.photo.startsWith('/')) ? (
                      <ImageCache source={{ uri: p.photo }} style={profStyles.avatarImg} />
                    ) : (
                      <Text style={profStyles.avatarInitials}>{initials || '👤'}</Text>
                    )}
                  </View>
                  <View style={profStyles.avatarBadge}>
                    <Ionicons name="camera" size={14} color={MARCHE.ink} />
                  </View>
                </TouchableOpacity>
                {nomAffiche ? <Text numberOfLines={1} style={profStyles.profileName}>{nomAffiche}</Text> : null}
                {p.pseudo && nomComplet.trim() ? <Text numberOfLines={1} style={profStyles.profileHandle}>@{p.pseudo}</Text> : null}
                <TouchableOpacity activeOpacity={0.85} onPress={ouvrirEdition} style={profStyles.editBtn} accessibilityRole="button">
                  <Ionicons name="create-outline" size={16} color={THEME.brandDark} />
                  <Text numberOfLines={1} style={profStyles.editBtnTxt}>{t('profile.editProfile')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Statut de vérification (compte pro) */}
            {p.role === 'professionaluser' && (
              <View style={profStyles.section}>
                <Text numberOfLines={1} style={profStyles.guestPrefTitle}>{t('profile.verificationStatus', 'Statut de vérification')}</Text>
                {!p.isVerified && (
                  <View style={[profStyles.banner, profStyles.bannerWarn]}>
                    <Ionicons name="time-outline" size={20} color={ETATS.alerte.texte} />
                    <TexteEquilibre style={[profStyles.bannerTxt, { color: ETATS.alerte.texte }]}>{t('profile.verificationPending', 'Votre compte est en cours de vérification par notre équipe.')}</TexteEquilibre>
                  </View>
                )}
                {p.isVerified && (
                  <View style={[profStyles.banner, profStyles.bannerOk]}>
                    <Ionicons name="checkmark-circle" size={20} color={THEME.brandDark} />
                    <Text style={[profStyles.bannerTxt, { color: THEME.brandDark }]}>{t('profile.verificationApproved', 'Compte vérifié')}</Text>
                  </View>
                )}
                {docStatuses && (
                  <View style={profStyles.docCard}>
                    {[
                      { key: 'kbiss_status', label: t('auth.docKbiss', 'Kbis') },
                      { key: 'iban_status', label: t('auth.docIban', 'IBAN / RIB') },
                      { key: 'identityCardFront_status', label: t('auth.docIdFront', 'Carte d\'identité (recto)') },
                      { key: 'identityCardBack_status', label: t('auth.docIdBack', 'Carte d\'identité (verso)') },
                      { key: 'proofOfAddress_status', label: t('auth.docProofAddress', 'Justificatif de domicile') },
                    ].map((doc, i) => {
                      const status = docStatuses[doc.key] || 'pending';
                      const icon = status === 'approved' ? 'checkmark-circle' : status === 'rejected' ? 'close-circle' : 'time-outline';
                      const color = status === 'approved' ? THEME.brand : status === 'rejected' ? THEME.danger : THEME.warn;
                      const tint = status === 'approved' ? THEME.brandSoft : status === 'rejected' ? THEME.dangerSoft : THEME.warnSoft;
                      const label = status === 'approved' ? (t('profile.docApproved', 'Approuvé')) : status === 'rejected' ? (t('profile.docRejected', 'Rejeté')) : (t('profile.docPending', 'En attente'));
                      return (
                        <View key={doc.key} style={[profStyles.docRow, i < 4 && profStyles.docDivider]}>
                          <View style={[profStyles.docIcon, { backgroundColor: tint }]}>
                            <Ionicons name={icon} size={17} color={color} />
                          </View>
                          <Text numberOfLines={1} style={profStyles.docLabel}>{doc.label}</Text>
                          <View style={[profStyles.docStatusPill, { backgroundColor: tint }]}>
                            <Text style={[profStyles.docStatusTxt, { color }]}>{label}</Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

          </>
        )}

        {/* Mes achats : commandes (connexion demandée sans compte), favoris (gardés
            sur l'appareil, sans compte), Pearl One et la cagnotte */}
        <View style={profStyles.section}>
          <Text style={profStyles.guestPrefTitle}>{t('profile.groupeAchats', 'Mes achats')}</Text>
          <View style={profStyles.settingsCard}>
            <RowReglage icone="receipt-outline" libelle={t('profile.myOrders', 'Mes commandes')} valeur={t('profile.myOrdersHint', 'Suivez et retrouvez vos commandes')} valeurEquilibree onPress={isAuth ? ouvrirCommandes : demanderConnexion} separateur />
            <RowReglage icone="heart-outline" libelle={t('tabs.favorites')} valeur={t('favorites.manageHint', 'Vos boutiques et produits favoris')} valeurEquilibree onPress={ouvrirFavoris} separateur />
            <CartePearlOne integre connecte={!!isAuth} />
          </View>
        </View>

        {/* Mon compte : adresse, paiement, partage de listes */}
        {isAuth ? (
          <View style={profStyles.section}>
            <Text style={profStyles.guestPrefTitle}>{t('profile.groupeCompte', 'Mon compte')}</Text>
            <View style={profStyles.settingsCard}>
              <RowReglage icone="location-outline" libelle={t('profile.deliveryAddress')} valeur={valeurAdresse} onPress={ouvrirAdresses} separateur />
              <RowReglage icone="card-outline" libelle={t('cart.paymentMethods', 'Moyens de paiement')} valeur={t('cart.paymentMethodsHint', 'Vos cartes pour payer')} valeurEquilibree onPress={ouvrirPaiement} separateur />
              <RowReglage icone="git-network-outline" libelle={t('profile.listShares', 'Partage de listes')}
                valeur={nbDemandes > 0 ? t('counts.pendingRequests', { count: nbDemandes }) : t('profile.manageShares', 'Demandes reçues · utilisateurs bloqués')}
                valeurEquilibree pastille={nbDemandes} onPress={ouvrirPartage} />
            </View>
          </View>
        ) : null}

        {/* Préférences : accessibles SANS connexion */}
        <View style={profStyles.section}>
          <Text style={profStyles.guestPrefTitle}>{t('profile.preferences', 'Préférences')}</Text>
          <View style={profStyles.settingsCard}>
            {/* Mon profil sport : la fiche commune à Sport et aux Menus, en une page */}
            <RowReglage icone="body-outline" libelle={t('profile.sportProfil')} valeur={resumeSport || t('profile.sportProfilAide')} valeurEquilibree onPress={ouvrirSport} separateur />
            {/* Réglages des repas et du sport : les Réglages des menus (même écran que Menus > Réglages des menus) */}
            <RowReglage icone="restaurant-outline" libelle={t('profile.mealSportSettings')} valeur={t('profile.mealSportSettingsHint')} valeurEquilibree onPress={ouvrirReglagesRepas} separateur />
            <RowReglage icone="language-outline" libelle={t('profile.language')} valeur={valeurLangue} onPress={ouvrirLangue} separateur />
            <RowReglage icone="cash-outline" libelle={t('profile.currency')} valeur={valeurDevise} onPress={ouvrirDevise} separateur />
            <RowReglage icone={ICONE_APPARENCE[PREFERENCE_APPARENCE] || ICONE_APPARENCE.clair} libelle={t('profile.apparence')} valeur={libelleApparence} onPress={ouvrirApparence} />
          </View>
        </View>

        {/* Plus : l'aide et la confidentialité (avec ou sans compte), Devenir livreur (compte connecté) puis les pages légales */}
        <LegalLinks titre={t('profile.groupePlus', 'Plus')} avant={<>
          <RowReglage icone="help-buoy-outline" libelle={t('commande.besoinAide', "Besoin d'aide ?")} valeur={isAuth ? t('commande.besoinAideChat', 'Notre assistant et notre équipe vous répondent dans le chat.') : t('commande.besoinAideTexte', 'Notre équipe vous répond par e-mail.')} valeurEquilibree onPress={ouvrirAide} separateur />
          <RowReglage icone="lock-closed-outline" libelle={t('profile.confidentialite')} valeur={t('profile.confidentialiteAide')} valeurEquilibree onPress={ouvrirConfidentialite} separateur />
          {isAuth ? (
            <RowReglage icone="bicycle" libelle={t('profile.becomeDriver', 'Devenir livreur')} valeur={t('profile.driverSubtitle', 'Livrez et gagnez un complément de revenu')} valeurEquilibree onPress={ouvrirLivreur} separateur />
          ) : null}
        </>} />

        {isAuth ? (
          <>
            <View style={[profStyles.section, { marginBottom: 8 }]}>
              <TouchableOpacity activeOpacity={0.85} onPress={seDeconnecter} style={profStyles.logoutBtn} accessibilityRole="button">
                <Ionicons name="log-out-outline" size={18} color={THEME.danger} />
                <Text numberOfLines={1} style={profStyles.logoutTxt}>{t('profile.logout')}</Text>
              </TouchableOpacity>
            </View>
            <View style={[profStyles.section, { marginBottom: 24 }]}>
              <TouchableOpacity activeOpacity={0.85} disabled={deletingAccount} onPress={supprimerCompte} style={profStyles.deleteAccountBtn} accessibilityRole="button">
                {deletingAccount
                  ? <ActivityIndicator size="small" color={THEME.danger} />
                  : <Ionicons name="trash-outline" size={16} color={THEME.danger} />}
                <Text numberOfLines={1} style={profStyles.deleteAccountTxt}>{t('profile.deleteAccount', 'Supprimer mon compte')}</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* Fenêtres : une seule ouverte à la fois (feuille) */}
      {isAuth && feuille === 'paiement' ? (
        <PaymentMethodsModal visible t={t} onClose={fermerFeuille} />
      ) : null}
      {feuille === 'aide' ? (
        <Modal figer visible animationType="slide" onRequestClose={fermerFeuille} onDismiss={passerALaSuivante}>
          <ChatAide onFermer={fermerFeuille} t={t} ticket={ticketAide} sujet={t('profile.aideSujet', "Pearl List : demande d'aide")} />
        </Modal>
      ) : null}
      <ModaleConfidentialite visible={feuille === 'confidentialite'} onClose={fermerFeuille} onDismiss={passerALaSuivante} />
      <ModaleLivreur visible={feuille === 'livreur'} onClose={fermerFeuille} onDismiss={passerALaSuivante} />
      <ModaleEditionProfil visible={feuille === 'edition'} profile={profile} onClose={fermerFeuille} onDismiss={passerALaSuivante} onEnregistrer={enregistrerProfil} />
      <ModaleLangue visible={feuille === 'langue'} onClose={fermerFeuille} onDismiss={passerALaSuivante} />
      <ModaleApparence visible={feuille === 'apparence'} onClose={fermerFeuille} onDismiss={passerALaSuivante} />
      <ModaleDevise visible={feuille === 'devise'} onClose={fermerFeuille} onDismiss={passerALaSuivante} />
      <ModaleProfilSport visible={feuille === 'sport'} onClose={fermerFeuille} onDismiss={passerALaSuivante} onEnregistre={lireSport} />
      <ModaleReglagesRepas visible={feuille === 'repas'} onClose={fermerFeuille} onDismiss={passerALaSuivante} onPasPret={menusPasPrets} />
      <ModaleAdresses
        visible={feuille === 'adresses'}
        vue={vueAdresses}
        direct={adressesDirect}
        adresses={addresses}
        chargement={addressLoading}
        erreur={erreurAdresses}
        onRecharger={loadAddresses}
        onMajLocale={setAddresses}
        onVue={setVueAdresses}
        onFermer={fermerFeuille}
        onDismiss={passerALaSuivante}
        onAdresseEnregistree={adresseEnregistree}
      />
    </SafeAreaView>
  );
}
