// Petit bouton en pilule des lignes de résultats : noir (action) ou blanc contouré (secondaire).
import React, { memo } from 'react';
import { Text } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, TAILLES } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { BoutonRessort } from '../../ui/anim';

const Bouton = memo(function Bouton({ label, onPress, icon, blanc, disabled, style }) {
  const fg = blanc ? T.ink : MARCHE.surAccent;
  return (
    // S'enfonce légèrement à l'appui (rien si désactivé).
    <BoutonRessort
      onPress={disabled ? undefined : onPress}
      disabled={!!disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[s.btn, blanc ? s.blanc : s.noir, disabled && { opacity: 0.5 }, style]}
    >
      {icon ? <Ionicons name={icon} size={16} color={fg} style={{ marginRight: 8 }} /> : null}
      <Text style={[s.txt, { color: fg }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </BoutonRessort>
  );
});

export default Bouton;

const s = creerStyles(() => ({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    flexShrink: 1,
  },
  noir: { backgroundColor: T.noir },
  blanc: { backgroundColor: MARCHE.second, borderWidth: 1, borderColor: T.border },
  txt: { ...TYPO.boutonPetit, flexShrink: 1 },
}));
