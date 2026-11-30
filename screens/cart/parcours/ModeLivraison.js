// « Mode de livraison » : deux grands choix ronds, Livraison à domicile ou
// Retrait en magasin (même `orderMode` qu'avant), puis pour chaque boutique
// son minimum de commande et ses frais quand ils sont connus.
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { ps } from './styles';

function Choix({ actif, icone, titre, sous, onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={ps.mode}
      accessibilityRole="radio" accessibilityState={{ selected: actif }} accessibilityLabel={titre}>
      <View>
        <View style={[ps.modeRond, actif && ps.modeRondOn]}>
          <Ionicons name={icone} size={34} color={actif ? MARCHE.blanc : THEME.ink} />
        </View>
        {actif ? (
          <View style={ps.modeCoche}><Ionicons name="checkmark" size={14} color={MARCHE.blanc} /></View>
        ) : null}
      </View>
      <Text style={ps.modeTxt}>{titre}</Text>
      {sous ? <Text style={ps.modeSub}>{sous}</Text> : null}
    </TouchableOpacity>
  );
}

// boutiques = [{ cle, nom, minimum, preparationRetrait }]
export default function ModeLivraison({ mode, onMode, boutiques, fraisLivraison, delaiMinutes, fmtPrice, t }) {
  const sousLivraison = [
    fraisLivraison != null ? fmtPrice(fraisLivraison) : '',
    delaiMinutes ? t('commande.environMinutes', { n: delaiMinutes }) : '',
  ].filter(Boolean).join(' · ');
  return (
    <View style={ps.section}>
      <Text style={ps.sectionTitre}>{t('commande.modeLivraison')}</Text>
      <View style={[ps.modes, { marginTop: 14 }]}>
        <Choix actif={mode === 'delivery'} icone="home-outline" titre={t('commande.livraisonDomicile')} sous={sousLivraison} onPress={() => onMode('delivery')} />
        <Choix actif={mode === 'collect'} icone="storefront-outline" titre={t('commande.retraitMagasin')} sous={t('cart.free')} onPress={() => onMode('collect')} />
      </View>
      {(boutiques || []).length ? (
        <View style={{ marginTop: 14 }}>
          {boutiques.map((b) => {
            const infos = [
              b.minimum ? t('commande.minimumCourt', { montant: fmtPrice(b.minimum) }) : '',
              mode === 'collect' && b.preparationRetrait ? t('commande.pretEnMinutes', { n: b.preparationRetrait }) : '',
            ].filter(Boolean).join(' · ');
            return (
              <View key={b.cle} style={ps.boutiqueLigne}>
                <Ionicons name="storefront" size={14} color={THEME.muted} style={{ marginRight: 8 }} />
                <Text style={ps.boutiqueNom} numberOfLines={1}>{b.nom}</Text>
                <Text style={ps.boutiqueInfo} numberOfLines={1}>{infos || t('commande.sansMinimum')}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
