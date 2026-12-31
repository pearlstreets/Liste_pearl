import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, DeviceEventEmitter, InteractionManager } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import Modal from "../../components/DeuxEcrans";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import {
  SEGMENT_BOUTIQUES, SEGMENT_PANIER, SOURCE_LISTE, SOURCE_MENUS,
  segmentValable, sourceDemandee, vueDemandee, aAcheterDemande, segmentDOuverture, allerA, compterPanier,
} from "../../app/onglets";
import { KEY_CART, KEY_SELECTED } from "../../lib/constants";
import ProductsScreen from "./ProductsScreen";
import RayonsScreen, { PUCE_TOUT } from "./rayons/RayonsScreen";
import { requestOpenShop } from "../../lib/openShop";
import FocusDuSegment from "./FocusDuSegment";
import FiletErreur from "../../components/ui/FiletErreur";
import BoutonPanierFlottant from "../cart/parcours/BoutonPanierFlottant";
import { Chip } from "../../components/menus/ui";
import { dispositionPanier, motsDesArticles } from "./logiqueAcheter";
import { chercherMot, LIMITE_RECHERCHES } from "../../lib/shopsCache";
import { avecConcurrence } from "../../lib/limiteConcurrence";
import { attentesAcheter, EVT_OUVRIR_FAVORIS, EVT_MES_COMMANDES } from "./attentesAcheter";
import { creerStyles } from '../../components/ui/apparence';
import { ROUTE_ACHETER } from '../../app/onglets';
import { useEcran } from '../../services/ecransUsage';

// Onglet « Acheter » : segments « Panier » et « Boutiques ». Le Panier montre le
// panier (CartScreen) puis, dans la même liste qui défile, « À acheter » (l'ancien
// segment Comparer) avec ses deux sources : Ma liste (ProductsScreen) et Menus
// (les courses du menu de la semaine, ShoppingScreen, sur le fournisseur Menus
// UNIQUE de MenusPartage). Toute demande de l'ancien segment Comparer (route
// 'products', segment 'comparer', source donnée) ouvre le Panier et y fait
// défiler jusqu'à « À acheter ». Chaque écran n'est monté qu'à sa première
// ouverture (segment ou source choisi, ou demandé par la route), puis gardé : la
// sélection de l'utilisateur survit au changement de segment. Une boutique
// demandée depuis Menus (lib/openShop) est prise au montage de ShopsScreen
// (takePendingShop). La fenêtre Favoris (ligne « Favoris » du Profil) liste elle-même
// boutiques et produits favoris ; elle ouvre une fiche boutique (Boutiques), les Rayons
// (fermés : retour aux Favoris) ou Boutiques quand il n'y a encore aucun favori.
// Les Rayons s'ouvrent aussi depuis Boutiques (onOpenRayons) et depuis « Parcourir
// les rayons » du Panier. Disposition du Panier selon l'état (dispositionPanier) :
// panier garni d'abord ; panier vide avec des articles à comparer, « À acheter »
// en tête ; rien du tout, UN seul état vide (Remplir ma liste, Parcourir les boutiques). Une seule barre « Voir le panier », sous Boutiques
// (jamais par-dessus ses boutons du bas), tant que le panier n'est pas vide.

// Demandes arrivées avant le montage de l'onglet (Favoris, « Mes commandes ») : gardées par
// screens/shop/attentesAcheter.js, chargé dès le démarrage (ce module-ci ne l'est qu'à la
// première ouverture d'Acheter). « Mes commandes » demandé par le Profil (navigate('cart')
// puis l'évènement 350 ms après) : si le Panier n'était pas encore monté, l'évènement est
// rejoué juste après son montage (sinon l'écouteur du Panier l'a déjà reçu).
// Heure de la demande : périmée après quelques secondes (navigation ratée), elle n'est plus rejouée.
const DELAI_MES_COMMANDES = 5000;
function RejouerMesCommandes() {
  React.useEffect(() => {
    // Écouteur d'abord : il passe après celui du module, la demande rejouée ne reste pas en attente.
    const sub = DeviceEventEmitter.addListener(EVT_MES_COMMANDES, () => { attentesAcheter.commandes = 0; });
    if (attentesAcheter.commandes && Date.now() - attentesAcheter.commandes < DELAI_MES_COMMANDES) {
      try { DeviceEventEmitter.emit(EVT_MES_COMMANDES); } catch {}
    }
    attentesAcheter.commandes = 0;
    return () => sub.remove();
  }, []);
  return null;
}

