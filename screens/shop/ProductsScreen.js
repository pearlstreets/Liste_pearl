import React from "react";
import { separerDoublons, cumulerQuantite, ajouterAuPanier, champsCommande } from "../../lib/panier";
import { matchProduct, nameMatches, termesDeRecherche, SEUIL_SUR } from "../../lib/matchProduct";
import { paquetsPourBesoin } from "../../lib/paquetsPourBesoin";
import { allerA } from "../../app/onglets";
import CarteBoutique, { useInfosCartesBoutiques } from "./CarteBoutique";
import { cleBoutique as cleDe, selectionCochee, resumeSelection, libelleNet, separerAuPanier, analyseComparaison, estMeilleurPrix, textePartageComparaison } from "./logiqueAcheter";
import BoutonPanierFlottant from "../cart/parcours/BoutonPanierFlottant";
import { loadShops, peekShops, hydrateShops, enrichirBoutiques, fusionnerBoutiques } from "../../lib/shopsCache";
import { libelleDetail } from "../../lib/libelleDetail";
import { useTranslation } from "react-i18next";
import { DeviceEventEmitter } from "react-native";
import { leger } from "../../lib/natif/haptique";
import SearchPopup from "../../components/SearchPopup";
import Modal from "../../components/DeuxEcrans";
import { View, Text, TouchableOpacity, FlatList, ScrollView, Alert, Animated, Share } from "react-native";
import { useGlisserPourFermer, ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useIsFocused } from "@react-navigation/native";
import { SqueletteComparer } from "../../components/ui/Squelette";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { loadListItems } from "../../lib/listStore";
import RepeatButton from "../../components/ui/RepeatButton";
import { MARCHE, RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { useCurrency } from "../../components/commun/devise";
import { ProductThumb } from "../../components/commun/ProductImage";
import { VignetteProduit } from "./ImageProduit";
import { Square } from "../../components/commun/Coches";
import { KEY_ITEMS, KEY_ACTIVE_LIST, DEFAULT_LIST_ID, listItemsKey, KEY_SELECTED, KEY_CART, KEY_FAV_SHOPS, KEY_FAV_PRODUCTS } from "../../lib/constants";
import { modifierFavoris, onFavorisChange } from "../../lib/favorisCompte";
import { LIEN_PEARL_LIST } from "../list/logiqueListe";
import { sousCategorie } from "../../lib/sousCategorie";
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { BoutonRessort, usePop } from '../../components/ui/anim';

// Confirmation « Ajouté » : même bouton, animable (rebond à l'apparition).
const ToucheAnimee = Animated.createAnimatedComponent(TouchableOpacity);

// Aucun vrai délai de livraison par boutique n'est connu de l'app : la
// stratégie « Le plus rapide » reste masquée tant que c'est le cas.
const DELAIS_CONNUS = false;

// Infos réelles des boutiques (minimum de commande, modes) : CarteBoutique
// (lireInfosBoutiqueMemo, gardées 5 minutes, partagées avec Boutiques).

const SEARCH_MAP = require('../../data/search-map.json');

const prodStyles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },
  header: { paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 34, fontWeight: '800', color: THEME.ink, letterSpacing: -0.68, lineHeight: 40 },
  subtitle: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '600' },

  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit - 4, borderRadius: RAYON.segmentInterieur, paddingHorizontal: 8 },
  segBtnOn: { backgroundColor: MARCHE.accent },
  segTxt: { ...TYPO.boutonPetit, color: THEME.muted, marginLeft: 8, flexShrink: 1 },
  segTxtOn: { color: MARCHE.surAccent },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 12 },
  chip: { height: 36, justifyContent: 'center', paddingHorizontal: 16, borderRadius: RAYON.puce, marginRight: 8, marginBottom: 8, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  chipOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  chipTxt: { ...TYPO.boutonPetit, color: THEME.muted },
  chipTxtOn: { color: MARCHE.blanc },


  infoBanner: { marginHorizontal: TAILLES.marge, marginTop: 12, padding: 16, borderRadius: 16, backgroundColor: THEME.brandSoft, flexDirection: 'row', alignItems: 'center' },
  infoTxt: { flex: 1, fontSize: 13, color: THEME.ink, fontWeight: '600', marginLeft: 8, lineHeight: 18 },
  // « À acheter » dans le Panier : bandeau des économies (vert doux) et bouton Partager.
  gainBanner: { marginHorizontal: TAILLES.marge, marginTop: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 8, borderRadius: RAYON.carte, backgroundColor: MARCHE.terraSoft, borderWidth: 1, borderColor: MARCHE.reussiContour, flexDirection: 'row', alignItems: 'center' },
  gainIcone: { width: 36, height: 36, borderRadius: 18, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  gainTxt: { flex: 1, ...TYPO.boutonPetit, color: THEME.ink, marginLeft: 10, lineHeight: 19 },
  gainPartager: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingHorizontal: 10, marginLeft: 6, borderRadius: RAYON.bouton, backgroundColor: MARCHE.noir },
  gainPartagerTxt: { ...TYPO.detail, fontWeight: '700', color: MARCHE.blanc, marginLeft: 6 },
  badgeMeilleur: { flexDirection: 'row', alignItems: 'center', marginLeft: 8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: RAYON.petit, backgroundColor: MARCHE.accent },
  badgeMeilleurTxt: { fontSize: 11, fontWeight: '800', color: MARCHE.surAccent, marginLeft: 3 },

  card: { backgroundColor: THEME.card, borderRadius: RAYON.carte, padding: 16, marginHorizontal: TAILLES.marge, marginTop: 12, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  cardOn: { borderColor: THEME.brand, borderWidth: 2 },


  productRow: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: THEME.border },

  picked: { marginTop: 12, padding: 12, backgroundColor: THEME.subtle, borderRadius: 10 },
  pickedRow: { flexDirection: 'row', alignItems: 'center' },
  pickedBody: { flex: 1, marginLeft: 12 },
  pickedName: { fontSize: 15, fontWeight: '700', color: THEME.ink },
  pickedDetail: { fontSize: 12, color: THEME.muted, marginTop: 2, fontWeight: '600' },
  pickedPriceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  pickedPrice: { fontSize: 15, fontWeight: '600', color: THEME.ink },
  pickedUnit: { fontSize: 12, color: THEME.faint, marginLeft: 6, fontWeight: '600' },
  pickedFav: { marginLeft: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.puce, height: 36, paddingHorizontal: 3, borderWidth: 1, borderColor: THEME.border, marginLeft: 'auto' },
  stepBtn: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  stepBtnAdd: { width: 28, height: 28, borderRadius: 9, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  stepBtnDel: { width: 28, height: 28, borderRadius: 9, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, alignItems: 'center', justifyContent: 'center' },
  stepQty: { fontSize: 15, fontWeight: '700', color: THEME.ink, marginHorizontal: 6, minWidth: 18, textAlign: 'center' },

  addMoreBtn: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: THEME.borderInput, borderStyle: 'dashed', backgroundColor: THEME.card },
  addMoreTxt: { ...TYPO.boutonPetit, color: MARCHE.ink, marginLeft: 8 },
  totalsBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: THEME.border },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 13, fontWeight: '700', color: THEME.muted },
  totalValue: { fontSize: 13, fontWeight: '700', color: THEME.ink },
  grandLabel: { fontSize: 15, fontWeight: '600', color: THEME.ink },
  grandValue: { fontSize: 15, fontWeight: '600', color: THEME.brand },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 48 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: THEME.ink, textAlign: 'center' },
  emptyHint: { fontSize: 13, color: THEME.muted, textAlign: 'center', marginTop: 8, lineHeight: 19 },

  bottomWrap: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: THEME.card, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, paddingTop: 8, paddingBottom: 12, ...THEME.shadow },
  // Dans le Panier : le pied suit les boutiques dans la liste qui défile.
  bottomWrapSection: { position: 'relative', left: 0, right: 0, bottom: 0, marginHorizontal: TAILLES.marge, marginTop: 12, marginBottom: 8 },
  // Mêmes marges que le résumé et le bouton du pied (jamais collé au bord de la carte).
  bottomItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, marginHorizontal: TAILLES.marge, borderBottomWidth: 1, borderBottomColor: THEME.border },
  bottomItemBody: { flex: 1, marginLeft: 12 },
  bottomItemName: { fontSize: 13, fontWeight: '700', color: THEME.ink },
  bottomItemShop: { fontSize: 12, color: THEME.muted, fontWeight: '600', marginTop: 1 },
  bottomItemQty: { fontSize: 13, fontWeight: '700', color: THEME.muted, marginRight: 12 },
  bottomItemPrice: { fontSize: 13, fontWeight: '600', color: THEME.brand },
  bottomSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 8 },
  bottomCount: { fontSize: 14, fontWeight: '700', color: THEME.muted },
  bottomTotal: { fontSize: 18, fontWeight: '600', color: THEME.brand },
  cta: { marginHorizontal: TAILLES.marge, height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: MARCHE.noir, backgroundColor: MARCHE.noir, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', ...THEME.shadow },
  ctaTxt: { ...TYPO.bouton, color: MARCHE.blanc, marginLeft: 8 },
  ctaTxtSeul: { ...TYPO.bouton, color: MARCHE.blanc },
  ctaPlein: { height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: MARCHE.noir, backgroundColor: MARCHE.noir, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  ctaContour: { height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: MARCHE.border, backgroundColor: MARCHE.second, alignItems: 'center', justifyContent: 'center' },
  ctaContourTxt: { ...TYPO.bouton, color: THEME.ink },

  // Titre : nombre de boutiques de la proposition
  pastille: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.terraSoft, paddingHorizontal: 12, height: 32, borderRadius: RAYON.puce },
  pastilleNb: { marginLeft: 6, fontSize: 15, fontWeight: '800', color: THEME.ink },
  pastilleTxt: { marginLeft: 4, fontSize: 12, fontWeight: '700', color: THEME.muted },

  // Ligne de réglages : mode + Options
  reglages: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, marginTop: 4 },
  segmentLigne: { flex: 1, flexDirection: 'row', backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, borderRadius: RAYON.segment, padding: 4 },
  optionsBtn: { flexDirection: 'row', alignItems: 'center', height: TAILLES.boutonPetit + 6, paddingHorizontal: 12, marginLeft: 8, borderRadius: RAYON.segment, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, flexShrink: 0, maxWidth: 140 },
  optionsBtnOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  optionsTxt: { ...TYPO.boutonPetit, color: THEME.ink, marginLeft: 6, flexShrink: 1 },
  totalsInvite: { marginLeft: 8, fontSize: 13, color: THEME.faint, fontWeight: '600', flex: 1 },

  // Pied : « Voir tout » et toast
  voirTout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: TAILLES.marge, paddingTop: 8 },
  voirToutPlus: { fontSize: 13, fontWeight: '700', color: THEME.muted },
  voirToutTxt: { ...TYPO.boutonPetit, color: THEME.ink, marginRight: 4 },
  toast: { position: 'absolute', left: 16, right: 16, bottom: 12, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, borderRadius: TAILLES.rayonCarte, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', ...THEME.shadow },
  toastTxt: { color: THEME.ink, fontWeight: '700', marginLeft: 8, flex: 1 },

  // Feuille unique (Options, Voir tout, doublons)
  voile: { flex: 1, backgroundColor: MARCHE.voile, justifyContent: 'flex-end' },
  feuille: { backgroundColor: THEME.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '82%' },
  // Poignée « toucher / glisser pour fermer » en haut de la feuille, collée à l'en-tête.
  feuilleZoneFermer: { marginBottom: -8 },
  feuilleTete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: THEME.border },
  feuilleTitre: { fontSize: 20, fontWeight: '700', color: THEME.ink },
  feuilleSousTitre: { fontSize: 13, color: THEME.muted, marginTop: 4 },
  feuilleFermer: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  feuilleCorps: { paddingHorizontal: TAILLES.marge, paddingTop: 16 },
  feuilleSection: { fontSize: 13, fontWeight: '700', color: THEME.muted },
  feuilleListe: { flexGrow: 0 },
  feuilleActions: { paddingHorizontal: TAILLES.marge, gap: 12 },
  viderBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.bouton, borderRadius: RAYON.bouton, borderWidth: 1, borderColor: THEME.danger, backgroundColor: THEME.card, marginTop: 16 },
  viderTxt: { ...TYPO.bouton, color: THEME.danger, marginLeft: 8 },
  toutShopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  toutShop: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: THEME.ink, marginLeft: 8 },
  toutShopTotal: { fontSize: 13, color: THEME.muted, marginLeft: 8 },
  toutLigne: { flexDirection: 'row', alignItems: 'center', padding: 12, marginBottom: 8, backgroundColor: THEME.subtle, borderRadius: 12 },
  toutNom: { fontSize: 14, fontWeight: '600', color: THEME.ink },
  toutDetail: { fontSize: 12, color: THEME.muted },
  toutStepper: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  toutStepBtn: { width: 24, height: 24, flexShrink: 0, borderRadius: 12, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  toutQte: { fontSize: 13, fontWeight: '800', color: THEME.ink, marginHorizontal: 5, minWidth: 16, textAlign: 'center' },
  toutPrix: { fontSize: 12, color: THEME.ink, fontWeight: '700' },
  toutTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: THEME.border },
  toutTotalLabel: { fontSize: 16, fontWeight: '700', color: THEME.ink },
  dupLigne: { flexDirection: 'row', alignItems: 'center', padding: 16, marginBottom: 12, backgroundColor: THEME.card, borderRadius: TAILLES.rayonCarte, borderWidth: 1, borderColor: THEME.border },
  dupShop: { fontSize: 12, color: THEME.muted, marginTop: 2 },
  dupDeja: { fontSize: 12, color: THEME.faint, marginTop: 2 },
  dupChoix: { paddingHorizontal: 12, height: 36, borderRadius: RAYON.puce, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card },
  dupChoixOn: { borderColor: MARCHE.noir, backgroundColor: MARCHE.noir },
  dupChoixTxt: { ...TYPO.boutonPetit, color: THEME.muted },
  dupChoixTxtOn: { color: MARCHE.blanc },
  ctaReessayer: { alignSelf: 'stretch', marginHorizontal: 0, marginTop: 24, paddingHorizontal: 24 },
}));

