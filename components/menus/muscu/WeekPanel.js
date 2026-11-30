// Volet « Ma semaine » de la section Muscu : les 7 jours comme la semaine des recettes, et pour le jour choisi
// tout ce qu'il y a à faire, dans l'ordre : la séance (exercices, séries, répétitions, charge) ou le repos, puis
// la journée heure par heure (réveil, repas en grammes, séance, coucher). Rendu dans le ScrollView de MuscuScreen.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import NutritionPanel from './NutritionPanel';
import ExerciseDetail from './ExerciseDetail';
import { AnimPoster } from './AnimLoop';
import { animFor } from '../../../lib/menus/muscuAnim';
import { A, TYPE, Card, BlackButton, TextLink, InfoLine } from './kit';
import {
  nextDay,
  suggestSets,
  dateKey,
  weekPlan,
  estimateMinutes,
} from '../../../lib/menus/muscuTraining';
import { hourLabel } from '../../../lib/menus/muscu';

const DAY_MS = 86400000;

/** Lundi de la semaine du jour donné ('AAAA-MM-JJ', midi local) et index du jour (lundi = 0). */
function weekBase(today) {
  const [y, mo, d] = String(today).split('-').map(Number);
  const now = y ? new Date(y, mo - 1, d, 12) : new Date();
  const todayIdx = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayIdx, 12);
  return { todayIdx, monday: monday.getTime() };
}

const DayPill = memo(function DayPill({ label, selected, today, state, onPress, a11y }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      style={[s.pill, selected && s.pillOn]}
    >
      <Text style={[s.pillTxt, selected && { color: '#fff' }]}>{label}</Text>
      <View style={s.pillIcon}>
        {state === 'done' ? (
          <Ionicons name="checkmark-circle" size={16} color={selected ? '#fff' : A.green} />
        ) : state === 'train' ? (
          <Ionicons name="barbell-outline" size={16} color={selected ? '#fff' : A.greenDark} />
        ) : (
          <View style={[s.restDot, selected && { backgroundColor: 'rgba(255,255,255,0.5)' }]} />
        )}
      </View>
      {today && !selected ? <View style={s.todayMark} /> : null}
    </TouchableOpacity>
  );
});

