import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, DeviceEventEmitter } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import Modal from "../../components/DeuxEcrans";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME, INSET_BAS } from "../../components/commun/theme";
import {
  SEGMENT_COMPARER, SEGMENT_BOUTIQUES, SEGMENT_PANIER, SOURCE_LISTE, SOURCE_MENUS,
  segmentValable, sourceDemandee, vueDemandee, segmentDOuverture, allerA, compterPanier,
} from "../../app/onglets";
import { KEY_CART, KEY_SELECTED } from "../../lib/constants";
import { peekShops, loadShops } from "../../lib/shopsCache";
import { requestOpenShop } from "../../lib/openShop";
import ProductsScreen from "./ProductsScreen";
import ShopsScreen from "./ShopsScreen";
import FavoritesScreen from "./FavoritesScreen";
import RayonsScreen from "./rayons/RayonsScreen";
import CartScreen from "../cart/CartScreen";
import FocusDuSegment from "./FocusDuSegment";
import FiletErreur from "../../components/ui/FiletErreur";
import BoutonPanierFlottant from "../cart/parcours/BoutonPanierFlottant";
import { AvecMenus } from "../../components/menus/MenusPartage";
import { useMenus } from "../../components/menus/MenusContext";
import useT from "../../components/menus/useT";
import { Chip, ErrorBox, Loading } from "../../components/menus/ui";
import Onboarding from "../../components/menus/Onboarding";
import ShoppingScreen from "../../components/menus/ShoppingScreen";
import { creerStyles } from '../../components/ui/apparence';

// Onglet « Acheter » : segments « Comparer » (ancien onglet Produits), « Boutiques »
// (ancien onglet Boutiques) et « Panier » (ancien onglet Panier). « Comparer » a
// deux sources : Ma liste (ProductsScreen) et Menus (les courses du menu de la
// semaine, ShoppingScreen, sur le fournisseur Menus UNIQUE de MenusPartage).
// Chaque écran n'est monté qu'à sa première ouverture (segment ou source choisi,
// ou demandé par les paramètres de la route), puis gardé : la sélection de
// l'utilisateur survit au changement de segment. Une boutique demandée depuis
// Menus (lib/openShop) est prise au montage de ShopsScreen (takePendingShop).
// Le cœur en haut ouvre les Favoris ; les Rayons s'ouvrent depuis Boutiques
// (onOpenRayons) et depuis « Ajouter des produits » du Panier. Une seule barre
// « Voir le panier » pour Comparer et Boutiques, sous l'écran (jamais par-dessus
// leurs boutons du bas), tant que le panier n'est pas vide.

// Demande d'ouverture des Favoris arrivée avant le montage de l'onglet.
let favorisEnAttente = false;
DeviceEventEmitter.addListener('OUVRIR_FAVORIS', () => { favorisEnAttente = true; });
// « Mes commandes » demandé par le Profil (navigate('cart') puis l'évènement
// 350 ms après) : si le Panier n'était pas encore monté, l'évènement est rejoué
// juste après son montage (sinon l'écouteur du Panier l'a déjà reçu).
const EVT_MES_COMMANDES = 'OUVRIR_MES_COMMANDES';
// Heure de la demande : périmée après quelques secondes (navigation ratée), elle n'est plus rejouée.
const DELAI_MES_COMMANDES = 5000;
let commandesEnAttente = 0;
DeviceEventEmitter.addListener(EVT_MES_COMMANDES, () => { commandesEnAttente = Date.now(); });
function RejouerMesCommandes() {
  React.useEffect(() => {
    // Écouteur d'abord : il passe après celui du module, la demande rejouée ne reste pas en attente.
    const sub = DeviceEventEmitter.addListener(EVT_MES_COMMANDES, () => { commandesEnAttente = 0; });
    if (commandesEnAttente && Date.now() - commandesEnAttente < DELAI_MES_COMMANDES) {
      try { DeviceEventEmitter.emit(EVT_MES_COMMANDES); } catch {}
    }
    commandesEnAttente = 0;
    return () => sub.remove();
  }, []);
  return null;
}

