// Bouton de départ de la séance, dans le coin bas-gauche de l'image de l'animation (portrait et plein écran,
// demande du 16/12), symétrique du bouton son dans le coin bas-droit : petit rond icône seule, ▶ « Commencer »
// avant le départ, puis ⏸ « Pause » et ▶ « Reprendre » (libellés lus par VoiceOver). Une fois « Commencer »
// touché, la séance s'enchaîne seule (lib/menus/muscuSerieAuto.js). libelle : court texte « Commencer » à côté du
// rond, seulement avant le premier départ et quand l'appelant a la place sans couvrir le personnage.
// etat : 'commencer' | 'pause' | 'reprendre' (boutonVideo). RondVideo : le rond partagé avec BoutonSon.
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

// Même rond pour la vidéo et le son : blanc légèrement transparent, icône sombre (lisible sur l'image claire,
// thème sombre compris), 40 points, zone de toucher de 44 points au moins.
export const TAILLE_ROND = 40;
const FOND_ROND = 'rgba(255,255,255,0.86)';
const ICONE_ROND = '#16181A';

export function RondVideo({ icone, label, onPress, size = TAILLE_ROND, style }) {
  const marge = Math.max(4, Math.ceil((44 - size) / 2));
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: marge, bottom: marge, left: marge, right: marge }}
      style={[s.rond, { width: size, height: size, borderRadius: size / 2 }, style]}
    >
      <Ionicons name={icone} size={Math.round(size * 0.5)} color={ICONE_ROND} />
    </TouchableOpacity>
  );
}

export const CLE = {
  commencer: 'muscu.av_today_start',
  pause: 'muscu.av_wk_p_pause',
  reprendre: 'muscu.av_wk_p_resume',
};

export default function BoutonVideo({ t, etat, onPress, size = TAILLE_ROND, libelle = false, style }) {
  const label = t(CLE[etat] || CLE.commencer);
  const icone = etat === 'pause' ? 'pause' : 'play';
  if (!(libelle && etat === 'commencer')) {
    return <RondVideo icone={icone} label={label} onPress={onPress} size={size} style={style} />;
  }
  return (
    <View style={[s.ligne, style]}>
      <RondVideo icone={icone} label={label} onPress={onPress} size={size} />
      <Text style={s.txt} numberOfLines={1} maxFontSizeMultiplier={1.2} onPress={onPress} accessible={false}>
        {label}
      </Text>
    </View>
  );
}

const s = creerStyles(() => ({
  rond: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: FOND_ROND,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  ligne: { flexDirection: 'row', alignItems: 'center' },
  txt: { ...TYPO.boutonPetit, color: ICONE_ROND, marginLeft: 6, flexShrink: 1 },
}));
