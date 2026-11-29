// Onglet Muscu : coach de musculation complet. Quatre volets (Séance, Programme, Progrès, Nutrition), une
// fiche sportive au départ, et la séance en cours en plein écran. Moteur : lib/menus/muscu*.js.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { MuscuProvider, useMuscu } from './muscu/MuscuContext';
import { Hero, IconBtn, KeyboardDoneBar, T, MARCHE, SERIF, ask } from './muscu/kit';
import ProfileForm from './muscu/ProfileForm';
import TodayPanel from './muscu/TodayPanel';
import ProgramPanel from './muscu/ProgramPanel';
import ProgressPanel from './muscu/ProgressPanel';
import NutritionPanel from './muscu/NutritionPanel';
import WorkoutScreen from './muscu/WorkoutScreen';
import { muscuComplete } from '../../lib/menus/muscu';

const TABS = [
  ['seance', 'barbell-outline'],
  ['programme', 'calendar-outline'],
  ['progres', 'stats-chart-outline'],
  ['nutrition', 'nutrition-outline'],
];

function Hub() {
  const { ready, t, profile, patchProfile, program, regenerate } = useMuscu();
  const [tab, setTab] = useState('seance');
  const [editing, setEditing] = useState(false);
  // Parcours guidé : ouvert au premier lancement (fiche incomplète) et gardé jusqu'à la dernière étape,
  // même quand la fiche devient complète en cours de route.
  const [wizard, setWizard] = useState(false);
  useEffect(() => {
    if (ready && !muscuComplete(profile)) setWizard(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const [workout, setWorkout] = useState(false);
  const scroll = useRef(null);
  const formScroll = useRef(null);
  const before = useRef(null);

  const openTab = useCallback((x) => {
    setTab(x);
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false });
  }, []);

  const startEdit = useCallback(() => {
    before.current = { days: profile.trainDays, place: profile.place, level: profile.level };
    setEditing(true);
  }, [profile]);

  // Fin de la fiche : premier programme créé ; fiche modifiée (séances, lieu, niveau) : proposer de l'adapter.
  const doneEdit = useCallback(() => {
    setEditing(false);
    setWizard(false);
    if (!program) {
      regenerate();
      openTab('seance');
      return;
    }
    const b = before.current;
    if (
      b &&
      (b.days !== profile.trainDays || b.place !== profile.place || b.level !== profile.level)
    ) {
      ask(t('muscu.hub_updateTitle'), t('muscu.hub_updateText'), [
        { text: t('muscu.hub_keep'), style: 'cancel' },
        { text: t('muscu.hub_update'), onPress: () => regenerate() },
      ]);
    }
  }, [program, profile, regenerate, openTab, t]);

  if (!ready) return <View style={s.fill} />;

  const complete = muscuComplete(profile);

  if (!complete || editing || wizard) {
    return (
      <ScrollView
        ref={formScroll}
        style={s.fill}
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        // iOS : la zone se décale au-dessus du clavier et remonte le champ touché (Android : adjustResize).
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {!complete || wizard ? (
          <Hero style={{ marginTop: 14, marginBottom: 16 }}>
            <View style={s.welcomeIcon}>
              <Ionicons name="barbell" size={28} color={MARCHE.noir} />
            </View>
            <Text style={s.welcomeTitle}>{t('muscu.hub_welcome')}</Text>
            <Text style={s.welcomeText}>{t('muscu.hub_welcomeText')}</Text>
            {['hub_f1', 'hub_f2', 'hub_f3', 'hub_f4'].map((k) => (
              <View key={k} style={s.feat}>
                <Ionicons name="checkmark-circle" size={18} color={MARCHE.vert} />
                <Text style={s.featTxt}>{t(`muscu.${k}`)}</Text>
              </View>
            ))}
          </Hero>
        ) : (
          <View style={s.editHead}>
            <Text style={s.title}>{t('muscu.formTitle')}</Text>
          </View>
        )}
        <ProfileForm
          v={profile}
          onPatch={patchProfile}
          onDone={doneEdit}
          doneLabel={program ? t('muscu.hub_save') : t('muscu.hub_build')}
          wizard={!complete || wizard}
          onStep={() =>
            // Après l'affichage de la nouvelle étape (sa hauteur change), retour tout en haut.
            setTimeout(() => {
              if (formScroll.current) formScroll.current.scrollTo({ y: 0, animated: false });
            }, 0)
          }
        />
      </ScrollView>
    );
  }

  return (
    <View style={s.fill}>
      <ScrollView
        ref={scroll}
        style={s.fill}
        contentContainerStyle={s.scroll}
        stickyHeaderIndices={[1]}
        keyboardShouldPersistTaps="handled"
        // iOS : la zone se décale au-dessus du clavier et remonte le champ touché (Android : adjustResize).
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{t('muscu.hub_title')}</Text>
            <Text style={s.sub} numberOfLines={1}>
              {`${t(`muscu.goal_${profile.goal}`)}, ${t('muscu.hub_perWeek', {
                count: profile.trainDays,
              })}`}
            </Text>
          </View>
          <IconBtn name="person-outline" onPress={startEdit} label={t('muscu.formTitle')} />
        </View>
        <View style={s.segWrap}>
          <View style={s.seg}>
            {TABS.map(([x, icon]) => {
              const on = tab === x;
              return (
                <TouchableOpacity
                  key={x}
                  onPress={() => openTab(x)}
                  style={[s.segBtn, on && s.segOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  activeOpacity={0.8}
                >
                  <Ionicons name={icon} size={17} color={on ? '#fff' : T.muted} />
                  <Text
                    style={[s.segTxt, on && { color: '#fff' }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    {t(`muscu.hub_tab_${x}`)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        <View style={{ paddingTop: 8 }}>
          {tab === 'seance' ? (
            <TodayPanel onOpenWorkout={() => setWorkout(true)} onTab={openTab} />
          ) : null}
          {tab === 'programme' ? <ProgramPanel onStartWorkout={() => setWorkout(true)} /> : null}
          {tab === 'progres' ? <ProgressPanel /> : null}
          {tab === 'nutrition' ? <NutritionPanel /> : null}
        </View>
      </ScrollView>
      {/* Reste monté après la fin (active vide) : le bilan de la séance s'affiche jusqu'à onClose. */}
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
  fill: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingBottom: 60 },
  head: { flexDirection: 'row', alignItems: 'center', paddingTop: 14, paddingBottom: 6 },
  editHead: { paddingTop: 14, paddingBottom: 12 },
  title: { fontFamily: SERIF, fontSize: 28, fontWeight: '700', color: T.ink },
  sub: { fontSize: 13, color: T.muted, marginTop: 2, fontWeight: '600' },
  segWrap: { backgroundColor: T.bg, paddingVertical: 8 },
  seg: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 4,
    borderWidth: 1,
    borderColor: T.border,
  },
  segBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  segOn: { backgroundColor: MARCHE.noir },
  segTxt: { fontSize: 12, fontWeight: '700', color: T.muted, marginTop: 2 },
  welcomeIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  welcomeTitle: { color: '#fff', fontSize: 26, fontWeight: '800' },
  welcomeText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 15,
    marginTop: 8,
    lineHeight: 21,
    marginBottom: 10,
  },
  feat: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  featTxt: { color: '#fff', fontSize: 14, marginLeft: 8, flex: 1, fontWeight: '600' },
});
