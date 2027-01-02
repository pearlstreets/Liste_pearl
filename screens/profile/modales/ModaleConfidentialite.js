// Profil > Confidentialité et mes données : mesure d'usage, export et politique, pour tous,
// même sans avoir configuré les menus (même bloc que Réglages des menus > Proches et partage).
import React from 'react';
import { ScrollView, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { basSur } from '../../../components/ui/zonesSures';
import { AvecMenus } from '../../../components/menus/MenusPartage';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';

// Chargé à l'ouverture, pas avec le Profil (moteur des Menus). `connected` faux : le partage
// avec les proches reste dans les Réglages des menus.
function Contenu() {
  const PrivacySection = require('../../../components/menus/PrivacySection').default;
  return <PrivacySection connected={false} />;
}

export default function ModaleConfidentialite({ visible, onClose, onDismiss }) {
  const { t } = useTranslation();
  const glisser = useGlisserPourFermer(onClose);
  const zones = useSafeAreaInsets();
  return (
    <Modal onRequestClose={onClose} onDismiss={onDismiss} visible={visible} animationType="slide">
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre={t('profile.confidentialite')} onRetour={onClose} glisser={glisser} />
          <ScrollView contentContainerStyle={[profStyles.modalContenu, { paddingBottom: 24 + basSur(zones, 0) }]} showsVerticalScrollIndicator={false}>
            {visible ? (
              <AvecMenus>
                <Contenu />
              </AvecMenus>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
