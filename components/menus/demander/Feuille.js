// Feuille du bas des barres « Demander » : fond blanc, coins arrondis, jamais sous la barre système (Android).
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  View,
  Text,
  Modal,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  Pressable,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, SERIF } from '../theme';
import useT from '../useT';
import { MARCHE, rondNav, ICONE_NAV } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from '../../ui/GlisserPourFermer';
import useKeyboardLift from '../useKeyboardLift';

// clavier : la feuille remonte au-dessus du clavier (feuilles avec champs de saisie).
// titreCentre : titre centré sur la largeur de la feuille (un vide à gauche fait le pendant de la croix).
export default function Feuille({ visible, onClose, titre, children, pied, clavier, titreCentre = false }) {
  const insets = useSafeAreaInsets();
  const t = useT();
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(onClose);
  // Android : recouvrement mesuré (0 si la fenêtre se redimensionne déjà), jamais de décalage doublé.
  const racine = useRef(null);
  const leveeClavier = useKeyboardLift(racine, !!clavier && Platform.OS === 'android');
  // Clavier ouvert : il couvre déjà la barre du bas, la feuille ne garde que sa marge intérieure.
  const [clavierOuvert, setClavierOuvert] = useState(false);
  useEffect(() => {
    if (!clavier) {
      setClavierOuvert(false);
      return undefined;
    }
    const ios = Platform.OS === 'ios';
    const ouvre = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setClavierOuvert(true)
    );
    const ferme = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setClavierOuvert(false)
    );
    return () => {
      ouvre.remove();
      ferme.remove();
    };
  }, [clavier]);
  const feuille = (
    <Animated.View
      style={[
        s.sheet,
        { paddingBottom: clavierOuvert ? 16 : Math.max(16, insets.bottom + 8) },
        clavier && { maxHeight: undefined, flexShrink: 1 },
        glisser.style,
      ]}
    >
      <ZoneFermer glisser={glisser} label={t('common.close')} poigneeStyle={s.grab} style={s.zoneFermer} />
      <View style={s.head}>
        {/* Le titre prend toute la place restante : la croix reste collée au bord droit, même quand le titre
            équilibré est plus étroit que la ligne. */}
        {titreCentre ? <View style={s.pendant} /> : null}
        <View style={[s.titreZone, titreCentre && s.titreZoneCentre]}>
          <TexteEquilibre style={[s.titre, titreCentre && s.titreCentre]} numberOfLines={titreCentre ? 3 : 2} maxFontSizeMultiplier={1.3}>
            {titre}
          </TexteEquilibre>
        </View>
        <TouchableOpacity
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={[s.fermer, rondNav()]}
        >
          <Ionicons name="close" size={ICONE_NAV} color={MARCHE.ink} />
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
    </Animated.View>
  );
  return (
    <Modal
      visible={!!visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View ref={racine} style={[s.wrap, { paddingTop: insets.top + 8, paddingBottom: leveeClavier }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        {clavier ? (
          <KeyboardAvoidingView
            sansEchelle
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={s.clavier}
          >
            {feuille}
          </KeyboardAvoidingView>
        ) : (
          feuille
        )}
      </View>
    </Modal>
  );
}

const s = creerStyles(() => ({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: MARCHE.voile },
  sheet: {
    backgroundColor: T.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
    maxHeight: '90%',
  },
  grab: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.border,
    marginBottom: 8,
  },
  zoneFermer: { marginTop: -8, marginBottom: -8, marginHorizontal: -20 },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  titreZone: { flex: 1, marginRight: 12 },
  titreZoneCentre: { marginLeft: 4, marginRight: 4 },
  titreCentre: { textAlign: 'center' },
  pendant: { width: 44, height: 44, flexShrink: 0 },
  titre: {
    fontSize: 20,
    fontWeight: '800',
    fontStyle: 'italic',
    letterSpacing: -0.2,
    lineHeight: 28,
    color: T.ink,
  },
  fermer: {
    alignSelf: 'flex-start',
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  clavier: { maxHeight: '90%' },
}));