export default function WeekPanel({ onOpenWorkout }) {
  const {
    t,
    profile,
    program,
    log,
    active,
    start,
    dayName,
    exName,
    weekdays,
    whereOf,
    snapFor,
    fmt,
    regenerate,
    exerciseById,
    today,
  } = useMuscu();
  // Recalculé à minuit et au retour dans l'app (today vient du contexte).
  const { todayIdx, monday } = useMemo(() => weekBase(today), [today]);
  const [sel, setSel] = useState(todayIdx);
  const [detail, setDetail] = useState(null);

  // Séances déjà faites cette semaine, par jour.
  const doneByDay = useMemo(() => {
    const out = {};
    for (const x of Array.isArray(log) ? log : []) {
      for (let i = 0; i < 7; i++) {
        if (x.date === dateKey(monday + i * DAY_MS)) out[i] = x;
      }
    }
    return out;
  }, [log, monday]);

  // Séance prévue pour chaque jour d'entraînement à venir : la suivante du programme, puis la rotation.
  const planned = useMemo(
    () => weekPlan(program, log, weekdays, todayIdx, doneByDay),
    [program, log, weekdays, todayIdx, doneByDay]
  );

  useEffect(() => {
    setSel(todayIdx);
  }, [todayIdx, monday]);

  const isToday = sel === todayIdx;
  const isPast = sel < todayIdx;
  const done = doneByDay[sel] || null;
  const session = planned[sel] || null;
  const isTrainDay = weekdays.includes(sel) || !!done;
  const dayLabel = t(`days.long.${sel}`);

  // Séries prescrites de la séance prévue (charges calées sur le matériel du lieu).
  const lines = useMemo(() => {
    if (!session) return [];
    const snap = snapFor(whereOf(session));
    return session.exercises.map((p) => {
      const sets = suggestSets(log, p, snap, profile);
      const first = sets[0] || {};
      return { p, n: sets.length || p.sets || 3, reps: first.reps || p.repsMin, kg: first.kg };
    });
  }, [session, log, snapFor, whereOf, profile]);

  const go = () => {
    start(session);
    onOpenWorkout();
  };

  const pills = Array.from({ length: 7 }, (_, i) => (
    <DayPill
      key={i}
      label={t(`days.short.${i}`)}
      a11y={t(`days.long.${i}`)}
      selected={i === sel}
      today={i === todayIdx}
      state={doneByDay[i] ? 'done' : weekdays.includes(i) ? 'train' : 'rest'}
      onPress={() => setSel(i)}
    />
  ));

  let sessionBlock = null;
  if (isToday && active) {
    sessionBlock = (
      <Card style={s.card}>
        <Text style={TYPE.label}>{t('muscu.av_today_inProgress')}</Text>
        <Text style={s.sessionName}>{dayName(active)}</Text>
        <BlackButton label={t('muscu.av_today_resume')} onPress={onOpenWorkout} style={s.btn} />
      </Card>
    );
  } else if (done) {
    sessionBlock = (
      <Card style={s.card}>
        <View style={s.row}>
          <Ionicons name="checkmark-circle" size={22} color={A.green} />
          <Text style={[TYPE.label, { marginLeft: 8 }]}>{t('muscu.wk_done')}</Text>
        </View>
        <Text style={s.sessionName}>{dayName(done)}</Text>
        <View style={s.exList}>
          {done.exercises.map((x, i) => {
            const sets = x.sets.filter((st) => st.done);
            const first = sets[0] || {};
            const sec = (exerciseById(x.exId) || {}).unit === 'sec';
            // Séries toutes pareilles : « 3 séries de 10 répétitions à 20 kg » ; sinon chaque série faite.
            const same = sets.every(
              (st) => st.reps === first.reps && (st.kg || 0) === (first.kg || 0)
            );
            const one = (st) => {
              const r = sec ? t('muscu.wk_sec', { n: st.reps }) : String(st.reps);
              if (st.kg > 0) return `${fmt(st.kg)} kg x ${r}`;
              return sec ? r : `${t('muscu.wk_bw')} x ${r}`;
            };
            return (
              <TouchableOpacity
                key={`${x.exId}-${i}`}
                activeOpacity={0.8}
                accessibilityRole="button"
                onPress={() => setDetail(x.exId)}
                style={[s.exRow, i > 0 && s.exSep]}
              >
                <Text style={s.exNum}>{i + 1}</Text>
                <AnimPoster anim={animFor(x.exId)} style={s.poster} />
                <View style={{ flex: 1 }}>
                  <Text style={s.exName} numberOfLines={2}>
                    {exName(x.exId)}
                  </Text>
                  {sets.length && same ? (
                    <Text style={s.exSets}>
                      {t(sec ? 'muscu.wk_setsSec' : 'muscu.wk_sets', {
                        n: sets.length,
                        reps: first.reps,
                      })}
                      {first.kg > 0 ? t('muscu.wk_atKg', { kg: fmt(first.kg) }) : ''}
                    </Text>
                  ) : sets.length ? (
                    <Text style={s.exSets}>{sets.map(one).join(', ')}</Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>
    );
  } else if (!program || !program.days.length) {
    sessionBlock = (
      <Card style={s.card}>
        <Text style={s.sessionName}>{t('muscu.td_noProgram')}</Text>
        <BlackButton label={t('muscu.td_create')} onPress={() => regenerate()} style={s.btn} />
      </Card>
    );
  } else if (session) {
    sessionBlock = (
      <Card style={s.card}>
        <Text style={TYPE.label}>
          {isPast
            ? t('muscu.wk_missed')
            : t('muscu.wk_sessionAt', { hour: hourLabel(profile.trainHour * 60) })}
        </Text>
        <Text style={s.sessionName}>{dayName(session)}</Text>
        <Text style={s.sessionMeta}>
          {t('muscu.wk_sessionMeta', {
            // Même durée que Programme et la journée heure par heure (durée estimée de la séance).
            min: estimateMinutes(session),
            count: session.exercises.length,
          })}
        </Text>
        <View style={s.exList}>
          {lines.map(({ p, n, reps, kg }, i) => (
            <TouchableOpacity
              key={`${p.exId}-${i}`}
              activeOpacity={0.8}
              accessibilityRole="button"
              onPress={() => setDetail(p.exId)}
              style={[s.exRow, i > 0 && s.exSep]}
            >
              <Text style={s.exNum}>{i + 1}</Text>
              <AnimPoster anim={animFor(p.exId)} style={s.poster} />
              <View style={{ flex: 1 }}>
                <Text style={s.exName} numberOfLines={2}>
                  {exName(p.exId)}
                </Text>
                <Text style={s.exSets}>
                  {t(
                    (exerciseById(p.exId) || {}).unit === 'sec'
                      ? 'muscu.wk_setsSec'
                      : 'muscu.wk_sets',
                    { n, reps }
                  )}
                  {kg > 0 ? `${t('muscu.wk_atKg', { kg: fmt(kg) })}` : ''}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
        {isToday ? <BlackButton label={t('muscu.wk_start')} onPress={go} style={s.btn} /> : null}
      </Card>
    );
  } else {
    sessionBlock = (
      <Card style={s.card}>
        <Text style={TYPE.label}>{t('muscu.av_today_recovery')}</Text>
        <Text style={s.sessionName}>{t('muscu.av_today_restSub')}</Text>
        <View style={{ marginTop: 6 }}>
          <InfoLine
            first
            label={t('muscu.av_today_sleep')}
            value={hourLabel(profile.sleepHour * 60)}
          />
          <InfoLine label={t('muscu.av_today_water')} value={t('muscu.av_today_waterVal')} />
          <InfoLine label={t('muscu.av_today_walk')} value={t('muscu.av_today_walkVal')} />
        </View>
        {isToday && program && program.days.length ? (
          <TextLink
            label={t('muscu.av_today_trainAnyway')}
            onPress={() => {
              start(nextDay(program, log));
              onOpenWorkout();
            }}
            style={s.anyway}
          />
        ) : null}
      </Card>
    );
  }

  return (
    <View>
      <View style={s.pills}>{pills}</View>
      <Text style={s.dayTitle}>{dayLabel}</Text>
      <Text style={s.daySub}>
        {isToday ? `${t('muscu.av_st_today')} · ` : ''}
        {isTrainDay ? t('muscu.trainDay') : t('muscu.restDay')}
      </Text>
      {sessionBlock}
      <View style={{ height: 18 }} />
      <NutritionPanel
        dayTraining={isTrainDay}
        isToday={isToday}
        dayLabel={dayLabel}
        sessionDay={session || done || undefined}
      />
      <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  pills: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  pill: {
    flex: 1,
    marginHorizontal: 3,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  pillOn: { backgroundColor: A.ink },
  pillTxt: { fontSize: 13, fontWeight: '700', color: A.ink },
  pillIcon: { height: 18, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  restDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: A.line },
  todayMark: {
    position: 'absolute',
    bottom: 4,
    width: 16,
    height: 3,
    borderRadius: 2,
    backgroundColor: A.green,
  },
  dayTitle: { ...TYPE.title, fontSize: 26, lineHeight: 31, marginTop: 20 },
  daySub: { fontSize: 14, color: A.muted, marginTop: 2, marginBottom: 12 },
  card: { paddingVertical: 18, paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center' },
  sessionName: { ...TYPE.title, fontSize: 21, lineHeight: 26, marginTop: 4 },
  sessionMeta: { fontSize: 14, color: A.muted, marginTop: 2 },
  exList: { marginTop: 12 },
  exRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10 },
  exSep: { borderTopWidth: 1, borderTopColor: A.line },
  exNum: { width: 24, fontSize: 14, fontWeight: '700', color: A.greenDark, marginTop: 1 },
  poster: { marginRight: 12 },
  exName: { fontSize: 15, fontWeight: '700', color: A.ink, lineHeight: 20 },
  exSets: { fontSize: 13.5, color: A.muted, marginTop: 2 },
  btn: { marginTop: 14 },
  anyway: { alignSelf: 'center', marginTop: 12 },
});
