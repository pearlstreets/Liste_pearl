import React from "react";
import { useTranslation } from 'react-i18next';
import { DeviceEventEmitter, InteractionManager, View } from 'react-native';
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "../components/ui/IoniconsSens";
import { MenusPartage } from "../components/menus/MenusPartage";
import TabLabel from "../components/menus/TabLabel";
import { THEME } from "../components/commun/theme";
import { MARCHE } from "../components/ui/marche";
import { SOMBRE } from "../components/ui/apparence";
import { KEY_CART } from "../lib/constants";
import { ROUTE_ACHETER, ROUTE_ACCUEIL, ANCIENNES_ROUTES, routeurOnglets, compterPanier } from "./onglets";
import ListScreen from "../screens/list/ListScreen";
import FiletErreur from "../components/ui/FiletErreur";
// Chargés dès le démarrage pour leurs écouteurs de niveau module, qui doivent exister même
// tant que les onglets qui les utilisent ne sont pas chargés : demandes adressées à Acheter
// (Favoris, Mes commandes) et effacement des recherches récentes à la déconnexion.
import "../screens/shop/attentesAcheter";
import "../lib/rechercheGlobale";

// Démarrage rapide : seul l'onglet d'ouverture (Ma Liste) est chargé avec l'app. Les autres
// onglets (et tout ce qu'ils importent : Panier, Stripe, cartes, moteur des Menus et de Muscu)
// sont chargés à leur premier affichage, au préchargement d'après le démarrage (Racine) ou
// par prechaufferOnglets ; avant, ils l'étaient tous avant la première image (≈ 1 000 modules).
const ECRANS = {
  acheter: () => require("../screens/shop/AcheterScreen").default,
  menus: () => require("../components/menus/MenusScreen").default,
  muscu: () => require("../components/menus/MuscuOnglet").default,
  profile: () => require("../screens/profile/ProfileScreen").default,
};
// Chargement fait au rendu, sous le filet de l'onglet : une erreur de chargement n'emporte que lui.
const paresseux = (charger) => function EcranParesseux(props) {
  const Ecran = charger();
  return <Ecran {...props} />;
};
const AcheterScreen = paresseux(ECRANS.acheter);
const FakeProfileScreen = paresseux(ECRANS.profile);

// Modules des onglets non préchargés par Racine (Menus, Muscu : leur montage déclenche du
// métier) chargés sans montage, un par un, une fois l'app calme : leur première ouverture
// reste instantanée. Une erreur ici est ignorée : elle reparaît au rendu, sous le filet.
export function prechaufferOnglets(planifier = setTimeout) {
  ["menus", "muscu"].forEach((nom, i) => {
    planifier(() => {
      try { ECRANS[nom](); } catch {}
    }, i * 600);
  });
  // Données du moteur Menus (recettes, catalogue, titres) préparées en tranches courtes au repos :
  // preloadMenusData est mémoïsée par langue, le provider des Menus reprend la même promesse.
  planifier(() => {
    InteractionManager.runAfterInteractions(() => {
      try {
        require("../lib/menus/prechauffage").prechaufferMenus();
      } catch {}
    });
  }, 1800);
}

const Tab = createBottomTabNavigator();

// Chaque onglet dans son filet : une erreur d'affichage n'emporte que cet onglet (Réessayer le remonte).
const avecFilet = (Ecran) => function EcranProtege(props) {
  return <FiletErreur><Ecran {...props} /></FiletErreur>;
};
const ListeProtegee = avecFilet(ListScreen);
const MenusProtege = avecFilet(paresseux(ECRANS.menus));
const MuscuProtege = avecFilet(paresseux(ECRANS.muscu));
// Acheter (avec le Panier) et Profil reçoivent des props du navigateur :
// mémorisés, ils ne sont redessinés que quand ces props changent.
const AcheterProtege = React.memo(function AcheterProtege({ isAuth, cartCount }) {
  return <FiletErreur><AcheterScreen isAuth={isAuth} cartCount={cartCount} /></FiletErreur>;
});
const ProfilProtege = React.memo(function ProfilProtege({ onLogout, isAuth }) {
  return <FiletErreur><FakeProfileScreen onLogout={onLogout} isAuth={isAuth} /></FiletErreur>;
});

