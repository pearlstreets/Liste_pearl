// « Suggestions pour vous » dans le panier (un seul bloc, ancienne « liste
// magique » et « Produits du rayon ») : par rayon, un carrousel des produits
// habituels de l'utilisateur, tirés de ses commandes réelles et de ses favoris ;
// sans historique, les produits des rayons (l'API ne donne aucun chiffre de
// ventes, donc jamais de « meilleures ventes »). « Voir plus » en haut ouvre ses
// produits préférés, la carte « Voir plus » en fin de liste ouvre ce rayon,
// « Parcourir les rayons » l'écran Rayons.
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE, TAILLES } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { useCurrency } from '../../../components/commun/devise';
import { VignetteProduit } from '../../shop/ImageProduit';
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
import { prixSurDemande } from '../../shop/logiqueAcheter';
import { ps, IMAGE_CARTE } from './styles';

const MAX_RAYONS = 3;
const MAX_CARTES = 8;

const nomRayon = (g) => sousCategorie({ subcategory: g.nom, subcategorySlug: g.slug });

// onOuvrirRayons({ puce, recherche }) ouvre l'écran Rayons.
export default function ListeMagique({ onOuvrirRayons, style }) {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  const { produits: catalogue, chargement } = useProduitsBoutiques(true);
  // Suggestions = produits à ajouter d'un appui : jamais un produit sans prix (« Prix sur demande »,
  // affiché 0,00 € avec un « + » sans effet).
  const produits = React.useMemo(() => (catalogue || []).filter((p) => !prixSurDemande(p)), [catalogue]);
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
      <View style={[ps.sectionHead, { marginTop: 24 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
          <Ionicons name="sparkles" size={18} color={MARCHE.terra} style={{ marginRight: 6 }} />
          <Text style={[ps.sectionTitre, { flexShrink: 1 }]} numberOfLines={1}>{t('achats.suggestions', 'Suggestions pour vous')}</Text>
        </View>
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
                      <VignetteProduit uri={p.image} name={p.name} size={IMAGE_CARTE} />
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
                      <View style={ps.carteTextes}>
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
                    </View>
                  );
                })}
                {/* Fin de la liste : la suite de ce rayon. */}
                <TouchableOpacity
                  onPress={() => onOuvrirRayons({ puce: g.cle })}
                  activeOpacity={0.85}
                  style={[ps.carteProduit, ps.carteVoirPlus]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('rayons.voirPlus')} · ${nomRayon(g)}`}
                >
                  <View style={ps.voirPlusRond}>
                    <Ionicons name="arrow-forward" size={24} color={MARCHE.surAccent} />
                  </View>
                  <Text style={ps.voirPlusTxt} numberOfLines={2}>{t('rayons.voirPlus')}</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          ))
        : null}
      {/* Action explicite : tout le catalogue, rayon par rayon. */}
      <TouchableOpacity
        onPress={() => onOuvrirRayons({})}
        activeOpacity={0.9}
        style={[ps.btnBlanc, { marginTop: pret && groupes.length ? 4 : 12 }]}
        accessibilityRole="button"
      >
        <Ionicons name="grid-outline" size={18} color={THEME.ink} style={{ marginRight: 8 }} />
        <Text style={ps.btnBlancTxt} numberOfLines={1}>{t('achats.parcourirRayons', 'Parcourir les rayons')}</Text>
      </TouchableOpacity>
    </View>
  );
}
