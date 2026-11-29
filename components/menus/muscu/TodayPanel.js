// Onglet Séance de la section Muscu : la séance du jour en grand (ou celle en cours), la semaine, la
// dernière séance et un rappel des besoins du jour. Rendu dans le ScrollView de MuscuScreen.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { Card, Hero, Pill, Stat, H2, Bar, clock, T, MARCHE, muscleColor } from './kit';
import { Chip } from '../ui';
import {
  nextDay,
  estimateMinutes,
  trainingStats,
  sessionStats,
  dateKey,
} from '../../../lib/menus/muscuTraining';
import { muscuNeeds } from '../../../lib/menus/muscu';

const WhiteButton = ({ label, icon, onPress }) => (
  <TouchableOpacity
    style={s.white}
    onPress={onPress}
    activeOpacity={0.85}
    accessibilityRole="button"
  >
    {icon ? (
      <Ionicons name={icon} size={20} color={MARCHE.noir} style={{ marginRight: 8 }} />
    ) : null}
    <Text style={s.whiteTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
      {label}
    </Text>
  </TouchableOpacity>
);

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

export default function TodayPanel({ onOpenWorkout, onTab }) {
  const {
    t,
    lang,
    fmt,
    profile,
    program,
    regenerate,
    log,
    active,
    start,
    exName,
    muscleName,
    dayName,
    exerciseById,
  } = useMuscu();
  const [picked, setPicked] = useState(null);
  const elapsed = useElapsed(active && active.startedAt);

  const suggested = useMemo(() => nextDay(program, log), [program, log]);
  const day = (program && program.days.find((d) => d.id === picked)) || suggested;
  const stats = useMemo(
    () => trainingStats(log, profile.trainDays || 3, dateKey(Date.now())),
    [log, profile.trainDays]
  );
  const last = log.length ? log[log.length - 1] : null;
  const lastStats = last ? sessionStats(last) : null;
  const needs = useMemo(() => muscuNeeds(profile), [profile]);

  const go = (d) => {
    start(d);
    onOpenWorkout();
  };

  const muscles = day
    ? [...new Set(day.exercises.map((x) => (exerciseById(x.exId) || {}).muscle).filter(Boolean))]
    : [];
  const weekdays = useMemo(() => {
    // Lundi 5 janvier 2026 : point de départ d'une semaine pour les initiales des jours.
    return Array.from({ length: 7 }, (_, i) =>
      new Date(2026, 0, 5 + i).toLocaleDateString(lang, { weekday: 'narrow' })
    );
  }, [lang]);
  const todayIdx = (new Date().getDay() + 6) % 7;

  return (
    <View>
      {active ? (
        <Hero>
          <Pill dark icon="flash" label={t('muscu.td_inProgress')} />
          <Text style={s.heroTitle}>{dayName(active)}</Text>
          <Text style={s.heroClock}>{clock(elapsed)}</Text>
          {(() => {
            const all = active.exercises.reduce((n, x) => n + x.sets.length, 0);
            const done = active.exercises.reduce(
              (n, x) => n + x.sets.filter((st) => st.done).length,
              0
            );
            return (
              <>
                <Bar value={done} max={all || 1} color={MARCHE.vert} height={6} />
                <Text style={s.heroSub}>{t('muscu.td_setsDone', { done, all })}</Text>
              </>
            );
          })()}
          <WhiteButton label={t('muscu.td_resume')} icon="play" onPress={onOpenWorkout} />
        </Hero>
      ) : day ? (
        <Hero>
          <Text style={s.heroKicker}>
            {picked && picked !== suggested.id ? t('muscu.td_chosen') : t('muscu.td_next')}
          </Text>
          <Text style={s.heroTitle}>{dayName(day)}</Text>
          <View style={s.pills}>
            <Pill
              dark
              icon="time-outline"
              label={t('muscu.td_minutes', { n: estimateMinutes(day) })}
            />
            <Pill
              dark
              icon="barbell-outline"
              label={t('muscu.td_exercises', { count: day.exercises.length })}
            />
          </View>
          <View style={s.muscles}>
            {muscles.map((mu) => (
              <View key={mu} style={s.mDot}>
                <View style={[s.dot, { backgroundColor: muscleColor(mu) }]} />
                <Text style={s.mTxt}>{muscleName(mu)}</Text>
              </View>
            ))}
          </View>
          <View style={s.exList}>
            {day.exercises.slice(0, 5).map((x, i) => (
              <View key={`${x.exId}-${i}`} style={s.exRow}>
                <Text style={s.exNum}>{i + 1}</Text>
                <Text style={s.exName} numberOfLines={1}>
                  {exName(x.exId)}
                </Text>
                <Text style={s.exSets}>
                  {x.sets} x {x.repsMin === x.repsMax ? x.repsMin : `${x.repsMin}-${x.repsMax}`}
                  {exerciseById(x.exId)?.unit === 'sec' ? ' s' : ''}
                </Text>
              </View>
            ))}
            {day.exercises.length > 5 ? (
              <Text style={s.more}>{t('muscu.td_more', { count: day.exercises.length - 5 })}</Text>
            ) : null}
          </View>
          <WhiteButton label={t('muscu.td_start')} icon="play" onPress={() => go(day)} />
        </Hero>
      ) : (
        <Hero>
          <Ionicons name="barbell" size={34} color="#fff" />
          <Text style={s.heroTitle}>{t('muscu.td_noProgram')}</Text>
          <Text style={s.heroSub}>{t('muscu.td_noProgramHint')}</Text>
          <WhiteButton label={t('muscu.td_create')} icon="sparkles" onPress={() => regenerate()} />
        </Hero>
      )}

      {!active && program && program.days.length > 1 ? (
        <View style={{ marginTop: 14 }}>
          <Text style={s.label}>{t('muscu.td_other')}</Text>
          <View style={s.wrap}>
            {program.days.map((d) => (
              <Chip
                key={d.id}
                small
                label={dayName(d)}
                on={day && d.id === day.id}
                onPress={() => setPicked(d.id)}
              />
            ))}
            <Chip small icon="add" label={t('muscu.td_free')} onPress={() => go(null)} />
          </View>
        </View>
      ) : null}

      <H2>{t('muscu.td_week')}</H2>
      <Card>
        <View style={s.weekHead}>
          <Text style={s.weekBig}>
            {stats.thisWeek}
            <Text style={s.weekGoal}> / {stats.weekGoal}</Text>
          </Text>
          <Text style={s.weekLbl}>{t('muscu.td_sessionsWeek')}</Text>
        </View>
        <View style={s.days}>
          {weekdays.map((w, i) => (
            <View key={i} style={s.dayCol}>
              <View
                style={[
                  s.dayDot,
                  stats.weekDays[i] && s.dayOn,
                  i === todayIdx && !stats.weekDays[i] && s.dayToday,
                ]}
              >
                {stats.weekDays[i] ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
              </View>
              <Text style={[s.dayTxt, i === todayIdx && { color: T.ink, fontWeight: '800' }]}>
                {w}
              </Text>
            </View>
          ))}
        </View>
        <View style={s.statsRow}>
          <Stat
            icon="flame-outline"
            value={String(stats.streakWeeks)}
            label={t('muscu.td_streak', { count: stats.streakWeeks })}
          />
          <Stat
            icon="calendar-outline"
            value={String(stats.monthSessions)}
            label={t('muscu.td_month')}
          />
          <Stat icon="trophy-outline" value={String(stats.total)} label={t('muscu.td_total')} />
        </View>
      </Card>

      {last ? (
        <>
          <H2>{t('muscu.td_last')}</H2>
          <TouchableOpacity activeOpacity={0.8} onPress={() => onTab('progres')}>
            <Card>
              <Text style={s.lastTitle}>{dayName(last)}</Text>
              <Text style={s.lastDate}>
                {new Date(last.startedAt).toLocaleDateString(lang, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </Text>
              <View style={s.statsRow}>
                <Stat value={`${lastStats.minutes}`} label={t('muscu.td_min')} />
                <Stat value={`${lastStats.sets}`} label={t('muscu.td_sets')} />
                <Stat value={fmt(lastStats.volume, 0)} label={t('muscu.td_volume')} />
              </View>
            </Card>
          </TouchableOpacity>
        </>
      ) : null}

      {needs ? (
        <>
          <H2>{t('muscu.td_food')}</H2>
          <TouchableOpacity activeOpacity={0.8} onPress={() => onTab('nutrition')}>
            <Card style={s.food}>
              <View style={s.foodIcon}>
                <Ionicons name="nutrition-outline" size={22} color={T.brandDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.foodTitle}>
                  {t('muscu.kcal', { n: fmt(needs.kcal, 0) })}
                  {'  '}
                  <Text style={s.foodSub}>{t('muscu.td_protein', { n: needs.protein })}</Text>
                </Text>
                <Text style={s.foodHint}>{t('muscu.td_foodHint')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={T.faint} />
            </Card>
          </TouchableOpacity>
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  heroKicker: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  heroTitle: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 6, marginBottom: 10 },
  heroClock: {
    color: '#fff',
    fontSize: 44,
    fontWeight: '800',
    marginBottom: 12,
    fontVariant: ['tabular-nums'],
  },
  heroSub: { color: 'rgba(255,255,255,0.75)', fontSize: 14, marginTop: 8, lineHeight: 20 },
  pills: { flexDirection: 'row', flexWrap: 'wrap' },
  muscles: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  mDot: { flexDirection: 'row', alignItems: 'center', marginRight: 14, marginBottom: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  mTxt: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  exList: {
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.18)',
    paddingTop: 6,
  },
  exRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  exNum: {
    width: 22,
    color: 'rgba(255,255,255,0.45)',
    fontSize: 13,
    fontWeight: '800',
  },
  exName: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '600', marginRight: 8 },
  exSets: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '700' },
  more: { color: 'rgba(255,255,255,0.55)', fontSize: 13, marginTop: 4 },
  white: {
    marginTop: 18,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  whiteTxt: { color: MARCHE.noir, fontSize: 17, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700', color: T.muted, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  weekHead: { flexDirection: 'row', alignItems: 'baseline' },
  weekBig: { fontSize: 34, fontWeight: '800', color: T.ink },
  weekGoal: { fontSize: 20, fontWeight: '700', color: T.faint },
  weekLbl: { fontSize: 14, color: T.muted, marginLeft: 10, flex: 1 },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  dayCol: { alignItems: 'center', flex: 1 },
  dayDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOn: { backgroundColor: MARCHE.vert },
  dayToday: { borderWidth: 2, borderColor: MARCHE.vert, backgroundColor: '#fff' },
  dayTxt: { fontSize: 12, color: T.muted, marginTop: 5, fontWeight: '600' },
  statsRow: {
    flexDirection: 'row',
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: T.border,
    paddingTop: 10,
  },
  lastTitle: { fontSize: 17, fontWeight: '800', color: T.ink },
  lastDate: { fontSize: 13, color: T.muted, marginTop: 2 },
  food: { flexDirection: 'row', alignItems: 'center' },
  foodIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  foodTitle: { fontSize: 18, fontWeight: '800', color: T.ink },
  foodSub: { fontSize: 14, fontWeight: '600', color: T.muted },
  foodHint: { fontSize: 13, color: T.muted, marginTop: 2 },
});