// integre : affiché dans l'onglet Acheter (sous son segment, sans marge du haut).
// actif : segment « Comparer ma liste » choisi ; l'écran se recharge quand il
// devient visible (onglet au premier plan ET segment choisi), comme avant au focus.
// sansTitre : la coque d'Acheter porte déjà le titre (titre et pastille masqués).
// masquerBarreLocale : la barre « Voir le panier » est montée par Acheter.
// enSection : partie « À acheter » du Panier, dans la liste qui défile du panier
// (pied de sélection à la suite des boutiques, sans toast « Voir le panier »,
// articles déjà au panier non proposés une deuxième fois).
// Rapprochement sûr entre un article de la liste et les lignes du panier.
// Deux listes de boutiques équivalentes pour le calcul (mêmes boutiques, mêmes produits, prix et
// disponibilités) : le réseau qui renvoie la copie déjà connue ne relance pas un calcul complet.
const signatureBoutiques = (l) => (Array.isArray(l) ? l : []).map((s) => (s ? `${s.id}|${s.name}|${s.category}|${s.image || ''}|${s.total}|${(s.products || []).map((p) => (p ? `${p.id}/${p.name}/${p.price}/${p.available !== false}/${p.image || ''}` : '')).join(',')}` : '')).join(';');
const memesBoutiques = (a, b) => Array.isArray(a) && Array.isArray(b) && (a === b || signatureBoutiques(a) === signatureBoutiques(b));
const trouverAuPanier = (noms, lignes) => matchProduct(noms, lignes, { seuil: SEUIL_SUR });
// onEtat({ pret, nbAAcheter, nbBoutiques, economie }) : état de « À acheter » (enSection) remonté au Panier, qui
// en déduit sa disposition (état vide unique, ordre des parties). Appelé seulement quand il change.
const ANALYSE_VIDE = { meilleurs: {}, economie: 0, compares: 0 };
const ProductsScreen = ({ integre = false, actif = true, favTick = 0, sansTitre = false, masquerBarreLocale = false, enSection = false, onEtat = null } = {}) => {
  const { t } = useTranslation();
  const estFocus = useIsFocused();
  const visible = estFocus && actif !== false;
  const { fmtPrice } = useCurrency();
  const navigation = useNavigation();
  const [__activeQuery, __setActiveQuery] = React.useState('');
  // __selectedByQuery removed (unused)
  const [popupSelectedItems, setPopupSelectedItems] = React.useState([]); // Items selected from popup
  // { [clé de boutique]: true/false } : clé stable (cleBoutique), jamais la
  // position (l'ordre affiché change avec les favoris et la stratégie).
  const [checkedShops, setCheckedShops] = React.useState({});
  const [favProductNames, setFavProductNames] = React.useState(new Set());
  // Favoris changés par le compte (autre téléphone, reconnexion) : relus.
  const [favCompte, setFavCompte] = React.useState(0);
  React.useEffect(() => onFavorisChange(() => setFavCompte((n) => n + 1)), []);

  // Load favorite product names
  React.useEffect(() => {
    (async () => {
      const lu = await readJSON(KEY_FAV_PRODUCTS);
      const arr = Array.isArray(lu) ? lu : [];
      setFavProductNames(new Set(arr.filter(Boolean).map(p => p.name)));
    })().catch(() => {});
  }, [favTick, favCompte]);

  const toggleProductFav = async (product) => {
    try {
      const arr = await modifierFavoris(KEY_FAV_PRODUCTS, (lu) => {
        const l = lu.filter(Boolean);
        return l.some(p => p.name === product.name)
          ? l.filter(p => p.name !== product.name)
          : [...l, { name: product.name, detail: product.detail || '', price: product.price || 0, unitPrice: product.unitPrice || '' }];
      });
      setFavProductNames(new Set(arr.map(p => p.name)));
    } catch (_) {}
  };
  const [dupItems, setDupItems] = React.useState([]); // [{newItem, existingIndex, add: true/false}]
  const [dupMerged, setDupMerged] = React.useState([]);
  const [dupNewOnly, setDupNewOnly] = React.useState(0);
  // Une seule feuille à la fois (iOS) : null | 'options' | 'tout' | 'doublons'.
  // Passer de « Voir tout » aux doublons change le contenu de la même fenêtre.
  const [feuille, setFeuille] = React.useState(null);


  const [__searchVisible, __setSearchVisible] = React.useState(false); //__search_popup_flag
  const [__initialQuery, __setInitialQuery] = React.useState(''); //__search_popup_flag
  const [__shopFilter, __setShopFilter] = React.useState(null);
  const [__activeShopName, __setActiveShopName] = React.useState('');
  const [__activeShopKey, __setActiveShopKey] = React.useState(null);
  const [__activeShopProducts, __setActiveShopProducts] = React.useState([]); // vrais produits de la boutique active (recherche)

  const [mode,setMode]=React.useState("collect");
  const [favShops,setFavShops]=React.useState([]);
  const loadFavShops = React.useCallback(async()=>{ try{ const raw=await AsyncStorage.getItem(KEY_FAV_SHOPS); const arr=raw?JSON.parse(raw):[]; setFavShops(Array.isArray(arr)?arr:[]); }catch(e){ setFavShops([]);} },[]);
  React.useEffect(()=>{ if (visible) loadFavShops(); },[visible, loadFavShops, favTick, favCompte]);
  const isShopFav = (name)=> favShops.includes(String(name||""));
  const toggleShopFav = async (shopObj)=>{
    try{
      const name = String(shopObj?.name||"");
      // Relu juste avant l'écriture : un favori reçu du compte ou posé ailleurs n'est pas écrasé.
      const out = await modifierFavoris(KEY_FAV_SHOPS, (cur) => {
        const set = new Set(cur);
        if(set.has(name)) { set.delete(name); }
        else { set.add(name); }
        return [...set];
      });
      setFavShops(out);
    }catch(e){}
  };
  const [strategy,setStrategy]=React.useState("balanced");  // 'eco' | 'fast' | 'balanced'
  // « Le plus rapide » sans vrai délai : retour sur la stratégie par défaut.
  const strat = (strategy === 'fast' && !DELAIS_CONNUS) ? 'balanced' : strategy;
  const [loading,setLoading]=React.useState(true);
  const [groups,setGroups]=React.useState([]);   // [{name,distance,time,deliveryFee,products:[{title,qty,price}],subtotal,grandTotal}]
  // Articles de la liste encore à acheter (null : pas encore lus) et comparaison des prix réels.
  const [nbAAcheter,setNbAAcheter]=React.useState(null);
  const [comparaison,setComparaison]=React.useState(ANALYSE_VIDE);
  const [summary,setSummary]=React.useState({price:0,time:0,shops:0});
  const [unmatchedNames,setUnmatchedNames]=React.useState([]); // articles de la liste sans correspondance dans les vraies boutiques
  // Vrais shops product_purchase Pearl Streets (null = pas encore chargé → fallback échantillon)
  // Dernière liste connue affichée tout de suite (mémoire, sinon téléphone) ;
  // le réseau la met à jour ensuite, sans rond d'attente.
  const [realShops,setRealShops]=React.useState(()=>{ const d=peekShops('product_purchase'); return Array.isArray(d)&&d.length?d:null; });
  // Échec réseau (boutiques introuvables sans copie locale, ou calcul en erreur) : « Connexion
  // impossible » + « Réessayer », distinct de « rien trouvé ».
  const [echecBoutiques,setEchecBoutiques]=React.useState(false);
  const [echecCalcul,setEchecCalcul]=React.useState(false);
  React.useEffect(()=>{ let a=true; (async()=>{
    const local=await hydrateShops('product_purchase');
    if(a&&local) setRealShops(prev=>prev||local);
    try{ const d=await loadShops('product_purchase'); if(a&&(d.length||!local)) setRealShops(prev=>memesBoutiques(prev,d)?prev:d); }
    catch(e){ if(a&&!local){ setEchecBoutiques(true); setRealShops([]); } }
  })(); return ()=>{a=false}; },[]);


  // Ouvre la recherche « Chercher » verrouillée sur les VRAIS produits de la
  // boutique (capturés à l'ouverture → pas de course avec realShops, jamais de
  // repli sur le catalogue local).
  const openShopSearch = (shopName, shopKey, query) => {
    const shop = (realShops || []).find(s => s.name === shopName);
    __setActiveShopProducts(shop ? (shop.products || []).map(p => ({
      id: p.id, name: p.name, detail: sousCategorie(p) || p.description || '',
      price: Number(p.price) || 0, image: p.image || '', available: true,
      productId: p.id, companyId: shop.id, shopId: shop.id, category: shop.category || 'product_purchase',
      ...(query ? { listName: query } : {}),
    })) : []);
    __setActiveQuery(query || '');
    __setInitialQuery(query || '');
    __setActiveShopName(shopName);
    __setActiveShopKey(shopKey);
    __setSearchVisible(true);
  };

  const parseMin=(t)=>{if(!t)return 0;const m=String(t).match(/(\d+)/);return m?Number(m[1]):0;};
  // Deterministic hash so prices stay stable across refreshes
  const hashStr=(s)=>{let h=0;for(let i=0;i<s.length;i++){h=((h<<5)-h)+s.charCodeAt(i);h|=0;}return Math.abs(h);};
  const seededRand=(seed,a,b)=>a+((seed%10000)/10000)*(b-a);
  const randPrice=(name,shopName)=>{
    const n=String(name||"").toLowerCase();
    const seed=hashStr(n+"_"+(shopName||""));
    if(n.includes("pain"))return seededRand(seed,1.0,2.0);
    if(n.includes("yaourt"))return seededRand(seed,0.6,1.2);
    if(n.includes("pomme"))return seededRand(seed,0.4,1.0);
    if(n.includes("tomate"))return seededRand(seed,1.5,3.0);
    if(n.includes("poulet"))return seededRand(seed,6.0,11.0);
    if(n.includes("lait"))return seededRand(seed,0.8,1.5);
    if(n.includes("oeuf")||n.includes("œuf"))return seededRand(seed,2.0,4.0);
    if(n.includes("fromage"))return seededRand(seed,1.5,5.0);
    if(n.includes("beurre"))return seededRand(seed,1.2,3.0);
    return seededRand(seed,0.8,13.0);
  };

  const readJSON=async(k)=>{try{const raw=await AsyncStorage.getItem(k);return raw?JSON.parse(raw):null;}catch(_){return null;}};

  // Tous les produits du catalogue comme défaut quand la liste est vide
  // On extrait les clés uniques (singulier) de search-map pour éviter les doublons
  const DEFAULT_PRODUCTS = React.useMemo(() => {
    const seen = new Set();
    const products = [];
    // Clés singulières prioritaires pour éviter doublons singulier/pluriel
    const keys = Object.keys(SEARCH_MAP).sort((a, b) => a.length - b.length);
    keys.forEach(key => {
      // Skip les catégories génériques (fruits, legumes, viande, etc.)
      if (['fruits', 'legumes', 'viande', 'poisson', 'surgeles', 'boisson', 'petit dejeuner', 'hygiene', 'menage'].includes(key)) return;
      const items = SEARCH_MAP[key];
      if (!items || !items.length) return;
      const firstName = items[0].name;
      if (seen.has(firstName)) return;
      seen.add(firstName);
      products.push({ name: key, qty: 1 });
    });
    return products;
  }, []);

  const [showingDefaults, setShowingDefaults] = React.useState(false);
  const [cartPushed, setCartPushed] = React.useState(false);

  // Chaîne brute de KEY_SELECTED lue au dernier chargement (undefined = jamais lue)
  // et boutiques utilisées : au retour sur l'écran, on ne recharge que si elles ont
  // changé (sinon la sélection et les quantités faites à la main restent).
  const dernierSelRef = React.useRef(undefined);
  const realShopsVusRef = React.useRef(undefined);
  // Dernière liste lue et articles alors trouvés au panier (enSection).
  const derniersArticlesRef = React.useRef(null);
  const signatureAuPanierRef = React.useRef('');
  const loadSelected=async()=>{
    // Only load from KEY_SELECTED — set by "Trouver produits exacts" button
    const raw = await AsyncStorage.getItem(KEY_SELECTED);
    dernierSelRef.current = raw;
    let selected = raw ? JSON.parse(raw) : null;
    // If KEY_SELECTED is explicitly empty [], products were cleared after cart push
    if (Array.isArray(selected) && selected.length === 0) {
      setShowingDefaults(true);
      return [];
    }
    // If KEY_SELECTED doesn't exist, try fallback
    if (!Array.isArray(selected) || !selected.length) {
      selected = (await readJSON('SG_SELECTED_FOR_PRODUCTS'));
      if (!Array.isArray(selected) || !selected.length) {
        setShowingDefaults(true);
        return [];
      }
    }
    setShowingDefaults(false);
    return selected;
  };

  const buildInventory=(items)=>{
    // VRAIS shops Pearl Streets (product_purchase) si chargés : on matche chaque
    // article de la liste user contre les vrais produits du shop → vrai prix +
    // disponibilité honnête. Aucun frais, délai ni distance inventé : les vrais
    // frais de livraison sont calculés au panier.
    // realShops : null = pas encore chargé (échantillon transitoire) ; [] = chargé
    // mais AUCUNE vraie boutique (vide/hors-ligne) → inventaire vide (on n'affiche
    // JAMAIS l'échantillon comme s'il était réel) ; [..] = vrais shops.
    if (Array.isArray(realShops)) {
      if (realShops.length === 0) return [];
      return realShops.map(shop=>{
        return {
          name: shop.name,
          shopId: shop.id,
          cover: shop.cover, // vraie image de la boutique (Pearl Streets)
          fee: null, // frais réels inconnus ici : calculés au panier
          items: items.map(it=>{
            // Règle de correspondance : lib/matchProduct.js (partagée avec Menus).
            // Un article venu de Menus porte ses noms français équivalents (matchNames).
            // Seuil « sûr » : un rapprochement moyen n'est ni au panier ni compté (l'article reste « à vérifier »).
            const match = matchProduct(
              (it.matchFor === it.name && Array.isArray(it.matchNames) && it.matchNames.length) ? it.matchNames : it.name,
              shop.products || [],
              { seuil: SEUIL_SUR }
            );
            return {
              name: it.name,
              // Besoin de la liste converti en nombre de paquets de CE produit.
              qty: match ? paquetsPourBesoin(it, match) : it.qty,
              // Produit exact retenu : c'est lui qui part au panier.
              productId: match ? match.id : null,
              available: !!match,
              // Prix RÉEL du produit s'il existe dans la boutique, sinon null :
              // on n'invente JAMAIS de prix. Un article non trouvé est marqué
              // indisponible et exclu des totaux (badge « à vérifier » côté UI).
              price: match ? Number(Number(match.price).toFixed(2)) : null,
            };
          })
        };
      });
    }
    // realShops === null : catalogue en cours de chargement → AUCUN inventaire.
    // On n'affiche jamais de fausses boutiques (mieux vaut un bref indicateur de
    // chargement qu'un faux catalogue). L'écran gère cet état avec un spinner.
    return [];
  };

  const assignEco=(items,inv)=>{
    const map={};
    items.forEach(it=>{
      let best=null;
      inv.forEach(s=>{
        const r=s.items.find(x=>x.name===it.name);
        // Coût du besoin (prix x nombre de paquets), pas le prix d'un seul paquet.
        if(r && r.available && (!best || r.price*(r.qty||1)<best.row.price*(best.row.qty||1))) best={shop:s, row:r};
      });
      if(!best){const s=inv[Math.floor(Math.random()*inv.length)];
        best={shop:s,row:{name:it.name,price:null,qty:it.qty}};} // aucune boutique ne l'a → prix null (exclu des totaux)
      const key=best.shop.name;
      if(!map[key]) map[key]={shop:best.shop,products:[]};
      map[key].products.push({title:it.name,qty:it.qty,price:best.row.price});
    });
    return Object.values(map);
  };

  const assignFast=(items,inv,mode)=>{
    const sorted=[...inv].sort((a,b)=>parseMin(a.time)-parseMin(b.time));
    const map={};
    items.forEach(it=>{
      const chosen=sorted.find(s=>s.items.find(r=>r.name===it.name && r.available))||sorted[0];
      const row=chosen.items.find(r=>r.name===it.name)||{price:null};
      const key=chosen.name; if(!map[key]) map[key]={shop:chosen,products:[]};
      map[key].products.push({title:it.name,qty:it.qty,price:row.price});
    });
    return Object.values(map);
  };

  const assignBalanced=(items,inv)=>{
    const alpha=0.25; // €/min
    const map={};
    items.forEach(it=>{
      let best=null;
      inv.forEach(s=>{
        const r=s.items.find(x=>x.name===it.name);
        const avail=!!(r&&r.available);
        const unit=avail?r.price:null; // prix réel si dispo, sinon null (jamais inventé)
        // Score interne : prix réel si dispo, sinon forte pénalité (préférer une
        // boutique qui l'a) — sans exposer de prix fabriqué.
        const score=(avail?r.price*(r.qty||1):9999) + alpha*parseMin(s.time);
        if(!best || score<best.score) best={shop:s,price:unit,score};
      });
      const key=best.shop.name; if(!map[key]) map[key]={shop:best.shop,products:[]};
      map[key].products.push({title:it.name,qty:it.qty,price:best.price});
    });
    return Object.values(map);
  };

  const assignSingle=(items,inv)=>{
    const hasAll=(s)=>items.every(it=>{const r=s.items.find(x=>x.name===it.name);return r&&r.available;});
    const one=inv.find(hasAll);
    if(one){
      return [{shop:one,products:items.map(it=>{const r=one.items.find(x=>x.name===it.name);return {title:it.name,qty:it.qty,price:r.price};})}];
    }
    let best=null;
    for(let i=0;i<inv.length;i++){
      for(let j=i+1;j<inv.length;j++){
        const si=inv[i], sj=inv[j];
        let sum=0;
        items.forEach(it=>{
          const ri=si.items.find(x=>x.name===it.name && x.available);
          const rj=sj.items.find(x=>x.name===it.name && x.available);
          const price = ri?ri.price : (rj?rj.price : randPrice(it.name,"fallback")*1.2);
          sum += price*it.qty;
        });
        const ti=parseMin(si.time), tj=parseMin(sj.time);
        const time=(mode==='collect')?ti+tj:Math.max(ti,tj);
        const score = sum + 0.25*time;
        if(!best || score<best.score) best={si,sj,score};
      }
    }
    // Sécurité : 0 ou 1 boutique (ou aucune paire trouvée) → tout sur la 1ʳᵉ
    // boutique (évite un crash sur best.si quand inv contient moins de 2 shops).
    if(!best){
      const s=inv[0];
      return [{shop:s,products:items.map(it=>{const r=s.items.find(x=>x.name===it.name);return {title:it.name,qty:it.qty,price:(r&&r.available)?r.price:null};})}];
    }
    const res={};
    items.forEach(it=>{
      const ri=best.si.items.find(x=>x.name===it.name);
      const rj=best.sj.items.find(x=>x.name===it.name);
      const pi=ri&&ri.available?ri.price:Infinity;
      const pj=rj&&rj.available?rj.price:Infinity;
      const chosen=(pi<=pj)?{shop:best.si,price:pi}:{shop:best.sj,price:pj};
      if(!isFinite(chosen.price)) chosen.price=null; // aucune des 2 boutiques ne l'a → prix null
      const key=chosen.shop.name; if(!res[key]) res[key]={shop:chosen.shop,products:[]};
      res[key].products.push({title:it.name,qty:it.qty,price:chosen.price});
    });
    return Object.values(res);
  };

  // Normalize: remove accents, lowercase, trim
  const norm = (s) => String(s||'').toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'');

  // Article du panier construit depuis un produit de la comparaison : garde la
  // vraie fiche (productId, companyId, catégorie) pour le paiement et la course.
  const versArticlePanier = (si) => ({
    name: si.name, detail: si.detail||si.subtitle||'',
    unitPrice: si.unitPrice||si.pricePerKg||'',
    qty: si.qty||1, price: si.price||0, shop: si.shop,
    image: si.image||'', shopId: si.shopId,
    ...champsCommande(si),
  });

  // Raye dans Ma Liste les articles réellement mis au panier : égalité du nom
  // normalisé (jamais une inclusion : « chorizo » ne raye pas « riz »), dans la
  // liste d'où ils ont été envoyés (KEY_SELECTED), sinon dans la liste active.
  // Le miroir KEY_ITEMS n'est écrit que si cette liste est encore l'active.
  const rayerDansLaListe = async (noms) => {
    const cibles = new Set((noms || []).map(n => norm(n)).filter(Boolean));
    if (!cibles.size) return;
    let origine = null;
    try {
      const sel = JSON.parse((await AsyncStorage.getItem(KEY_SELECTED)) || 'null');
      const avecListe = Array.isArray(sel) ? sel.find(x => x && x.listId) : null;
      if (avecListe) origine = String(avecListe.listId);
    } catch {}
    const act = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
    const listId = origine || act;
    const cur = await loadListItems(listId, act);
    if (!cur.ok || !cur.items.length) return;
    let change = false;
    const updated = cur.items.map(it => {
      if (it && !it.crossed && cibles.has(norm(it.name || it.title || ''))) { change = true; return { ...it, crossed: true, selected: false }; }
      return it;
    });
    if (!change) return;
    const payload = JSON.stringify(updated);
    await AsyncStorage.setItem(listItemsKey(listId), payload);
    if (listId === act) await AsyncStorage.setItem(KEY_ITEMS, payload);
  };
  // Noms à rayer : l'article de liste d'origine et le nom du produit.
  const nomsDeListe = (items) => {
    const out = [];
    (items || []).forEach(it => { if (!it) return; if (it.listName) out.push(it.listName); out.push(it.name); });
    return out;
  };

  const buildProposal=(items)=>{
    const inv=buildInventory(items);
    // Aucune boutique (vraies boutiques chargées mais vides / hors-ligne).
    if (!Array.isArray(inv) || inv.length === 0) {
      return { groups: [], summary: { price: 0, time: 0, shops: 0 }, unmatched: items.map(i=>i.name) };
    }
    // On ne propose une boutique ET un prix QUE pour les articles réellement
    // trouvés (nom correspondant à un vrai produit d'au moins une boutique).
    // Un article introuvable (ex. « Q », ou une liste sans correspondance) ne
    // génère NI prix NI boutique : il est remonté comme « non trouvé ».
    const isAvail = (it) => inv.some(s => { const r=s.items.find(x=>x.name===it.name); return r && r.available; });
    const availableItems = items.filter(isAvail);
    const unmatched = items.filter(it => !isAvail(it)).map(it => it.name);
    if (availableItems.length === 0) {
      return { groups: [], summary: { price: 0, time: 0, shops: 0 }, unmatched };
    }
    let assigned;
    if(strat==='eco') assigned=assignEco(availableItems,inv);
    else if(strat==='fast') assigned=assignFast(availableItems,inv,mode);
    else if(strat==='single') assigned=assignSingle(availableItems,inv);
    else assigned=assignBalanced(availableItems,inv);

    // Comparaison de prix : dupliquer certains articles TROUVÉS dans d'autres
    // boutiques qui les ont réellement (available).
    const dupeNames = availableItems.filter(it => {
      const n = (it.name||'').toLowerCase();
      return n.includes('pat') || n.includes('pât') || n.includes('pizza') || n.includes('riz') || n.includes('lait') || n.includes('oeuf') || n.includes('œuf') || n.includes('poulet');
    }).map(it => it.name);
    if (dupeNames.length > 0) {
      dupeNames.forEach(dName => {
        const alreadyIn = new Set(assigned.filter(g => g.products.some(p => p.title === dName)).map(g => g.shop.name));
        const shopCandidates = inv.filter(s => !alreadyIn.has(s.name) && s.items.find(x => x.name === dName && x.available));
        const toAdd = shopCandidates.sort((a, b) => {
          const pa = a.items.find(x => x.name === dName)?.price || 99;
          const pb = b.items.find(x => x.name === dName)?.price || 99;
          return pa - pb;
        }).slice(0, 2);
        const origItem = availableItems.find(it => it.name === dName);
        toAdd.forEach(s => {
          const row = s.items.find(x => x.name === dName);
          let existing = assigned.find(g => g.shop.name === s.name);
          if (!existing) { existing = { shop: s, products: [] }; assigned.push(existing); }
          if (!existing.products.some(p => p.title === dName)) {
            existing.products.push({ title: dName, qty: origItem?.qty || 1, price: row.price });
          }
        });
      });
    }

    const groups=assigned.map(g=>{
      // Quantité en paquets et produit exact de la boutique (ligne d'inventaire).
      const products=g.products.map(p=>{
        const r=(g.shop.items||[]).find(x=>x.name===p.title && x.available);
        return r ? {...p, qty:r.qty, productId:r.productId} : p;
      });
      const subtotal=products.reduce((a,p)=>a+Number(p.price||0)*Number(p.qty||1),0);
      const fee=mode==='delivery'?Number(g.shop.fee||0):0;
      return {name:g.shop.name,shopId:g.shop.shopId,cover:g.shop.cover,deliveryFee:fee,products,subtotal,grandTotal:subtotal+fee};
    });
    // Chaque boutique n'affiche QUE les articles qui lui sont réellement
    // affectés par la stratégie (plus de duplication « tous les produits dans
    // toutes les boutiques » : les cartes étaient identiques et les totaux faux).
    // Favoris en haut de liste.
    groups.sort((a,b) => {
      const aFav = favShops.includes(a.name) ? 0 : 1;
      const bFav = favShops.includes(b.name) ? 0 : 1;
      return aFav - bFav;
    });
    const priceTotal=groups.reduce((a,g)=>a+g.grandTotal,0);
    const time=(mode==='collect')?groups.reduce((a,g)=>a+parseMin(g.time),0):Math.max(...groups.map(g=>parseMin(g.time)),0);
    return {groups,summary:{price:priceTotal,time,shops:groups.length},unmatched,inv};
  };

  // Damerau-Levenshtein distance for fuzzy matching
  const damerauLev = (a, b) => {
    const m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i-1] === b[j-1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1]+cost);
        if (i>1 && j>1 && a[i-1]===b[j-2] && a[i-2]===b[j-1])
          dp[i][j] = Math.min(dp[i][j], dp[i-2][j-2]+1);
      }
    }
    return dp[m][n];
  };

  const autoFillProducts = (items, groups) => {
    const filled = [];
    let idCounter = Date.now();
    const mapKeys = Object.keys(SEARCH_MAP);
    const mapKeysNorm = mapKeys.map(k => ({ key: k, norm: norm(k) }));

    items.forEach(item => {
      const key = norm(item.name);
      if (!key) return;

      // 1. Exact match
      let mapResults = SEARCH_MAP[key] || SEARCH_MAP[key + 's'] || SEARCH_MAP[key + 'es'];
      // 2. Remove trailing s/es
      if (!mapResults && key.endsWith('s')) mapResults = SEARCH_MAP[key.slice(0,-1)];
      if (!mapResults && key.endsWith('es')) mapResults = SEARCH_MAP[key.slice(0,-2)];
      // 3. Substring match
      if (!mapResults) {
        const found = mapKeysNorm.find(k => k.norm.includes(key) || key.includes(k.norm));
        if (found) mapResults = SEARCH_MAP[found.key];
      }
      // 4. Fuzzy match (Damerau-Levenshtein) — find closest product even with typos
      if (!mapResults) {
        let bestKey = null, bestDist = Infinity;
        mapKeysNorm.forEach(({ key: k, norm: nk }) => {
          if (Math.abs(key.length - nk.length) > 4) return; // skip very different lengths
          const dist = damerauLev(key, nk);
          const threshold = Math.max(2, Math.floor(key.length * 0.4)); // allow ~40% errors
          if (dist < bestDist && dist <= threshold) {
            bestDist = dist;
            bestKey = k;
          }
        });
        if (bestKey) mapResults = SEARCH_MAP[bestKey];
      }
      const product = mapResults ? mapResults[0] : null;
      if (!product) return;

      // N'ajouter le produit qu'aux boutiques où il est RÉELLEMENT affecté par
      // la stratégie (présent dans group.products) — fini « chaque produit dans
      // chaque boutique » qui rendait toutes les cartes identiques.
      groups.forEach((group, shopIndex) => {
        const shopProduct = (group.products || []).find(p => nameMatches(item.name, p.title));
        if (!shopProduct) return; // non affecté à cette boutique → on ne l'affiche pas
        filled.push({
          id: idCounter++,
          name: product.name,
          detail: product.detail || '',
          unitPrice: product.unitPrice || '',
          price: product.price || shopProduct.price || 0,
          qty: item.qty || 1,
          shop: group.name,
          shopIndex: shopIndex,
          checked: false,
        });
      });
    });
    return filled;
  };

  const refresh=React.useCallback(async()=>{
    if (cartPushed) { setLoading(false); return; }
    realShopsVusRef.current = realShops;
    setLoading(true);
    setEchecCalcul(false);
    let relance=false; // boutiques enrichies : un nouveau calcul suit tout de suite, l'attente continue
    try{
      const tous=await loadSelected();
      derniersArticlesRef.current=tous;
      // Dans le Panier : les articles déjà au panier (au-dessus) ne sont pas proposés deux fois.
      let items=tous;
      if (enSection) {
        let panierBrut=null; try{ panierBrut=await AsyncStorage.getItem(KEY_CART); }catch(e){}
        const rep=separerAuPanier(tous, panierBrut, trouverAuPanier);
        signatureAuPanierRef.current=rep.signature;
        items=rep.aAcheter;
      }
      setNbAAcheter(Array.isArray(items)?items.length:0);
      // Catalogue complet : la liste partagée ne porte que 12 annonces par boutique, chaque article est donc
      // aussi cherché auprès du serveur (4 requêtes à la fois). On attend 2 s au plus (recherches déjà en cache :
      // immédiat) ; le reste s'ajoute aux boutiques dès qu'il arrive. Les boutiques enrichies remplacent
      // realShops, ce qui relance ce calcul ; au 2e passage plus rien n'est à ajouter (même tableau).
      if (Array.isArray(realShops)) {
        const mots=[]; (items||[]).forEach(it=>{ if(!it) return; termesDeRecherche((it.matchFor === it.name && Array.isArray(it.matchNames) && it.matchNames.length) ? it.matchNames : it.name, 2).forEach(m=>{ if(!mots.includes(m)) mots.push(m); }); });
        if (mots.length) {
          const enrichi=await enrichirBoutiques(realShops, mots, {
            timeoutMs: 2000,
            onComplete: (b)=>setRealShops(prev=>{ if(!(Array.isArray(prev)&&prev.length)) return prev; const f=fusionnerBoutiques(prev,[b]); return memesBoutiques(prev,f)?prev:f; }),
          });
          if (enrichi !== realShops) { relance=true; setRealShops(enrichi); return; }
        }
      }
      const {groups,summary,unmatched,inv}=buildProposal(items);
      setGroups(groups); setSummary(summary);
      setComparaison(enSection ? analyseComparaison(inv) : ANALYSE_VIDE);
      setUnmatchedNames(Array.isArray(unmatched) ? unmatched : []);
      // Par DÉFAUT : on résout chaque article trouvé vers le VRAI produit le plus
      // proche de la boutique (nom, prix, image réels) et on l'affiche pré-coché.
      // L'utilisateur peut le changer via « Chercher ». Le matching est le MÊME
      // que buildInventory (jamais un produit sans rapport, ex. pas « papier »
      // pour « panier »).
      // Produit exact retenu par l'inventaire (même id, donc même prix) ; à
      // défaut, la règle partagée lib/matchProduct.js.
      const findReal = (shopProducts, p) => {
        const list = Array.isArray(shopProducts) ? shopProducts : [];
        if (p.productId != null) {
          const parId = list.find(x => x && String(x.id) === String(p.productId));
          if (parId) return parId;
        }
        const it = items.find(x => x && x.name === p.title);
        const noms = (it && it.matchFor === it.name && Array.isArray(it.matchNames) && it.matchNames.length) ? it.matchNames : p.title;
        return matchProduct(noms, list, { seuil: SEUIL_SUR }) || null;
      };
      const picked = []; let __idc = Date.now(); const csAuto = {};
      groups.forEach((g) => {
        const shopKey = cleDe(g);
        const shop = (realShops || []).find(s => s.name === g.name);
        (g.products || []).forEach(p => {
          const real = shop ? findReal(shop.products, p) : null;
          if (!real) return;
          if (picked.some(x => x.shopKey === shopKey && x.name === real.name)) return;
          picked.push({ id: __idc++, name: real.name, detail: sousCategorie(real) || '', price: Number(real.price) || 0, image: real.image || '', qty: p.qty || 1, shop: g.name, shopKey, checked: true,
            // Vraie fiche : le paiement et la course en ont besoin (productId + companyId).
            productId: real.id, companyId: shop.id, shopId: shop.id, category: shop.category || 'product_purchase',
            listName: p.title });
          csAuto[shopKey] = true;
        });
      });
      setPopupSelectedItems(picked);
      setCheckedShops(csAuto);
    }catch(e){ setGroups([]); setSummary({price:0,time:0,shops:0}); setUnmatchedNames([]); setComparaison(ANALYSE_VIDE); setEchecCalcul(true); }
    finally{ if(!relance) setLoading(false); }
  },[mode,strat,realShops,enSection]);

  // « Réessayer » : recharge les boutiques si elles avaient échoué (le nouveau tableau relance
  // le calcul), sinon relance directement le calcul.
  const reessayer=React.useCallback(async()=>{
    if (!echecBoutiques) { refresh(); return; }
    setLoading(true);
    try{
      const d=await loadShops('product_purchase',{force:true});
      setEchecBoutiques(false);
      setRealShops(Array.isArray(d)?d:[]);
    }catch(_e){ setLoading(false); }
  },[echecBoutiques,refresh]);

  React.useEffect(()=>{ refresh(); },[refresh]);
  // Panier modifié (ajout, retrait, quantité) : nouveau calcul seulement si la
  // liste des articles déjà au panier a changé (les choix faits à la main restent sinon).
  React.useEffect(()=>{
    if (!enSection) return undefined;
    let vivant = true;
    const verifier = async () => {
      if (cartPushed || !Array.isArray(derniersArticlesRef.current)) return;
      let raw = null;
      try { raw = await AsyncStorage.getItem(KEY_CART); } catch(e) { return; }
      if (!vivant) return;
      const sig = separerAuPanier(derniersArticlesRef.current, raw, trouverAuPanier).signature;
      if (sig !== signatureAuPanierRef.current) refresh();
    };
    const a = DeviceEventEmitter.addListener('CART_UPDATED', verifier);
    const b = DeviceEventEmitter.addListener('CART_COUNT_CHANGED', verifier);
    return ()=>{ vivant = false; a.remove(); b.remove(); };
  },[enSection, cartPushed, refresh]);
  React.useEffect(()=>{
    if (!visible) return;
    let vivant = true;
    (async()=>{
      // Jamais chargé : l'effet du dessus s'en charge déjà.
      if (dernierSelRef.current === undefined) return;
      let raw = null;
      try { raw = await AsyncStorage.getItem(KEY_SELECTED); } catch(e) { return; }
      if (!vivant) return;
      if (raw !== dernierSelRef.current || realShopsVusRef.current !== realShops) refresh();
    })();
    return ()=>{ vivant = false; };
  },[visible, refresh, realShops]);

  // Reset cartPushed when user pushes new products from Ma Liste
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('PRODUCTS_RESET', () => {
      setCartPushed(false);
      refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const setQty=(si,pi,delta)=>{
    setGroups(prev=>{
      const arr=Array.isArray(prev)?JSON.parse(JSON.stringify(prev)):[];
      if(arr[si]&&arr[si].products&&arr[si].products[pi]){
        const q=Number(arr[si].products[pi].qty||1);
        arr[si].products[pi].qty=Math.max(1,q+delta);
      }
      arr.forEach(g=>{
        g.subtotal=(Array.isArray(g.products)?g.products:[]).reduce((a,p)=>a+Number(p.price||0)*Number(p.qty||1),0);
        g.grandTotal=g.subtotal+(mode==='delivery'?Number(g.deliveryFee||0):0);
      });
      const priceTotal=arr.reduce((a,g)=>a+g.grandTotal,0);
      const time=(mode==='collect')?arr.reduce((a,g)=>a+parseMin(g.time),0):Math.max(...arr.map(g=>parseMin(g.time)),0);
      setSummary({price:priceTotal,time,shops:arr.length});
      return arr;
    });
  };


  // Liste « Comparer » : favoris d'abord, puis (Équilibré) les boutiques qui
  // ont le plus d'articles. Recalculée seulement quand ses données changent.
  const shopsAffiches = React.useMemo(() => {
    if (loading || realShops === null) return [];
    const src = Array.isArray(groups) ? groups : [];
    const mapped = src.map(g=>{
      const assigned = g.items || g.products || g.lines || [];
      return { ...g, __renderItems: (Array.isArray(assigned) ? assigned : []) };
    });
    mapped.sort((a,b) => {
      const aF = favShops.includes(a.name) ? 0 : 1;
      const bF = favShops.includes(b.name) ? 0 : 1;
      if (aF !== bF) return aF - bF;
      if (strat === 'balanced') {
        const aP = (a.products || a.__renderItems || []).length;
        const bP = (b.products || b.__renderItems || []).length;
        return bP - aP;
      }
      return 0;
    });
    return mapped;
  }, [loading, realShops, groups, favShops, strat]);
  const cleBoutique = React.useCallback((g, i) => 'shop_' + String(g?.shopId ?? g?.name ?? i), []);

  // Infos réelles des boutiques affichées (minimum de commande, modes), lues
  // au plus 4 à la fois et gardées 5 minutes (CarteBoutique).
  const idsAffiches = shopsAffiches.map(g => g.shopId).filter(id => id != null).map(String);
  const infosShops = useInfosCartesBoutiques(idsAffiches, visible && mode === "delivery");

  // Produits choisis dont la boutique est cochée (et le produit coché) : source
  // unique du pied, de « Voir tout » et de l'ajout au panier.
  const choisis = selectionCochee(popupSelectedItems, checkedShops);
  const resume = resumeSelection(choisis);
  const panneauVisible = Object.values(checkedShops).some(Boolean);
  const voirPanier = () => allerA(navigation, 'cart', { mode, n: Date.now() });

  const changerQte = (id, delta) => setPopupSelectedItems(prev => prev.map(si => si.id === id ? { ...si, qty: Math.max(1, (si.qty || 1) + delta) } : si));
  const retirerChoisi = (id) => setPopupSelectedItems(prev => prev.filter(si => si.id !== id));
  const basculerBoutique = (k) => {
    const etait = !!checkedShops[k];
    setCheckedShops(prev => ({ ...prev, [k]: !etait }));
    setPopupSelectedItems(prev => prev.map(si => si.shopKey === k ? { ...si, checked: !etait } : si));
  };
  const basculerProduit = (item) => {
    const k = item.shopKey;
    const coche = item.checked === false;
    const updated = popupSelectedItems.map(si => si.id === item.id ? { ...si, checked: coche } : si);
    setPopupSelectedItems(updated);
    // Plus aucun produit coché dans cette boutique : la boutique se décoche.
    setCheckedShops(pr => ({ ...pr, [k]: coche ? true : updated.some(si => si.shopKey === k && si.checked !== false) }));
  };

  // Ajout fait : toast « Ajouté · Voir le panier » quand la barre du panier est
  // montée par Acheter (sinon la barre locale l'annonce elle-même).
  const [ajoutToast, setAjoutToast] = React.useState(false);
  const toastTimer = React.useRef(null);
  React.useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  const annoncerAjout = () => {
    if (!masquerBarreLocale || enSection) return;
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setAjoutToast(true);
    toastTimer.current = setTimeout(() => { toastTimer.current = null; setAjoutToast(false); }, 2600);
  };
  // Rebond de la confirmation à chaque apparition (rien si animations réduites).
  const popToast = usePop(ajoutToast && !panneauVisible);

  // Après un ajout : articles rayés dans Ma liste, comparaison vidée.
  const viderApresAjout = async (pousses) => {
    try { await rayerDansLaListe(nomsDeListe(pousses)); } catch {}
    try { await AsyncStorage.setItem(KEY_SELECTED, JSON.stringify([])); } catch {}
    setGroups([]); setSummary({price:0,time:0,shops:0});
    setNbAAcheter(0); setComparaison(ANALYSE_VIDE);
    setShowingDefaults(true);
    setCartPushed(true);
    setCheckedShops({});
    setPopupSelectedItems([]);
    setFeuille(null);
    annoncerAjout();
  };

  const enAjout = React.useRef(false);
  const ajouterChoisis = async () => {
    if (enAjout.current) return;
    const actifs = selectionCochee(popupSelectedItems, checkedShops);
    if (!actifs.length) return;
    enAjout.current = true;
    try {
      // listName : article de liste d'origine (rayage), retiré avant l'écriture du panier.
      const cartItems = actifs.map(si => ({ ...versArticlePanier(si), ...(si.listName ? { listName: si.listName } : {}) }));
      // Panier illisible : rien n'est écrit (jamais un panier écrasé).
      const raw = await AsyncStorage.getItem(KEY_CART);
      const lu = raw ? JSON.parse(raw) : [];
      const existing = Array.isArray(lu) ? lu : [];
      // Même article = même fiche + même option quand l'id existe (comme
      // l'onglet Boutiques), sinon nom + boutique. Un doublon change une
      // quantité : la feuille Ignorer / Ajouter le fait choisir.
      const { merged, duplicates, newOnly } = separerDoublons(existing, cartItems);
      if (duplicates.length > 0) {
        setDupItems(duplicates.map(d => ({ ...d, add: false })));
        setDupMerged(merged);
        setDupNewOnly(newOnly.length);
        setFeuille('doublons');
        return;
      }
      const newCart = ajouterAuPanier(existing, actifs.map(versArticlePanier));
      await AsyncStorage.setItem(KEY_CART, JSON.stringify(newCart));
      DeviceEventEmitter.emit('CART_UPDATED');
      leger();
      await viderApresAjout(actifs);
    } catch {
      // Rien n'est ajouté, la sélection reste.
    } finally {
      enAjout.current = false;
    }
  };

  const confirmerDoublons = async () => {
    if (enAjout.current) return;
    enAjout.current = true;
    try {
      const finalMerged = [...dupMerged];
      dupItems.forEach(d => {
        if (d.add && finalMerged[d.existingIndex]) {
          // Quantité cumulée plafonnée au stock connu de l'option.
          finalMerged[d.existingIndex] = cumulerQuantite(finalMerged[d.existingIndex], d.newItem.qty || 1);
        }
      });
      const added = dupItems.filter(d => d.add).length + dupNewOnly;
      // Tout est doublon ignoré : rien n'est écrit, la comparaison reste.
      if (added === 0) { setFeuille(null); return; }
      // Articles réellement mis au panier : les nouveaux + les doublons ajoutés.
      const pousses = [...(dupNewOnly > 0 ? dupMerged.slice(-dupNewOnly) : []), ...dupItems.filter(d => d.add).map(d => d.newItem)];
      await AsyncStorage.setItem(KEY_CART, JSON.stringify(finalMerged.map(({ listName: _ln, ...it }) => it)));
      DeviceEventEmitter.emit('CART_UPDATED');
      leger();
      await viderApresAjout(pousses);
    } catch {
      // Rien n'est ajouté, la feuille reste ouverte.
    } finally {
      enAjout.current = false;
    }
  };

  const viderSelection = () => {
    Alert.alert(t('productsScreen.clear'), t('productsScreen.clearConfirmMsg'), [
      { text: t('profile.cancel'), style: 'cancel' },
      { text: t('profile.confirm'), style: 'destructive', onPress: async () => {
        try {
          await AsyncStorage.setItem(KEY_SELECTED, JSON.stringify([]));
          setGroups([]); setSummary({price:0,time:0,shops:0});
          setNbAAcheter(0); setComparaison(ANALYSE_VIDE);
          setPopupSelectedItems([]); setCheckedShops({});
          setShowingDefaults(true);
          setFeuille(null);
        } catch {}
      } },
    ]);
  };

  const fermerFeuille = () => setFeuille(null);
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisserFeuille = useGlisserPourFermer(fermerFeuille);
  // Bas de la feuille lu en direct (Android edge-to-edge : la valeur de démarrage peut valoir 0).
  const insets = useSafeAreaInsets();
  // État remonté au Panier (enSection) : seulement quand une valeur change.
  const onEtatRef = React.useRef(onEtat);
  onEtatRef.current = onEtat;
  const nbBoutiquesAffichees = shopsAffiches.length;
  const economie = comparaison.economie;
  React.useEffect(() => {
    if (!enSection || typeof onEtatRef.current !== 'function') return;
    try { onEtatRef.current({ pret: nbAAcheter !== null, nbAAcheter: nbAAcheter || 0, nbBoutiques: nbBoutiquesAffichees, economie }); } catch {}
  }, [enSection, nbAAcheter, nbBoutiquesAffichees, economie]);
  // Dans le Panier, rien à comparer : ni réglages, ni état vide ici (le Panier montre un seul état vide).
  const rienAComparer = enSection && nbAAcheter === 0;
  const montrerReglages = !enSection || (nbAAcheter > 0 && (loading || realShops === null || groups.length > 0));
  const montrerGain = enSection && !loading && nbBoutiquesAffichees > 0;
  const gainVisible = economie >= 0.5;
  const partagerComparaison = async () => {
    const phrase = gainVisible
      ? t('achats.partageEconomie', { montant: fmtPrice(economie), defaultValue: "J'économise jusqu'à {{montant}} sur mes courses en comparant les boutiques près de chez moi avec Pearl List." })
      : t('achats.partageTexte', 'Je compare les prix de mes courses dans les boutiques près de chez moi avec Pearl List.');
    try { await Share.share({ message: textePartageComparaison(phrase, LIEN_PEARL_LIST) }); } catch {}
  };
  const nbPastille = new Set((Array.isArray(popupSelectedItems) ? popupSelectedItems : []).map(si => si.shop).filter(Boolean)).size;
  const basFeuille = Math.max(24, insets.bottom + 12);

  const enTeteFeuille = (titre, sousTitre) => (
    <View style={prodStyles.feuilleTete}>
      <View style={{flex:1, marginRight:12}}>
        <TexteEquilibre style={prodStyles.feuilleTitre}>{titre}</TexteEquilibre>
        {sousTitre ? <Text style={prodStyles.feuilleSousTitre}>{sousTitre}</Text> : null}
      </View>
      <TouchableOpacity onPress={fermerFeuille} style={prodStyles.feuilleFermer}
        accessibilityRole="button" accessibilityLabel={t('profile.close', 'Fermer')}>
        <Ionicons name="close" size={20} color={THEME.muted} />
      </TouchableOpacity>
    </View>
  );

  const contenuOptions = (
    <>
      {enTeteFeuille(t('productsScreen.options', 'Options'))}
      <View style={prodStyles.feuilleCorps}>
        <Text style={prodStyles.feuilleSection}>{libelleNet(t('productsScreen.proposal'))}</Text>
        <View style={prodStyles.chipRow}>
          <PuceChoix label={t('productsScreen.strategies.balanced')} active={strat==='balanced'} onPress={()=>setStrategy('balanced')} />
          <PuceChoix label={t('productsScreen.strategies.totalPrice')} active={strat==='eco'} onPress={()=>setStrategy('eco')} />
          {DELAIS_CONNUS ? <PuceChoix label={t('productsScreen.strategies.time')} active={strat==='fast'} onPress={()=>setStrategy('fast')} /> : null}
        </View>
        {groups.length > 0 ? (
          <TouchableOpacity activeOpacity={0.8} onPress={viderSelection} style={prodStyles.viderBtn}
            accessibilityRole="button" accessibilityLabel={t('productsScreen.viderSelection', 'Vider la sélection')}>
            <Ionicons name="trash-outline" size={18} color={THEME.danger} />
            <Text style={prodStyles.viderTxt} numberOfLines={1}>{t('productsScreen.viderSelection', 'Vider la sélection')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </>
  );

  // « Voir tout » : la sélection par boutique, quantités modifiables, puis l'ajout.
  const parBoutique = (() => {
    const byShop = {};
    choisis.forEach(si => {
      const k = si.shopKey || si.shop;
      if (!byShop[k]) byShop[k] = { cle: k, shop: si.shop, items: [] };
      byShop[k].items.push(si);
    });
    return Object.values(byShop);
  })();
  const contenuTout = (
    <>
      {enTeteFeuille(t('cart.addToCart'), `${t('counts.shops', { count: resume.boutiques })} • ${t('counts.items', { count: resume.articles })}`)}
      <ScrollView style={prodStyles.feuilleListe} contentContainerStyle={{paddingHorizontal:TAILLES.marge, paddingVertical:16}}>
        {parBoutique.map(group => (
          <View key={group.cle} style={{marginBottom:12}}>
            <View style={prodStyles.toutShopRow}>
              <Ionicons name="storefront-outline" size={16} color={THEME.terra} />
              <Text numberOfLines={1} style={prodStyles.toutShop}>{group.shop}</Text>
              <Text style={prodStyles.toutShopTotal}>{fmtPrice(resumeSelection(group.items).total)}</Text>
            </View>
            {group.items.map(si => (
              <View key={si.id} style={prodStyles.toutLigne}>
                <VignetteProduit uri={si.image} name={si.name} size={36} />
                <View style={{flex:1, marginLeft:12, marginRight:8}}>
                  <Text numberOfLines={2} style={prodStyles.toutNom}>{si.name}</Text>
                  {si.detail ? <Text numberOfLines={1} style={prodStyles.toutDetail}>{libelleDetail(si.detail)}</Text> : null}
                </View>
                <View style={{alignItems:'flex-end'}}>
                  <View style={prodStyles.toutStepper}>
                    {(si.qty || 1) <= 1 ? (
                      <TouchableOpacity onPress={() => retirerChoisi(si.id)} style={[prodStyles.toutStepBtn, { borderColor: THEME.danger }]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={`${t('cart.remove', 'Retirer')} ${si.name}`}>
                        <Ionicons name="trash-outline" size={11} color={THEME.danger} />
                      </TouchableOpacity>
                    ) : (
                      <RepeatButton onPress={() => changerQte(si.id, -1)} onLongAction={() => changerQte(si.id, -1)} style={prodStyles.toutStepBtn}>
                        <Ionicons name="remove" size={11} color={THEME.ink} />
                      </RepeatButton>
                    )}
                    <Text style={prodStyles.toutQte}>{si.qty || 1}</Text>
                    <RepeatButton onPress={() => changerQte(si.id, 1)} onLongAction={() => changerQte(si.id, 1)} style={prodStyles.toutStepBtn}>
                      <Ionicons name="add" size={11} color={MARCHE.ink} />
                    </RepeatButton>
                  </View>
                  <Text style={prodStyles.toutPrix}>{fmtPrice(Number(si.price || 0) * (si.qty || 1))}</Text>
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={prodStyles.feuilleActions}>
        <View style={prodStyles.toutTotalRow}>
          <Text style={prodStyles.toutTotalLabel}>{t('cart.total')}</Text>
          <Text style={[prodStyles.toutTotalLabel, { color: THEME.brand }]}>{fmtPrice(resume.total)}</Text>
        </View>
        <BoutonRessort onPress={ajouterChoisis} disabled={resume.articles === 0}
          style={[prodStyles.ctaPlein, resume.articles === 0 && { opacity: 0.45 }]} accessibilityRole="button">
          <Ionicons name="cart" size={18} color={MARCHE.blanc} />
          <Text style={prodStyles.ctaTxt} numberOfLines={1}>{t('cart.addToCart')} ({resume.articles})</Text>
        </BoutonRessort>
      </View>
    </>
  );

  const contenuDoublons = (
    <>
      {enTeteFeuille(t('cart.duplicateProducts'), t('counts.duplicates', { count: dupItems.length }))}
      <FlatList
        data={dupItems}
        keyExtractor={(_, i) => String(i)}
        style={prodStyles.feuilleListe}
        contentContainerStyle={{paddingHorizontal:TAILLES.marge, paddingVertical:16}}
        renderItem={({item: dup, index: di}) => {
          const existingQty = dupMerged[dup.existingIndex]?.qty || 1;
          return (
            <View style={prodStyles.dupLigne}>
              <ProductThumb name={dup.newItem.name} size={44} />
              <View style={{flex:1, marginLeft:12, marginRight:8}}>
                <Text numberOfLines={2} style={prodStyles.toutNom}>{dup.newItem.name}</Text>
                <Text numberOfLines={1} style={prodStyles.dupShop}>{dup.newItem.shop}</Text>
                <Text style={prodStyles.dupDeja}>{t('cart.alreadyInCart')} {existingQty}</Text>
              </View>
              <View style={{flexDirection:'row', gap:8}}>
                <TouchableOpacity onPress={() => setDupItems(prev => prev.map((d, i) => i === di ? {...d, add: false} : d))}
                  style={[prodStyles.dupChoix, !dup.add && prodStyles.dupChoixOn]} accessibilityRole="button" accessibilityState={{ selected: !dup.add }}>
                  <Text style={[prodStyles.dupChoixTxt, !dup.add && prodStyles.dupChoixTxtOn]} numberOfLines={1}>{t('cart.ignore')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setDupItems(prev => prev.map((d, i) => i === di ? {...d, add: true} : d))}
                  style={[prodStyles.dupChoix, dup.add && prodStyles.dupChoixOn]} accessibilityRole="button" accessibilityState={{ selected: !!dup.add }}>
                  <Text style={[prodStyles.dupChoixTxt, dup.add && prodStyles.dupChoixTxtOn]} numberOfLines={1}>{t('cart.addItem')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />
      <View style={prodStyles.feuilleActions}>
        <TouchableOpacity onPress={confirmerDoublons} style={prodStyles.ctaPlein} accessibilityRole="button">
          <Text style={prodStyles.ctaTxtSeul} numberOfLines={1}>{t('profile.confirm')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={fermerFeuille} style={prodStyles.ctaContour} accessibilityRole="button">
          <Text style={prodStyles.ctaContourTxt} numberOfLines={1}>{t('profile.cancel')}</Text>
        </TouchableOpacity>
      </View>
    </>
  );

  return (
    <View style={prodStyles.screen}>
    <SafeAreaView style={prodStyles.screen} edges={integre ? [] : ['top']}>
      {/* Titre et nombre de boutiques de la proposition (masqués quand la coque
          d'Acheter porte déjà le titre). */}
      {sansTitre ? null : (
        <View style={prodStyles.header}>
          <View style={prodStyles.headerRow}>
            <View style={{flex:1}}>
              <Text style={prodStyles.title} numberOfLines={1}>{integre ? t('acheter.comparer') : t('tabs.products')}</Text>
            </View>
            {nbPastille > 0 ? (
              <View style={prodStyles.pastille}>
                <Ionicons name="storefront" size={15} color={THEME.terraDark} />
                <Text style={prodStyles.pastilleNb}>{nbPastille}</Text>
                <Text style={prodStyles.pastilleTxt}>{t('counts.shopUnit', { count: nbPastille })}</Text>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {/* Toute la page défile ensemble : réglages, bannières et boutiques. */}
      <FlatList
        keyExtractor={cleBoutique}
        showsVerticalScrollIndicator={false}
        data={shopsAffiches}
        extraData={[checkedShops, popupSelectedItems, infosShops, favShops, mode, favProductNames]}
        ListHeaderComponent={(
          <View>
            {/* Une ligne de réglages : mode de réception + Options (stratégie, vider), seulement quand il y a à comparer. */}
            {montrerReglages ? (
            <View style={[prodStyles.reglages, sansTitre && { marginTop: 8 }]}>
              <View style={prodStyles.segmentLigne}>
                <TouchableOpacity activeOpacity={0.8} onPress={()=>setMode("collect")} style={[prodStyles.segBtn, mode==="collect" && prodStyles.segBtnOn]}
                  accessibilityRole="button" accessibilityState={{ selected: mode === 'collect' }}>
                  <Ionicons name="bag-handle-outline" size={16} color={mode==="collect" ? MARCHE.surAccent : THEME.muted} />
                  <Text style={[prodStyles.segTxt, mode==="collect" && prodStyles.segTxtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t('productsScreen.clickAndCollect')}</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.8} onPress={()=>setMode("delivery")} style={[prodStyles.segBtn, mode==="delivery" && prodStyles.segBtnOn]}
                  accessibilityRole="button" accessibilityState={{ selected: mode === 'delivery' }}>
                  <Ionicons name="bicycle-outline" size={16} color={mode==="delivery" ? MARCHE.surAccent : THEME.muted} />
                  <Text style={[prodStyles.segTxt, mode==="delivery" && prodStyles.segTxtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t('productsScreen.delivery')}</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity activeOpacity={0.8} onPress={() => setFeuille('options')}
                style={[prodStyles.optionsBtn, strat !== 'balanced' && prodStyles.optionsBtnOn]}
                accessibilityRole="button" accessibilityLabel={t('productsScreen.options', 'Options')}>
                <Ionicons name="options-outline" size={18} color={strat !== 'balanced' ? MARCHE.blanc : THEME.ink} />
                <Text style={[prodStyles.optionsTxt, strat !== 'balanced' && { color: MARCHE.blanc }]} numberOfLines={1}>{t('productsScreen.options', 'Options')}</Text>
              </TouchableOpacity>
            </View>
            ) : null}

            {/* Résultat de la comparaison (Panier) : économie possible si connue, et partage. */}
            {montrerGain ? (
              <View style={prodStyles.gainBanner}>
                <View style={prodStyles.gainIcone}>
                  <Ionicons name={gainVisible ? 'trending-down' : 'sparkles'} size={18} color={MARCHE.terra} />
                </View>
                <TexteEquilibre style={prodStyles.gainTxt}>
                  {gainVisible
                    ? t('achats.economie', { montant: fmtPrice(economie), defaultValue: "Jusqu'à {{montant}} d'économies en comparant" })
                    : t('achats.meilleursPrix', 'Les meilleurs prix près de chez vous')}
                </TexteEquilibre>
                <TouchableOpacity activeOpacity={0.85} onPress={partagerComparaison} style={prodStyles.gainPartager}
                  accessibilityRole="button" accessibilityLabel={t('achats.partager', 'Partager')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                  <Ionicons name="share-social-outline" size={15} color={MARCHE.blanc} />
                  <Text style={prodStyles.gainPartagerTxt} numberOfLines={1}>{t('achats.partager', 'Partager')}</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Rien de choisi : invite à choisir les produits pour voir le prix. */}
            {realShops !== null && groups.length > 0 && popupSelectedItems.length === 0 ? (
              <View style={prodStyles.infoBanner}>
                <Ionicons name="search-outline" size={18} color={THEME.brand} />
                <TexteEquilibre style={prodStyles.infoTxt}>{t('productsScreen.searchToPrice', 'Appuyez sur « Ajouter un produit » pour choisir vos produits et voir le prix.')}</TexteEquilibre>
              </View>
            ) : null}

            {/* Bandeau info quand liste vide */}
            {showingDefaults && !loading && realShops !== null && shopsAffiches.length > 0 && (
              <View style={prodStyles.infoBanner}>
                <Ionicons name="information-circle" size={18} color={THEME.brand} />
                <TexteEquilibre style={prodStyles.infoTxt}>{t('productsScreen.defaultProducts', 'Ajoutez des articles dans Ma liste pour voir ici leurs meilleurs prix.')}</TexteEquilibre>
              </View>
            )}

            {/* Articles non trouvés dans les vraies boutiques (correspondance partielle) */}
            {!loading && realShops !== null && !showingDefaults && groups.length > 0 && unmatchedNames.length > 0 && (
              <View style={[prodStyles.infoBanner, { backgroundColor: THEME.dangerSoft }]}>
                <Ionicons name="alert-circle" size={18} color={THEME.danger} />
                <TexteEquilibre style={[prodStyles.infoTxt, { color: THEME.danger }]}>
                  {t('counts.notFound', { count: unmatchedNames.length })} : {unmatchedNames.slice(0,6).join(', ')}{unmatchedNames.length > 6 ? '…' : ''}
                </TexteEquilibre>
              </View>
            )}
          </View>
        )}
        renderItem={({item})=>{
          const k = cleDe(item);
          const coche = !!checkedShops[k];
          const inf = item?.shopId != null ? infosShops[String(item.shopId)] || null : null;
          const ligneFrais = mode === 'delivery'
            ? (Number(item?.deliveryFee) > 0 ? t('productsScreen.deliveryFee') + fmtPrice(item.deliveryFee) : t('productsScreen.feesAtCart'))
            : '';
          const duShop = popupSelectedItems.filter(si => si.shopKey === k);
          const coches = duShop.filter(si => si.checked !== false);
          const liveTotal = resumeSelection(coches).total;
          const liveQty = resumeSelection(coches).articles;
          const liveTotalWithDelivery = liveTotal + (mode === 'delivery' ? Number(item?.deliveryFee||0) : 0);
          return (
            <View style={[prodStyles.card, coche && prodStyles.cardOn]}>
              <CarteBoutique
                enCarte={false}
                taille={44}
                nom={item?.name || t('productsScreen.defaultShop')}
                image={item?.cover}
                nbProduits={(item?.products || item?.__renderItems || []).length}
                favori={isShopFav(item?.name)}
                onFavori={() => toggleShopFav({ name: item?.name })}
                gauche={<Square value={coche} onPress={() => basculerBoutique(k)} />}
                infos={inf}
                montrerMinimum={mode === 'delivery'}
                ligneFrais={ligneFrais}
                fmtPrice={fmtPrice}
              />

              {/* Vrais produits retenus sous chaque article de la liste. */}
              {(Array.isArray(item?.products)?item.__renderItems:[]).map((p,i)=>(
                <View key={i} style={prodStyles.productRow}>
                  {duShop
                    .filter(selected => {
                      const productName = String(p?.title || p?.name || '').toLowerCase().trim();
                      const selectedName = String(selected?.name || '').toLowerCase().trim();
                      if (!productName || !selectedName) return false;
                      const productWords = productName.split(/\s+/).filter(w => w.length > 2);
                      const selectedWords = selectedName.split(/\s+/).filter(w => w.length > 2);
                      return productWords.some(pw => selectedWords.some(sw => sw.includes(pw) || pw.includes(sw)));
                    })
                    .map(selectedItem => (
                      <View key={selectedItem.id} style={prodStyles.picked}>
                        <View style={prodStyles.pickedRow}>
                          <Square value={selectedItem.checked !== false} onPress={() => basculerProduit(selectedItem)} />
                          <View style={{width:12}} />
                          <VignetteProduit uri={selectedItem.image} name={selectedItem.name} size={44} />
                          <View style={prodStyles.pickedBody}>
                            <Text style={prodStyles.pickedName}>{selectedItem.name}</Text>
                            {selectedItem.detail ? <Text style={prodStyles.pickedDetail}>{libelleDetail(selectedItem.detail)}</Text> : null}
                            <View style={prodStyles.pickedPriceRow}>
                              <Text style={prodStyles.pickedPrice}>{fmtPrice(selectedItem.price)}</Text>
                              {selectedItem.unitPrice ? <Text style={prodStyles.pickedUnit}>{selectedItem.unitPrice}</Text> : null}
                              {enSection && estMeilleurPrix(selectedItem, comparaison.meilleurs) ? (
                                <View style={prodStyles.badgeMeilleur} accessibilityLabel={t('achats.meilleurPrix', 'Meilleur prix')}>
                                  <Ionicons name="trophy" size={10} color={MARCHE.surAccent} />
                                  <Text style={prodStyles.badgeMeilleurTxt} numberOfLines={1}>{t('achats.meilleurPrix', 'Meilleur prix')}</Text>
                                </View>
                              ) : null}
                              <TouchableOpacity onPress={() => toggleProductFav(selectedItem)} style={prodStyles.pickedFav}
                                accessibilityRole="button" accessibilityLabel={`${t('tabs.favorites')} ${selectedItem.name}`} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                                <Ionicons name={favProductNames.has(selectedItem.name) ? "heart" : "heart-outline"} size={18} color={favProductNames.has(selectedItem.name) ? THEME.danger : THEME.faint} />
                              </TouchableOpacity>
                            </View>
                          </View>
                          <View style={prodStyles.stepper}>
                            {(selectedItem.qty || 1) <= 1 ? (
                              <TouchableOpacity onPress={() => retirerChoisi(selectedItem.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={prodStyles.stepBtnDel}
                                accessibilityRole="button" accessibilityLabel={`${t('cart.remove', 'Retirer')} ${selectedItem.name}`}>
                                <Ionicons name="trash-outline" size={14} color={THEME.danger} />
                              </TouchableOpacity>
                            ) : (
                              <RepeatButton onPress={() => changerQte(selectedItem.id, -1)} onLongAction={() => changerQte(selectedItem.id, -1)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={prodStyles.stepBtn}>
                                <Ionicons name="remove" size={14} color={THEME.ink} />
                              </RepeatButton>
                            )}
                            <Text style={prodStyles.stepQty}>{selectedItem.qty || 1}</Text>
                            <RepeatButton onPress={() => changerQte(selectedItem.id, 1)} onLongAction={() => changerQte(selectedItem.id, 1)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={prodStyles.stepBtnAdd}>
                              <Ionicons name="add" size={14} color={MARCHE.ink} />
                            </RepeatButton>
                          </View>
                        </View>
                      </View>
                    ))}
                </View>
              ))}

              {/* Bouton ajouter un produit supplémentaire */}
              <TouchableOpacity activeOpacity={0.85} onPress={() => openShopSearch(String(item?.name||''), k, '')} style={prodStyles.addMoreBtn}>
                <Ionicons name="add-circle-outline" size={16} color={THEME.brandDark} />
                <Text style={prodStyles.addMoreTxt} numberOfLines={1}>{t('productsScreen.addProduct', 'Ajouter un produit')}</Text>
              </TouchableOpacity>

              {duShop.length === 0 ? (
                <View style={[prodStyles.totalsBox, { flexDirection:'row', alignItems:'center' }]}>
                  <Ionicons name="search-outline" size={16} color={THEME.faint} />
                  <TexteEquilibre style={prodStyles.totalsInvite}>{t('productsScreen.searchToPriceShop', 'Recherchez un produit pour voir le prix.')}</TexteEquilibre>
                </View>
              ) : (
                <View style={prodStyles.totalsBox}>
                  <View style={prodStyles.totalRow}>
                    <Text style={prodStyles.totalLabel}>{t('productsScreen.productsTotal')}</Text>
                    <Text style={prodStyles.totalValue}>{coches.length} ({t('counts.items', { count: liveQty })})</Text>
                  </View>
                  <View style={[prodStyles.totalRow, {marginTop:6}]}>
                    <Text style={prodStyles.grandLabel}>{t('cart.total')}</Text>
                    <Text style={prodStyles.grandValue}>{fmtPrice(liveTotal)}</Text>
                  </View>
                  {mode==="delivery" ? (
                    <View style={[prodStyles.totalRow, {marginTop:6}]}>
                      <Text style={prodStyles.totalLabel}>{t('productsScreen.totalWithDelivery')}</Text>
                      <Text style={prodStyles.totalValue}>{fmtPrice(liveTotalWithDelivery)}</Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          rienAComparer ? null : (loading || realShops === null) ? (
            <SqueletteComparer />
          ) : (
          <View style={prodStyles.empty}>
            {(echecBoutiques || echecCalcul) ? (
              <>
                <TexteEquilibre style={prodStyles.emptyTitle}>{t('achats.connexionTitre')}</TexteEquilibre>
                <TexteEquilibre style={prodStyles.emptyHint}>{t('achats.connexionSous')}</TexteEquilibre>
                <TouchableOpacity activeOpacity={0.9} onPress={reessayer} style={[prodStyles.cta, prodStyles.ctaReessayer]}
                  accessibilityRole="button" accessibilityLabel={t('common.reessayer')}>
                  <Text style={[prodStyles.ctaTxt, { marginLeft: 0 }]} numberOfLines={1}>{t('common.reessayer')}</Text>
                </TouchableOpacity>
              </>
            ) : unmatchedNames.length > 0 ? (
              <>
                <TexteEquilibre style={prodStyles.emptyTitle}>{t('productsScreen.noMatchTitle', 'Aucun produit trouvé\npour votre liste')}</TexteEquilibre>
                <TexteEquilibre style={prodStyles.emptyHint}>{t('productsScreen.noMatchSub', 'Ces boutiques ne vendent pas ces articles. Vérifiez les noms ou parcourez les Boutiques.')}</TexteEquilibre>
              </>
            ) : (
              <>
                <TexteEquilibre style={prodStyles.emptyTitle}>{t('productsScreen.addFromList', 'Ajoutez des produits dans Ma Liste')}</TexteEquilibre>
                <TexteEquilibre style={prodStyles.emptyHint}>{t('productsScreen.addFromListSub', "Leurs meilleurs prix s'affichent ici.")}</TexteEquilibre>
              </>
            )}
          </View>
          )
        }
        contentContainerStyle={
          enSection ? { paddingBottom: 16 }
          : ((loading || realShops === null) || !(Array.isArray(groups) && groups.length > 0))
            ? { flexGrow: 1, paddingBottom: masquerBarreLocale ? 24 : 24 + TAILLES.bouton + 12 }
            : { paddingBottom: 280 }
        }
      />

      {/* Pied de la sélection : 2 lignes, « Voir tout », une ligne résumé, l'ajout. */}
      {panneauVisible && (
        <View style={[prodStyles.bottomWrap, enSection && prodStyles.bottomWrapSection]}>
          {choisis.slice(0, 2).map(si => (
            <View key={si.id} style={prodStyles.bottomItem}>
              <VignetteProduit uri={si.image} name={si.name} size={36} />
              <View style={prodStyles.bottomItemBody}>
                <Text style={prodStyles.bottomItemName} numberOfLines={1}>{si.name}</Text>
                <Text style={prodStyles.bottomItemShop} numberOfLines={1}>{si.shop}</Text>
              </View>
              <Text style={prodStyles.bottomItemQty}>x{si.qty||1}</Text>
              <Text style={prodStyles.bottomItemPrice}>{fmtPrice(Number(si.price||0)*(si.qty||1))}</Text>
            </View>
          ))}
          {choisis.length > 0 ? (
            <TouchableOpacity onPress={() => setFeuille('tout')} style={prodStyles.voirTout} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button" accessibilityLabel={t('productsScreen.voirTout', 'Voir tout')}>
              {choisis.length > 2 ? <Text style={prodStyles.voirToutPlus}>+{choisis.length - 2}</Text> : <View />}
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={prodStyles.voirToutTxt} numberOfLines={1}>{t('productsScreen.voirTout', 'Voir tout')}</Text>
                <Ionicons name="chevron-up" size={16} color={THEME.ink} />
              </View>
            </TouchableOpacity>
          ) : null}
          <View style={prodStyles.bottomSummary}>
            <Text style={prodStyles.bottomCount} numberOfLines={1}>
              {`${t('counts.shops', { count: resume.boutiques })} · ${t('counts.items', { count: resume.articles })}`}
            </Text>
            <Text style={prodStyles.bottomTotal}>{fmtPrice(resume.total)}</Text>
          </View>
          <BoutonRessort onPress={ajouterChoisis} disabled={resume.articles === 0}
            style={[prodStyles.cta, resume.articles === 0 && { opacity: 0.45 }]} accessibilityRole="button">
            <Ionicons name="cart" size={18} color={MARCHE.blanc} />
            <Text style={prodStyles.ctaTxt} numberOfLines={1}>{t('cart.addToCart')} ({resume.articles})</Text>
          </BoutonRessort>
        </View>
      )}

      {/* Barre persistante « Voir le panier · N · total » (annonce aussi chaque ajout),
          cachée sous le pied de sélection. Montée par Acheter quand masquerBarreLocale. */}
      {!masquerBarreLocale ? (
        <BoutonPanierFlottant masque={panneauVisible} bas={12} avecInset={false} onPress={voirPanier} />
      ) : null}
      {ajoutToast && !panneauVisible ? (
        <ToucheAnimee activeOpacity={0.85} onPress={() => { setAjoutToast(false); voirPanier(); }} style={[prodStyles.toast, { transform: [{ scale: popToast }] }]}
          accessibilityRole="button" accessibilityLabel={`${t('cart.added')} · ${t('cart.viewCart')}`}>
          <Ionicons name="checkmark-circle" size={18} color={MARCHE.ink} />
          <TexteEquilibre style={prodStyles.toastTxt}>{`${t('cart.added')} · ${t('cart.viewCart')}`}</TexteEquilibre>
        </ToucheAnimee>
      ) : null}

      <SearchPopup
        visible={__searchVisible}
        initialQuery={__initialQuery}
        shopName={__activeShopName}
        fmtPrice={fmtPrice}
        data={__activeShopProducts}
        realShopMode={true}
        libelleValider={t('searchPopup.addToSelection')}
        onClose={()=>__setSearchVisible(false)}
        onSelect={(it)=>{
          try{
            if (!it) return;
            setPopupSelectedItems(prev => {
              const exists = prev.find(item => item.id === it.id);
              if (exists) {
                return prev.map(item => item.id === it.id ? { ...item, qty: (item.qty || 1) + (it.qty || 1), checked: true } : item);
              }
              return [...prev, { ...it, qty: it.qty || 1, checked: true, shop: __activeShopName, shopKey: __activeShopKey }];
            });
            // La boutique se coche quand un produit y est choisi.
            if (__activeShopKey) {
              setCheckedShops(prev => ({ ...prev, [__activeShopKey]: true }));
            }
          }catch(e){}
        }}
      />

      {/* Une seule fenêtre pour Options, Voir tout et les doublons. */}
      <Modal onRequestClose={fermerFeuille} visible={!!feuille} animationType="slide" transparent={true}>
        <View style={prodStyles.voile}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={fermerFeuille} accessibilityLabel={t('profile.close', 'Fermer')} />
          <Animated.View style={[prodStyles.feuille, { paddingBottom: basFeuille }, glisserFeuille.style]}>
            <ZoneFermer glisser={glisserFeuille} label={t('profile.close', 'Fermer')} style={prodStyles.feuilleZoneFermer} />
            {feuille === 'options' ? contenuOptions : feuille === 'tout' ? contenuTout : feuille === 'doublons' ? contenuDoublons : null}
          </Animated.View>
        </View>
      </Modal>

    </SafeAreaView>
    </View>
  );
};

// Puce de choix (stratégie) : définie hors du rendu (jamais recréée).
function PuceChoix({ label, active, onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={[prodStyles.chip, active && prodStyles.chipOn]}
      accessibilityRole="button" accessibilityState={{ selected: !!active }}>
      <Text style={[prodStyles.chipTxt, active && prodStyles.chipTxtOn]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

// Mémoïsé : AcheterScreen lui passe des props stables (onEtat en useCallback), il ne se re-rend plus pour rien.
export default React.memo(ProductsScreen);
