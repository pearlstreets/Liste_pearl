import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, DeviceEventEmitter } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import Modal from "../../components/DeuxEcrans";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { SEGMENT_COMPARER, SEGMENT_BOUTIQUES, SEGMENT_PANIER, segmentValable } from "../../app/onglets";
import { peekShops, loadShops } from "../../lib/shopsCache";
import { requestOpenShop } from "../../lib/openShop";
import ProductsScreen from "./ProductsScreen";
import ShopsScreen from "./ShopsScreen";
import FavoritesScreen from "./FavoritesScreen";
import RayonsScreen from "./rayons/RayonsScreen";
import CartScreen from "../cart/CartScreen";
import FocusDuSegment from "./FocusDuSegment";
import FiletErreur from "../../components/ui/FiletErreur";
import { creerStyles } from '../../components/ui/apparence';

// Onglet « Acheter » : segments « Comparer ma liste » (ancien onglet Produits),
// « Boutiques » (ancien onglet Boutiques) et « Panier » (ancien onglet
// Panier). Les écrans restent montés, seul celui du segment choisi est affiché :
// PRODUCTS_RESET et l'ouverture d'une boutique depuis Menus (lib/openShop)
// continuent d'arriver à l'écran visé. Le Panier n'est monté qu'à sa première
// ouverture (reprise d'un paiement en attente au montage, écran lourd), puis
// gardé : la sélection de l'utilisateur survit au changement de segment.
// Le cœur en haut ouvre les Favoris.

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

const AcheterScreen = ({ isAuth, cartCount }) => {
  const { t } = useTranslation();
  const route = useRoute();
  const demande = route && route.params ? route.params.segment : undefined;
  const nonce = route && route.params ? route.params.n : undefined;
  const [segment, setSegment] = React.useState(segmentValable(demande, SEGMENT_COMPARER));
  // Panier monté à sa première ouverture, puis gardé.
  const [panierMonte, setPanierMonte] = React.useState(segment === SEGMENT_PANIER);
  if (segment === SEGMENT_PANIER && !panierMonte) setPanierMonte(true);
  const [favVisible, setFavVisible] = React.useState(false);
  // Écran « Rayons » (recherche dans les produits des boutiques proches).
  const [rayonsVisible, setRayonsVisible] = React.useState(false);
  const navigation = useNavigation();
  // Incrémenté à la fermeture des Favoris : les deux écrans relisent leurs favoris.
  const [favTick, setFavTick] = React.useState(0);

  // navigate('acheter', { segment }) ou ancienne route 'products' / 'shops' / 'cart'.
  React.useEffect(() => {
    if (segmentValable(demande, null)) setSegment(demande);
  }, [demande, nonce]);

  const fermerFavoris = () => { setFavVisible(false); setFavTick((n) => n + 1); };

  // Carte d'une boutique favorite : ferme les Favoris, passe sur Boutiques puis
  // ouvre sa fiche une fois la modale fermée (deux modales à la suite sur iOS).
  const ouvrirBoutiqueFavorite = (nom) => {
    fermerFavoris();
    setSegment(SEGMENT_BOUTIQUES);
    setTimeout(() => {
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

  // Trois segments et deux boutons sur une ligne : l'icône n'est montrée que sur
  // le segment choisi, le libellé rétrécit un peu si besoin (13 langues).
  const Bouton = ({ valeur, icone, libelle }) => {
    const on = segment === valeur;
    return (
      <TouchableOpacity activeOpacity={0.8} onPress={() => setSegment(valeur)} style={[styles.segBtn, on && styles.segBtnOn]}
        accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={libelle}>
        {on ? <Ionicons name={icone} size={16} color={MARCHE.surAccent} style={styles.segIcone} /> : null}
        <Text style={[styles.segTxt, on && styles.segTxtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{libelle}</Text>
      </TouchableOpacity>
    );
  };
  const nbPanier = Number(cartCount) > 0 ? Number(cartCount) : 0;
  const libellePanier = nbPanier > 0 ? `${t('achats.panier')} (${nbPanier})` : t('achats.panier');

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.segment}>
          <Bouton valeur={SEGMENT_COMPARER} icone="pricetags" libelle={t('acheter.comparer')} />
          <Bouton valeur={SEGMENT_BOUTIQUES} icone="storefront" libelle={t('tabs.shops')} />
          <Bouton valeur={SEGMENT_PANIER} icone="bag-handle" libelle={libellePanier} />
        </View>
        <TouchableOpacity onPress={() => setRayonsVisible(true)} style={styles.favBtn}
          accessibilityRole="button" accessibilityLabel={t('rayons.titre')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
          <Ionicons name="basket-outline" size={20} color={THEME.ink} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setFavVisible(true)} style={styles.favBtn}
          accessibilityRole="button" accessibilityLabel={t('tabs.favorites')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
          <Ionicons name="heart-outline" size={20} color={THEME.ink} />
        </TouchableOpacity>
      </View>
      <View style={[styles.pane, segment !== SEGMENT_COMPARER && styles.cache]}>
        <ProductsScreen integre actif={segment === SEGMENT_COMPARER} favTick={favTick} />
      </View>
      <View style={[styles.pane, segment !== SEGMENT_BOUTIQUES && styles.cache]}>
        <ShopsScreen integre actif={segment === SEGMENT_BOUTIQUES} favTick={favTick} />
      </View>
      {panierMonte ? (
        <View style={[styles.pane, segment !== SEGMENT_PANIER && styles.cache]}>
          <FiletErreur>
            <FocusDuSegment actif={segment === SEGMENT_PANIER}>
              <CartScreen integre isAuth={isAuth} />
            </FocusDuSegment>
          </FiletErreur>
          <RejouerMesCommandes />
        </View>
      ) : null}
      {favVisible ? (
        <Modal visible animationType="slide" onRequestClose={fermerFavoris}>
          <FavoritesScreen onClose={fermerFavoris} onOpenShop={ouvrirBoutiqueFavorite} />
        </Modal>
      ) : null}
      {rayonsVisible ? (
        <Modal visible animationType="slide" onRequestClose={() => { setRayonsVisible(false); setFavTick((n) => n + 1); }}>
          <RayonsScreen
            onFermer={() => { setRayonsVisible(false); setFavTick((n) => n + 1); }}
            onVoirPanier={() => { setRayonsVisible(false); setFavTick((n) => n + 1); navigation.navigate('cart'); }}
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
  favBtn: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  pane: { flex: 1 },
  cache: { display: 'none' },
}));

export default AcheterScreen;
