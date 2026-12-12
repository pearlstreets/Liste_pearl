// « Votre liste magique » dans le panier : bouton « Ajouter des produits »
// (écran Rayons) puis, par rayon, un carrousel des produits habituels de
// l'utilisateur, tirés de ses commandes réelles et de ses favoris. Sans
// historique : « Retrouvez ici vos futurs produits habituels. » puis les
// produits des rayons (l'API ne donne aucun chiffre de ventes, donc jamais
// de « meilleures ventes »).
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE, TAILLES } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { useCurrency } from '../../../components/commun/devise';
import { ProductImage } from '../../../components/commun/ProductImage';
import { sousCategorie } from '../../../lib/sousCategorie';
import { grouperParRayon, listerRayons, filtrerParRayon } from '../../../lib/rayons';
import {
  useProduitsBoutiques,
  useFavorisProduits,
  useQuantitesPanier,
  useProduitsHabituels,
  ajouterProduit,
} from '../../shop/rayons/useRayons';
import { rayonsDuPanier, panierNonVide } from './rayonsPanier';
import { ps } from './styles';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

const MAX_RAYONS = 3;
const MAX_CARTES = 8;

const nomRayon = (g) => sousCategorie({ subcategory: g.nom, subcategorySlug: g.slug });

// onOuvrirRayons({ puce, recherche }) ouvre l'écran Rayons.
export default function ListeMagique({ onOuvrirRayons, style }) {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  const { produits, chargement } = useProduitsBoutiques(true);
  const { favoris } = useFavorisProduits(true);
  const { habituels, pret } = useProduitsHabituels(produits, favoris, true);
  const qtes = useQuantitesPanier();
  const [enCours, setEnCours] = React.useState(null);

  const groupes = React.useMemo(() => {
    if (habituels.length)
      return grouperParRayon(habituels)
        .filter((g) => g.nom)
        .slice(0, MAX_RAYONS);
    // Panier garni : on ne propose que le rayon des articles du panier (ou rien),
    // jamais un rayon sans rapport (« Décoration » sous un panier alimentaire).
    const duPanier = panierNonVide(qtes) ? rayonsDuPanier(produits, qtes) : null;
    return listerRayons(produits)
      .filter((r) => !duPanier || duPanier.has(r.cle))
      .slice(0, 2)
      .map((r) => ({ ...r, produits: filtrerParRayon(produits, r.cle).slice(0, MAX_CARTES) }));
  }, [habituels, produits, qtes]);

  const ajouter = async (p) => {
    if (enCours) return;
    setEnCours(p.cle);
    try {
      const r = await ajouterProduit(p);
      // Plusieurs options : le choix se fait dans l'écran Rayons.
      if (r && r.options) onOuvrirRayons({ recherche: p.name });
    } catch (_) {
      // Rien n'est ajouté.
    } finally {
      setEnCours(null);
    }
  };

  return (
    <View style={[{ paddingHorizontal: TAILLES.marge }, style]}>
      <TouchableOpacity
        onPress={() => onOuvrirRayons({})}
        activeOpacity={0.9}
        style={[ps.btnBlanc, { marginTop: 4 }]}
        accessibilityRole="button"
      >
        <Ionicons name="add" size={18} color={THEME.ink} style={{ marginRight: 8 }} />
        <Text style={ps.btnBlancTxt} numberOfLines={1}>{t('rayons.ajouterProduits')}</Text>
      </TouchableOpacity>

      <View style={[ps.sectionHead, { marginTop: 24 }]}>
        <Text style={[ps.sectionTitre, { flexShrink: 1 }]} numberOfLines={1}>{t('rayons.listeMagique')}</Text>
        <TouchableOpacity
          onPress={() => onOuvrirRayons({ puce: 'preferes' })}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
        >
          <Text style={ps.lien} numberOfLines={1}>{t('rayons.voirPlus')}</Text>
        </TouchableOpacity>
      </View>
      {chargement || !pret ? (
        <ActivityIndicator style={{ marginTop: 16 }} color={THEME.ink} />
      ) : null}
      {pret && !habituels.length ? (
        <View style={[ps.aide, { marginTop: 12 }]}>
          <Ionicons name="sparkles-outline" size={20} color={THEME.ink} />
          <TexteEquilibre
            style={[
              ps.aideTxt,
              { flex: 1, marginLeft: 12, marginTop: 0, fontSize: 13.5, color: THEME.ink },
            ]}
          >
            {t('rayons.futursHabituels')}
          </TexteEquilibre>
        </View>
      ) : null}
      {pret && !habituels.length && groupes.length ? (
        <Text style={[ps.periode, { marginTop: 16 }]}>{t('rayons.produitsDuRayon')}</Text>
      ) : null}
      {pret
        ? groupes.map((g) => (
            <View key={g.cle} style={{ marginTop: 12 }}>
              <Text style={[ps.boutiqueNom, { fontSize: 15 }]} numberOfLines={1}>
                {nomRayon(g)}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingVertical: 12 }}
              >
                {g.produits.map((p) => {
                  const qte = qtes[`${p.shopId}:${p.id}`] || 0;
                  return (
                    <View key={p.cle} style={ps.carteProduit}>
                      <ProductImage uri={p.image} name={p.name} size={114} />
                      <TouchableOpacity
                        onPress={() => ajouter(p)}
                        activeOpacity={0.85}
                        disabled={!!enCours}
                        style={[ps.plus, qte > 0 && ps.plusOn]}
                        accessibilityRole="button"
                        accessibilityLabel={t('commande.ajouterProduit', { produit: p.name })}
                      >
                        {enCours === p.cle ? (
                          <ActivityIndicator size="small" color={MARCHE.blanc} />
                        ) : qte > 0 ? (
                          <Text style={{ color: MARCHE.blanc, fontWeight: '800' }}>{qte}</Text>
                        ) : (
                          <Ionicons name="add" size={20} color={MARCHE.blanc} />
                        )}
                      </TouchableOpacity>
                      <Text style={ps.carteNom} numberOfLines={2}>
                        {p.name}
                      </Text>
                      {p.shopName ? (
                        <Text style={ps.ligneMarque} numberOfLines={1}>
                          {p.shopName}
                        </Text>
                      ) : null}
                      <Text style={ps.cartePrix}>{fmtPrice(Number(p.price) || 0)}</Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ))
        : null}
    </View>
  );
}
