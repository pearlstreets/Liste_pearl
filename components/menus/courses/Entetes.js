// En-têtes des courses par recette : sélecteur de vue, menu de tri, bandeau d'une recette.
import React, { memo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, SERIF, TAILLES } from '../theme';
import { MARCHE } from '../../ui/marche';
import RecipeVisual from '../RecipeVisual';

/** Sélecteur à deux segments (« Par rayon » / « Par recette »). */
export const Segments = memo(function Segments({ options, value, onChange }) {
  return (
    <View style={s.segments} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <TouchableOpacity
            key={o.value}
            activeOpacity={0.85}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[s.segment, on && s.segmentOn]}
          >
            {o.icon ? (
              <Ionicons
                name={o.icon}
                size={15}
                color={on ? MARCHE.blanc : T.muted}
                style={{ marginRight: 6 }}
              />
            ) : null}
            <Text style={[s.segmentTxt, on && { color: MARCHE.blanc }]} numberOfLines={1}>
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

/** « 12 articles » à gauche, tri des produits à droite (menu déroulant sur place). */
export const BarreTri = memo(function BarreTri({ countText, options, value, onChange, title }) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value) || options[0];
  return (
    <View style={{ marginTop: 14 }}>
      <View style={s.barre}>
        <Text style={s.count} numberOfLines={1}>
          {countText}
        </Text>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setOpen((x) => !x)}
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${cur.label}`}
          accessibilityState={{ expanded: open }}
          style={s.tri}
        >
          <Ionicons name="swap-vertical" size={15} color={T.ink} style={{ marginRight: 5 }} />
          <Text style={s.triTxt} numberOfLines={1}>
            {cur.label}
          </Text>
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={15}
            color={T.muted}
            style={{ marginLeft: 4 }}
          />
        </TouchableOpacity>
      </View>
      {open ? (
        <View style={s.menu}>
          {options.map((o) => {
            const on = o.value === value;
            return (
              <TouchableOpacity
                key={o.value}
                activeOpacity={0.8}
                onPress={() => {
                  setOpen(false);
                  onChange(o.value);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={s.menuLigne}
              >
                <Text style={[s.menuTxt, on && { fontWeight: '700' }]}>{o.label}</Text>
                {on ? <Ionicons name="checkmark" size={17} color={T.ink} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
    </View>
  );
});

/** Bandeau d'une recette : photo ronde, titre, nombre d'ingrédients, couverts. */
export const BandeauRecette = memo(function BandeauRecette({ recipe, title, meta }) {
  return (
    <View style={s.bandeau}>
      {recipe ? (
        <RecipeVisual recipe={recipe} height={52} round />
      ) : (
        <View style={s.rondVide}>
          <Ionicons name="basket-outline" size={22} color={T.muted} />
        </View>
      )}
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={s.titre} numberOfLines={2}>
          {title}
        </Text>
        {meta ? (
          <Text style={s.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  segments: {
    flexDirection: 'row',
    backgroundColor: T.subtle,
    borderRadius: 999,
    padding: 3,
    marginTop: 14,
  },
  segment: {
    flex: 1,
    height: 36,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  segmentOn: { backgroundColor: MARCHE.noir },
  segmentTxt: { fontSize: 14, fontWeight: '600', color: T.muted, flexShrink: 1 },
  barre: { flexDirection: 'row', alignItems: 'center' },
  count: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink, marginRight: 8 },
  tri: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.borderInput,
    backgroundColor: T.card,
    maxWidth: '68%',
  },
  triTxt: { fontSize: 13, fontWeight: '600', color: T.ink, flexShrink: 1 },
  menu: {
    marginTop: 6,
    backgroundColor: T.card,
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 14,
  },
  menuLigne: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 46,
  },
  menuTxt: { fontSize: 15, color: T.ink },
  bandeau: { flexDirection: 'row', alignItems: 'center', marginTop: 22, marginBottom: 10 },
  rondVide: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titre: { fontFamily: SERIF, fontSize: 17, fontWeight: '600', color: T.ink },
  meta: { fontSize: 13, color: T.muted, marginTop: 2 },
});
