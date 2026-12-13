// Profil > Devise : choix puis Confirmer, comme Profil > Langue (rien n'est changé avant Confirmer).
import React from 'react';
import { View, Text, TouchableOpacity, FlatList, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur } from '../../../components/ui/zonesSures';
import { useTranslation } from 'react-i18next';
import Modal from '../../../components/DeuxEcrans';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { THEME } from '../../../components/commun/theme';
import { useCurrency } from '../../../components/commun/devise';
import { CURRENCIES } from '../../../data/currencies';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';

export default function ModaleDevise({ visible, onClose, onDismiss }) {
  const { t } = useTranslation();
  const { currency, setCurrency } = useCurrency();
  const codeCourant = currency && currency.code;
  // Devise touchée, pas encore confirmée (null = celle en cours).
  const [enAttente, setEnAttente] = React.useState(null);
  const codeAffiche = enAttente || codeCourant;
  const change = !!enAttente && enAttente !== codeCourant;

  const fermer = React.useCallback(() => { setEnAttente(null); onClose(); }, [onClose]);
  const confirmer = () => {
    const found = change ? CURRENCIES.find((c) => c.code === enAttente) : null;
    try { if (found) setCurrency(found); } catch {}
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
          <EnTeteModale titre={t('profile.currency')} onRetour={fermer} glisser={glisser} />
          <FlatList
            style={{ flex: 1 }}
            data={CURRENCIES}
            keyExtractor={(c) => c.code}
            extraData={codeAffiche}
            contentContainerStyle={profStyles.modalContenu}
            showsVerticalScrollIndicator={false}
            renderItem={({ item: curr }) => {
              const isSelected = codeAffiche === curr.code;
              return (
                <TouchableOpacity activeOpacity={0.8} onPress={() => setEnAttente(curr.code)} style={[profStyles.pickerRow, isSelected && profStyles.pickerRowOn]}
                  accessibilityRole="radio" accessibilityState={{ selected: isSelected }}>
                  <Text style={profStyles.pickerFlag}>{curr.flag}</Text>
                  <View style={profStyles.pickerCorps}>
                    <Text numberOfLines={1} style={[profStyles.pickerName, isSelected && profStyles.pickerNameOn]}>{t(`currencies.${curr.code}`, curr.name)}</Text>
                    <Text numberOfLines={1} style={profStyles.pickerSub}>{curr.code}</Text>
                  </View>
                  {isSelected && <Ionicons name="checkmark-circle" size={22} color={THEME.terra} />}
                </TouchableOpacity>
              );
            }}
          />
          <View style={[profStyles.sheetFooter, { backgroundColor: THEME.bg, paddingBottom: basSur(zones, 16) }]}>
            <TouchableOpacity activeOpacity={0.85} onPress={confirmer} disabled={!change} style={[profStyles.primaryBtn, profStyles.boutonPlein, !change && profStyles.primaryBtnDisabled]}
              accessibilityRole="button" accessibilityState={{ disabled: !change }}>
              <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt, { marginLeft: 0 }]}>{t('profile.confirm')}</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
