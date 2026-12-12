// Petit bouton en pilule des lignes de résultats : noir (action) ou blanc contouré (secondaire).
import React, { memo } from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, TAILLES } from '../theme';

const Bouton = memo(function Bouton({ label, onPress, icon, blanc, disabled, style }) {
  const fg = blanc ? T.ink : '#fff';
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[s.btn, blanc ? s.blanc : s.noir, disabled && { opacity: 0.5 }, style]}
    >
      {icon ? <Ionicons name={icon} size={16} color={fg} style={{ marginRight: 6 }} /> : null}
      <Text style={[s.txt, { color: fg }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </TouchableOpacity>
  );
});

export default Bouton;

const s = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TAILLES.boutonPetit,
    borderRadius: TAILLES.boutonPetit / 2,
    paddingHorizontal: 14,
    flexShrink: 1,
  },
  noir: { backgroundColor: T.noir },
  blanc: { backgroundColor: T.card, borderWidth: 1, borderColor: T.borderInput },
  txt: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
});
