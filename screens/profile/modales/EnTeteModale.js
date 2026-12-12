// En-tête des fenêtres plein écran du Profil : flèche retour et titre.
// `glisser` (résultat de useGlisserPourFermer, la page applique `glisser.style`) ou
// `onGlisserFermer` : poignée en haut ; la toucher ou glisser vers le bas ferme la page
// (demande du user du 12/12/2026, même geste partout). La flèche et le titre restent inchangés.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity, Platform, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { ZoneFermer, useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import { THEME } from '../../../components/commun/theme';
import { profStyles } from '../profStyles';

function EnTeteModale({ titre, onRetour, glisser, onGlisserFermer }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const interne = useGlisserPourFermer(onGlisserFermer);
  const g = glisser || (onGlisserFermer ? interne : null);
  // Poignée sous la barre d'état (iOS : la page couvre l'écran ; Android : la Modal commence sous la barre).
  const haut = Platform.OS === 'ios' ? Math.max((insets && insets.top) || 0, 20) : 6;
  const ligne = (
    <>
      <TouchableOpacity onPress={onRetour} style={profStyles.modalBack} accessibilityRole="button"
        accessibilityLabel={t('common.back', 'Retour')}>
        <Ionicons name="arrow-back" size={20} color={THEME.ink} />
      </TouchableOpacity>
      <Text numberOfLines={1} style={profStyles.modalTitle}>{titre}</Text>
    </>
  );
  if (!g) return <View style={profStyles.modalHeader}>{ligne}</View>;
  return (
    <Animated.View style={[profStyles.modalHeader, profStyles.modalHeaderPoignee, { paddingTop: haut }, glisser ? null : interne.style]}>
      <ZoneFermer glisser={g} label={t('common.close', 'Fermer')} style={profStyles.modalPoigneeZone} />
      <View style={profStyles.modalHeaderLigne}>{ligne}</View>
    </Animated.View>
  );
}

export default memo(EnTeteModale);
