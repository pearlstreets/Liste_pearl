// Ligne d'un résultat de la recherche globale : vignette (photo ou icône), titre, détail, action à droite.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import ImageCache from '../ui/ImageCache';
import { Ionicons } from '@expo/vector-icons';
import { MARCHE, TYPO, RAYON, ESPACE, TAILLES } from '../ui/marche';
import { creerStyles } from '../ui/apparence';

const photoValide = (uri) =>
  typeof uri === 'string' && (/^https?:\/\//i.test(uri) || uri.startsWith('data:'));

function LigneResultat({
  icone,
  image,
  titre,
  detail,
  onPress,
  action,
  accessibilityLabel,
  dernier,
}) {
  return (
    <View style={[s.ligne, dernier && s.sansFilet]}>
      <TouchableOpacity
        onPress={onPress}
        style={s.zone}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || titre}
      >
        {photoValide(image) ? (
          <ImageCache source={{ uri: image }} style={s.vignette} resizeMode="cover" />
        ) : (
          <View style={s.vignette}>
            <Ionicons name={icone || 'search-outline'} size={20} color={MARCHE.ink} />
          </View>
        )}
        <View style={s.textes}>
          <Text style={s.titre} numberOfLines={1}>
            {titre}
          </Text>
          {detail ? (
            <Text style={s.detail} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
      {action || (
        <View style={s.chevron} pointerEvents="none">
          <Ionicons name="chevron-forward" size={18} color={MARCHE.muted} />
        </View>
      )}
    </View>
  );
}

export default memo(LigneResultat);

/** Bouton rond d'action (ajout) : 44 pt, plein, ou coché une fois fait. */
export const BoutonAction = memo(function BoutonAction({ fait, onPress, accessibilityLabel }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[s.action, fait ? s.actionFait : s.actionPlein]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!fait }}
    >
      <Ionicons
        name={fait ? 'checkmark' : 'add'}
        size={22}
        color={fait ? MARCHE.ink : MARCHE.surAccent}
      />
    </TouchableOpacity>
  );
});

const s = creerStyles(() => ({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    borderBottomWidth: 1,
    borderBottomColor: MARCHE.border,
  },
  sansFilet: { borderBottomWidth: 0 },
  zone: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: ESPACE.m,
    paddingStart: ESPACE.l,
  },
  vignette: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: RAYON.petit,
    backgroundColor: MARCHE.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: ESPACE.m,
    overflow: 'hidden',
  },
  textes: { flex: 1, minWidth: 0 },
  titre: { ...TYPO.corpsGras, color: MARCHE.ink },
  detail: { ...TYPO.detail, color: MARCHE.muted, marginTop: 2 },
  chevron: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: ESPACE.xs,
  },
  action: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: ESPACE.m,
    flexShrink: 0,
  },
  actionPlein: { backgroundColor: MARCHE.noir },
  actionFait: { backgroundColor: MARCHE.subtle, borderWidth: 1, borderColor: MARCHE.border },
}));
