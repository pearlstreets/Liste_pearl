// Onglet Muscu du bas (à droite de Menus) : la section Muscu, sortie du segment de Menus. Mêmes données que
// Menus (MenusPartage : un seul fournisseur), même roue des réglages Muscu en haut à droite. Une recette
// ouverte depuis Muscu (Nutrition) s'ouvre par-dessus cet onglet ; « Composer » (OUVRIR_SEGMENT) ouvre Menus
// sur le bon segment.
import React, { useCallback, useEffect, useState } from 'react';
import { View, TouchableOpacity, BackHandler, StyleSheet, DeviceEventEmitter } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { T, TAILLES } from './theme';
import { ErrorBox, Loading } from './ui';
import { useMenus } from './MenusContext';
import { AvecMenus } from './MenusPartage';
import useT from './useT';
import MuscuScreen from './MuscuScreen';
import Onboarding from './Onboarding';
import RecipeScreen from './RecipeScreen';
import CookMode from './CookMode';
import RecipeEditScreen from './RecipeEditScreen';
import { OUVRIR_SEGMENT } from '../../lib/menus/suivi';
import { creerStyles } from '../ui/apparence';

function Contenu({ navigation }) {
  const t = useT();
  const m = useMenus();
  const focused = useIsFocused();
  // Roue des réglages : ouvre les réglages Muscu (compteur d'appuis, comme avant dans Menus).
  const [reglages, setReglages] = useState(0);
  const [stack, setStack] = useState([]); // {type:'recipe',id,mealKey} | {type:'cook',id,persons} | {type:'recipeEdit',id}
  const push = useCallback((x) => setStack((s) => [...s, x]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const openRecipe = useCallback((id, mealKey) => push({ type: 'recipe', id, mealKey }), [push]);
  const openCook = useCallback((id, persons) => push({ type: 'cook', id, persons }), [push]);
  const openEdit = useCallback((id) => push({ type: 'recipeEdit', id: id || null }), [push]);

  // Segment de Menus demandé depuis Muscu (« Composer » de Nutrition : Ma semaine) : l'onglet Menus s'ouvre
  // sur ce segment (Menus pas encore monté compris, la demande passe par les paramètres de sa route).
  useEffect(() => {
    if (!focused) return undefined;
    const sub = DeviceEventEmitter.addListener(OUVRIR_SEGMENT, (e) => {
      const x = e && e.tab;
      if (typeof x !== 'string' || !x) return;
      try {
        navigation.navigate('menus', { segment: x, n: Date.now() });
      } catch {}
    });
    return () => sub.remove();
  }, [focused, navigation]);

  useEffect(() => {
    if (!focused || !stack.length) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      pop();
      return true;
    });
    return () => sub.remove();
  }, [focused, stack.length, pop]);

  if (m && m.loadError) {
    return (
      <View style={s.fill}>
        <ErrorBox text={t('week.error')} onRetry={m.reload} />
      </View>
    );
  }
  if (!m || !m.ready) {
    return (
      <View style={s.fill}>
        <Loading />
      </View>
    );
  }
  // Présentation de Menus pas encore faite : la même que dans Menus (Muscu lit le profil de Menus).
  if (!m.onboarded) return <Onboarding />;

  const top = stack[stack.length - 1];
  return (
    <View style={s.fill}>
      <View style={s.header}>
        <TouchableOpacity
          onPress={() => setReglages((n) => n + 1)}
          style={s.gear}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={t('settings.title')}
        >
          <Ionicons name="settings-outline" size={22} color={T.ink} />
        </TouchableOpacity>
      </View>
      <View style={s.fill}>
        <MuscuScreen onOpenRecipe={openRecipe} settingsTick={reglages} />
      </View>
      {top ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: T.bg }]}>
          {top.type === 'recipe' ? (
            <RecipeScreen
              key={`${top.id}|${top.mealKey || ''}`}
              id={top.id}
              mealKey={top.mealKey}
              onClose={pop}
              onCook={openCook}
              onEdit={openEdit}
              onOpenRecipe={(rid) => openRecipe(rid)}
              navigation={navigation}
            />
          ) : null}
          {top.type === 'cook' ? <CookMode id={top.id} persons={top.persons} onClose={pop} /> : null}
          {top.type === 'recipeEdit' ? <RecipeEditScreen id={top.id} onClose={pop} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export default function MuscuOnglet({ navigation }) {
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <AvecMenus>
        <Contenu navigation={navigation} />
      </AvecMenus>
    </SafeAreaView>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: T.bg },
  fill: { flex: 1 },
  // Même place que la roue de l'écran Menus : alignée sur la marge du contenu, en haut à droite.
  header: { paddingHorizontal: TAILLES.marge, paddingTop: 4 },
  gear: {
    alignSelf: 'flex-end',
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
