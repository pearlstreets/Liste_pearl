// Onglet Muscu : coach de musculation complet. Démarrage en trois écrans au premier lancement, puis quatre
// volets (Ma semaine jour par jour, Programme, Progrès), les réglages, la séance en cours (lecteur paysage compris).
// Moteur : lib/menus/muscu*.js.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { MuscuProvider, useMuscu } from './muscu/MuscuContext';
import { A, AskHost, KeyboardDoneBar, SegmentTabs, TextLink, ask } from './muscu/kit';
import Onboarding from './muscu/Onboarding';
import SettingsPanel from './muscu/SettingsPanel';
import ProgramPanel from './muscu/ProgramPanel';
import ProgressPanel from './muscu/ProgressPanel';
import WeekPanel from './muscu/WeekPanel';
import WorkoutScreen from './muscu/WorkoutScreen';
import { muscuComplete } from '../../lib/menus/muscu';
import { takeMuscuResume } from '../../lib/menus/muscuResume';

const TABS = ['semaine', 'programme', 'progres'];

/** Bandeau discret quand l'appareil refuse durablement d'écrire (stockage plein) : « Réessayer ». */
function SaveBanner() {
  const { saveFailed, retrySave, t } = useMuscu();
  if (!saveFailed) return null;
  return (
    <View style={s.banner} accessibilityRole="alert">
      <Text style={s.bannerTxt}>{t('muscu.planning_saveFailed')}</Text>
      <TextLink label={t('muscu.planning_retry')} onPress={retrySave} style={s.bannerBtn} />
    </View>
  );
}

function Hub({ settingsTick }) {
  const { ready, t, profile, patchProfile, regenerate, program, active } = useMuscu();
  const [tab, setTab] = useState('semaine');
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

  // Roue des réglages du haut de l'écran Menus (une seule roue) : ouvre les réglages Muscu.
  // Seuls les appuis après l'ouverture de l'onglet comptent (pas la valeur déjà là au montage).
  const tick0 = useRef(settingsTick);
  useEffect(() => {
    if (settingsTick !== tick0.current) setSettings(true);
  }, [settingsTick]);

  useEffect(() => {
    if (ready && !muscuComplete(profile)) setOnboarding(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Séance en cours au lancement de l'app (fermée, mise à jour, page rechargée) : rouverte une seule fois.
  useEffect(() => {
    if (!ready) return;
    // Consommée dès le chargement, même sans séance (déjà enregistrée) : jamais rouverte plus tard.
    if (takeMuscuResume() && active && muscuComplete(profile)) setWorkout(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, active]);

  useEffect(() => {
    if (!building) return;
    setBuilding(false);
    // Programme déjà là (exercices changés, ajoutés, réordonnés) : on demande avant de le remplacer.
    if (program) {
      const regen = regenerate;
      ask(t('muscu.hub_updateTitle'), t('muscu.av_hub_updateText'), [
        { text: t('muscu.hub_keep'), style: 'cancel' },
        { text: t('muscu.hub_update'), onPress: () => regen() },
      ]);
    } else regenerate();
    setOnboarding(false);
    setTab('semaine');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [building, profile]);

  const openTab = useCallback((x) => {
    setTab(x);
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false });
  }, []);

  const scrollTop = useCallback(() => {
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: true });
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
          <SegmentTabs
            value={tab}
            onChange={openTab}
            style={s.seg}
            tabs={TABS.map((x) => ({ key: x, label: t(`muscu.hub_tab_${x}`) }))}
          />
        </View>
        <View style={s.body}>
          <SaveBanner />
          {tab === 'semaine' ? (
            <WeekPanel onOpenWorkout={openWorkout} onScrollTop={scrollTop} />
          ) : null}
          {tab === 'programme' ? <ProgramPanel /> : null}
          {tab === 'progres' ? <ProgressPanel /> : null}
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

export default function MuscuScreen({ onOpenRecipe, settingsTick }) {
  return (
    <MuscuProvider onOpenRecipe={onOpenRecipe}>
      <KeyboardDoneBar />
      <Hub settingsTick={settingsTick} />
      <AskHost />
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
  body: { paddingHorizontal: 20, paddingTop: 8 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: A.rest,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  bannerTxt: { flex: 1, fontSize: 13.5, color: A.ink, lineHeight: 18 },
  bannerBtn: { marginLeft: 12 },
});
