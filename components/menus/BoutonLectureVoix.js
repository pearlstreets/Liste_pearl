// Bouton « Lire à voix haute » du mode cuisine (couleurs du thème). compact : l'icône seule, 44 pt.
import React from 'react';
import { TouchableOpacity, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../ui/IoniconsSens';
import { MARCHE, TAILLES, RAYON, TYPO } from '../ui/marche';
import { creerStyles } from '../ui/apparence';

export default function BoutonLectureVoix({ voix, style, compact }) {
  const { t } = useTranslation();
  if (!voix || !voix.dispo) return null;
  const label = voix.actif ? t('natif.voixArreter') : t('natif.voixLire');
  return (
    <TouchableOpacity
      onPress={voix.basculer}
      activeOpacity={0.85}
      style={[st.btn, compact && st.rond, voix.actif && st.btnOn, style]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!voix.actif }}
    >
      <Ionicons
        name={voix.actif ? 'stop-circle-outline' : 'volume-high-outline'}
        size={18}
        color={voix.actif ? MARCHE.surAccent : MARCHE.ink}
      />
      {compact ? null : (
        <Text style={[st.txt, voix.actif && { color: MARCHE.surAccent }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const st = creerStyles(() => ({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    height: TAILLES.boutonPetit,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    backgroundColor: MARCHE.card,
  },
  rond: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  btnOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  txt: { ...TYPO.boutonPetit, color: MARCHE.ink, marginStart: 8 },
}));
