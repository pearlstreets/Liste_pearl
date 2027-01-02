import React from "react";
import { resolveCategoryId } from "../../services/products";
import { champsCommande, articleSansFiche, signaturePanier, etatCommandesEnAttente, ajouterAuPanier, memeArticle, positionArticle, boutiqueDuGroupe, empreinteReception, receptionARefaire, ligneARemettre, annulerEcartees, courseEcartee } from "../../lib/panier";
import { avecProvenance, sansProvenance } from "../../lib/provenanceAchat";
import { cocherAchats } from "../../lib/cocherAchats";
import { blocage, texteBlocage, grouperPourCommande, lignesVues } from "../../lib/panierCommun";
import { modifierPanier as ecrirePanier, synchroniser, PANIER_AVIS, compteConnecte, verifierAvantPaiement, verifierCourse, reverifierPrix, poserRetrait, seulAuServeur, annoncerCommande, reserverPourCommande, libererCommandes, retirerPayees } from "../../lib/panierServeur";
import { hydrateShops, loadShops } from "../../lib/shopsCache";
import { ecartsDeStock, appliquerEcarts, refusDeStock, appliquerRefus } from "../../lib/variantes";
import { getMarketplaceOrderStatuses, getDetailCommandeServeur, annulerCommandeRetrait } from "../../services/orders";
import { fetchAddresses, createAddress } from "../../services/addresses";
import { getProfile } from "../../services/profile";
import { lireCagnotte, CAGNOTTE_CHANGE } from "../../services/cagnotte";
import { fetchPhotonSuggestions } from "../../lib/photon";
import { signalerPaiement } from "../../services/avisStore";
import { COUNTRIES } from "../../lib/countries";

