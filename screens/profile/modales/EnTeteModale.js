// En-tête des fenêtres plein écran du Profil : flèche retour et titre.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { THEME } from '../../../components/commun/theme';
import { profStyles } from '../profStyles';

function EnTeteModale({ titre, onRetour }) {
  const { t } = useTranslation();
  return (
    <View style={profStyles.modalHeader}>
      <TouchableOpacity onPress={onRetour} style={profStyles.modalBack} accessibilityRole="button"
        accessibilityLabel={t('common.back', 'Retour')}>
        <Ionicons name="arrow-back" size={20} color={THEME.ink} />
      </TouchableOpacity>
      <Text numberOfLines={1} style={profStyles.modalTitle}>{titre}</Text>
    </View>
  );
}

export default memo(EnTeteModale);
