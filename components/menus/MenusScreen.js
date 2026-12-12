// Onglet Menus : racine. Navigation interne par calques (pas de navigateur supplémentaire).
import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  BackHandler,
  StyleSheet,
  DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { T, TAILLES } from './theme';
import { ErrorBox } from './ui';
import { useMenus } from './MenusContext';
import { AvecMenus } from './MenusPartage';
import useT from './useT';
import Onboarding from './Onboarding';
import WeekScreen from './WeekScreen';
import Accueil from './Accueil';
import DiscoverScreen from './DiscoverScreen';
import RecipeScreen from './RecipeScreen';
import CookMode from './CookMode';
import BatchScreen from './BatchScreen';
import ExpressScreen from './ExpressScreen';
import RecipeEditScreen from './RecipeEditScreen';
import SettingsScreen from './SettingsScreen';
import SharedWeekScreen from './SharedWeekScreen';
import MonthScreen from './MonthScreen';
import useSharedWeeks from './useSharedWeeks';
import { onMenuReminderOpen, takePendingMenuReminder } from '../../services/menuReminders';
import { usePhotoManifestRefresh } from '../../services/photoManifest';
import { muscuResumeAtLaunch, hasMuscuResume } from '../../lib/menus/muscuResume';
import AujourdhuiScreen from './suivi/AujourdhuiScreen';
import TableauSuivi from './suivi/TableauSuivi';
import { loadMuscu, loadMuscuProgram } from '../../lib/menus/storage';
import { muscuComplete } from '../../lib/menus/muscu';
import { OUVRIR_SEGMENT } from '../../lib/menus/suivi';
import { MARCHE, RAYON, TYPO } from '../ui/marche';
import SqueletteAccueilMenus from '../ui/squelettes/SqueletteAccueilMenus';
import { creerStyles } from '../ui/apparence';
import { ROUTE_MUSCU, ROUTE_ACHETER, SEGMENT_COMPARER, SOURCE_MENUS, allerA } from '../../app/onglets';

// Ordre du segment : Ma semaine, Recettes. Muscu a son propre onglet en bas (à droite de Menus) ; les Courses
// du menu vivent dans Acheter > Comparer > Menus (ouvertes par goShop, un rappel ou un ancien segment 'shop').
const TABS = ['week', 'discover'];
const SEGMENT_COURSES = 'shop';
// Marge latérale de la barre d'onglets (le contenu garde TAILLES.marge).
const MARGE_BARRE = 10;
// Fiche Muscu remplie : « Aujourd'hui » en premier (ouvert par défaut) ; sinon l'ordre ne change pas et
// « Aujourd'hui » vient en dernier.
const TABS_FICHE = ['today', ...TABS];
const TABS_SANS_FICHE = [...TABS, 'today'];

