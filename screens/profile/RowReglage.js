// Ligne d'un groupe du Profil : icône dans un rond (`ton` sombre : rond
// '#14211A' + icône vert fluo, groupe Mes achats ; clair : rond gris clair),
// libellé, valeur ou aide, pastille facultative, chevron. Mémoïsée : un rendu du Profil ne redessine que les
// lignes dont les props changent.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { MARCHE } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { profStyles } from './profStyles';

function RowReglage({
  icone,
  libelle,
  valeur,
  valeurEquilibree = false,
  onPress,
  separateur = false,
  pastille = 0,
  chevron = 'chevron-forward',
  accessibilityRole = 'button',
  accessibilityLabel,
  ton = 'clair',
}) {
  const sombre = ton === 'sombre';
  const nb = Number(pastille) > 0 ? Number(pastille) : 0;
  const a11y = accessibilityLabel || [libelle, valeur].filter((v) => typeof v === 'string' && v).join(', ');
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[profStyles.settingRow, separateur && profStyles.settingDivider]}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={a11y}
    >
      <View style={sombre ? profStyles.rondIconeSombre : profStyles.rondIconeClair}>
        <Ionicons name={icone} size={18} color={sombre ? MARCHE.accent : THEME.ink} />
      </View>
      <View style={profStyles.settingBody}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={profStyles.settingLabel}>{libelle}</Text>
        {valeur ? (
          valeurEquilibree
            ? <TexteEquilibre style={profStyles.settingValue}>{valeur}</TexteEquilibre>
            : <Text numberOfLines={1} style={profStyles.settingValue}>{valeur}</Text>
        ) : null}
      </View>
      {nb > 0 ? (
        <View style={profStyles.pastille}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={profStyles.pastilleTxt}>{nb}</Text>
        </View>
      ) : null}
      {chevron ? <Ionicons name={chevron} size={16} color={THEME.faint} /> : null}
    </TouchableOpacity>
  );
}

export default memo(RowReglage);
