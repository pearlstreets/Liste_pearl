// Onglet Menus : racine. Navigation interne par calques (pas de navigateur supplémentaire).
import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity, BackHandler, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { T, TAILLES } from './theme';
import { Loading, ErrorBox } from './ui';
import { MenusProvider, useMenus } from './MenusContext';
import useT from './useT';
import Onboarding from './Onboarding';
import WeekScreen from './WeekScreen';
import Accueil from './Accueil';
import ShoppingScreen from './ShoppingScreen';
import DiscoverScreen from './DiscoverScreen';
import RecipeScreen from './RecipeScreen';
import CookMode from './CookMode';
import BatchScreen from './BatchScreen';
import ExpressScreen from './ExpressScreen';
import RecipeEditScreen from './RecipeEditScreen';
import SettingsScreen from './SettingsScreen';
import SharedWeekScreen from './SharedWeekScreen';
import MonthScreen from './MonthScreen';
import MuscuScreen from './MuscuScreen';
import useSharedWeeks from './useSharedWeeks';
import { onMenuReminderOpen, takePendingMenuReminder } from '../../services/menuReminders';
import { usePhotoManifestRefresh } from '../../services/photoManifest';
import { muscuResumeAtLaunch, hasMuscuResume } from '../../lib/menus/muscuResume';

// Ordre du segment : Ma semaine, Recettes, Courses.
const TABS = ['week', 'discover', 'shop', 'muscu'];