// Téléphone du compte souvent enregistré avec l'indicatif (« 33647055417 » ou
// « +33 6 47… ») : on le sépare pour ne pas l'afficher deux fois.
const decouperTelephone = (raw, pays) => {
  const brut = String(raw || '').replace(/[^\d+]/g, '');
  const parDefaut = (COUNTRIES.find(c => c.name === pays)?.dial) || '+33';
  if (!brut) return { phone_code: parDefaut, phone_number: '' };
  const dials = COUNTRIES.map(c => c.dial).filter(Boolean).sort((a, b) => b.length - a.length);
  if (brut.startsWith('+')) {
    const d = dials.find(x => brut.startsWith(x));
    if (d) return { phone_code: d, phone_number: brut.slice(d.length) };
    return { phone_code: parDefaut, phone_number: brut };
  }
  const sansPlus = parDefaut.slice(1);
  if (brut.startsWith(sansPlus) && brut.length - sansPlus.length >= 8 && brut.length - sansPlus.length <= 10) {
    return { phone_code: parDefaut, phone_number: brut.slice(sansPlus.length) };
  }
  return { phone_code: parDefaut, phone_number: brut };
};
import { getSecureItem } from "../../services/secureStorage";
import { createDeliveryOrder, cancelDelivery, DELIVERY_STATUS } from "../../services/delivery";
// Paiement carte réel (Option A) : tunnel commande Marketplace + SDK Stripe natif.
import { addToCartApi, updateCartMetaApi, updateCartMetaAvecStatut, createOrderApi, payOrderApi, getSavedCardsApi } from "../../services/payment";
import { driveComplet, corpsDrive, codeErreur, nettoyerDrive, driveActifPourCategorie } from "../../lib/drive";
import { estRefusSurPlaceSeul } from "../../lib/surPlaceSeul";
import { articlesDeLaBoutique, separerArticlesPayes, separerCategories, slugsDuGroupe } from "../../lib/commandeRetrait";
import { creerCommandes, etatCommande, relireEnAttente, relireCourse, suiteDeLaCourse, articlesNonPayes, courseDepuisServeur, inscrireUneFois } from "../../lib/tunnelRetrait";
import { messageRefus, stockDuRefus } from "../../lib/refusCommande";
import { StripeAvailable } from "../../services/stripeNative";
import CardPaymentModal from "../../components/CardPaymentModal";
import { useTranslation } from "react-i18next";
import { messageRefusCode } from "../../lib/messageServeur";
import { DeviceEventEmitter } from "react-native";
import SearchPopup from "../../components/SearchPopup";
import Modal from "../../components/DeuxEcrans";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, FlatList, Alert, ActivityIndicator, ScrollView, Platform, KeyboardAvoidingView, Animated, AppState } from "react-native";
import { useGlisserPourFermer, ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useFocusEffect, useRoute } from "@react-navigation/native";
import { Ionicons } from "../../components/ui/IoniconsSens";
import RepeatButton from "../../components/ui/RepeatButton";
import { MARCHE, SERIF, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { useCurrency } from "../../components/commun/devise";
import { ProductThumb } from "../../components/commun/ProductImage";
import { VignetteProduit } from "../shop/ImageProduit";
import { KEY_CART, KEY_PENDING_PAYMENT, KEY_PAIEMENTS_SUSPENS, KEY_PROFILE, KEY_ORDER_HISTORY } from "../../lib/constants";
import { cartStyles } from "./cartStyles";
import OrderTracker from "./OrderTracker";
import { formatSavedAddress, formatAddressContact } from "./adresses";
import { useCommandes, modifierHistorique } from "./orders/useCommandes";
import { marquerPaiement } from "../../services/otaRapide";
import { ListeCommandes } from "./orders/HistoriqueCommandes";
import { DetailCommande } from "./orders/DetailCommande";
import { SquelettePanier } from "../../components/ui/squelettes/Panier";
import { prendreCommandeAOuvrir, trouverCommande, EVENEMENT_OUVRIR } from "../../services/pushToucher";
import { sousCategorie } from "../../lib/sousCategorie";
import { getAvailableCouponsApi, validateCouponApi } from "../../services/coupons";
import { etatMinimum, boutiquesSousMinimum, dateIso, choisirCreneaux, libelleJourLong, fusionnerInstructions, etageNumerique, compterArticles, restrictionsModes, modeImpose, selectionConservee, heureDebutComplete, retirerArticle, changerQuantite, prixCatalogueAppliques, cleJours, premierCreneauDuJour } from "./parcours/logique";
import { useInfosBoutiques, useSuggestions, useCreneauxApi, useEstimationLivraison, lireCatalogue, prochainJourAvecCreneaux } from "./parcours/hooks";
import BandeauMinimum from "./parcours/BandeauMinimum";
import LigneProduit from "./parcours/LigneProduit";
import FeuilleEtAvecCeci from "./parcours/FeuilleEtAvecCeci";
import ModeLivraison from "./parcours/ModeLivraison";
import BasPanier from "./parcours/BasPanier";
import CarteComparaison from "./parcours/CarteComparaison";
import FeuilleComparaison from "./parcours/FeuilleComparaison";
import { useComparaisonPanier } from "./parcours/useComparaisonPanier";
import { prendreOffre, annulerOffre } from "./parcours/comparaison";
import FormulaireDrive from "./parcours/FormulaireDrive";
import Creneaux from "./parcours/Creneaux";
import { KEY_DERNIERE_RECEPTION, lireDerniereReception, valeurDerniereReception, adresseEncoreValide, creneauPreselectionne } from "./parcours/memoireCommande";
import InstructionsLivraison from "./parcours/InstructionsLivraison";
import CarteRetrait from "./parcours/CarteRetrait";
import { LigneInfo, CodePromo, DetailFrais, CaseCGV, BesoinAide, BoutonBasFixe, VendeursRetractation } from "./parcours/Recapitulatif";
import { formatEuros, prixConvertis } from "../../lib/rates";
import { EVENEMENT_CHANGEMENT_COMPTE } from "../../lib/changementCompte";
import { ps } from "./parcours/styles";
import ListeMagique from "./parcours/ListeMagique";
import TexteEquilibre from "../../components/ui/TexteEquilibre";
import { allerA } from "../../app/onglets";
import { creerStyles } from "../../components/ui/apparence";
import { noterEtape, useEcran } from '../../services/ecransUsage';

// Panier vide : boutons « Parcourir les boutiques » et « Comparer ma liste » (mise en page seule).
const VIDE_ACTIONS = { alignSelf: 'stretch', marginTop: 16, gap: 10 };

// Digicode, interphone, étage et commentaire par adresse (l'adresse
// enregistrée n'a pas ces champs) : gardés sur l'appareil.
const KEY_INSTRUCTIONS_ADRESSE = 'PL_INSTRUCTIONS_ADRESSE';
// Acceptation des CGV mémorisée sur l'appareil, par version des CGV : à
// changer quand les CGV changent, pour les faire accepter de nouveau.
const KEY_CGV_ACCEPTEES = 'PL_CGV_ACCEPTEES';
const CGV_VERSION = '1';


// Rayons chargé à la première ouverture (wrapper d'identité stable, module en cache ensuite).
function RayonsScreen(props) {
  const Ecran = require('../shop/rayons/RayonsScreen').default;
  return <Ecran {...props} />;
}

// Bandeau « Annuler » de l'écran de séance, chargé au premier article retiré.
function BandeauAnnuler({ toast, onHide, bottom, t }) {
  if (!toast) return null;
  const { UndoToast } = require('../../components/menus/muscu/SeanceParts');
  return <UndoToast toast={toast} onHide={onHide} bottom={bottom} t={(_cle, defaut) => t('cart.cancel', defaut)} />;
}

// integre : affiché dans l'onglet Acheter (sous son segment, sans marge du haut).
// pied : partie « À acheter » montée par Acheter sous le panier, dans la même
// liste qui défile (panier vide : une ligne courte au-dessus, pas de grand
// écran vide). defilerVersPied : compteur, chaque hausse fait défiler jusqu'à elle.
const LISTE_VIDE = [];
const CACHE_VUE = { display: 'none' };
const CartScreen = ({ isAuth, integre = false, actif = true, pied = null, defilerVersPied = 0, onOuvrirBoutique }) => {
  const { t, i18n } = useTranslation();
  const { fmtPrice, currency } = useCurrency();
  const navigation = useNavigation();
  const [cartItems, setCartItems] = React.useState([]);
  // Solde de la cagnotte (connecté) : lu une fois, puis relu par CAGNOTTE_CHANGE.
  // Affichage seul (pastille) ; hors ligne ou nul : rien n'est montré.
  const [soldeCagnotte, setSoldeCagnotte] = React.useState(0);
  React.useEffect(() => {
    if (!isAuth) { setSoldeCagnotte(0); return undefined; }
    let vivant = true;
    lireCagnotte()
      .then((c) => { if (vivant) setSoldeCagnotte(c && Number(c.solde) > 0 ? Number(c.solde) : 0); })
      .catch(() => {});
    const sub = DeviceEventEmitter.addListener(CAGNOTTE_CHANGE, (c) => {
      if (vivant && c) setSoldeCagnotte(Number(c.solde) > 0 ? Number(c.solde) : 0);
    });
    return () => { vivant = false; sub.remove(); };
  }, [isAuth]);
  const [orderVisible, setOrderVisible] = React.useState(false);
  const [confirmVisible, setConfirmVisible] = React.useState(false);
  // Popup intégrée (design app) affichée AU-DESSUS de la feuille Confirmer.
  // iOS n'empile pas 2 Modals → on la rend en overlay DANS le Modal confirm
  // (pas via un 2e Modal). { title, message, tone:'error'|'warning'|'info' }.
  const [popup, setPopup] = React.useState(null);
  const [placedOrder, setPlacedOrder] = React.useState(null); // snapshot de la commande passée (pour le suivi)
  const [placing, setPlacing] = React.useState(false);
  const placingRef = React.useRef(false); // garde d'idempotence anti double-création
  const [selectedCart, setSelectedCart] = React.useState({});
  const [orderMode, setOrderMode] = React.useState('delivery'); // 'delivery' | 'collect'
  // Drive : retrait sans descendre de voiture, option du retrait (orderMode reste 'collect').
  const [driveOn, setDriveOn] = React.useState(false);
  const [vehicule, setVehicule] = React.useState({ plaque: '', vehicule: '', place: '' });
  const [cartSearchVisible, setCartSearchVisible] = React.useState(false);
  const [cartSearchShop, setCartSearchShop] = React.useState('');

  // « Ajouter un produit » sous une boutique : ouvre sa vraie fiche (onglet Boutiques), avec ses
  // produits, options, stocks et prix réels. `onOuvrirBoutique` est fourni par AcheterScreen.
  const ouvertureBoutiqueRef = React.useRef(false);
  const [boutiqueEnOuverture, setBoutiqueEnOuverture] = React.useState(null);
  const ouvrirFicheBoutique = async (group) => {
    if (ouvertureBoutiqueRef.current || typeof onOuvrirBoutique !== 'function') return;
    ouvertureBoutiqueRef.current = true;
    try {
      let shop = boutiqueDuGroupe(group, await hydrateShops('product_purchase'));
      let recues = null;
      if (!shop) {
        setBoutiqueEnOuverture(group.shop);
        recues = await loadShops('product_purchase', { timeoutMs: 8000 }).catch(() => null);
        shop = boutiqueDuGroupe(group, recues);
      }
      if (shop) onOuvrirBoutique(shop);
      // Aucune boutique reçue : c'est le réseau, pas la boutique.
      else if (!recues || !recues.length) Alert.alert(group.shop, t('cart.echecReseau'));
      else Alert.alert(group.shop, t('cart.noShopProductFound', 'Aucun produit trouvé pour cette boutique.'));
    } finally {
      ouvertureBoutiqueRef.current = false;
      setBoutiqueEnOuverture(null);
    }
  };
  const [addresses, setAddresses] = React.useState([]);
  const [addressesLoading, setAddressesLoading] = React.useState(false);
  const [selectedAddressId, setSelectedAddressId] = React.useState(null);
  const [addressPickerVisible, setAddressPickerVisible] = React.useState(false);
  // Formulaire « ce qui manque » ouvert par le bouton Continuer du panier.
  const [addrFormVisible, setAddrFormVisible] = React.useState(false);
  const [addrForm, setAddrForm] = React.useState({ first_name: '', last_name: '', phone_code: '+33', phone_number: '', house_building: '', road_area_colony: '', pincode: '', city: '', countryFlag: 'FR', lat: null, lang: null });
  // Digicode, interphone, étage, commentaire du formulaire d'adresse.
  const [addrInstr, setAddrInstr] = React.useState({});
  const [addrSaving, setAddrSaving] = React.useState(false);
  const [addrSugg, setAddrSugg] = React.useState([]);
  const addrSuggTimer = React.useRef(null);
  // Minuteries entre deux fenêtres (iOS n'en empile pas deux) : toutes
  // annulées au démontage, jamais un setState sur un écran disparu.
  const minuteries = React.useRef(new Set());
  const planifier = React.useCallback((fn, ms) => {
    const id = setTimeout(() => { minuteries.current.delete(id); fn(); }, ms);
    minuteries.current.add(id);
    return id;
  }, []);
  React.useEffect(() => () => {
    minuteries.current.forEach((id) => clearTimeout(id));
    minuteries.current.clear();
    if (addrSuggTimer.current) clearTimeout(addrSuggTimer.current);
  }, []);
  const [selectedDateIndex, setSelectedDateIndex] = React.useState(0);
  const [selectedSlot, setSelectedSlot] = React.useState(null);
  const [addProductShop, setAddProductShop] = React.useState(null); // shop name for add product popup
  const [addProductSearch, setAddProductSearch] = React.useState('');
  // Vue affichée : 'panier' ou 'commandes' (Mes commandes, ouverte par le lien en haut du panier).
  const [vue, setVue] = React.useState('panier');
  useEcran(vue === 'commandes' ? 'mes_commandes' : 'panier', actif, 'acheter');
  // Historique, détail et suivi live des commandes (une seule instance : le
  // relevé livraison 30 s et le suivi 5 s du détail vivent ici).
  const mesCommandes = useCommandes(t);
  const { setDetailOrder, loadOrders } = mesCommandes;

  // Retour au premier plan : nouveau rendu, pour que les jours suivent la date et l'heure.
  const [, rafraichirJours] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (etat) => { if (etat === 'active') rafraichirJours(); });
    return () => sub.remove();
  }, []);
  const cleJour = cleJours(new Date());

  // Générer les 7 prochains jours (exclure aujourd'hui si aucun créneau dispo)
  const deliveryDays = React.useMemo(() => {
    const days = [];
    const joursSemaine = [t('cart.days.sun'), t('cart.days.mon'), t('cart.days.tue'), t('cart.days.wed'), t('cart.days.thu'), t('cart.days.fri'), t('cart.days.sat')];
    const mois = [t('cart.months.jan'), t('cart.months.feb'), t('cart.months.mar'), t('cart.months.apr'), t('cart.months.may'), t('cart.months.jun'), t('cart.months.jul'), t('cart.months.aug'), t('cart.months.sep'), t('cart.months.oct'), t('cart.months.nov'), t('cart.months.dec')];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      // Vérifier si aujourd'hui a des créneaux
      if (i === 0) {
        if (!premierCreneauDuJour(new Date())) continue; // Pas de créneau aujourd'hui, on skip
      }
      days.push({
        date: d,
        label: i === 0 ? t('cart.today') : i === 1 ? t('cart.tomorrow') : joursSemaine[d.getDay()],
        dayName: joursSemaine[d.getDay()],
        // Chinois, japonais : « 12月23日 », le mois avant le jour.
        sub: /^(zh|ja)/.test(i18n.language || '') ? mois[d.getMonth()] + d.getDate() + '日' : d.getDate() + ' ' + mois[d.getMonth()],
      });
    }
    return days;
  }, [t, i18n.language, cleJour]);

  // Générer créneaux de 30 min (de 8h à 22h, en partant de maintenant+2h si aujourd'hui)
  const deliverySlots = React.useMemo(() => {
    const slots = [];
    const day = deliveryDays[selectedDateIndex]?.date;
    if (!day) return slots;
    const now = new Date();
    const isToday = day.toDateString() === now.toDateString();
    let startHour = 8;
    let startMin = 0;
    if (isToday) {
      const premier = premierCreneauDuJour(now);
      if (!premier) return slots;
      startHour = premier.h;
      startMin = premier.m;
    }
    for (let h = startHour; h < 22; h++) {
      for (let m = (h === startHour ? startMin : 0); m < 60; m += 30) {
        const from = h.toString().padStart(2,'0') + 'h' + m.toString().padStart(2,'0');
        const toH = m === 30 ? h + 1 : h;
        const toM = m === 30 ? 0 : 30;
        const to = toH.toString().padStart(2,'0') + 'h' + toM.toString().padStart(2,'0');
        if (toH > 22) break;
        slots.push(from + ' - ' + to);
      }
    }
    return slots;
  }, [selectedDateIndex, deliveryDays]);

  // Créneaux générés dans l'app : jamais présélectionnés (horaires
  // indicatifs, voir creneauxAffiches plus bas).

  // Profil du compte (adresse saisie à l'inscription) : adresse par défaut
  // quand le carnet est vide, et pré-remplissage du formulaire du panier.
  const profilCompteRef = React.useRef(null);
  const adresseCompteTenteeRef = React.useRef(false);

  const addressesRef = React.useRef(addresses);
  addressesRef.current = addresses;
  const loadAddresses = React.useCallback(async () => {
    // Liste déjà affichée : relecture silencieuse (pas de clignotement ni de rendu inutile).
    if (addressesRef.current.length === 0) setAddressesLoading(true);
    try {
      const list = await fetchAddresses();
      let arr = Array.isArray(list) ? list : [];
      // Carnet vide : l'adresse du compte devient l'adresse par défaut
      // (enregistrée une seule fois dans le carnet, puis sélectionnée).
      if (arr.length === 0) {
        let prof = null;
        try { prof = await getProfile(); } catch (_) {}
        profilCompteRef.current = prof;
        if (!adresseCompteTenteeRef.current && prof && (prof.address || '').trim() && (prof.city || '').trim()) {
          adresseCompteTenteeRef.current = true;
          try {
            await createAddress({
              first_name: prof.prenom || prof.firstName || '', last_name: prof.nom || prof.lastName || '',
              ...decouperTelephone(prof.phone, prof.country),
              house_building: prof.address.trim(), road_area_colony: prof.addressSupplement || '',
              pincode: prof.postalCode || '', city: prof.city.trim(), state: '',
              address_type: 'home',
              countryFlag: (COUNTRIES.find(c => c.name === prof.country)?.code || 'FR'),
              lat: null, lang: null,
            });
            const relu = await fetchAddresses();
            arr = Array.isArray(relu) ? relu : [];
          } catch (_) {}
        }
      }
      setAddresses((prev) => (JSON.stringify(prev) === JSON.stringify(arr) ? prev : arr));
      setSelectedAddressId((prev) => {
        if (prev != null && arr.some((a) => String(a.id) === String(prev))) return prev;
        const def = arr.find((a) => a.is_default) || arr[0];
        return def ? def.id : null;
      });
    } catch (e) {
      setAddresses((prev) => (prev.length === 0 ? prev : []));
    }
    setAddressesLoading(false);
  }, []);

  const selectedAddress = React.useMemo(
    () => addresses.find((a) => String(a.id) === String(selectedAddressId)) || null,
    [addresses, selectedAddressId],
  );
  const deliveryAddress = formatSavedAddress(selectedAddress);
  const recipient = formatAddressContact(selectedAddress);

  // Bouton « Continuer » sans adresse : formulaire pré-rempli avec ce que le
  // compte connaît déjà, il ne reste qu'à compléter ce qui manque.
  const ouvrirFormulaireAdresse = React.useCallback(async () => {
    let auth = null;
    try { const raw = await getSecureItem('KEY_AUTH'); auth = raw ? JSON.parse(raw) : null; } catch (_) {}
    if (!auth || !auth.id) { DeviceEventEmitter.emit('OPEN_AUTH'); return; }
    const p = profilCompteRef.current || {};
    setAddrForm({
      first_name: p.prenom || p.firstName || '', last_name: p.nom || p.lastName || '',
      ...decouperTelephone(p.phone, p.country),
      house_building: p.address || '', road_area_colony: p.addressSupplement || '', pincode: p.postalCode || '', city: p.city || '',
      countryFlag: (COUNTRIES.find(c => c.name === p.country)?.code || 'FR'), lat: null, lang: null,
    });
    setAddrInstr({});
    setAddrSugg([]);
    // iOS n'empile pas deux Modal : la feuille « Confirmer » se ferme d'abord,
    // le formulaire suit, puis la feuille revient à la fermeture du formulaire.
    retourConfirmRef.current = true;
    setConfirmVisible(false);
    planifier(() => setAddrFormVisible(true), 450);
  }, []);
  const retourConfirmRef = React.useRef(false);
  React.useEffect(() => {
    if (addrFormVisible || addressPickerVisible || !retourConfirmRef.current) return;
    retourConfirmRef.current = false;
    planifier(() => setConfirmVisible(true), 450);
  }, [addrFormVisible, addressPickerVisible]);
  // Choix d'adresse depuis la feuille « Confirmer » : même règle, la feuille se
  // ferme, le choix s'ouvre, puis la feuille revient à sa fermeture.
  const ouvrirChoixAdresse = React.useCallback(() => {
    retourConfirmRef.current = true;
    setConfirmVisible(false);
    planifier(() => setAddressPickerVisible(true), 450);
  }, []);
  const setAF = (k, v) => setAddrForm(f => ({ ...f, [k]: v }));
  const onAddrRueChange = (v) => {
    setAF('house_building', v);
    if (addrSuggTimer.current) clearTimeout(addrSuggTimer.current);
    const q = (v || '').trim();
    if (q.length < 3) { setAddrSugg([]); return; }
    addrSuggTimer.current = setTimeout(async () => {
      try { setAddrSugg(await fetchPhotonSuggestions(q, (addrForm.countryFlag || 'FR').toUpperCase(), i18n.language)); } catch (_) {}
    }, 300);
  };
  const choisirSuggestion = (s) => {
    if (addrSuggTimer.current) clearTimeout(addrSuggTimer.current);
    setAddrForm(f => ({ ...f, house_building: s.address || s.label, pincode: s.postcode || f.pincode, city: s.city || f.city, lat: s.lat ?? f.lat, lang: s.lng ?? f.lang }));
    setAddrSugg([]);
  };
  const enregistrerAdresse = async () => {
    if (!addrForm.first_name.trim() || !addrForm.house_building.trim() || !addrForm.city.trim()) {
      Alert.alert(t('cart.deliveryAddress'), t('cart.addressRequiredMsg', 'Ajoutez une adresse de livraison pour continuer.'));
      return;
    }
    setAddrSaving(true);
    try {
      // Étage : seul champ d'accès que l'adresse enregistrée sait garder.
      const etage = etageNumerique(addrInstr.etage);
      const cree = await createAddress({
        first_name: addrForm.first_name.trim(), last_name: addrForm.last_name.trim(),
        phone_code: (addrForm.phone_code || '').trim() || '+33', phone_number: addrForm.phone_number.trim(),
        house_building: addrForm.house_building.trim(), road_area_colony: (addrForm.road_area_colony || '').trim(),
        pincode: addrForm.pincode.trim(), city: addrForm.city.trim(), state: '',
        address_type: 'home', countryFlag: addrForm.countryFlag || 'FR',
        lat: addrForm.lat, lang: addrForm.lang,
        ...(etage !== null ? { floor: etage } : {}),
      });
      const newId = cree && (cree.id || (cree.data && cree.data.id));
      if (!newId) throw new Error('refus');
      changerInstructions(addrInstr, newId);
      setSelectedAddressId(newId);
      await loadAddresses();
      setAddrFormVisible(false);
    } catch (e) {
      Alert.alert(t('cart.deliveryAddress'), t('profile.addrSaveError', 'Could not save the address.'));
    }
    setAddrSaving(false);
  };
  const totalPrice = cartItems.reduce((sum, it, i) => selectedCart[i] ? sum + (Number(it.price || 0) * Number(it.qty || 1)) : sum, 0);

  // ===== Parcours de commande (screens/cart/parcours/) =====
  // Étape de la feuille « Confirmer » : 'livraison' (mode, adresse, créneau)
  // puis 'recap' (articles, code promo, frais, CGV, paiement).
  const [etape, setEtape] = React.useState('livraison');
  // Écran Rayons ouvert depuis « Ajouter des produits » ou « Votre liste magique ».
  const [rayons, setRayons] = React.useState(null); // { puce, recherche } ou null
  const [etAvecCeciVisible, setEtAvecCeciVisible] = React.useState(false);
  const [cgvAcceptees, setCgvAcceptees] = React.useState(false);
  // Boutiques des articles cochés : sous-total, catégorie, vraie boutique.
  const groupesCoches = React.useMemo(() => {
    const parCle = new Map();
    cartItems.forEach((it, i) => {
      if (!selectedCart[i] || !it) return;
      const cle = it.companyId != null ? 'c' + it.companyId : 's' + (it.shop || '__other__');
      if (!parCle.has(cle)) parCle.set(cle, { cle, shop: it.shop || '', companyId: it.companyId != null ? it.companyId : null, category: it.category || 'product_purchase', sousTotal: 0, quantite: 0 });
      const g = parCle.get(cle);
      g.sousTotal += Number(it.price || 0) * Number(it.qty || 1);
      g.quantite += Number(it.qty || 1);
    });
    return [...parCle.values()];
  }, [cartItems, selectedCart]);
  const infosBoutiques = useInfosBoutiques(cartItems.map((it) => it && it.companyId));
  const sousMinimum = React.useMemo(() => boutiquesSousMinimum(groupesCoches, infosBoutiques), [groupesCoches, infosBoutiques]);
  const suggestions = useSuggestions(isAuth ? groupesCoches.filter((g) => g.companyId != null) : [], cartItems);
  const boutiquesCommande = React.useMemo(() => groupesCoches.map((g) => {
    const info = g.companyId != null ? infosBoutiques[String(g.companyId)] : null;
    return {
      cle: g.cle, nom: g.shop === '__other__' || !g.shop ? t('cart.otherShop') : g.shop,
      minimum: info ? info.minimum : null, preparationRetrait: info ? info.preparationRetrait : null,
      adresse: info ? info.adresse : '', lat: info ? info.lat : null, lng: info ? info.lng : null,
      livraisonPossible: info ? info.livraisonPossible : null, retraitPossible: info ? info.retraitPossible : null,
      connu: !!info,
      // Vitrine de la catégorie des articles, sinon n'importe quelle vitrine de la société.
      driveActif: driveActifPourCategorie(info, g.category),
    };
  }), [groupesCoches, infosBoutiques, t]);
  // Drive proposé quand TOUTES les boutiques du panier le proposent ; actif
  // seulement en retrait (livraison choisie ou drive retiré : formulaire masqué).
  const driveDispo = boutiquesCommande.length > 0 && boutiquesCommande.every((b) => b.driveActif);
  const driveActif = driveOn && driveDispo && orderMode === 'collect';
  const changerMode = React.useCallback((m) => {
    if (m === 'drive') { setDriveOn(true); setOrderMode('collect'); return; }
    setDriveOn(false);
    setOrderMode(m);
  }, []);
  React.useEffect(() => { if (orderMode !== 'collect') setDriveOn(false); }, [orderMode]);
  // Frais et délai de la course estimés par l'API (même barème que la
  // création de la course). Jamais de frais inventés : null tant qu'ils sont
  // inconnus (« Calcul en cours », puis « Frais calculés à l'étape suivante »).
  const estimation = useEstimationLivraison({ actif: orderMode === 'delivery' && (confirmVisible || (vue === 'panier' && groupesCoches.length > 0)), addressId: selectedAddressId, boutiques: boutiquesCommande, relire: confirmVisible });
  const fraisLivraison = estimation && estimation.frais != null ? estimation.frais : null;
  const estimationEnCours = orderMode === 'delivery' && !!(estimation && estimation.chargement);
  const fraisInconnus = orderMode === 'delivery' && fraisLivraison == null;
  // Estimation revenue sans frais (réseau, réponse invalide) : paiement bloqué, « Recalculer les frais ».
  const fraisEnEchec = orderMode === 'delivery' && !!estimation && !estimation.chargement && fraisLivraison == null;
  // Frais de livraison inconnus : jamais de paiement sur un total qui les ignore, le bouton
  // du bas propose « Recalculer les frais » à la place de « Payer ».
  const recalculerFrais = () => {
    if (estimation && estimation.recalculer) estimation.recalculer();
    else setEtape('livraison');
  };
  const proposerRecalcul = StripeAvailable && fraisInconnus && !estimationEnCours;
  const libelleFraisInconnus = estimationEnCours ? t('commande.calculEnCours') : fraisEnEchec ? t('achats.fraisIndisponibles') : t('commande.fraisEtapeSuivante');
  // Créneaux de l'API du jour choisi. Appel échoué : repli sur les créneaux
  // générés dans l'app (deliverySlots), horaires indicatifs jamais
  // présélectionnés. Liste vide : aucun créneau commun ce jour.
  const joursLongs = React.useMemo(() => deliveryDays.map((d) => ({ ...d, long: libelleJourLong(d.date, i18n.language, `${d.dayName} ${d.sub}`) })), [deliveryDays, i18n.language]);
  const jourChoisi = deliveryDays[selectedDateIndex];
  const creneauxApi = useCreneauxApi({
    actif: confirmVisible && !!isAuth,
    date: jourChoisi ? dateIso(jourChoisi.date) : null,
    companyIds: groupesCoches.map((g) => g.companyId),
  });
  const choixCreneaux = choisirCreneaux(creneauxApi.creneaux, deliverySlots);
  const creneauxAffiches = choixCreneaux.creneaux;
  const sourceCreneaux = creneauxApi.chargement ? '' : choixCreneaux.source;
  const creneauxCle = creneauxApi.chargement ? '' : sourceCreneaux + '#' + creneauxAffiches.join('|');
  React.useEffect(() => {
    if (!creneauxCle) return;
    const [source, brut] = [creneauxCle.slice(0, creneauxCle.indexOf('#')), creneauxCle.slice(creneauxCle.indexOf('#') + 1)];
    const liste = brut ? brut.split('|') : [];
    // Seuls les créneaux de l'API sont présélectionnés : le prochain encore à
    // venir (jamais un créneau déjà commencé, jamais un créneau de repli).
    const jour = deliveryDays[selectedDateIndex] && deliveryDays[selectedDateIndex].date;
    setSelectedSlot((prev) => creneauPreselectionne(liste, source, jour, prev));
    // deliveryDays et selectedDateIndex font déjà partie de creneauxCle (créneaux du jour choisi).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creneauxCle]);
  // Jour choisi sans aucun créneau : le prochain jour qui en a est
  // présélectionné (une fois par ouverture de la feuille, jamais après un
  // choix de jour fait à la main).
  const jourAutoRef = React.useRef(false);
  React.useEffect(() => { if (!confirmVisible) jourAutoRef.current = false; }, [confirmVisible]);
  const idsCreneaux = groupesCoches.map((g) => g.companyId).filter((x) => x != null).map(String).sort().join(',');
  React.useEffect(() => {
    if (!confirmVisible || sourceCreneaux !== 'vide' || jourAutoRef.current) return undefined;
    jourAutoRef.current = true;
    let vivant = true;
    const depart = selectedDateIndex + 1;
    const dates = deliveryDays.slice(depart).map((d) => dateIso(d.date));
    prochainJourAvecCreneaux(dates, idsCreneaux ? idsCreneaux.split(',') : [])
      .then((i) => { if (vivant && i >= 0) { setSelectedDateIndex(depart + i); setSelectedSlot(null); } })
      .catch(() => {});
    return () => { vivant = false; };
    // deliveryDays et idsCreneaux sont lus au moment où le jour vide apparaît.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmVisible, sourceCreneaux, selectedDateIndex]);
  // Mode refusé par une boutique du panier : le seul mode possible est
  // appliqué (information inconnue : rien ne change). Jamais pendant un paiement.
  const modeForce = modeImpose(restrictionsModes(boutiquesCommande), orderMode);
  React.useEffect(() => {
    if (modeForce === orderMode || placingRef.current || cardModalVisibleRef.current) return;
    setOrderMode(modeForce);
  }, [modeForce, orderMode]);
  // Instructions d'accès par adresse (digicode, interphone, étage, commentaire).
  const [instructionsParAdresse, setInstructionsParAdresse] = React.useState({});
  const instructions = (selectedAddressId != null && instructionsParAdresse[String(selectedAddressId)]) || {};
  const changerInstructions = React.useCallback((valeurs, adresseId) => {
    const id = adresseId != null ? adresseId : selectedAddressId;
    if (id == null) return;
    setInstructionsParAdresse((prev) => {
      const next = { ...prev, [String(id)]: valeurs };
      AsyncStorage.setItem(KEY_INSTRUCTIONS_ADRESSE, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, [selectedAddressId]);
  const instructionsCourse = fusionnerInstructions(
    { ...instructions, etage: instructions.etage || (selectedAddress && selectedAddress.floor != null ? String(selectedAddress.floor) : '') },
    { digicode: t('commande.digicode'), interphone: t('commande.interphone'), etage: t('commande.etage') },
  );
  // Code promo (commandes Marketplace payées par carte, retrait ou livraison :
  // le serveur le revalide ; remise sur les articles, jamais sur la course).
  const [coupon, setCoupon] = React.useState(null); // { code, companyId, remise }
  const [couponVerif, setCouponVerif] = React.useState(false);
  const [couponErreur, setCouponErreur] = React.useState('');
  const [codesDispo, setCodesDispo] = React.useState([]);
  const [chargementCodes, setChargementCodes] = React.useState(false);
  const remiseCoupon = coupon ? Number(coupon.remise) || 0 : 0;
  const signatureSansCode = signaturePanier(cartItems.filter((_, i) => selectedCart[i]), orderMode);
  React.useEffect(() => { setCoupon(null); setCouponErreur(''); }, [signatureSansCode]);
  const appliquerCode = React.useCallback(async (code) => {
    setCouponVerif(true); setCouponErreur('');
    let message = '';
    let echecReseau = false;
    try {
      for (const g of groupesCoches) {
        if (g.companyId == null) continue;
        let r = null;
        try { r = await validateCouponApi({ couponCode: code, companyId: g.companyId, subtotal: Number(g.sousTotal.toFixed(2)), quantity: g.quantite }); } catch (_) { echecReseau = true; }
        const d = r && r.data;
        if (r && r.status && d && d.valid !== false) {
          setCoupon({ code: d.couponCode || code, companyId: g.companyId, remise: Number(d.discount_amount) || 0 });
          return;
        }
        if (!message && r && r.message) message = messageRefusCode(r, i18n.language, t, fmtPrice, t('commande.codeRefuse'));
      }
      // Aucun refus reçu et un appel sans réponse : le code n'a pas été jugé.
      setCouponErreur(message || t(echecReseau ? 'cart.echecReseau' : 'commande.codeRefuse'));
    } finally { setCouponVerif(false); }
  }, [groupesCoches, t, i18n.language, fmtPrice]);
  const voirCodes = React.useCallback(async () => {
    setChargementCodes(true);
    const vus = new Set(); const out = [];
    for (const g of groupesCoches) {
      if (g.companyId == null) continue;
      try {
        (await getAvailableCouponsApi(g.companyId)).forEach((c) => {
          const code = c && (c.couponCode || c.code);
          if (code && !vus.has(code)) { vus.add(code); out.push({ code, nom: c.couponName || c.name || '' }); }
        });
      } catch (_) {}
    }
    setCodesDispo(out); setChargementCodes(false);
  }, [groupesCoches]);
  // CGV déjà acceptées (même version) : la case reste cochée d'une commande à l'autre.
  const cgvMemoriseesRef = React.useRef(false);
  // Une seule lecture pour les instructions d'adresse et les CGV : un seul rendu au lieu de deux.
  React.useEffect(() => {
    AsyncStorage.multiGet([KEY_INSTRUCTIONS_ADRESSE, KEY_CGV_ACCEPTEES])
      .then((paires) => {
        const lire = (cle) => {
          try {
            const p = (paires || []).find((x) => x && x[0] === cle);
            const raw = p ? p[1] : null;
            return raw ? JSON.parse(raw) : null;
          } catch (_) { return null; }
        };
        const instr = lire(KEY_INSTRUCTIONS_ADRESSE);
        const cgv = lire(KEY_CGV_ACCEPTEES);
        if (instr && typeof instr === 'object') setInstructionsParAdresse(instr);
        if (cgv && typeof cgv === 'object' && cgv.version === CGV_VERSION) { cgvMemoriseesRef.current = true; setCgvAcceptees(true); }
      })
      .catch(() => {});
  }, []);
  const basculerCgv = React.useCallback(() => {
    setCgvAcceptees((v) => {
      const suite = !v;
      cgvMemoriseesRef.current = suite;
      (suite
        ? AsyncStorage.setItem(KEY_CGV_ACCEPTEES, JSON.stringify({ version: CGV_VERSION, at: new Date().toISOString() }))
        : AsyncStorage.removeItem(KEY_CGV_ACCEPTEES)).catch(() => {});
      return suite;
    });
  }, []);
  const ouvrirConfirm = React.useCallback(() => {
    noterEtape('commande_ouverte');
    setPopup(null); setEtape('livraison'); setCgvAcceptees(cgvMemoriseesRef.current); setConfirmVisible(true);
  }, []);
  // Remplacement d'un article (« Changer ») par un produit de sa boutique.
  const [remplacement, setRemplacement] = React.useState(null); // { index, item, data }
  const remplacementRef = React.useRef(null);

  // Panier et sélection affichés, lus par loadCart (relecture au focus).
  const cartItemsRef = React.useRef(cartItems);
  cartItemsRef.current = cartItems;
  const selectedCartRef = React.useRef(selectedCart);
  selectedCartRef.current = selectedCart;
  // Vrai après la première lecture du panier : avant, un squelette remplace
  // « Votre panier est vide » (qui ne doit apparaître que si c'est vrai).
  const [panierLu, setPanierLu] = React.useState(false);
  const loadCart = React.useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY_CART);
      const arr = raw ? JSON.parse(raw) : [];
      const items = Array.isArray(arr) ? arr : [];
      // Sélection conservée par article (même produit et même option) : seuls
      // les nouveaux articles sont cochés d'office.
      const sel = selectionConservee(cartItemsRef.current, selectedCartRef.current, items);
      cartItemsRef.current = items;
      selectedCartRef.current = sel;
      setCartItems(items);
      setSelectedCart(sel);
    } catch(e) {
      setCartItems([]);
    }
    setPanierLu(true);
  }, []);

  // Date du dernier chargement des commandes lancé par le focus : l'effet de
  // connexion juste dessous ne le double pas au premier montage.
  const focusCommandesRef = React.useRef(0);
  useFocusEffect(React.useCallback(() => {
    loadCart(); loadAddresses();
    synchroniser({ commandes: true }); // panier du compte, commun avec Pearl Streets
    focusCommandesRef.current = Date.now();
    loadOrders();
  }, [loadCart, loadAddresses, loadOrders]));
  // Connexion demandée depuis « Confirmer » : la feuille s'ouvre d'elle-même
  // une fois connecté (l'intention n'est pas perdue).
  const veutConfirmerRef = React.useRef(false);
  // Panier quitté sans s'être connecté : l'intention est oubliée (une connexion
  // faite plus tard ailleurs n'ouvre pas la feuille « Confirmer »).
  useFocusEffect(React.useCallback(() => () => { veutConfirmerRef.current = false; }, []));
  React.useEffect(() => {
    if (!isAuth) return;
    if (Date.now() - focusCommandesRef.current > 3000) loadOrders();
    if (veutConfirmerRef.current) {
      veutConfirmerRef.current = false;
      planifier(() => { noterEtape('commande_ouverte'); setPopup(null); setEtape('livraison'); setConfirmVisible(true); }, 450);
    }
  }, [isAuth, loadOrders]);

  // À l'ouverture de la feuille « Confirmer », recharge les adresses : après une
  // connexion, l'écran panier ne reprend pas le focus (le login est un modal
  // par-dessus), donc le loadAddresses du focus ne rejoue pas → sans ça l'adresse
  // par défaut n'apparaît qu'après avoir ouvert puis fermé le sélecteur.
  React.useEffect(() => { if (confirmVisible) loadAddresses(); }, [confirmVisible, loadAddresses]);
  // Cartes enregistrées lues d'avance (gardées en mémoire) : la feuille de paiement s'ouvre sans attente.
  React.useEffect(() => { if (confirmVisible && isAuth) getSavedCardsApi().catch(() => {}); }, [confirmVisible, isAuth]);
  // Feuille « Confirmer » ouverte : aucune mise à jour OTA ne recharge l'app
  // (services/otaRapide.js).
  React.useEffect(() => {
    marquerPaiement('confirmation-panier', !!confirmVisible);
    return () => marquerPaiement('confirmation-panier', false);
  }, [confirmVisible]);

  // Reload cart when products are added from Products screen
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('CART_UPDATED', loadCart);
    return () => sub.remove();
  }, [loadCart]);

  // « À acheter » demandé (ancien Comparer, Courses de Menus, Comparer ma liste) :
  // vue panier puis défilement jusqu'au début du pied, une fois le panier lu et dessiné.
  const listeRef = React.useRef(null);
  const blocPiedRef = React.useRef(null);
  React.useEffect(() => {
    if (!defilerVersPied) return undefined;
    setVue('panier');
    if (!panierLu) return undefined;
    const id = setTimeout(() => {
      try {
        const liste = listeRef.current;
        const bloc = blocPiedRef.current;
        const vueDefilante = liste && liste.getNativeScrollRef ? liste.getNativeScrollRef() : null;
        if (!bloc || !vueDefilante) return;
        bloc.measureLayout(vueDefilante, (_x, y) => {
          try { liste.scrollToOffset({ offset: Math.max(0, y - 8), animated: true }); } catch {}
        }, () => {});
      } catch {}
    }, 450);
    return () => clearTimeout(id);
  }, [defilerVersPied, panierLu]);

  // Modification du panier (lib/panierServeur.js) : relu juste avant l'écriture, une à la fois, affiché
  // aussitôt, puis envoyé au compte. Sélection gardée par article (selectionConservee), ou ajustée par
  // `cocher(selection, panier)`.
  const modifierPanier = React.useCallback(async (transformer, { cocher, ...options } = {}) => {
    let change = false;
    await ecrirePanier((base) => {
      const updated = transformer(base);
      if (updated === base) return base;
      change = true;
      const gardee = selectionConservee(cartItemsRef.current, selectedCartRef.current, updated);
      const sel = cocher ? cocher(gardee, updated) : gardee;
      cartItemsRef.current = updated;
      selectedCartRef.current = sel;
      setCartItems(updated);
      setSelectedCart(sel);
      return updated;
    }, { secours: cartItemsRef.current, ...options });
    if (change) DeviceEventEmitter.emit('CART_COUNT_CHANGED');
  }, []);

  // Article à commander dans Pearl Streets (ou épuisé, boutique fermée) : montré, jamais coché.
  React.useEffect(() => {
    if (!cartItems.some((it, i) => selectedCart[i] && blocage(it, orderMode))) return;
    setSelectedCart((prev) => {
      const next = { ...prev };
      cartItems.forEach((it, i) => { if (next[i] && blocage(it, orderMode)) next[i] = false; });
      return next;
    });
  }, [cartItems, selectedCart, orderMode]);

  // Quantité ramenée au stock ou changement refusé par le serveur : dit simplement, jamais pendant un paiement.
  const confirmVisibleRef = React.useRef(false);
  confirmVisibleRef.current = confirmVisible;
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener(PANIER_AVIS, (avis) => {
      if (!avis || placingRef.current || cardModalVisibleRef.current) return;
      const title = avis.nom || t('tabs.cart');
      let message = t('commande.changementRefuse', "Ce changement n'a pas pu être fait. Votre panier est à jour.");
      if (avis.qte > 0) message = t('commande.quantiteDisponible', { qte: avis.qte, defaultValue: 'Quantité disponible : {{qte}}. Votre panier est à jour.' });
      else if (avis.qte === 0) message = t('commande.articleEpuise', 'Épuisé pour le moment');
      if (confirmVisibleRef.current) setPopup({ tone: 'info', title, message });
      else Alert.alert(title, message);
    });
    return () => sub.remove();
  }, [t]);

  // Article retiré par la corbeille : bandeau « Annuler » pendant 5 s.
  const [articleRetire, setArticleRetire] = React.useState(null);
  const fermerArticleRetire = React.useCallback(() => setArticleRetire(null), []);

  // L'article est repéré par son identifiant (fiche + option), jamais par sa position.
  const removeFromCart = async (index) => {
    const cible = cartItems[index];
    if (!cible) return;
    const coche = !!selectedCart[index];
    let retire = null;
    await modifierPanier((base) => {
      retire = base[positionArticle(base, cible)] || null;
      return retirerArticle(base, cible);
    });
    const ligne = ligneARemettre(retire);
    setArticleRetire(ligne ? { msg: t('cart.articleRetire', 'Article retiré'), ms: 5000, onUndo: () => remettreArticle(ligne, coche) } : null);
  };
  // « Annuler » : la ligne revient comme un nouvel ajout, avec sa quantité, son option et sa coche.
  const remettreArticle = (ligne, coche) => modifierPanier((base) => ajouterAuPanier(base, [ligne]), {
    cocher: (sel, panier) => {
      const i = positionArticle(panier, ligne);
      return i < 0 ? sel : { ...sel, [i]: coche };
    },
  });

  // « Comparer ce panier » : les articles cochés dans les autres boutiques, distance depuis l'adresse choisie.
  const positionClient = React.useMemo(() => {
    const latitude = parseFloat(selectedAddress && selectedAddress.lat);
    const longitude = parseFloat(selectedAddress && (selectedAddress.lang ?? selectedAddress.lng));
    return Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0) ? { latitude, longitude } : null;
  }, [selectedAddress]);
  const modeAffiche = orderMode === 'delivery' ? 'delivery' : driveActif ? 'drive' : 'collect';
  const comparaison = useComparaisonPanier({
    actif: vue === 'panier' && panierLu && !confirmVisible, panier: cartItems, selection: selectedCart, mode: modeAffiche, position: positionClient,
  });
  const [offreOuverte, setOffreOuverte] = React.useState(null);
  const ouvrirOffre = React.useCallback((id) => setOffreOuverte(id), []);
  const offreAffichee = offreOuverte == null ? null : comparaison.offres.find((o) => String(o.id) === String(offreOuverte)) || null;
  const [hauteurBas, setHauteurBas] = React.useState(180);
  const cocherLignes = (lignes) => (sel, panier) => {
    const next = { ...sel };
    lignes.forEach((l) => { const i = positionArticle(panier, l); if (i >= 0) next[i] = true; });
    return next;
  };
  // Les articles trouvés passent dans la boutique choisie, en une seule écriture ; « Annuler » remet tout.
  const choisirOffre = async (offre) => {
    setOffreOuverte(null);
    let journal = [];
    await modifierPanier((base) => {
      const r = prendreOffre(base, offre);
      journal = r.journal;
      return r.panier;
    }, { cocher: (sel, panier) => cocherLignes(journal.map((j) => j.neuf))(sel, panier) }).catch(() => { journal = []; });
    if (!journal.length) return;
    setArticleRetire({
      msg: t('panierCmp.fait', { boutique: offre.nom }), ms: 8000,
      onUndo: () => modifierPanier((base) => annulerOffre(base, journal), { cocher: cocherLignes(journal.map((j) => j.ancien)) }).catch(() => {}),
    });
  };

  // Plafond = stock de l'option gardé à l'ajout (maxQty), sans message.
  const updateQty = async (index, delta) => {
    const cible = cartItems[index];
    if (!cible) return;
    await modifierPanier((base) => changerQuantite(base, cible, delta));
  };

  // Feuille « Confirmer » ouverte : prix relus dans le catalogue des boutiques
  // (gardé quelques minutes) ; une ligne dont le prix a changé depuis l'ajout
  // est mise à jour et marquée « Prix mis à jour ».
  const [prixMisAJour, setPrixMisAJour] = React.useState([]);
  React.useEffect(() => {
    setPrixMisAJour([]);
    if (!confirmVisible) return;
    let vivant = true;
    (async () => {
      const boutiques = {};
      (cartItemsRef.current || []).forEach((it) => {
        if (it && it.productId != null && it.companyId != null) boutiques[String(it.companyId)] = it.category;
      });
      const ids = Object.keys(boutiques);
      if (!ids.length) return;
      const lus = await Promise.all(ids.map(async (id) => [id, await lireCatalogue(boutiques[id], id)]));
      if (!vivant) return;
      const catalogues = {};
      lus.forEach(([id, cat]) => { if (Array.isArray(cat)) catalogues[id] = cat; });
      let changes = [];
      await modifierPanier((base) => {
        const r = prixCatalogueAppliques(base, catalogues);
        changes = r.changes;
        return r.panier;
      });
      if (vivant && changes.length) setPrixMisAJour(changes);
    })().catch(() => {});
    return () => { vivant = false; };
  }, [confirmVisible, modifierPanier]);

  const clearCart = async () => {
    Alert.alert(
      t('cart.clearCart'),
      t('cart.clearCartConfirm'),
      [
        { text: t('listScreen.cancel'), style: "cancel" },
        { text: t('cart.clearCartBtn'), style: "destructive", onPress: async () => {
          // Les articles à commander dans Pearl Streets restent dans le panier du compte.
          await modifierPanier((base) => base.filter((it) => it && it.cartId != null && blocage(it, orderMode)));
          setDeliveryTip(0);
        }}
      ]
    );
  };

  // Crée la commande AU MOMENT de la confirmation (plus au « Terminé » du suivi).
  // Conséquences : le suivi devient purement informatif, fermer la croix n'annule
  // plus rien silencieusement, on ne commande QUE les articles sélectionnés, et
  // les articles NON sélectionnés restent dans le panier (aucune perte).
  // Pourboire livreur choisi au checkout (0 par défaut). Gardé quand le panier change ;
  // remis à 0 après une commande inscrite et quand le panier se vide, jamais reporté sur la suivante.
  const [deliveryTip, setDeliveryTip] = React.useState(0);
  const panierVide = cartItems.length === 0;
  React.useEffect(() => { if (panierVide) setDeliveryTip(0); }, [panierVide]);

  // Lignes neutres des écarts de stock (« Quantité ajustée au stock : 2 au lieu
  // de 3 », « Épuisé, retiré de la commande »).
  const lignesStock = React.useCallback((lignes) => (Array.isArray(lignes) ? lignes : []).map((l) => {
    const base = l && l.name ? t('productNames.' + l.name, { defaultValue: l.name }) : '';
    const nom = base + (l && l.variant ? ` (${l.variant})` : '');
    const txt = l && l.type === 'adjusted'
      ? t('stock.adjusted', { qty: l.qty, requested: l.requested, defaultValue: 'Quantité ajustée au stock : {{qty}} au lieu de {{requested}}' })
      : t('stock.removed', 'Épuisé, retiré de la commande');
    return nom ? `${nom} · ${txt}` : txt;
  }), [t]);

  // Refus 409 de stock (« Épuisé » / « Cet article vient d'être vendu. ») :
  // message neutre et liste relue avec ce que dit le serveur (articles épuisés
  // décochés mais gardés, quantités ramenées à ce qui reste).
  const signalerRefusDeStock = React.useCallback(async (refus) => {
    // Panier lu dans les refs : une commande payée vient peut-être d'en sortir.
    const avant = cartItemsRef.current;
    const { items, selected, noms } = appliquerRefus(avant, selectedCartRef.current, refus);
    selectedCartRef.current = selected;
    setSelectedCart(selected);
    const ajustes = items.filter((it, i) => it !== avant[i]);
    if (ajustes.length) {
      try {
        await modifierPanier((base) => base.map((it) => {
          const a = ajustes.find((x) => memeArticle(x, it));
          return a ? { ...it, qty: a.qty } : it;
        }));
      } catch (_) {}
    }
    setPopup({
      tone: 'info',
      title: refus && refus.epuise ? t('stock.soldOut', 'Épuisé') : t('stock.justSold', "Cet article vient d'être vendu."),
      message: [noms.join(', '), t('stock.cartUpdated', 'Panier mis à jour.')].filter(Boolean).join('\n'),
    });
  }, [t, modifierPanier]);

  // Construit le payload createDeliveryOrder (partagé entre la pré-création au
  // checkout — pour obtenir payable_orders — et la finalisation placeOrder, avec
  // le MÊME orderId → create-order est idempotent sur client_order_id, donc pas
  // de doublon).
  const buildDeliveryOrderArgs = React.useCallback(async (orderId) => {
    const selectedItems = cartItems.filter((_, i) => selectedCart[i]);
    const deliveryFee = orderMode === 'delivery' ? (fraisLivraison || 0) : 0;
    const subtotal = selectedItems.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0);
    const shops = [...new Set(selectedItems.map(i => i.shop).filter(Boolean))];
    const selectedDay = deliveryDays[selectedDateIndex];
    const deliveryDateLabel = selectedDay ? ((selectedDay.dayName || selectedDay.label) + ' ' + selectedDay.sub) : '';
    let profile = {};
    try { const p = await getSecureItem(KEY_PROFILE); profile = p ? JSON.parse(p) : {}; } catch (e) {}
    const recipientName = selectedAddress ? [selectedAddress.first_name, selectedAddress.last_name].filter(Boolean).join(' ').trim() : '';
    const recipientPhone = selectedAddress ? [selectedAddress.phone_code, selectedAddress.phone_number].filter(Boolean).join(' ').trim() : '';
    return {
      id: orderId, shops, address: deliveryAddress, addressId: selectedAddressId,
      customerName: recipientName || ((profile.prenom || '') + ' ' + (profile.nom || '')).trim(),
      customerPhone: recipientPhone || profile.phone || '',
      dropoffLat: selectedAddress?.lat ?? null,
      dropoffLng: selectedAddress?.lang ?? null,
      items: selectedItems, total: subtotal + deliveryFee, deliveryFee,
      slot: selectedSlot || '', deliveryDate: deliveryDateLabel, mode: 'delivery',
      tip: orderMode === 'delivery' ? (deliveryTip || 0) : 0,
      // Digicode, interphone, étage, commentaire : instructions de la course.
      deliveryInfo: instructionsCourse,
      // Code promo validé : la course le revalide côté serveur.
      ...(coupon ? { couponCode: coupon.code, couponCompanyId: coupon.companyId } : {}),
    };
  }, [cartItems, selectedCart, orderMode, deliveryDays, selectedDateIndex, deliveryAddress, selectedAddressId, selectedAddress, selectedSlot, deliveryTip, fraisLivraison, instructionsCourse, coupon]);

  const placeOrder = React.useCallback(async (backendOrderIds = [], opts = {}) => {
    // Course payée alors que le panier a changé depuis : ses propres articles, son adresse et ses frais.
    const course = opts.course || null;
    const selectedItems = course ? course.articles : cartItems.filter((_, i) => selectedCart[i]);
    if (selectedItems.length === 0) return null;
    const mode = course ? 'delivery' : orderMode;
    const deliveryFee = course ? course.frais : mode === 'delivery' ? (fraisLivraison || 0) : 0;
    // Pourboire débité avec la course : celui de la commande en attente (app tuée après le paiement), sinon celui de l'écran.
    const tip = mode !== 'delivery' ? 0 : Number(opts.pourboire != null ? opts.pourboire : course ? course.tip : deliveryTip) || 0;
    const selectedDay = deliveryDays[selectedDateIndex];
    const deliveryDateLabel = selectedDay ? ((selectedDay.dayName || selectedDay.label) + ' ' + selectedDay.sub) : '';
    const orderId = opts.orderId || Date.now();
    // Livraison → créer la course réelle pour l'app Livreur (Pearl Streets).
    // Idempotent sur orderId : si la course a déjà été pré-créée au checkout (pour
    // obtenir payable_orders), ce re-POST ne crée pas de doublon (update_or_create
    // côté serveur + garde `if created and not neworder_id`). Sa réponse dit ce
    // que la commande contient (quantités ramenées au stock, articles épuisés).
    let ecarts = opts.ecarts || null;
    if (mode === 'delivery' && !course) {
      try {
        ecarts = ecartsDeStock(await createDeliveryOrder(await buildDeliveryOrderArgs(orderId))) || ecarts;
      } catch (e) {
        const refus = refusDeStock(e);
        // Rien n'a été créé : message neutre, liste relue, aucune commande locale.
        if (refus && !opts.orderId) { await signalerRefusDeStock(refus); return false; }
        // Restaurant au seul sur place : aucune course créée, aucune commande locale.
        if (estRefusSurPlaceSeul(e)) {
          setPopup({ tone: 'info', title: t('cart.confirmOrder'), message: t('cart.onsiteOnly') });
          return false;
        }
        // Toute autre erreur sans paiement : jamais de commande locale
        // « confirmée ». Après un paiement réussi (course déjà créée et payée),
        // la commande payée reste enregistrée.
        if (opts.paid !== true) {
          setPopup({ tone: 'error', title: t('cart.confirmOrder'), message: t('cart.orderCreateFailed', 'Impossible de créer la commande. Réessayez.') });
          return false;
        }
      }
    }
    const { commandes, exclus, lignes } = appliquerEcarts(selectedItems, ecarts);
    if (commandes.length === 0) {
      await signalerRefusDeStock({ epuise: true, exclus: (ecarts && ecarts.exclus) || [], manques: [] });
      return false;
    }
    const subtotal = commandes.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0);
    const shops = [...new Set(commandes.map(i => i.shop).filter(Boolean))];
    // Code promo : remise sur les articles seulement (jamais sur la course), et
    // seulement si la boutique du code est encore dans la commande.
    const remiseLivraison = course ? Math.min(course.remise, subtotal) : mode === 'delivery' && coupon && commandes.some((it) => String(it.companyId) === String(coupon.companyId)) ? Math.min(remiseCoupon, subtotal) : 0;
    const order = {
      id: orderId,
      date: new Date().toISOString(),
      items: commandes.map(sansProvenance),
      total: Math.max(0, subtotal - remiseLivraison) + deliveryFee + tip,
      subtotal,
      deliveryFee,
      ...(tip > 0 ? { tip } : {}),
      shops,
      mode,
      slot: (course ? course.creneau : selectedSlot) || '',
      deliveryDate: course ? course.jour : deliveryDateLabel,
      address: course ? course.adresse : mode === 'delivery' ? deliveryAddress : '',
      addressId: course ? course.adresseId : mode === 'delivery' ? selectedAddressId : null,
      deliveryStatus: mode === 'delivery' ? DELIVERY_STATUS.PENDING : null,
      // order_id(s) Marketplace créés par le tunnel carte → permet de relire le
      // VRAI statut backend (dont remboursement) via /users/orders-new/.
      marketplaceOrderIds: Array.isArray(backendOrderIds) ? backendOrderIds : [],
      // Drive : véhicule indiqué (le bouton « Je suis arrivé » du suivi s'en sert).
      ...(driveActif && !course ? { drive: { ...nettoyerDrive(vehicule), arrive_le: null } } : {}),
    };
    try {
      // Course déjà relue au serveur entre-temps (app tuée après le paiement) : une seule commande.
      await modifierHistorique((history) => [order, ...history.filter((o) => !(o && o.depuisServeur && String(o.id) === String(orderId)))]);
    } catch (e) {}
    // Retirer du panier UNIQUEMENT les articles commandés (garder le reste) ;
    // un article épuisé, retiré de la commande, reste dans la liste, décoché.
    const horsCommande = new Set(exclus);
    const commandees = selectedItems.filter((it) => !horsCommande.has(it));
    // Panier changé depuis, quantités payées déjà sorties du compte : le panier est seulement relu.
    if (course && opts.dejaRetirees === true) await loadCart();
    else await modifierPanier((base) => base.filter((it) => !commandees.some((c) => memeArticle(c, it))), {
      // Course payée : le retrait est déjà dans la file (onCardPaySuccess).
      silencieux: opts.dejaRetirees === true,
      cocher: (gardee, panier) => {
        const sel = {};
        panier.forEach((it, i) => { sel[i] = !exclus.some((x) => memeArticle(x, it)) && !it.bloque && (it.origine !== 'serveur' || !!gardee[i]); });
        return sel;
      },
    });
    // Payée seulement : les articles achetés sont cochés dans la liste d'où ils viennent.
    if (opts.paid === true) cocherAchats(commandes);
    setDeliveryTip(0);
    setPlacedOrder({ items: commandes, total: order.total, mode, orderNo: '#' + String(orderId).slice(-4), notices: lignesStock(lignes), paid: opts.paid === true, commande: order });
    loadOrders();
    return order;
  }, [cartItems, selectedCart, orderMode, selectedSlot, selectedDateIndex, deliveryDays, deliveryAddress, selectedAddress, selectedAddressId, buildDeliveryOrderArgs, signalerRefusDeStock, lignesStock, loadOrders, t, fraisLivraison, deliveryTip, driveActif, vehicule, coupon, remiseCoupon, modifierPanier, loadCart]);

  // ===== Option A — paiement carte réel (le PRO reçoit la commande payée) =====
  const [cardModalVisible, setCardModalVisible] = React.useState(false);
  // Paiement en cours (fenêtre carte ouverte ou commande en création) : pas de demande d'avis par-dessus.
  React.useEffect(() => {
    signalerPaiement('panier', cardModalVisible || placing);
    return () => signalerPaiement('panier', false);
  }, [cardModalVisible, placing]);
  const [pendingPayment, setPendingPayment] = React.useState(null); // { orders:[{orderId,shopName}], totalLabel }

  // Mode choisi dans Comparer (navigate('cart', { mode, n })) : repris à l'arrivée,
  // jamais pendant un paiement en cours.
  const route = useRoute();
  const modeDemande = route && route.params ? route.params.mode : undefined;
  const modeDemandeN = route && route.params ? route.params.n : undefined;
  const cardModalVisibleRef = React.useRef(false);
  cardModalVisibleRef.current = cardModalVisible;
  // Le premier jour proposé a changé (minuit, plus de créneau ce soir) : le jour choisi est
  // retrouvé par sa date ; disparu, retour au premier jour, créneau à rechoisir.
  const joursAffichesRef = React.useRef(deliveryDays);
  React.useEffect(() => {
    const avant = joursAffichesRef.current;
    const jourDe = (j) => j && j.date.toDateString();
    if (jourDe(avant[0]) === jourDe(deliveryDays[0]) || placingRef.current || cardModalVisibleRef.current) return;
    joursAffichesRef.current = deliveryDays;
    const choisi = jourDe(avant[selectedDateIndex]);
    const i = deliveryDays.findIndex((j) => jourDe(j) === choisi);
    setSelectedDateIndex(Math.max(i, 0));
    // Créneau gardé si le jour choisi reste proposé et n'est pas devenu aujourd'hui.
    if (i < 0 || choisi === new Date().toDateString()) { setSelectedSlot(null); jourAutoRef.current = false; }
  }, [deliveryDays, selectedDateIndex, cardModalVisible]);
  React.useEffect(() => {
    if (modeDemande !== 'collect' && modeDemande !== 'delivery') return;
    if (cardModalVisibleRef.current || placingRef.current) return;
    setOrderMode(modeDemande);
  }, [modeDemande, modeDemandeN]);

  // Dernier mode de réception et dernière adresse (KEY_DERNIERE_RECEPTION) :
  // présélectionnés à la commande suivante s'ils sont encore valables (mode
  // refusé par une boutique : modeImpose garde la main ; adresse absente du
  // carnet : adresse par défaut). Un mode demandé par l'appel de l'écran prime.
  const [receptionMemo, setReceptionMemo] = React.useState(null);
  const receptionMemoRef = React.useRef(null);
  const adresseMemoAppliqueeRef = React.useRef(false);
  React.useEffect(() => {
    let vivant = true;
    AsyncStorage.getItem(KEY_DERNIERE_RECEPTION)
      .then((raw) => {
        const memo = lireDerniereReception(raw);
        if (!vivant || !memo) return;
        receptionMemoRef.current = memo;
        setReceptionMemo(memo);
        if (memo.drive) setVehicule((prev) => (prev.plaque || prev.vehicule || prev.place ? prev : memo.drive));
        if (memo.mode && !modeDemande && !placingRef.current && !cardModalVisibleRef.current) {
          setOrderMode(memo.mode);
          if (memo.mode === 'collect' && memo.driveOn) setDriveOn(true);
        }
      })
      .catch(() => {});
    return () => { vivant = false; };
    // Lu une seule fois à l'ouverture de l'onglet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => {
    if (adresseMemoAppliqueeRef.current || !receptionMemo || !addresses.length) return;
    adresseMemoAppliqueeRef.current = true;
    const id = adresseEncoreValide(addresses, receptionMemo.addressId);
    if (id != null) setSelectedAddressId(id);
  }, [receptionMemo, addresses]);
  const memoriserReception = React.useCallback((mode, addressId, drive) => {
    const valeur = valeurDerniereReception(mode, addressId, receptionMemoRef.current, undefined, drive);
    receptionMemoRef.current = lireDerniereReception(valeur);
    AsyncStorage.setItem(KEY_DERNIERE_RECEPTION, JSON.stringify(valeur)).catch(() => {});
  }, []);

  // Commandes en attente gardées avec la signature du contenu commandé
  // (articles cochés, quantités, mode) et enregistrées (KEY_PENDING_PAYMENT) :
  // après un rechargement du panier, l'app tuée ou un retour sur l'onglet, le
  // re-tap reprend les MÊMES commandes au lieu d'en recréer. Si le contenu
  // change vraiment, elles sont ignorées au tap : de nouvelles commandes cohérentes
  // sont créées (jamais payer une sélection périmée).
  // Code promo appliqué : il fait partie de la commande (autre code = autres commandes).
  const modeSignature = orderMode + (driveActif ? '#drive:' + JSON.stringify(corpsDrive(vehicule)) : '') + (coupon ? '#' + coupon.code : '');
  const signatureCommande = React.useMemo(
    () => signaturePanier(cartItems.filter((_, i) => selectedCart[i]), modeSignature),
    [cartItems, selectedCart, modeSignature]
  );
  // Réception choisie (jour, créneau, et en livraison adresse, pourboire, instructions), gardée à part de la
  // signature avec les commandes en attente : comparée seulement au tap « Payer » (receptionARefaire).
  const jourReception = deliveryDays[selectedDateIndex];
  const reception = empreinteReception({
    livraison: orderMode === 'delivery', jour: jourReception ? dateIso(jourReception.date) : '', creneau: selectedSlot,
    adresseId: selectedAddressId, adresse: deliveryAddress, pourboire: deliveryTip, instructions: instructionsCourse,
  });
  const enAttenteLuRef = React.useRef(false);
  React.useEffect(() => {
    let vivant = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY_PENDING_PAYMENT);
        const p = raw ? JSON.parse(raw) : null;
        if (vivant && p && typeof p === 'object' && Array.isArray(p.orders) && p.orders.length && p.sig) {
          setPendingPayment(prev => prev || p);
        }
      } catch (e) {}
      enAttenteLuRef.current = true;
    })();
    return () => { vivant = false; };
  }, []);
  React.useEffect(() => {
    if (!enAttenteLuRef.current) return;
    (pendingPayment
      ? AsyncStorage.setItem(KEY_PENDING_PAYMENT, JSON.stringify(pendingPayment))
      : AsyncStorage.removeItem(KEY_PENDING_PAYMENT)).catch(() => {});
  }, [pendingPayment]);
  // Déconnexion : les commandes en attente du compte sont oubliées.
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('USER_DATA_CLEARED', () => {
      setPendingPayment(null);
      AsyncStorage.multiRemove([KEY_PENDING_PAYMENT, KEY_PAIEMENTS_SUSPENS]).catch(() => {});
      // Digicodes en mémoire : ceux encore gardés (aucun après une suppression de compte).
      AsyncStorage.getItem(KEY_INSTRUCTIONS_ADRESSE)
        .then((brut) => setInstructionsParAdresse((brut && JSON.parse(brut)) || {}))
        .catch(() => {});
    });
    return () => sub.remove();
  }, []);
  // Déconnexion ou autre compte : plaque, véhicule et place du drive du compte précédent oubliés (l'onglet reste
  // monté ; la clé de l'appareil est effacée par lib/changementCompte).
  React.useEffect(() => {
    const subs = ['USER_DATA_CLEARED', EVENEMENT_CHANGEMENT_COMPTE].map((ev) => DeviceEventEmitter.addListener(ev, () => {
      receptionMemoRef.current = null;
      setReceptionMemo(null);
      setVehicule({ plaque: '', vehicule: '', place: '' });
      setDriveOn(false);
    }));
    return () => subs.forEach((s) => s.remove());
  }, []);
  // Commandes en attente encore valables pour le panier affiché (sinon null :
  // le contenu a changé). Vérifié au tap, jamais pendant un rechargement.
  const enAttenteValable = pendingPayment && Array.isArray(pendingPayment.orders)
    && pendingPayment.orders.length && pendingPayment.sig === signatureCommande ? pendingPayment : null;

  // Commandes en attente lues sans attendre un rendu (paiements enchaînés).
  const pendingPaymentRef = React.useRef(pendingPayment);
  pendingPaymentRef.current = pendingPayment;
  const majEnAttente = React.useCallback((suite) => {
    pendingPaymentRef.current = suite;
    setPendingPayment(suite);
  }, []);
  // Commandes au paiement incertain, mises de côté : elles sont relues à chaque
  // essai, sans bloquer les achats des autres boutiques.
  const suspensRef = React.useRef([]);
  const lireSuspens = React.useCallback(async () => {
    try {
      const l = JSON.parse((await AsyncStorage.getItem(KEY_PAIEMENTS_SUSPENS)) || '[]');
      suspensRef.current = Array.isArray(l) ? l.filter((o) => o && o.orderId != null) : [];
    } catch (_) {}
    return suspensRef.current;
  }, []);
  const majSuspens = React.useCallback(async (liste) => {
    suspensRef.current = liste;
    try {
      if (liste.length) await AsyncStorage.setItem(KEY_PAIEMENTS_SUSPENS, JSON.stringify(liste));
      else await AsyncStorage.removeItem(KEY_PAIEMENTS_SUSPENS);
    } catch (_) {}
  }, []);
  // Débit sur le point de partir (ou réponse nette, `tentative` null) : écrit sur
  // l'appareil AVANT l'appel, pour qu'une app tuée ne débite pas une 2e fois.
  const marquerTentative = React.useCallback(async (ord, tentative) => {
    const p = pendingPaymentRef.current;
    if (!p || !ord || !Array.isArray(p.orders)) return;
    const suite = { ...p, orders: p.orders.map((o) => (String(o.orderId) === String(ord.orderId) ? { ...o, tentative: tentative || undefined } : o)) };
    majEnAttente(suite);
    try { await AsyncStorage.setItem(KEY_PENDING_PAYMENT, JSON.stringify(suite)); } catch (_) {}
  }, [majEnAttente]);

  // Panier du compte différent de l'écran, ou impossible à relire : rien n'est payé, la personne revalide.
  const direPanierAVerifier = React.useCallback((cause) => setPopup(cause === 'change'
    ? { tone: 'info', icon: 'cart-outline', title: t('commande.panierAJour', 'Votre panier a été mis à jour'), message: t('commande.panierAJourTexte', 'Vérifiez vos articles et le total, puis validez.') }
    : { tone: 'info', title: t('cart.confirmOrder'), message: t('cart.echecReseau') }), [t]);

  // Pré-étape carte. Retourne :
  //  'started' → commande(s) Marketplace créées + modal ouvert (le modal prend le relais) ;
  //  'error'   → tentative faite mais échec (alerte affichée) → NE PAS créer de commande locale ;
  //  'local'   → non applicable → l'appelant CONSERVE le flux LOCAL existant (Expo Go sans SDK,
  //              ou sélection contenant des items sans vrais ids Marketplace).
  // `gardees` : commandes déjà créées et encore exactes (reprendreEnAttente) ;
  // seules les boutiques qui n'en ont pas passent par la création.
  // `duCompte` : articles à créer avec leur ligne du panier du compte, relue
  // (verifierAvantPaiement) ; null sans panier du compte.
  const maybeStartCardCheckout = React.useCallback(async (gardees = [], duCompte = null) => {
    if (!StripeAvailable) return 'local';
    // Panier lu dans les refs : une commande payée vient peut-être d'en sortir.
    const lireSelection = () => cartItemsRef.current.filter((_, i) => selectedCartRef.current[i]);
    const selectedItems = lireSelection();
    if (selectedItems.length === 0) return 'local';
    // Éligibles = items d'une vraie boutique (productId + companyId RÉELS).
    const eligible = selectedItems.filter(it => it && it.productId != null && it.companyId != null);
    // Tunnel carte uniquement si TOUS les items sélectionnés sont de vraies fiches
    // boutique : sinon on débiterait une partie et on enregistrerait le reste non payé.
    if (eligible.length === 0 || eligible.length !== selectedItems.length) return 'local';
    // Une commande Marketplace par boutique (invariant serveur mono-vendeur).
    const byCompany = {};
    (duCompte ? [] : eligible).filter((it) => !gardees.some((o) => articlesDeLaBoutique([it], o).length))
      .forEach(it => { const k = String(it.companyId); (byCompany[k] = byCompany[k] || []).push(it); });
    // category_id NUMÉRIQUE requis dans l'URL order/create (résolu depuis le slug),
    // propre à CHAQUE boutique (un restaurant food_drink et une boutique product_purchase
    // dans la même commande groupée). Tout est résolu avant le moindre ajout au panier.
    const categoryOf = {};
    for (const k of Object.keys(byCompany)) {
      const ids = {};
      for (const slug of slugsDuGroupe(byCompany[k])) if (!(slug in ids)) ids[slug] = await resolveCategoryId(slug);
      const { categoryId: cid, aSeparer } = separerCategories(byCompany[k], ids);
      // Articles de catégories différentes dans une même boutique : le serveur
      // n'en commanderait qu'une partie, donc rien n'est créé.
      if (aSeparer) {
        const { cle, params } = messageRefus({ reason: 'categories_differentes' }, { boutique: byCompany[k][0].shop, noms: aSeparer });
        setPopup({ tone: 'info', title: t('cart.confirmOrder'), message: t(cle, params) });
        return 'error';
      }
      // Vraies fiches mais catégorie introuvable : jamais de commande locale non payée.
      if (cid == null) {
        setPopup({ tone: 'error', title: t('cart.confirmOrder'), message: t('cart.orderCreateFailed', 'Impossible de créer la commande. Réessayez.') });
        return 'error';
      }
      categoryOf[k] = cid;
    }
    const otKeyInt = orderMode === 'delivery' ? 3 : 2;   // cart/add : INT
    const otKeyStr = orderMode === 'delivery' ? '3' : '2'; // update-meta : CLÉ STRING
    const groupes = Object.keys(byCompany).map((k) => {
      const corps = {};
      if (orderMode === 'delivery' && selectedAddressId) corps.address_id = selectedAddressId;
      const duCoupon = !!coupon && String(coupon.companyId) === k;
      if (duCoupon) corps.coupon_code = coupon.code;
      // Sous-total indicatif de la boutique (coupon déduit) : sert à répartir
      // la cagnotte quand le serveur ne rend pas le montant exact.
      const sousTotal = Math.max(0, byCompany[k].reduce((s2, it) => s2 + Number(it.price || 0) * Number(it.qty || 1), 0) - (duCoupon ? remiseCoupon : 0));
      return { articles: byCompany[k], categoryId: categoryOf[k], sousTotal, corps };
    });
    // Panier du compte : une commande par boutique, vitrine et catégorie. Le code promo sert une fois.
    const groupesDuCompte = (articles) => {
      let couponPose = false;
      return grouperPourCommande(articles).map((g) => {
        const duCoupon = !couponPose && !!coupon && String(coupon.companyId) === String(g.companyId);
        if (duCoupon) couponPose = true;
        return { ...g, sousTotal: Math.max(0, g.sousTotal - (duCoupon ? remiseCoupon : 0)), corps: duCoupon ? { coupon_code: coupon.code } : {} };
      });
    };
    // Jour et créneau de retrait choisis, au format du serveur.
    const jourEtCreneau = () => {
      const jour = deliveryDays[selectedDateIndex];
      const heure = selectedSlot ? heureDebutComplete(selectedSlot) : '';
      return { ...(jour ? { date: dateIso(jour.date) } : {}), ...(selectedSlot ? { time_slots: selectedSlot } : {}), ...(heure ? { time: heure } : {}) };
    };
    // Écrit sur toutes les lignes de la boutique : panier du compte, seulement si elles sont toutes achetées (poserRetrait).
    const preparer = async (companyId, storeId) => {
      if (orderMode === 'delivery' && selectedAddressId) {
        try { await updateCartMetaApi(companyId, otKeyStr, { new_order_type: otKeyStr, address_id: selectedAddressId }); } catch (_) {}
      }
      // Retrait : jour et créneau choisis transmis au panier serveur avant
      // order/create (update-meta lit `new_order_type` par sa clé, '2' =
      // Click and Collect, `date` AAAA-MM-JJ, `time_slots` libellé et `time`
      // HH:MM:SS).
      if (orderMode === 'collect') {
        const meta = { new_order_type: otKeyStr, ...(storeId != null ? { store_id: storeId } : {}), ...jourEtCreneau() };
        if (driveActif) {
          // Drive : véhicule transmis avec le retrait. Refusé (400
          // `drive_indisponible`) ou en échec : la commande n'est pas créée,
          // jamais un retrait ordinaire à la place d'un drive.
          meta.drive = corpsDrive(vehicule);
          let rd = null;
          try { rd = await updateCartMetaAvecStatut(companyId, otKeyStr, meta); } catch (_) {}
          if (!rd || !rd.ok) throw Object.assign(new Error('drive'), { driveRefus: true, driveIndispo: !!rd && rd.status === 400 && codeErreur(rd.data) === 'drive_indisponible' });
        } else {
          // Retrait ordinaire : retire un véhicule drive resté sur le panier
          // serveur (sinon il serait copié sur la commande).
          try { await updateCartMetaApi(companyId, otKeyStr, { ...meta, drive: null }); } catch (_) {}
        }
      }
    };
    // Mode et créneau posés, prix relu, puis commandes créées : rien d'autre ne touche au panier du
    // compte pendant ce temps. Le moindre écart arrête tout, sans nouvel essai.
    const commanderDuCompte = () => seulAuServeur(async () => {
      try {
        const pose = await poserRetrait(duCompte, jourEtCreneau(), { drive: driveActif, entier: preparer });
        if (!pose.ok) return { orders: [], erreur: pose };
        const relu = await reverifierPrix(duCompte);
        if (!relu.ok) return { orders: [], erreur: relu };
        return await creerCommandes({ groupes: groupesDuCompte(relu.articles), cle: otKeyInt }, {
          creer: createOrderApi, lireDetail: getDetailCommandeServeur, annoncer: annoncerCommande, reserver: reserverPourCommande,
        });
      } catch (e) { return { orders: [], erreur: e }; }
    });
    const { orders: creees, erreur } = duCompte ? (duCompte.length ? await commanderDuCompte() : { orders: [], erreur: null }) : await creerCommandes({ groupes, cle: otKeyInt }, {
      ajouter: addToCartApi, preparer, creer: createOrderApi, lireDetail: getDetailCommandeServeur,
    });
    if (duCompte && erreur) synchroniser();
    // Réception de chaque commande : le créneau payé reste celui inscrit, et un changement après « Annuler » se voit.
    const jourRetrait = deliveryDays[selectedDateIndex];
    const retrait = { creneau: selectedSlot || '', jour: jourRetrait ? ((jourRetrait.dayName || jourRetrait.label) + ' ' + jourRetrait.sub) : '' };
    const orders = [...gardees, ...creees.map((o) => ({ ...o, reception, retrait }))];
    // Total INDICATIF : sous-total des prix catalogue réels (pas de frais inventés).
    // Le montant final (frais boutique/taxes) est calculé et débité côté serveur.
    const remise = coupon && eligible.some((it) => String(it.companyId) === String(coupon.companyId)) ? remiseCoupon : 0;
    const totalLabel = fmtPrice(Math.max(0, eligible.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0) - remise));
    if (erreur) {
      if (erreur.driveIndispo) {
        // La boutique ne propose plus le drive : retour au retrait ordinaire.
        setDriveOn(false);
        setPopup({ tone: 'info', title: t('cart.confirmOrder'), message: t('drive.indisponible') });
      } else if (erreur.cause === 'reseau' || erreur.cause === 'change') {
        direPanierAVerifier(erreur.cause);
      } else if (erreur.cause === 'autres' || erreur.cause === 'drive') {
        // D'autres articles de la boutique restent au panier et changeraient avec ceux-ci : rien n'est commandé.
        const boutique = erreur.article.shop || t('cart.otherShop');
        setPopup({ tone: 'info', icon: 'cart-outline', title: t('cart.confirmOrder'), message: erreur.cause === 'drive'
          ? t('commande.drivePourTous', 'Le drive vaut pour tous vos articles chez {{boutique}}. Cochez-les tous, ou choisissez le retrait simple.', { boutique })
          : t('commande.autresArticles', 'D\'autres articles de {{boutique}} sont dans votre panier. Commandez-les ensemble, ou terminez dans Pearl Streets.', { boutique }) });
      } else {
        // Vraie raison du refus : stock (panier mis à jour), sinon message qui
        // nomme l'article et la boutique.
        const { refus, ctx } = erreur.cause === 'retrait'
          ? { refus: { reason: 'click_collect_unavailable' }, ctx: { boutique: erreur.article.shop, article: erreur.article } } : erreur;
        const stock = stockDuRefus(refus, ctx);
        if (stock) await signalerRefusDeStock(stock);
        else {
          const { cle, params } = messageRefus(refus, ctx);
          setPopup({ tone: refus && refus.reason ? 'info' : 'error', title: t('cart.confirmOrder'), message: t(cle, params) });
        }
      }
      // Commandes des autres boutiques gardées : relues au prochain essai.
      majEnAttente(orders.length ? { orders, totalLabel, sig: signaturePanier(lireSelection(), modeSignature) } : null);
      return 'error';
    }
    if (orders.length === 0) {
      setPopup({ tone: 'error', title: t('cart.confirmOrder'), message: t('cart.orderCreateFailed', 'Impossible de créer la commande. Réessayez.') });
      return 'error';
    }
    // Frais connus de l'écran (livraison + pourboire) : ajoutés à la base
    // indicative de la dernière commande pour estimer la cagnotte et le reste
    // à payer, seulement quand le serveur n'a rendu aucun montant exact.
    const fraisEcran = orderMode === 'delivery' ? (Number(fraisLivraison) || 0) + (Number(deliveryTip) || 0) : 0;
    if (fraisEcran > 0 && orders.every((o) => !Number.isFinite(o.montant))) {
      orders[orders.length - 1] = { ...orders[orders.length - 1], fraisIndicatifs: fraisEcran };
    }
    majEnAttente({ orders, totalLabel, sig: signaturePanier(selectedItems, modeSignature) });
    // NE PAS ouvrir le modal ici : la feuille "Confirmer" est encore présentée et
    // iOS n'empile pas deux Modals (le modal de paiement resterait invisible/bloqué).
    // L'appelant ferme la feuille PUIS ouvre le modal après un court délai.
    return 'started';
  }, [orderMode, selectedAddressId, fmtPrice, t, coupon, remiseCoupon, modeSignature, deliveryDays, selectedDateIndex, selectedSlot, driveActif, vehicule, fraisLivraison, deliveryTip, reception, signalerRefusDeStock, majEnAttente, direPanierAVerifier]);

  // Commandes de retrait payées pendant ce paiement (suivi affiché à la fin).
  const lotPayeRef = React.useRef(null); // { items, total, ids:Set, commande }
  const dernierIdLocalRef = React.useRef(0);

  // Retrait (tunnel Marketplace, une commande par boutique) : la commande
  // payée d'une boutique est inscrite TOUT DE SUITE dans l'historique et ses
  // articles quittent le panier. Rend false si ses articles sont introuvables.
  // `lignes` (reprise) : articles payés lus sur le serveur, le panier a pu
  // changer depuis. Sinon les articles cochés, ceux qui viennent d'être payés.
  const enregistrerCommandePayee = React.useCallback(async (ord, lignes) => {
    if (!ord) return false;
    const lot = lotPayeRef.current || (lotPayeRef.current = { items: [], total: 0, ids: new Set(), commande: null });
    if (lot.ids.has(String(ord.orderId))) return true;
    // Panier commun : une ligne encore au panier du compte n'est pas dans cette commande.
    const appartient = (it) => articlesDeLaBoutique([it], ord).length > 0 && !(ord.duCompte && it.cartId != null);
    // Articles payés, articles qui restent et leurs coches, d'après le panier enregistré.
    const trier = (panier) => {
      const sel = selectionConservee(cartItemsRef.current, selectedCartRef.current, panier);
      if (Array.isArray(lignes) && lignes.length) return { ...separerArticlesPayes(panier, sel, ord, lignes), duServeur: true };
      const tri = { commandes: [], restants: [], coches: {}, duServeur: false };
      panier.forEach((it, i) => {
        if (sel[i] && appartient(it)) { tri.commandes.push(it); return; }
        tri.coches[tri.restants.length] = !!sel[i];
        tri.restants.push(it);
      });
      return tri;
    };
    let lu = cartItemsRef.current;
    await ecrirePanier((base) => { lu = base; return base; }, { secours: lu });
    const { commandes, duServeur } = trier(lu);
    if (!commandes.length) return false;
    lot.ids.add(String(ord.orderId));
    const subtotal = commandes.reduce((s2, it) => s2 + Number(it.price || 0) * Number(it.qty || 1), 0);
    const remise = !duServeur && coupon && commandes.some((it) => String(it.companyId) === String(coupon.companyId)) ? remiseCoupon : 0;
    const total = Number.isFinite(ord.montant) ? ord.montant : Math.max(0, subtotal - remise);
    const jour = deliveryDays[selectedDateIndex];
    let id = Date.now();
    if (id <= dernierIdLocalRef.current) id = dernierIdLocalRef.current + 1;
    dernierIdLocalRef.current = id;
    const order = {
      id, date: new Date().toISOString(), items: commandes.map(sansProvenance), total, subtotal, deliveryFee: 0,
      shops: [...new Set(commandes.map((i2) => i2.shop).filter(Boolean))],
      mode: 'collect', slot: ord.retrait ? ord.retrait.creneau : selectedSlot || '',
      deliveryDate: ord.retrait ? ord.retrait.jour : jour ? ((jour.dayName || jour.label) + ' ' + jour.sub) : '',
      address: '', addressId: null, deliveryStatus: null,
      marketplaceOrderIds: ord.orderId != null ? [ord.orderId] : [],
    };
    try { await modifierHistorique((history) => inscrireUneFois(history, order)); } catch (_) {}
    // Articles de cette boutique retirés du panier, coches des autres gardées.
    let coches = null;
    try {
      await modifierPanier((base) => {
        const tri = trier(base);
        coches = tri.coches;
        return tri.restants;
      }, { cocher: () => coches });
    } catch (_) {}
    cocherAchats(commandes);
    lot.items = [...lot.items, ...commandes];
    lot.total += total;
    lot.commande = lot.commande || order;
    loadOrders();
    return true;
  }, [coupon, remiseCoupon, deliveryDays, selectedDateIndex, selectedSlot, loadOrders, modifierPanier]);

  // Chaque commande payée (CardPaymentModal, boutique par boutique) : retirée
  // des commandes en attente, pour ne reprendre au tap suivant que celles qui
  // restent à payer. En retrait, elle est aussi inscrite tout de suite.
  const onOrderPaid = React.useCallback(async (ord) => {
    const p = pendingPaymentRef.current;
    if (!p || !ord) return;
    const restantes = (Array.isArray(p.orders) ? p.orders : []).filter((o) => String(o.orderId) !== String(ord.orderId));
    if (p._delivery) {
      // Course : une seule commande locale, finalisée après le dernier paiement.
      majEnAttente({ ...p, orders: restantes.length ? restantes : p.orders, entamee: true });
      return;
    }
    // Dernière commande : inscrite par onCardPaySuccess, qui suit aussitôt
    // (le panier vidé ici démonterait la fenêtre de paiement encore ouverte).
    if (!restantes.length) return;
    const inscrite = await enregistrerCommandePayee(ord);
    // Commande payée retirée des commandes en attente dans tous les cas
    // (jamais repayée au tap suivant) ; signature recalculée si le panier a changé.
    const sel = cartItemsRef.current.filter((_, i) => selectedCartRef.current[i]);
    majEnAttente({ ...p, orders: restantes, sig: inscrite ? signaturePanier(sel, modeSignature) : p.sig });
  }, [enregistrerCommandePayee, majEnAttente, modeSignature]);

  // Paiement réussi → on rejoue la confirmation LOCALE existante (historique +
  // course livreur + tracker). La commande pro est désormais payée.
  const onCardPaySuccess = React.useCallback(async () => {
    noterEtape('commande_payee');
    setCardModalVisible(false);
    const p = pendingPaymentRef.current;
    // Livraison : la course a été pré-créée au checkout (même orderId). Le paiement
    // vient de réussir → le backend a dispatché le livreur (signal). On finalise la
    // commande LOCALE avec ce MÊME orderId (idempotent, pas de doublon).
    if (p && p._delivery) {
      const did = p.orderId;
      const ecartsCourse = p.ecarts || null;
      // Panier du compte : les quantités payées en sortent, écrit dans la file avant d'oublier la course.
      const lignesServeur = Array.isArray(p.lignesServeur) ? p.lignesServeur : [];
      const affiches = cartItemsRef.current.filter((_, i) => selectedCartRef.current[i]);
      const course = p.course && (p.reduite || p.sig !== signaturePanier(affiches, modeSignature)) ? p.course : null;
      if (lignesServeur.length) { try { await retirerPayees((base) => base, lignesServeur, did, { secours: cartItemsRef.current }); } catch (_) {} }
      majEnAttente(null);
      const ok = await placeOrder([], { orderId: did, ecarts: ecartsCourse, paid: true, dejaRetirees: lignesServeur.length > 0, course, pourboire: p.course ? p.course.tip : null });
      if (ok) { setConfirmVisible(false); setOrderVisible(true); }
      placingRef.current = false; setPlacing(false);
      return;
    }
    // Retrait (tunnel Marketplace) : chaque commande payée est inscrite à part
    // (déjà fait au fil des paiements, sinon ici : app tuée après le paiement).
    const restantes = (p && Array.isArray(p.orders)) ? p.orders : [];
    const reperables = restantes.every((o) => o && (o.companyId != null || o.shopName));
    if (!reperables) {
      // Anciennes commandes en attente (sans boutique repérable) : comme avant,
      // une commande locale pour la sélection, avec leurs order_id.
      lotPayeRef.current = null;
      majEnAttente(null);
      const ok = await placeOrder(restantes.map(o => o.orderId).filter(Boolean), { paid: true });
      if (ok) { setConfirmVisible(false); setOrderVisible(true); }
      placingRef.current = false; setPlacing(false);
      return;
    }
    for (const o of restantes) await enregistrerCommandePayee(o);
    majEnAttente(null);
    const lot = lotPayeRef.current;
    lotPayeRef.current = null;
    if (lot && lot.items.length) {
      setDeliveryTip(0);
      setPlacedOrder({ items: lot.items, total: lot.total, mode: 'collect', orderNo: '#' + String(lot.commande.id).slice(-4), notices: [], paid: true, commande: lot.commande });
      setConfirmVisible(false); setOrderVisible(true);
    }
    placingRef.current = false; setPlacing(false);
  }, [placeOrder, majEnAttente, enregistrerCommandePayee, modeSignature]);

  // Livraison : une course dont un paiement a commencé est relue AVANT toute nouvelle commande, même si le
  // panier a changé depuis. Rend false quand une nouvelle commande est permise,
  // 'paiement' quand la fenêtre de paiement prend le relais.
  const reprendreCourse = React.useCallback(async () => {
    const p = pendingPaymentRef.current;
    if (!p || !p._delivery || !Array.isArray(p.orders) || !p.orders.length) return false;
    const choisis = cartItemsRef.current.filter((_, i) => selectedCartRef.current[i]);
    const change = p.sig !== signaturePanier(choisis, modeSignature);
    // Panier, adresse ou créneau changé : la course est relue aussi sans débit tenté d'ici, elle a pu être payée ailleurs (site).
    const autreReception = receptionARefaire(p, reception);
    if (!p.entamee && !change && !autreReception) return false;
    const bilan = await relireCourse(p.orders, {
      lireDetail: getDetailCommandeServeur, payer: payOrderApi, maintenant: Date.now,
      lireCarte: async () => ((await getSavedCardsApi())[0] || {}).stripe_payment_method_id || null,
    });
    const suite = suiteDeLaCourse(bilan, p.entamee, Date.now, change || autreReception);
    // Rien n'a été débité : la course écartée est annulée avant qu'une autre soit créée (stock et code promo rendus).
    if (suite === 'refaire') {
      if (bilan.aPayer.length && !(await courseEcartee(p.orderId, cancelDelivery))) { direPanierAVerifier('reseau'); return true; }
      majEnAttente(null);
      return false;
    }
    if (suite === 'attendre') {
      const { ord, cause } = bilan.doutes[0] || { ord: bilan.aPayer.find((o) => o.tentative), cause: 'confirmation' };
      setPopup({ tone: 'info', title: t('cart.confirmOrder'), message: t(cause === 'confirmation' ? 'refus.paiementEnCours' : 'refus.verification', { boutique: ord.shopName || t('cart.otherShop') }) });
      return true;
    }
    // Articles d'une boutique annulée, ou laissée impayée : hors de la commande inscrite, ils restent au panier.
    const connue = p.course || (change ? courseDepuisServeur(bilan, cartItemsRef.current) : { articles: choisis, frais: fraisLivraison || 0, creneau: selectedSlot || '', remise: 0, jour: '', adresse: deliveryAddress, adresseId: selectedAddressId });
    const perdus = articlesNonPayes(connue.articles, suite === 'solder' ? [...bilan.mortes, ...bilan.aPayer] : bilan.mortes, bilan.lignes);
    const perdu = (l) => perdus.some((it) => String(it.productId) === String(l.productId));
    const articles = connue.articles.filter((it) => !perdus.includes(it));
    // Remise d'un code : seulement si sa boutique est encore dans la course.
    const remise = connue.remiseDe == null || articles.some((it) => String(it.companyId) === String(connue.remiseDe)) ? connue.remise : 0;
    const reste = {
      ...p, entamee: true, course: { ...connue, articles, remise },
      // `reduite` : la course est inscrite avec ses propres articles, même si le panier n'a pas changé.
      ...(perdus.length ? { reduite: true, ...(p.lignesServeur ? { lignesServeur: p.lignesServeur.filter((l) => !perdu(l)) } : {}) } : {}),
    };
    if (suite === 'terminer') {
      majEnAttente({ ...reste, orders: bilan.aPayer });
      setConfirmVisible(false);
      planifier(() => setCardModalVisible(true), 450);
      return 'paiement';
    }
    // Ancienne version : les boutiques payées avant celles-ci ne sont plus connues ici. Les articles
    // qui peuvent en venir sont décochés, jamais recommandés sans que la personne les recoche.
    if (!p.course && p.entamee && change) {
      const connus = new Set(articlesNonPayes(cartItemsRef.current, p.orders, bilan.lignes));
      const sel = {};
      cartItemsRef.current.forEach((it, i) => { if (selectedCartRef.current[i] && connus.has(it)) sel[i] = true; });
      selectedCartRef.current = sel;
      setSelectedCart(sel);
    }
    // Rien à inscrire ici : la commande payée est dans « Mes commandes », lue sur le serveur.
    if (!articles.length) {
      majEnAttente(null);
      setDeliveryTip(0);
      loadOrders();
      setPopup({ tone: 'info', title: t('cart.confirmOrder'), message: t('refus.dejaPayee', { boutique: (bilan.payees[0] && bilan.payees[0].shopName) || t('cart.otherShop') }) });
      return true;
    }
    majEnAttente(reste);
    await onCardPaySuccess();
    return true;
  }, [majEnAttente, modeSignature, onCardPaySuccess, planifier, t, fraisLivraison, selectedSlot, deliveryAddress, selectedAddressId, loadOrders, reception, direPanierAVerifier]);

  // Commandes de retrait en attente, relues sur le serveur AVANT toute création
  // ou tout paiement. Les payées sont inscrites et leurs articles quittent le
  // panier ; dans le doute, rien n'est recréé ni débité. Rend les commandes
  // encore exactes (à payer), ou null quand le tap s'arrête là.
  const reprendreEnAttente = React.useCallback(async () => {
    lotPayeRef.current = null;
    const p = pendingPaymentRef.current;
    const enCours = p && !p._delivery && Array.isArray(p.orders) ? p.orders : [];
    const deCote = (await lireSuspens()).filter((o) => !enCours.some((e) => String(e.orderId) === String(o.orderId)));
    if (!enCours.length && !deCote.length) return [];
    const choisis = () => cartItemsRef.current.filter((_, i) => selectedCartRef.current[i]);
    const memePanier = enCours.length > 0 && p.sig === signaturePanier(choisis(), modeSignature);
    const { payees, gardees, aAnnuler, doutes } = await relireEnAttente([...enCours, ...deCote], choisis(), {
      lireDetail: getDetailCommandeServeur, payer: payOrderApi, maintenant: Date.now,
      lireCarte: async () => ((await getSavedCardsApi())[0] || {}).stripe_payment_method_id || null,
      // Mise de côté : reprise seulement dans le même mode de retrait. Jour ou créneau changé après « Annuler » : commande
      // refaite, comme pour un panier changé. Un débit tenté est relu d'abord : tant qu'il peut aboutir, le tap s'arrête.
      // `aAnnuler` : déjà écartée, annulation pas encore confirmée ; jamais reprise.
      reprendre: (o) => !o.aAnnuler && !receptionARefaire({ ...o, tentative: undefined }, reception)
        && (enCours.includes(o) ? memePanier : orderMode !== 'delivery' && o.mode === modeSignature),
    });
    const ecartees = aAnnuler.map((o) => ({ ...o, aAnnuler: true }));
    const memeCommande = (a) => (b) => String(a.orderId) === String(b.orderId);
    let dejaPayee = null;
    for (const { ord, conforme, lignes } of payees) {
      // Inscrite une seule fois d'après le serveur ; ses articles quittent le
      // panier, cochés ou non. Panier modifié depuis : la personne est prévenue.
      const inchange = conforme || (memePanier && enCours.includes(ord));
      const inscrite = (lignes.length > 0 || inchange) && await enregistrerCommandePayee(ord, lignes);
      if (!inscrite || !inchange || orderMode === 'delivery') dejaPayee = dejaPayee || ord;
    }
    // Paiement incertain : mis de côté. Ses articles sont décochés s'il y a
    // d'autres boutiques, qui restent achetables à l'appui suivant.
    const incertaines = doutes.map((d) => (enCours.includes(d.ord) ? { ...d.ord, mode: memePanier ? modeSignature : null } : d.ord));
    // Écrites ici avant de quitter l'autre liste : une app tuée n'en perd aucune.
    await majSuspens([...incertaines, ...deCote.filter((o) => [...gardees, ...ecartees].some(memeCommande(o)))]);
    const enDoute = (it) => incertaines.some((o) => articlesDeLaBoutique([it], o).length > 0);
    const bloquant = doutes.find((d) => articlesDeLaBoutique(choisis(), d.ord).length > 0) || null;
    if (bloquant && choisis().some((it) => !enDoute(it))) {
      const sel = {};
      cartItemsRef.current.forEach((it, i) => { if (selectedCartRef.current[i] && !enDoute(it)) sel[i] = true; });
      selectedCartRef.current = sel;
      setSelectedCart(sel);
    }
    const garderEnAttente = async (orders) => {
      // Une course en attente n'est jamais remplacée : les commandes de retrait restent alors de côté.
      if (p && p._delivery) { await majSuspens([...incertaines, ...orders]); return; }
      const suite = orders.length ? { ...(p || {}), orders, sig: signaturePanier(choisis(), modeSignature) } : null;
      majEnAttente(suite);
      try { await (suite ? AsyncStorage.setItem(KEY_PENDING_PAYMENT, JSON.stringify(suite)) : AsyncStorage.removeItem(KEY_PENDING_PAYMENT)); } catch (_) {}
    };
    // Les écartées restent en attente tant que leur annulation n'est pas confirmée.
    await garderEnAttente([...gardees, ...ecartees]);
    if (!p || !p._delivery) await majSuspens(incertaines);
    if (payees.length) loadOrders();
    const arreter = (cle, ord) => {
      lotPayeRef.current = null;
      setPopup({ tone: 'info', title: t('cart.confirmOrder'), message: t(cle, { boutique: ord.shopName || t('cart.otherShop') }) });
      return null;
    };
    if (bloquant) return arreter(bloquant.cause === 'confirmation' ? 'refus.paiementEnCours' : 'refus.verification', bloquant.ord);
    // Écartées annulées sur le serveur avant toute nouvelle commande : elles garderaient le stock et le code promo.
    if (ecartees.length) {
      const restantes = await annulerEcartees(ecartees, { annuler: annulerCommandeRetrait, lireDetail: getDetailCommandeServeur, etat: etatCommande });
      await garderEnAttente([...gardees, ...restantes]);
      if (restantes.length) { lotPayeRef.current = null; direPanierAVerifier('reseau'); return null; }
    }
    // Plus rien à commander : l'écran de la commande payée informe.
    if (payees.length && !choisis().length && lotPayeRef.current && !(p && p._delivery)) { await onCardPaySuccess(); return null; }
    if (dejaPayee) return arreter('refus.dejaPayee', dejaPayee);
    return gardees;
  }, [enregistrerCommandePayee, majEnAttente, modeSignature, onCardPaySuccess, orderMode, loadOrders, lireSuspens, majSuspens, reception, direPanierAVerifier, t]);

  const onCardPayCancel = React.useCallback(() => {
    setCardModalVisible(false);
    // Commandes déjà payées : déjà inscrites dans l'historique.
    lotPayeRef.current = null;
    // On GARDE pendingPayment : un re-tap réutilise les commandes déjà créées
    // (évite les commandes awaiting_payment fantômes). Nettoyé si le panier change.
    placingRef.current = false; setPlacing(false);
  }, []);

  // Notification de commande touchée (services/pushToucher.js) : « Mes
  // commandes » puis le détail de la commande, retrouvée dans l'historique de
  // l'appareil. iOS n'empile pas deux Modal : une fenêtre ouverte est fermée
  // d'abord, le détail suit 300 ms plus tard. Paiement en cours : jamais
  // interrompu, la commande s'ouvre dès que la fenêtre de paiement se ferme.
  const autreModaleOuverte = React.useRef(false);
  autreModaleOuverte.current = orderVisible || confirmVisible || etAvecCeciVisible || addressPickerVisible || addrFormVisible
    || cartSearchVisible || mesCommandes.reorderVisible || mesCommandes.allOrdersVisible;
  const paiementEnCoursRef = React.useRef(false);
  paiementEnCoursRef.current = cardModalVisible;
  const commandePushEnAttente = React.useRef(null);
  const montrerCommande = React.useCallback((order) => {
    setVue('commandes');
    if (autreModaleOuverte.current) {
      setOrderVisible(false); setPlacedOrder(null);
      setConfirmVisible(false); setEtAvecCeciVisible(false);
      setAddressPickerVisible(false); setAddrFormVisible(false); setCartSearchVisible(false);
      mesCommandes.setReorderVisible(false); mesCommandes.setAllOrdersVisible(false);
      planifier(() => setDetailOrder(order), 300);
    } else {
      setDetailOrder(order);
    }
  }, []);
  const ouvrirCommandeDepuisPush = React.useCallback(async () => {
    const cible = prendreCommandeAOuvrir() || commandePushEnAttente.current;
    if (!cible) return;
    if (paiementEnCoursRef.current) { commandePushEnAttente.current = cible; return; }
    commandePushEnAttente.current = null;
    const order = await trouverCommande(cible);
    if (!order) { setVue('commandes'); return; }
    montrerCommande(order);
  }, [montrerCommande]);
  // L'onglet peut ne pas être monté quand l'évènement part : la commande est
  // aussi prise au focus ci-dessous.
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener(EVENEMENT_OUVRIR, () => { ouvrirCommandeDepuisPush(); });
    return () => sub.remove();
  }, [ouvrirCommandeDepuisPush]);
  useFocusEffect(React.useCallback(() => { ouvrirCommandeDepuisPush(); }, [ouvrirCommandeDepuisPush]));
  React.useEffect(() => {
    if (!cardModalVisible && commandePushEnAttente.current) ouvrirCommandeDepuisPush();
  }, [cardModalVisible, ouvrirCommandeDepuisPush]);
  // Ligne « Mes commandes » du Profil (EVT_OUVRIR_MES_COMMANDES) : vue Mes commandes.
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('OUVRIR_MES_COMMANDES', () => { setVue('commandes'); loadOrders(); });
    return () => sub.remove();
  }, [loadOrders]);
  // Commandes gardées sur l'appareil (KEY_ORDER_HISTORY) : décide si la ligne
  // « Mes commandes » du bas est montrée. Relu au retour sur le panier et après une commande.
  const [aDesCommandesLocales, setADesCommandesLocales] = React.useState(false);
  React.useEffect(() => {
    if (!integre || vue !== 'panier') return undefined;
    let vivant = true;
    AsyncStorage.getItem(KEY_ORDER_HISTORY)
      .then((raw) => {
        let arr = [];
        try { arr = raw ? JSON.parse(raw) : []; } catch { arr = []; }
        if (vivant) setADesCommandesLocales(Array.isArray(arr) && arr.length > 0);
      })
      .catch(() => {});
    return () => { vivant = false; };
  }, [integre, vue, orderVisible]);
  const aDesCommandes = aDesCommandesLocales || (Array.isArray(mesCommandes.orders) && mesCommandes.orders.length > 0);
  // Même demande par les paramètres : allerA(navigation, 'cart', { vue: 'commandes', n }).
  const vueDemandee = route && route.params ? route.params.vue : undefined;
  const vueDemandeeN = route && route.params ? route.params.n : undefined;
  React.useEffect(() => {
    if (vueDemandee !== 'commandes' && vueDemandee !== 'panier') return;
    setVue(vueDemandee);
    if (vueDemandee === 'commandes') loadOrders();
  }, [vueDemandee, vueDemandeeN, loadOrders]);

  // « Suivre ma commande » du suivi après paiement : détail dans Mes commandes.
  const suivreCommande = React.useCallback(() => {
    const order = placedOrder && placedOrder.commande;
    setOrderVisible(false); setPlacedOrder(null);
    if (!order) return;
    setVue('commandes');
    loadOrders();
    planifier(() => setDetailOrder(order), 300);
  }, [placedOrder, loadOrders]);

  // « Et avec ceci ? » : produit de la boutique ajouté au panier, coché
  // (même fiche que l'ajout depuis l'onglet Boutiques).
  const ajouterSuggestion = React.useCallback(async (p) => {
    const g = suggestions && suggestions.groupe;
    // Produit sans prix (« Prix sur demande ») : jamais au panier.
    if (!p || !g || !(Number(p.price) > 0)) return;
    const ligne = {
      name: p.name, detail: sousCategorie(p) || p.description || '', unitPrice: '', qty: 1,
      price: p.price || 0, shop: g.shop, shopId: g.companyId, productId: p.id, companyId: g.companyId,
      image: p.image || '', category: g.category || 'product_purchase',
    };
    noterEtape('article_panier');
    await modifierPanier((base) => ajouterAuPanier(base, [ligne]), {
      cocher: (sel, panier) => {
        const idx = positionArticle(panier, ligne);
        return idx >= 0 ? { ...sel, [idx]: true } : sel;
      },
    }).catch(() => {});
  }, [modifierPanier, suggestions]);
  const finaliserCommande = React.useCallback(() => {
    if (!isAuth) { veutConfirmerRef.current = true; DeviceEventEmitter.emit('OPEN_AUTH'); return; }
    if (suggestions && suggestions.produits && suggestions.produits.length >= 2) { setEtAvecCeciVisible(true); return; }
    ouvrirConfirm();
  }, [isAuth, suggestions, ouvrirConfirm]);

  // « Changer » : la recherche de produits de la boutique s'ouvre, le produit
  // choisi remplace l'article (même quantité, même boutique, même coche).
  const changerArticle = React.useCallback(async (index) => {
    const item = cartItems[index];
    if (!item) return;
    let data = [];
    if (item.companyId != null) {
      const catalogue = await lireCatalogue(item.category, item.companyId);
      if (!Array.isArray(catalogue)) { Alert.alert(item.shop || item.name, t('cart.echecReseau')); return; }
      data = catalogue.filter((p) => p && p.id != null
        && String(p.id) !== String(item.productId) && !p.surPlaceSeul
        && !(p.options && Array.isArray(p.options.options) && p.options.options.length > 0));
    }
    const r = { index, item, data };
    remplacementRef.current = r;
    setRemplacement(r);
    setCartSearchShop(item.shop || '');
    setCartSearchVisible(true);
  }, [cartItems, t]);
  // Actions des lignes lues via une ref : les rangées mémoïsées gardent des
  // callbacks qui appellent toujours la version à jour (jamais un état périmé).
  const actionsLignesRef = React.useRef({});
  actionsLignesRef.current = { updateQty, removeFromCart, changerArticle };
  const remplacerArticle = React.useCallback(async (r, product) => {
    const ancien = cartItems[r.index];
    if (!ancien || !product) return;
    const vraieFiche = ancien.companyId != null && r.data && product.id != null;
    // Autre produit pour le même article de liste : les listes d'où il vient suivent.
    const ligne = avecProvenance({
      name: product.name,
      detail: product.detail || product.subtitle || '',
      unitPrice: product.unitPrice || product.pricePerKg || '',
      qty: ancien.qty || 1,
      price: product.price || 0,
      shop: ancien.shop,
      image: product.image || '',
      ...(vraieFiche
        ? { productId: product.id, companyId: ancien.companyId, shopId: ancien.shopId != null ? ancien.shopId : ancien.companyId, category: ancien.category || 'product_purchase' }
        : champsCommande(product)),
    }, ancien.achat);
    const coche = !!selectedCartRef.current[r.index];
    await modifierPanier((base) => {
      const i = positionArticle(base, ancien);
      return i < 0 ? base : base.map((it, k) => (k === i ? ligne : it));
    }, { cocher: (sel, panier) => ({ ...sel, [panier.indexOf(ligne)]: coche }) }).catch(() => {});
  }, [cartItems, modifierPanier]);

  // Group cart items by shop (must be before early return to respect hooks order)
  const groupedCart = React.useMemo(() => {
    const groups = {};
    cartItems.forEach((item, index) => {
      const shop = item.shop || '__other__';
      if (!groups[shop]) groups[shop] = [];
      groups[shop].push({ ...item, _originalIndex: index });
    });
    return Object.entries(groups).map(([shop, items]) => ({ shop, items }));
  }, [cartItems]);

  const toggleShopSelection = (shopGroup) => {
    const indices = shopGroup.items.filter(it => !blocage(it, orderMode)).map(it => it._originalIndex);
    const allSelected = indices.every(i => selectedCart[i]);
    setSelectedCart(prev => {
      const next = { ...prev };
      indices.forEach(i => { next[i] = !allSelected; });
      return next;
    });
  };

  // Segment « Panier » / « Mes commandes », sous le titre.
  // Récap de la feuille Confirmer : paiement carte quand le tunnel carte prendra
  // la commande (build natif, toutes les lignes cochées sont de vraies fiches).
  const lignesCochees = cartItems.filter((_, i) => selectedCart[i]);
  const paiementParCarte = !!StripeAvailable && lignesCochees.length > 0 && !lignesCochees.some(articleSansFiche);
  // Hors Acheter : lien « Mes commandes » en haut du panier ; dans Mes commandes : retour au panier.
  // Dans Acheter : « Mes commandes » en petite ligne tout en bas du Panier (lienCommandesBas).
  const ouvrirMesCommandes = () => { setVue('commandes'); loadOrders(); };
  const lienCommandes = vue === 'commandes' ? (
    <TouchableOpacity activeOpacity={0.8} onPress={() => setVue('panier')} style={cartStyles.lienCommandes}
      accessibilityRole="button" accessibilityLabel={`${t('profile.back', 'Retour')} · ${t('tabs.cart')}`} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
      <Ionicons name="chevron-back" size={16} color={THEME.ink} />
      <Text style={cartStyles.lienCommandesTxt} numberOfLines={1}>{t('tabs.cart')}</Text>
    </TouchableOpacity>
  ) : integre ? null : (
    <TouchableOpacity activeOpacity={0.8} onPress={ouvrirMesCommandes} style={cartStyles.lienCommandes}
      accessibilityRole="button" accessibilityLabel={t('cart.myOrders', 'Mes commandes')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
      <Ionicons name="receipt-outline" size={16} color={THEME.ink} />
      <Text style={cartStyles.lienCommandesTxt} numberOfLines={1}>{t('cart.myOrders', 'Mes commandes')}</Text>
      <Ionicons name="chevron-forward" size={16} color={THEME.muted} />
    </TouchableOpacity>
  );
  // Pastille « Cagnotte : X » (affichage seul, rien ne se passe au toucher).
  const puceCagnotte = soldeCagnotte > 0 ? (
    <View style={cartStyles.puceCagnotte} accessible accessibilityLabel={t('achats.cagnotte', { montant: fmtPrice(soldeCagnotte), defaultValue: 'Cagnotte : {{montant}}' })}>
      <Ionicons name="wallet" size={14} color={MARCHE.surAccent} />
      <Text style={cartStyles.puceCagnotteTxt} numberOfLines={1}>{t('achats.cagnotte', { montant: fmtPrice(soldeCagnotte), defaultValue: 'Cagnotte : {{montant}}' })}</Text>
    </View>
  ) : null;
  // Titre du panier garni (Acheter) : « Dans le panier (n) · total ».
  const nbArticlesPanier = cartItems.reduce((s, it) => s + (Number(it && it.qty) > 0 ? Number(it.qty) : 1), 0);
  const totalTousArticles = cartItems.reduce((s, it) => s + (Number(it && it.price) || 0) * (Number(it && it.qty) > 0 ? Number(it.qty) : 1), 0);
  // Créneau déjà choisi (mémoire de la dernière commande) : affiché dans la ligne du haut.
  const jourChoisiTexte = selectedSlot && joursLongs[selectedDateIndex] ? joursLongs[selectedDateIndex].long : '';
  const sousTitrePanier = [t('counts.items', { count: nbArticlesPanier }), fmtPrice(totalTousArticles), selectedSlot ? [jourChoisiTexte, selectedSlot].filter(Boolean).join(' ') : ''].filter(Boolean).join(' · ');
  const listeCommandes = <ListeCommandes commandes={mesCommandes} t={t} fmtPrice={fmtPrice} />;
  // Suivi après commande et détail d'une commande : montés dans les deux
  // rendus (panier vide ou non), au même endroit, pour ne pas les démonter
  // quand la commande vide le panier.
  const modalesCommandes = (
    <>
      <OrderTracker
        visible={orderVisible}
        items={placedOrder?.items || []}
        total={placedOrder?.total || 0}
        mode={placedOrder?.mode || orderMode}
        orderNo={placedOrder?.orderNo}
        notices={placedOrder?.notices}
        paid={!!placedOrder?.paid}
        connecte={!!isAuth}
        onTrack={placedOrder && placedOrder.commande ? suivreCommande : undefined}
        onCancel={() => { setOrderVisible(false); if (placedOrder?.commande) setVue('commandes'); setPlacedOrder(null); }}
        onClose={() => { setOrderVisible(false); if (placedOrder?.commande) setVue('commandes'); setPlacedOrder(null); }}
      />
      <DetailCommande commandes={mesCommandes} t={t} fmtPrice={fmtPrice} navigation={navigation} apresRecommande={() => setVue('panier')} />
    </>
  );

  // Partie « À acheter » (Acheter) juste sous le panier, puis la liste magique, dans la
  // liste du panier : même place dans les deux rendus (panier vide ou non), jamais
  // démontée quand le panier se remplit ou se vide.
  // Dans Acheter, « Mes commandes » en petite ligne tout en bas, après le contenu
  // (montrée si l'appareil garde des commandes, ou si le compte est connecté).
  const lienCommandesBas = integre && (aDesCommandes || isAuth) ? (
    <TouchableOpacity activeOpacity={0.7} onPress={ouvrirMesCommandes} style={cartStyles.lienCommandesBas}
      accessibilityRole="button" accessibilityLabel={t('cart.myOrders', 'Mes commandes')}>
      <Ionicons name="receipt-outline" size={18} color={THEME.muted} />
      <Text style={cartStyles.lienCommandesBasTxt} numberOfLines={1}>{t('cart.myOrders', 'Mes commandes')}</Text>
      <Ionicons name="chevron-forward" size={16} color={THEME.faint} />
    </TouchableOpacity>
  ) : null;
  const piedListe = (
    <View>
      {cartItems.length ? (
        <CarteComparaison etat={comparaison.etat} offres={comparaison.offres} mode={modeAffiche} onOuvrir={ouvrirOffre} onRelancer={comparaison.relancer} fmtPrice={fmtPrice} />
      ) : null}
      {pied ? <View ref={blocPiedRef} collapsable={false} style={cartItems.length ? { marginTop: 8 } : null}>{pied}</View> : null}
      <ListeMagique onOuvrirRayons={(o) => setRayons(o || {})} style={cartItems.length || pied ? { marginTop: 8 } : null} />
      {lienCommandesBas}
    </View>
  );

  // Feuilles du bas : toucher le haut ou glisser vers le bas ferme (même geste partout).
  const glisserConfirm = useGlisserPourFermer(() => setConfirmVisible(false));
  const glisserAjoutProduits = useGlisserPourFermer(() => setAddProductShop(null));
  const glisserFormAdresse = useGlisserPourFermer(() => setAddrFormVisible(false));
  const glisserChoixAdresse = useGlisserPourFermer(() => setAddressPickerVisible(false));
  // Bas des feuilles : au-dessus de la barre d'accueil iPhone et de la barre à 3 boutons Android
  // (marge fixe d'avant gardée comme minimum).
  const insets = useSafeAreaInsets();
  const basFeuille = (minimum) => Math.max(minimum, insets.bottom + 12);
  // Retour Android dans Rayons : ferme d'abord la fiche ou le choix d'option ouvert.
  const retourRayons = React.useRef(null);

  const fenetreRayons = rayons ? (
    <Modal visible animationType="slide"
      onRequestClose={() => { if (!(retourRayons.current && retourRayons.current())) setRayons(null); }}>
      <RayonsScreen retourRef={retourRayons} puceInitiale={rayons.puce || 'tout'} rechercheInitiale={rayons.recherche || ''}
        onFermer={() => setRayons(null)} onVoirPanier={() => setRayons(null)} />
    </Modal>
  ) : null;

  if (cartItems.length === 0) {
    // Avec « À acheter » dessous : la ligne du haut (« Panier vide », cagnotte, Mes commandes) suffit.
    const enTeteVide = !panierLu ? <SquelettePanier /> : pied ? null : (
      <View style={[cartStyles.empty, { paddingVertical: 28 }]}>
        <TexteEquilibre style={cartStyles.emptyTitle}>{t('cart.emptyCart')}</TexteEquilibre>
        {integre ? null : <TexteEquilibre style={cartStyles.emptyHint}>{t('favorites.addFromBuy')}</TexteEquilibre>}
        {/* Deux chemins pour remplir le panier, dans l'onglet Acheter. */}
        <View style={VIDE_ACTIONS}>
          <TouchableOpacity onPress={() => allerA(navigation, 'shops')} activeOpacity={0.9} style={ps.btnBlanc} accessibilityRole="button">
            <Ionicons name="storefront-outline" size={18} color={THEME.ink} style={{ marginRight: 8 }} />
            <Text style={ps.btnBlancTxt} numberOfLines={1}>{t('cart.parcourirBoutiques', 'Parcourir les boutiques')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => allerA(navigation, 'products')} activeOpacity={0.9} style={ps.btnBlanc} accessibilityRole="button">
            <Ionicons name="pricetags-outline" size={18} color={THEME.ink} style={{ marginRight: 8 }} />
            <Text style={ps.btnBlancTxt} numberOfLines={1}>{t('listScreen.compareMyList')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
    return (
      <View style={cartStyles.screen}>
        {/* Premier enfant dans les deux rendus : l'écran Rayons reste ouvert quand le panier se remplit. */}
        {fenetreRayons}
        <SafeAreaView style={cartStyles.screen} edges={integre ? [] : ['top']}>
          {/* Dans Acheter, le segment « Panier » sert déjà de titre. */}
          {integre ? null : (
          <View style={cartStyles.header}>
            {/* Squelette : hauteur de la ligne titre + poubelle du panier rempli. */}
            <View style={!panierLu && vue === 'panier' ? { minHeight: TAILLES.icone, justifyContent: 'center' } : null}>
              <Text style={cartStyles.title}>{t('tabs.cart')}</Text>
            </View>
          </View>
          )}
          {integre && vue === 'panier' ? (
            // Dans Acheter, panier vide : rien sur le panier (« À acheter » ou l'état vide le disent déjà) ;
            // seule la cagnotte reste, si elle n'est pas vide. Mes commandes : tout en bas.
            puceCagnotte ? <View style={cartStyles.ligneEtat}>{puceCagnotte}</View> : null
          ) : (
            <View style={cartStyles.ligneLien}>{lienCommandes}</View>
          )}
          {vue === 'commandes' ? listeCommandes : null}
          {/* Liste gardée montée sous Mes commandes : « À acheter » garde son état. */}
          <View style={[cartStyles.screen, vue === 'commandes' && CACHE_VUE]}>
            <FlatList
              ref={listeRef}
              data={LISTE_VIDE}
              renderItem={null}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 40 }}
              ListHeaderComponent={enTeteVide}
              ListFooterComponent={panierLu ? piedListe : null}
            />
            {/* Dernier article retiré : le panier est vide, « Annuler » reste proposé. */}
            <BandeauAnnuler toast={articleRetire} onHide={fermerArticleRetire} bottom={16} t={t} />
          </View>
        </SafeAreaView>
        {modalesCommandes}
      </View>
    );
  }

  const unCoche = lignesCochees.length > 0;
  // « Tout sélectionner » : seulement les articles qui peuvent être commandés ici.
  const unArticleCochable = cartItems.some((it) => !blocage(it, orderMode));
  const toutSelectionner = () => setSelectedCart(Object.fromEntries(cartItems.map((it, i) => [i, !blocage(it, orderMode)])));

  // Total de la commande : articles, course et pourboire (livraison), moins
  // le code promo.
  const totalGeneral = Math.max(0, totalPrice + (orderMode === 'delivery' ? (fraisLivraison || 0) + (deliveryTip || 0) : 0) - remiseCoupon);
  // « Payer » : même enchaînement qu'avant (adresse, créneau, fiches,
  // commandes en attente, course, paiement carte, flux local), précédé du
  // minimum de commande et de l'acceptation des CGV.
  const validerCommande = async () => {
                  // En livraison, une adresse est obligatoire (sinon le livreur
                  // n'a pas de destination) : « Continuer » ouvre le formulaire
                  // pré-rempli pour compléter ce qui manque.
                  if (orderMode === 'delivery' && !selectedAddress) {
                    ouvrirFormulaireAdresse();
                    return;
                  }
                  if (!selectedSlot) {
                    setPopup({ tone: 'warning', icon: 'time-outline', title: t('cart.slotRequired'), message: t('cart.slotRequiredMsg') });
                    return;
                  }
                  // Minimum de commande non atteint : blocage doux, rien n'est créé.
                  if (sousMinimum.length) {
                    setPopup({ tone: 'info', icon: 'information-circle', title: t('commande.minimumTitre'), message: sousMinimum.map((b) => t('commande.minimumManqueBoutique', { manque: fmtPrice(b.manque), minimum: fmtPrice(b.minimum), boutique: b.shop || t('cart.otherShop') })).join('\n') });
                    return;
                  }
                  if (!cgvAcceptees) {
                    setPopup({ tone: 'warning', icon: 'document-text-outline', title: t('commande.cgvTitre'), message: t('commande.cgvRequises') });
                    return;
                  }
                  // Sans module de paiement (web, Expo Go) : aucune commande,
                  // jamais de commande confirmée sans paiement.
                  if (!StripeAvailable) {
                    setPopup({ tone: 'info', icon: 'card-outline', title: t('cart.confirmOrder'), message: t('commande.paiementDansApp') });
                    return;
                  }
                  // Frais de livraison en cours de calcul : pas de paiement sans montant.
                  if (estimationEnCours) return;
                  if (placingRef.current) return; // idempotence : ignore les taps rapides
                  placingRef.current = true;
                  setPlacing(true);
                  memoriserReception(orderMode, selectedAddressId, { on: driveActif, vehicule: driveActif ? vehicule : null });
                  let cardRes = 'local';
                  try {
                    // Sécurité : un article sans vraie fiche (productId + companyId)
                    // ne peut être ni payé ni livré ; jamais de commande « réussie »
                    // enregistrée sans paiement réel.
                    if (cartItems.filter((_, i) => selectedCart[i]).some(articleSansFiche)) {
                      // Articles sans boutique (anciens paniers, catalogue local) : décochés,
                      // le reste du panier peut être commandé.
                      setSelectedCart(prev => {
                        const n = { ...prev };
                        cartItems.forEach((it, i) => { if (n[i] && articleSansFiche(it)) delete n[i]; });
                        return n;
                      });
                      setPopup({ tone: 'error', title: t('cart.confirmOrder'), message: t('cart.itemsWithoutShop') });
                      return;
                    }
                    // Commandes déjà créées pour ce même panier : statut serveur relu.
                    // Déjà payées (app tuée après le paiement) : on finalise sans
                    // repayer ; annulées : on en recrée ; sinon on les reprend.
                    const reprise = await reprendreCourse();
                    if (reprise) { if (reprise === 'paiement') cardRes = 'started'; setPlacing(false); return; }
                    const gardees = await reprendreEnAttente();
                    if (!gardees) return;
                    // Relue juste avant : une course écartée ou annulée n'est plus en attente, même si l'écran ne l'a pas encore su.
                    let enAttente = pendingPaymentRef.current ? enAttenteValable : null;
                    if (enAttente && enAttente._delivery) {
                      let statuts = null;
                      try { statuts = await getMarketplaceOrderStatuses(); } catch (e) {}
                      const etat = etatCommandesEnAttente(enAttente.orders, statuts);
                      if (etat === 'payee') { await onCardPaySuccess(); return; }
                      if (etat === 'abandonnee') { setPendingPayment(null); enAttente = null; }
                      // Panier du compte relu avant de rouvrir le paiement. Écart : rien n'est payé, la course est
                      // refaite au prochain appui, sauf si une part est payée ou si un débit tenté peut aboutir.
                      else if (await compteConnecte()) {
                        const verif = await verifierCourse(enAttente.lignesVues || cartItems.filter((_, i) => selectedCart[i]));
                        if (!verif.ok) {
                          if (verif.cause === 'change' && !enAttente.entamee && !enAttente.orders.some((o) => o && o.tentative)) majEnAttente(null);
                          await loadCart();
                          direPanierAVerifier(verif.cause);
                          return;
                        }
                      }
                    }
                    // LIVRAISON : la course est la source unique. On la pré-crée
                    // (createDeliveryOrder → NewOrders awaiting_payment) puis on
                    // encaisse ses payable_orders via le CardPaymentModal existant.
                    // Le paiement réussi dispatche le livreur (signal backend). On
                    // n'utilise PAS maybeStartCardCheckout ici (créerait un doublon).
                    // Panier commun : commandes abandonnées rendues au panier, puis panier du
                    // compte relu et comparé à l'écran. Écart ou réseau absent : rien n'est payé.
                    let duCompte = null;
                    if (!(enAttente && enAttente._delivery) && await compteConnecte()) {
                      await libererCommandes([...gardees, ...suspensRef.current].map((o) => o.orderId));
                      await loadCart();
                      const aVerifier = cartItemsRef.current.filter((it, i) => selectedCartRef.current[i] && !gardees.some((o) => articlesDeLaBoutique([it], o).length));
                      // Ce qui part est exactement ce que la personne a vu au moment de valider.
                      const vus = cartItems.filter((_, i) => selectedCart[i]);
                      const vu = (it) => vus.some((v) => memeArticle(v, it) && (Number(v.qty) || 1) === (Number(it.qty) || 1) && Number(v.price || 0) === Number(it.price || 0));
                      const decoche = cartItemsRef.current.some((it, i) => !selectedCartRef.current[i] && vus.some((v) => memeArticle(v, it)));
                      const verif = decoche || !aVerifier.every(vu) || (orderMode === 'delivery' && vus.length !== aVerifier.length) ? { ok: false, cause: 'change' }
                        : aVerifier.length ? await verifierAvantPaiement(aVerifier) : { ok: true, articles: [] };
                      if (!verif.ok) {
                        await loadCart();
                        direPanierAVerifier(verif.cause);
                        return;
                      }
                      duCompte = verif.articles;
                    }
                    if (orderMode === 'delivery' && StripeAvailable) {
                      // Re-tap après annulation : réutilise la course déjà créée
                      // (évite une 2e commande awaiting_payment orpheline).
                      if (enAttente && enAttente._delivery) {
                        cardRes = 'started';
                        setConfirmVisible(false);
                        planifier(() => setCardModalVisible(true), 450);
                        setPlacing(false);
                        return;
                      }
                      const did = Date.now();
                      let dres = null;
                      try {
                        dres = await createDeliveryOrder(await buildDeliveryOrderArgs(did));
                      } catch (e) {
                        // 409 de stock (« Épuisé » / « Cet article vient d'être
                        // vendu. ») : message neutre, liste relue, rien n'est créé.
                        const refus = refusDeStock(e);
                        if (refus) await signalerRefusDeStock(refus);
                        else if (estRefusSurPlaceSeul(e)) setPopup({ tone: 'info', title: t('cart.confirmOrder'), message: t('cart.onsiteOnly') });
                        else setPopup({ tone: 'error', title: t('cart.confirmOrder'), message: t('cart.orderCreateFailed', 'Impossible de créer la commande. Réessayez.') });
                        placingRef.current = false; setPlacing(false); return;
                      }
                      // Quantités ramenées au stock / articles épuisés (clés
                      // absentes des anciennes réponses : rien ne change).
                      const ecartsCourse = ecartsDeStock(dres);
                      const payable = (dres && dres.payable_orders) || [];
                      if (payable.length) {
                        const sel = cartItems.filter((_, i) => selectedCart[i]);
                        const { commandes: selCommandee, lignes: lignesCourse } = appliquerEcarts(sel, ecartsCourse);
                        const grand = selCommandee.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0);
                        setPendingPayment({
                          orders: payable.map(o => ({ orderId: o.order_id, shopName: o.shop || '', ...(o.amount != null && o.amount !== '' && Number.isFinite(Number(o.amount)) ? { montant: Number(o.amount) } : {}) })),
                          totalLabel: fmtPrice(Math.max(0, grand - (coupon && selCommandee.some((it) => String(it.companyId) === String(coupon.companyId)) ? remiseCoupon : 0))), _delivery: true, orderId: did,
                          ecarts: ecartsCourse, notices: lignesStock(lignesCourse),
                          sig: signaturePanier(sel, modeSignature), reception,
                          // De quoi inscrire cette course si le panier change avant la fin du paiement.
                          course: {
                            articles: sel, frais: fraisLivraison || 0, tip: deliveryTip || 0, creneau: selectedSlot || '',
                            remise: coupon && selCommandee.some((it) => String(it.companyId) === String(coupon.companyId)) ? remiseCoupon : 0,
                            remiseDe: coupon ? coupon.companyId : null,
                            jour: deliveryDays[selectedDateIndex] ? ((deliveryDays[selectedDateIndex].dayName || deliveryDays[selectedDateIndex].label) + ' ' + deliveryDays[selectedDateIndex].sub) : '',
                            adresse: deliveryAddress, adresseId: selectedAddressId,
                          },
                          // Lignes du panier du compte à retirer une fois la course payée, jamais avant.
                          ...(duCompte ? { lignesVues: lignesVues(duCompte), lignesServeur: appliquerEcarts(duCompte, ecartsCourse).commandes.map((it) => ({ cartId: it.cartId, productId: it.productId, companyId: it.companyId, qty: Number(it.qty) || 1 })) } : {}),
                        });
                        cardRes = 'started';
                        setConfirmVisible(false);
                        planifier(() => setCardModalVisible(true), 450);
                        setPlacing(false);
                        return; // le modal de paiement prend le relais
                      }
                      // Aucune commande pro à payer (items sans vraie fiche boutique)
                      // → flux LOCAL avec ce même orderId (course déjà créée, idempotent).
                      const okd = await placeOrder([], { orderId: did, ecarts: ecartsCourse });
                      if (okd) { setConfirmVisible(false); setOrderVisible(true); }
                      else if (okd !== false) { setPopup({ tone: 'info', title: t('cart.emptyCart'), message: t('favorites.addFromBuy') }); }
                      return;
                    }
                    // Option A : tente le paiement carte réel (crée la commande
                    // Marketplace + ouvre le modal). 'local' → flux local inchangé ;
                    // 'error' → déjà alerté, on ne crée PAS de commande locale conflictuelle.
                    cardRes = await maybeStartCardCheckout(gardees, duCompte);
                    if (cardRes === 'started') {
                      // Ferme la feuille "Confirmer" AVANT d'ouvrir le modal de paiement
                      // (iOS ne présente pas 2 Modals en même temps → sinon écran bloqué).
                      setConfirmVisible(false);
                      planifier(() => setCardModalVisible(true), 450);
                      setPlacing(false);
                      return; // le modal de paiement prend le relais
                    }
                    if (cardRes === 'error') return;
                    const ok = await placeOrder();
                    if (ok) { setConfirmVisible(false); setOrderVisible(true); }
                    else if (ok !== false) { setPopup({ tone: 'info', title: t('cart.emptyCart'), message: t('favorites.addFromBuy') }); }
                  } finally { if (cardRes !== 'started') { placingRef.current = false; setPlacing(false); } }
                };

  return (
    <View style={cartStyles.screen}>
    {fenetreRayons}
    <SafeAreaView style={cartStyles.screen} edges={integre ? [] : ['top']}>
      {/* Header avec titre + poubelle */}
      <View style={cartStyles.header}>
        {/* Dans Acheter : une ligne « Votre panier », articles, total (et créneau), cagnotte, poubelle (Mes commandes : en bas). */}
        {integre && vue === 'panier' ? (
          <View style={hs.haut}>
            <View style={hs.hautCorps}>
              <Text style={hs.hautTitre} numberOfLines={1} accessibilityRole="header">{t('profile.unsavedCart', 'Votre panier')}</Text>
              <Text style={hs.hautSous} numberOfLines={1}
                accessibilityLabel={`${t('achats.dansLePanier', 'Dans le panier')} (${nbArticlesPanier}) · ${sousTitrePanier}`}>{sousTitrePanier}</Text>
            </View>
            {puceCagnotte ? <View>{puceCagnotte}</View> : null}
            <TouchableOpacity onPress={clearCart} activeOpacity={0.8} style={hs.hautPoubelle} accessibilityRole="button" accessibilityLabel={t('cart.clearCart')}>
              <Ionicons name="trash-outline" size={19} color={THEME.muted} />
            </TouchableOpacity>
          </View>
        ) : (
        <View style={cartStyles.headerRow}>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            {integre ? lienCommandes : <Text style={cartStyles.title}>{t('tabs.cart')}</Text>}
          </View>
          {vue === 'panier' ? (
          <TouchableOpacity onPress={clearCart} activeOpacity={0.8} style={cartStyles.clearBtn} accessibilityRole="button" accessibilityLabel={t('cart.clearCart')}>
            <Ionicons name="trash-outline" size={19} color={THEME.danger} />
          </TouchableOpacity>
          ) : null}
        </View>
        )}
      </View>
      {integre ? null : <View style={cartStyles.ligneLien}>{lienCommandes}</View>}
      {vue === 'commandes' ? listeCommandes : null}
      {/* Liste gardée montée sous Mes commandes : « À acheter » garde son état. */}
      <View style={[cartStyles.screen, vue === 'commandes' && CACHE_VUE]}>
      <FlatList
        ref={listeRef}
        data={groupedCart}
        extraData={selectedCart}
        initialNumToRender={6}
        windowSize={5}
        keyExtractor={(item, i) => item.shop + i}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 4, paddingBottom: unCoche ? hauteurBas + 32 : unArticleCochable ? 128 : 32 }}
        ListFooterComponent={piedListe}
        renderItem={({ item: group }) => {
          // État lu par le lecteur d'écran : sur les seuls articles cochables, comme toggleShopSelection.
          const cochables = group.items.filter(it => !blocage(it, orderMode));
          const toutCoche = cochables.length > 0 && cochables.every(it => selectedCart[it._originalIndex]);
          const someSelected = group.items.some(it => selectedCart[it._originalIndex]);
          // En-tête : ce qui est coché dans cette boutique (tout, si rien n'est coché).
          const comptes = someSelected ? group.items.filter(it => selectedCart[it._originalIndex]) : group.items;
          return (
          <View style={cartStyles.card}>
            {/* Shop header - shown once */}
            <TouchableOpacity activeOpacity={0.7} onPress={() => toggleShopSelection(group)}
              accessibilityRole="checkbox" accessibilityState={{ checked: toutCoche ? true : someSelected ? 'mixed' : false, disabled: cochables.length === 0 }}
              style={cartStyles.shopHead}>
              <TouchableOpacity accessible={false} onPress={() => toggleShopSelection(group)} activeOpacity={0.7} hitSlop={{top:8,bottom:8,left:8,right:8}}>
                <View style={[cartStyles.check, someSelected && cartStyles.checkOn, group.items.every(it => blocage(it, orderMode)) && ps.caseInactive]}>
                  {someSelected ? <Ionicons name="checkmark-sharp" size={17} color={MARCHE.blanc} /> : null}
                </View>
              </TouchableOpacity>
              <View style={cartStyles.shopIcon}>
                <Ionicons name="storefront" size={18} color={THEME.brand} />
              </View>
              <View style={{flex:1}}>
                <Text style={cartStyles.shopName} numberOfLines={2}>{group.shop}</Text>
                <Text style={cartStyles.shopMeta}>
                  {t('counts.items', { count: comptes.reduce((s, it) => s + Number(it.qty || 1), 0) })}
                </Text>
              </View>
              {/* Total de la boutique, aligné sur les prix ; un seul article : son prix suffit. */}
              {group.items.length > 1 ? (
                <Text style={cartStyles.shopTotal} numberOfLines={1}>{fmtPrice(comptes.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0))}</Text>
              ) : null}
            </TouchableOpacity>

            {/* Products in this shop */}
            {group.items.map((item, pi) => {
              const idx = item._originalIndex;
              const motif = blocage(item, orderMode);
              return (
                <LigneProduit
                  key={idx}
                  item={item}
                  coche={!!selectedCart[idx]}
                  motif={motif ? t(...texteBlocage(motif)) : ''}
                  onCocher={() => setSelectedCart(prev => ({...prev, [idx]: !prev[idx]}))}
                  onQuantite={(d) => actionsLignesRef.current.updateQty(idx, d)}
                  onRetirer={() => actionsLignesRef.current.removeFromCart(idx)}
                  onChanger={item.companyId != null ? () => actionsLignesRef.current.changerArticle(idx) : undefined}
                  fmtPrice={fmtPrice}
                  t={t}
                  separateur={pi < group.items.length - 1}
                />
              );
            })}

            {/* Bouton ajouter produit */}
            {group.shop !== '__other__' && <TouchableOpacity
              onPress={() => ouvrirFicheBoutique(group)}
              activeOpacity={0.85}
              style={cartStyles.addMoreBtn}
            >
              {boutiqueEnOuverture === group.shop
                ? <ActivityIndicator size="small" color={THEME.brandDark} />
                : <Ionicons name="add" size={20} color={THEME.brandDark} />}
              <Text style={cartStyles.addMoreTxt} numberOfLines={1}>{t('productsScreen.addProduct', 'Ajouter un produit')}</Text>
            </TouchableOpacity>}

            {(() => {
              // Minimum de commande de la boutique (si elle en a un).
              const fiche = group.items.find(it => it.companyId != null);
              const info = fiche ? infosBoutiques[String(fiche.companyId)] : null;
              const sousTotal = group.items.filter(it => selectedCart[it._originalIndex]).reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0);
              return info && sousTotal > 0 ? <BandeauMinimum etat={etatMinimum(info.minimum, sousTotal)} fmtPrice={fmtPrice} t={t} /> : null;
            })()}
          </View>
          );
        }}
      />
      {unCoche ? (
        <BasPanier mode={modeAffiche} onMode={changerMode} boutiques={boutiquesCommande} driveDispo={driveDispo}
          nbArticles={lignesCochees.reduce((s, it) => s + Number(it.qty || 1), 0)} sousTotal={totalPrice}
          frais={fraisLivraison} libelleFrais={libelleFraisInconnus} pourboire={deliveryTip} remise={remiseCoupon}
          total={totalGeneral} onFinaliser={finaliserCommande} onHauteur={setHauteurBas} fmtPrice={fmtPrice} />
      ) : unArticleCochable ? (
      <View style={cartStyles.bottomWrap}>
        {/* Rien de coché (articles venus de Pearl Streets, ou tout décoché) : le même bouton coche tout. */}
        <TouchableOpacity activeOpacity={0.9} onPress={toutSelectionner} style={[cartStyles.cta, hs.cta, { marginTop: 0 }]} accessibilityRole="button">
          <Text style={[cartStyles.ctaTxt, hs.ctaTxt]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t('listScreen.selectAll')}</Text>
        </TouchableOpacity>
      </View>
      ) : null}
      <BandeauAnnuler toast={articleRetire} onHide={fermerArticleRetire} t={t}
        bottom={unCoche ? hauteurBas + 20 : unArticleCochable ? 112 : 16} />
      </View>

      <FeuilleComparaison offre={offreAffichee} mode={modeAffiche} onFermer={() => setOffreOuverte(null)} onPrendre={choisirOffre} fmtPrice={fmtPrice} />

      {/* « Et avec ceci ? » avant la feuille de commande */}
      <FeuilleEtAvecCeci
        visible={etAvecCeciVisible}
        suggestions={suggestions}
        onAjouter={ajouterSuggestion}
        onFermer={() => setEtAvecCeciVisible(false)}
        onFinaliser={() => { setEtAvecCeciVisible(false); planifier(ouvrirConfirm, 450); }}
        totalLabel={fmtPrice(totalPrice)}
        fmtPrice={fmtPrice}
        t={t}
      />

      {/* Modal de confirmation de commande */}
      <Modal onRequestClose={() => setConfirmVisible(false)} visible={confirmVisible} animationType="slide" transparent={true}>
        <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={cartStyles.sheetBackdrop}>
          <Animated.View style={[cartStyles.sheet, { maxHeight: '92%', paddingBottom: 0 }, glisserConfirm.style]}>
            {/* Header */}
            <ZoneFermer glisser={glisserConfirm} label={t('profile.close', 'Fermer')} poigneeStyle={cartStyles.sheetGrabber} style={cartStyles.sheetZoneFermer} />
            <View style={cartStyles.sheetHeader}>
              {etape === 'recap' ? (
                <TouchableOpacity onPress={() => setEtape('livraison')} activeOpacity={0.8} style={[cartStyles.closeBtn, { marginRight: 12 }]}
                  accessibilityRole="button" accessibilityLabel={t('profile.back', 'Retour')}>
                  <Ionicons name="chevron-back" size={20} color={THEME.ink} />
                </TouchableOpacity>
              ) : null}
              <Text style={[cartStyles.sheetTitle, { flex: 1 }]}>{etape === 'recap' ? t('commande.recapitulatif') : t('commande.livraison')}</Text>
              <TouchableOpacity onPress={() => setConfirmVisible(false)} activeOpacity={0.8} style={cartStyles.closeBtn}
                accessibilityRole="button" accessibilityLabel={t('profile.close', 'Fermer')}>
                <Ionicons name="close" size={20} color={THEME.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{paddingHorizontal:TAILLES.marge}} contentContainerStyle={{paddingBottom:16}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {etape === 'livraison' ? (<>
              {/* Mode de livraison : deux grands choix ronds */}
              <ModeLivraison mode={orderMode} onMode={changerMode} boutiques={boutiquesCommande} driveDispo={driveDispo} drive={driveActif}
                fraisLivraison={fraisLivraison} delaiMinutes={estimation ? estimation.minutes : null} fmtPrice={fmtPrice} t={t} />

              {/* Adresse de livraison ou lieux de retrait */}
              {orderMode === 'collect' ? <CarteRetrait boutiques={boutiquesCommande} t={t} /> : null}
              {driveActif ? <FormulaireDrive valeurs={vehicule} onChange={setVehicule} t={t} /> : null}
              {orderMode === 'delivery' && <View style={cartStyles.addrCard}>
                <View style={cartStyles.addrHeadRow}>
                  <View style={cartStyles.addrHeadLeft}>
                    <Ionicons name="location" size={18} color={THEME.brand} />
                    <Text style={cartStyles.addrTitle}>{t('cart.deliveryAddress')}</Text>
                  </View>
                  <TouchableOpacity onPress={ouvrirChoixAdresse} accessibilityRole="button" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Text style={cartStyles.addrEditTxt}>{selectedAddress ? t('cart.edit') : t('profile.addrAdd', 'Add New Address')}</Text>
                  </TouchableOpacity>
                </View>
                {selectedAddress ? (
                  <View style={cartStyles.addrDisplay}>
                    <View style={cartStyles.addrDisplayRow}>
                      <Ionicons name="home-outline" size={14} color={THEME.muted} />
                      <Text style={cartStyles.addrDisplayTxt}>{deliveryAddress}</Text>
                    </View>
                    {recipient ? (
                      <View style={[cartStyles.addrDisplayRow, { marginTop: 4 }]}>
                        <Ionicons name="person-outline" size={14} color={THEME.faint} />
                        <Text style={cartStyles.addrDisplaySub}>{recipient}</Text>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <TouchableOpacity onPress={ouvrirChoixAdresse} activeOpacity={0.7} style={cartStyles.addrDisplay}>
                    <View style={cartStyles.addrDisplayRow}>
                      <Ionicons name="alert-circle-outline" size={14} color={THEME.faint} />
                      <TexteEquilibre style={cartStyles.addrDisplaySub}>{t('profile.addrEmpty', 'No saved address yet')}</TexteEquilibre>
                    </View>
                  </TouchableOpacity>
                )}
              </View>}

              {orderMode === 'delivery' && selectedAddress ? (
                <View style={ps.section}>
                  <Text style={[ps.sectionTitre, { fontSize: 16 }]}>{t('commande.accesDomicile')}</Text>
                  <InstructionsLivraison valeurs={instructions} onChange={(v) => changerInstructions(v)} t={t} />
                </View>
              ) : null}

              {/* Créneau : jours en puces, créneaux en liste avec prix */}
              <Creneaux
                titre={orderMode === 'delivery' ? t('cart.deliverySlot') : t('commande.creneauRetrait')}
                jours={joursLongs}
                jourIndex={selectedDateIndex}
                onJour={(i) => { jourAutoRef.current = true; setSelectedDateIndex(i); setSelectedSlot(null); }}
                creneaux={creneauxAffiches}
                creneau={selectedSlot}
                onCreneau={setSelectedSlot}
                prixLabel={fraisInconnus ? (estimationEnCours ? t('commande.calculEnCours') : '') : fmtPrice(fraisLivraison)}
                gratuit={orderMode === 'collect'}
                chargement={creneauxApi.chargement}
                mention={sourceCreneaux === 'repli' ? t('commande.horairesIndicatifs') : ''}
                messageVide={sourceCreneaux === 'vide' ? t('commande.aucunCreneauCommun') : ''}
                t={t}
              />
              </>) : (<>
              {/* Récapitulatif */}
              <LigneInfo
                icone={orderMode === 'delivery' ? 'location-outline' : 'storefront-outline'}
                titre={orderMode === 'delivery' ? t('cart.deliveryAddress') : t('commande.retraitMagasin')}
                texte={orderMode === 'delivery' ? deliveryAddress : boutiquesCommande.map((b) => b.adresse ? `${b.nom}, ${b.adresse}` : b.nom).join('\n')}
                sous={orderMode === 'delivery' ? [recipient, instructionsCourse].filter(Boolean).join('\n') : t('cart.presentAtDesk')}
                onChanger={() => setEtape('livraison')}
                t={t}
              />
              <LigneInfo
                icone="time-outline"
                titre={orderMode === 'delivery' ? t('cart.deliverySlot') : t('commande.creneauRetrait')}
                texte={selectedSlot ? `${joursLongs[selectedDateIndex] ? joursLongs[selectedDateIndex].long : ''} · ${selectedSlot}` : t('cart.slotRequired')}
                onChanger={() => setEtape('livraison')}
                t={t}
              />

              <Text style={ps.titreEtape}>{t('commande.mesArticles')}</Text>
              {/* Résumé par magasin */}
              {(() => {
                const selected = cartItems.map((it, idx) => ({...it, _origIdx: idx})).filter((_, i) => selectedCart[i]);
                const grouped = {};
                selected.forEach(it => {
                  const shop = it.shop || '__other__';
                  if (!grouped[shop]) grouped[shop] = [];
                  grouped[shop].push(it);
                });
                return Object.entries(grouped).map(([shop, items], si) => (
                  <View key={si} style={cartStyles.shopBlock}>
                    <View style={cartStyles.shopBlockHead}>
                      <Ionicons name="storefront" size={16} color={THEME.brand} />
                      <Text style={cartStyles.shopBlockName}>{shop === '__other__' ? t('cart.otherShop') : shop}</Text>
                    </View>
                    {items.map((it, i) => (
                      <View key={i} style={[cartStyles.miniRow, i < items.length - 1 && cartStyles.productDivider]}>
                        <VignetteProduit uri={it.image} name={it.name || it.title} size={40} />
                        <View style={{flex:1, marginLeft:12}}>
                          <Text style={cartStyles.miniName}>{t('productNames.' + (it.name || it.title), { defaultValue: it.name || it.title })}</Text>
                          <Text style={cartStyles.miniPrice}>{fmtPrice(Number(it.price||0) * Number(it.qty||1))}</Text>
                          {prixMisAJour.some((c) => memeArticle(c, it)) ? (
                            <Text style={cartStyles.prixMisAJour}>{t('achats.prixMisAJour')}</Text>
                          ) : null}
                        </View>
                        <View style={cartStyles.miniStepper}>
                          <RepeatButton
                            onPress={() => {
                              if ((it.qty || 1) <= 1) {
                                const newSelected = {...selectedCart};
                                delete newSelected[it._origIdx];
                                setSelectedCart(newSelected);
                                const remaining = Object.keys(newSelected).filter(k => newSelected[k]).length;
                                if (remaining === 0) setConfirmVisible(false);
                              } else {
                                updateQty(it._origIdx, -1);
                              }
                            }}
                            onLongAction={() => {
                              updateQty(it._origIdx, -1);
                            }}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={(it.qty || 1) <= 1 ? cartStyles.miniStepBtnDel : cartStyles.miniStepBtn}
                          >
                            <Ionicons name={(it.qty || 1) <= 1 ? "trash-outline" : "remove"} size={14} color={(it.qty || 1) <= 1 ? THEME.danger : THEME.ink} />
                          </RepeatButton>
                          <Text style={cartStyles.miniStepQty}>{it.qty || 1}</Text>
                          <RepeatButton
                            onPress={() => {
                              updateQty(it._origIdx, 1);
                            }}
                            onLongAction={() => {
                              updateQty(it._origIdx, 1);
                            }}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={cartStyles.miniStepBtn}
                          >
                            <Ionicons name="add" size={14} color={THEME.ink} />
                          </RepeatButton>
                        </View>
                      </View>
                    ))}
                    {/* Bouton ajouter produits */}
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => {
                        // Vraie fiche de la boutique, une fois la feuille fermée (iOS n'empile pas deux Modals).
                        if (typeof onOuvrirBoutique === 'function' && shop !== '__other__') {
                          setConfirmVisible(false);
                          planifier(() => ouvrirFicheBoutique({ shop, items }), 450);
                          return;
                        }
                        setAddProductSearch('');
                        setCartItems(prev => prev.map(it => ({...it, _addQty: 0})));
                        setAddProductShop(shop);
                      }}
                      style={cartStyles.blockAddBtn}
                    >
                      <Ionicons name="add-circle-outline" size={16} color={THEME.ink} />
                      <Text style={cartStyles.blockAddTxt} numberOfLines={1}>{t('cart.addProducts')}</Text>
                    </TouchableOpacity>
                    <View style={cartStyles.blockSubtotal}>
                      <Text style={cartStyles.blockSubLabel}>{t('cart.subtotal')} {shop === '__other__' ? t('cart.otherShop') : shop}</Text>
                      <Text style={cartStyles.blockSubVal}>{fmtPrice(items.reduce((s,it) => s + Number(it.price||0) * Number(it.qty||1), 0))}</Text>
                    </View>
                  </View>
                ));
              })()}


              {/* Minimum de commande par boutique */}
              {sousMinimum.map((b) => (
                <BandeauMinimum key={b.cle} etat={b} boutique={b.shop || t('cart.otherShop')} fmtPrice={fmtPrice} t={t} />
              ))}

              {/* Pourboire livreur (livraison) */}
              {orderMode === 'delivery' ? <View style={ps.section}>
                {orderMode === 'delivery' ? (
                  <View style={{ marginBottom: 2 }}>
                    <Text style={cartStyles.totalLabel}>{t('cart.tip', 'Pourboire livreur')}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                      {[0, 1, 2, 3].map(v => (
                        <TouchableOpacity key={v} activeOpacity={0.85} onPress={() => setDeliveryTip(v)}
                          style={{ paddingHorizontal: 16, height: 36, borderRadius: RAYON.puce, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
                            borderColor: deliveryTip === v ? MARCHE.terra : THEME.border,
                            backgroundColor: deliveryTip === v ? MARCHE.noir : THEME.card }}>
                          <Text style={{ ...TYPO.boutonPetit, color: deliveryTip === v ? MARCHE.blanc : THEME.ink }} numberOfLines={1}>
                            {v === 0 ? t('cart.noTip', 'Aucun') : fmtPrice(v)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View> : null}

              {/* Code promo : retrait (order/create) et livraison (course), paiement par carte */}
              {paiementParCarte ? (
                <CodePromo
                  applique={coupon}
                  verification={couponVerif}
                  erreur={couponErreur}
                  onAppliquer={appliquerCode}
                  onRetirer={() => { setCoupon(null); setCouponErreur(''); }}
                  codesDispo={codesDispo}
                  onVoirCodes={voirCodes}
                  chargementCodes={chargementCodes}
                  fmtPrice={fmtPrice}
                  t={t}
                />
              ) : null}

              {/* Frais (dépliable) et total */}
              <DetailFrais
                nbArticles={compterArticles(cartItems.filter((_, i) => selectedCart[i]))}
                lignes={[
                  { cle: 'st', label: t('cart.subtotal'), valeur: fmtPrice(totalPrice) },
                  { cle: 'fr', label: orderMode === 'delivery' ? t('cart.deliveryFee') : t('cart.collectFee'), valeur: orderMode === 'delivery' ? (fraisInconnus ? libelleFraisInconnus : fmtPrice(fraisLivraison)) : t('cart.free') },
                  ...(orderMode === 'delivery' && deliveryTip > 0 ? [{ cle: 'tip', label: t('cart.tip', 'Pourboire livreur'), valeur: fmtPrice(deliveryTip) }] : []),
                  ...(remiseCoupon > 0 ? [{ cle: 'promo', label: t('commande.codePromo'), valeur: '-' + fmtPrice(remiseCoupon), remise: true }] : []),
                ]}
                total={fraisInconnus ? libelleFraisInconnus : fmtPrice(totalGeneral)}
                mentionPaiement={paiementParCarte ? t('cart.byCard', 'Par carte') : orderMode === 'collect' ? t('cart.payAtPickup', 'À payer au retrait') : t('cart.payAtDelivery', 'À payer à la livraison')}
                mentionEuros={paiementParCarte && !fraisInconnus && prixConvertis(currency)
                  ? t('commande.debiteEnEuros', { montant: formatEuros(totalGeneral, i18n.language), defaultValue: 'Montants convertis à titre indicatif. Le paiement est débité en euros : {{montant}}' })
                  : null}
                t={t}
              />

              <VendeursRetractation boutiques={boutiquesCommande.filter((b) => String(b.cle).startsWith('c'))} t={t} />

              <CaseCGV cochee={cgvAcceptees} onBasculer={basculerCgv} t={t} />
              <BesoinAide t={t} />
              </>)}
            </ScrollView>

            {/* Bouton fixe du bas (au-dessus de la barre système) */}
            {etape === 'livraison' ? (
              <BoutonBasFixe
                libelle={orderMode === 'delivery' && !selectedAddress ? t('auth.continue', 'Continuer') : t('commande.continuerVersRecap')}
                onPress={() => {
                  if (orderMode === 'delivery' && !selectedAddress) { ouvrirFormulaireAdresse(); return; }
                  if (driveActif && !driveComplet(vehicule)) {
                    setPopup({ tone: 'warning', icon: 'car-outline', title: t('drive.vehiculeTitre'), message: t('drive.vehiculeRequis') });
                    return;
                  }
                  if (!selectedSlot) {
                    setPopup({ tone: 'warning', icon: 'time-outline', title: t('cart.slotRequired'), message: t('cart.slotRequiredMsg') });
                    return;
                  }
                  setEtape('recap');
                }}
              />
            ) : (
              <BoutonBasFixe
                libelle={!StripeAvailable ? t('commande.paiementDansApp')
                  : estimationEnCours ? t('commande.calculEnCours')
                  : fraisInconnus ? t('achats.recalculerFrais')
                  : (paiementParCarte ? t('commande.payerTotal', { total: fmtPrice(totalGeneral) }) : t('commande.confirmerTotal', { total: fmtPrice(totalGeneral) }))}
                chargement={placing}
                inactif={!proposerRecalcul && (sousMinimum.length > 0 || !cgvAcceptees || !StripeAvailable || estimationEnCours)}
                onPress={proposerRecalcul ? recalculerFrais : validerCommande}
              />
            )}
          </Animated.View>
          {/* Popup ajouter produits - overlay dans la modal */}
          {!!addProductShop && (
            <View style={cartStyles.sheetBackdrop}>
              <Animated.View style={[cartStyles.sheet, { maxHeight: '74%', paddingBottom: basFeuille(36) }, glisserAjoutProduits.style]}>
                <ZoneFermer glisser={glisserAjoutProduits} label={t('profile.close', 'Fermer')} poigneeStyle={cartStyles.sheetGrabber} style={cartStyles.sheetZoneFermer} />
                <View style={cartStyles.sheetHeader}>
                  <View style={cartStyles.sheetTitleRow}>
                    <Ionicons name="storefront" size={18} color={THEME.brand} />
                    <Text style={[cartStyles.sheetTitle, { fontSize: 18, marginLeft: 8 }]} numberOfLines={1}>{addProductShop}</Text>
                  </View>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={() => setAddProductShop(null)} activeOpacity={0.8} style={cartStyles.closeBtn}>
                    <Ionicons name="close" size={20} color={THEME.muted} />
                  </TouchableOpacity>
                </View>
                {/* Barre de recherche */}
                <View style={{paddingHorizontal:20, marginBottom:12}}>
                  <View style={cartStyles.searchWrap}>
                    <Ionicons name="search-outline" size={18} color={THEME.faint} />
                    <TextInput
                      value={addProductSearch}
                      onChangeText={setAddProductSearch}
                      placeholder={t('shops.searchProductPlaceholder', 'Rechercher un produit...')}
                      placeholderTextColor={THEME.faint}
                      style={cartStyles.searchInput}
                    />
                    {addProductSearch.length > 0 && (
                      <TouchableOpacity onPress={() => setAddProductSearch('')}>
                        <Ionicons name="close-circle" size={18} color={THEME.faint} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
                <FlatList
                  data={cartItems.map((it, idx) => ({...it, _idx: idx})).filter(it => (it.shop || '__other__') === addProductShop && !blocage(it, orderMode) && (!addProductSearch || (it.name || it.title || '').toLowerCase().includes(addProductSearch.toLowerCase())))}
                  keyExtractor={(it, i) => String(i)}
                  style={{paddingHorizontal:20}}
                  showsVerticalScrollIndicator={false}
                  renderItem={({item}) => {
                    const qty = item._addQty || 0;
                    const isAdded = qty > 0;
                    return (
                    <View style={[cartStyles.pickerRow, isAdded && cartStyles.pickerRowOn]}>
                      <ProductThumb name={item.name || item.title} size={40} />
                      <View style={cartStyles.pickerBody}>
                        <Text style={cartStyles.pickerName}>{t('productNames.' + (item.name || item.title), { defaultValue: item.name || item.title })}</Text>
                        <View style={cartStyles.pickerPriceRow}>
                          <Text style={cartStyles.pickerPrice}>{fmtPrice(Number(item.price||0))}</Text>
                        </View>
                      </View>
                      {qty === 0 ? (
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => {
                            const updated = [...cartItems];
                            updated[item._idx] = {...updated[item._idx], _addQty: 1};
                            setCartItems(updated);
                          }}
                          style={cartStyles.pickerAddBtn}
                        >
                          <Ionicons name="add" size={20} color={MARCHE.ink} />
                        </TouchableOpacity>
                      ) : (
                        <View style={cartStyles.pickerStepper}>
                          <RepeatButton
                            onPress={() => {
                              setCartItems(prev => { const u = [...prev]; u[item._idx] = {...u[item._idx], _addQty: Math.max(0, (u[item._idx]._addQty || 0) - 1)}; return u; });
                            }}
                            onLongAction={() => {
                              setCartItems(prev => { const u = [...prev]; u[item._idx] = {...u[item._idx], _addQty: Math.max(0, (u[item._idx]._addQty || 0) - 1)}; return u; });
                            }}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={cartStyles.pickerStepBtn}
                          >
                            <Ionicons name="remove" size={16} color={THEME.ink} />
                          </RepeatButton>
                          <Text style={cartStyles.pickerStepQty}>{qty}</Text>
                          <RepeatButton
                            onPress={() => {
                              setCartItems(prev => { const u = [...prev]; u[item._idx] = {...u[item._idx], _addQty: (u[item._idx]._addQty || 0) + 1}; return u; });
                            }}
                            onLongAction={() => {
                              setCartItems(prev => { const u = [...prev]; u[item._idx] = {...u[item._idx], _addQty: (u[item._idx]._addQty || 0) + 1}; return u; });
                            }}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={cartStyles.pickerStepBtn}
                          >
                            <Ionicons name="add" size={16} color={THEME.ink} />
                          </RepeatButton>
                        </View>
                      )}
                    </View>
                    );
                  }}
                  ListEmptyComponent={
                    <View style={cartStyles.pickerEmpty}>
                      <TexteEquilibre style={cartStyles.pickerEmptyTxt}>{t('cart.noProductsInShop')}</TexteEquilibre>
                    </View>
                  }
                />
                {/* Résumé produits ajoutés */}
                {(() => {
                  const added = cartItems.filter(it => (it.shop || '__other__') === addProductShop && (it._addQty || 0) > 0);
                  if (added.length === 0) return null;
                  return (
                    <View style={cartStyles.addedSummary}>
                      <Text style={cartStyles.addedSummaryTitle}>{t('counts.productsSelected', { count: added.length })}</Text>
                      {added.map((it, i) => (
                        <Text key={i} style={cartStyles.addedSummaryLine}>• {it.name || it.title} x{it._addQty}</Text>
                      ))}
                    </View>
                  );
                })()}
                {/* Bouton Ajouter en bas */}
                <View style={{paddingHorizontal:20, paddingTop:12}}>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() => {
                      // Mettre à jour les quantités et sélectionner les produits avec _addQty > 0
                      const ajoutes = cartItems.filter((it) => (it.shop || '__other__') === addProductShop && it._addQty > 0);
                      setAddProductShop(null);
                      if (!ajoutes.length) return;
                      modifierPanier((base) => ajoutes.reduce((panier, it) => changerQuantite(panier, it, it._addQty), base), {
                        cocher: (sel, panier) => {
                          const next = { ...sel };
                          panier.forEach((it, i) => { if (ajoutes.some((a) => memeArticle(a, it))) next[i] = true; });
                          return next;
                        },
                      }).catch(() => {});
                    }}
                    style={cartStyles.primaryBtn}
                  >
                    <Ionicons name="checkmark-circle" size={18} color={MARCHE.blanc} />
                    <Text style={cartStyles.primaryBtnTxt} numberOfLines={1}>{t('cart.addToOrder')}</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            </View>
          )}
          {/* Popup intégrée (design app) — overlay DANS le Modal confirm.
              iOS n'empile pas 2 Modals : on rend un overlay absolu, pas un 2e Modal. */}
          {popup && (() => {
            const TONES = {
              error:   { c: THEME.danger, s: THEME.dangerSoft, i: 'alert-circle' },
              warning: { c: THEME.warn, s: THEME.warnSoft,        i: 'time' },
              info:    { c: THEME.brand,  s: THEME.brandSoft,  i: 'information-circle' },
            };
            const tn = TONES[popup.tone] || TONES.info;
            return (
              <View style={{ ...StyleSheet.absoluteFillObject, backgroundColor: MARCHE.voile, alignItems: 'center', justifyContent: 'center', padding: 28, zIndex: 60, elevation: 60 }}>
                <TouchableOpacity activeOpacity={1} style={StyleSheet.absoluteFill} onPress={() => setPopup(null)} />
                <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{ width: '100%', maxWidth: 340, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, borderRadius: RAYON.carte, paddingTop: 24, paddingHorizontal: 24, paddingBottom: 16, alignItems: 'center', shadowColor: MARCHE.nuit, shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8 }}>
                  <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: tn.s, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                    <Ionicons name={popup.icon || tn.i} size={32} color={tn.c} />
                  </View>
                  <TexteEquilibre style={{ fontSize: 20, fontWeight: '700', color: THEME.ink, textAlign: 'center', marginBottom: 6 }}>{popup.title}</TexteEquilibre>
                  {!!popup.message && <TexteEquilibre style={{ fontSize: 15, lineHeight: 21, color: THEME.muted, textAlign: 'center', marginBottom: 20 }}>{popup.message}</TexteEquilibre>}
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setPopup(null)} style={{ alignSelf: 'stretch', backgroundColor: MARCHE.noir, borderRadius: RAYON.bouton, height: TAILLES.bouton, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: MARCHE.blanc, ...TYPO.bouton }} numberOfLines={1}>{t('common.ok', 'OK')}</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              </View>
            );
          })()}
        </View>
        </KeyboardAvoidingView>
      </Modal>



      {/* Paiement carte (Option A) — monté uniquement en build natif (StripeAvailable) */}
      {cardModalVisible && pendingPayment ? (
        <CardPaymentModal
          visible={cardModalVisible}
          orders={pendingPayment.orders}
          totalLabel={pendingPayment.totalLabel}
          montantExact={Array.isArray(pendingPayment.orders) && pendingPayment.orders.length && pendingPayment.orders.every((o) => o && Number.isFinite(o.montant))
            ? fmtPrice(pendingPayment.orders.reduce((s2, o) => s2 + o.montant, 0)) : null}
          notices={pendingPayment.notices}
          t={t}
          onSuccess={onCardPaySuccess}
          onOrderPaid={onOrderPaid}
          onTentative={marquerTentative}
          onCancel={onCardPayCancel}
        />
      ) : null}

      {/* Formulaire « Continuer » : compléter l'adresse de livraison manquante */}
      <Modal visible={addrFormVisible} animationType="none" transparent={true} onRequestClose={() => setAddrFormVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={cartStyles.sheetBackdrop}>
          <Animated.View style={[cartStyles.sheet, { maxHeight: '88%', paddingBottom: basFeuille(32) }, glisserFormAdresse.style]}>
            <ZoneFermer glisser={glisserFormAdresse} label={t('profile.close', 'Fermer')} poigneeStyle={cartStyles.sheetGrabber} style={cartStyles.sheetZoneFermer} />
            <View style={cartStyles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[cartStyles.sheetTitle, { fontSize: 18 }]}>{t('cart.deliveryAddress')}</Text>
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={() => setAddrFormVisible(false)} activeOpacity={0.8} style={cartStyles.closeBtn}>
                <Ionicons name="close" size={20} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={cartStyles.addrFieldLabel}>{t('profile.firstName')}</Text>
                  <TextInput value={addrForm.first_name} onChangeText={(v) => setAF('first_name', v)} placeholderTextColor={THEME.faint} style={cartStyles.addrInput} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={cartStyles.addrFieldLabel}>{t('profile.lastName')}</Text>
                  <TextInput value={addrForm.last_name} onChangeText={(v) => setAF('last_name', v)} placeholderTextColor={THEME.faint} style={cartStyles.addrInput} />
                </View>
              </View>
              <Text style={[cartStyles.addrFieldLabel, { marginTop: 12 }]}>{t('profile.street')}</Text>
              <TextInput value={addrForm.house_building} onChangeText={onAddrRueChange} placeholder={t('auth.addressAutoPlaceholder', 'Commencez à taper votre adresse…')} placeholderTextColor={THEME.faint} style={cartStyles.addrInput} />
              {addrSugg.length > 0 && (
                <View style={cartStyles.addrSuggestBox}>
                  {addrSugg.map((s, i) => (
                    <TouchableOpacity key={i} onPress={() => choisirSuggestion(s)} activeOpacity={0.7}
                      style={[cartStyles.addrSuggestRow, i < addrSugg.length - 1 && { borderBottomWidth: 1, borderBottomColor: THEME.border }]}>
                      <Ionicons name="location-outline" size={16} color={THEME.brand} />
                      <Text style={[cartStyles.addrSuggestTxt, { flex: 1 }]} numberOfLines={2}>{s.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              <Text style={[cartStyles.addrFieldLabel, { marginTop: 12 }]}>{t('commande.complementAdresse')}</Text>
              <TextInput value={addrForm.road_area_colony} onChangeText={(v) => setAF('road_area_colony', v)} placeholder={t('commande.complementExemple')} placeholderTextColor={THEME.faint} style={cartStyles.addrInput} />
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={cartStyles.addrFieldLabel}>{t('profile.postalCode')}</Text>
                  <TextInput value={addrForm.pincode} onChangeText={(v) => setAF('pincode', v)} keyboardType="number-pad" placeholderTextColor={THEME.faint} style={cartStyles.addrInput} />
                </View>
                <View style={{ flex: 2 }}>
                  <Text style={cartStyles.addrFieldLabel}>{t('profile.city')}</Text>
                  <TextInput value={addrForm.city} onChangeText={(v) => setAF('city', v)} placeholderTextColor={THEME.faint} style={cartStyles.addrInput} />
                </View>
              </View>
              <Text style={[cartStyles.addrFieldLabel, { marginTop: 12 }]}>{t('profile.addrPhone')}</Text>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TextInput value={addrForm.phone_code} onChangeText={(v) => setAF('phone_code', v)} placeholder="+33" placeholderTextColor={THEME.faint} keyboardType="phone-pad" style={[cartStyles.addrInput, { width: 88 }]} />
                <TextInput value={addrForm.phone_number} onChangeText={(v) => setAF('phone_number', v)} placeholder="6 12 34 56 78" placeholderTextColor={THEME.faint} keyboardType="phone-pad" style={[cartStyles.addrInput, { flex: 1 }]} />
              </View>
              {/* Accès au domicile : digicode, interphone, étage, commentaires */}
              <InstructionsLivraison valeurs={addrInstr} onChange={setAddrInstr} t={t} />
              <TouchableOpacity onPress={enregistrerAdresse} disabled={addrSaving} activeOpacity={0.9} style={[cartStyles.addrSaveBtn, { flex: 0, marginTop: 16 }]}>
                {addrSaving ? <ActivityIndicator color={MARCHE.blanc} /> : <Text style={cartStyles.addrSaveTxt} numberOfLines={1}>{t('auth.continue', 'Continuer')}</Text>}
              </TouchableOpacity>
            </ScrollView>
          </Animated.View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal sélection adresse de livraison */}
      <Modal visible={addressPickerVisible} animationType="none" transparent={true} onRequestClose={() => setAddressPickerVisible(false)}>
        <View style={cartStyles.sheetBackdrop}>
          <Animated.View style={[cartStyles.sheet, { maxHeight: '82%', paddingBottom: basFeuille(32) }, glisserChoixAdresse.style]}>
            <ZoneFermer glisser={glisserChoixAdresse} label={t('profile.close', 'Fermer')} poigneeStyle={cartStyles.sheetGrabber} style={cartStyles.sheetZoneFermer} />
            <View style={cartStyles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[cartStyles.sheetTitle, { fontSize: 18 }]}>{t('cart.deliveryAddress')}</Text>
                <TexteEquilibre style={cartStyles.subtitle}>{t('profile.addrSelect', 'Select delivery address')}</TexteEquilibre>
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={() => setAddressPickerVisible(false)} activeOpacity={0.8} style={cartStyles.closeBtn}>
                <Ionicons name="close" size={20} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            {addressesLoading && addresses.length === 0 ? (
              <View style={{ paddingVertical: 44, alignItems: 'center' }}>
                <ActivityIndicator color={THEME.brand} />
              </View>
            ) : addresses.length === 0 ? (
              <View style={cartStyles.pickerEmpty}>
                <Ionicons name="location-outline" size={30} color={THEME.faint} />
                <TexteEquilibre style={[cartStyles.pickerEmptyTxt, { marginTop: 8 }]}>{t('profile.addrEmpty', 'No saved address yet')}</TexteEquilibre>
                <TouchableOpacity
                  onPress={() => {
                    retourConfirmRef.current = false;
                    setAddressPickerVisible(false);
                    setConfirmVisible(false);
                    navigation.navigate('profile');
                    // Le Profil ouvre son formulaire d'adresse (laissé le temps
                    // de monter l'onglet et de fermer la feuille).
                    planifier(() => DeviceEventEmitter.emit('OUVRIR_ADRESSES'), 450);
                  }}
                  activeOpacity={0.9}
                  style={[cartStyles.addrSaveBtn, { flex: 0, paddingHorizontal: 24, marginTop: 16 }]}
                >
                  <Text style={cartStyles.addrSaveTxt} numberOfLines={1}>{t('profile.addrAdd', 'Add New Address')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
                {addresses.map((item) => {
                  const isOn = String(item.id) === String(selectedAddressId);
                  const isWork = item.address_type === 'work';
                  const line = formatSavedAddress(item);
                  const who = formatAddressContact(item);
                  return (
                    <TouchableOpacity
                      key={String(item.id)}
                      activeOpacity={0.85}
                      onPress={() => { setSelectedAddressId(item.id); setAddressPickerVisible(false); }}
                      style={[cartStyles.pickerRow, isOn && cartStyles.pickerRowOn]}
                    >
                      <View style={cartStyles.infoIcon}>
                        <Ionicons name={isWork ? 'briefcase' : 'home'} size={16} color={THEME.brand} />
                      </View>
                      <View style={cartStyles.pickerBody}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={cartStyles.pickerName}>{isWork ? t('profile.addrWork', 'Work') : t('profile.addrHome', 'Home')}</Text>
                          {item.is_default && (
                            <View style={cartStyles.addrPickBadge}>
                              <Text style={cartStyles.addrPickBadgeTxt}>{t('profile.addrDefault', 'Default')}</Text>
                            </View>
                          )}
                        </View>
                        {!!who && <Text style={cartStyles.addrDisplaySub} numberOfLines={1}>{who}</Text>}
                        {!!line && <Text style={cartStyles.pickerDetail} numberOfLines={2}>{line}</Text>}
                      </View>
                      {isOn
                        ? <Ionicons name="checkmark-circle" size={22} color={THEME.terra} />
                        : <Ionicons name="ellipse-outline" size={22} color={THEME.borderInput} />}
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  onPress={() => {
                    retourConfirmRef.current = false;
                    setAddressPickerVisible(false);
                    setConfirmVisible(false);
                    navigation.navigate('profile');
                    // Le Profil ouvre son formulaire d'adresse (laissé le temps
                    // de monter l'onglet et de fermer la feuille).
                    planifier(() => DeviceEventEmitter.emit('OUVRIR_ADRESSES'), 450);
                  }}
                  activeOpacity={0.9}
                  style={[cartStyles.addrSaveBtn, { flex: 0, paddingHorizontal: 24, marginTop: 16 }]}
                >
                  <Text style={cartStyles.addrSaveTxt} numberOfLines={1}>{t('profile.addrAdd', 'Add New Address')}</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </Animated.View>
        </View>
      </Modal>

      {/* « Changer » : recherche dans les vrais produits de la boutique, jamais un catalogue de démonstration */}
      <SearchPopup
        visible={cartSearchVisible}
        initialQuery=""
        shopName={cartSearchShop}
        data={remplacement && remplacement.data ? remplacement.data : undefined}
        realShopMode
        fmtPrice={remplacement ? fmtPrice : undefined}
        onClose={() => { setCartSearchVisible(false); setRemplacement(null); remplacementRef.current = null; }}
        onSelect={async (product) => {
          // Premier produit choisi : il remplace l'article.
          const r = remplacementRef.current;
          if (!r) return;
          remplacementRef.current = null;
          await remplacerArticle(r, product);
        }}
      />
    </SafeAreaView>
    {modalesCommandes}
    </View>
  );
};

// Haut du panier dans Acheter (une ligne) et bouton vert fluo du bas.
const hs = creerStyles(() => ({
  haut: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  hautCorps: { flex: 1, minWidth: 0, marginRight: 12 },
  hautTitre: { fontSize: 20, fontWeight: '800', color: THEME.ink },
  hautSous: { fontSize: 13, color: THEME.muted, marginTop: 1 },
  hautPoubelle: { width: 44, height: 44, marginRight: -10, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  cta: { borderRadius: RAYON.bouton, borderWidth: 0, backgroundColor: MARCHE.accent, paddingLeft: 8, paddingRight: 8, justifyContent: 'space-between' },
  ctaTxt: { flex: 1, color: MARCHE.surAccent, textAlign: 'center', marginLeft: 8, marginRight: 8 },
}));

export default CartScreen;
