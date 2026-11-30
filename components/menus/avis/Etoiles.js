// Cinq étoiles : en lecture (moyenne, demi-étoiles) ou à choisir (feuille de rédaction).
import React, { memo } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { etoiles } from '../../../lib/menus/avis';

export const Etoiles = memo(function Etoiles({ moyenne, taille = 14, style }) {
  return (
    <View
      style={[{ flexDirection: 'row', alignItems: 'center' }, style]}
      importantForAccessibility="no-hide-descendants"
    >
      {etoiles(moyenne).map((nom, i) => (
        <Ionicons
          key={i}
          name={nom}
          size={taille}
          color={nom === 'star-outline' ? T.faint : T.brand}
          style={{ marginRight: 1 }}
        />
      ))}
    </View>
  );
});

export const EtoilesChoix = memo(function EtoilesChoix({ note, onChange, label }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center' }} accessibilityRole="adjustable">
      {[1, 2, 3, 4, 5].map((n) => (
        <TouchableOpacity
          key={n}
          activeOpacity={0.7}
          onPress={() => onChange(n)}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityState={{ selected: note === n }}
          accessibilityLabel={label(n)}
          style={{ paddingHorizontal: 6 }}
        >
          <Ionicons
            name={note >= n ? 'star' : 'star-outline'}
            size={36}
            color={note >= n ? T.brand : T.faint}
          />
        </TouchableOpacity>
      ))}
    </View>
  );
});
