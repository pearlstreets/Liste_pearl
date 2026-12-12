// Toucher des notifications de commande : importé en premier, l'abonnement est
// pris au chargement du module (toucher qui lance l'app compris).
import { brancherNavigation, consommerDestination, oublierDestination, definirConnexion, ouvrirDemandesPartage } from "../services/pushToucher";
import { demanderPermission, enregistrerAppareil } from "../services/pushDirect";
import { autocorrectName } from "../utils/spellcheck";
import React from "react";

// Marketplace API Services
import { forgotPassword as apiForgotPassword, purgeLegacyLocalAccounts } from "../services/auth";
import { blockUser } from "../services/sharedLists";
import { getAllProducts, getCompanyProducts, searchProducts as apiSearchProducts, getCategories, getShopsByCategory } from "../services/products";
import { getAllShops, getShopDetails } from "../services/shops";
import { getCart, saveCart, addToCart as apiAddToCart, removeFromCart as apiRemoveFromCart } from "../services/orders";
import { getSecureItem } from "../services/secureStorage";
import { trackDelivery, toggleDriverMode, setDriverCountry, COUNTRY_LIMITS, getCountryLimit } from "../services/delivery";


function itemsToRenderForShop(allUserItems, assignedForThisShop, optimized){
  const A = Array.isArray(allUserItems) ? allUserItems : [];
  const B = Array.isArray(assignedForThisShop) ? assignedForThisShop : [];
  const opt = typeof optimized === "boolean" ? optimized : false;
  return opt ? B : A;
}

import i18nApi, { CLE_ONGLET_APRES_RECHARGEMENT } from '../i18n';
import { useTranslation } from 'react-i18next';
import { DeviceEventEmitter, AppState } from 'react-native';
// Modal de react-native, sauf sur l'ecran deplie d'un pliable Android :
// liste a gauche, page ouverte a droite (voir le fichier).
import Modal, { DeuxEcrans, AuMilieu } from '../components/DeuxEcrans';
import { View, ActivityIndicator, Animated, InputAccessoryView, Linking, Alert } from "react-native";
import { recevoirUrl, lienEnAttente } from "../lib/liensUniversels";
import { noterLancement } from "../services/avisStore";
import { brancherLiensPearlStreets, ecouterConnexionPearlStreets, boutonVisible } from "../services/connexionPearlStreets";
import { messageErreurPearlStreets } from "../components/auth/BoutonPearlStreets";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from "@react-navigation/native";
import { startMenusSync } from "../services/menusSync";
import { startMenuReminders, onMenuReminderOpen, hasPendingMenuReminder } from "../services/menuReminders";
import { demarrerOtaRapide } from "../services/otaRapide";
import { muscuResumeAtLaunch } from "../lib/menus/muscuResume";

import { PRODUCT_IMAGES, DEFAULT_PRODUCT, CATEGORY_FALLBACKS } from "../lib/productImages";
import { CURRENCIES } from "../data/currencies";
import { RATES_CACHE_MS, fetchLiveRates, getCurrencyWithLiveRate, getCachedLiveRates } from "../lib/rates";
import { BRAND, THEME } from "../components/commun/theme";
import { CurrencyContext } from "../components/commun/devise";
import { KEY_AUTH } from "../lib/constants";
import AuthScreen, { oublierModeAuth } from "../screens/auth/AuthScreen";
import FirstLaunchLanguage from "../screens/auth/FirstLaunchLanguage";
import { purgerSessionSiNonConservee } from "../screens/auth/session";
import MainNavigator from "./MainNavigator";
import FiletErreur, { installerJournalErreurs } from "../components/ui/FiletErreur";
import MargesCotes from "./MargesCotes";
import { routeDOnglet } from "./onglets";











