// Profil > Langue : choix puis Confirmer (l'app se recharge et rouvre le Profil).
// Liste partagée avec la page de connexion (components/commun/SelecteurLangue).
import React from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur } from '../../../components/ui/zonesSures';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { THEME } from '../../../components/commun/theme';
import SelecteurLangue, { estLangueCourante } from '../../../components/commun/SelecteurLangue';
import { definirOngletApresRechargement } from '../../../i18n';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';

export default function ModaleLangue({ visible, onClose, onDismiss }) {
  const { t, i18n } = useTranslation();
  const [enAttente, setEnAttente] = React.useState(null);
  const courante = (i18n && i18n.language) || 'fr';

  const fermer = React.useCallback(() => { setEnAttente(null); onClose(); }, [onClose]);
  const estChoisie = React.useCallback(
    (code) => enAttente === code || (!enAttente && estLangueCourante(courante, code, true)),
    [enAttente, courante]
  );

  const confirmer = async () => {
    const lang = enAttente || courante;
    try {
      definirOngletApresRechargement('profile');
      i18n.changeLanguage(lang);
      await AsyncStorage.setItem('APP_LANGUAGE', lang);
    } catch {}
    setEnAttente(null);
    onClose();
  };

  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(fermer);
  // Bouton Confirmer au-dessus de la barre d'accueil / barre Android, une seule fois.
  const zones = useSafeAreaInsets();

  return (
    <Modal onRequestClose={fermer} onDismiss={onDismiss} visible={visible} animationType="slide" onShow={() => setEnAttente(null)}>
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre={t('profile.language')} onRetour={fermer} glisser={glisser} />
          <SelecteurLangue
            style={{ flex: 1 }}
            estChoisie={estChoisie}
            onChoisir={setEnAttente}
            styles={{ row: profStyles.pickerRow, rowOn: profStyles.pickerRowOn, flag: profStyles.pickerFlag, label: profStyles.pickerName, labelOn: profStyles.pickerNameOn }}
            couleurCoche={THEME.terra}
            contentContainerStyle={profStyles.modalContenu}
          />
          <SafeAreaView style={{ backgroundColor: THEME.bg }} edges={[]}>
            <View style={[profStyles.sheetFooter, { paddingBottom: basSur(zones, 16) }]}>
              <TouchableOpacity activeOpacity={0.85} onPress={confirmer} style={[profStyles.primaryBtn, profStyles.boutonPlein, !enAttente && profStyles.primaryBtnDisabled]}
                accessibilityRole="button" accessibilityState={{ disabled: !enAttente }}>
                <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt, { marginLeft: 0 }]}>{t('profile.confirm')}</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