function Inner({ navigation }) {
  const t = useT();
  const m = useMenus();
  const focused = useIsFocused();
  const [tab, setTab] = useState('week');
  // Onglet « Ma semaine » : l'accueil d'abord, puis le menu de la semaine (« Mon menu »).
  const [accueil, setAccueil] = useState(true);
  // Sélection de l'accueil : Découvrir s'ouvre filtré sur ce groupe.
  const [discoverGroup, setDiscoverGroup] = useState(null);
  // Bandeau des promotions de Ma semaine : Courses s'ouvre en vue Par recette.
  const [shopVue, setShopVue] = useState(null);
  // Roue des réglages sur l'onglet Muscu : ouvre les réglages Muscu (compteur d'appuis).
  const [muscuSettings, setMuscuSettings] = useState(0);
  const [stack, setStack] = useState([]); // {type:'recipe',id,mealKey} | {type:'cook',id,persons} | {type:'settings'}

  const push = useCallback((x) => setStack((s) => [...s, x]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);

  const openRecipe = useCallback((id, mealKey) => push({ type: 'recipe', id, mealKey }), [push]);
  const openCook = useCallback((id, persons) => push({ type: 'cook', id, persons }), [push]);
  const openEdit = useCallback((id) => push({ type: 'recipeEdit', id: id || null }), [push]);
  const openBatch = useCallback(() => push({ type: 'batch' }), [push]);
  const openExpress = useCallback(() => push({ type: 'express' }), [push]);
  const goWeek = useCallback(() => {
    setStack([]);
    setTab('week');
    setAccueil(false);
  }, []);
  const goShop = useCallback(() => setTab('shop'), []);
  const goShopRecipes = useCallback(() => {
    setShopVue({ vue: 'recette', n: Date.now() });
    setTab('shop');
  }, []);
  const openGroup = useCallback((g) => {
    setDiscoverGroup(g);
    setTab('discover');
  }, []);
  const pickTab = useCallback(
    (x) => {
      setDiscoverGroup(null);
      // « Ma semaine » touché depuis le menu : retour à l'accueil.
      if (x === 'week' && tab === 'week') setAccueil(true);
      setTab(x);
    },
    [tab]
  );
  const openShared = useCallback(() => push({ type: 'sharedWeek' }), [push]);
  const openMonth = useCallback(
    () => setStack((s) => (s.some((x) => x.type === 'month') ? s : [...s, { type: 'month' }])),
    []
  );

  // Notification de rappel touchée : on arrive sur le bon écran, sans calque par-dessus.
  const { ready, onboarded, recipeById } = m;
  const sharedWeeks = useSharedWeeks(focused && ready && onboarded);
  usePhotoManifestRefresh(focused); // photos en ligne : manifeste au démarrage, puis toutes les 30 min
  useEffect(() => {
    if (!ready || !onboarded) return undefined;
    const ouvrir = () => {
      const c = takePendingMenuReminder();
      if (!c) return;
      setTab(c.target);
      if (c.target === 'week') setAccueil(false);
      setStack(
        c.recipeId && recipeById.has(c.recipeId)
          ? [{ type: 'recipe', id: c.recipeId, mealKey: c.mealKey || undefined }]
          : []
      );
    };
    ouvrir();
    return onMenuReminderOpen(ouvrir);
  }, [ready, onboarded, recipeById]);

  // Séance de muscu en cours au lancement : l'onglet Muscu s'ouvre (Muscu rouvre la séance).
  useEffect(() => {
    if (!ready || !onboarded) return undefined;
    let vivant = true;
    muscuResumeAtLaunch().then((ok) => {
      if (vivant && ok && hasMuscuResume()) {
        setStack([]);
        setTab('muscu');
      }
    });
    return () => {
      vivant = false;
    };
  }, [ready, onboarded]);

  useEffect(() => {
    if (!focused) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) {
        pop();
        return true;
      }
      if (tab !== 'week') {
        setTab('week');
        return true;
      }
      if (!accueil) {
        setAccueil(true);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [focused, stack.length, tab, pop, accueil]);

  if (m.loadError)
    return (
      <View style={s.fill}>
        <ErrorBox text={t('week.error')} onRetry={m.reload} />
      </View>
    );
  if (!m.ready)
    return (
      <View style={s.fill}>
        <Loading label={t('week.composing')} />
      </View>
    );
  if (!m.onboarded) return <Onboarding />;

  const top = stack[stack.length - 1];
  // Le calendrier reste monté sous une recette ouverte depuis lui : jour et mois choisis sont gardés au retour.
  const monthOpen = stack.some((x) => x.type === 'month');

  return (
    <View style={s.fill}>
      <View style={s.header}>
        <View style={s.seg}>
          {TABS.map((x) => (
            <TouchableOpacity
              key={x}
              onPress={() => pickTab(x)}
              style={[s.segBtn, tab === x && s.segOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: tab === x }}
            >
              <Text
                style={[s.segTxt, tab === x && { color: '#fff' }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {t(`nav.${x}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity
          onPress={() =>
            tab === 'muscu' ? setMuscuSettings((n) => n + 1) : push({ type: 'settings' })
          }
          style={s.gear}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={t('settings.title')}
        >
          <Ionicons name="settings-outline" size={22} color={T.ink} />
        </TouchableOpacity>
      </View>

      <View style={s.fill}>
        {tab === 'week' && accueil ? (
          <Accueil
            navigation={navigation}
            onOpenMenu={() => setAccueil(false)}
            onOpenGroup={openGroup}
          />
        ) : null}
        <View style={[s.fill, (tab !== 'week' || accueil) && s.hidden]}>
          <WeekScreen
            navigation={navigation}
            onBack={() => setAccueil(true)}
            onOpenRecipe={openRecipe}
            onOpenShop={goShop}
            onOpenShopRecipes={goShopRecipes}
            onOpenBatch={openBatch}
            onOpenExpress={openExpress}
            onOpenShared={sharedWeeks.length ? openShared : null}
            onOpenMonth={openMonth}
          />
        </View>
        <View style={[s.fill, tab !== 'shop' && s.hidden]}>
          <ShoppingScreen navigation={navigation} onOpenPlan={goWeek} vueDemandee={shopVue} />
        </View>
        {tab === 'discover' ? (
          <DiscoverScreen
            initialGroup={discoverGroup}
            onOpenRecipe={openRecipe}
            onOpenWeek={goWeek}
            onAddRecipe={openEdit}
            onOpenBatch={openBatch}
          />
        ) : null}
        {tab === 'muscu' ? (
          <MuscuScreen onOpenRecipe={openRecipe} settingsTick={muscuSettings} />
        ) : null}
      </View>

      {monthOpen ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: T.bg },
            top.type !== 'month' && s.hidden,
          ]}
        >
          <MonthScreen onClose={pop} onOpenRecipe={openRecipe} onOpenWeek={goWeek} />
        </View>
      ) : null}

      {top && top.type !== 'month' ? (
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
          {top.type === 'cook' ? (
            <CookMode id={top.id} persons={top.persons} onClose={pop} />
          ) : null}
          {top.type === 'batch' ? <BatchScreen onClose={pop} onOpenRecipe={openRecipe} /> : null}
          {top.type === 'express' ? (
            <ExpressScreen onClose={pop} onDone={goWeek} navigation={navigation} />
          ) : null}
          {top.type === 'recipeEdit' ? <RecipeEditScreen id={top.id} onClose={pop} /> : null}
          {top.type === 'settings' ? <SettingsScreen onClose={pop} /> : null}
          {top.type === 'sharedWeek' ? (
            <SharedWeekScreen weeks={sharedWeeks} onClose={pop} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default function MenusScreen({ navigation }) {
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <MenusProvider>
        <Inner navigation={navigation} />
      </MenusProvider>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 8,
  },
  seg: {
    flex: 1,
    flexDirection: 'row',
    height: TAILLES.bouton,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonBouton,
    padding: 4,
  },
  segBtn: {
    // Largeur selon le libellé (« Ma semaine » plus large que « Muscu ») : plus de libellé coupé.
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: TAILLES.rayonBouton - 4,
    paddingHorizontal: 4,
  },
  segOn: { backgroundColor: T.noir },
  segTxt: { fontSize: 13, fontWeight: '600', color: T.muted },
  gear: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
});
