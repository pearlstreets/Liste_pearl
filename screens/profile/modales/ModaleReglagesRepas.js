// Profil > Réglages des repas et du sport : les Réglages des menus (même écran que
// Menus > Réglages des menus : foyer, rappels, proches, compte, zone dangereuse),
// ouverts ici en page plein écran, avec les données partagées des Menus (AvecMenus :
// un seul fournisseur pour Menus, Muscu et cette page, rien lu ni écrit en double).
// Menus pas encore configurés (présentation à faire) : onPasPret, le Profil ouvre
// l'onglet Menus où la présentation se fait.
import React from 'react';
import { View, Text, ActivityIndicator, Animated, Platform, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { THEME } from '../../../components/commun/theme';
import { AvecMenus } from '../../../components/menus/MenusPartage';
import { useMenus } from '../../../components/menus/MenusContext';
import SettingsScreen from '../../../components/menus/SettingsScreen';
import { ZoneFermer, useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import { profStyles } from '../profStyles';

function Contenu({ onClose, onPasPret }) {
  const { t } = useTranslation();
  const m = useMenus() || {};
  const pasPret = !!m.ready && !m.onboarded;
  React.useEffect(() => {
    if (pasPret && typeof onPasPret === 'function') onPasPret();
  }, [pasPret, onPasPret]);
  if (m.loadError) {
    return (
      <View style={profStyles.reglagesRepasCentre}>
        <Text style={profStyles.reglagesRepasTexte}>{t('profile.lienErreur', "Impossible d'ouvrir cette page. Réessayez.")}</Text>
        <TouchableOpacity activeOpacity={0.85} onPress={onClose} style={[profStyles.primaryBtn, profStyles.boutonPlein, { marginTop: 16, alignSelf: 'stretch' }]} accessibilityRole="button">
          <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt, { marginLeft: 0 }]}>{t('profile.close', 'Fermer')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (!m.ready || !m.onboarded) {
    return (
      <View style={profStyles.reglagesRepasCentre}>
        <ActivityIndicator color={THEME.muted} />
      </View>
    );
  }
  return <SettingsScreen onClose={onClose} />;
}

export default function ModaleReglagesRepas({ visible, onClose, onDismiss, onPasPret }) {
  const { t } = useTranslation();
  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (même geste partout).
  const glisser = useGlisserPourFermer(onClose);
  const zones = useSafeAreaInsets();
  const haut = Math.max((zones && zones.top) || 0, Platform.OS === 'ios' ? 20 : 6);
  return (
    <Modal figer onRequestClose={onClose} onDismiss={onDismiss} visible={visible} animationType="slide">
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <View style={[profStyles.modalScreen, { paddingTop: haut, paddingBottom: (zones && zones.bottom) || 0 }]}>
          <ZoneFermer glisser={glisser} label={t('common.close', 'Fermer')} style={profStyles.modalPoigneeZone} />
          {visible ? (
            <AvecMenus>
              <Contenu onClose={onClose} onPasPret={onPasPret} />
            </AvecMenus>
          ) : null}
        </View>
      </Animated.View>
    </Modal>
  );
}
