// Toucher des notifications de commande : importé en premier, l'abonnement est
// pris au chargement du module (toucher qui lance l'app compris).
import { brancherNavigation, consommerDestination, oublierDestination, definirConnexion, ouvrirDemandesPartage, ouvrirLien } from "../services/pushToucher";
import { analyserLien, SCHEMA } from "../screens/accueil/liens";
import { enregistrerAppareil } from "../services/pushDirect";
import { oublierPearlOne } from "../services/pearlOne";
import { synchroniser, suivreReseau } from "../lib/panierServeur";
import React from "react";

// Marketplace API Services
import { purgeLegacyLocalAccounts } from "../services/auth";
import { getSecureItem } from "../services/secureStorage";


import i18nApi, { CLE_ONGLET_APRES_RECHARGEMENT } from '../i18n';
import { useTranslation } from 'react-i18next';
import { DeviceEventEmitter, AppState, Platform } from 'react-native';
import { DELAI_FERMETURE } from '../lib/useFenetreLibre';
// Modal de react-native, sauf sur l'ecran deplie d'un pliable Android :
// liste a gauche, page ouverte a droite (voir le fichier).
import Modal, { DeuxEcrans, AuMilieu } from '../components/DeuxEcrans';
import { Linking, Alert, InteractionManager } from "react-native";
import { lireLien, recevoirUrl, lienEnAttente } from "../lib/liensUniversels";
import { garderInvitation } from "../lib/invitationEnAttente";
import { noterPartage } from "../services/partageApp";
import PorteInvitation from "../components/invitation/PorteInvitation";
import { noterLancement } from "../services/avisStore";
import { analyserPartage, poserPartage, partageEnAttente, estUrlPartageEntrant, lienPourNavigation } from "../lib/partageEntrant";
import { utiliserPartageEntrant } from "../lib/natif/partageEntrant";
import { brancherLiensPearlStreets, ecouterConnexionPearlStreets, boutonVisible } from "../services/connexionPearlStreets";
import { messageErreurPearlStreets } from "../components/auth/BoutonPearlStreets";
import PopupPearlStreets from "../components/auth/PopupPearlStreets";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { NavigationContainer, DarkTheme, DefaultTheme, createNavigationContainerRef, CommonActions } from "@react-navigation/native";
import { startMenusSync } from "../services/menusSync";
import { startMenuReminders, onMenuReminderOpen, hasPendingMenuReminder, onMuscuReposOpen, hasPendingMuscuRepos, takePendingMuscuRepos } from "../services/menuReminders";
import { muscuResumeAtLaunch, demanderRepriseMuscu } from "../lib/menus/muscuResume";

import { CURRENCIES } from "../data/currencies";
import { RATES_CACHE_MS, fetchLiveRates, getCurrencyWithLiveRate, getCachedLiveRates, virguleDecimale } from "../lib/rates";
import { SOMBRE, abonnerTheme, versionTheme } from "../components/ui/apparence";
import { CurrencyContext } from "../components/commun/devise";
import { KEY_AUTH } from "../lib/constants";
import FirstLaunchLanguage from "../screens/auth/FirstLaunchLanguage";
import PremierChoix from "../screens/auth/PremierChoix";
import { premierChoixAMontrer } from "../lib/premierChoix";
import { purgerSessionSiNonConservee, lireSessionDemarrage } from "../screens/auth/session";
import MainNavigator, { prechaufferOnglets } from "./MainNavigator";
import FiletErreur, { installerJournalErreurs } from "../components/ui/FiletErreur";
import MargesCotes from "./MargesCotes";
import { routeDOnglet, ROUTE_MUSCU } from "./onglets";
import { MARCHE } from '../components/ui/marche';
import SqueletteDemarrage from '../components/ui/squelettes/SqueletteDemarrage';
import BandeauHorsConnexion from '../components/ui/BandeauHorsConnexion';
import { demarrerEcransUsage, noterOnglet } from '../services/ecransUsage';











// Notification de rappel touchée : ouverture de l'onglet Menus, qui prend ensuite le bon écran.
// Écran de connexion (et ses dépendances) chargé à sa première ouverture, pas au démarrage :
// la modale cachée ne monte rien. Tant qu'il n'est pas chargé, il n'a aucun mode à oublier.
let ModuleAuth = null;
const moduleAuth = () => {
  if (!ModuleAuth) ModuleAuth = require("../screens/auth/AuthScreen");
  return ModuleAuth;
};
const oublierModeAuth = () => {
  if (ModuleAuth) ModuleAuth.oublierModeAuth();
};
function AuthScreen(props) {
  const Ecran = moduleAuth().default;
  return <Ecran {...props} />;
}

