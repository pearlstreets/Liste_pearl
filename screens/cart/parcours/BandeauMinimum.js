// « Plus que X € pour atteindre le minimum de commande de Y € » sous une
// boutique du panier, avec une jauge. Rien quand la boutique n'a pas de
// minimum ou qu'il est atteint.
import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { ps } from './styles';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

export default function BandeauMinimum({ etat, boutique, fmtPrice, t }) {
  if (!etat || etat.atteint) return null;
  const part = Math.max(0, Math.min(1, (etat.minimum - etat.manque) / etat.minimum));
  return (
    <View style={ps.bandeau} accessibilityRole="text">
      <Ionicons name="information-circle" size={18} color={MARCHE.terraDark} />
      <View style={{ flex: 1 }}>
        <TexteEquilibre style={ps.bandeauTxt}>
          {boutique
            ? t('commande.minimumManqueBoutique', { manque: fmtPrice(etat.manque), minimum: fmtPrice(etat.minimum), boutique })
            : t('commande.minimumManque', { manque: fmtPrice(etat.manque), minimum: fmtPrice(etat.minimum) })}
        </TexteEquilibre>
        <View style={[ps.jauge, { marginLeft: 8 }]}>
          <View style={[ps.jaugePleine, { width: `${Math.round(part * 100)}%` }]} />
        </View>
      </View>
    </View>
  );
}
