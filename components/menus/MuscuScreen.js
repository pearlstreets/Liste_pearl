// Onglet Muscu : coach de musculation complet. Démarrage en un écran au premier lancement, puis quatre
// volets (Ma semaine jour par jour, Programme, Progrès), les réglages, la séance en cours (lecteur paysage compris).
// Moteur : lib/menus/muscu*.js.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, ScrollView, StyleSheet, DeviceEventEmitter } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { MuscuProvider, useMuscu } from './muscu/MuscuContext';
import { A, AskHost, KeyboardDoneBar, SegmentTabs, TextLink, ask } from './muscu/kit';
import Onboarding from './muscu/Onboarding';
import SettingsPanel from './muscu/SettingsPanel';
import ProgramPanel from './muscu/ProgramPanel';
import ProgressPanel from './muscu/ProgressPanel';
import WeekPanel from './muscu/WeekPanel';
import WorkoutScreen from './muscu/WorkoutScreen';
import ExerciseDetail from './muscu/ExerciseDetail';
import BarreDemander from './demander/BarreDemander';
import SelecteurPersonne from './personnes/SelecteurPersonne';
import usePersonnes, { PERSONNE_REINIT } from './personnes/usePersonnes';
import { muscuComplete } from '../../lib/menus/muscu';
import { takeMuscuResume } from '../../lib/menus/muscuResume';
import { creerStyles } from '../ui/apparence';
import { TAILLES } from './theme';
import TexteEquilibre from '../ui/TexteEquilibre';

const TABS = ['semaine', 'programme', 'progres'];

/** Bandeau discret quand l'appareil refuse durablement d'écrire (stockage plein) : « Réessayer ». */
function SaveBanner() {
  const { saveFailed, retrySave, t } = useMuscu();
  if (!saveFailed) return null;
  return (
    <View style={s.banner} accessibilityRole="alert">
      <TexteEquilibre style={[s.bannerTxt, { alignSelf: 'center' }]}>{t('muscu.planning_saveFailed')}</TexteEquilibre>
      <TextLink label={t('muscu.planning_retry')} onPress={retrySave} style={s.bannerBtn} />
    </View>
  );
}

function Hub({ settingsTick, p }) {
  const { ready, t, profile, patchProfile, regenerate, program, active } = useMuscu();
  // Section commencée : mesures renseignées (anciennes fiches) ou programme déjà créé (le démarrage ne
  // demande plus sexe, âge, taille ni poids).
  const started = muscuComplete(profile) || !!program;
  const [tab, setTab] = useState('semaine');
  const [settings, setSettings] = useState(false);
  // Démarrage : ouvert au premier lancement (section pas commencée) et gardé jusqu'à « C'est parti ».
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
    if (ready && !started) setOnboarding(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Séance en cours au lancement de l'app (fermée, mise à jour, page rechargée) : rouverte une seule fois.
  useEffect(() => {
    if (!ready) return;
    // Consommée dès le chargement, même sans séance (déjà enregistrée) : jamais rouverte plus tard.
    if (takeMuscuResume() && active && started) setWorkout(true);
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

  // Personnes suivies et barre « Demander » en haut de l'écran (cachées par le lecteur de séance, qui couvre tout).
  const entete = (
    <View style={s.entete}>
      <SelecteurPersonne p={p} />
      <BarreDemander domaine="muscu" />
    </View>
  );

  if (!ready) return <View style={s.fill}>{entete}</View>;

  // Suivi en lecture seule (sans abonnement) et section jamais commencée : rien à montrer ni à saisir.
  if (p.lecture && !started) return <View style={s.fill}>{entete}</View>;

  if (onboarding || !started) {
    return (
      <View style={s.fill}>
        {entete}
        <Onboarding onFinish={finishOnboarding} bottomPad={bottomPad} />
      </View>
    );
  }

  if (settings) {
    return (
      <View style={s.fill}>
        {entete}
        <SettingsPanel onBack={() => setSettings(false)} bottomPad={bottomPad} />
      </View>
    );
  }

  const openWorkout = () => setWorkout(true);

  return (
    <View style={s.fill}>
      {entete}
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

export default function MuscuScreen({ onOpenRecipe, settingsTick, exoAOuvrir = null, onFermerExo }) {
  const p = usePersonnes();
  // Réinitialisation d'une personne (réglages) : la section repart de zéro, sans rien de l'ancienne en mémoire.
  const [epoque, setEpoque] = useState(0);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(PERSONNE_REINIT, () => setEpoque((n) => n + 1));
    return () => sub.remove();
  }, []);
  // Chaque personne a sa fiche, son programme, son journal et sa séance en cours : le fournisseur est remonté
  // quand la personne change.
  return (
    <MuscuProvider
      key={`${p.personneId || 'moi'}-${epoque}`}
      onOpenRecipe={onOpenRecipe}
      personneId={p.personneId}
      membre={p.active ? p.active.membre : null}
      lecture={p.lecture}
    >
      <KeyboardDoneBar />
      <Hub settingsTick={settingsTick} p={p} />
      {/* Exercice demandé par la recherche globale : sa fiche s'ouvre par-dessus Muscu. */}
      <ExerciseDetail exId={exoAOuvrir} visible={!!exoAOuvrir} onClose={() => onFermerExo && onFermerExo()} />
      <AskHost />
    </MuscuProvider>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1, backgroundColor: A.bg },
  // Même marge que l'en-tête des Menus, 8 sous le segment (comme entre le haut et le segment).
  entete: { paddingHorizontal: TAILLES.marge, paddingTop: 8 },
  scroll: { flexGrow: 1 },
  segWrap: {
    backgroundColor: A.bg,
    paddingHorizontal: 20,
    paddingTop: 8,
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
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  bannerTxt: { flex: 1, fontSize: 13, color: A.ink, lineHeight: 18 },
  bannerBtn: { marginLeft: 12 },
}));
