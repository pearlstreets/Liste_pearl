// Accueil Muscu : titre de section (12/700 en capitales, interlettrage 1) avec compteur facultatif à l'autre bout,
// 24 au-dessus, 8 en dessous. Rend ses enfants sous le titre.
import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { A, MAX_FONT, useRangeeSens } from './kit';
import { creerStyles } from '../../ui/apparence';

export default memo(function SectionAccueil({ titre, compteur, children, premier, titreNoir }) {
  const rangee = useRangeeSens();
  return (
    <View>
      <View style={[s.tete, rangee, premier && { marginTop: 0 }]}>
        <Text
          style={[s.titre, titreNoir && s.titreNoir]}
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_FONT}
          accessibilityRole="header"
        >
          {titre}
        </Text>
        {compteur ? (
          <Text style={s.compteur} maxFontSizeMultiplier={MAX_FONT}>
            {compteur}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
});

const s = creerStyles(() => ({
  tete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 8,
  },
  titre: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: A.muted,
  },
  titreNoir: { color: A.ink },
  compteur: { fontSize: 12, fontWeight: '700', color: A.muted, fontVariant: ['tabular-nums'] },
}));
