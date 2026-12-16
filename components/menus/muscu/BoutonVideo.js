// Bouton de départ de la séance, en bas à gauche de l'animation (portrait et plein écran, demande du 16/12),
// symétrique du bouton son en bas à droite : ▶ « Commencer » avant le départ, puis ⏸ « Pause » et ▶ « Reprendre ».
// Une fois « Commencer » touché, la séance s'enchaîne seule (lib/menus/muscuSerieAuto.js). Même rond blanc
// ombré que BoutonSon, allongé par un court libellé quand la place le permet (compact : icône seule) ; zone
// de toucher d'au moins 44 points. etat : 'commencer' | 'pause' | 'reprendre' (boutonVideo).
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A } from './kit';
import { TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

const CLE = {
  commencer: 'muscu.av_today_start',
  pause: 'muscu.av_wk_p_pause',
  reprendre: 'muscu.av_wk_p_resume',
};

export default function BoutonVideo({ t, etat, onPress, size = 36, compact = false, maxWidth, style }) {
  const label = t(CLE[etat] || CLE.commencer);
  const marge = Math.max(4, Math.ceil((44 - size) / 2));
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: marge, bottom: marge, left: marge, right: marge }}
      style={[
        s.rond,
        { height: size, minWidth: size, borderRadius: size / 2, paddingHorizontal: compact ? 0 : 12 },
        maxWidth ? { maxWidth } : null,
        style,
      ]}
    >
      <Ionicons name={etat === 'pause' ? 'pause' : 'play'} size={Math.round(size * 0.5)} color={A.ink} />
      {compact ? null : (
        <Text style={s.txt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const s = creerStyles(() => ({
  rond: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: A.card,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  txt: { ...TYPO.boutonPetit, color: A.ink, marginLeft: 6, flexShrink: 1 },
}));
