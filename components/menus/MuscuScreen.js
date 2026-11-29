// Onglet Muscu : coach de musculation complet. Démarrage en trois écrans au premier lancement, puis quatre
// volets (Séance, Programme, Progrès, Nutrition), les réglages, la séance en cours (lecteur paysage compris).
// Moteur : lib/menus/muscu*.js.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { MuscuProvider, useMuscu } from './muscu/MuscuContext';
import { A, IconBtn, KeyboardDoneBar, SegmentTabs } from './muscu/kit';
import Onboarding from './muscu/Onboarding';
import SettingsPanel from './muscu/SettingsPanel';
import TodayPanel from './muscu/TodayPanel';
import ProgramPanel from './muscu/ProgramPanel';
import ProgressPanel from './muscu/ProgressPanel';
import NutritionPanel from './muscu/NutritionPanel';
import WorkoutScreen from './muscu/WorkoutScreen';
import { muscuComplete } from '../../lib/menus/muscu';

const TABS = ['seance', 'programme', 'progres', 'nutrition'];

function Hub() {
  const { ready, t, profile, patchProfile, regenerate } = useMuscu();
  const [tab, setTab] = useState('seance');
  const [settings, setSettings] = useState(false);
  // Démarrage : ouvert au premier lancement (fiche incomplète) et gardé jusqu'à « C'est parti », même quand
  // la fiche devient complète en cours de route.
  const [onboarding, setOnboarding] = useState(false);
  // Fiche envoyée : le programme se crée dès que la fiche à jour (matériel compris) est dans le contexte.
  const [building, setBuilding] = useState(false);
  const [workout, setWorkout] = useState(false);
  const scroll = useRef(null);
  // Bas de page : la barre d'onglets de l'application ne doit rien cacher.
  const tabH = useContext(BottomTabBarHeightContext);
  const bottomPad = Math.max(60, (tabH || 0) + 24);

  useEffect(() => {
    if (ready && !muscuComplete(profile)) setOnboarding(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!building) return;
    setBuilding(false);
    regenerate();
    setOnboarding(false);
    setTab('seance');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [building, profile]);

  const openTab = useCallback((x) => {
    setTab(x);
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false });
  }, []);

  const finishOnboarding = useCallback(
    (patch) => {
      patchProfile(patch);
      setBuilding(true);
    },
    [patchProfile]
  );

  if (!ready) return <View style={s.fill} />;

  if (onboarding || !muscuComplete(profile)) {
    return (
      <View style={s.fill}>
        <Onboarding onFinish={finishOnboarding} bottomPad={bottomPad} />
      </View>
    );
  }

  if (settings) {
    return (
      <View style={s.fill}>
        <SettingsPanel onBack={() => setSettings(false)} bottomPad={bottomPad} />
      </View>
    );
  }

  const openWorkout = () => setWorkout(true);

  return (
    <View style={s.fill}>
      <ScrollView
        ref={scroll}
        style={s.fill}
        contentContainerStyle={[s.scroll, { paddingBottom: bottomPad }]}
        stickyHeaderIndices={[0]}
        keyboardShouldPersistTaps="handled"
        // iOS : la zone se décale au-dessus du clavier et remonte le champ touché (Android : adjustResize).
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {/* Bandeau collant : fond opaque, au-dessus du contenu qui défile. */}
        <View style={s.segWrap}>
          <View style={s.gearRow}>
            <IconBtn
              name="settings-outline"
              size={32}
              onPress={() => setSettings(true)}
              label={t('muscu.av_hub_settings')}
            />
          </View>
          <SegmentTabs
            value={tab}
            onChange={openTab}
            style={s.seg}
            tabs={TABS.map((x) => ({ key: x, label: t(`muscu.hub_tab_${x}`) }))}
          />
        </View>
        <View style={s.body}>
          {tab === 'seance' ? <TodayPanel onOpenWorkout={openWorkout} /> : null}
          {tab === 'programme' ? <ProgramPanel /> : null}
          {tab === 'progres' ? <ProgressPanel /> : null}
          {tab === 'nutrition' ? <NutritionPanel /> : null}
        </View>
      </ScrollView>
      {/* Reste monté après la fin (active vide) : le bilan de la séance s'affiche jusqu'à onClose.
      // Le lecteur paysage est monté par WorkoutScreen lui-même. */}
      {workout ? (
        <View style={StyleSheet.absoluteFill}>
          <WorkoutScreen onClose={() => setWorkout(false)} />
        </View>
      ) : null}
    </View>
  );
}

export default function MuscuScreen({ onOpenRecipe }) {
  return (
    <MuscuProvider onOpenRecipe={onOpenRecipe}>
      <KeyboardDoneBar />
      <Hub />
    </MuscuProvider>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: A.bg },
  scroll: { flexGrow: 1 },
  segWrap: {
    backgroundColor: A.bg,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    zIndex: 10,
  },
  seg: { padding: 2 },
  gearRow: { alignItems: 'flex-end', marginBottom: 6 },
  body: { paddingHorizontal: 20, paddingTop: 8 },
});