// Bouton d'un segment, défini hors du rendu (ses icônes ne sont pas démontées à chaque rendu).
// Trois segments et un bouton sur une ligne : l'icône n'est montrée que sur le segment
// choisi, le libellé rétrécit un peu si besoin (13 langues).
const BoutonSegment = React.memo(function BoutonSegment({ valeur, icone, libelle, on, onChoisir }) {
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={() => onChoisir(valeur)} style={[styles.segBtn, on && styles.segBtnOn]}
      accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={libelle}>
      {on ? <Ionicons name={icone} size={16} color={MARCHE.surAccent} style={styles.segIcone} /> : null}
      <Text style={[styles.segTxt, on && styles.segTxtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{libelle}</Text>
    </TouchableOpacity>
  );
});

// Courses du menu (source « Menus » de Comparer) : mêmes états que l'onglet Menus
// (erreur avec Réessayer, chargement, présentation à faire) avant la liste.
function CoursesContenu({ navigation, vue }) {
  const t = useT();
  const m = useMenus();
  const ouvrirSemaine = React.useCallback(() => {
    allerA(navigation, 'menus', { segment: 'week', n: Date.now() });
  }, [navigation]);
  if (m && m.loadError) {
    return <View style={styles.pane}><ErrorBox text={t('week.error')} onRetry={m.reload} /></View>;
  }
  if (!m || !m.ready) return <View style={styles.pane}><Loading /></View>;
  if (!m.onboarded) return <Onboarding />;
  return <ShoppingScreen navigation={navigation} onOpenPlan={ouvrirSemaine} vueDemandee={vue} />;
}
function CoursesDuMenu(props) {
  return <AvecMenus><CoursesContenu {...props} /></AvecMenus>;
}

const AcheterScreen = ({ isAuth, cartCount }) => {
  const { t } = useTranslation();
  const route = useRoute();
  const params = route && route.params ? route.params : undefined;
  // Segment demandé par la route, sinon décidé à l'ouverture (null le temps de lire le panier).
  const [segment, setSegment] = React.useState(() => segmentValable(params && params.segment, null));
  const [source, setSource] = React.useState(() => sourceDemandee(params) || SOURCE_LISTE);
  // Vue des courses demandée (bandeau des promotions de Ma semaine : « Par recette »).
  const [vueCourses, setVueCourses] = React.useState(() => vueDemandee(params));
  // Écrans déjà montés ('comparer:liste', 'comparer:menus', 'boutiques', 'panier') : montés à la demande, puis gardés.
  const [montes, setMontes] = React.useState({});
  const cleMontage = segment === SEGMENT_COMPARER ? `${SEGMENT_COMPARER}:${source}` : segment;
  if (cleMontage && !montes[cleMontage]) setMontes((m) => ({ ...m, [cleMontage]: true }));
  const [favVisible, setFavVisible] = React.useState(false);
  // Écran « Rayons » (recherche dans les produits des boutiques proches).
  const [rayonsVisible, setRayonsVisible] = React.useState(false);
  const navigation = useNavigation();
  // Incrémenté à la fermeture des Favoris : les deux écrans relisent leurs favoris.
  const [favTick, setFavTick] = React.useState(0);

  // Ouverture sans segment demandé : Boutiques si le panier est vide et qu'aucune
  // sélection n'attend dans Comparer, sinon Comparer. Une demande arrivée entre-temps l'emporte.
  React.useEffect(() => {
    if (segment) return undefined;
    let vivant = true;
    Promise.all([AsyncStorage.getItem(KEY_CART), AsyncStorage.getItem(KEY_SELECTED)])
      .then(([panier, selection]) => segmentDOuverture(panier, selection))
      .catch(() => SEGMENT_COMPARER)
      .then((s) => { if (vivant) setSegment((cur) => cur || s); });
    return () => { vivant = false; };
    // Une seule fois, à l'ouverture de l'onglet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // navigate('acheter', { segment, source, vue, n }) ou ancienne route 'products' / 'shops' / 'cart'.
  React.useEffect(() => {
    if (!params) return;
    const seg = segmentValable(params.segment, null);
    if (seg) setSegment(seg);
    const src = sourceDemandee(params);
    if (src) setSource(src);
    const v = vueDemandee(params);
    if (v) setVueCourses(v);
  }, [params]);

  const fermerFavoris = () => { setFavVisible(false); setFavTick((n) => n + 1); };
  const fermerRayons = () => { setRayonsVisible(false); setFavTick((n) => n + 1); };
  const ouvrirRayons = React.useCallback(() => setRayonsVisible(true), []);
  const ouvrirPanier = React.useCallback(() => setSegment(SEGMENT_PANIER), []);

  // Carte d'une boutique favorite : ferme les Favoris, passe sur Boutiques puis
  // ouvre sa fiche une fois la modale fermée (deux modales à la suite sur iOS).
  const minuterie = React.useRef(null);
  React.useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current); }, []);
  const ouvrirBoutiqueFavorite = (nom) => {
    fermerFavoris();
    setSegment(SEGMENT_BOUTIQUES);
    if (minuterie.current) clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => {
      minuterie.current = null;
      const trouver = (liste) => (Array.isArray(liste) ? liste : []).find((s) => s && s.name === nom);
      const deja = trouver(peekShops('product_purchase'));
      if (deja) { requestOpenShop(deja); return; }
      loadShops('product_purchase').then((liste) => { const s = trouver(liste); if (s) requestOpenShop(s); }).catch(() => {});
    }, 400);
  };

  // Ligne « Favoris » du Profil (EVT_OUVRIR_FAVORIS) : ouvre les Favoris.
  // L'onglet peut ne pas être monté quand l'évènement part : la demande gardée
  // par l'écouteur du module est aussi prise au montage.
  React.useEffect(() => {
    const ouvrir = () => { favorisEnAttente = false; setFavVisible(true); };
    if (favorisEnAttente) ouvrir();
    const sub = DeviceEventEmitter.addListener('OUVRIR_FAVORIS', ouvrir);
    return () => sub.remove();
  }, []);

  // Bande « Voir le panier » : même source que BoutonPanierFlottant (KEY_CART relu aux
  // mêmes évènements), pour ne jamais réserver une bande vide quand le bouton est caché.
  const [nbStocke, setNbStocke] = React.useState(0);
  React.useEffect(() => {
    let vivant = true;
    const relire = () => {
      AsyncStorage.getItem(KEY_CART)
        .then((raw) => {
          let arr = [];
          try { arr = raw ? JSON.parse(raw) : []; } catch { arr = []; }
          const n = compterPanier(Array.isArray(arr) ? arr.filter(Boolean) : []);
          if (vivant) setNbStocke(n);
        })
        .catch(() => {});
    };
    relire();
    const a = DeviceEventEmitter.addListener('CART_UPDATED', relire);
    const b = DeviceEventEmitter.addListener('CART_COUNT_CHANGED', relire);
    return () => { vivant = false; a.remove(); b.remove(); };
  }, []);

  const nbPanier = Number(cartCount) > 0 ? Number(cartCount) : 0;
  const libellePanier = nbPanier > 0 ? `${t('achats.panier')} (${nbPanier})` : t('achats.panier');
  const surComparer = segment === SEGMENT_COMPARER;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.segment}>
          <BoutonSegment valeur={SEGMENT_COMPARER} icone="pricetags" libelle={t('acheter.comparer')} on={surComparer} onChoisir={setSegment} />
          <BoutonSegment valeur={SEGMENT_BOUTIQUES} icone="storefront" libelle={t('tabs.shops')} on={segment === SEGMENT_BOUTIQUES} onChoisir={setSegment} />
          <BoutonSegment valeur={SEGMENT_PANIER} icone="bag-handle" libelle={libellePanier} on={segment === SEGMENT_PANIER} onChoisir={setSegment} />
        </View>
      </View>
      {/* Comparer : choix de la source à gauche, cœur des Favoris à droite. Dans Boutiques, les Favoris
          sont une puce de la ligne des filtres ; dans le Panier, ils restent dans Comparer, Boutiques et Profil. */}
      {surComparer ? (
      <View style={styles.ligne2}>
        <View style={styles.sources} accessibilityRole="tablist">
          <Chip small icon="list" label={t('tabs.myList')} on={source === SOURCE_LISTE} onPress={() => setSource(SOURCE_LISTE)} />
          <Chip small icon="restaurant-outline" label={t('tabs.menus')} on={source === SOURCE_MENUS} onPress={() => setSource(SOURCE_MENUS)} />
        </View>
        <TouchableOpacity onPress={() => setFavVisible(true)} style={styles.favBtn}
          accessibilityRole="button" accessibilityLabel={t('tabs.favorites')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
          <Ionicons name="heart-outline" size={20} color={THEME.ink} />
        </TouchableOpacity>
      </View>
      ) : null}
      {montes[`${SEGMENT_COMPARER}:${SOURCE_LISTE}`] ? (
        <View style={[styles.pane, !(surComparer && source === SOURCE_LISTE) && styles.cache]}>
          <ProductsScreen integre sansTitre actif={surComparer && source === SOURCE_LISTE} favTick={favTick} />
        </View>
      ) : null}
      {montes[`${SEGMENT_COMPARER}:${SOURCE_MENUS}`] ? (
        <View style={[styles.pane, !(surComparer && source === SOURCE_MENUS) && styles.cache]}>
          <FiletErreur>
            <FocusDuSegment actif={surComparer && source === SOURCE_MENUS}>
              <CoursesDuMenu navigation={navigation} vue={vueCourses} />
            </FocusDuSegment>
          </FiletErreur>
        </View>
      ) : null}
      {montes[SEGMENT_BOUTIQUES] ? (
        <View style={[styles.pane, segment !== SEGMENT_BOUTIQUES && styles.cache]}>
          <ShopsScreen integre sansTitre masquerBarreLocale actif={segment === SEGMENT_BOUTIQUES} favTick={favTick} onOpenRayons={ouvrirRayons} onOpenFavoris={() => setFavVisible(true)} />
        </View>
      ) : null}
      {montes[SEGMENT_PANIER] ? (
        <View style={[styles.pane, segment !== SEGMENT_PANIER && styles.cache]}>
          <FiletErreur>
            <FocusDuSegment actif={segment === SEGMENT_PANIER}>
              <CartScreen integre isAuth={isAuth} />
            </FocusDuSegment>
          </FiletErreur>
          <RejouerMesCommandes />
        </View>
      ) : null}
      {!segment ? <View style={styles.pane} /> : null}
      {segment && segment !== SEGMENT_PANIER && nbStocke > 0 ? (
        <View style={styles.barrePanier}>
          <BoutonPanierFlottant bas={8 - INSET_BAS} onPress={ouvrirPanier} />
        </View>
      ) : null}
      {favVisible ? (
        <Modal visible animationType="slide" onRequestClose={fermerFavoris}>
          <FavoritesScreen onClose={fermerFavoris} onOpenShop={ouvrirBoutiqueFavorite} />
        </Modal>
      ) : null}
      {rayonsVisible ? (
        <Modal visible animationType="slide" onRequestClose={fermerRayons}>
          <RayonsScreen
            onFermer={fermerRayons}
            onVoirPanier={() => { fermerRayons(); setSegment(SEGMENT_PANIER); }}
          />
        </Modal>
      ) : null}
    </SafeAreaView>
  );
};

const styles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 4 },
  segment: { flex: 1, flexDirection: 'row', backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, borderRadius: RAYON.segment, padding: 4 },
  segBtn: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit - 4, borderRadius: RAYON.segmentInterieur, paddingHorizontal: 8 },
  segBtnOn: { backgroundColor: MARCHE.accent },
  segTxt: { ...TYPO.boutonPetit, color: THEME.muted, flexShrink: 1 },
  segIcone: { marginRight: 6 },
  segTxtOn: { color: MARCHE.surAccent },
  favBtn: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  pane: { flex: 1 },
  cache: { display: 'none' },
  // Choix de la source de Comparer : Ma liste ou Menus.
  ligne2: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 4, paddingBottom: 4 },
  sources: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  // Barre « Voir le panier » sous l'écran : la zone sûre du bas est déjà comptée par la barre d'onglets.
  barrePanier: { height: TAILLES.bouton + 16, backgroundColor: THEME.bg },
}));

export default AcheterScreen;
