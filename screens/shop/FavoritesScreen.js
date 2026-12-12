import React from "react";
import { libelleDetail } from "../../lib/libelleDetail";
import { useTranslation } from "react-i18next";
import { View, Text, TextInput, TouchableOpacity, FlatList, Platform, KeyboardAvoidingView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, SERIF, TAILLES, TYPO } from "../../components/ui/marche";
import { INSET_BAS, THEME } from "../../components/commun/theme";
import { useCurrency } from "../../components/commun/devise";
import { ProductThumb } from "../../components/commun/ProductImage";
import { KEY_FAV_SHOPS, KEY_FAV_PRODUCTS } from "../../lib/constants";
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';

const favStyles = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: THEME.bg },
  header: { paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 8 },
  title: { fontSize: 34, fontWeight: '800', color: THEME.ink, letterSpacing: -0.68, lineHeight: 40 },
  subtitle: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '600' },
  segment: { flexDirection: 'row', marginTop: 16, backgroundColor: THEME.card, borderWidth: 1, borderColor: THEME.border, borderRadius: RAYON.segment, padding: 4 },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit - 4, borderRadius: RAYON.segmentInterieur, paddingHorizontal: 8 },
  segBtnOn: { backgroundColor: MARCHE.accent },
  segTxt: { ...TYPO.boutonPetit, color: THEME.muted, marginLeft: 8, flexShrink: 1 },
  segTxtOn: { color: MARCHE.surAccent },
  searchWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: RAYON.champ, paddingHorizontal: 16, height: TAILLES.champ, marginTop: 12, borderWidth: 1, borderColor: THEME.border },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 15, color: THEME.ink, padding: 0 },
  card: { backgroundColor: THEME.card, borderRadius: TAILLES.rayonCarte, padding: 16, marginHorizontal: TAILLES.marge, marginTop: 12, borderWidth: 1, borderColor: THEME.border, ...THEME.shadowSm },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  shopIcon: { width: 44, height: 44, flexShrink: 0, borderRadius: 12, backgroundColor: THEME.brandSoft, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, marginLeft: 12, marginRight: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: THEME.ink },
  cardSub: { fontSize: 13, color: THEME.muted, marginTop: 2, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, flexWrap: 'wrap' },
  metaChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.subtle, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, marginRight: 6 },
  metaTxt: { fontSize: 12, color: THEME.muted, marginLeft: 4, fontWeight: '600' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4 },
  price: { fontSize: 15, fontWeight: '600', color: THEME.ink, flexShrink: 0, fontVariant: ['tabular-nums'] },
  unitPrice: { fontSize: 12, color: THEME.faint, marginLeft: 6, fontWeight: '600', flexShrink: 1 },
  favBtn: { width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 48 },
  emptyCircle: { width: 96, height: 96, flexShrink: 0, borderRadius: 48, borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: THEME.ink, textAlign: 'center' },
  emptyHint: { fontSize: 13, color: THEME.muted, textAlign: 'center', marginTop: 8, lineHeight: 19 },
}));

