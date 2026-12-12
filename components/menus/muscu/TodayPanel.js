
import { MARCHE } from '../../ui/marche';
import { selonMode, creerStyles } from '../../ui/apparence';// Onglet Séance de la section Muscu (design Atelier Vert) : bonjour, séance du jour en grand (ou celle en
// cours), semaine, repas après la séance et muscle le moins récupéré. Un jour de repos affiche à la place
// un écran apaisant avec trois conseils de récupération. Rendu dans le ScrollView de MuscuScreen.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import {
  A,
  TYPE,
  Card,
  HeroCard,
  ScreenTitle,
  BlackButton,
  TextLink,
  InfoLine,
  clock,
} from './kit';
import { RAYON, TYPO, ESPACE } from '../../ui/marche';
import { nextDay, estimateMinutes, trainingStats, dateKey } from '../../../lib/menus/muscuTraining';
import { idealDay, hourLabel } from '../../../lib/menus/muscu';
import { tiredFor } from '../../../lib/menus/muscuSetup';
import { restAdvice } from '../../../lib/menus/muscuMontee';
import { WeekLine } from './MonteeCard';
import TexteEquilibre from '../../ui/TexteEquilibre';

const MEALS = ['petitdej', 'collation', 'dejeuner', 'pre', 'post', 'diner'];
const cap = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);

/** Temps écoulé qui avance chaque seconde. */
function useElapsed(since) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!since) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [since]);
  return since ? Math.max(0, (now - since) / 1000) : 0;
}

/** Silhouette verte de la maquette (tête et épaules), posée en bas à droite d'un panneau. */
const Silhouette = () => (
  <View pointerEvents="none" style={s.sil}>
    <View style={s.silHead} />
    <View style={s.silBody} />
  </View>
);

/** Semaine : lettre du jour puis rond de 32 px (largeur = hauteur, sans s'étirer sur la ligne). */
const WeekStrip = ({ days, style }) => (
  <View style={[s.wk, style]}>
    {days.map((d) => (
      <View key={d.key} style={s.wkCol} accessibilityLabel={d.label}>
        <Text style={[s.wkLab, d.state === 'today' && { color: A.ink }]}>{d.label}</Text>
        <View
          style={[
            s.wkCap,
            d.state === 'done' && { backgroundColor: A.green, borderColor: A.green },
            d.state === 'today' && { borderColor: MARCHE.terra, borderWidth: 2 },
            d.state === 'rest' && { backgroundColor: A.rest, borderColor: A.rest },
          ]}
        >
          {d.state === 'done' ? <Ionicons name="checkmark" size={18} color={MARCHE.surAccent} /> : null}
          {d.state === 'today' ? <View style={s.wkDot} /> : null}
        </View>
      </View>
    ))}
  </View>
);

/** Remonte le ScrollView parent (celui de MuscuScreen) tout en haut, sans accès à sa référence. */
function scrollParentToTop(node) {
  let el = node && (node.parentElement || node.parentNode);
  for (let i = 0; el && i < 12; i += 1) {
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ y: 0, animated: false });
      return;
    }
    el = el.parentElement || el.parentNode;
  }
}

