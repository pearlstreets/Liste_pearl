// Accueil Menus : promos repérées, produits à utiliser vite et « Ce que j'ai déjà » en pastilles compactes sur
// une ligne qui passe à la ligne au besoin. Chaque pastille garde son geste (ouvrir sa fenêtre ou ses recettes) ;
// celle de l'anti-gaspi garde sa croix « masquer pour aujourd'hui ».
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { creerStyles } from '../../ui/apparence';
import { A, MAX_FONT, useRangeeSens } from '../muscu/kit';

/** items = [{ cle, icone, label, a11y, onPress, badge, onFermer, fermerLabel }] */
export default memo(function PastillesSemaine({ items, style }) {
  const rangee = useRangeeSens();
  const liste = (items || []).filter(Boolean);
  if (!liste.length) return null;
  return (
    <View style={[s.ligne, rangee, style]}>
      {liste.map((it) => (
        <View key={it.cle} style={[s.pastille, rangee]}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={it.onPress}
            accessibilityRole="button"
            accessibilityLabel={it.a11y || it.label}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[s.touche, rangee]}
          >
            <Ionicons name={it.icone} size={16} color={A.greenText} />
            {it.badge ? (
              <View style={s.badge}>
                <Text style={s.badgeTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {it.badge}
                </Text>
              </View>
            ) : null}
            <Text style={s.txt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
              {it.label}
            </Text>
          </TouchableOpacity>
          {it.onFermer ? (
            <TouchableOpacity
              onPress={it.onFermer}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel={it.fermerLabel}
              style={s.fermer}
            >
              <Ionicons name="close" size={14} color={A.muted} />
            </TouchableOpacity>
          ) : null}
        </View>
      ))}
    </View>
  );
});

const s = creerStyles(() => ({
  ligne: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  pastille: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    minHeight: 36,
    borderRadius: 12,
    backgroundColor: A.card,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  touche: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    columnGap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  txt: { flexShrink: 1, fontSize: 13, fontWeight: '700', color: A.ink },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(215,242,92,0.35)',
  },
  badgeTxt: { fontSize: 12, fontWeight: '800', color: A.ink, fontVariant: ['tabular-nums'] },
  fermer: { paddingRight: 10, paddingLeft: 2, minHeight: 36, justifyContent: 'center' },
}));
