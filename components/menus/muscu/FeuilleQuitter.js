// Feuille du bas « Faire une pause ? » (croix, poignée ou retour pendant une séance avec des séries notées) :
// remplace l'ancienne alerte « Quitter la séance ? ». Avancée (exercices commencés / total), « Continuer la
// séance » (ferme la feuille), « Reprendre plus tard » (la séance reste sur l'appareil), « Abandonner la
// séance » (seul choix qui efface). Toucher le fond, la poignée ou glisser vers le bas = continuer.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { useGlisserPourFermer, ZoneFermer } from '../../ui/GlisserPourFermer';
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { A, BlackButton, MAX_FONT, k } from './kit';
import useMouvementReduit from './useMouvementReduit';

/** Exercices dont au moins une série est faite, sur le total des exercices de la séance. */
export function avanceeExercices(active) {
  const liste = active && Array.isArray(active.exercises) ? active.exercises : [];
  const fait = liste.filter((x) => (x.sets || []).some((st) => st && st.done)).length;
  return { fait, total: liste.length };
}

const DESCENTE = 420;

export default function FeuilleQuitter({ visible, t, fait, total, onContinuer, onPlusTard, onAbandonner }) {
  const insets = useSafeAreaInsets();
  const reduit = useMouvementReduit();
  const voile = useRef(new Animated.Value(0)).current;
  const monte = useRef(new Animated.Value(DESCENTE)).current;
  const glisser = useGlisserPourFermer(onContinuer);

  // Apparition : la feuille glisse depuis le bas pendant que le fond s'assombrit (immédiat si animations réduites).
  useEffect(() => {
    if (!visible) {
      voile.setValue(0);
      monte.setValue(DESCENTE);
      return;
    }
    if (reduit) {
      voile.setValue(1);
      monte.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(voile, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(monte, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [visible, reduit, voile, monte]);

  const part = total > 0 ? Math.min(1, Math.max(0, fait / total)) : 0;
  const fermer = t('common.close');

  return (
    <Modal visible={!!visible} transparent animationType="none" statusBarTranslucent onRequestClose={onContinuer}>
      <View style={s.racine}>
        <Animated.View style={[StyleSheet.absoluteFill, s.voile, { opacity: voile }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onContinuer} accessibilityRole="button" accessibilityLabel={fermer} />
        </Animated.View>
        <Animated.View
          style={[
            k.sheet,
            { paddingBottom: Math.max(16, insets.bottom + 8) },
            { transform: [{ translateY: monte }] },
          ]}
        >
          <Animated.View style={glisser.style}>
            <ZoneFermer glisser={glisser} label={fermer} poigneeStyle={k.handle} style={k.zoneFermer} />
            <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={s.titre}>
              {t('muscu.wk_pause_title', 'Faire une pause ?')}
            </TexteEquilibre>
            <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={s.sous}>
              {t('muscu.wk_pause_sub', { count: fait, fait, total })}
            </TexteEquilibre>
            <View
              style={s.barre}
              accessible
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: total, now: fait }}
            >
              <View style={[s.remplie, { width: `${Math.round(part * 100)}%` }]} />
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT} style={s.garde}>
              {t('muscu.wk_pause_kept', 'Vos séries notées sont gardées')}
            </Text>
            <BlackButton
              label={t('muscu.wk_pause_continue', 'Continuer la séance')}
              icon="play"
              onPress={onContinuer}
              style={s.continuer}
            />
            <Pressable
              onPress={onPlusTard}
              accessibilityRole="button"
              accessibilityLabel={t('muscu.wk_quit_later', 'Reprendre plus tard')}
              style={({ pressed }) => [s.plusTard, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="bookmark-outline" size={18} color={A.ink} style={{ marginRight: ESPACE.s }} />
              <Text maxFontSizeMultiplier={MAX_FONT} style={s.plusTardTxt} numberOfLines={1}>
                {t('muscu.wk_quit_later', 'Reprendre plus tard')}
              </Text>
            </Pressable>
            <Pressable
              onPress={onAbandonner}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('muscu.wk_discard', 'Abandonner la séance')}
              style={s.abandon}
            >
              <Text maxFontSizeMultiplier={MAX_FONT} style={s.abandonTxt}>
                {t('muscu.wk_discard', 'Abandonner la séance')}
              </Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = creerStyles(() => ({
  racine: { flex: 1, justifyContent: 'flex-end' },
  voile: { backgroundColor: MARCHE.voile },
  titre: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: A.ink, textAlign: 'center', marginTop: ESPACE.s },
  sous: { fontSize: 15, lineHeight: 21, color: A.muted, textAlign: 'center', marginTop: ESPACE.xs },
  barre: { height: 8, borderRadius: 4, backgroundColor: A.rest, overflow: 'hidden', marginTop: ESPACE.l },
  remplie: { height: '100%', borderRadius: 4, backgroundColor: MARCHE.accent },
  garde: { fontSize: 13, color: A.muted, textAlign: 'center', marginTop: ESPACE.s },
  continuer: { marginTop: ESPACE.l, backgroundColor: MARCHE.accent },
  plusTard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: A.rest,
    marginTop: ESPACE.s,
    paddingHorizontal: ESPACE.l,
  },
  plusTardTxt: { ...TYPO.bouton, color: A.ink },
  abandon: { alignSelf: 'center', paddingVertical: ESPACE.m, marginTop: ESPACE.xs },
  abandonTxt: { ...TYPO.boutonPetit, color: MARCHE.danger, textAlign: 'center' },
}));
