// Carte d'erreur du Profil : message et bouton Réessayer (à la place d'un échec silencieux).
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { THEME } from '../../../components/commun/theme';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { profStyles } from '../profStyles';

function CarteErreur({ texte, onReessayer, dansModale = false }) {
  const { t } = useTranslation();
  return (
    <View style={[profStyles.erreurCarte, dansModale && profStyles.erreurCarteDansModale]} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={20} color={THEME.danger} />
      <TexteEquilibre style={profStyles.erreurTxt}>{texte}</TexteEquilibre>
      {onReessayer ? (
        <TouchableOpacity activeOpacity={0.85} onPress={onReessayer} style={profStyles.erreurBtn} accessibilityRole="button"
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
          <Text numberOfLines={1} style={profStyles.erreurBtnTxt}>{t('common.reessayer', 'Réessayer')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default memo(CarteErreur);
