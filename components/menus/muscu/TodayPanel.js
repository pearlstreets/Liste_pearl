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
import { muscuNeeds, hourLabel } from '../../../lib/menus/muscu';
import { tiredFor, sleepDuration } from '../../../lib/menus/muscuSetup';

const AMBER = '#E0A21E';
const RED = '#D9534F';
const recColor = (pct) => (pct >= 0.8 ? MARCHE.vert : pct >= 0.5 ? AMBER : RED);
const cap = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
const REST_TIPS = [
  ['water-outline', 'muscu.v2_restTip1'],
  ['bed-outline', 'muscu.v2_restTip2'],
  ['walk-outline', 'muscu.v2_restTip3'],
];

const WhiteButton = ({ label, icon, onPress, ghost }) => (
  <TouchableOpacity
    style={[s.white, ghost && s.ghost]}
    onPress={onPress}
    activeOpacity={0.85}
    accessibilityRole="button"
  >
    {icon ? (
      <Ionicons
        name={icon}
        size={20}
        color={ghost ? '#fff' : MARCHE.noir}
        style={{ marginRight: 8 }}
      />
    ) : null}
    <Text
      style={[s.whiteTxt, ghost && { color: '#fff' }]}
      numberOfLines={2}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
    >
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
    recovery,
    weekdays: trainWeekdays,
    isTrainingDay,
    bestHours,
    whereOf,
    patchProfile,
  } = useMuscu();
  const [picked, setPicked] = useState(null);
  const [allRec, setAllRec] = useState(false);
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

  // Jour de repos : prochain jour d'entraînement de la semaine.
  const restDay = !active && !!day && !picked && !isTrainingDay();
  const nextWeekday = useMemo(() => {
    for (let n = 1; n <= 7; n++) {
      const w = (todayIdx + n) % 7;
      if (trainWeekdays.includes(w)) return w;
    }
    return null;
  }, [trainWeekdays, todayIdx]);
  const longDay = (w) =>
    cap(new Date(2026, 0, 5 + w).toLocaleDateString(lang, { weekday: 'long' }));

  // Récupération : muscles du moins au plus reposé.
  const recList = useMemo(
    () =>
      Object.entries(recovery || {})
        .map(([muscle, v]) => ({ muscle, ...v }))
        .sort((a, b) => a.pct - b.pct),
    [recovery]
  );
  const tired = useMemo(
    () => (day ? tiredFor(day, recovery || {}, exerciseById) : []),
    [day, recovery, exerciseById]
  );
  const altDay = useMemo(
    () =>
      tired.length && program
        ? program.days.find(
            (d) =>
              d.id !== day.id &&
              d.exercises.length &&
              !tiredFor(d, recovery || {}, exerciseById).length
          ) || null
        : null,
    [tired, program, day, recovery, exerciseById]
  );
  // Horaire mis en avant : celui choisi s'il fait partie des meilleurs, sinon le meilleur.
  const best =
    bestHours && bestHours.length
      ? bestHours.find((b) => b.hour === profile.trainHour) || bestHours[0]
      : null;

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
      ) : restDay ? (
        <Hero>
          <View style={s.moon}>
            <Ionicons name="moon" size={26} color="#fff" />
          </View>
          <Text style={s.heroTitle}>{t('muscu.v2_restDay')}</Text>
          <Text style={[s.heroSub, { marginTop: 0 }]}>{t('muscu.v2_restDayHint')}</Text>
          <View style={s.tips}>
            {REST_TIPS.map(([icon, key]) => (
              <View key={key} style={s.tip}>
                <Ionicons name={icon} size={17} color="rgba(255,255,255,0.8)" />
                <Text style={s.tipTxt}>{t(key)}</Text>
              </View>
            ))}
          </View>
          {nextWeekday !== null ? (
            <Text style={s.nextLine}>
              {t('muscu.v2_nextSession', { weekday: longDay(nextWeekday), name: dayName(day) })}
            </Text>
          ) : null}
          <WhiteButton
            ghost
            label={t('muscu.v2_trainAnyway')}
            icon="play"
            onPress={() => go(day)}
          />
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
            {profile.place === 'mixte' ? (
              <Pill
                dark
                icon={whereOf(day) === 'salle' ? 'business-outline' : 'home-outline'}
                label={t(`muscu.v2_${whereOf(day)}`)}
              />
            ) : null}
          </View>
          {tired.length ? (
            <View style={s.warn}>
              <View style={s.warnRow}>
                <Ionicons name="alert-circle" size={16} color={AMBER} />
                <Text style={s.warnTxt}>
                  {t('muscu.v2_tired', {
                    muscles: tired.map((x) => muscleName(x.muscle)).join(', '),
                    h: Math.max(...tired.map((x) => x.hoursLeft)),
                  })}
                </Text>
              </View>
              {altDay ? (
                <TouchableOpacity
                  onPress={() => setPicked(altDay.id)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  style={s.warnChip}
                >
                  <Ionicons name="swap-horizontal" size={14} color={MARCHE.noir} />
                  <Text style={s.warnChipTxt} numberOfLines={1}>
                    {t('muscu.v2_insteadDo', { name: dayName(altDay) })}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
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

      <H2
        right={
          recList.length > 6 ? (
            <TouchableOpacity onPress={() => setAllRec((v) => !v)} hitSlop={8}>
              <Text style={s.link}>{allRec ? t('muscu.v2_seeLess') : t('muscu.v2_seeAll')}</Text>
            </TouchableOpacity>
          ) : null
        }
      >
        {t('muscu.v2_recovery')}
      </H2>
      <Card>
        {recList.length ? (
          (allRec ? recList : recList.slice(0, 6)).map((r, i) => (
            <View key={r.muscle} style={[s.recRow, i > 0 && s.recBorder]}>
              <View style={s.recTop}>
                <View style={[s.dot, { backgroundColor: muscleColor(r.muscle) }]} />
                <Text style={s.recName} numberOfLines={1}>
                  {muscleName(r.muscle)}
                </Text>
                <Text
                  style={[s.recState, { color: r.hoursLeft > 0 ? recColor(r.pct) : MARCHE.vert }]}
                >
                  {r.hoursLeft > 0
                    ? t('muscu.v2_hoursLeft', { n: r.hoursLeft })
                    : t('muscu.v2_ready')}
                </Text>
              </View>
              <Bar value={r.pct} max={1} color={recColor(r.pct)} height={6} />
            </View>
          ))
        ) : (
          <View style={s.recEmpty}>
            <View style={s.recEmptyIcon}>
              <Ionicons name="leaf-outline" size={20} color={MARCHE.vert} />
            </View>
            <Text style={s.recEmptyTxt}>{t('muscu.v2_allRested')}</Text>
          </View>
        )}
      </Card>

      {best ? (
        <>
          <H2>{t('muscu.v2_bestTime')}</H2>
          <Card>
            <View style={s.bestTop}>
              <Text style={s.bestBig}>{hourLabel(best.hour * 60)}</Text>
              <Text style={s.bestWhy}>{t(`muscu.v2_why_${best.why}`)}</Text>
            </View>
            {bestHours.length > 1 ? (
              <View style={s.bestOthers}>
                <Text style={s.bestOthersLbl}>{t('muscu.v2_alsoGood')}</Text>
                {bestHours
                  .filter((b) => b !== best)
                  .slice(0, 2)
                  .map((b) => (
                    <Pill key={b.hour} icon="time-outline" label={hourLabel(b.hour * 60)} />
                  ))}
              </View>
            ) : null}
            <View style={s.bed}>
              <Ionicons name="moon-outline" size={15} color={T.muted} />
              <Text style={s.bedTxt}>
                {t('muscu.v2_bedtime', {
                  hour: hourLabel(profile.sleepHour * 60),
                  n: sleepDuration(profile.sleepHour, profile.wakeHour),
                })}
              </Text>
            </View>
            {profile.trainHour === best.hour ? (
              <View style={s.bestOk}>
                <Ionicons name="checkmark-circle" size={17} color={MARCHE.vert} />
                <Text style={s.bestOkTxt}>{t('muscu.v2_usingThis')}</Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => patchProfile({ trainHour: best.hour })}
                activeOpacity={0.85}
                accessibilityRole="button"
                style={s.bestBtn}
              >
                <Ionicons name="alarm-outline" size={17} color="#fff" />
                <Text style={s.bestBtnTxt}>{t('muscu.v2_useThis')}</Text>
              </TouchableOpacity>
            )}
          </Card>
        </>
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
                  !stats.weekDays[i] && trainWeekdays.includes(i) && s.dayPlanned,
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
  whiteTxt: {
    color: MARCHE.noir,
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
    textAlign: 'center',
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  moon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  tips: { marginTop: 14 },
  tip: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  tipTxt: {
    flex: 1,
    color: 'rgba(255,255,255,0.85)',
    fontSize: 14,
    marginLeft: 10,
    lineHeight: 19,
  },
  nextLine: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  warn: {
    backgroundColor: 'rgba(224,162,30,0.14)',
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
  },
  warnRow: { flexDirection: 'row', alignItems: 'center' },
  warnTxt: {
    flex: 1,
    color: '#F3C969',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 8,
    lineHeight: 18,
  },
  warnChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
  },
  warnChipTxt: { color: MARCHE.noir, fontSize: 13, fontWeight: '700', marginLeft: 5 },
  link: { fontSize: 14, fontWeight: '700', color: T.brandDark },
  recRow: { paddingVertical: 10 },
  recBorder: { borderTopWidth: 1, borderTopColor: T.border },
  recTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  recName: { flex: 1, fontSize: 15, fontWeight: '700', color: T.ink },
  recState: { fontSize: 13, fontWeight: '700' },
  recEmpty: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  recEmptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E8F6EA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  recEmptyTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink },
  bestTop: { flexDirection: 'row', alignItems: 'center' },
  bestBig: { fontSize: 40, fontWeight: '800', color: T.ink, marginRight: 14 },
  bestWhy: { flex: 1, fontSize: 14, color: T.muted, lineHeight: 19 },
  bestOthers: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 10 },
  bestOthersLbl: { fontSize: 13, color: T.muted, marginRight: 8 },
  bed: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.border,
  },
  bedTxt: { flex: 1, fontSize: 14, color: T.muted, marginLeft: 8 },
  bestBtn: {
    marginTop: 14,
    height: 46,
    borderRadius: 23,
    backgroundColor: MARCHE.noir,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bestBtnTxt: { color: '#fff', fontSize: 15, fontWeight: '800', marginLeft: 8 },
  bestOk: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  bestOkTxt: { fontSize: 14, fontWeight: '700', color: MARCHE.vert, marginLeft: 6 },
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
  // Jour d'entraînement prévu, pas encore fait.
  dayPlanned: {
    backgroundColor: T.brandSoft,
    borderWidth: 1.5,
    borderColor: MARCHE.vert,
    borderStyle: 'dashed',
  },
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
