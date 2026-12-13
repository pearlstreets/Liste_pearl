// Profil > Devise : un toucher choisit la devise et ferme la fenêtre.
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

  const choisir = (code) => {
    const found = CURRENCIES.find((c) => c.code === code);
    try { if (found) setCurrency(found); } catch {}
    onClose();
  };

  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(onClose);
  // Bas de liste au-dessus de la barre d'accueil / barre Android (zones lues dans la Modal).
  const zones = useSafeAreaInsets();

  return (
    <Modal onRequestClose={onClose} onDismiss={onDismiss} visible={visible} animationType="slide">
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre={t('profile.currency')} onRetour={onClose} glisser={glisser} />
          <FlatList
            data={CURRENCIES}
            keyExtractor={(c) => c.code}
            contentContainerStyle={[profStyles.modalContenu, { paddingBottom: 24 + basSur(zones, 0) }]}
            showsVerticalScrollIndicator={false}
            renderItem={({ item: curr }) => {
              const isSelected = codeCourant === curr.code;
              return (
                <TouchableOpacity activeOpacity={0.8} onPress={() => choisir(curr.code)} style={[profStyles.pickerRow, isSelected && profStyles.pickerRowOn]}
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
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