function Inner({ navigation, route }) {
  const t = useT();
  const m = useMenus();
  const focused = useIsFocused();
  const [tab, setTab] = useState('week');
  // Onglet « Ma semaine » : l'accueil d'abord, puis le menu de la semaine (« Mon menu »).
  const [accueil, setAccueil] = useState(true);
  // Sélection de l'accueil : Découvrir s'ouvre filtré sur ce groupe.
  const [discoverGroup, setDiscoverGroup] = useState(null);
  const [stack, setStack] = useState([]); // {type:'recipe',id,mealKey} | {type:'cook',id,persons} | {type:'settings'}
  // Fiche Muscu remplie (null = pas encore lue) : décide de l'ordre du segment et de l'onglet d'ouverture.
  const [fiche, setFiche] = useState(null);
  // Onglet choisi par l'utilisateur ou par un rappel : « Aujourd'hui » ne s'ouvre plus tout seul.
  const tabChoisi = useRef(false);
  const tabs = fiche ? TABS_FICHE : TABS_SANS_FICHE;
  const home = tabs[0];

  const push = useCallback((x) => setStack((s) => [...s, x]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);

  const openRecipe = useCallback((id, mealKey) => push({ type: 'recipe', id, mealKey }), [push]);
  const openCook = useCallback((id, persons) => push({ type: 'cook', id, persons }), [push]);
  const openEdit = useCallback((id) => push({ type: 'recipeEdit', id: id || null }), [push]);
  const openBatch = useCallback(() => push({ type: 'batch' }), [push]);
  const openExpress = useCallback(() => push({ type: 'express' }), [push]);
  const goWeek = useCallback(() => {
    tabChoisi.current = true;
    setStack([]);
    setTab('week');
    setAccueil(false);
  }, []);
  // Courses du menu : onglet Acheter, segment Comparer, source Menus (vue Par recette pour le bandeau des
  // promotions de Ma semaine).
  const goShop = useCallback(
    (vue) =>
      allerA(navigation, ROUTE_ACHETER, {
        segment: SEGMENT_COMPARER,
        source: SOURCE_MENUS,
        ...(typeof vue === 'string' ? { vue } : {}),
        n: Date.now(),
      }),
    [navigation]
  );
  const goShopRecipes = useCallback(() => goShop('recette'), [goShop]);
  const openGroup = useCallback((g) => {
    setDiscoverGroup(g);
    setTab('discover');
  }, []);
  const pickTab = useCallback(
    (x) => {
      setDiscoverGroup(null);
      // « Ma semaine » touché depuis le menu : retour à l'accueil.
      if (x === 'week' && tab === 'week') setAccueil(true);
      tabChoisi.current = true;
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
      // Rappel des courses : les courses du menu, dans Acheter.
      if (c.target === SEGMENT_COURSES) {
        goShop();
        return;
      }
      tabChoisi.current = true;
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
  }, [ready, onboarded, recipeById, goShop]);

  // Séance de muscu en cours au lancement : l'onglet Muscu du bas s'ouvre (Muscu rouvre la séance).
  useEffect(() => {
    if (!ready || !onboarded) return undefined;
    let vivant = true;
    muscuResumeAtLaunch().then((ok) => {
      if (vivant && ok && hasMuscuResume()) {
        try {
          navigation.navigate(ROUTE_MUSCU);
        } catch {}
      }
    });
    return () => {
      vivant = false;
    };
  }, [ready, onboarded, navigation]);

  // Fiche Muscu relue à l'ouverture, à chaque changement d'onglet et au retour sur Menus (elle peut avoir été
  // remplie dans l'onglet Muscu).
  useEffect(() => {
    if (!ready || !onboarded) return undefined;
    let vivant = true;
    // Section Muscu commencée : mesures renseignées (anciennes fiches) ou programme déjà créé.
    Promise.all([loadMuscu(), loadMuscuProgram().catch(() => null)])
      .then(([v, prog]) => {
        if (!vivant) return;
        const ok = !!v && (muscuComplete(v) || !!prog);
        setFiche(ok);
        if (ok && !tabChoisi.current) {
          tabChoisi.current = true;
          setTab('today');
        }
      })
      .catch(() => {
        if (vivant) setFiche(false);
      });
    return () => {
      vivant = false;
    };
  }, [ready, onboarded, tab, focused]);

  // Écran enfant (Nutrition de Muscu) : ouvre un segment, par exemple Ma semaine après « Composer ».
  const ouvrirSegment = useCallback((x) => {
    if (x === SEGMENT_COURSES) {
      goShop();
      return;
    }
    if (![...TABS, 'today'].includes(x)) return;
    tabChoisi.current = true;
    setStack([]);
    setDiscoverGroup(null);
    if (x === 'week') setAccueil(false);
    setTab(x);
  }, [goShop]);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(OUVRIR_SEGMENT, (e) => ouvrirSegment(e && e.tab));
    return () => sub.remove();
  }, [ouvrirSegment]);
  // Même demande venue de l'onglet Muscu (navigate('menus', { segment, n })) : Menus pas encore monté compris.
  const segmentDemande = route && route.params ? route.params.segment : undefined;
  const segmentNonce = route && route.params ? route.params.n : undefined;
  useEffect(() => {
    if (segmentDemande) ouvrirSegment(segmentDemande);
  }, [segmentDemande, segmentNonce, ouvrirSegment]);

  useEffect(() => {
    if (!focused) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) {
        pop();
        return true;
      }
      if (tab !== home) {
        setTab(home);
        return true;
      }
      if (tab === 'week' && !accueil) {
        setAccueil(true);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [focused, stack.length, tab, pop, accueil, home]);

  // En-tête : roue des réglages seule en haut à droite, puis les 5 onglets sur toute la largeur (la roue ne
  // tient pas dans la même rangée : « Aujourd'hui » et ses voisins demandent ~340 pt à 12 pt en français).
  // Ne dépend pas des données, affiché tel quel au-dessus du squelette.
  const entete = (
    <View style={s.header}>
      <TouchableOpacity
        onPress={() => push({ type: 'settings' })}
        style={s.gear}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel={t('settings.title')}
      >
        <Ionicons name="settings-outline" size={22} color={T.ink} />
      </TouchableOpacity>
      <View style={s.seg}>
        {/* Sans défilement : chaque onglet selon son libellé, 8 pt de chaque côté du texte (pastille active
            aérée, 16 pt entre deux libellés) ; le texte rétrécit un peu si besoin, jamais sous 12 pt. */}
        {tabs.map((x) => (
          <TouchableOpacity
            key={x}
            onPress={() => pickTab(x)}
            style={[s.segBtn, tab === x && s.segOn]}
            accessibilityRole="button"
            accessibilityLabel={t(`nav.${x}`)}
            accessibilityState={{ selected: tab === x }}
          >
            <Text
              style={[s.segTxt, tab === x && { color: MARCHE.surAccent }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.86}
            >
              {t(`navCourt.${x}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  if (m.loadError)
    return (
      <View style={s.fill}>
        <ErrorBox text={t('week.error')} onRetry={m.reload} />
      </View>
    );
  if (!m.ready) {
    // Lecture locale finie et présentation à faire : l'écran suivant est la présentation, pas l'accueil.
    if (m.localReady && !m.onboarded)
      return (
        <View style={s.fill}>
          <SqueletteAccueilMenus variante="diapos" />
        </View>
      );
    // Sinon : forme de l'écran qui va s'ouvrir (en-tête réel, inactif, puis accueil de Ma semaine en gris).
    return (
      <View style={s.fill}>
        <View pointerEvents="none">{entete}</View>
        <SqueletteAccueilMenus label={t('week.composing')} />
      </View>
    );
  }
  if (!m.onboarded) return <Onboarding />;

  const top = stack[stack.length - 1];
  // Le calendrier reste monté sous une recette ouverte depuis lui : jour et mois choisis sont gardés au retour.
  const monthOpen = stack.some((x) => x.type === 'month');

  return (
    <View style={s.fill}>
      {entete}

      <View style={s.fill}>
        {tab === 'today' ? (
          <AujourdhuiScreen
            m={m}
            visible={focused && !top}
            onOpenRecipe={openRecipe}
            onOpenTableau={() => push({ type: 'suivi' })}
            onOpenMuscu={() => {
              try {
                navigation.navigate(ROUTE_MUSCU);
              } catch {}
            }}
          />
        ) : null}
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
            onOpenShop={() => goShop()}
            onOpenShopRecipes={goShopRecipes}
            onOpenBatch={openBatch}
            onOpenExpress={openExpress}
            onOpenShared={sharedWeeks.length ? openShared : null}
            onOpenMonth={openMonth}
          />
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
          {top.type === 'suivi' ? <TableauSuivi m={m} onClose={pop} /> : null}
          {top.type === 'sharedWeek' ? (
            <SharedWeekScreen weeks={sharedWeeks} onClose={pop} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default function MenusScreen({ navigation, route }) {
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <AvecMenus>
        <Inner navigation={navigation} route={route} />
      </AvecMenus>
    </SafeAreaView>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: T.bg },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  // Barre d'onglets un peu plus large que le contenu (10 pt du bord au lieu de 20) : les libellés tiennent
  // à 375 pt dans les 13 langues avec 8 pt de chaque côté.
  header: {
    paddingHorizontal: MARGE_BARRE,
    paddingTop: 4,
  },
  seg: {
    flexDirection: 'row',
    height: TAILLES.champ,
    marginTop: 4,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.segment,
    padding: 3,
    overflow: 'hidden',
  },
  segBtn: {
    // Largeur selon le libellé (« Semaine » plus large que « Muscu »), les 5 tiennent dans la barre.
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.segmentInterieur,
    paddingHorizontal: 8,
  },
  segOn: { backgroundColor: MARCHE.accent },
  segTxt: { ...TYPO.boutonPetit, color: T.muted },
  // Roue alignée sur la marge du contenu (bord droit à 20 pt), comme un bouton de barre de navigation.
  gear: {
    alignSelf: 'flex-end',
    marginRight: TAILLES.marge - MARGE_BARRE,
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
