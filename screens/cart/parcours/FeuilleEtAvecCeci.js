// Feuille « Et avec ceci ? » ouverte par « Finaliser la commande » : 2 à 6
// produits de la même boutique à ajouter d'un appui, puis « Finaliser la
// commande · total ». Fermable à tout moment, jamais bloquante.
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Modal from '../../../components/DeuxEcrans';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { VignetteProduit } from '../../shop/ImageProduit';
import { useGlisserPourFermer, ZoneFermer } from '../../../components/ui/GlisserPourFermer';
import { ps, IMAGE_CARTE } from './styles';

export default function FeuilleEtAvecCeci({ visible, suggestions, onAjouter, onFinaliser, onFermer, totalLabel, fmtPrice, t }) {
  const insets = useSafeAreaInsets();
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(onFermer);
  const [ajoutes, setAjoutes] = React.useState({});
  React.useEffect(() => { if (visible) setAjoutes({}); }, [visible]);
  const produits = (suggestions && suggestions.produits) || [];
  const boutique = suggestions && suggestions.groupe ? suggestions.groupe.shop : '';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onFermer}>
      <View style={ps.fond}>
        <TouchableOpacity activeOpacity={1} style={{ flex: 1 }} onPress={onFermer} accessibilityLabel={t('profile.close', 'Fermer')} />
        <Animated.View style={[ps.feuille, { paddingBottom: Math.max(insets.bottom, 12) }, glisser.style]}>
          <ZoneFermer glisser={glisser} label={t('profile.close', 'Fermer')} poigneeStyle={ps.poignee} style={ps.zoneFermer} />
          <View style={ps.feuilleHead}>
            <View style={{ flex: 1 }}>
              <Text style={ps.feuilleTitre}>{t('commande.etAvecCeci')}</Text>
              {boutique ? <Text style={ps.sectionSub} numberOfLines={1}>{t('commande.etAvecCeciSous', { boutique })}</Text> : null}
            </View>
            <TouchableOpacity onPress={onFermer} style={ps.fermer} accessibilityRole="button" accessibilityLabel={t('profile.close', 'Fermer')}>
              <Ionicons name="close" size={20} color={THEME.muted} />
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12 }}>
            {produits.map((p) => {
              const fait = !!ajoutes[String(p.id)];
              return (
                <View key={String(p.id)} style={ps.carteProduit}>
                  <VignetteProduit uri={p.image} name={p.name} size={IMAGE_CARTE} />
                  <TouchableOpacity
                    onPress={() => { if (fait) return; setAjoutes((a) => ({ ...a, [String(p.id)]: true })); onAjouter(p); }}
                    activeOpacity={0.85}
                    style={[ps.plus, fait && ps.plusOn]}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: fait }}
                    accessibilityLabel={fait ? t('cart.inCart', 'Dans le panier') : t('commande.ajouterProduit', { produit: p.name })}>
                    <Ionicons name={fait ? 'checkmark' : 'add'} size={20} color={MARCHE.blanc} />
                  </TouchableOpacity>
                  <View style={ps.carteTextes}>
                    <Text style={ps.carteNom} numberOfLines={2}>{p.name}</Text>
                    <Text style={ps.cartePrix}>{fmtPrice(Number(p.price) || 0)}</Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
            <TouchableOpacity onPress={onFinaliser} activeOpacity={0.9} style={ps.btnNoir} accessibilityRole="button">
              <Text style={ps.btnNoirTxt} numberOfLines={1}>{t('commande.finaliserTotal', { total: totalLabel })}</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
