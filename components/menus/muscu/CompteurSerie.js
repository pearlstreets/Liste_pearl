// Gros compteur de la série lancée (« 3 / 6 ») en chiffres simples, SOUS l'animation de l'écran de séance
// portrait : aucun rond ni anneau par-dessus l'image (demande du 16/12). Ne capte aucun toucher.
import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { A } from './kit';
import { creerStyles } from '../../ui/apparence';

export default memo(function CompteurSerie({ n, total, paused, label }) {
  return (
    <View
      pointerEvents="none"
      style={s.seul}
      accessible
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
    >
      <Text
        style={[s.chiffres, paused && { opacity: 0.6 }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
      >
        {`${n} / ${total}`}
      </Text>
    </View>
  );
});

const s = creerStyles(() => ({
  seul: { alignSelf: 'stretch', alignItems: 'center', marginTop: 4, marginBottom: 10 },
  chiffres: {
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '800',
    letterSpacing: -1,
    color: A.ink,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
}));
