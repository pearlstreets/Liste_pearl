// Carte « Bon retour » (reprise après une absence) en haut de l'accueil Muscu et de Ma semaine : titre, phrase,
// ce qui est gardé (série, record), puis les actions empilées (lisibles à 320 px et de droite à gauche).
import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { Carte, PrimaryButton, GhostButton } from './ui';
import { T } from './theme';
import { MARCHE, ESPACE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';

const MAX_FONT = 1.3;

function CarteReprise({ titre, texte, garde, principal, onPrincipal, secondaire, onSecondaire, occupe, style }) {
  return (
    <Carte compact style={[s.carte, style]}>
      <View style={s.tete}>
        <Ionicons name="sunny-outline" size={20} color={MARCHE.accent} style={s.icone} />
        <Text style={s.titre} maxFontSizeMultiplier={MAX_FONT} accessibilityRole="header">
          {titre}
        </Text>
      </View>
      {texte ? (
        <Text style={s.texte} maxFontSizeMultiplier={MAX_FONT}>
          {texte}
        </Text>
      ) : null}
      {garde ? (
        <Text style={s.garde} maxFontSizeMultiplier={MAX_FONT}>
          {garde}
        </Text>
      ) : null}
      {principal ? (
        <PrimaryButton
          label={principal}
          lignes={2}
          onPress={onPrincipal}
          loading={!!occupe}
          style={s.bouton}
        />
      ) : null}
      {secondaire ? (
        <View style={s.second}>
          <GhostButton label={secondaire} onPress={onSecondaire} />
        </View>
      ) : null}
    </Carte>
  );
}

export default memo(CarteReprise);

const s = creerStyles(() => ({
  // Carte compacte (remplissage 12) ; écart de 12 sous la carte (le héros Muscu suit directement).
  carte: { marginBottom: ESPACE.m },
  tete: { flexDirection: 'row', alignItems: 'center' },
  icone: { marginEnd: ESPACE.s },
  titre: { flex: 1, minWidth: 0, fontSize: 17, lineHeight: 22, fontWeight: '800', color: T.ink, textAlign: 'auto' },
  texte: { marginTop: ESPACE.xs, fontSize: 15, lineHeight: 21, color: T.ink, textAlign: 'auto' },
  garde: { marginTop: ESPACE.xs, fontSize: 13, lineHeight: 18, color: T.muted, textAlign: 'auto' },
  // Bouton dans une carte : 48 de haut (zone tactile >= 44), la barre basse garde 52 ; libellé sur 2 lignes
  // au besoin (« Reprendre à partir d'aujourd'hui » à 320 px), la hauteur ne grandit qu'avec un texte agrandi.
  bouton: {
    marginTop: ESPACE.s,
    height: 'auto',
    minHeight: 48,
    paddingVertical: 4,
    alignSelf: 'stretch',
  },
  second: { alignItems: 'center' },
}));