const FavoritesScreen = ({ onClose, onOpenShop }) => {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  const [tab, setTab] = React.useState('shops'); // 'shops' | 'products'
  const [favShops, setFavShops] = React.useState([]);
  const [shopDetails, setShopDetails] = React.useState([]);
  const [favProducts, setFavProducts] = React.useState([]);
  const [searchQuery, setSearchQuery] = React.useState('');

  // Load favorite shops
  const loadFavShops = React.useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY_FAV_SHOPS);
      const arr = raw ? JSON.parse(raw) : [];
      setFavShops(Array.isArray(arr) ? arr : []);
      // Les boutiques favorites sont de vraies boutiques Pearl Streets (ajoutées
      // par nom). On n'invente plus de distance/horaire/adresse : on affiche le nom.
      const details = (Array.isArray(arr) ? arr : []).map(shopName => ({ name: shopName, distance: "", time: "", address: "" }));
      setShopDetails(details);
    } catch(e) { setFavShops([]); setShopDetails([]); }
  }, []);

  // Load favorite products
  const loadFavProducts = React.useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY_FAV_PRODUCTS);
      setFavProducts(raw ? JSON.parse(raw) : []);
    } catch(e) { setFavProducts([]); }
  }, []);

  useFocusEffect(React.useCallback(() => { loadFavShops(); loadFavProducts(); }, [loadFavShops, loadFavProducts]));

  const removeShopFav = async (shopName) => {
    const newFavs = favShops.filter(name => name !== shopName);
    setFavShops(newFavs);
    await AsyncStorage.setItem(KEY_FAV_SHOPS, JSON.stringify(newFavs));
    await loadFavShops();
  };

  const removeProductFav = async (productName) => {
    const updated = favProducts.filter(p => p.name !== productName);
    setFavProducts(updated);
    await AsyncStorage.setItem(KEY_FAV_PRODUCTS, JSON.stringify(updated));
  };

  const filteredShops = searchQuery.trim()
    ? shopDetails.filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase().trim()))
    : shopDetails;

  const filteredProducts = searchQuery.trim()
    ? favProducts.filter(p => (p.name||'').toLowerCase().includes(searchQuery.toLowerCase().trim()))
    : favProducts;

  const isEmpty = tab === 'shops' ? shopDetails.length === 0 : favProducts.length === 0;

  const Header = (
    <View style={[favStyles.header, onClose && { paddingTop: 54 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {onClose ? (
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t('profile.back', 'Retour')}
            style={{ width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
            <Ionicons name="arrow-back" size={20} color={THEME.ink} />
          </TouchableOpacity>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={favStyles.title}>{t('tabs.favorites')}</Text>
          <Text style={favStyles.subtitle} numberOfLines={1}>
            {tab === 'shops'
              ? t('counts.shops', { count: shopDetails.length })
              : t('counts.products', { count: favProducts.length })}
          </Text>
        </View>
      </View>

      {/* Toggle Shops / Produits */}
      <View style={favStyles.segment}>
        <TouchableOpacity activeOpacity={0.8} onPress={() => { setTab('shops'); setSearchQuery(''); }} style={[favStyles.segBtn, tab === 'shops' && favStyles.segBtnOn]}>
          <Ionicons name={tab === 'shops' ? 'storefront' : 'storefront-outline'} size={16} color={tab === 'shops' ? MARCHE.surAccent : THEME.muted} />
          <Text style={[favStyles.segTxt, tab === 'shops' && favStyles.segTxtOn]} numberOfLines={1}>{t('favorites.shops', 'Shops')}</Text>
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.8} onPress={() => { setTab('products'); setSearchQuery(''); }} style={[favStyles.segBtn, tab === 'products' && favStyles.segBtnOn]}>
          <Ionicons name={tab === 'products' ? 'heart' : 'heart-outline'} size={16} color={tab === 'products' ? MARCHE.surAccent : THEME.muted} />
          <Text style={[favStyles.segTxt, tab === 'products' && favStyles.segTxtOn]} numberOfLines={1}>{t('favorites.products', 'Produits')}</Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={favStyles.searchWrap}>
        <Ionicons name="search-outline" size={18} color={THEME.faint} />
        <TextInput value={searchQuery} onChangeText={setSearchQuery}
          placeholder={tab === 'shops' ? (t('favorites.searchPlaceholder', 'Rechercher une boutique...')) : (t('favorites.searchProductPlaceholder', 'Rechercher un produit'))}
          placeholderTextColor={THEME.faint} style={favStyles.searchInput} />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={THEME.faint} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <View style={favStyles.screen}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <SafeAreaView style={favStyles.screen} edges={['top']}>
      {isEmpty ? (
        <>
          {Header}
          <View style={favStyles.empty}>
            <TexteEquilibre style={favStyles.emptyTitle}>
              {tab === 'shops' ? (t('favorites.noFavorites', 'Aucune boutique favorite')) : (t('favorites.noFavProducts', 'Aucun produit favori'))}
            </TexteEquilibre>
            <TexteEquilibre style={favStyles.emptyHint}>
              {tab === 'shops' ? (t('favorites.addFromBuy')) : (t('favorites.addProductHint', 'Appuyez sur le coeur d\'un produit pour l\'ajouter'))}
            </TexteEquilibre>
          </View>
        </>
      ) : tab === 'shops' ? (
        <FlatList
          data={filteredShops}
          keyExtractor={(item) => item.name}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={Header}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: 24 + INSET_BAS}}
          renderItem={({item}) => (
            <View style={favStyles.card}>
              <View style={favStyles.cardRow}>
                <View style={favStyles.shopIcon}>
                  <Ionicons name="storefront" size={22} color={THEME.brand} />
                </View>
                <TouchableOpacity style={favStyles.cardBody} activeOpacity={0.7} disabled={!onOpenShop}
                  onPress={() => { if (onOpenShop) onOpenShop(item.name); }}
                  accessibilityRole={onOpenShop ? 'button' : undefined} accessibilityLabel={item.name}>
                  <Text style={favStyles.cardTitle} numberOfLines={1}>{item.name}</Text>
                  {item.address ? <Text style={favStyles.cardSub} numberOfLines={1}>{item.address}</Text> : null}
                  <View style={favStyles.metaRow}>
                    {item.distance ? (
                      <View style={favStyles.metaChip}>
                        <Ionicons name="location-outline" size={12} color={THEME.muted} />
                        <Text style={favStyles.metaTxt} numberOfLines={1}>{item.distance}</Text>
                      </View>
                    ) : null}
                    {item.time ? (
                      <View style={favStyles.metaChip}>
                        <Ionicons name="time-outline" size={12} color={THEME.muted} />
                        <Text style={favStyles.metaTxt} numberOfLines={1}>{item.time}</Text>
                      </View>
                    ) : null}
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => removeShopFav(item.name)} activeOpacity={0.8} style={favStyles.favBtn}>
                  <Ionicons name="heart-dislike-outline" size={17} color={THEME.danger} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item, i) => (item.name||'') + i}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={Header}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: 24 + INSET_BAS}}
          renderItem={({item}) => (
            <View style={favStyles.card}>
              <View style={favStyles.cardRow}>
                <ProductThumb name={item.name} size={44} />
                <View style={favStyles.cardBody}>
                  <Text style={favStyles.cardTitle} numberOfLines={1}>{item.name}</Text>
                  {item.detail ? <Text style={favStyles.cardSub} numberOfLines={1}>{libelleDetail(item.detail)}</Text> : null}
                  <View style={favStyles.priceRow}>
                    <Text style={favStyles.price} numberOfLines={1}>{fmtPrice(item.price || 0)}</Text>
                    {item.unitPrice ? <Text style={favStyles.unitPrice} numberOfLines={1}>{item.unitPrice}</Text> : null}
                  </View>
                </View>
                <TouchableOpacity onPress={() => removeProductFav(item.name)} activeOpacity={0.8} style={favStyles.favBtn}>
                  <Ionicons name="heart-dislike-outline" size={17} color={THEME.danger} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
    </KeyboardAvoidingView>
    </View>
  );
};

export default FavoritesScreen;
