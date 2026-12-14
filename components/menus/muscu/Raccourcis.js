// Accueil Muscu, section RACCOURCIS : deux tuiles côte à côte de même hauteur (112 au moins), contenu aligné en haut, icône dans un rond vert fluo doux,
// titre et sous-titre. items = [{ cle, icone, titre, sous, onPress, badge }] (badge : pastille facultative, ex. Menus).
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A, MAX_FONT, useRangeeSens } from './kit';
import { creerStyles } from '../../ui/apparence';

export default memo(function Raccourcis({ items }) {
  const rangee = useRangeeSens();
  return (
    <View style={[s.rangee, rangee]}>
      {(items || []).map((it) => (
        <TouchableOpacity
          key={it.cle}
          activeOpacity={0.85}
          onPress={it.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${it.titre}. ${it.sous}`}
          style={s.tuile}
        >
          <View style={[s.haut, rangee]}>
            <View style={s.rond}>
              <Ionicons name={it.icone} size={20} color={A.ink} />
            </View>
            {it.badge ? (
              <View style={s.badge}>
                <Text style={s.badgeTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {it.badge}
                </Text>
              </View>
            ) : null}
          </View>
          <View>
            <Text style={s.titre} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
              {it.titre}
            </Text>
            <Text style={s.sous} numberOfLines={3} maxFontSizeMultiplier={MAX_FONT}>
              {it.sous}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
});

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', columnGap: 12 },
  tuile: {
    flex: 1,
    minWidth: 0,
    minHeight: 112,
    padding: 16,
    borderRadius: 20,
    backgroundColor: A.card,
    justifyContent: 'flex-start',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  rond: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(215,242,92,0.25)',
  },
  haut: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: A.ink,
  },
  badgeTxt: { fontSize: 12, fontWeight: '800', color: A.card, fontVariant: ['tabular-nums'] },
  titre: { fontSize: 15, lineHeight: 19, fontWeight: '700', color: A.ink, marginTop: 8 },
  sous: { fontSize: 12, fontWeight: '600', color: A.muted, marginTop: 2 },
}));