const navRef = createNavigationContainerRef();
// Notification de commande touchée : Panier > Mes commandes puis détail (services/pushToucher.js).
brancherNavigation(navRef);
const ouvrirMenusDepuisRappel = () => {
  if (navRef.isReady() && hasPendingMenuReminder()) navRef.navigate('menus');
};
// Séance de muscu en cours au lancement (app fermée, mise à jour, page rechargée) : l'onglet Muscu s'ouvre,
// puis la séance (lib/menus/muscuResume.js), sauf rappel de menu touché.
const ouvrirMuscuEnCours = () => {
  muscuResumeAtLaunch().then((ok) => {
    if (ok && navRef.isReady() && !hasPendingMenuReminder()) {
      try { navRef.navigate(ROUTE_MUSCU); } catch {}
    }
  });
};
// Notification de fin du repos touchée (app ouverte ou lancée par elle) : l'onglet Muscu, puis la séance en
// cours à l'exercice en cours (rien à faire si la séance est déjà à l'écran).
const ouvrirMuscuDepuisRepos = () => {
  if (!navRef.isReady() || !hasPendingMuscuRepos()) return;
  takePendingMuscuRepos();
  demanderRepriseMuscu();
  try { navRef.navigate(ROUTE_MUSCU); } catch {}
};
// Lien pearl-list://partage (notification touchée dans l'app Pearl Streets) :
// Ma Liste puis « Demandes de partage », au lancement comme app déjà ouverte.
const estLienPartage = (url) => typeof url === 'string' && !estUrlPartageEntrant(url) && /^pearl-list:\/\/+partage/i.test(url);
// Liens universels https://pearlstreets.com/list/... et pearl-list:// d'une recette ou d'une semaine : l'onglet
// Menus s'ouvre et prend la destination (lib/liensUniversels.js), au lancement comme app déjà ouverte. Une
// invitation s'ouvre par-dessus tout onglet (components/invitation/PorteInvitation.js), Menus configurés ou non.
const ouvrirMenusDepuisLien = () => {
  if (navRef.isReady() && lienEnAttente()) navRef.navigate('menus');
};
// Un seul aiguillage des liens entrants : le premier analyseur qui reconnaît l'URL la prend.
// Partage entrant : RecepteurPartage seul. pearl-list://partage : demandes de partage. Lien
// universel https : Menus. Au lancement seulement, les autres liens pearl-list:// (recette,
// boutique, commande, séance, liste) passent par services/pushToucher.js ; app ouverte, la
// navigation (LIENS plus bas) s'en charge.
const aiguillerUrlEntrante = (u, auLancement) => {
  if (estUrlPartageEntrant(u)) return;
  if (estLienPartage(u)) { ouvrirDemandesPartage(); return; }
  const partageRecu = lireLien(u);
  if (partageRecu) {
    noterPartage(`lien_${partageRecu.type}_ouvert`);
    if (partageRecu.type === 'invitation') garderInvitation(partageRecu.id, { auLancement }).catch(() => {});
    else if (recevoirUrl(u)) ouvrirMenusDepuisLien();
    return;
  }
  if (auLancement) ouvrirLien(analyserLien(u));
};
// Lien d'ouverture de l'app : lu une seule fois ici (pas par la navigation, qui est
// recréée à chaque changement de mode), un seul abonnement pour l'app ouverte.
try {
  Linking.getInitialURL().then((u) => aiguillerUrlEntrante(u, true)).catch(() => {});
  Linking.addEventListener('url', (e) => aiguillerUrlEntrante(e && e.url, false));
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
// Onglets montés en arrière-plan une fois l'app affichée et calme, pour que
// leur premier passage soit instantané. Seulement ceux dont le montage ne
// déclenche rien de visible ni de métier (leurs lectures attendent le focus) :
// pas le Panier (reprise d'un paiement en attente au montage) ni Menus
// (rappel de menu et séance de muscu pris au montage).
// Ma Liste en premier : avant l'Accueil, c'était l'onglet monté au lancement
// (demandes de partage ouvertes depuis le Profil, « Reprendre ma liste »).
const ONGLETS_A_PRECHARGER = ['myList', 'acheter', 'profile'];
const prechargerOnglets = (invite) => {
  InteractionManager.runAfterInteractions(() => {
    ONGLETS_A_PRECHARGER.forEach((nom, i) => setTimeout(() => {
      try {
        if (!navRef.isReady()) return;
        const actuel = navRef.getCurrentRoute();
        if (actuel && actuel.name === nom) return;
        navRef.dispatch(CommonActions.preload(nom));
      } catch {}
    }, 1500 + i * 600));
    // Boutiques, horaires et modes de réception demandés tout de suite : prêts avant l'ouverture de Boutiques.
    setTimeout(() => {
      try { require('../lib/shopsCache').prechargerBoutiques().catch(() => {}); } catch {}
    }, 800);
    // Puis les modules de Menus et Muscu (chargés sans montage, voir MainNavigator).
    setTimeout(() => {
      InteractionManager.runAfterInteractions(() => prechaufferOnglets());
    }, 1500 + ONGLETS_A_PRECHARGER.length * 600);
    // Invité seulement : écran de connexion chargé au repos, après Menus et Muscu.
    if (invite) {
      setTimeout(() => {
        InteractionManager.runAfterInteractions(() => { try { moduleAuth(); } catch {} });
      }, 1500 + ONGLETS_A_PRECHARGER.length * 600 + 1200);
    }
  });
};
// Liens profonds pearl-list:// pendant que l'app tourne (lien d'ouverture : plus haut).
// Les liens que la navigation ne connaît pas (partage, connexion Pearl Streets,
// retour Stripe) gardent leur propre traitement : analyserLien les ignore.
const LIENS = {
  prefixes: [SCHEMA],
  // URL du partage entrant (pearl-list://dataUrl=...) : RecepteurPartage seul s'en occupe.
  // Recette, semaine et invitation partagées : aiguillerUrlEntrante plus haut, une seule fois.
  filter: (url) => lienPourNavigation(url) && !lireLien(url),
  getInitialURL: () => null,
  subscribe: (ecouter) => {
    const sub = Linking.addEventListener('url', (e) => ecouter(e && e.url));
    return () => { try { sub.remove(); } catch {} };
  },
  getStateFromPath: (chemin) => {
    if (typeof chemin === 'string' && /^\/*dataUrl=/i.test(chemin)) return undefined;
    ouvrirLien(analyserLien(chemin));
    return undefined;
  },
};
// Synchro des menus et rappels : démarrés une fois, après le premier écran
// affiché (aucun des deux ne sert à ce premier rendu ; un rappel touché au
// lancement est relu par getLastNotificationResponseAsync à leur démarrage).
let servicesDemarres = false;
const demarrerServicesDifferes = (i18n) => {
  if (servicesDemarres) return;
  servicesDemarres = true;
  InteractionManager.runAfterInteractions(() => {
    try { startMenusSync(AppState); } catch (e) {}
    try { startMenuReminders(AppState, i18n); } catch (e) {}
    try { demarrerEcransUsage(AppState); } catch (e) {}
  });
};
// Erreurs JavaScript globales : dernière erreur gardée (PL_DERNIERE_ERREUR), gestionnaire précédent conservé.
installerJournalErreurs();
// Écran de chargement levé au plus tard après ce délai, même si une étape du démarrage traîne.
const DEMARRAGE_MAX_MS = 4000;
// Session : on attend sa lecture (trousseau lent) au lieu de conclure « non connecté » au bout de
// DEMARRAGE_MAX_MS, avec ce plafond plus long en cas de blocage.
const DEMARRAGE_SESSION_MAX_MS = 10000;
// Thème de la navigation, recalculé à chaque changement de mode (Profil > Apparence).
const construireNavTheme = () => ({ ...(SOMBRE ? DarkTheme : DefaultTheme), dark: SOMBRE, colors: { ...(SOMBRE ? DarkTheme : DefaultTheme).colors, primary: MARCHE.terra, background: MARCHE.bg, card: MARCHE.card, text: MARCHE.ink, border: MARCHE.border } });

// État de navigation gardé pour redessiner l'app au même endroit après un
// changement de mode, sans les onglets préchargés (premier rendu plus court).
const etatNavSansPrecharges = (etat) => (etat && Array.isArray(etat.preloadedRouteKeys) ? { ...etat, preloadedRouteKeys: [] } : etat);





// Toast and RepeatButton extracted to components/ui/























// Contenu partagé vers Pearl List (feuille de partage du téléphone, expo-share-intent par
// lib/natif/partageEntrant.js, sans effet sur un ancien binaire) : un lien ouvre « Ma recette »
// dans Menus, un texte s'ajoute à Ma Liste. La destination attend l'écran (lib/partageEntrant.js).
const ouvrirPartageEnAttente = () => {
  try {
    if (!navRef.isReady()) return;
    if (partageEnAttente('recette')) navRef.navigate('menus');
    else if (partageEnAttente('liste')) navRef.navigate('myList');
  } catch {}
};
function RecepteurPartage() {
  const { t } = useTranslation();
  const { hasShareIntent, shareIntent, resetShareIntent } = utiliserPartageEntrant();
  React.useEffect(() => {
    if (!hasShareIntent) return;
    const dest = analyserPartage(shareIntent);
    try { resetShareIntent(); } catch {}
    if (!dest) return;
    const ouvrir = (d) => { poserPartage(d); ouvrirPartageEnAttente(); };
    // Lien + plusieurs lignes : on laisse choisir Recette (le lien) ou Liste (les lignes).
    if (dest.texteListe) {
      Alert.alert(t('partageEntrant.choixTitre'), undefined, [
        { text: t('partageEntrant.choixRecette'), onPress: () => ouvrir(dest) },
        { text: t('partageEntrant.choixListe'), onPress: () => ouvrir({ type: 'liste', texte: dest.texteListe }) },
      ]);
      return;
    }
    ouvrir(dest);
  }, [hasShareIntent, shareIntent, resetShareIntent, t]);
  return null;
}

export default function App() {
  const { i18n: i18nApp } = useTranslation();
  const [isAuth, setIsAuth] = React.useState(null); // null = loading, true/false
  const [needLangChoice, setNeedLangChoice] = React.useState(null); // null = loading, true = 1er lancement
  const [premierChoix, setPremierChoix] = React.useState(null); // null = loading, true = « Que voulez-vous faire ? »
  const [proBlocked, setProBlocked] = React.useState(false);
  const [authVisible, setAuthVisible] = React.useState(false);
  const [authSignup, setAuthSignup] = React.useState(false);
  const authRetour = React.useRef(null);
  // Invitation reçue par un lien : null = pas encore lue, puis vrai dès qu'une est montrée pendant ce lancement.
  const [invitationVue, setInvitationVue] = React.useState(null);
  const surInvitation = React.useCallback((vue) => setInvitationVue((v) => v === true || vue), []);
  // Changement de mode instantané : nouveau numéro de thème = arbre redessiné
  // avec les couleurs à jour, au même onglet (aucun rechargement de l'app).
  const [numeroTheme, setNumeroTheme] = React.useState(versionTheme);
  React.useEffect(() => abonnerTheme(setNumeroTheme), []);
  const navTheme = React.useMemo(construireNavTheme, [numeroTheme]);
  const etatNav = React.useRef(undefined);
  // Séance de muscu reprise au lancement seulement, pas à chaque arbre redessiné (changement de mode).
  const navPreteUneFois = React.useRef(false);

  // Fenêtre de connexion. iOS n'affiche jamais une fenêtre ouverte pendant qu'une autre se referme, et la
  // croit ouverte : `apresFermeture` attend la fin de l'autre ; jamais affichée, elle est remontée à la
  // demande suivante.
  const [authNumero, setAuthNumero] = React.useState(0);
  const [authPrevue, setAuthPrevue] = React.useState(false);
  const authEtat = React.useRef({ visible: false, montree: false, depuis: 0, minuteur: null });
  React.useEffect(() => {
    authEtat.current.visible = authVisible;
    // Sur tablette, « affichée » est noté avant cet effet : effacé à la fermeture seulement.
    if (!authVisible) authEtat.current.montree = false;
    else authEtat.current.depuis = Date.now();
  }, [authVisible]);
  const ouvrirAuth = React.useCallback((signup, apresFermeture) => {
    const e = authEtat.current;
    if (e.minuteur) clearTimeout(e.minuteur);
    e.minuteur = null;
    const ouvrir = () => {
      e.minuteur = null;
      setAuthPrevue(false);
      oublierModeAuth();
      setAuthSignup(signup);
      if (e.visible && !e.montree && Date.now() - e.depuis > 1500) setAuthNumero((n) => n + 1);
      setAuthVisible(true);
    };
    if (apresFermeture && Platform.OS === 'ios') {
      setAuthPrevue(true);
      e.minuteur = setTimeout(ouvrir, DELAI_FERMETURE + 100);
    } else ouvrir();
  }, []);
  React.useEffect(() => () => { if (authEtat.current.minuteur) clearTimeout(authEtat.current.minuteur); }, []);

  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('OPEN_AUTH', (params) => {
      ouvrirAuth(!!params && params.signup === true);
    });
    return () => sub.remove();
  }, [ouvrirAuth]);

  // Session expirée (jetons refusés par le serveur, services/api.js) : retour à l'état non connecté
  // et connexion proposée. Les données locales ne sont pas effacées, seuls les droits Pearl One sont oubliés.
  const sessionExpiree = React.useRef(false);
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('SESSION_EXPIREE', () => {
      sessionExpiree.current = true;
      oublierPearlOne();
      setIsAuth(false);
      // Les fenêtres du compte (Profil) se ferment avec la session : la connexion s'ouvre après elles.
      ouvrirAuth(false, true);
      Alert.alert(i18nApi.t('auth.sessionExpiree', { defaultValue: 'Votre session a expiré, reconnectez-vous.' }));
    });
    return () => sub.remove();
  }, [ouvrirAuth]);

  // Session illisible au démarrage (iPhone verrouillé, Keystore) : relue au retour au premier plan.
  const sessionIllisible = React.useRef(false);
  React.useEffect(() => {
    if (isAuth === true) sessionIllisible.current = false;
    if (isAuth !== false) return undefined;
    const sub = AppState.addEventListener('change', async (etat) => {
      if (etat !== 'active' || !sessionIllisible.current) return;
      const { raw, illisible } = await lireSessionDemarrage(() => getSecureItem(KEY_AUTH));
      if (illisible || !sessionIllisible.current) return;
      sessionIllisible.current = false;
      if (raw && !sessionExpiree.current) { oublierModeAuth(); setIsAuth(true); setAuthVisible(false); }
    });
    return () => sub.remove();
  }, [isAuth]);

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
  // Derniers taux relevés et devise courante, lus sans re-rendre : un relevé qui ne
  // change pas le taux de la devise courante (toujours le cas en EUR) ne fait aucun rendu.
  const liveRatesRef = React.useRef(null);
  const currencyRef = React.useRef(currency);
  currencyRef.current = currency;

  // Fetch live exchange rates on mount and every 30 min
  React.useEffect(() => {
    let mounted = true;
    const load = async () => {
      const rates = await fetchLiveRates();
      if (!mounted || !rates) return;
      liveRatesRef.current = rates;
      const code = currencyRef.current.code;
      setLiveRates((cur) => (code === 'EUR' || (cur && cur[code] === rates[code]) ? cur : rates));
    };
    // Premier relevé après l'affichage (taux en cache ou statiques d'ici là).
    const tache = InteractionManager.runAfterInteractions(load);
    const interval = setInterval(load, RATES_CACHE_MS);
    return () => { mounted = false; tache.cancel(); clearInterval(interval); };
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
    // Virgule decimale (12,50 EUR) dans les langues qui l'utilisent.
    if (virguleDecimale(i18nApp.language)) formatted = formatted.replace('.', ',');
    return `${formatted} ${currency.symbol}`;
  }, [currency, i18nApp.language]);

  const setCurrency = React.useCallback(async (cur) => {
    // Apply live rate if available
    const updated = getCurrencyWithLiveRate(cur, liveRatesRef.current || getCachedLiveRates());
    setCurrencyState(updated);
    await AsyncStorage.setItem('APP_CURRENCY', cur.code);
  }, []);

  React.useEffect(() => onMenuReminderOpen(ouvrirMenusDepuisRappel), []);
  React.useEffect(() => {
    ouvrirMuscuDepuisRepos();
    return onMuscuReposOpen(ouvrirMuscuDepuisRepos);
  }, []);

  // Notifications de commande (services/pushDirect.js) : téléphone enregistré
  // s'il est déjà autorisé. L'autorisation se demande plus tard, au toucher de
  // « Me prévenir » (écran de commande confirmée, OrderTracker.js). Une
  // notification touchée avant la fin du chargement s'ouvre ici. Déconnexion :
  // la destination en attente n'est plus pour ce compte.
  const etaitConnecte = React.useRef(false);
  const etaitInvite = React.useRef(false);
  React.useEffect(() => {
    definirConnexion(isAuth === true);
    if (isAuth === true) {
      enregistrerAppareil().catch(() => {});
      consommerDestination();
      synchroniser({ reessayer: true });
      // Connexion faite par-dessus un onglet : il ne reprend pas le focus, « Ma liste » se charge ici.
      if (etaitInvite.current) DeviceEventEmitter.emit('AUTH_OK');
    } else if (isAuth === false && etaitConnecte.current) {
      oublierDestination();
    }
    etaitConnecte.current = isAuth === true;
    etaitInvite.current = isAuth === false;
    if (isAuth !== true) return undefined;
    // Retour au premier plan (autorisation accordée dans les réglages, envoi
    // précédent échoué, ligne révoquée par le serveur) : nouvel enregistrement.
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') return;
      enregistrerAppareil();
      consommerDestination();
      synchroniser({ reessayer: true });
    });
    // Panier commun avec Pearl Streets : gestes faits hors ligne envoyés dès que le réseau revient.
    const finReseau = suivreReseau();
    // Langue changée : le serveur l'apprend (titres des notifications).
    const surLangue = () => { enregistrerAppareil(); };
    i18nApp.on('languageChanged', surLangue);
    return () => { sub.remove(); finReseau(); i18nApp.off('languageChanged', surLangue); };
  }, [isAuth]);

  // Mises à jour OTA appliquées dès ce lancement quand c'est rapide (voir services/otaRapide.js),
  // module chargé et vérification lancée une fois l'écran affiché.
  React.useEffect(() => {
    let arret = null;
    const tache = InteractionManager.runAfterInteractions(() => {
      try { arret = require("../services/otaRapide").demarrerOtaRapide(AppState); } catch (e) {}
    });
    return () => { tache.cancel(); if (typeof arret === 'function') arret(); };
  }, []);

  React.useEffect(() => {
    // Chaque étape a son filet : en cas d'échec, valeurs par défaut (non connecté, langue de
    // l'appareil, EUR). Au-delà de DEMARRAGE_MAX_MS, l'écran de chargement est levé quoi qu'il arrive.
    const delai = setTimeout(() => {
      setNeedLangChoice((avant) => (avant === null ? false : avant));
    }, DEMARRAGE_MAX_MS);
    const delaiSession = setTimeout(() => {
      setPremierChoix((avant) => (avant === null ? false : avant));
      setIsAuth((avant) => (avant === null ? false : avant));
    }, DEMARRAGE_SESSION_MAX_MS);
    (async () => {
      // Lectures indépendantes lancées ensemble (avant : 5 attentes en série).
      // La session reste lue APRÈS sa purge éventuelle ; la synchro des menus
      // comme les rappels démarrent après le premier écran (onReady), donc
      // toujours après la purge.
      const lectureSession = (async () => {
        try { await purgerSessionSiNonConservee(); } catch (e) {}
        return lireSessionDemarrage(() => getSecureItem(KEY_AUTH));
      })();
      const purgeAnciensComptes = (async () => { try { await purgeLegacyLocalAccounts(); } catch (e) {} })();
      const lectureLangue = AsyncStorage.getItem('APP_LANGUAGE').then((v) => ({ ok: true, v }), () => ({ ok: false, v: null }));
      const lectureDevise = AsyncStorage.getItem('APP_CURRENCY').catch(() => null);
      const lectureChoix = lectureLangue.then((l) => premierChoixAMontrer(l.ok && !l.v));
      const [{ raw, illisible }, langue, savedCurLu, choix] = await Promise.all([lectureSession, lectureLangue, lectureDevise, lectureChoix, purgeAnciensComptes]);
      setPremierChoix((avant) => (avant === null ? choix : avant));
      // 1er lancement = aucune langue enregistrée → on présentera le choix de langue.
      // Lecture impossible : langue de l'appareil, sans écran de choix.
      const besoinLangue = langue.ok ? !langue.v : false;
      setNeedLangChoice((avant) => (avant === null ? besoinLangue : avant));
      // Restaure la devise choisie AVANT de lever l'écran de chargement (setIsAuth) :
      // sinon un utilisateur non-EUR voit une frame de prix en € (taux 1) au cold boot.
      try {
        const savedCur = savedCurLu;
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
      sessionIllisible.current = illisible;
      setIsAuth((avant) => (avant === true ? true : !!raw && !sessionExpiree.current));
      clearTimeout(delai);
      clearTimeout(delaiSession);
    })();
    return () => { clearTimeout(delai); clearTimeout(delaiSession); };
  }, []);

  // Même fonction à chaque rendu : l'onglet Profil n'est pas redessiné pour rien.
  const surDeconnexion = React.useCallback(() => setIsAuth(false), []);

  const deviseValeur = React.useMemo(() => ({ currency, setCurrency, fmtPrice }), [currency, setCurrency, fmtPrice]);

  if (isAuth === null || needLangChoice === null) {
    return (
      <MargesCotes>
        <StatusBar style={SOMBRE ? "light" : "dark"} />
        <SqueletteDemarrage />
      </MargesCotes>
    );
  }

  if (needLangChoice) {
    return <MargesCotes><AuMilieu><StatusBar style={SOMBRE ? "light" : "dark"} /><FirstLaunchLanguage onDone={() => setNeedLangChoice(false)} /></AuMilieu></MargesCotes>;
  }

  // Une seule fois par appareil (lib/premierChoix.js) ; l'onglet choisi s'ouvre dès que la navigation est prête.
  if (premierChoix) {
    return (
      <MargesCotes><AuMilieu><StatusBar style={SOMBRE ? "light" : "dark"} /><RecepteurPartage />
        <PremierChoix connecte={isAuth === true} onFini={(onglet) => { if (onglet) ongletApresRechargement = Promise.resolve(onglet); setPremierChoix(false); }} />
      </AuMilieu></MargesCotes>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <StatusBar style={SOMBRE ? "light" : "dark"} />
    <RecepteurPartage />
    <React.Fragment key={numeroTheme}>
    <CurrencyContext.Provider value={deviseValeur}>
      <DeuxEcrans>
      <MargesCotes>
      <FiletErreur>
      <NavigationContainer ref={navRef} linking={LIENS} initialState={etatNavSansPrecharges(etatNav.current)} onStateChange={(e) => { etatNav.current = e; noterOnglet(e); }} onReady={() => { ouvrirMenusDepuisLien(); ouvrirOngletApresRechargement(); ouvrirMenusDepuisRappel(); ouvrirMuscuDepuisRepos(); if (!navPreteUneFois.current) { navPreteUneFois.current = true; ouvrirMuscuEnCours(); } consommerDestination(); prechargerOnglets(isAuth === false); demarrerServicesDifferes(i18nApp); ouvrirPartageEnAttente(); try { noterOnglet(navRef.current && navRef.current.getRootState()); } catch (e) {} }} theme={navTheme}>
        <MainNavigator onLogout={surDeconnexion} isAuth={isAuth} />
      </NavigationContainer>
      </FiletErreur>
      </MargesCotes>
      <Modal key={authNumero} figer visible={authVisible} animationType="slide" onShow={() => { authEtat.current.montree = true; }} onRequestClose={() => {
        if (authRetour.current && authRetour.current()) return;
        oublierModeAuth(); setAuthVisible(false);
      }}>
        <AuthScreen
          key={authSignup ? 'signup' : 'login'}
          retourRef={authRetour}
          onLogin={() => { oublierModeAuth(); setIsAuth(true); setAuthVisible(false); }}
          onClose={() => { oublierModeAuth(); setAuthVisible(false); }}
        />
      </Modal>
      {/* Sans compte, au premier lancement : « Continuer avec Pearl Streets » (components/auth/PopupPearlStreets.js). */}
      <PopupPearlStreets
        actif={isAuth === false && !authVisible && !authPrevue && invitationVue === false}
        onEmail={() => ouvrirAuth(false, true)}
      />
      </DeuxEcrans>
      <PorteInvitation isAuth={isAuth} occupe={authVisible || authPrevue} onConnexion={() => ouvrirAuth(false, true)} onEtat={surInvitation} />
      {/* Hors connexion : bandeau discret en haut, sous la barre d'état (lib/natif/reseau.js). */}
      <BandeauHorsConnexion />
    </CurrencyContext.Provider>
    </React.Fragment>
    </GestureHandlerRootView>
  );
}
