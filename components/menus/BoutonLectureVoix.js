// Bouton « Lire à voix haute » du mode cuisine (fond sombre fixe, comme tout le mode cuisine).
import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../ui/IoniconsSens';
import { MARCHE, TAILLES, RAYON, TYPO } from '../ui/marche';

const CREME = '#F5F6F0';
const CONTOUR = '#42464C';

export default function BoutonLectureVoix({ voix, style }) {
  const { t } = useTranslation();
  if (!voix || !voix.dispo) return null;
  const label = voix.actif ? t('natif.voixArreter') : t('natif.voixLire');
  return (
    <TouchableOpacity
      onPress={voix.basculer}
      activeOpacity={0.85}
      style={[st.btn, voix.actif && st.btnOn, style]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!voix.actif }}
    >
      <Ionicons
        name={voix.actif ? 'stop-circle-outline' : 'volume-high-outline'}
        size={18}
        color={voix.actif ? MARCHE.surAccent : CREME}
      />
      <Text style={[st.txt, voix.actif && { color: MARCHE.surAccent }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const st = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    height: TAILLES.boutonPetit,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: CONTOUR,
    backgroundColor: 'transparent',
  },
  btnOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  txt: { ...TYPO.boutonPetit, color: CREME, marginLeft: 8 },
});