// Anciens onglets 'products', 'shops' et 'cart' : écrans cachés de la barre.
// navigate('products' | 'shops' | 'cart', params) est réécrit par le routeur des
// onglets vers Acheter et son segment (routeurOnglets, app/onglets.js) ; ces
// écrans ne servent plus qu'à un état de navigation restauré qui les affiche :
// ils ouvrent aussitôt Acheter sur le bon segment, paramètres compris.
const redirection = (segment) => function AncienOnglet({ navigation, route }) {
  useFocusEffect(React.useCallback(() => {
    try { navigation.navigate(ROUTE_ACHETER, { ...(route.params || {}), segment, n: Date.now() }); } catch {}
  }, [navigation, route.params]));
  return <View style={{ flex: 1, backgroundColor: THEME.bg }} />;
};
const AncienProduits = redirection(ANCIENNES_ROUTES.products);
const AncienneBoutiques = redirection(ANCIENNES_ROUTES.shops);
const AncienPanier = redirection(ANCIENNES_ROUTES.cart);
// Onglet Accueil retiré de la barre (demande du user, 15/12/2026) : la route reste pour les liens
// pearl-list://accueil, notifications et états restaurés, et ouvre aussitôt Ma Liste.
const AncienAccueil = function AncienAccueil({ navigation }) {
  useFocusEffect(React.useCallback(() => {
    try { navigation.navigate('myList'); } catch {}
  }, [navigation]));
  return <View style={{ flex: 1, backgroundColor: THEME.bg }} />;
};
const CACHE = { headerShown: false, tabBarButton: () => null, tabBarItemStyle: { display: 'none' } };

