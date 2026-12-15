// Gros compteur de la série lancée (« 3 / 6 ») avec son anneau de progression, posé PAR-DESSUS l'animation
// de l'écran de séance portrait (ou seul quand l'exercice n'a pas d'animation). Ne capte aucun toucher.
import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { A, MARCHE, RingTimer } from './kit';
import { creerStyles } from '../../ui/apparence';

const TAILLE = 132;

export default memo(function CompteurSerie({ n, total, paused, label, overlay = true }) {
  const p = total > 0 ? Math.min(1, n / total) : 0;
  return (
    <View
      pointerEvents="none"
      style={overlay ? s.overlay : s.seul}
      accessible
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
    >
      <View style={[s.rond, paused && { opacity: 0.6 }]}>
        <RingTimer
          progress={p}
          size={TAILLE}
          thickness={9}
          color={MARCHE.accent}
          trackColor={A.line}
        >
          <View style={s.centre}>
            <Text style={s.chiffres} numberOfLines={1} maxFontSizeMultiplier={1.1} adjustsFontSizeToFit>
              {`${n} / ${total}`}
            </Text>
          </View>
        </RingTimer>
      </View>
    </View>
  );
});

const s = creerStyles(() => ({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seul: { alignItems: 'center', marginBottom: 12 },
  rond: { width: TAILLE, height: TAILLE, borderRadius: TAILLE / 2, backgroundColor: A.card },
  centre: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  chiffres: {
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -1,
    color: A.ink,
    fontVariant: ['tabular-nums'],
  },
}));