function TodayPanelBody({ onOpenWorkout }) {
  const {
    t,
    lang,
    profile,
    program,
    regenerate,
    log,
    active,
    start,
    muscleName,
    dayName,
    exerciseById,
    recovery,
    weekdays: trainWeekdays,
    isTrainingDay,
    adaptDay,
    plan,
  } = useMuscu();
  const [picked, setPicked] = useState(null);
  const elapsed = useElapsed(active && active.startedAt);

  const suggested = useMemo(() => adaptDay(nextDay(program, log)), [program, log, adaptDay]);
  const day = adaptDay(program && program.days.find((d) => d.id === picked)) || suggested;
  const stats = useMemo(
    () => trainingStats(log, profile.trainDays || 3, dateKey(Date.now())),
    [log, profile.trainDays]
  );
  const todayIdx = (new Date().getDay() + 6) % 7;
  const restDay = !active && !!day && !picked && !isTrainingDay();

  const go = (d) => {
    start(d);
    onOpenWorkout();
  };

  // Lettres des jours (lundi 5 janvier 2026 : point de départ d'une semaine).
  const strip = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const done = !!stats.weekDays[i];
        const state = done
          ? 'done'
          : i === todayIdx
            ? 'today'
            : trainWeekdays.includes(i)
              ? 'planned'
              : 'rest';
        return {
          key: String(i),
          state,
          label: new Date(2026, 0, 5 + i)
            .toLocaleDateString(lang, { weekday: 'narrow' })
            .toUpperCase(),
        };
      }),
    [lang, stats.weekDays, todayIdx, trainWeekdays]
  );

  // Muscle le moins récupéré (encore des heures à attendre).
  const worst = useMemo(() => {
    const list = Object.entries(recovery || {})
      .map(([muscle, v]) => ({ muscle, ...v }))
      .filter((r) => r.hoursLeft > 0)
      .sort((a, b) => a.pct - b.pct);
    return list[0] || null;
  }, [recovery]);

  // Repas qui suit la séance dans la journée idéale.
  const mealAfter = useMemo(() => {
    const items = idealDay(profile);
    const i = items.findIndex((x) => x.kind === 'seance');
    if (i < 0) return null;
    return items.slice(i + 1).find((x) => MEALS.includes(x.kind)) || null;
  }, [profile]);

  const tired = useMemo(
    () => (day ? tiredFor(day, recovery || {}, exerciseById) : []),
    [day, recovery, exerciseById]
  );
  // Repos imposé : trop de muscles de la séance récupèrent encore -> repos conseillé, ou une autre séance.
  const advice = useMemo(
    () => restAdvice(day, plan ? plan.program : program, recovery),
    [day, plan, program, recovery]
  );
  const altDay = advice.alt;

  const nextWeekday = useMemo(() => {
    for (let n = 1; n <= 7; n++) {
      const w = (todayIdx + n) % 7;
      if (trainWeekdays.includes(w)) return w;
    }
    return null;
  }, [trainWeekdays, todayIdx]);

  const hello = t(
    new Date().getHours() < 18 ? 'muscu.av_today_helloDay' : 'muscu.av_today_helloEve'
  );

  const lines = (
    <>
      {mealAfter ? (
        <InfoLine first label={t('muscu.av_today_mealAfter')} value={hourLabel(mealAfter.at)} />
      ) : null}
      {worst ? (
        <InfoLine
          first={!mealAfter}
          label={t('muscu.av_today_recoveryOf', { muscle: cap(muscleName(worst.muscle)) })}
          value={t('muscu.av_today_hours', { n: worst.hoursLeft })}
        />
      ) : null}
    </>
  );

  // Séance en cours.
  if (active) {
    const all = active.exercises.reduce((n, x) => n + x.sets.length, 0);
    const done = active.exercises.reduce((n, x) => n + x.sets.filter((st) => st.done).length, 0);
    return (
      <View>
        <ScreenTitle small title={hello} subtitle={t('muscu.av_today_helloSub')} style={s.title} />
        <HeroCard style={s.hero}>
          <Text style={s.lab}>{t('muscu.av_today_inProgress')}</Text>
          <Text style={s.heroTitle} numberOfLines={2}>
            {dayName(active)}
          </Text>
          <View style={s.stats}>
            <Text style={s.statNum}>{clock(elapsed)}</Text>
            <Text style={s.statUnit}>{t('muscu.td_setsDone', { done, all })}</Text>
          </View>
          <BlackButton white label={t('muscu.av_today_resume')} onPress={onOpenWorkout} />
        </HeroCard>
        <WeekStrip days={strip} style={s.strip} />
        <View style={s.lines}>{lines}</View>
      </View>
    );
  }

  // Pas de programme.
  if (!day) {
    return (
      <View>
        <ScreenTitle small title={hello} subtitle={t('muscu.av_today_helloSub')} style={s.title} />
        <HeroCard style={s.hero}>
          <TexteEquilibre style={s.heroTitle}>{t('muscu.td_noProgram')}</TexteEquilibre>
          <TexteEquilibre style={s.statUnit}>{t('muscu.td_noProgramHint')}</TexteEquilibre>
          <View style={{ flex: 1 }} />
          <BlackButton white label={t('muscu.td_create')} onPress={() => regenerate()} />
        </HeroCard>
      </View>
    );
  }

  // Jour de repos.
  if (restDay) {
    const tomorrow = nextWeekday === (todayIdx + 1) % 7;
    const hour = hourLabel(profile.trainHour * 60);
    const nextLabel = tomorrow
      ? t('muscu.av_today_nextTomorrow', { hour })
      : nextWeekday !== null
        ? t('muscu.av_today_nextOn', {
            weekday: new Date(2026, 0, 5 + nextWeekday).toLocaleDateString(lang, {
              weekday: 'long',
            }),
            hour,
          })
        : t('muscu.av_today_next');
    return (
      <View style={s.restRoot}>
        <ScreenTitle
          small
          title={t('muscu.av_today_restDay')}
          subtitle={t('muscu.av_today_restSub')}
          style={s.title}
        />
        <View style={s.pan}>
          <View pointerEvents="none" style={s.panGlow} />
          <View pointerEvents="none" style={s.panRing} />
          <Silhouette />
          <Text style={s.panLab}>{t('muscu.av_today_recovery')}</Text>
          <TexteEquilibre style={s.panTitle}>{t('muscu.av_today_restTitle')}</TexteEquilibre>
        </View>
        <Card style={s.tips}>
          <InfoLine
            first
            label={t('muscu.av_today_sleep')}
            value={hourLabel(profile.sleepHour * 60)}
            style={s.tipLine}
          />
          <InfoLine
            label={t('muscu.av_today_water')}
            value={t('muscu.av_today_waterVal')}
            style={s.tipLine}
          />
          <InfoLine
            label={t('muscu.av_today_walk')}
            value={t('muscu.av_today_walkVal')}
            style={s.tipLine}
          />
        </Card>
        <Card style={s.next}>
          <View style={{ flex: 1 }}>
            <Text style={TYPE.label}>{nextLabel}</Text>
            <Text style={s.nextName} numberOfLines={1}>
              {dayName(day)}
            </Text>
          </View>
          <View style={s.chip}>
            <Text style={s.chipTxt} numberOfLines={1}>{t('muscu.av_today_min', { n: estimateMinutes(day) })}</Text>
          </View>
        </Card>
        <WeekStrip days={strip} style={s.strip} />
        <TextLink
          label={t('muscu.av_today_trainAnyway')}
          onPress={() => go(day)}
          style={s.anyway}
        />
      </View>
    );
  }

  // Séance du jour.
  return (
    <View>
      <ScreenTitle small title={hello} subtitle={t('muscu.av_today_helloSub')} style={s.title} />
      <HeroCard style={s.hero}>
        <Text style={s.lab}>{t('muscu.av_today_sessionOfDay')}</Text>
        <Text style={s.heroTitle} numberOfLines={2}>
          {dayName(day)}
        </Text>
        <View style={s.stats}>
          <Text style={s.statNum}>{estimateMinutes(day)}</Text>
          <Text style={s.statUnit}>{t('muscu.av_today_minutes')}</Text>
          <Text style={[s.statNum, s.statGap]}>{day.exercises.length}</Text>
          <Text style={s.statUnit}>
            {t('muscu.av_today_exercisesWord', { count: day.exercises.length })}
          </Text>
        </View>
        <BlackButton white label={t('muscu.av_today_start')} onPress={() => go(day)} />
      </HeroCard>
      <WeekStrip days={strip} style={s.strip} />
      <View style={s.lines}>{lines}</View>
      <WeekLine style={s.weekLine} />
      {tired.length ? (
        <View style={s.tired}>
          <TexteEquilibre style={TYPE.small}>
            {advice.kind !== 'go'
              ? t(
                  advice.groups.length === 1
                    ? `muscu.prog_rest_${advice.groups[0]}`
                    : 'muscu.prog_rest_many',
                  { h: advice.hours }
                )
              : t('muscu.v2_tired', {
                  muscles: tired.map((x) => muscleName(x.muscle)).join(', '),
                  h: Math.max(...tired.map((x) => x.hoursLeft)),
                })}
          </TexteEquilibre>
          {altDay ? (
            <TextLink
              label={t('muscu.v2_insteadDo', { name: dayName(altDay) })}
              onPress={() => setPicked(altDay.id)}
              style={s.tiredLink}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  // Le conteneur parent pose déjà la marge d'écran de 20 px.
  root: { marginHorizontal: 0 },
  title: { marginTop: ESPACE.m },
  hero: { height: 280, marginTop: 16, justifyContent: 'space-between' },
  lab: { color: A.greenLight, fontSize: 15, fontWeight: '600' },
  heroTitle: {
    color: '#fff',
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 4,
  },
  stats: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },
  statNum: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1.2,
    fontVariant: ['tabular-nums'],
  },
  statGap: { marginLeft: ESPACE.xl },
  statUnit: { color: A.greenLight, fontSize: 16, fontWeight: '500', marginLeft: 6 },
  strip: { marginTop: ESPACE.l },
  weekLine: { marginTop: ESPACE.m },
  wk: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  wkCol: { alignItems: 'center', alignSelf: 'flex-start', flex: 1, maxWidth: 44 },
  wkLab: { fontSize: 14, fontWeight: '600', color: A.muted },
  wkCap: {
    width: 32,
    height: 32,
    aspectRatio: 1,
    flexShrink: 0,
    borderRadius: 16,
    marginTop: 8,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: A.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wkDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: MARCHE.terra },
  lines: { marginTop: 6 },
  tired: { marginTop: ESPACE.m },
  tiredLink: { marginTop: 6 },
  // Jour de repos.
  restRoot: { paddingBottom: 24 },
  pan: {
    height: 170,
    marginTop: 16,
    borderRadius: RAYON.carte,
    overflow: 'hidden',
    backgroundColor: MARCHE.reussiFond,
    paddingHorizontal: ESPACE.xl,
    paddingTop: ESPACE.xl,
  },
  panGlow: {
    position: 'absolute',
    right: -70,
    top: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: selonMode('rgba(190,240,170,0.55)', 'rgba(215,242,92,0.08)'),
  },
  panRing: {
    position: 'absolute',
    right: -20,
    top: 20,
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1.5,
    borderColor: MARCHE.border,
  },
  panLab: { color: A.greenText, fontSize: 14, fontWeight: '600' },
  panTitle: {
    color: A.ink,
    fontSize: 30,
    lineHeight: 33,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 6,
    width: 150,
  },
  sil: { position: 'absolute', right: -14, bottom: 0, width: 120, height: 112, opacity: 0.9 },
  silHead: {
    position: 'absolute',
    left: 42,
    top: 0,
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: A.greenMid,
  },
  silBody: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 120,
    height: 67,
    borderTopLeftRadius: 60,
    borderTopRightRadius: 60,
    backgroundColor: A.greenMid,
  },
  tips: { marginTop: ESPACE.m, paddingHorizontal: ESPACE.l, paddingVertical: 0 },
  tipLine: { paddingHorizontal: 0 },
  next: {
    marginTop: ESPACE.m,
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 0,
    paddingHorizontal: ESPACE.l,
  },
  nextName: { ...TYPE.title, fontSize: 18, marginTop: 3 },
  chip: {
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: A.greenSoft,
    borderWidth: 1.5,
    borderColor: A.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipTxt: { color: A.greenText, ...TYPO.boutonPetit },
  anyway: { alignSelf: 'center', marginTop: ESPACE.l },
}));

export default function TodayPanel(props) {
  const rootRef = useRef(null);
  const { active } = useMuscu();
  const hasActive = !!active;

  // Onglet Séance affiché, ou séance terminée (le bilan recouvre l'écran) : retour en haut,
  // pour que « Jour de repos » ne reste pas sous le bandeau collant après « Fermer ».
  useEffect(() => {
    scrollParentToTop(rootRef.current);
  }, [hasActive]);

  return (
    <View ref={rootRef} collapsable={false} style={s.root}>
      <TodayPanelBody {...props} />
    </View>
  );
}
