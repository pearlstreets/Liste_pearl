// TEMPORAIRE : remplacé à la fusion par la vraie recherche globale (codée en parallèle).
// Contrat : export default function RechercheGlobale({ visible, onClose }), navigation par useNavigation().
import React from 'react';
import { Modal, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from './ui/IoniconsSens';
import { MARCHE, TAILLES } from './ui/marche';

export default function RechercheGlobale({ visible, onClose }) {
  const { t } = useTranslation();
  return (
    <Modal visible={!!visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: MARCHE.bg }}>
        <View style={{ alignItems: 'flex-end', paddingHorizontal: TAILLES.marge }}>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            style={{
              width: TAILLES.icone,
              height: TAILLES.icone,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={24} color={MARCHE.ink} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
