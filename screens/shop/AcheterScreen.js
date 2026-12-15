import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, DeviceEventEmitter } from "react-native";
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
import ShopsScreen from "./ShopsScreen";
import FavoritesScreen from "./FavoritesScreen";
import RayonsScreen, { PUCE_TOUT } from "./rayons/RayonsScreen";
import { requestOpenShop } from "../../lib/openShop";
import CartScreen from "../cart/CartScreen";
import FocusDuSegment from "./FocusDuSegment";
import FiletErreur from "../../components/ui/FiletErreur";
import BoutonPanierFlottant from "../cart/parcours/BoutonPanierFlottant";
import { AvecMenus } from "../../components/menus/MenusPartage";
import { useMenus } from "../../components/menus/MenusContext";
import useT from "../../components/menus/useT";
import { Chip, ErrorBox, Loading, Empty, PrimaryButton } from "../../components/menus/ui";
import ShoppingScreen from "../../components/menus/ShoppingScreen";
import { dispositionPanier } from "./logiqueAcheter";
import { creerStyles } from '../../components/ui/apparence';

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

// Courses du menu (source « Menus » de « À acheter ») : mêmes états que l'onglet
// Menus (erreur avec Réessayer, chargement) avant la liste. Présentation pas
// faite : renvoi vers Menus (la présentation plein écran ne tient pas dans une
// partie de liste qui défile).
function CoursesContenu({ navigation, vue }) {
  const t = useT();
  const { t: tg } = useTranslation();
  const m = useMenus();
  const ouvrirSemaine = React.useCallback(() => {
    allerA(navigation, 'menus', { segment: 'week', n: Date.now() });
  }, [navigation]);
  if (m && m.loadError) {
    return <ErrorBox text={t('week.error')} onRetry={m.reload} />;
  }
  if (!m || !m.ready) return <View style={styles.attente}><Loading /></View>;
  if (!m.onboarded) {
    return (
      <Empty icon="basket-outline" title={t('shop.noneTitle')} text={t('shop.noneText')}
        action={<PrimaryButton icon="restaurant-outline" label={tg('tabs.menus')} onPress={ouvrirSemaine} />} />
    );
  }
  return <ShoppingScreen navigation={navigation} onOpenPlan={ouvrirSemaine} vueDemandee={vue} />;
}
function CoursesDuMenu(props) {
  return <AvecMenus><CoursesContenu {...props} /></AvecMenus>;
}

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
    const ouvrir = () => { favorisEnAttente = false; setFavVue(null); setFavVisible(true); };
    if (favorisEnAttente) ouvrir();
    const sub = DeviceEventEmitter.addListener('OUVRIR_FAVORIS', ouvrir);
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
  // sombre : posé sur la carte héros sombre de l'état vide (texte vert fluo).
  const lienCoursesMenus = (sombre) => (
    <TouchableOpacity activeOpacity={0.8} onPress={voirCoursesMenus} style={styles.lienMenus} accessibilityRole="button"
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
      <Ionicons name="restaurant-outline" size={15} color={sombre ? MARCHE.accent : MARCHE.terra} />
      <Text style={[styles.lienMenusTxt, sombre && styles.lienMenusTxtSombre]} numberOfLines={1}>{t('achats.coursesMenus', 'Comparer les courses de mes menus')}</Text>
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
      <Text style={styles.accueilTitre} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{t('achats.videTitre', 'Vos courses au meilleur prix')}</Text>
      <Text style={styles.accueilTexte}>{t('achats.videTexte', 'Notez ce qu’il vous faut dans Ma liste : on compare les boutiques près de chez vous.')}</Text>
      <TouchableOpacity activeOpacity={0.9} onPress={remplirListe} style={styles.btnPlein} accessibilityRole="button">
        <Ionicons name="list" size={18} color={MARCHE.blanc} style={styles.btnIcone} />
        <Text style={styles.btnPleinTxt} numberOfLines={1}>{t('achats.remplirListe', 'Remplir ma liste')}</Text>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.9} onPress={voirBoutiques} style={styles.btnContour} accessibilityRole="button">
        <Ionicons name="storefront-outline" size={18} color="#FFFFFF" style={styles.btnIcone} />
        <Text style={styles.btnContourTxt} numberOfLines={1}>{t('cart.parcourirBoutiques', 'Parcourir les boutiques')}</Text>
      </TouchableOpacity>
      {lienCoursesMenus(true)}
    </View>
  ) : null;

  const aAcheter = montes[SEGMENT_PANIER] ? (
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
      {disposition.lienMenus ? <View style={styles.lienMenusSeul}>{lienCoursesMenus(false)}</View> : null}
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
              <CartScreen integre isAuth={isAuth} pied={aAcheter} defilerVersPied={versAAcheter} />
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 4 },
  // Segments en pastilles (style Muscu) : fond gris clair, pastille active vert fluo.
  segment: { flex: 1, flexDirection: 'row', backgroundColor: MARCHE.subtle, borderRadius: RAYON.pilule, padding: 4 },
  segBtn: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit - 4, borderRadius: RAYON.pilule, paddingHorizontal: 8 },
  segBtnOn: { backgroundColor: MARCHE.accent },
  segTxt: { ...TYPO.boutonPetit, color: THEME.muted, flexShrink: 1 },
  segIcone: { marginRight: 6 },
  segTxtOn: { color: MARCHE.surAccent },
  pane: { flex: 1 },
  cache: { display: 'none' },
  // « À acheter » : titre et choix de la source (Ma liste ou Menus) sur une ligne, à la marge des pages.
  ligneSources: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', paddingHorizontal: TAILLES.marge, marginTop: 20, marginBottom: 12, columnGap: 8, rowGap: 8 },
  // Panier vide : les puces seules, centrées juste sous le segment.
  ligneSourcesEnTete: { marginTop: 8, justifyContent: 'center' },
  titreSection: { ...TYPO.titreSection, color: THEME.ink, flexShrink: 1, marginRight: 'auto' },
  // État vide unique du Panier (style Muscu) : carte héros sombre, rond vert fluo verrouillé,
  // deux boutons en pastilles (vert fluo plein puis translucide).
  accueil: { alignItems: 'center', justifyContent: 'center', marginHorizontal: TAILLES.marge, marginTop: 12, paddingHorizontal: 20, paddingVertical: 28, backgroundColor: '#14211A', borderRadius: 20 },
  accueilCercle: { width: 96, height: 96, minWidth: 96, borderRadius: 48, flexShrink: 0, backgroundColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  accueilPastille: { position: 'absolute', top: 2, right: -2, width: 30, height: 30, minWidth: 30, borderRadius: 15, backgroundColor: '#14211A', borderWidth: 2, borderColor: MARCHE.accent, alignItems: 'center', justifyContent: 'center' },
  accueilTitre: { ...TYPO.titreSection, fontSize: 24, lineHeight: 30, color: '#FFFFFF', textAlign: 'center' },
  accueilTexte: { ...TYPO.corps, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: 8, maxWidth: 320 },
  btnPlein: { alignSelf: 'stretch', height: TAILLES.bouton, borderRadius: RAYON.pilule, backgroundColor: MARCHE.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 24 },
  btnPleinTxt: { ...TYPO.bouton, color: MARCHE.surAccent, flexShrink: 1 },
  btnContour: { alignSelf: 'stretch', height: TAILLES.bouton, borderRadius: RAYON.pilule, backgroundColor: 'rgba(255,255,255,0.10)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 10 },
  btnContourTxt: { ...TYPO.bouton, color: '#FFFFFF', flexShrink: 1 },
  btnIcone: { marginRight: 8 },
  lienMenus: { flexDirection: 'row', alignItems: 'center', marginTop: 16, paddingVertical: 4, gap: 6 },
  lienMenusSeul: { alignItems: 'flex-start', paddingHorizontal: TAILLES.marge, paddingTop: 4 },
  lienMenusTxt: { ...TYPO.boutonPetit, color: MARCHE.terra, flexShrink: 1 },
  lienMenusTxtSombre: { color: MARCHE.accent },
  attente: { paddingVertical: 32 },
  // Les puces portent leur marge droite et basse : annulées ici pour tomber pile sur la marge de la page.
  sources: { flexDirection: 'row', alignItems: 'center', marginRight: -8, marginBottom: -8 },
  // Barre « Voir le panier » sous l'écran : la zone sûre du bas est déjà comptée par la barre d'onglets.
  barrePanier: { height: TAILLES.bouton + 16, backgroundColor: THEME.bg },
}));

export default AcheterScreen;
