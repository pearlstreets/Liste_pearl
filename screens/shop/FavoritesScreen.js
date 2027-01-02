import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, ScrollView, Animated, ActivityIndicator } from "react-native";
import { ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { usePoigneePage } from "../cart/orders/PoigneePage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { MARCHE, RAYON, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { KEY_FAV_SHOPS, KEY_FAV_PRODUCTS } from "../../lib/constants";
import { modifierFavoris, onFavorisChange } from "../../lib/favorisCompte";
import { demanderFavorisCommuns } from "../../services/favorisCommuns";
import { creerStyles } from '../../components/ui/apparence';
import { useProduitsBoutiques } from './rayons/useRayons';
import { lignesFavorisProduits, retirerFavoriProduit, lignesFavorisBoutiques } from './favorisProduits';
import { peekShops, subscribeShops, loadShops, hydrateShops } from '../../lib/shopsCache';
import { Empty, PrimaryButton } from '../../components/menus/ui';
import { useCurrency } from '../../components/commun/devise';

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
  cardTouche: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  boutonVide: { marginTop: 20, alignSelf: 'stretch' },
}));

// Fenêtre Favoris (ligne « Favoris » du Profil) : deux rubriques, ouvertes ICI
// (jamais un saut vers un autre écran sans le dire) :
//  - Boutiques : les boutiques favorites en ligne (toucher = sa fiche, cœur =
//    retirer), puis celles hors ligne pour le moment (gardées, retirables) ;
//    aucune : message centré et « Voir les boutiques ».
//  - Produits : les produits favoris (prix et boutique s'ils sont encore vendus
//    près de vous ; toucher = Rayons sur ce produit, cœur = retirer) ; aucun :
//    message centré et « Parcourir les rayons ».
// La flèche d'une rubrique revient à la liste des rubriques ; Retour Android
// aussi (retourRef). Rien n'est affirmé avant d'avoir lu les favoris.
// Catalogue : même cache que Rayons (pas de second appel).
const lireListe = (raw) => {
  try { const arr = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr.filter(Boolean) : []; } catch { return []; }
};