// Bouton d'un segment, défini hors du rendu (ses icônes ne sont pas démontées à chaque rendu).
// L'icône n'est montrée que sur le segment choisi, le libellé rétrécit un peu si besoin (13 langues).
const BoutonSegment = React.memo(function BoutonSegment({ valeur, icone, libelle, on, onChoisir }) {
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={() => onChoisir(valeur)} style={[styles.segBtn, on && styles.segBtnOn]}
      accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={libelle}>
      {on ? <Ionicons name={icone} size={16} color={MARCHE.surAccent} style={styles.segIcone} /> : null}
      <Text style={[styles.segTxt, on && styles.segTxtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{libelle}</Text>
    </TouchableOpacity>
  );
});

// Écrans lourds chargés à la première utilisation (require paresseux, wrappers définis ici : identité
// stable, jamais remontés). Chacun est rendu sous un FiletErreur ou un bloc monté à la demande.
// Panier (Stripe, cartes, commandes) : aucun écouteur de module (« Mes commandes » est rejoué par attentesAcheter).
const CartScreen = React.memo((p) => { const C = require("../cart/CartScreen").default; return <C {...p} />; });
const ShopsScreen = React.memo((p) => { const C = require("./ShopsScreen").default; return <C {...p} />; });
const FavoritesScreen = (p) => { const C = require("./FavoritesScreen").default; return <C {...p} />; };
// Courses du menu (source « Menus » de « À acheter ») avec le moteur des Menus.
const CoursesDuMenu = (p) => { const C = require("./CoursesDuMenu").default; return <C {...p} />; };

const AcheterScreen = ({ isAuth, cartCount }) => {
  const { t } = useTranslation();
  const route = useRoute();
  const params = route && route.params ? route.params : undefined;
  // Segment demandé par la route ('comparer' devient 'panier'), sinon décidé à
  // l'ouverture (null le temps de lire le panier).
  const [segment, setSegment] = React.useState(() => segmentValable(params && params.segment, null));
  const [source, setSource] = React.useState(() => sourceDemandee(params) || SOURCE_LISTE);
  // Vue des courses demandée (bandeau des promotions de Ma semaine : « Par recette »).
  const [vueCourses, setVueCourses] = React.useState(() => vueDemandee(params));
  // Compteur : chaque demande de « À acheter » fait défiler le Panier jusqu'à elle.
  const [versAAcheter, setVersAAcheter] = React.useState(0);
  const surPanier = segment === SEGMENT_PANIER;
  // Écrans déjà montés ('panier', 'boutiques', 'aacheter:liste', 'aacheter:menus') : montés à la demande, puis gardés.
  const [montes, setMontes] = React.useState({});
  const cleSource = `aacheter:${source}`;
  if ((segment && !montes[segment]) || (surPanier && !montes[cleSource])) {
    setMontes((m) => ({ ...m, ...(segment ? { [segment]: true } : {}), ...(surPanier ? { [cleSource]: true } : {}) }));
  }
  const [favVisible, setFavVisible] = React.useState(false);
  // Écran « Rayons » (recherche dans les produits des boutiques proches) et sa puce d'ouverture.
  const [rayonsVisible, setRayonsVisible] = React.useState(false);
  const [rayonsPuce, setRayonsPuce] = React.useState(PUCE_TOUT);
  const [rayonsRecherche, setRayonsRecherche] = React.useState('');
  // Rayons ouverts depuis les Favoris : leur fermeture rouvre les Favoris, sur la même rubrique.
  const [rayonsDepuisFavoris, setRayonsDepuisFavoris] = React.useState(false);
  const [favVue, setFavVue] = React.useState(null);
  useEcran(segment, !!segment && !surPanier, ROUTE_ACHETER); // le Panier se déclare lui-même (CartScreen : panier ou mes commandes)
  useEcran('favoris', favVisible);
  useEcran('rayons', rayonsVisible);
  const retourFavoris = React.useRef(null);
  const navigation = useNavigation();
  // Incrémenté à la fermeture des Favoris et des Rayons : les écrans relisent leurs favoris.
  const [favTick, setFavTick] = React.useState(0);

  // Ouverture sans segment demandé : Boutiques si le panier est vide et qu'aucune
  // sélection n'attend dans « À acheter », sinon le Panier. Une demande arrivée entre-temps l'emporte.
  React.useEffect(() => {
    if (segment) return undefined;
    let vivant = true;
    Promise.all([AsyncStorage.getItem(KEY_CART), AsyncStorage.getItem(KEY_SELECTED)])
      .then(([panier, selection]) => segmentDOuverture(panier, selection))
      .catch(() => SEGMENT_PANIER)
      .then((s) => { if (vivant) setSegment((cur) => cur || s); });
    return () => { vivant = false; };
    // Une seule fois, à l'ouverture de l'onglet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Articles en attente dans « À acheter » : cherchés auprès du serveur dès l'ouverture de l'onglet, en même
  // temps que la liste des boutiques (la comparaison retrouve ces réponses en mémoire).
  React.useEffect(() => {
    AsyncStorage.getItem(KEY_SELECTED)
      .then((raw) => avecConcurrence(motsDesArticles(raw ? JSON.parse(raw) : []), LIMITE_RECHERCHES, (m) => chercherMot(m)))
      .catch(() => {});
  }, []);

  // Segment voisin préchargé après la première image et les interactions (le changement de segment
  // reste immédiat) : Panier si on est sur Boutiques, Boutiques si on est sur le Panier.
  React.useEffect(() => {
    if (!segment) return undefined;
    let minut = null;
    const tache = InteractionManager.runAfterInteractions(() => {
      minut = setTimeout(() => {
        try { if (segment === SEGMENT_PANIER) require("./ShopsScreen"); else require("../cart/CartScreen"); } catch {}
      }, 800);
    });
    return () => { tache.cancel(); if (minut) clearTimeout(minut); };
  }, [segment]);

  // navigate('acheter', { segment, source, vue, n }) ou ancienne route 'products' / 'shops' / 'cart'.
  React.useEffect(() => {
    if (!params) return;
    const seg = segmentValable(params.segment, null);
    if (seg) setSegment(seg);
    const src = sourceDemandee(params);
    if (src) setSource(src);
    const v = vueDemandee(params);
    if (v) setVueCourses(v);
    if (aAcheterDemande(params)) setVersAAcheter((n) => n + 1);
  }, [params]);

  const fermerFavoris = () => { setFavVisible(false); setFavTick((n) => n + 1); };
  const retourDansFavoris = () => { if (!(retourFavoris.current && retourFavoris.current())) fermerFavoris(); };
  // Deux fenêtres à la suite (iOS) : la suivante s'ouvre une fois la première fermée.
  const minuterie = React.useRef(null);
  React.useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current); }, []);
  const ensuite = (fn) => {
    if (minuterie.current) clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => { minuterie.current = null; fn(); }, 400);
  };
  const fermerRayons = () => {
    setRayonsVisible(false);
    setFavTick((n) => n + 1);
    if (rayonsDepuisFavoris) {
      setRayonsDepuisFavoris(false);
      ensuite(() => setFavVisible(true));
    }
  };
  // Retour Android dans Rayons : ferme d'abord la fiche ou le choix d'option ouvert.
  const retourRayons = React.useRef(null);
  const retourDansRayons = () => { if (!(retourRayons.current && retourRayons.current())) fermerRayons(); };
  const ouvrirRayons = React.useCallback(() => { setRayonsPuce(PUCE_TOUT); setRayonsRecherche(''); setRayonsDepuisFavoris(false); setRayonsVisible(true); }, []);
  const ouvrirPanier = React.useCallback(() => setSegment(SEGMENT_PANIER), []);

  // Liens de la fenêtre Favoris : Boutiques (aucun favori), fiche d'une boutique favorite,
  // Rayons (sur un produit favori, ou tous) dont la fermeture ramène aux Favoris.
  const favorisVersBoutiques = () => {
    fermerFavoris();
    setSegment(SEGMENT_BOUTIQUES);
  };
  // Panier, « Ajouter un produit » : fiche de la boutique (requestOpenShop attend le montage de Boutiques).
  const panierVersBoutique = React.useCallback((shop) => {
    setSegment(SEGMENT_BOUTIQUES);
    requestOpenShop(shop);
  }, []);
  const favorisVersBoutique = (shop) => {
    fermerFavoris();
    setSegment(SEGMENT_BOUTIQUES);
    ensuite(() => requestOpenShop(shop));
  };
  const favorisVersRayons = (recherche) => {
    fermerFavoris();
    ensuite(() => {
      setRayonsPuce(PUCE_TOUT);
      setRayonsRecherche(typeof recherche === 'string' ? recherche : '');
      setRayonsDepuisFavoris(true);
      setRayonsVisible(true);
    });
  };

  // Ligne « Favoris » du Profil (EVT_OUVRIR_FAVORIS) : ouvre les Favoris.
  // L'onglet peut ne pas être monté quand l'évènement part : la demande gardée
  // par l'écouteur du module est aussi prise au montage.
  React.useEffect(() => {
    const ouvrir = () => { attentesAcheter.favoris = false; setFavVue(null); setFavVisible(true); };
    if (attentesAcheter.favoris) ouvrir();
    const sub = DeviceEventEmitter.addListener(EVT_OUVRIR_FAVORIS, ouvrir);
    return () => sub.remove();
  }, []);

  // Bande « Voir le panier » : même source que BoutonPanierFlottant (KEY_CART relu aux
  // mêmes évènements), pour ne jamais réserver une bande vide quand le bouton est caché.
  // null tant que le panier n'est pas lu (aucun état vide décidé avant).
  const [nbStocke, setNbStocke] = React.useState(null);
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

  // État de « À acheter » (Ma liste) remonté par ProductsScreen : décide de la disposition du Panier.
  const [etatListe, setEtatListe] = React.useState({ pret: false, nbAAcheter: 0 });
  const surEtatListe = React.useCallback((e) => {
    if (!e) return;
    setEtatListe((cur) => (cur.pret === !!e.pret && cur.nbAAcheter === (Number(e.nbAAcheter) || 0)
      ? cur : { pret: !!e.pret, nbAAcheter: Number(e.nbAAcheter) || 0 }));
  }, []);
  const disposition = dispositionPanier({ nbPanier: nbStocke, source, pret: etatListe.pret, nbAAcheter: etatListe.nbAAcheter });
  const remplirListe = React.useCallback(() => { allerA(navigation, 'myList'); }, [navigation]);
  const voirBoutiques = React.useCallback(() => setSegment(SEGMENT_BOUTIQUES), []);
  const voirCoursesMenus = React.useCallback(() => setSource(SOURCE_MENUS), []);

  const nbPanier = Number(cartCount) > 0 ? Number(cartCount) : 0;
  const libellePanier = nbPanier > 0 ? `${t('achats.panier')} (${nbPanier})` : t('achats.panier');

  // « À acheter » : sous le panier, dans la liste du Panier. Source Ma liste ou
  // Menus ; la source non choisie reste montée, cachée. Pas de barre « Voir le
  // panier » ici (on est déjà dans le panier).
  // Panier vide et rien à comparer : un seul état vide, centré, avec deux chemins
  // clairs (et les courses des menus en lien discret, pour ne rien rendre inaccessible).
  // Lien discret vers les courses des menus : dans l'état vide, et sous le panier
  // garni quand Ma liste n'a rien à acheter (titre et puces alors cachés).
  // Pied du Panier mémoïsé : sans lui CartScreen et ProductsScreen se re-rendaient à chaque état d'AcheterScreen.
  const aAcheter = React.useMemo(() => {
    const lienCoursesMenus = (
      <TouchableOpacity activeOpacity={0.8} onPress={voirCoursesMenus} style={styles.lienMenus} accessibilityRole="button"
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
        <Ionicons name="restaurant-outline" size={15} color={MARCHE.terra} />
        <Text style={styles.lienMenusTxt} numberOfLines={1}>{t('achats.coursesMenus', 'Comparer les courses de mes menus')}</Text>
      </TouchableOpacity>
    );
    const accueilVide = disposition.accueil ? (
      <View style={styles.accueil}>
        <View style={styles.accueilCercle}>
          <Ionicons name="basket" size={40} color={MARCHE.surAccent} />
          <View style={styles.accueilPastille}>
            <Ionicons name="pricetag" size={13} color={MARCHE.surAccent} />
          </View>
        </View>
        <Text style={styles.accueilTitre}>{t('achats.videTitre', 'Vos courses au meilleur prix')}</Text>
        <Text style={styles.accueilTexte}>{t('achats.videTexte', 'Notez ce qu’il vous faut dans Ma liste : on compare les boutiques près de chez vous.')}</Text>
        <TouchableOpacity activeOpacity={0.9} onPress={remplirListe} style={styles.btnPlein} accessibilityRole="button">
          <Ionicons name="list" size={18} color={MARCHE.blanc} style={styles.btnIcone} />
          <Text style={styles.btnPleinTxt} numberOfLines={1}>{t('achats.remplirListe', 'Remplir ma liste')}</Text>
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.9} onPress={voirBoutiques} style={styles.btnContour} accessibilityRole="button">
          <Ionicons name="storefront-outline" size={18} color={THEME.ink} style={styles.btnIcone} />
          <Text style={styles.btnContourTxt} numberOfLines={1}>{t('cart.parcourirBoutiques', 'Parcourir les boutiques')}</Text>
        </TouchableOpacity>
        {lienCoursesMenus}
      </View>
    ) : null;

    const aAcheterEl = montes[SEGMENT_PANIER] ? (
      <View>
        {accueilVide}
        {/* « À acheter » : une seule ligne, titre à gauche et choix de la source à droite.
            Panier vide : pas de titre (le segment « Panier » en sert déjà), les puces seules. */}
        {disposition.aAcheter ? (
          <View style={[styles.ligneSources, disposition.panierVideCourt && styles.ligneSourcesEnTete]}>
            {disposition.panierVideCourt ? null : (
              <Text style={styles.titreSection} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t('achats.aAcheter', 'À acheter')}</Text>
            )}
            <View style={styles.sources} accessibilityRole="tablist">
              <Chip small icon="list" label={t('tabs.myList')} on={source === SOURCE_LISTE} onPress={() => setSource(SOURCE_LISTE)} />
              <Chip small icon="restaurant-outline" label={t('tabs.menus')} on={source === SOURCE_MENUS} onPress={() => setSource(SOURCE_MENUS)} />
            </View>
          </View>
        ) : null}
        {/* Sous le panier garni : une carte alignée sur celles du panier. */}
        {disposition.lienMenus ? (
          <TouchableOpacity activeOpacity={0.8} onPress={voirCoursesMenus} style={styles.carteMenus} accessibilityRole="button">
            <Ionicons name="restaurant-outline" size={18} color={THEME.ink} />
            <Text style={styles.carteMenusTxt} numberOfLines={2}>{t('achats.coursesMenus', 'Comparer les courses de mes menus')}</Text>
            <Ionicons name="chevron-forward" size={16} color={THEME.faint} />
          </TouchableOpacity>
        ) : null}
        {/* Ma liste reste montée même cachée : elle remonte son état (onEtat). */}
        {montes[`aacheter:${SOURCE_LISTE}`] ? (
          <View style={source !== SOURCE_LISTE && styles.cache}>
            <ProductsScreen integre sansTitre enSection masquerBarreLocale actif={surPanier && source === SOURCE_LISTE} favTick={favTick} onEtat={surEtatListe} />
          </View>
        ) : null}
        {montes[`aacheter:${SOURCE_MENUS}`] ? (
          <View style={source !== SOURCE_MENUS && styles.cache}>
            <FiletErreur>
              <FocusDuSegment actif={surPanier && source === SOURCE_MENUS}>
                <CoursesDuMenu navigation={navigation} vue={vueCourses} />
              </FocusDuSegment>
            </FiletErreur>
          </View>
        ) : null}
      </View>
    ) : null;
    return aAcheterEl;
  }, [montes, disposition.accueil, disposition.aAcheter, disposition.panierVideCourt, disposition.lienMenus,
    source, surPanier, favTick, vueCourses, navigation, t, surEtatListe, remplirListe, voirBoutiques, voirCoursesMenus]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.segment}>
          <BoutonSegment valeur={SEGMENT_PANIER} icone="bag-handle" libelle={libellePanier} on={surPanier} onChoisir={setSegment} />
          <BoutonSegment valeur={SEGMENT_BOUTIQUES} icone="storefront" libelle={t('tabs.shops')} on={segment === SEGMENT_BOUTIQUES} onChoisir={setSegment} />
        </View>
      </View>
      {montes[SEGMENT_PANIER] ? (
        <View style={[styles.pane, !surPanier && styles.cache]}>
          <FiletErreur>
            <FocusDuSegment actif={surPanier}>
              <CartScreen integre actif={surPanier} isAuth={isAuth} pied={aAcheter} defilerVersPied={versAAcheter} onOuvrirBoutique={panierVersBoutique} />
            </FocusDuSegment>
          </FiletErreur>
          <RejouerMesCommandes />
        </View>
      ) : null}
      {montes[SEGMENT_BOUTIQUES] ? (
        <View style={[styles.pane, segment !== SEGMENT_BOUTIQUES && styles.cache]}>
          <ShopsScreen integre sansTitre masquerBarreLocale actif={segment === SEGMENT_BOUTIQUES} favTick={favTick} onOpenRayons={ouvrirRayons} />
        </View>
      ) : null}
      {!segment ? <View style={styles.pane} /> : null}
      {segment === SEGMENT_BOUTIQUES && Number(nbStocke) > 0 ? (
        <View style={styles.barrePanier}>
          <BoutonPanierFlottant bas={8} avecInset={false} onPress={ouvrirPanier} />
        </View>
      ) : null}
      {favVisible ? (
        <Modal visible animationType="slide" onRequestClose={retourDansFavoris}>
          <FavoritesScreen onClose={fermerFavoris} retourRef={retourFavoris} vueInitiale={favVue} onVue={setFavVue}
            onVoirBoutiques={favorisVersBoutiques} onOuvrirBoutique={favorisVersBoutique} onParcourirRayons={favorisVersRayons} />
        </Modal>
      ) : null}
      {rayonsVisible ? (
        <Modal visible animationType="slide" onRequestClose={retourDansRayons}>
          <RayonsScreen
            retourRef={retourRayons}
            puceInitiale={rayonsPuce}
            rechercheInitiale={rayonsRecherche}
            onFermer={fermerRayons}
            onVoirPanier={() => { setRayonsDepuisFavoris(false); setRayonsVisible(false); setFavTick((n) => n + 1); setSegment(SEGMENT_PANIER); }}
          />
        </Modal>
      ) : null}
    </SafeAreaView>
  );
};

