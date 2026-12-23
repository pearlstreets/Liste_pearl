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
import { ZoneFermer, useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import { profStyles } from '../profStyles';

// Moteur des Menus et écran des réglages chargés à la première ouverture de la page,
// pas avec le Profil : Contenu n'est monté qu'ouvert, sous AvecMenus.
const contexteMenus = () => require('../../../components/menus/MenusContext');
function SettingsScreen(props) {
  const Ecran = require('../../../components/menus/SettingsScreen').default;
  return <Ecran {...props} />;
}

function Contenu({ onClose, onPasPret }) {
  const { t } = useTranslation();
  const m = contexteMenus().useMenus() || {};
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

function ModaleReglagesRepas({ visible, onClose, onDismiss, onPasPret }) {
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

export default React.memo(ModaleReglagesRepas);
