import React from "react";
import { getProductOptions, prefetchShopOptions } from "../../services/products";
import { optionDOffice } from "../../lib/variantes";
import { loadShops, peekShops, hydrateShops, enrichirBoutiques, hydrateInfosBoutiques, loadInfosBoutiques, peekInfosBoutiques, ajouterInfos, trierBoutiques, distanceKm, peekCatalogue, loadCatalogue } from "../../lib/shopsCache";
import { fetchAddresses } from "../../services/addresses";
import * as Location from "expo-location";
import { lireGps, lirePositionGardee, garderPosition, oublierPosition } from "./positionAcheter";
import InfosCarteBoutique, { LigneOuverture, libelleDistance } from "./InfosCarteBoutique";
import { chercherBoutiques } from "./rechercheBoutiques";
import { takePendingShop, onOpenShop } from "../../lib/openShop";
import { useTranslation } from "react-i18next";
import Modal from "../../components/DeuxEcrans";
import BoutonPanierFlottant from "../cart/parcours/BoutonPanierFlottant";
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator, ScrollView, RefreshControl, Animated, Alert, Linking } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Fenêtre « Voir les boutiques autour de vous » déjà montrée (une seule fois, 16/12).
const CLE_FENETRE_LOCALISATION = 'shops:fenetreLocalisation:v1';
import { SqueletteBoutiques } from "../../components/ui/Squelette";
import { SqueletteRechercheBoutiques } from "../../components/ui/squelettes/Acheter";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, SERIF, TAILLES, TYPO } from "../../components/ui/marche";
import { BRAND, THEME } from "../../components/commun/theme";
import { useCurrency } from "../../components/commun/devise";
import { BoutonRessort, usePop } from "../../components/ui/anim";
import { leger } from "../../lib/natif/haptique";
import { KEY_FAV_SHOPS } from "../../lib/constants";
import { modifierFavoris, onFavorisChange } from "../../lib/favorisCompte";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { sousCategorie } from "../../lib/sousCategorie";
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { allerA } from "../../app/onglets";
import CarteBoutique, { useInfosCartesBoutiques } from "./CarteBoutique";
import { filtrerBoutiques, modesConnus, prixSurDemande } from "./logiqueAcheter";
import FicheProduit from "./FicheProduit";
import { ImageProduit } from "./ImageProduit";
import { enregistrerDansPanier } from "./rayons/useRayons";
import { favorisVisibles } from "../../lib/boutiquesEnLigne";
import { ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { usePoigneePage } from "../cart/orders/PoigneePage";
import { useEcran } from '../../services/ecransUsage';

const ToucheAnimee = Animated.createAnimatedComponent(TouchableOpacity);

// File des écritures de KEY_FAV_SHOPS depuis cet écran (lecture, modification, écriture l'une après l'autre).
let fileFavorisBoutiques = Promise.resolve();
// Dernière position GPS lue depuis l'ouverture de l'app : tri et distances justes dès le retour sur l'écran.
let dernierePosition = null;
// Attente la plus longue des infos des cartes (squelette) avant d'afficher ce qui est arrivé.
const ATTENTE_CARTES_MS = 2000;
// Catalogue déjà lu : montré dès l'ouverture de la fiche, relu après 5 minutes.
const avecCatalogue = (shop) => {
  const garde = shop && shop.total > (shop.products || []).length ? peekCatalogue(shop.id) : null;
  return garde && garde.length > (shop.products || []).length ? { ...shop, products: garde } : shop;
};


// ── Écran BOUTIQUES : vrais shops Pearl Streets (product_purchase) + produits ──
// Catalogue réel via getShopsByCategory('product_purchase'). Tap shop → ses vrais
// produits → ajout panier (KEY_CART, champ `shop` réel) → checkout collect/livraison
// existant. Aucune donnée mockée.
// integre : affiché dans l'onglet Acheter (sous son segment, sans marge du haut).
// actif : segment « Boutiques » choisi (favoris relus quand il devient visible).
// sansTitre : la coche d'Acheter porte déjà le titre (titre et sous-titre masqués).
// onOpenRayons : puce « Parcourir les rayons » (masquée sans lui).
// favorisDemande : compteur ; chaque hausse active le filtre « Favoris » (raccourci
// « Boutiques » de la fenêtre Favoris), s'il y a au moins une boutique favorite.
// masquerBarreLocale : la barre « Voir le panier » est montée par Acheter (pas
// de seconde barre dans la fiche boutique).
const ShopsScreen = ({ integre = false, actif = true, favTick = 0, sansTitre = false, onOpenRayons, favorisDemande = 0, masquerBarreLocale = false } = {}) => {
  const { t, i18n } = useTranslation();
  const estFocus = useIsFocused();
  const visible = estFocus && actif !== false;
  const { fmtPrice } = useCurrency();
  const navigation = useNavigation();
  // Dernière liste connue (même ancienne) affichée tout de suite ; load() au
  // montage la rafraîchit en arrière-plan.
  const cacheBoutiques = peekShops('product_purchase');
  const [shops, setShops] = React.useState(() => cacheBoutiques || []);
  const [loading, setLoading] = React.useState(() => !(cacheBoutiques && cacheBoutiques.length));
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [selectedShop, setSelectedShop] = React.useState(null);
  useEcran('boutique', !!selectedShop);
  const [toast, setToast] = React.useState('');
  // Rebond du bandeau à chaque ajout, même quand il est déjà affiché (faux puis vrai à l'image suivante).
  const [rebond, setRebond] = React.useState(false);
  const popToast = usePop(rebond);
  // Détail produit (ouvert au tap d'une carte produit) + barres de recherche
  // boutiques / produits. Demande user.
  const [selectedProduct, setSelectedProduct] = React.useState(null);
  const [shopSearch, setShopSearch] = React.useState('');
  const [productSearch, setProductSearch] = React.useState('');
  const [busyAdd, setBusyAdd] = React.useState(null); // id du produit dont on lit les options
  // Filtres de la liste : favoris seuls, mode de réception (null = tous).
  const [favorisSeuls, setFavorisSeuls] = React.useState(false);
  const [filtreMode, setFiltreMode] = React.useState(null);
  // Boutiques vues à l'écran : leurs infos (modes, minimum) sont lues.
  const [idsVus, setIdsVus] = React.useState('');
  const toastTimer = React.useRef(null);
  // Rangée des puces de filtre : position de défilement, largeur et place de chaque puce.
  const pucesRef = React.useRef(null);
  const pucesVue = React.useRef({ x: 0, largeur: 0, puces: {} });
  React.useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  // Horaires / position / rayon des boutiques (serveur récent), position de l'utilisateur
  // (GPS déjà autorisé, sinon adresse par défaut), tri par distance et filtre « Ouvert maintenant ».
  const [infos, setInfos] = React.useState(() => peekInfosBoutiques());
  const [infosFinies, setInfosFinies] = React.useState(() => !!peekInfosBoutiques());
  const [position, setPosition] = React.useState(() => dernierePosition); // { latitude, longitude, source: 'gps' | 'adresse' }
  const [triProche, setTriProche] = React.useState(true);
  // « Près de moi » touché : position GPS en cours de lecture (puce montrée active).
  const [procheAttente, setProcheAttente] = React.useState(false);
  const [ouvertSeul, setOuvertSeul] = React.useState(false);
  // Recherche serveur par mot (anti-rebond 400 ms) : { q, data } = boutiques enrichies du mot q.
  const [enrichi, setEnrichi] = React.useState(null);
  const [chercheEnCours, setChercheEnCours] = React.useState(false);

  const load = React.useCallback(async (force) => {
    setError(false);
    // Rien en mémoire : la dernière liste gardée sur le téléphone s'affiche
    // tout de suite, le réseau la remplace ensuite (comme Comparer et Rayons).
    let local = null;
    if (force !== true) {
      local = await hydrateShops('product_purchase');
      if (local && local.length) {
        setShops((prev) => (prev && prev.length ? prev : local));
        setLoading(false);
      }
    }
    try {
      // Premières boutiques (1re page) affichées dès leur arrivée, le reste se charge derrière.
      const partiel = (arr) => {
        if (!Array.isArray(arr) || !arr.length) return;
        setShops((prev) => (prev && prev.length ? prev : arr));
        setLoading(false);
      };
      const data = await loadShops('product_purchase', { force: force === true, onPartiel: partiel });
      setShops(Array.isArray(data) ? data : []);
    } catch (e) {
      // Liste du téléphone déjà affichée : elle reste, pas d'écran d'erreur.
      if (!(local && local.length)) setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => { load(); }, [load]);

  React.useEffect(() => {
    let vivant = true;
    let reseau = false;
    // Horaires gardés sur le téléphone d'abord (affichés tout de suite), le réseau les remplace ensuite.
    hydrateInfosBoutiques().then((m) => { if (vivant && !reseau && m && m.size) { setInfos(m); setInfosFinies(true); } });
    loadInfosBoutiques().then((m) => {
      if (!vivant) return;
      if (m && m.size) { reseau = true; setInfos(m); }
      setInfosFinies(true);
    });
    return () => { vivant = false; };
  }, []);

  // Recherche dans tout le catalogue (pas seulement les 12 annonces chargées par boutique).
  React.useEffect(() => {
    const q = shopSearch.trim();
    if (q.length < 2 || !shops.length) { setChercheEnCours(false); return undefined; }
    let annule = false;
    setChercheEnCours(true);
    const poser = (data) => { if (!annule && Array.isArray(data)) setEnrichi({ q, data }); };
    const minuteur = setTimeout(() => {
      enrichirBoutiques(shops, [q], { timeoutMs: 10000, onComplete: poser })
        .then(poser, () => {})
        .finally(() => { if (!annule) setChercheEnCours(false); });
    }, 400);
    return () => { annule = true; clearTimeout(minuteur); };
  }, [shopSearch, shops]);

  // Position GPS sans jamais demander l'autorisation (sauf `demander`, tap sur « Près de moi »).
  // Rend 'ok', 'refuse' (autorisation refusée) ou 'indisponible' (module absent, position illisible).
  const lirePositionGps = React.useCallback(async (demander) => {
    try {
      if (!Location || typeof Location.getForegroundPermissionsAsync !== 'function') return 'indisponible';
      let perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted && demander && perm.canAskAgain !== false) perm = await Location.requestForegroundPermissionsAsync();
      if (!perm || !perm.granted) return 'refuse';
      const lue = await lireGps(Location, !!demander, (p) => {
        dernierePosition = p;
        setPosition(p);
        garderPosition(p);
      });
      return lue ? 'ok' : 'indisponible';
    } catch (e) {
      return 'indisponible';
    }
  }, []);

  // La liste ne porte que 12 annonces par boutique : à l'ouverture de sa fiche,
  // son catalogue complet remplace ces annonces (rien ne change si la lecture échoue).
  const chargerCatalogue = React.useCallback((shop) => {
    if (!shop || !(shop.total > (shop.products || []).length)) return;
    loadCatalogue(shop).then((products) => {
      if (!products || products.length <= (shop.products || []).length) return;
      setSelectedShop((cur) => (cur && cur.id === shop.id ? { ...cur, products } : cur));
      if (products.some((p) => p.options === undefined)) prefetchShopOptions(shop.id);
    }).catch(() => {});
  }, []);

  // Fiche demandée depuis Menus (Soir libre, courses) : ouvre la boutique donnée.
  React.useEffect(() => {
    const ouvrir = (shop) => {
      if (!shop) return;
      setSelectedProduct(null); setProductSearch(''); setSelectedShop(avecCatalogue(shop));
      if ((shop.products || []).some((p) => p.options === undefined)) prefetchShopOptions(shop.id);
      chargerCatalogue(shop);
    };
    ouvrir(takePendingShop());
    return onOpenShop(() => ouvrir(takePendingShop()));
  }, [chargerCatalogue]);

  // Boutiques favorites : même stockage que Comparer et Favoris (KEY_FAV_SHOPS,
  // tableau de noms).
  const [favShops, setFavShops] = React.useState([]);
  const [favorisLus, setFavorisLus] = React.useState(false);
  const loadFavShops = React.useCallback(async () => {
    try { const raw = await AsyncStorage.getItem(KEY_FAV_SHOPS); const arr = raw ? JSON.parse(raw) : []; setFavShops(Array.isArray(arr) ? arr : []); }
    catch (e) { setFavShops([]); }
    setFavorisLus(true);
  }, []);
  React.useEffect(() => { if (visible) loadFavShops(); }, [visible, loadFavShops, favTick]);
  // Favoris changés par le compte (autre téléphone, reconnexion) : relus.
  React.useEffect(() => onFavorisChange(loadFavShops), [loadFavShops]);
  // Favoris montrés : seulement les boutiques de la liste en ligne (un favori
  // hors ligne reste enregistré, caché tant qu'elle n'est pas revenue).
  const shopsRef = React.useRef(shops);
  shopsRef.current = shops;
  const favVisibles = React.useMemo(() => favorisVisibles(favShops, shops), [favShops, shops]);
  // Raccourci « Boutiques » des Favoris : favoris relus, filtre activé s'il y en a.
  React.useEffect(() => {
    if (!favorisDemande) return undefined;
    let vivant = true;
    AsyncStorage.getItem(KEY_FAV_SHOPS)
      .then((raw) => {
        let arr = [];
        try { arr = raw ? JSON.parse(raw) : []; } catch { arr = []; }
        if (!vivant || !Array.isArray(arr)) return;
        setFavShops(arr);
        // Liste pas encore lue : filtre posé, relâché ensuite s'il ne montre rien.
        const l = shopsRef.current || [];
        if ((l.length ? favorisVisibles(arr, l).length : arr.length) > 0) setFavorisSeuls(true);
      })
      .catch(() => {});
    return () => { vivant = false; };
  }, [favorisDemande]);
  const isShopFav = (name) => favShops.includes(String(name || ''));
  const toggleShopFav = (shop) => {
    const name = String(shop?.name || '');
    if (!name) return Promise.resolve();
    // Écritures à la file : deux appuis rapprochés ne lisent plus le même état (aucun favori perdu).
    const tache = fileFavorisBoutiques.then(async () => {
      try {
        // Relu juste avant l'écriture : un favori posé ailleurs n'est pas écrasé.
        const out = await modifierFavoris(KEY_FAV_SHOPS, (cur) => {
          const set = new Set(cur);
          if (set.has(name)) set.delete(name); else set.add(name);
          return [...set];
        }, { id: shop.id, name });
        setFavShops(out);
      } catch (e) {}
    });
    fileFavorisBoutiques = tache;
    return tache;
  };

  const shopsInfos = React.useMemo(() => ajouterInfos(shops, infos), [shops, infos]);
  const aPositions = shopsInfos.some((s) => s && s.latitude != null && s.longitude != null);
  const aHoraires = shopsInfos.some((s) => s && typeof s.isOpenNow === 'boolean');

  const proposerLocalisation = React.useCallback(async () => {
    try {
      if (!Location || typeof Location.getForegroundPermissionsAsync !== 'function') return;
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm || perm.granted || perm.canAskAgain === false) return;
      if (await AsyncStorage.getItem(CLE_FENETRE_LOCALISATION)) return;
      AsyncStorage.setItem(CLE_FENETRE_LOCALISATION, '1').catch(() => {});
      Alert.alert(
        t('shops.localisationTitre', 'Voir les boutiques autour de vous'),
        t('shops.localisationTexte', 'Activez votre localisation pour voir d\'abord les boutiques les plus proches. Sinon, l\'adresse de votre compte est utilisée.'),
        [
          { text: t('shops.plusTard', 'Plus tard'), style: 'cancel' },
          { text: t('shops.localisationActiver', 'Activer ma localisation'), onPress: () => { setTriProche(true); lirePositionGps(true); } },
        ],
      );
    } catch (e) {}
  }, [t, lirePositionGps]);

  // Localisation jamais demandée : dès l'arrivée sur l'écran (sans attendre les positions des boutiques), une
  // fenêtre propose de l'activer pour voir d'abord les boutiques autour de soi, une seule fois.
  const fenetreVue = React.useRef(false);
  React.useEffect(() => {
    if (!visible || fenetreVue.current) return;
    fenetreVue.current = true;
    proposerLocalisation();
  }, [visible, proposerLocalisation]);

  // Une seule lecture de la position, quand l'écran est visible et qu'au moins une boutique a des coordonnées.
  const positionLue = React.useRef(false);
  const [positionFinie, setPositionFinie] = React.useState(() => !!dernierePosition);
  // Position de la dernière ouverture : tri et distances tout de suite, remplacée dès qu'une plus récente arrive.
  const positionGardee = React.useRef(null);
  React.useEffect(() => {
    if (dernierePosition) return;
    positionGardee.current = lirePositionGardee().then((gardee) => {
      if (gardee) { setPosition((p) => p || gardee); setPositionFinie(true); }
      return gardee;
    });
  }, []);
  React.useEffect(() => {
    if (!visible || !aPositions || positionLue.current) return;
    positionLue.current = true;
    (async () => {
      const gardee = await positionGardee.current;
      const lecture = await lirePositionGps(false);
      if (lecture === 'ok') { setPositionFinie(true); return; }
      if (gardee && gardee.source === 'gps') {
        // Position illisible pour l'instant : la dernière reste. Autorisation retirée : elle est oubliée.
        if (lecture !== 'refuse') { setPositionFinie(true); return; }
        oublierPosition();
        setPosition((p) => (p && p.gardee ? null : p));
      }
      // Sans GPS (refusé ou pas encore demandé) : l'adresse du compte sert au tri.
      try {
        const liste = await fetchAddresses();
        const a = (liste || []).find((x) => x && x.is_default) || (liste || [])[0];
        const lat = a ? parseFloat(a.lat) : NaN;
        const lng = a ? parseFloat(a.lang ?? a.lng) : NaN;
        if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
          const adresse = { latitude: lat, longitude: lng, source: 'adresse' };
          setPosition((p) => (p && !p.gardee ? p : adresse));
          if (!dernierePosition) garderPosition(adresse);
        }
      } catch (e) {}
      setPositionFinie(true);
    })();
  }, [visible, aPositions, lirePositionGps]);

  // « Près de moi » : 1er tap = autorisation GPS demandée ; position GPS déjà là = tri par distance activé ou coupé.
  // Refus ou position introuvable : un message le dit (avec l'accès aux Réglages en cas de refus).
  const procheEnCours = React.useRef(false);
  const toucherProche = async () => {
    if (position && position.source === 'gps') { setTriProche((v) => !v); return; }
    if (procheEnCours.current) return;
    procheEnCours.current = true;
    setTriProche(true);
    setProcheAttente(true);
    let r = 'indisponible';
    try { r = await lirePositionGps(true); } catch (e) { r = 'indisponible'; }
    procheEnCours.current = false;
    setProcheAttente(false);
    if (r === 'ok') return;
    try {
      if (r === 'refuse') {
        Alert.alert(
          t('shops.localisationRefuseeTitre', 'Localisation refusée'),
          t('shops.localisationRefuseeTexte', 'Activez-la dans Réglages pour voir les boutiques les plus proches.'),
          [
            { text: t('shops.plusTard', 'Plus tard'), style: 'cancel' },
            { text: t('shops.ouvrirReglages', 'Ouvrir Réglages'), onPress: () => { try { Linking.openSettings(); } catch (e) {} } },
          ],
        );
      } else {
        Alert.alert(
          t('shops.positionIntrouvableTitre', 'Position introuvable'),
          t('shops.positionIntrouvableTexte', 'Votre position n\'a pas pu être lue. Réessayez dans un instant.'),
        );
      }
    } catch (e) {}
  };

  const onRefresh = () => { setRefreshing(true); load(true); };
  // Fiche boutique : poignée en haut, la toucher ou glisser vers le bas la ferme (même geste partout).
  const fermerBoutique = React.useCallback(() => setSelectedShop(null), []);
  const hautFiche = usePoigneePage(fermerBoutique, 56);
  // Zone sûre lue en direct (fiche boutique et fiche produit sont des pages plein écran
  // par-dessus la barre d'onglets : encoche en haut, barre système / d'accueil en bas).
  const insets = useSafeAreaInsets();

  // `option` = option choisie (fiche à plusieurs options) ou prise d'office :
  // gardée dans l'article (`variant`) et envoyée à la création de la course.
  // Quantité plafonnée au stock de l'option (`maxQty`), sans message.
  // `note` = « Instructions spéciales » de la fiche, gardée sur la ligne panier
  // (champ `note`). Elle ne compte pas dans la fusion des lignes : une note
  // nouvelle s'ajoute à celle de la ligne existante.
  const addToCart = async (shop, product, qty = 1, option = null, note = '') => {
    // Produit sans prix (« Prix sur demande ») : jamais au panier.
    if (prixSurDemande(product)) return;
    try {
      // Panier illisible : rien n'est écrit (jamais un panier écrasé).
      if (!(await enregistrerDansPanier(shop, product, { qty, option, note }))) return;
      leger();
      setToast(`${product.name} : ${t('shops.added', 'ajouté au panier')}`);
      setRebond(false);
      requestAnimationFrame(() => setRebond(true));
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => { toastTimer.current = null; setToast(''); }, 1600);
    } catch (e) {}
  };

  // Fiche ouverte (FicheProduit) : options déjà lues gardées, sinon la fiche
  // les lit (liste, sinon boutique/fiche).
  const ouvrirFiche = (item, connues) => {
    setSelectedProduct(connues !== undefined ? { ...item, options: connues } : item);
  };

  // Bouton « + » : produit simple ou option unique = ajout direct ; plusieurs
  // options (ou toutes épuisées) = la fiche s'ouvre pour choisir.
  const ajoutRapide = async (item) => {
    if (busyAdd != null) return;
    if (prixSurDemande(item)) { ouvrirFiche(item); return; }
    const shop = selectedShop;
    let o = item.options;
    if (o === undefined) {
      setBusyAdd(item.id);
      try { o = await getProductOptions(item.id, shop?.id); } catch (_) { o = null; }
      setBusyAdd(null);
    }
    const opts = o && Array.isArray(o.options) ? o.options : [];
    if (opts.length === 0) { addToCart(shop, item, 1); return; }
    const office = optionDOffice(opts);
    if (office) { addToCart(shop, item, 1, office); return; }
    ouvrirFiche(item, o);
  };

  const ouvrirBoutique = (item) => {
    setSelectedProduct(null); setSelectedShop(avecCatalogue(item)); setProductSearch('');
    if ((item.products || []).some((p) => p.options === undefined)) prefetchShopOptions(item.id);
    chargerCatalogue(item);
  };

  const renderShopCard = ({ item }) => (
    // Carte du design Acheter (CarteBoutique) + ligne horaires / distance / hors zone (InfosCarteBoutique).
    <View style={shopStyles.carteBoutique}>
      <CarteBoutique
        nom={item.name}
        image={item.cover}
        adresse={item.address}
        nbProduits={item.total || (item.products || []).length}
        favori={isShopFav(item.name)}
        onFavori={() => toggleShopFav(item)}
        onPress={() => ouvrirBoutique(item)}
        infos={item.id != null ? infosShops[String(item.id)] || null : null}
        fmtPrice={fmtPrice}
        enCarte={false}
        chevron
        compacte
        taille={76}
        sousNom={<LigneOuverture boutique={item} enAttente={!infosFinies} />}
        modesEnAttente={item.id != null && infosShops[String(item.id)] === undefined}
        apresAdresse={libelleDistance(t, kmParId.get(String(item.id)), i18n.language)}
      />
      <View style={shopStyles.carteBoutiqueInfos}>
        {item.id != null && recherche.produitParId.has(String(item.id)) ? (
          <Text style={shopStyles.carteTrouve} numberOfLines={1}>
            {t('shops.produitTrouve', { produit: recherche.produitParId.get(String(item.id)), defaultValue: 'Propose : {{produit}}' })}
          </Text>
        ) : null}
        <InfosCarteBoutique boutique={item} km={kmParId.get(String(item.id))} langue={i18n.language} sansDistance />
      </View>
    </View>
  );

  const renderProduct = ({ item }) => (
    <View style={shopStyles.prodRow}>
      {/* Zone détail (image + texte) et bouton « + » = FRÈRES, jamais imbriqués
          (touchable dans touchable = onPress externe avalé sur iOS). */}
      <TouchableOpacity activeOpacity={0.7} style={shopStyles.prodMain}
        onPress={() => ouvrirFiche(item)}
        accessibilityRole="button" accessibilityLabel={item.name}>
        <ImageProduit uri={item.image} style={shopStyles.prodImg} />
        <View style={{ flex: 1 }}>
          <Text style={shopStyles.prodName} numberOfLines={1}>{item.name}</Text>
          {item.subcategory ? <Text style={shopStyles.prodSub} numberOfLines={1}>{sousCategorie(item)}</Text> : null}
          {/* Sans prix : « Prix sur demande » (jamais 0,00 €), la fiche s'ouvre au toucher. */}
          {prixSurDemande(item) ? (
            <Text style={shopStyles.prodSurDemande} numberOfLines={1}>{t('shops.prixSurDemande', 'Prix sur demande')}</Text>
          ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={shopStyles.prodPrice} numberOfLines={1}>{fmtPrice(item.price)}</Text>
            {item.promo ? <Text style={shopStyles.prodBase} numberOfLines={1}>{fmtPrice(item.basePrice)}</Text> : null}
          </View>
          )}
        </View>
      </TouchableOpacity>
      {/* Restaurant au seul sur place, produit sans prix : pas d'ajout au panier. */}
      {item.surPlaceSeul || prixSurDemande(item) ? null : (
      <BoutonRessort vibrer={false} style={shopStyles.addBtn} onPress={() => ajoutRapide(item)} disabled={busyAdd != null}
        accessibilityRole="button" accessibilityLabel={`${t('cart.add', 'Ajouter')} ${item.name}`} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        {busyAdd === item.id ? <ActivityIndicator color={MARCHE.ink} size="small" /> : <Ionicons name="add" size={22} color={MARCHE.ink} />}
      </BoutonRessort>
      )}
    </View>
  );

  // Filtres de recherche (boutiques + produits d'une boutique). Insensible à la casse.
  const _q = (s) => String(s || '').toLowerCase().trim();
  // Modes de réception : premières cartes de la liste triée, boutiques vues à l'écran (les dernières d'abord),
  // puis toutes les autres (les pastilles sont prêtes avant le défilement).
  const [idsPremiers, setIdsPremiers] = React.useState('');
  const idsAInformer = [...new Set([
    ...(idsPremiers ? idsPremiers.split(',') : []),
    ...(idsVus ? idsVus.split(',').reverse() : []),
    ...(Array.isArray(shops) ? shops : []).map((s) => s && s.id).filter((id) => id != null).map(String),
  ])].join(',');
  const infosShops = useInfosCartesBoutiques(idsAInformer ? idsAInformer.split(',') : [], visible);
  // Puces de mode gardées une fois apparues : les infos se relisent à chaque filtre (toutes les
  // boutiques au choix d'un mode) et arrivaient vides un instant, la rangée perdait une puce puis la
  // retrouvait, et sa position de défilement restait celle d'avant (première puce coupée à gauche).
  const modesVus = React.useRef({ collect: false, delivery: false });
  const modesLus = modesConnus(infosShops);
  modesVus.current = {
    collect: modesVus.current.collect || modesLus.collect,
    delivery: modesVus.current.delivery || modesLus.delivery,
  };
  const modes = modesVus.current;
  // Recherche : boutiques enrichies par la recherche serveur du mot quand elle est arrivée.
  const qRecherche = shopSearch.trim();
  const baseRecherche = enrichi && enrichi.q === qRecherche ? ajouterInfos(enrichi.data, infos) : shopsInfos;
  // Chaque mot doit commencer un mot du nom, de l'adresse ou de la ville, sinon d'un produit
  // (alors montré sur la carte : jamais de boutique trouvée sans raison visible).
  const recherche = React.useMemo(
    () => (qRecherche ? chercherBoutiques(baseRecherche, qRecherche) : { boutiques: shopsInfos, produitParId: new Map() }),
    [qRecherche, baseRecherche, shopsInfos],
  );
  const boutiquesCherchees = recherche.boutiques;
  // Puces Favoris / mode de réception, puis favoris en tête (ordre d'origine gardé, comme Comparer),
  // les plus proches si la position est connue, « Ouvert maintenant ».
  // Filtre, tri et distances recalculés seulement quand leurs entrées changent (pas à chaque rendu).
  const { lignesTriees, kmParId } = React.useMemo(() => {
    const filtrees = filtrerBoutiques(boutiquesCherchees, { favorisSeuls, mode: filtreMode, favShops, infos: infosShops });
    const triees = trierBoutiques(filtrees, {
      estFavori: (b) => favShops.includes(String((b && b.name) || '')),
      position: triProche ? position : null,
      ouvertSeul: ouvertSeul && aHoraires,
    });
    const km = new Map();
    if (position) triees.forEach((l) => km.set(String(l.boutique.id), distanceKm(position, l.boutique)));
    return { lignesTriees: triees, kmParId: km };
  }, [boutiquesCherchees, favorisSeuls, filtreMode, favShops, infosShops, triProche, position, ouvertSeul, aHoraires]);
  const filteredShops = lignesTriees.map((l) => l.boutique);
  const premiers = filteredShops.slice(0, 6).map((b) => b && b.id).filter((id) => id != null).join(',');
  React.useEffect(() => { setIdsPremiers(premiers); }, [premiers]);
  // Cartes montrées complètes d'un coup : squelette tant que horaires, position, favoris et modes des premières
  // cartes manquent, 2 s au plus (ensuite chaque info manquante garde son propre squelette dans la carte).
  const [pret, setPret] = React.useState(false);
  const completes = shops.length > 0 && infosFinies && favorisLus && (positionFinie || !aPositions)
    && filteredShops.slice(0, 5).every((b) => !b || b.id == null || infosShops[String(b.id)] !== undefined);
  React.useEffect(() => { if (completes) setPret(true); }, [completes]);
  React.useEffect(() => {
    if (pret || !visible || !shops.length) return undefined;
    const minuteur = setTimeout(() => setPret(true), ATTENTE_CARTES_MS);
    return () => clearTimeout(minuteur);
  }, [pret, visible, shops.length]);
  const enAttente = loading || (!error && shops.length > 0 && !pret && !completes);
  const procheActif = triProche && !!position && position.source === 'gps';
  const filtreActif = !!qRecherche || favorisSeuls || !!filtreMode || (ouvertSeul && aHoraires);
  // Un filtre dont la donnée a disparu (plus aucun favori) est relâché.
  React.useEffect(() => { if (favorisSeuls && shops.length > 0 && favVisibles.length === 0) setFavorisSeuls(false); }, [favorisSeuls, favVisibles.length, shops.length]);
  const onVusChange = React.useRef(({ viewableItems }) => {
    const ids = (viewableItems || []).map((v) => v && v.item && v.item.id).filter((id) => id != null).map(String);
    if (!ids.length) return;
    setIdsVus((prev) => {
      const set = new Set(prev ? prev.split(',') : []);
      const avant = set.size;
      ids.forEach((id) => set.add(id));
      return set.size === avant ? prev : [...set].join(',');
    });
  }).current;
  const vuesConfig = React.useRef({ itemVisiblePercentThreshold: 30, minimumViewTime: 250 }).current;
  const puces = [];
  // « Favoris » ne fait que filtrer, et n'apparaît qu'avec au moins une boutique favorite.
  if (favVisibles.length > 0) puces.push({ cle: 'fav', libelle: t('tabs.favorites'), icone: favorisSeuls ? 'heart' : 'heart-outline', on: favorisSeuls, onPress: () => setFavorisSeuls((v) => !v) });
  if (modes.collect || filtreMode === 'collect') puces.push({ cle: 'collect', libelle: t('productsScreen.clickAndCollect'), icone: 'bag-handle-outline', on: filtreMode === 'collect', onPress: () => setFiltreMode((m) => (m === 'collect' ? null : 'collect')) });
  if (modes.delivery || filtreMode === 'delivery') puces.push({ cle: 'delivery', libelle: t('productsScreen.delivery'), icone: 'bicycle-outline', on: filtreMode === 'delivery', onPress: () => setFiltreMode((m) => (m === 'delivery' ? null : 'delivery')) });
  if (aPositions) puces.push({ cle: 'proche', libelle: t('shops.nearMe', 'Près de moi'), icone: 'navigate-outline', on: procheActif || procheAttente, onPress: toucherProche });
  if (aHoraires) puces.push({ cle: 'ouvert', libelle: t('shops.openNowFilter', 'Ouvert maintenant'), icone: 'time-outline', on: ouvertSeul, onPress: () => setOuvertSeul((v) => !v) });
  if (typeof onOpenRayons === 'function') puces.push({ cle: 'rayons', libelle: t('shops.parcourirRayons', 'Parcourir les rayons'), icone: 'basket-outline', on: false, onPress: () => onOpenRayons() });
  // Puce touchée en partie hors de la rangée (coupée au bord gauche ou droit) :
  // la rangée défile pour la montrer entière, à la marge des pages.
  const montrerPuce = (cle) => {
    const v = pucesVue.current;
    const l = v.puces[cle];
    if (!l || !pucesRef.current || !v.largeur) return;
    let x = null;
    if (l.x - TAILLES.marge < v.x) x = Math.max(0, l.x - TAILLES.marge);
    else if (l.x + l.width + TAILLES.marge > v.x + v.largeur) x = l.x + l.width + TAILLES.marge - v.largeur;
    if (x !== null) pucesRef.current.scrollTo({ x, animated: true });
  };
  const _shopProducts = selectedShop?.products || [];
  const filteredProducts = productSearch.trim()
    ? _shopProducts.filter((p) => _q(p.name).includes(_q(productSearch)) || _q(sousCategorie(p)).includes(_q(productSearch)))
    : _shopProducts;

  return (
    <SafeAreaView style={shopStyles.screen} edges={integre ? [] : ['top']}>
      {sansTitre ? <View style={shopStyles.headerCompact} /> : (
        <View style={shopStyles.header}>
          <Text style={shopStyles.title}>{t('shops.title', 'Boutiques')}</Text>
          <Text style={shopStyles.subtitle} numberOfLines={1}>{t('shops.subtitle', 'Achat de produits, click & collect ou livraison')}</Text>
        </View>
      )}

      {!enAttente && !error && shops.length > 0 ? (
        <View style={shopStyles.searchWrap}>
          {chercheEnCours ? (
            <ActivityIndicator size="small" color={THEME.faint} style={shopStyles.searchSpin}
              accessibilityLabel={t('shops.searching', 'Recherche en cours')} />
          ) : <Ionicons name="search-outline" size={18} color={THEME.faint} />}
          <TextInput
            value={shopSearch}
            onChangeText={setShopSearch}
            placeholder={t('shops.searchShopPlaceholder', 'Rechercher une boutique...')}
            placeholderTextColor={THEME.faint}
            style={shopStyles.searchInput}
            returnKeyType="search"
          />
          {shopSearch.length > 0 ? (
            <TouchableOpacity onPress={() => setShopSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button" accessibilityLabel={t('rayons.effacer')}>
              <Ionicons name="close-circle" size={18} color={THEME.faint} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {!enAttente && !error && shops.length > 0 && puces.length > 0 ? (
        <ScrollView ref={pucesRef} horizontal showsHorizontalScrollIndicator={false} style={shopStyles.pucesWrap}
          contentContainerStyle={shopStyles.puces} keyboardShouldPersistTaps="handled"
          onLayout={(e) => { pucesVue.current.largeur = e.nativeEvent.layout.width; }}
          onScroll={(e) => { pucesVue.current.x = e.nativeEvent.contentOffset.x; }} scrollEventThrottle={32}
          onContentSizeChange={(w) => {
            // Rangée raccourcie (puce retirée, libellé plus court) : jamais défilée au-delà de sa fin,
            // sinon la première puce reste coupée au bord gauche.
            const v = pucesVue.current;
            const max = Math.max(0, w - v.largeur);
            if (v.largeur && v.x > max && pucesRef.current) {
              v.x = max;
              pucesRef.current.scrollTo({ x: max, animated: false });
            }
          }}>
          {puces.map((p) => (
            <TouchableOpacity key={p.cle} activeOpacity={0.8} onPress={() => { montrerPuce(p.cle); p.onPress(); }}
              onLayout={(e) => { pucesVue.current.puces[p.cle] = e.nativeEvent.layout; }}
              style={[shopStyles.puce, p.on && shopStyles.puceOn]}
              accessibilityRole="button" accessibilityState={{ selected: p.on }} accessibilityLabel={p.libelle}>
              <Ionicons name={p.icone} size={15} color={p.on ? MARCHE.blanc : THEME.muted} />
              <Text style={[shopStyles.puceTxt, p.on && shopStyles.puceTxtOn]} numberOfLines={1}>{p.libelle}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}

      {enAttente ? (
        <View>
          <SqueletteRechercheBoutiques />
          <SqueletteBoutiques />
        </View>
      ) : error ? (
        <View style={shopStyles.center}>
          <Ionicons name="cloud-offline-outline" size={40} color={THEME.faint} />
          <TexteEquilibre style={shopStyles.emptyTxt}>{t('shops.error', 'Impossible de charger les boutiques')}</TexteEquilibre>
          <TouchableOpacity style={shopStyles.retryBtn} onPress={() => { setLoading(true); load(true); }}>
            <Text style={shopStyles.retryTxt} numberOfLines={1}>{t('shops.retry', 'Réessayer')}</Text>
          </TouchableOpacity>
        </View>
      ) : shops.length === 0 ? (
        <View style={shopStyles.center}>
          <Ionicons name="storefront-outline" size={40} color={THEME.faint} />
          <TexteEquilibre style={shopStyles.emptyTxt}>{t('shops.empty', 'Aucune boutique disponible')}</TexteEquilibre>
          <TouchableOpacity style={shopStyles.retryBtn} onPress={() => { setLoading(true); load(true); }}>
            <Text style={shopStyles.retryTxt} numberOfLines={1}>{t('shops.retry', 'Réessayer')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredShops}
          keyExtractor={(s) => String(s.id)}
          renderItem={renderShopCard}
          // Premières cartes d'abord, les suivantes par petits lots (ouverture jamais bloquée).
          initialNumToRender={5}
          maxToRenderPerBatch={5}
          windowSize={7}
          extraData={[favShops, infosShops, position, infos, infosFinies, recherche]}
          contentContainerStyle={filteredShops.length ? { padding: TAILLES.marge, paddingTop: 4, paddingBottom: 40 } : { flexGrow: 1, padding: TAILLES.marge }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BRAND} />}
          keyboardShouldPersistTaps="handled"
          onViewableItemsChanged={onVusChange}
          viewabilityConfig={vuesConfig}
          ListEmptyComponent={filtreActif && !chercheEnCours ? (
            <View style={shopStyles.center}>
              <Ionicons name="search-outline" size={36} color={THEME.faint} />
              <TexteEquilibre style={shopStyles.emptyTxt}>{t('shops.noShopMatch', 'Aucune boutique trouvée')}</TexteEquilibre>
            </View>
          ) : null}
        />
      )}

      {/* Détail d'une boutique : ses vrais produits */}
      <Modal visible={!!selectedShop} animationType="slide" onRequestClose={() => { if (selectedProduct) setSelectedProduct(null); else setSelectedShop(null); }}>
        <Animated.View style={[shopStyles.screen, hautFiche.glisser.style]}>
          <ZoneFermer glisser={hautFiche.glisser} label={t('profile.close', 'Fermer')} style={hautFiche.zoneStyle} />
          <View style={[shopStyles.detailHeader, { paddingTop: hautFiche.paddingTopEntete }]}>
            <TouchableOpacity onPress={() => setSelectedShop(null)} style={shopStyles.backBtn}
              accessibilityRole="button" accessibilityLabel={t('profile.back', 'Retour')}>
              <Ionicons name="chevron-back" size={24} color={THEME.ink} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={shopStyles.detailTitle} numberOfLines={1}>{selectedShop?.name}</Text>
              {selectedShop?.address ? <Text style={shopStyles.shopAddr} numberOfLines={1}>{selectedShop.address}</Text> : null}
            </View>
          </View>
          <View style={[shopStyles.searchWrap, { marginTop: 12 }]}>
            <Ionicons name="search-outline" size={18} color={THEME.faint} />
            <TextInput
              value={productSearch}
              onChangeText={setProductSearch}
              placeholder={t('shops.searchProductPlaceholder', 'Rechercher un produit...')}
              placeholderTextColor={THEME.faint}
              style={shopStyles.searchInput}
              returnKeyType="search"
            />
            {productSearch.length > 0 ? (
              <TouchableOpacity onPress={() => setProductSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={18} color={THEME.faint} />
              </TouchableOpacity>
            ) : null}
          </View>
          <FlatList
            data={filteredProducts}
            keyExtractor={(p) => String(p.id)}
            renderItem={renderProduct}
            contentContainerStyle={{ padding: TAILLES.marge, paddingBottom: 96 + insets.bottom }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<TexteEquilibre style={[shopStyles.emptyTxt, { marginTop: 24 }]}>{productSearch.trim() ? t('shops.noProductMatch', 'Aucun produit trouvé') : t('shops.noProducts', 'Aucun produit')}</TexteEquilibre>}
          />
          {/* Panier flottant avec son total pendant qu'on parcourt la boutique */}
          {!toast && !selectedProduct && !masquerBarreLocale ? (
            <BoutonPanierFlottant onPress={() => { setSelectedShop(null); allerA(navigation, 'cart'); }} />
          ) : null}
          {toast ? (
            <ToucheAnimee activeOpacity={0.8} style={[shopStyles.toast, { bottom: 24 + insets.bottom, transform: [{ scale: popToast }] }]}
              onPress={() => { setSelectedShop(null); allerA(navigation, 'cart'); }}
              accessibilityRole="button" accessibilityLabel={`${toast} · ${t('cart.viewCart')}`}>
              <Ionicons name="checkmark-circle" size={18} color={MARCHE.ink} /><TexteEquilibre style={shopStyles.toastTxt}>{toast} · {t('cart.viewCart')}</TexteEquilibre>
            </ToucheAnimee>
          ) : null}

          {/* Détail produit — page plein écran façon AppUser (calque absolu
              DANS le modal boutique : évite le conflit de modals iOS). */}
          {selectedProduct ? (
            <FicheProduit
              key={String(selectedProduct.id)}
              produit={selectedProduct}
              boutique={selectedShop}
              onFermer={() => setSelectedProduct(null)}
              onAjouter={(qty, option, note) => addToCart(selectedShop, selectedProduct, qty, option, note)}
            />
          ) : null}
        </Animated.View>
      </Modal>

      {toast ? (
        <Animated.View style={[shopStyles.toast, { transform: [{ scale: popToast }] }]}><Ionicons name="checkmark-circle" size={18} color={MARCHE.ink} /><TexteEquilibre style={shopStyles.toastTxt}>{toast}</TexteEquilibre></Animated.View>
      ) : null}
    </SafeAreaView>
  );
};

const shopStyles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },
  header: { paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 12 },
  headerCompact: { height: 8 },
  // Puces de filtre sous la recherche (défilent si elles débordent).
  // flexShrink 0 : la liste des boutiques dessous ne la tasse jamais (pastilles rognées en haut).
  pucesWrap: { flexGrow: 0, flexShrink: 0, marginBottom: 4 },
  puces: { paddingHorizontal: TAILLES.marge, paddingBottom: 4, alignItems: 'center' },
  puce: { flexDirection: 'row', alignItems: 'center', height: 36, paddingHorizontal: 14, borderRadius: RAYON.puce, marginRight: 8, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border },
  puceOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  puceTxt: { ...TYPO.boutonPetit, color: THEME.muted, marginLeft: 6 },
  puceTxtOn: { color: MARCHE.blanc },
  // Carte boutique : en-tête CarteBoutique (enCarte false) + ligne horaires / distance alignée sur le texte.
  carteBoutique: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  carteBoutiqueInfos: { marginLeft: 76 + 16 },
  carteTrouve: { fontSize: 12, fontWeight: '600', color: THEME.muted, marginTop: 4 },
  title: { fontSize: 34, fontWeight: '800', color: THEME.ink, letterSpacing: -0.68, lineHeight: 40 },
  subtitle: { fontSize: 13, color: THEME.muted, marginTop: 4, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTxt: { fontSize: 14, color: THEME.muted, marginTop: 12, fontWeight: '600', textAlign: 'center' },
  retryBtn: { marginTop: 16, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, paddingHorizontal: 24, height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, alignItems: 'center', justifyContent: 'center' },
  retryTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  shopName: { fontSize: 16, fontWeight: '600', color: THEME.ink },
  shopAddr: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '400' },
  detailHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 56, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: THEME.border },
  backBtn: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  detailTitle: { fontSize: 18, fontWeight: '700', color: THEME.ink, flexShrink: 1 },
  prodRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: THEME.border },
  prodMain: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  prodImg: { width: 56, height: 56, flexShrink: 0, borderRadius: 12, backgroundColor: THEME.subtle, marginRight: 12 },
  prodName: { fontSize: 16, fontWeight: '600', color: THEME.ink },
  prodSub: { fontSize: 13, color: THEME.muted, marginTop: 1, fontWeight: '400' },
  prodSurDemande: { fontSize: 14, fontWeight: '600', color: THEME.muted, marginTop: 3 },
  prodPrice: { fontSize: 15, fontWeight: '700', color: MARCHE.terra, marginTop: 3, flexShrink: 0, fontVariant: ['tabular-nums'] },
  prodBase: { fontSize: 12, color: THEME.faint, marginLeft: 8, marginTop: 4, textDecorationLine: 'line-through', flexShrink: 0, fontVariant: ['tabular-nums'] },
  addBtn: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.subtle, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  toast: { position: 'absolute', bottom: 24, left: 24, right: 24, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, borderRadius: TAILLES.rayonCarte, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', ...THEME.shadow },
  toastTxt: { color: THEME.ink, fontWeight: '700', marginLeft: 8, flex: 1 },
  // Barre de recherche (boutiques + produits)
  searchWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.champ, paddingHorizontal: 16, height: TAILLES.champ, marginHorizontal: TAILLES.marge, marginBottom: 12, borderWidth: 1, borderColor: THEME.border },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 16, color: THEME.ink, paddingVertical: 0 },
  searchSpin: { width: 18, height: 18 },
  // Puces « Près de moi » / « Ouvert maintenant »
  filtres: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: TAILLES.marge, marginBottom: 4 },
  filtreChip: { flexDirection: 'row', alignItems: 'center', height: 36 },
  filtreTxt: { marginLeft: 6 },
  videCentre: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  // Pop-up détail produit
  pdOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: MARCHE.voile },
  pdSheet: { backgroundColor: THEME.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, maxHeight: '86%' },
  pdClose: { alignSelf: 'flex-end', width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  pdImg: { width: '100%', height: 230, borderRadius: 24, backgroundColor: THEME.subtle, marginBottom: 16 },
  pdShopRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  pdShopTxt: { fontSize: 13, color: THEME.muted, fontWeight: '700', marginLeft: 6, flex: 1 },
  pdAddBtn: { marginTop: 16, borderWidth: 1, borderColor: MARCHE.accent, backgroundColor: MARCHE.accent, borderRadius: RAYON.bouton, height: TAILLES.bouton, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  pdAddTxt: { ...TYPO.bouton, color: MARCHE.surAccent, marginLeft: 8 },
  // Page détail produit plein écran (façon AppUser)
  // top: 56 → sous la barre d'état (encoche/Dynamic Island), jamais dessous.
  // paddingBottom posé au rendu : au-dessus de la barre système (Android) et de la barre d'accueil (iOS).
  // Pastilles d'options (fiche à plusieurs options)
}));

export default ShopsScreen;