export default function MainNavigator({ onLogout, isAuth }) {
  const { t } = useTranslation();
  // Barre du bas : la zone sûre est comptée UNE seule fois (ni marge fixe en plus, ni bouton sous la barre système).
  const insetBas = Math.max(useSafeAreaInsets().bottom, 8);

  // Compteur du panier pour le badge de l'onglet Acheter et son segment Panier (source : KEY_CART).
  const [cartCount, setCartCount] = React.useState(0);
  React.useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY_CART);
        const n = raw ? compterPanier(raw) : 0;
        if (mounted) setCartCount(n);
      } catch (e) { if (mounted) setCartCount(0); }
    };
    load();
    // CART_UPDATED = ajout externe (recharge aussi l'écran Panier) ; CART_COUNT_CHANGED
    // = mutation interne au Panier (badge seul, ne recharge PAS l'écran pour préserver
    // la sélection de l'utilisateur). Le badge écoute les deux.
    const sub = DeviceEventEmitter.addListener('CART_UPDATED', load);
    const sub2 = DeviceEventEmitter.addListener('CART_COUNT_CHANGED', load);
    return () => { mounted = false; sub.remove(); sub2.remove(); };
  }, []);

  const ICONS = {
    [ROUTE_ACCUEIL]: { focused: "home", unfocused: "home-outline" },
    "profile": { focused: "person", unfocused: "person-outline" },
    "myList": { focused: "reorder-three", unfocused: "reorder-three-outline" },
    // Optimiseur = comparaison de prix (icône distincte du Panier)
    "menus": { focused: "restaurant", unfocused: "restaurant-outline" },
    "acheter": { focused: "storefront",      unfocused: "storefront-outline" },
    "muscu": { focused: "barbell", unfocused: "barbell-outline" }
  };

  const getTabName = (key) => {
    const tabNames = {
      [ROUTE_ACCUEIL]: t('tabs.accueil'),
      myList: t('tabs.myList'),
      menus: t('tabs.menus'),
      acheter: t('tabs.acheter'),
      muscu: t('tabs.muscu'),
      profile: t('tabs.profile')
    };
    return tabNames[key] || key;
  };

  return (
    <MenusPartage>
    <Tab.Navigator
      // Retour Android : onglet précédent, plus toujours Ma Liste.
      backBehavior="history"
      // Anciens onglets (Panier, Produits, Boutiques) : Acheter et son segment, sans détour par l'historique.
      UNSTABLE_router={routeurOnglets}
      screenOptions={({ route }) => ({
        headerShown: true,
        headerTitleAlign: "center",
        headerTitle: getTabName(route.name),
        tabBarLabel: ({ color, position }) => <TabLabel label={getTabName(route.name)} color={color} position={position} />,
        tabBarActiveTintColor: SOMBRE ? MARCHE.accent : MARCHE.ink,
        tabBarInactiveTintColor: MARCHE.muted,
        tabBarIconStyle: { height: 32, minHeight: 32 },
        tabBarStyle: { height: 64 + insetBas, paddingTop: 6, paddingBottom: insetBas, backgroundColor: MARCHE.ongletsFond, borderTopColor: MARCHE.ongletsContour, borderTopWidth: 1, elevation: 0 },
        tabBarIcon: ({ focused, color, size }) => {
          const iconSet = ICONS[route.name] || { focused:"ellipse", unfocused:"ellipse-outline" };
          const name = focused ? iconSet.focused : iconSet.unfocused;
          // Onglet actif, même vert fluo que les boutons : en sombre l'icône et le
          // libellé sont vert fluo (maquette) avec le petit point ; en clair, le vert
          // fluo étant illisible en trait fin sur blanc, l'icône foncée est posée
          // sur un rond vert fluo (choix du user le 12/12/2026), comme sur un bouton.
          if (focused && !SOMBRE) {
            return (
              <View style={{ width: 32, height: 32, borderRadius: 16, flexShrink: 0, backgroundColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={name} size={20} color={MARCHE.surAccent} />
              </View>
            );
          }
          return (
            <View style={{ alignItems: 'center' }}>
              <Ionicons name={name} size={24} color={color} />
              {focused ? <View style={{ position: 'absolute', top: -9, width: 5, height: 5, borderRadius: 2.5, backgroundColor: MARCHE.accent }} /> : null}
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="myList" component={ListeProtegee} options={{ headerShown: false }} />
      {/* freezeOnBlur par onglet, pas partout : un onglet gelé garde son état et ses écouteurs, ses mises à jour
          sont appliquées au retour. Un onglet encore « préchargé » n'est jamais gelé (shouldFreeze du
          navigateur), le rendu d'arrière-plan est donc gardé. Ma Liste (synchro), Menus et Muscu (minuteurs,
          audio de séance) restent hors du gel. */}
      <Tab.Screen name="acheter" options={{ headerShown: false, freezeOnBlur: true, tabBarBadge: cartCount > 0 ? cartCount : undefined, tabBarBadgeStyle: { top: -5, end: -8, backgroundColor: MARCHE.jaune, color: MARCHE.surAccent } }}>{() => <AcheterProtege isAuth={isAuth} cartCount={cartCount} />}</Tab.Screen>
      <Tab.Screen name="menus" component={MenusProtege} options={{ headerShown: false }} />
      <Tab.Screen name="muscu" component={MuscuProtege} options={{ headerShown: false }} />
      <Tab.Screen name="profile" options={{ headerShown: false, freezeOnBlur: true }}>{() => <ProfilProtege onLogout={onLogout} isAuth={isAuth} />}</Tab.Screen>
      <Tab.Screen name="products" component={AncienProduits} options={CACHE} />
      <Tab.Screen name="shops" component={AncienneBoutiques} options={CACHE} />
      <Tab.Screen name="cart" component={AncienPanier} options={CACHE} />
      <Tab.Screen name={ROUTE_ACCUEIL} component={AncienAccueil} options={CACHE} />
    </Tab.Navigator>
    </MenusPartage>
  );
}
