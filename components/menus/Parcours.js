// Parcours « Mon menu » : barre des 4 réglages (Foyer, Régime, Goûts, Équipement) avec leur nombre de
// réglages, fenêtre du réglage choisi (mêmes blocs que les Réglages, ProfileForms.js) et écran d'attente
// pendant la composition de la semaine.
import React, { memo, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Animated } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES as TAILLES_THEME } from './theme';
import { PrimaryButton, GhostButton } from './ui';
import { Sheet } from './Sheets';
import { settingsCounts } from '../../lib/menus/parcours';
import { useMenus } from './MenusContext';
import useT from './useT';
import { MARCHE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

// Repli quand le thème est simulé (tests) : les styles se créent au chargement du module.
const TAILLES = TAILLES_THEME || {};

export const SETTINGS_KINDS = [
  { key: 'foyer', icon: 'people-outline' },
  { key: 'regime', icon: 'leaf-outline' },
  { key: 'gouts', icon: 'heart-outline' },
  { key: 'equipement', icon: 'flame-outline' },
];

/** Barre des 4 réglages. Sans onOpen : affichage seul (écran d'attente). `compact` : cases de 44 pt (Ma semaine). */
export const SettingsBar = memo(function SettingsBar({ profile, onOpen, style, compact }) {
  const t = useT();
  const counts = settingsCounts(profile);
  return (
    <View style={[s.bar, compact && s.barCompact, style]}>
      {SETTINGS_KINDS.map((k, i) => {
        const n = counts[k.key] || 0;
        return (
          <TouchableOpacity
            key={k.key}
            activeOpacity={0.8}
            disabled={!onOpen}
            onPress={onOpen ? () => onOpen(k.key) : undefined}
            style={[s.cell, compact && s.cellCompact, i > 0 && s.cellSep]}
            accessibilityRole="button"
            accessibilityLabel={`${t(`parcours.bar.${k.key}`)} ${n}`}
          >
            <View>
              <Ionicons name={k.icon} size={compact ? 20 : 22} color={T.ink} />
              {n > 0 ? (
                <View style={s.badge}>
                  <Text style={s.badgeTxt}>{n > 99 ? '99' : n}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[s.cellTxt, compact && s.cellTxtCompact]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {t(`parcours.bar.${k.key}`)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

/** Fenêtre d'un réglage : kind = 'foyer' | 'regime' | 'gouts' | 'equipement' | 'repas'. */
export const SettingsSheet = memo(function SettingsSheet({ kind, onClose, onRegenerate }) {
  const t = useT();
  const { profile, updateProfile, texts, ingredients } = useMenus();
  // Chargé à l'ouverture seulement : les blocs de réglages ne pèsent pas sur l'écran de la semaine.
  const {
    HouseholdSection,
    PetsCounts,
    DietSection,
    PrefsSection,
    EquipmentSection,
    MealsSection,
  } = require('./ProfileForms');
  const changed = useRef(false);
  const change = (patch) => {
    changed.current = true;
    return updateProfile(patch);
  };
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.sheetTitle}>{t(`parcours.sheet.${kind}`)}</TexteEquilibre>
      <ScrollView
        style={{ maxHeight: 460 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {kind === 'foyer' ? (
          <>
            <HouseholdSection profile={profile} onChange={change} />
            <PetsCounts profile={profile} onChange={change} />
          </>
        ) : null}
        {kind === 'regime' ? (
          <DietSection
            profile={profile}
            onChange={change}
            texts={texts}
            ingredients={ingredients}
            only={['diets', 'allergies']}
          />
        ) : null}
        {kind === 'gouts' ? (
          <>
            <PrefsSection profile={profile} onChange={change} texts={texts} />
            <DietSection
              profile={profile}
              onChange={change}
              texts={texts}
              ingredients={ingredients}
              only={['dislikes', 'time']}
            />
          </>
        ) : null}
        {kind === 'equipement' ? <EquipmentSection profile={profile} onChange={change} /> : null}
        {kind === 'repas' ? (
          <>
            <TexteEquilibre style={s.hint}>{t('settings.mealsHint')}</TexteEquilibre>
            <MealsSection profile={profile} onChange={change} />
          </>
        ) : null}
        <View style={{ height: 8 }} />
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        {onRegenerate ? (
          <PrimaryButton
            icon="sparkles"
            label={t('parcours.regenerate')}
            onPress={() => {
              onClose();
              onRegenerate();
            }}
          />
        ) : null}
        <GhostButton label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

// Trois points qui s'allument l'un après l'autre.
function Dots() {
  const v = useRef([0, 1, 2].map(() => new Animated.Value(0.25))).current;
  useEffect(() => {
    const anims = v.map((x, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 180),
          Animated.timing(x, { toValue: 1, duration: 320, useNativeDriver: true, isInteraction: false }),
          Animated.timing(x, { toValue: 0.25, duration: 320, useNativeDriver: true, isInteraction: false }),
          Animated.delay((2 - i) * 180),
        ])
      )
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [v]);
  return (
    <View style={s.dots}>
      {v.map((x, i) => (
        <Animated.View key={i} style={[s.dot, { opacity: x }]} />
      ))}
    </View>
  );
}

/** Écran d'attente pendant la composition : titre, trois points animés, barre des réglages au centre. */
export const ComposingScreen = memo(function ComposingScreen({ profile }) {
  const t = useT();
  return (
    <View style={s.wait} accessibilityLiveRegion="polite">
      <TexteEquilibre style={s.waitTitle}>{t('parcours.composingTitle')}</TexteEquilibre>
      <Dots />
      <SettingsBar profile={profile} style={{ marginTop: 24, alignSelf: 'stretch' }} />
      <TexteEquilibre style={s.waitHint}>{t('parcours.composingHint')}</TexteEquilibre>
    </View>
  );
});

const s = creerStyles(() => ({
  bar: {
    flexDirection: 'row',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonCarte,
    paddingVertical: 8,
  },
  barCompact: { paddingVertical: 4 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  cellCompact: { minHeight: 44 },
  cellSep: { borderLeftWidth: 1, borderLeftColor: T.border },
  cellTxt: { fontSize: 13, fontWeight: '600', color: T.ink, marginTop: 5, paddingHorizontal: 4 },
  cellTxtCompact: { marginTop: 3 },
  badge: {
    position: 'absolute',
    top: -6,
    right: -12,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    flexShrink: 0,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeTxt: { color: MARCHE.surAccent, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sheetTitle: {
    
    fontSize: 22,
    fontWeight: '700',
    color: T.ink,
    marginTop: 4,
    marginBottom: 8,
  },
  hint: { fontSize: 13, color: T.muted, lineHeight: 18, marginBottom: 12 },
  wait: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: TAILLES.marge,
  },
  waitTitle: {
    
    fontSize: 26,
    fontWeight: '700',
    color: T.ink,
    textAlign: 'center',
    lineHeight: 32,
  },
  waitHint: { fontSize: 14, color: T.muted, textAlign: 'center', marginTop: 16, lineHeight: 20 },
  dots: { flexDirection: 'row', marginTop: 16 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: T.brand, marginHorizontal: 5 },
}));
