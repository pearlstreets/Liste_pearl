import React from "react";
import { getProductOptions, prefetchShopOptions, getShopCatalogue } from "../../services/products";
import { optionDOffice, ficheEpuisee, optionEpuisee, plafonner, varianteDeLOption, cleVariante } from "../../lib/variantes";
import { loadShops, peekShops, hydrateShops, enrichirBoutiques, loadInfosBoutiques, ajouterInfos, boutiquesPourRecherche, trierBoutiques, distanceKm } from "../../lib/shopsCache";
import { fetchAddresses } from "../../services/addresses";
import * as Location from "expo-location";
import InfosCarteBoutique from "./InfosCarteBoutique";
import { takePendingShop, onOpenShop } from "../../lib/openShop";
import { useTranslation } from "react-i18next";
import { DeviceEventEmitter } from "react-native";
import Modal from "../../components/DeuxEcrans";
import BoutonPanierFlottant from "../cart/parcours/BoutonPanierFlottant";
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator, Image, ScrollView, RefreshControl, Animated, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SqueletteBoutiques } from "../../components/ui/Squelette";
import { SqueletteRechercheBoutiques } from "../../components/ui/squelettes/Acheter";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, SERIF, TAILLES, TYPO } from "../../components/ui/marche";
import { BRAND, THEME } from "../../components/commun/theme";
import { useCurrency } from "../../components/commun/devise";
import { KEY_CART, KEY_FAV_SHOPS } from "../../lib/constants";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { sousCategorie } from "../../lib/sousCategorie";
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { allerA } from "../../app/onglets";
import CarteBoutique, { useInfosCartesBoutiques } from "./CarteBoutique";
import { filtrerBoutiques, modesConnus } from "./logiqueAcheter";
import { favorisVisibles } from "../../lib/boutiquesEnLigne";
import { ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { usePoigneePage } from "../cart/orders/PoigneePage";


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
  const [toast, setToast] = React.useState('');
  // Détail produit (ouvert au tap d'une carte produit) + barres de recherche
  // boutiques / produits. Demande user.
  const [selectedProduct, setSelectedProduct] = React.useState(null);
  const [shopSearch, setShopSearch] = React.useState('');
  const [productSearch, setProductSearch] = React.useState('');
  const [pdQty, setPdQty] = React.useState(1);
  const [pdNote, setPdNote] = React.useState('');
  // Options de la fiche ouverte : undefined = lecture en cours, null = inconnues
  // (l'article part sans option, comme avant), sinon { libelle, options }.
  const [pdOptions, setPdOptions] = React.useState(null);
  const [pdOption, setPdOption] = React.useState(null);
  const [busyAdd, setBusyAdd] = React.useState(null); // id du produit dont on lit les options
  const pdReqRef = React.useRef(0);
  // Filtres de la liste : favoris seuls, mode de réception (null = tous).
  const [favorisSeuls, setFavorisSeuls] = React.useState(false);
  const [filtreMode, setFiltreMode] = React.useState(null);
  // Boutiques vues à l'écran : leurs infos (modes, minimum) sont lues.
  const [idsVus, setIdsVus] = React.useState('');
  const toastTimer = React.useRef(null);
  React.useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  // Horaires / position / rayon des boutiques (serveur récent), position de l'utilisateur
  // (GPS déjà autorisé, sinon adresse par défaut), tri par distance et filtre « Ouvert maintenant ».
  const [infos, setInfos] = React.useState(null);
  const [position, setPosition] = React.useState(null); // { latitude, longitude, source: 'gps' | 'adresse' }
  const [triProche, setTriProche] = React.useState(true);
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
      const data = await loadShops('product_purchase', { force: force === true });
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
    loadInfosBoutiques().then((m) => { if (vivant && m && m.size) setInfos(m); });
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
  const lirePositionGps = React.useCallback(async (demander) => {
    try {
      let perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted && demander && perm.canAskAgain !== false) perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return false;
      let pos = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 }).catch(() => null);
      if (!pos) pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = pos && pos.coords;
      if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return false;
      setPosition({ latitude: c.latitude, longitude: c.longitude, source: 'gps' });
      return true;
    } catch (e) {
      return false;
    }
  }, []);

  // La liste ne porte que 12 annonces par boutique : à l'ouverture de sa fiche,
  // son catalogue complet remplace ces annonces (rien ne change si la lecture échoue).
  const chargerCatalogue = React.useCallback((shop) => {
    if (!shop || !(shop.total > (shop.products || []).length)) return;
    getShopCatalogue('product_purchase', shop.id).then((products) => {
      if (!Array.isArray(products) || products.length <= (shop.products || []).length) return;
      setSelectedShop((cur) => (cur && cur.id === shop.id ? { ...cur, products } : cur));
      if (products.some((p) => p.options === undefined)) prefetchShopOptions(shop.id);
    }).catch(() => {});
  }, []);

  // Fiche demandée depuis Menus (Soir libre, courses) : ouvre la boutique donnée.
  React.useEffect(() => {
    const ouvrir = (shop) => {
      if (!shop) return;
      setSelectedProduct(null); setProductSearch(''); setSelectedShop(shop);
      if ((shop.products || []).some((p) => p.options === undefined)) prefetchShopOptions(shop.id);
      chargerCatalogue(shop);
    };
    ouvrir(takePendingShop());
    return onOpenShop(() => ouvrir(takePendingShop()));
  }, [chargerCatalogue]);

  // Boutiques favorites : même stockage que Comparer et Favoris (KEY_FAV_SHOPS,
  // tableau de noms).
  const [favShops, setFavShops] = React.useState([]);
  const loadFavShops = React.useCallback(async () => {
    try { const raw = await AsyncStorage.getItem(KEY_FAV_SHOPS); const arr = raw ? JSON.parse(raw) : []; setFavShops(Array.isArray(arr) ? arr : []); }
    catch (e) { setFavShops([]); }
  }, []);
  React.useEffect(() => { if (visible) loadFavShops(); }, [visible, loadFavShops, favTick]);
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
  const toggleShopFav = async (shop) => {
    try {
      const name = String(shop?.name || '');
      if (!name) return;
      // Relu juste avant l'écriture : un favori posé ailleurs n'est pas écrasé.
      const raw = await AsyncStorage.getItem(KEY_FAV_SHOPS);
      const cur = raw ? JSON.parse(raw) : [];
      const set = new Set(Array.isArray(cur) ? cur : []);
      if (set.has(name)) set.delete(name); else set.add(name);
      const out = [...set];
      setFavShops(out);
      await AsyncStorage.setItem(KEY_FAV_SHOPS, JSON.stringify(out));
    } catch (e) {}
  };

  const shopsInfos = React.useMemo(() => ajouterInfos(shops, infos), [shops, infos]);
  const aPositions = shopsInfos.some((s) => s && s.latitude != null && s.longitude != null);
  const aHoraires = shopsInfos.some((s) => s && typeof s.isOpenNow === 'boolean');

  // Une seule lecture de la position, quand l'écran est visible et qu'au moins une boutique a des coordonnées.
  const positionLue = React.useRef(false);
  React.useEffect(() => {
    if (!visible || !aPositions || positionLue.current) return;
    positionLue.current = true;
    (async () => {
      if (await lirePositionGps(false)) return;
      try {
        const liste = await fetchAddresses();
        const a = (liste || []).find((x) => x && x.is_default) || (liste || [])[0];
        const lat = a ? parseFloat(a.lat) : NaN;
        const lng = a ? parseFloat(a.lang ?? a.lng) : NaN;
        if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
          setPosition((p) => p || { latitude: lat, longitude: lng, source: 'adresse' });
        }
      } catch (e) {}
    })();
  }, [visible, aPositions, lirePositionGps]);

  // « Près de moi » : 1er tap = autorisation GPS demandée ; position GPS déjà là = tri par distance activé ou coupé.
  const toucherProche = async () => {
    if (position && position.source === 'gps') { setTriProche((v) => !v); return; }
    setTriProche(true);
    await lirePositionGps(true);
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
    try {
      const raw = await AsyncStorage.getItem(KEY_CART);
      const existing = raw ? (JSON.parse(raw) || []) : [];
      const variant = varianteDeLOption(option);
      const cap = option && option.stock !== null && option.stock !== undefined ? option.stock : null;
      const cle = cleVariante(variant);
      const idx = existing.findIndex(e => (product.id != null && e && e.productId != null)
        ? String(e.productId) === String(product.id) && cleVariante(e.variant) === cle
        : String(e.name || '').toLowerCase().trim() === String(product.name || '').toLowerCase().trim() &&
          String(e.shop || '').toLowerCase().trim() === String(shop.name || '').toLowerCase().trim()
      );
      if (idx >= 0) {
        existing[idx].qty = plafonner((existing[idx].qty || 1) + qty, cap);
        existing[idx].price = product.price || existing[idx].price;
        if (cap !== null) existing[idx].maxQty = cap;
        const n = String(note || '').trim();
        if (n) {
          const avant = String(existing[idx].note || '').trim();
          existing[idx].note = !avant ? n : (avant.split('\n').includes(n) ? avant : `${avant}\n${n}`);
        }
      } else {
        existing.push({
          name: product.name,
          detail: sousCategorie(product) || product.description || '',
          unitPrice: '',
          qty: qty,
          price: product.price || 0,
          shop: shop.name,
          shopId: shop.id,
          // productId réel → le serveur valide le vrai prix catalogue et résout
          // les coords boutique pour l'itinéraire livreur (createDeliveryOrder).
          productId: product.id,
          companyId: shop.id,
          image: product.image || '',
          category: shop.category || 'product_purchase',
          ...(variant ? { variant } : {}),
          ...(cap !== null ? { maxQty: cap } : {}),
          ...(String(note || '').trim() ? { note: String(note).trim() } : {}),
        });
      }
      await AsyncStorage.setItem(KEY_CART, JSON.stringify(existing));
      DeviceEventEmitter.emit('CART_UPDATED');
      setToast(`${product.name} : ${t('shops.added', 'ajouté au panier')}`);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => { toastTimer.current = null; setToast(''); }, 1600);
    } catch (e) {}
  };

  // Fiche ouverte : options lues (liste, sinon boutique/fiche). Une seule
  // option non épuisée est prise d'office.
  const ouvrirFiche = (item, connues) => {
    setPdQty(1); setPdNote(''); setPdOption(null); setSelectedProduct(item);
    const req = ++pdReqRef.current;
    const appliquer = (o) => {
      if (req !== pdReqRef.current) return;
      setPdOptions(o || null);
      setPdOption(optionDOffice(o && o.options));
    };
    const deja = connues !== undefined ? connues : item.options;
    if (deja !== undefined) { appliquer(deja); return; }
    setPdOptions(undefined);
    getProductOptions(item.id, selectedShop?.id).then(appliquer, () => appliquer(null));
  };

  // Bouton « + » : produit simple ou option unique = ajout direct ; plusieurs
  // options (ou toutes épuisées) = la fiche s'ouvre pour choisir.
  const ajoutRapide = async (item) => {
    if (busyAdd != null) return;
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
    setSelectedProduct(null); setSelectedShop(item); setProductSearch('');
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
      />
      <View style={shopStyles.carteBoutiqueInfos}>
        <InfosCarteBoutique boutique={item} km={kmParId.get(String(item.id))} langue={i18n.language} />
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
        {item.image ? (
          <Image source={{ uri: item.image }} style={shopStyles.prodImg} resizeMode="cover" />
        ) : (
          <View style={[shopStyles.prodImg, shopStyles.coverPlaceholder]}><Ionicons name="cube-outline" size={22} color={THEME.faint} /></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={shopStyles.prodName} numberOfLines={1}>{item.name}</Text>
          {item.subcategory ? <Text style={shopStyles.prodSub} numberOfLines={1}>{sousCategorie(item)}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={shopStyles.prodPrice} numberOfLines={1}>{fmtPrice(item.price)}</Text>
            {item.promo ? <Text style={shopStyles.prodBase} numberOfLines={1}>{fmtPrice(item.basePrice)}</Text> : null}
          </View>
        </View>
      </TouchableOpacity>
      {/* Restaurant au seul sur place : pas d'ajout au panier. */}
      {item.surPlaceSeul ? null : (
      <TouchableOpacity style={shopStyles.addBtn} onPress={() => ajoutRapide(item)} disabled={busyAdd != null}
        accessibilityRole="button" accessibilityLabel={`${t('cart.add', 'Ajouter')} ${item.name}`} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        {busyAdd === item.id ? <ActivityIndicator color={MARCHE.ink} size="small" /> : <Ionicons name="add" size={22} color={MARCHE.ink} />}
      </TouchableOpacity>
      )}
    </View>
  );

  // Filtres de recherche (boutiques + produits d'une boutique). Insensible à la casse.
  const _q = (s) => String(s || '').toLowerCase().trim();
  // Infos des boutiques vues à l'écran ; toutes quand un filtre de mode est choisi.
  const idsAInformer = filtreMode
    ? (Array.isArray(shops) ? shops : []).map((s) => s && s.id).filter((id) => id != null).map(String).join(',')
    : idsVus;
  const infosShops = useInfosCartesBoutiques(idsAInformer ? idsAInformer.split(',') : [], visible);
  const modes = modesConnus(infosShops);
  // Recherche : boutiques enrichies par la recherche serveur du mot quand elle est arrivée.
  const qRecherche = shopSearch.trim();
  const baseRecherche = enrichi && enrichi.q === qRecherche ? ajouterInfos(enrichi.data, infos) : shopsInfos;
  const boutiquesCherchees = qRecherche ? boutiquesPourRecherche(baseRecherche, qRecherche) : shopsInfos;
  // Puces Favoris / mode de réception, puis favoris en tête (ordre d'origine gardé, comme Comparer),
  // les plus proches si la position est connue, « Ouvert maintenant ».
  const boutiquesFiltrees = filtrerBoutiques(boutiquesCherchees, { favorisSeuls, mode: filtreMode, favShops, infos: infosShops });
  const lignesTriees = trierBoutiques(boutiquesFiltrees, {
    estFavori: (b) => isShopFav(b.name),
    position: triProche ? position : null,
    ouvertSeul: ouvertSeul && aHoraires,
  });
  const kmParId = new Map();
  if (position) lignesTriees.forEach((l) => kmParId.set(String(l.boutique.id), distanceKm(position, l.boutique)));
  const filteredShops = lignesTriees.map((l) => l.boutique);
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
  if (aPositions) puces.push({ cle: 'proche', libelle: t('shops.nearMe', 'Près de moi'), icone: 'navigate-outline', on: procheActif, onPress: toucherProche });
  if (aHoraires) puces.push({ cle: 'ouvert', libelle: t('shops.openNowFilter', 'Ouvert maintenant'), icone: 'time-outline', on: ouvertSeul, onPress: () => setOuvertSeul((v) => !v) });
  if (typeof onOpenRayons === 'function') puces.push({ cle: 'rayons', libelle: t('shops.parcourirRayons', 'Parcourir les rayons'), icone: 'basket-outline', on: false, onPress: () => onOpenRayons() });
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

      {!loading && !error && shops.length > 0 ? (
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

      {!loading && !error && shops.length > 0 && puces.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={shopStyles.pucesWrap}
          contentContainerStyle={shopStyles.puces} keyboardShouldPersistTaps="handled">
          {puces.map((p) => (
            <TouchableOpacity key={p.cle} activeOpacity={0.8} onPress={p.onPress} style={[shopStyles.puce, p.on && shopStyles.puceOn]}
              accessibilityRole="button" accessibilityState={{ selected: p.on }} accessibilityLabel={p.libelle}>
              <Ionicons name={p.icone} size={15} color={p.on ? MARCHE.blanc : THEME.muted} />
              <Text style={[shopStyles.puceTxt, p.on && shopStyles.puceTxtOn]} numberOfLines={1}>{p.libelle}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}

      {loading ? (
        <View>
          <SqueletteRechercheBoutiques />
          <View style={{ paddingTop: 16 }}>
            <SqueletteBoutiques />
          </View>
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
          extraData={[favShops, infosShops, position, infos]}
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
            <TouchableOpacity activeOpacity={0.8} style={[shopStyles.toast, { bottom: 24 + insets.bottom }]}
              onPress={() => { setSelectedShop(null); allerA(navigation, 'cart'); }}
              accessibilityRole="button" accessibilityLabel={`${toast} · ${t('cart.viewCart')}`}>
              <Ionicons name="checkmark-circle" size={18} color={MARCHE.ink} /><TexteEquilibre style={shopStyles.toastTxt}>{toast} · {t('cart.viewCart')}</TexteEquilibre>
            </TouchableOpacity>
          ) : null}

          {/* Détail produit — page plein écran façon AppUser (overlay absolu
              DANS le modal boutique : évite le conflit de modals iOS). */}
          {selectedProduct ? (
            <KeyboardAvoidingView style={shopStyles.pdFull} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
                <View style={shopStyles.pdHeroWrap}>
                  {selectedProduct?.image ? (
                    <Image source={{ uri: selectedProduct.image }} style={shopStyles.pdHero} resizeMode="cover" />
                  ) : (
                    <View style={[shopStyles.pdHero, shopStyles.coverPlaceholder]}><Ionicons name="cube-outline" size={54} color={THEME.faint} /></View>
                  )}
                </View>
                <View style={shopStyles.pdBody}>
                  <Text style={shopStyles.pdName} numberOfLines={2}>{selectedProduct?.name}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
                    <Text style={shopStyles.pdPrice} numberOfLines={1}>{selectedProduct ? fmtPrice(selectedProduct.price) : ''}</Text>
                    {selectedProduct?.promo ? <Text style={shopStyles.pdBase} numberOfLines={1}>{fmtPrice(selectedProduct.basePrice)}</Text> : null}
                  </View>
                  {selectedShop?.name ? <Text style={shopStyles.pdStore} numberOfLines={1}>{selectedShop.name}</Text> : null}
                  {selectedShop?.address ? (
                    <View style={shopStyles.pdLocRow}>
                      <Ionicons name="location-outline" size={16} color={THEME.muted} />
                      <Text style={shopStyles.pdLocTxt} numberOfLines={2}>{selectedShop.address}</Text>
                    </View>
                  ) : null}
                  {selectedProduct?.subcategory ? <Text style={shopStyles.pdSub}>{sousCategorie(selectedProduct)}</Text> : null}
                  {selectedProduct?.description ? <TexteEquilibre style={shopStyles.pdDesc}>{selectedProduct.description}</TexteEquilibre> : null}
                  {/* Options de la fiche : pastilles simples, option épuisée grisée
                      et non sélectionnable. */}
                  {pdOptions && Array.isArray(pdOptions.options) && pdOptions.options.length > 0 ? (
                    <>
                      <Text style={shopStyles.pdSectionTitle}>{pdOptions.libelle || t('stock.option', 'Option')}</Text>
                      <View style={shopStyles.optWrap}>
                        {pdOptions.options.map((o, i) => {
                          const epuisee = optionEpuisee(o);
                          const on = !!pdOption && pdOption.title === o.title;
                          return (
                            <TouchableOpacity key={String(o.id ?? o.title) + ':' + i} activeOpacity={0.8} disabled={epuisee}
                              onPress={() => { setPdOption(o); setPdQty((q) => plafonner(q, o.stock)); }}
                              style={[shopStyles.optChip, on && shopStyles.optChipOn, epuisee && shopStyles.optChipOff]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: on, disabled: epuisee }}
                              accessibilityLabel={epuisee ? `${o.title}, ${t('stock.soldOut', 'Épuisé')}` : o.title}>
                              <Text style={[shopStyles.optChipTxt, on && shopStyles.optChipTxtOn, epuisee && shopStyles.optChipTxtOff]} numberOfLines={1}>{o.title}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </>
                  ) : null}
                  <Text style={shopStyles.pdSectionTitle}>{t('shops.instructions', 'Instructions spéciales')}</Text>
                  <TextInput
                    value={pdNote}
                    onChangeText={setPdNote}
                    placeholder={t('shops.addComment', 'Ajouter un commentaire')}
                    placeholderTextColor={THEME.faint}
                    style={shopStyles.pdNoteInput}
                    multiline
                  />
                </View>
              </ScrollView>
              {/* Croix hors du défilement (seule sortie de la fiche, la poignée est dessous),
                  toujours sous l'encoche / la barre d'état. */}
              <TouchableOpacity onPress={() => setSelectedProduct(null)} style={[shopStyles.pdCloseFloat, { top: insets.top + 8 }]}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityRole="button" accessibilityLabel={t('profile.close', 'Fermer')}>
                <Ionicons name="close" size={22} color={THEME.ink} />
              </TouchableOpacity>
              {selectedProduct && selectedProduct.surPlaceSeul ? null : (() => {
                // Plafond = stock de l'option choisie (null = non suivi).
                const opts = pdOptions && Array.isArray(pdOptions.options) ? pdOptions.options : [];
                const cap = pdOption && pdOption.stock !== null && pdOption.stock !== undefined ? pdOption.stock : null;
                const enLecture = pdOptions === undefined;
                const epuise = ficheEpuisee(opts);
                const aChoisir = opts.length > 1 && !pdOption;
                const bloque = enLecture || epuise || aChoisir;
                const auPlafond = cap !== null && pdQty >= cap;
                return (
              <View style={[shopStyles.pdFooter, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
                <TouchableOpacity style={[shopStyles.pdQtyBtn, pdQty <= 1 && { opacity: 0.4 }]} onPress={() => setPdQty((q) => Math.max(1, q - 1))}
                  accessibilityRole="button" accessibilityLabel={t('cart.qtyMinus', 'moins')}>
                  <Ionicons name="remove" size={20} color={THEME.ink} />
                </TouchableOpacity>
                <TouchableOpacity style={[shopStyles.pdAddBig, bloque && shopStyles.pdAddBigOff]} activeOpacity={0.9} disabled={bloque}
                  onPress={() => { if (selectedProduct) { addToCart(selectedShop, selectedProduct, plafonner(pdQty, cap), pdOption, pdNote); } setSelectedProduct(null); }}
                  accessibilityRole="button" accessibilityState={{ disabled: bloque }} accessibilityLabel={t('cart.add', 'Ajouter')}>
                  {enLecture ? <ActivityIndicator color={MARCHE.surAccent} /> : (
                    <Text style={shopStyles.pdAddBigTxt} numberOfLines={1}>
                      {epuise ? t('stock.soldOut', 'Épuisé') : aChoisir ? t('stock.chooseOption', 'Choisissez une option') : `${t('cart.add', 'Ajouter')} ${pdQty} · ${selectedProduct ? fmtPrice((Number(selectedProduct.price) || 0) * pdQty) : ''}`}
                    </Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity style={[shopStyles.pdQtyBtn, auPlafond && { opacity: 0.4 }]} onPress={() => setPdQty((q) => plafonner(q + 1, cap))}
                  accessibilityRole="button" accessibilityLabel={t('cart.qtyPlus', 'plus')}>
                  <Ionicons name="add" size={20} color={THEME.ink} />
                </TouchableOpacity>
              </View>
                );
              })()}
            </KeyboardAvoidingView>
          ) : null}
        </Animated.View>
      </Modal>

      {toast ? (
        <View style={shopStyles.toast}><Ionicons name="checkmark-circle" size={18} color={MARCHE.ink} /><TexteEquilibre style={shopStyles.toastTxt}>{toast}</TexteEquilibre></View>
      ) : null}
    </SafeAreaView>
  );
};

const shopStyles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },
  header: { paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 12 },
  headerCompact: { height: 8 },
  // Puces de filtre sous la recherche (défilent si elles débordent).
  pucesWrap: { flexGrow: 0, marginBottom: 4 },
  puces: { paddingHorizontal: TAILLES.marge, paddingBottom: 4, alignItems: 'center' },
  puce: { flexDirection: 'row', alignItems: 'center', height: 36, paddingHorizontal: 14, borderRadius: RAYON.puce, marginRight: 8, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border },
  puceOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  puceTxt: { ...TYPO.boutonPetit, color: THEME.muted, marginLeft: 6 },
  puceTxtOn: { color: MARCHE.blanc },
  // Carte boutique : en-tête CarteBoutique (enCarte false) + ligne horaires / distance alignée sur le texte.
  carteBoutique: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  carteBoutiqueInfos: { marginLeft: 64 + 12 },
  title: { fontSize: 34, fontWeight: '800', color: THEME.ink, letterSpacing: -0.68, lineHeight: 40 },
  subtitle: { fontSize: 13, color: THEME.muted, marginTop: 4, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTxt: { fontSize: 14, color: THEME.muted, marginTop: 12, fontWeight: '600', textAlign: 'center' },
  retryBtn: { marginTop: 16, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, paddingHorizontal: 24, height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, alignItems: 'center', justifyContent: 'center' },
  retryTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  coverPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  shopName: { fontSize: 16, fontWeight: '600', color: THEME.ink },
  shopAddr: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '400' },
  detailHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 56, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: THEME.border },
  backBtn: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  detailTitle: { fontSize: 18, fontWeight: '700', color: THEME.ink, flexShrink: 1 },
  prodRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: THEME.border },
  prodMain: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  prodImg: { width: 56, height: 56, flexShrink: 0, borderRadius: 12, backgroundColor: THEME.subtle, marginRight: 12 },
  prodName: { fontSize: 16, fontWeight: '600', color: THEME.ink },
  prodSub: { fontSize: 13, color: THEME.muted, marginTop: 1, fontWeight: '400' },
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
  pdName: { fontSize: 22, fontWeight: '700', color: THEME.ink, letterSpacing: -0.4 },
  pdSub: { fontSize: 13, color: THEME.muted, marginTop: 4, fontWeight: '600' },
  pdPrice: { fontSize: 24, fontWeight: '800', color: THEME.ink, marginTop: 12, flexShrink: 0, fontVariant: ['tabular-nums'] },
  pdBase: { fontSize: 15, color: THEME.faint, marginLeft: 8, marginBottom: 3, textDecorationLine: 'line-through', flexShrink: 0, fontVariant: ['tabular-nums'] },
  pdDesc: { fontSize: 14, color: THEME.muted, marginTop: 16, lineHeight: 21, fontWeight: '500' },
  pdShopRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  pdShopTxt: { fontSize: 13, color: THEME.muted, fontWeight: '700', marginLeft: 6, flex: 1 },
  pdAddBtn: { marginTop: 16, borderWidth: 1, borderColor: MARCHE.accent, backgroundColor: MARCHE.accent, borderRadius: RAYON.bouton, height: TAILLES.bouton, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  pdAddTxt: { ...TYPO.bouton, color: MARCHE.surAccent, marginLeft: 8 },
  // Page détail produit plein écran (façon AppUser)
  pdFull: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: THEME.bg },
  pdHeroWrap: { width: '100%', height: 300, backgroundColor: THEME.subtle },
  pdHero: { width: '100%', height: '100%' },
  // top: 56 → sous la barre d'état (encoche/Dynamic Island), jamais dessous.
  pdCloseFloat: { position: 'absolute', top: 56, left: 16, zIndex: 2, elevation: 4, width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', ...THEME.shadowSm, borderWidth: 1, borderColor: THEME.border },
  pdBody: { paddingHorizontal: 20, paddingTop: 16 },
  pdStore: { fontSize: 16, fontWeight: '600', color: THEME.ink, marginTop: 12 },
  pdLocRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  pdLocTxt: { fontSize: 13, color: THEME.muted, fontWeight: '600', flex: 1, marginLeft: 6 },
  pdSectionTitle: { fontSize: 16, fontWeight: '700', color: THEME.ink, marginTop: 24, marginBottom: 12 },
  pdNoteInput: { minHeight: 96, borderWidth: 1, borderColor: THEME.border, borderRadius: RAYON.champ, padding: 16, fontSize: 14, color: THEME.ink, textAlignVertical: 'top', backgroundColor: THEME.card },
  // paddingBottom posé au rendu : au-dessus de la barre système (Android) et de la barre d'accueil (iOS).
  pdFooter: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 12, borderTopWidth: 1, borderTopColor: THEME.border, backgroundColor: THEME.card },
  pdQtyBtn: { width: TAILLES.bouton, height: TAILLES.bouton, flexShrink: 0, borderRadius: TAILLES.bouton / 2, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center' },
  pdAddBig: { flex: 1, marginHorizontal: 12, borderWidth: 1, borderColor: MARCHE.accent, backgroundColor: MARCHE.accent, borderRadius: RAYON.bouton, height: TAILLES.bouton, alignItems: 'center', justifyContent: 'center' },
  pdAddBigTxt: { ...TYPO.bouton, color: MARCHE.surAccent },
  pdAddBigOff: { opacity: 0.45 },
  // Pastilles d'options (fiche à plusieurs options)
  optWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optChip: { paddingHorizontal: 16, height: 36, justifyContent: 'center', borderRadius: RAYON.puce, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, maxWidth: '100%' },
  optChipOn: { borderColor: MARCHE.noir, backgroundColor: MARCHE.noir },
  optChipOff: { backgroundColor: THEME.subtle, borderColor: THEME.border, opacity: 0.5 },
  optChipTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  optChipTxtOn: { color: MARCHE.blanc },
  optChipTxtOff: { color: THEME.faint },
}));

export default ShopsScreen;