const FavoritesScreen = ({ onClose, onVoirBoutiques, onOuvrirBoutique, onParcourirRayons, vueInitiale = null, onVue, retourRef = null }) => {
  // Ouverte en page (avec retour) : poignée en haut, la toucher ou glisser la page vers le bas la ferme.
  const haut = usePoigneePage(onClose, 54, true);
  // Page ouverte en fenêtre (Modal) : zone sûre lue au fournisseur de l'app (SafeAreaView
  // dans une Modal peut lire 0 : flèche sous l'encoche, intouchable).
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  // Rubrique ouverte : null (liste des rubriques) | 'boutiques' | 'produits'.
  const [vue, poserVue] = React.useState(vueInitiale === 'boutiques' || vueInitiale === 'produits' ? vueInitiale : null);
  // Rubrique gardée par Acheter (onVue) : les Favoris rouverts après les Rayons y reviennent.
  const onVueRef = React.useRef(onVue);
  onVueRef.current = onVue;
  const setVue = React.useCallback((v) => {
    poserVue(v);
    try { if (typeof onVueRef.current === 'function') onVueRef.current(v); } catch {}
  }, []);
  // Favoris enregistrés (null tant que pas lus).
  const [favShops, setFavShops] = React.useState(null);
  const [favProduits, setFavProduits] = React.useState(null);
  const [boutiques, setBoutiques] = React.useState(() => peekShops('product_purchase') || []);
  // Liste des boutiques illisible (hors connexion, rien gardé) : les favoris sont quand même montrés.
  const [listeEchec, setListeEchec] = React.useState(false);
  React.useEffect(() => {
    let vivant = true;
    const off = subscribeShops('product_purchase', (d) => { if (vivant && Array.isArray(d) && d.length) setBoutiques(d); });
    // Liste pas encore en mémoire : celle gardée sur le téléphone, puis le réseau (requête partagée avec Rayons).
    if (!(peekShops('product_purchase') || []).length) {
      (async () => {
        let l = null;
        try { l = await hydrateShops('product_purchase'); } catch { l = null; }
        if (vivant && Array.isArray(l) && l.length) setBoutiques(l);
        try { l = await loadShops('product_purchase'); } catch { l = null; }
        if (!vivant) return;
        if (Array.isArray(l) && l.length) setBoutiques(l);
        else if (!(peekShops('product_purchase') || []).length) setListeEchec(true);
      })();
    }
    return () => { vivant = false; off(); };
  }, []);
  const { produits, chargement } = useProduitsBoutiques(true);
  // Catalogue lu : sinon on ne sait pas encore ce qui n'est plus vendu.
  const catalogueLu = !chargement && produits.length > 0;

  React.useEffect(() => {
    let vivant = true;
    const relire = () => AsyncStorage.multiGet([KEY_FAV_SHOPS, KEY_FAV_PRODUCTS])
      .then((paires) => {
        if (!vivant) return;
        const lu = Object.fromEntries(paires || []);
        setFavShops(lireListe(lu[KEY_FAV_SHOPS]));
        setFavProduits(lireListe(lu[KEY_FAV_PRODUCTS]));
      })
      .catch(() => { if (vivant) { setFavShops([]); setFavProduits([]); } });
    relire();
    const off = onFavorisChange(relire); // changés par le compte
    demanderFavorisCommuns(); // ceux de Pearl Streets, sans attendre
    return () => { vivant = false; off(); };
  }, []);

  // Retour Android : une rubrique ouverte revient à la liste (rend true), sinon la fenêtre se ferme.
  React.useEffect(() => {
    if (!retourRef) return undefined;
    retourRef.current = () => {
      if (vue) { setVue(null); return true; }
      return false;
    };
    return () => { retourRef.current = null; };
  }, [retourRef, vue, setVue]);

  // Retraits : relus juste avant l'écriture (un favori posé ailleurs n'est pas écrasé).
  const retirerProduit = React.useCallback(async (nom) => {
    try {
      setFavProduits(await modifierFavoris(KEY_FAV_PRODUCTS, (l) => retirerFavoriProduit(l, nom)));
    } catch {}
  }, []);
  const retirerBoutique = React.useCallback(async (nom) => {
    try {
      const cible = String(nom || '').trim();
      setFavShops(await modifierFavoris(KEY_FAV_SHOPS, (l) => l.filter((n) => n && String(n).trim() !== cible)));
    } catch {}
  }, []);

  const lignesProduits = React.useMemo(
    () => (favProduits ? lignesFavorisProduits(favProduits, catalogueLu ? produits : []) : null),
    [favProduits, produits, catalogueLu]
  );
  const lignesBoutiques = React.useMemo(() => {
    if (!favShops) return null;
    const l = lignesFavorisBoutiques(favShops, boutiques);
    if (l || !listeEchec) return l;
    return { enLigne: [], horsLigne: [...new Set(favShops.map((n) => String(n || '').trim()).filter(Boolean))] };
  }, [favShops, boutiques, listeEchec]);
  const nbBoutiques = lignesBoutiques ? lignesBoutiques.enLigne.length + lignesBoutiques.horsLigne.length : null;
  const nbProduits = lignesProduits ? lignesProduits.length : null;

  const raccourcis = [
    {
      cle: 'boutiques', icone: 'storefront', titre: t('favorites.shops', 'Boutiques'),
      sous: nbBoutiques === null ? '' : nbBoutiques > 0 ? t('counts.shops', { count: nbBoutiques }) : t('favorites.noFavorites', 'Aucune boutique favorite'),
    },
    {
      cle: 'produits', icone: 'heart', titre: t('favorites.products', 'Produits'),
      sous: nbProduits === null ? '' : nbProduits > 0 ? t('counts.products', { count: nbProduits }) : t('favorites.noFavProducts', 'Aucun produit favori'),
    },
  ];

  const titre = vue === 'boutiques' ? t('favorites.shops', 'Boutiques') : vue === 'produits' ? t('favorites.products', 'Produits') : t('tabs.favorites');
  const sousTitre = vue ? t('tabs.favorites') : t('favorites.manageHint', 'Vos boutiques et produits favoris');
  const retour = vue ? () => setVue(null) : onClose;

  const boutonCoeur = (label, onPress) => (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={favStyles.favBtn} accessibilityRole="button" accessibilityLabel={label}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
      <Ionicons name="heart" size={18} color={THEME.brand} />
    </TouchableOpacity>
  );
  const attente = (
    <View style={favStyles.empty}>
      <ActivityIndicator color={THEME.muted} />
    </View>
  );

  const contenuBoutiques = () => {
    if (!lignesBoutiques) return attente;
    if (!lignesBoutiques.enLigne.length && !lignesBoutiques.horsLigne.length) {
      return (
        <Empty icon="storefront-outline" title={t('favorites.noFavorites', 'Aucune boutique favorite')}
          text={t('favorites.aucuneBoutiqueAide', 'Touchez le cœur d\'une boutique pour la retrouver ici.')}
          action={typeof onVoirBoutiques === 'function' ? <PrimaryButton icon="storefront-outline" label={t('favorites.voirBoutiques', 'Voir les boutiques')} onPress={onVoirBoutiques} style={favStyles.boutonVide} /> : null} />
      );
    }
    return (
      <>
        {lignesBoutiques.enLigne.map((b) => (
          <View key={`b${b.id}`} style={favStyles.card}>
            <View style={favStyles.cardRow}>
              <TouchableOpacity activeOpacity={0.8} style={favStyles.cardTouche} disabled={typeof onOuvrirBoutique !== 'function'}
                onPress={() => onOuvrirBoutique(b)} accessibilityRole="button" accessibilityLabel={b.address ? `${b.name}, ${b.address}` : b.name}>
                <View style={favStyles.shopIcon}>
                  <Ionicons name="storefront" size={22} color={THEME.brand} />
                </View>
                <View style={favStyles.cardBody}>
                  <Text style={favStyles.cardTitle} numberOfLines={1}>{b.name}</Text>
                  {b.address ? <Text style={favStyles.cardSub} numberOfLines={1}>{b.address}</Text> : null}
                </View>
              </TouchableOpacity>
              {boutonCoeur(t('favorites.retirerBoutique', { boutique: b.name, defaultValue: 'Retirer {{boutique}} des favoris' }), () => retirerBoutique(b.name))}
            </View>
          </View>
        ))}
        {lignesBoutiques.horsLigne.length ? (
          <View style={{ marginTop: 20 }}>
            <View style={{ paddingHorizontal: TAILLES.marge }}>
              <Text style={favStyles.cardTitle}>{t('favorites.horsLigneTitre', 'Hors ligne pour le moment')}</Text>
              <Text style={favStyles.cardSub}>{t('favorites.horsLigneAide', 'Elles reviendront ici dès qu\'elles seront de nouveau en ligne.')}</Text>
            </View>
            {lignesBoutiques.horsLigne.map((nom) => (
              <View key={`h${nom}`} style={favStyles.card}>
                <View style={favStyles.cardRow}>
                  <View style={favStyles.cardBody}>
                    <Text style={favStyles.cardTitle} numberOfLines={1}>{nom}</Text>
                  </View>
                  {boutonCoeur(t('favorites.retirerBoutique', { boutique: nom, defaultValue: 'Retirer {{boutique}} des favoris' }), () => retirerBoutique(nom))}
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </>
    );
  };

  const contenuProduits = () => {
    if (!lignesProduits) return attente;
    if (!lignesProduits.length) {
      return (
        <Empty icon="heart-outline" title={t('favorites.noFavProducts', 'Aucun produit favori')}
          text={t('favorites.aucunProduitAide', 'Touchez le cœur d\'un produit pour le retrouver ici.')}
          action={typeof onParcourirRayons === 'function' ? <PrimaryButton icon="basket-outline" label={t('shops.parcourirRayons', 'Parcourir les rayons')} onPress={() => onParcourirRayons('')} style={favStyles.boutonVide} /> : null} />
      );
    }
    const vendus = lignesProduits.filter((l) => l.produit || !catalogueLu);
    const plusVendus = catalogueLu ? lignesProduits.filter((l) => !l.produit) : [];
    const ligne = (l) => (
      <View key={l.cle} style={favStyles.card}>
        <View style={favStyles.cardRow}>
          <TouchableOpacity activeOpacity={0.8} style={favStyles.cardTouche} disabled={!l.produit || typeof onParcourirRayons !== 'function'}
            onPress={() => onParcourirRayons(l.name)} accessibilityRole="button" accessibilityLabel={l.name}>
            <View style={favStyles.cardBody}>
              <Text style={favStyles.cardTitle} numberOfLines={2}>{l.name}</Text>
              {l.produit && l.produit.shopName ? <Text style={favStyles.cardSub} numberOfLines={1}>{l.produit.shopName}</Text>
                : l.detail ? <Text style={favStyles.cardSub} numberOfLines={1}>{l.detail}</Text> : null}
              {l.produit && Number(l.produit.price) > 0 ? <Text style={favStyles.price}>{fmtPrice(Number(l.produit.price))}</Text> : null}
            </View>
          </TouchableOpacity>
          {boutonCoeur(t('rayons.retirerFavori', { produit: l.name }), () => retirerProduit(l.name))}
        </View>
      </View>
    );
    return (
      <>
        {vendus.map(ligne)}
        {plusVendus.length ? (
          <View style={{ marginTop: 20 }}>
            <View style={{ paddingHorizontal: TAILLES.marge }}>
              <Text style={favStyles.cardTitle}>{t('favorites.introuvablesTitre', 'Favoris plus vendus près de vous')}</Text>
              <Text style={favStyles.cardSub}>{t('favorites.introuvablesAide', 'Ils ne sont plus proposés par les boutiques proches : retirez-les ici si besoin.')}</Text>
            </View>
            {plusVendus.map(ligne)}
          </View>
        ) : null}
      </>
    );
  };

  return (
    <Animated.View style={[favStyles.screen, onClose ? haut.glisser.style : null]}>
    <View style={[favStyles.screen, { paddingTop: insets.top }]}>
      {onClose ? <ZoneFermer glisser={haut.glisser} label={t('profile.close', 'Fermer')} style={haut.zoneStyle} /> : null}
      {/* En-tête hors du défilement : la flèche retour reste toujours visible. */}
        <View style={[favStyles.header, onClose && { paddingTop: haut.paddingTopEntete }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {onClose || vue ? (
              <TouchableOpacity onPress={retour} accessibilityRole="button" accessibilityLabel={t('profile.back', 'Retour')}
                style={{ width: TAILLES.icone, height: TAILLES.icone, flexShrink: 0, borderRadius: TAILLES.icone / 2, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.card, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Ionicons name="arrow-back" size={20} color={THEME.ink} />
              </TouchableOpacity>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={favStyles.title} numberOfLines={1}>{titre}</Text>
              <Text style={favStyles.subtitle} numberOfLines={1}>{sousTitre}</Text>
            </View>
          </View>
        </View>
      <ScrollView key={vue || 'rubriques'} contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {vue === 'boutiques' ? contenuBoutiques() : vue === 'produits' ? contenuProduits() : raccourcis.map((r) => (
          <TouchableOpacity key={r.cle} activeOpacity={0.8} onPress={() => setVue(r.cle)}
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
      </ScrollView>
    </View>
    </Animated.View>
  );
};

export default FavoritesScreen;
