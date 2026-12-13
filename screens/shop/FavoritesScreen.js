import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, ScrollView, Animated } from "react-native";
import { ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { usePoigneePage } from "../cart/orders/PoigneePage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { KEY_FAV_SHOPS, KEY_FAV_PRODUCTS } from "../../lib/constants";
import { creerStyles } from '../../components/ui/apparence';
import { useProduitsBoutiques, useFavorisProduits } from './rayons/useRayons';
import { repartirFavorisProduits } from './favorisProduits';
import { peekShops, subscribeShops } from '../../lib/shopsCache';
import { compteFavorisVisibles } from '../../lib/boutiquesEnLigne';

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

// Fenêtre Favoris (ligne « Favoris » du Profil) : deux raccourcis.
// « Boutiques » → segment Boutiques avec le filtre Favoris (onBoutiques) ;
// « Produits » → Rayons sur « Mes produits préférés » (onProduits), où chaque
// produit favori se retire avec son cœur. Les favoris que Rayons ne peut plus
// montrer (produit plus vendu par une boutique proche) sont listés ici avec
// un bouton de retrait, et le compteur « Produits » ne compte que les favoris
// visibles dans Rayons. Catalogue : même cache que Rayons (pas de second appel).
const FavoritesScreen = ({ onClose, onBoutiques, onProduits }) => {
  // Ouverte en page (avec retour) : poignée en haut, la toucher ou glisser la page vers le bas la ferme.
  const haut = usePoigneePage(onClose, 54, true);
  // Page ouverte en fenêtre (Modal) : zone sûre lue au fournisseur de l'app (SafeAreaView
  // dans une Modal peut lire 0 : flèche sous l'encoche, intouchable).
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  // Noms des boutiques favorites enregistrées ; seules celles en ligne sont comptées.
  const [favShops, setFavShops] = React.useState(null);
  const [boutiques, setBoutiques] = React.useState(() => peekShops('product_purchase') || []);
  React.useEffect(() => subscribeShops('product_purchase', (d) => { if (Array.isArray(d) && d.length) setBoutiques(d); }), []);
  const [nbProduits, setNbProduits] = React.useState(null);
  const { produits, chargement } = useProduitsBoutiques(true);
  const { favoris, basculer } = useFavorisProduits(true);
  // Catalogue lu : sinon on ne sait pas encore ce qui est introuvable.
  const catalogueLu = !chargement && produits.length > 0;
  const { visibles, introuvables } = React.useMemo(
    () => repartirFavorisProduits(favoris, produits),
    [favoris, produits]
  );
  const nbProduitsAffiche = catalogueLu ? visibles.length : nbProduits;

  React.useEffect(() => {
    let vivant = true;
    const lire = (raw) => {
      try { const arr = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr.filter(Boolean) : []; } catch { return []; }
    };
    AsyncStorage.multiGet([KEY_FAV_SHOPS, KEY_FAV_PRODUCTS])
      .then((paires) => {
        if (!vivant) return;
        const lu = Object.fromEntries(paires || []);
        setFavShops(lire(lu[KEY_FAV_SHOPS]));
        setNbProduits(lire(lu[KEY_FAV_PRODUCTS]).length);
      })
      .catch(() => { if (vivant) { setFavShops([]); setNbProduits(0); } });
    return () => { vivant = false; };
  }, []);

  // Liste des boutiques pas encore lue : pas de compte (rien d'affirmé avant de savoir).
  const nbBoutiques = compteFavorisVisibles(favShops, boutiques);
  const raccourcis = [
    {
      cle: 'shops', icone: 'storefront', titre: t('favorites.shops', 'Boutiques'), onPress: onBoutiques,
      sous: nbBoutiques === null ? '' : nbBoutiques > 0 ? t('counts.shops', { count: nbBoutiques }) : t('favorites.noFavorites', 'Aucune boutique favorite'),
    },
    {
      cle: 'products', icone: 'heart', titre: t('favorites.products', 'Produits'), onPress: onProduits,
      sous: nbProduitsAffiche === null ? '' : nbProduitsAffiche > 0 ? t('counts.products', { count: nbProduitsAffiche }) : t('favorites.noFavProducts', 'Aucun produit favori'),
    },
  ];

  return (
    <Animated.View style={[favStyles.screen, onClose ? haut.glisser.style : null]}>
    <View style={[favStyles.screen, { paddingTop: insets.top }]}>
      {onClose ? <ZoneFermer glisser={haut.glisser} label={t('profile.close', 'Fermer')} style={haut.zoneStyle} /> : null}
      {/* En-tête hors du défilement : la flèche retour reste toujours visible. */}
        <View style={[favStyles.header, onClose && { paddingTop: haut.paddingTopEntete }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {onClose ? (
              <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t('profile.back', 'Retour')}
                style={{ width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Ionicons name="arrow-back" size={20} color={THEME.ink} />
              </TouchableOpacity>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={favStyles.title}>{t('tabs.favorites')}</Text>
              <Text style={favStyles.subtitle} numberOfLines={1}>{t('favorites.manageHint', 'Vos boutiques et produits favoris')}</Text>
            </View>
          </View>
        </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {raccourcis.map((r) => (
          <TouchableOpacity key={r.cle} activeOpacity={0.8} disabled={typeof r.onPress !== 'function'} onPress={() => r.onPress()}
            style={favStyles.card} accessibilityRole="button" accessibilityLabel={r.sous ? `${r.titre}, ${r.sous}` : r.titre}>
            <View style={favStyles.cardRow}>
              <View style={favStyles.shopIcon}>
                <Ionicons name={r.icone} size={22} color={THEME.brand} />
              </View>
              <View style={favStyles.cardBody}>
                <Text style={favStyles.cardTitle} numberOfLines={1}>{r.titre}</Text>
                {r.sous ? <Text style={favStyles.cardSub} numberOfLines={1}>{r.sous}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.muted} />
            </View>
          </TouchableOpacity>
        ))}
        {catalogueLu && introuvables.length > 0 ? (
          <View style={{ marginTop: 20 }}>
            <View style={{ paddingHorizontal: TAILLES.marge }}>
              <Text style={favStyles.cardTitle}>{t('favorites.introuvablesTitre', 'Favoris plus vendus près de vous')}</Text>
              <Text style={favStyles.cardSub}>{t('favorites.introuvablesAide', 'Ils ne sont plus proposés par les boutiques proches : retirez-les ici si besoin.')}</Text>
            </View>
            {introuvables.map((f) => (
              <View key={f.name} style={favStyles.card}>
                <View style={favStyles.cardRow}>
                  <View style={favStyles.cardBody}>
                    <Text style={favStyles.cardTitle} numberOfLines={2}>{f.name}</Text>
                    {f.detail ? <Text style={favStyles.cardSub} numberOfLines={1}>{f.detail}</Text> : null}
                  </View>
                  <TouchableOpacity onPress={() => basculer(f)} activeOpacity={0.8} style={favStyles.favBtn}
                    accessibilityRole="button" accessibilityLabel={t('rayons.retirerFavori', { produit: f.name })}>
                    <Ionicons name="heart" size={18} color={THEME.brand} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
    </Animated.View>
  );
};

export default FavoritesScreen;
