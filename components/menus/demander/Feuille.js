// Feuille du bas des barres « Demander » : fond blanc, coins arrondis, jamais sous la barre système (Android).
import React from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, SERIF } from '../theme';
import useT from '../useT';

export default function Feuille({ visible, onClose, titre, children, pied }) {
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <Modal
      visible={!!visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[s.wrap, { paddingTop: insets.top + 8 }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        <View style={[s.sheet, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
          <View style={s.grab} />
          <View style={s.head}>
            <Text style={s.titre} numberOfLines={2} maxFontSizeMultiplier={1.3}>
              {titre}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={s.fermer}
            >
              <Ionicons name="close" size={18} color={T.ink} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={s.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {pied || null}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 8,
    maxHeight: '90%',
  },
  grab: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.border,
    marginBottom: 10,
  },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  titre: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: T.ink,
    fontFamily: SERIF,
    marginRight: 10,
  },
  fermer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
});
