// Petit lien de partage discret : icône et mot, ouvre la feuille de partage du système.
import React, { memo, useCallback } from 'react';
import { Text, TouchableOpacity, Share } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, TYPO } from './theme';
import { creerStyles } from '../ui/apparence';

export default memo(function ShareLink({ label, message, style }) {
  const go = useCallback(async () => {
    try {
      await Share.share({ message });
    } catch {}
  }, [message]);
  return (
    <TouchableOpacity
      onPress={go}
      style={[s.row, style]}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <Ionicons name="share-outline" size={16} color={T.brandDark} />
      <Text style={s.txt} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
});

const s = creerStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 8 },
  txt: { ...TYPO.boutonPetit, color: T.brandDark },
}));