// Notification de rappel touchée : ouverture de l'onglet Menus, qui prend ensuite le bon écran.
const navRef = createNavigationContainerRef();
// Notification de commande touchée : Panier > Mes commandes puis détail (services/pushToucher.js).
brancherNavigation(navRef);
const ouvrirMenusDepuisRappel = () => {
  if (navRef.isReady() && hasPendingMenuReminder()) navRef.navigate('menus');
};
// Séance de muscu en cours au lancement (app fermée, mise à jour, page rechargée) : Menus s'ouvre, puis la
// séance (lib/menus/muscuResume.js), sauf rappel de menu touché.
const ouvrirMuscuEnCours = () => {
  muscuResumeAtLaunch().then((ok) => {
    if (ok && navRef.isReady() && !hasPendingMenuReminder()) {
      try { navRef.navigate('menus'); } catch {}
    }
  });
};
// Lien pearl-list://partage (notification touchée dans l'app Pearl Streets) :
// Ma Liste puis « Demandes de partage », au lancement comme app déjà ouverte.
const estLienPartage = (url) => typeof url === 'string' && /^pearl-list:\/\/+partage/i.test(url);
try {
  Linking.getInitialURL().then((u) => { if (estLienPartage(u)) ouvrirDemandesPartage(); }).catch(() => {});
  Linking.addEventListener('url', (e) => { if (estLienPartage(e && e.url)) ouvrirDemandesPartage(); });
} catch {}
// Liens universels https://pearlstreets.com/list/... (recette, semaine, invitation) : l'onglet Menus s'ouvre
// et prend la destination (lib/liensUniversels.js), au lancement comme app déjà ouverte.
const ouvrirMenusDepuisLien = () => {
  if (navRef.isReady() && lienEnAttente()) navRef.navigate('menus');
};
try {
  Linking.getInitialURL().then((u) => { if (recevoirUrl(u)) ouvrirMenusDepuisLien(); }).catch(() => {});
  Linking.addEventListener('url', (e) => { if (recevoirUrl(e && e.url)) ouvrirMenusDepuisLien(); });
} catch {}
noterLancement().catch(() => {});
// Retour de l'app Pearl Streets (pearl-list://connexion-pearlstreets) : au
// lancement comme app déjà ouverte (services/connexionPearlStreets.js).
brancherLiensPearlStreets();
// Onglet mémorisé avant un rechargement dû au changement de langue : lu une
// seule fois au démarrage, effacé aussitôt, ouvert quand la navigation est prête.
let ongletApresRechargement = AsyncStorage.getItem(CLE_ONGLET_APRES_RECHARGEMENT)
  .then((nom) => {
    if (nom) AsyncStorage.removeItem(CLE_ONGLET_APRES_RECHARGEMENT).catch(() => {});
    return nom;
  })
  .catch(() => null);
const ouvrirOngletApresRechargement = () => {
  const lecture = ongletApresRechargement;
  ongletApresRechargement = null;
  // Ancien nom mémorisé ('products', 'shops') : onglet Acheter, bon segment.
  if (lecture) lecture.then((nom) => {
    if (!nom || !navRef.isReady()) return;
    const r = routeDOnglet(nom);
    try { if (r.params === undefined) navRef.navigate(r.name); else navRef.navigate(r.name, r.params); } catch {}
  });
};
// Erreurs JavaScript globales : dernière erreur gardée (PL_DERNIERE_ERREUR), gestionnaire précédent conservé.
installerJournalErreurs();
// Écran de chargement levé au plus tard après ce délai, même si une étape du démarrage traîne.
const DEMARRAGE_MAX_MS = 4000;
const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: BRAND, background: "#fff" } };





// Toast and RepeatButton extracted to components/ui/