const styles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 8 },
  segment: { flex: 1, flexDirection: 'row', backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, borderRadius: RAYON.segment, padding: 4 },
  segBtn: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit - 4, borderRadius: RAYON.segmentInterieur, paddingHorizontal: 8 },
  segBtnOn: { backgroundColor: MARCHE.accent },
  segTxt: { ...TYPO.boutonPetit, color: THEME.muted, flexShrink: 1 },
  segIcone: { marginRight: 6 },
  segTxtOn: { color: MARCHE.surAccent },
  pane: { flex: 1 },
  cache: { display: 'none' },
  // « À acheter » : titre et choix de la source (Ma liste ou Menus) sur une ligne, à la marge des pages.
  ligneSources: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', paddingHorizontal: TAILLES.marge, marginTop: 20, marginBottom: 12, columnGap: 8, rowGap: 8 },
  // Panier vide : les puces seules, centrées juste sous le segment.
  ligneSourcesEnTete: { marginTop: 16, marginBottom: 16, justifyContent: 'center' },
  titreSection: { ...TYPO.titreSection, color: THEME.ink, flexShrink: 1, marginRight: 'auto' },
  // État vide unique du Panier : centré, cercle vert fluo, deux boutons (plein puis contour).
  accueil: { minHeight: 380, alignItems: 'center', justifyContent: 'center', paddingHorizontal: TAILLES.marge + 8, paddingVertical: 24 },
  accueilCercle: { width: 96, height: 96, borderRadius: 48, backgroundColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  accueilPastille: { position: 'absolute', top: 2, right: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: THEME.card, borderWidth: 2, borderColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center' },
  accueilTitre: { ...TYPO.titreSection, fontSize: 24, lineHeight: 30, color: THEME.ink, textAlign: 'center' },
  accueilTexte: { ...TYPO.corps, color: THEME.muted, textAlign: 'center', marginTop: 8, maxWidth: 320 },
  btnPlein: { alignSelf: 'stretch', height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.noir, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 24 },
  btnPleinTxt: { ...TYPO.bouton, color: MARCHE.blanc, flexShrink: 1 },
  btnContour: { alignSelf: 'stretch', height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.second, borderWidth: 1, borderColor: THEME.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 10 },
  btnContourTxt: { ...TYPO.bouton, color: THEME.ink, flexShrink: 1 },
  btnIcone: { marginRight: 8 },
  lienMenus: { flexDirection: 'row', alignItems: 'center', marginTop: 16, paddingVertical: 4, gap: 6 },
  carteMenus: { flexDirection: 'row', alignItems: 'center', minHeight: 56, marginHorizontal: TAILLES.marge, marginTop: 4, paddingHorizontal: 16, paddingVertical: 12, gap: 12, borderRadius: TAILLES.rayonCarte, borderWidth: 1.5, borderColor: THEME.border, backgroundColor: THEME.card },
  carteMenusTxt: { ...TYPO.boutonPetit, color: THEME.ink, flex: 1 },
  lienMenusTxt: { ...TYPO.boutonPetit, color: MARCHE.terra, flexShrink: 1 },
  // Les puces portent leur marge droite et basse : annulées ici pour tomber pile sur la marge de la page.
  sources: { flexDirection: 'row', alignItems: 'center', marginRight: -8, marginBottom: -8 },
  // Barre « Voir le panier » sous l'écran : la zone sûre du bas est déjà comptée par la barre d'onglets.
  barrePanier: { height: TAILLES.bouton + 16, backgroundColor: THEME.bg },
}));

export default AcheterScreen;