export default function App() {
  const { i18n: i18nApp } = useTranslation();
  const [isAuth, setIsAuth] = React.useState(null); // null = loading, true/false
  const [needLangChoice, setNeedLangChoice] = React.useState(null); // null = loading, true = 1er lancement
  const [proBlocked, setProBlocked] = React.useState(false);
  const [authVisible, setAuthVisible] = React.useState(false);
  const [authSignup, setAuthSignup] = React.useState(false);
  const authRetour = React.useRef(null);

  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('OPEN_AUTH', (params) => {
      oublierModeAuth();
      setAuthSignup(params && params.signup === true);
      setAuthVisible(true);
    });
    return () => sub.remove();
  }, []);

  // Session expirée (jetons refusés par le serveur, services/api.js) : retour à l'état non connecté
  // et connexion proposée. Les données locales ne sont pas effacées.
  const sessionExpiree = React.useRef(false);
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('SESSION_EXPIREE', () => {
      sessionExpiree.current = true;
      setIsAuth(false);
      oublierModeAuth();
      setAuthSignup(false);
      setAuthVisible(true);
      Alert.alert(i18nApi.t('auth.sessionExpiree', { defaultValue: 'Votre session a expiré, reconnectez-vous.' }));
    });
    return () => sub.remove();
  }, []);

  // Connexion avec l'app Pearl Streets : même suite que la connexion par
  // e-mail (onLogin). Erreur sans bouton visible pour l'afficher : alerte.
  React.useEffect(() => ecouterConnexionPearlStreets((r) => {
    if (r.ok) {
      oublierModeAuth(); setIsAuth(true); setAuthVisible(false);
      if (r.compte) Alert.alert('Pearl Streets', i18nApi.t('auth.psConnecte', { defaultValue: 'Vous êtes connecté avec le compte Pearl Streets {{compte}}.', compte: r.compte }));
      return;
    }
    if (r.erreur && !boutonVisible()) Alert.alert('Pearl Streets', messageErreurPearlStreets(i18nApi.t.bind(i18nApi), r.erreur));
  }), []);

  // Check if pro user needs verification
  React.useEffect(() => {
    (async () => {
      try {
        await purgerSessionSiNonConservee();
        const authRaw = await getSecureItem(KEY_AUTH);
        if (authRaw) {
          const auth = JSON.parse(authRaw);
          if (auth.role === 'professionaluser' && !auth.isVerified) {
            setProBlocked(true);
          } else {
            setProBlocked(false);
          }
        }
      } catch (e) {}
    })();
  }, [isAuth]);

  const [currency, setCurrencyState] = React.useState(CURRENCIES[0]);
  const [liveRates, setLiveRates] = React.useState(null);

  // Fetch live exchange rates on mount and every 30 min
  React.useEffect(() => {
    let mounted = true;
    const load = async () => {
      const rates = await fetchLiveRates();
      if (mounted && rates) setLiveRates(rates);
    };
    load();
    const interval = setInterval(load, RATES_CACHE_MS);
    return () => { mounted = false; clearInterval(interval); };
  }, []);

  // When liveRates arrive, update current currency rate
  React.useEffect(() => {
    if (liveRates && currency.code !== 'EUR') {
      const live = liveRates[currency.code];
      if (live && isFinite(live) && live !== currency.rate) {
        setCurrencyState(prev => ({ ...prev, rate: live }));
      }
    }
  }, [liveRates]);

  const fmtPrice = React.useCallback((eurAmount) => {
    const n = Number(eurAmount || 0) * currency.rate;
    const dec = currency.decimals !== undefined ? currency.decimals : 2;
    let formatted = n.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    // Francais : virgule decimale (12,50 EUR).
    if ((i18nApp.language || '').startsWith('fr')) formatted = formatted.replace('.', ',');
    return `${formatted} ${currency.symbol}`;
  }, [currency, i18nApp.language]);

  const setCurrency = React.useCallback(async (cur) => {
    // Apply live rate if available
    const updated = getCurrencyWithLiveRate(cur, liveRates || getCachedLiveRates());
    setCurrencyState(updated);
    await AsyncStorage.setItem('APP_CURRENCY', cur.code);
  }, [liveRates]);

  React.useEffect(() => onMenuReminderOpen(ouvrirMenusDepuisRappel), []);

  // Notifications de commande (services/pushDirect.js) : autorisation demandée
  // une fois au premier passage connecté, puis téléphone enregistré. Une
  // notification touchée avant la fin du chargement s'ouvre ici. Déconnexion :
  // la destination en attente n'est plus pour ce compte.
  const etaitConnecte = React.useRef(false);
  React.useEffect(() => {
    definirConnexion(isAuth === true);
    if (isAuth === true) {
      demanderPermission()
        .then(() => enregistrerAppareil())
        .catch(() => {});
      consommerDestination();
    } else if (isAuth === false && etaitConnecte.current) {
      oublierDestination();
    }
    etaitConnecte.current = isAuth === true;
    if (isAuth !== true) return undefined;
    // Retour au premier plan (autorisation accordée dans les réglages, envoi
    // précédent échoué, ligne révoquée par le serveur) : nouvel enregistrement.
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') return;
      enregistrerAppareil();
      consommerDestination();
    });
    // Langue changée : le serveur l'apprend (titres des notifications).
    const surLangue = () => { enregistrerAppareil(); };
    i18nApp.on('languageChanged', surLangue);
    return () => { sub.remove(); i18nApp.off('languageChanged', surLangue); };
  }, [isAuth]);

  // Mises à jour OTA appliquées dès ce lancement quand c'est rapide (voir services/otaRapide.js).
  React.useEffect(() => demarrerOtaRapide(AppState), []);

  React.useEffect(() => {
    // Chaque étape a son filet : en cas d'échec, valeurs par défaut (non connecté, langue de
    // l'appareil, EUR). Au-delà de DEMARRAGE_MAX_MS, l'écran de chargement est levé quoi qu'il arrive.
    const delai = setTimeout(() => {
      setNeedLangChoice((avant) => (avant === null ? false : avant));
      setIsAuth((avant) => (avant === null ? false : avant));
    }, DEMARRAGE_MAX_MS);
    (async () => {
      try { await purgerSessionSiNonConservee(); } catch (e) {}
      try { await purgeLegacyLocalAccounts(); } catch (e) {}
      try { startMenusSync(AppState); } catch (e) {}
      try { startMenuReminders(AppState, i18nApp); } catch (e) {}
      let raw = null;
      try { raw = await getSecureItem(KEY_AUTH); } catch (e) { raw = null; }
      // 1er lancement = aucune langue enregistrée → on présentera le choix de langue.
      // Lecture impossible : langue de l'appareil, sans écran de choix.
      let besoinLangue = false;
      try { besoinLangue = !(await AsyncStorage.getItem('APP_LANGUAGE')); } catch (e) { besoinLangue = false; }
      setNeedLangChoice((avant) => (avant === null ? besoinLangue : avant));
      // Restaure la devise choisie AVANT de lever l'écran de chargement (setIsAuth) :
      // sinon un utilisateur non-EUR voit une frame de prix en € (taux 1) au cold boot.
      try {
        const savedCur = await AsyncStorage.getItem('APP_CURRENCY');
        if (savedCur) {
          const found = CURRENCIES.find(c => c.code === savedCur);
          if (found) {
            const updated = getCurrencyWithLiveRate(found, getCachedLiveRates());
            setCurrencyState(updated);
          }
        }
      } catch (e) {}
      // Connexion Pearl Streets aboutie pendant ce chargement : gardée.
      // Session expirée pendant ce chargement (sync des menus lancée plus haut) : reste déconnecté.
      setIsAuth((avant) => (avant === true ? true : !!raw && !sessionExpiree.current));
      clearTimeout(delai);
    })();
    return () => clearTimeout(delai);
  }, []);

  const deviseValeur = React.useMemo(() => ({ currency, setCurrency, fmtPrice }), [currency, setCurrency, fmtPrice]);

  if (isAuth === null || needLangChoice === null) {
    return (
      <View style={{flex:1, backgroundColor:THEME.bg, alignItems:'center', justifyContent:'center'}}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={BRAND} />
      </View>
    );
  }

  if (needLangChoice) {
    return <MargesCotes><AuMilieu><StatusBar style="dark" /><FirstLaunchLanguage onDone={() => setNeedLangChoice(false)} /></AuMilieu></MargesCotes>;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <StatusBar style="dark" />
    <CurrencyContext.Provider value={deviseValeur}>
      <DeuxEcrans>
      <MargesCotes>
      <FiletErreur>
      <NavigationContainer ref={navRef} onReady={() => { ouvrirMenusDepuisLien(); ouvrirOngletApresRechargement(); ouvrirMenusDepuisRappel(); ouvrirMuscuEnCours(); consommerDestination(); }} theme={navTheme}>
        <MainNavigator onLogout={() => setIsAuth(false)} isAuth={isAuth} />
      </NavigationContainer>
      </FiletErreur>
      </MargesCotes>
      <Modal visible={authVisible} animationType="slide" onRequestClose={() => {
        if (authRetour.current && authRetour.current()) return;
        oublierModeAuth(); setAuthVisible(false);
      }}>
        <AuthScreen
          key={authSignup ? 'signup' : 'login'}
          initialIsLogin={!authSignup}
          retourRef={authRetour}
          onLogin={() => { oublierModeAuth(); setIsAuth(true); setAuthVisible(false); }}
          onClose={() => { oublierModeAuth(); setAuthVisible(false); }}
        />
      </Modal>
      </DeuxEcrans>
    </CurrencyContext.Provider>
    </GestureHandlerRootView>
  );
}
