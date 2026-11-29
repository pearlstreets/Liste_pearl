// Panneau Progrès de la section Muscu : semaine en cours, séries par muscle, records, poids de corps et
// historique des séances. Rendu dans le ScrollView du parent : pas de défilement vertical ici.
import React, { memo, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { GhostButton } from '../ui';
import { useMuscu } from './MuscuContext';
import { Card, Hero, Stat, Bar, Sheet, H2, MuscleTag, muscleColor, T, MARCHE, ask } from './kit';
import ExerciseDetail, { shortDate } from './ExerciseDetail';
import {
  trainingStats,
  records,
  sessionStats,
  WEEKLY_SETS,
} from '../../../lib/menus/muscuTraining';
import { MUSCLES, exerciseById } from '../../../lib/menus/muscuExercises';

const BAR_MAX = 24;
// Lundi 1er janvier 2024 : sert à obtenir les initiales localisées des jours, lundi d'abord.
const MONDAY = Date.UTC(2024, 0, 1, 12);

/** Date 'AAAA-MM-JJ' en libellé long localisé (« samedi 28 novembre »). */
const longDate = (key, lang) => {
  const d = new Date(`${key}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? key
    : d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' });
};

/** Une ligne de l'historique. */
const SessionRow = memo(function SessionRow({ session, onPress, last }) {
  const { t, dayName, fmt, lang } = useMuscu();
  const st = sessionStats(session);
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={[s.histRow, !last && s.divider]}
    >
      <View style={s.histIcon}>
        <Ionicons name="barbell-outline" size={18} color={T.brandDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.histTitle} numberOfLines={1}>
          {dayName(session)}
        </Text>
        <Text style={s.histDate} numberOfLines={1}>
          {longDate(session.date, lang)}
        </Text>
        <Text style={s.histMeta} numberOfLines={1}>
          {[
            t('muscu.pr_minutes', { n: st.minutes }),
            t('muscu.pr_sets', { count: st.sets }),
            st.volume > 0 ? t('muscu.kg', { n: fmt(st.volume, 0) }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={T.faint} />
    </TouchableOpacity>
  );
});

export default function ProgressPanel() {
  const { t, log, profile, exName, muscleName, dayName, removeSession, fmt, lang } = useMuscu();
  const [detail, setDetail] = useState(null);
  const [openId, setOpenId] = useState(null);

  const stats = useMemo(
    () => trainingStats(log, (profile && profile.trainDays) || 3),
    [log, profile]
  );
  const recs = useMemo(
    () =>
      [...records(log).entries()]
        .filter(([id, r]) => r.oneRm > 0 && exerciseById(id))
        .sort((a, b) => b[1].oneRm - a[1].oneRm)
        .slice(0, 8),
    [log]
  );
  const history = useMemo(() => [...(log || [])].sort((a, b) => b.startedAt - a.startedAt), [log]);
  const dayLetters = useMemo(
    () =>
      [0, 1, 2, 3, 4, 5, 6].map((i) =>
        new Date(MONDAY + i * 86400000).toLocaleDateString(lang, { weekday: 'narrow' })
      ),
    [lang]
  );

  const volumeLabel = (kg) =>
    kg >= 1000 ? t('muscu.pr_tons', { n: fmt(kg / 1000, 1) }) : t('muscu.kg', { n: fmt(kg, 0) });

  const opened = openId ? history.find((x) => x.id === openId) : null;

  const confirmDelete = () => {
    if (!opened) return;
    const id = opened.id;
    ask(t('muscu.pr_deleteTitle'), t('muscu.pr_deleteText'), [
      { text: t('muscu.pr_cancel'), style: 'cancel' },
      {
        text: t('muscu.pr_deleteConfirm'),
        style: 'destructive',
        onPress: () => {
          setOpenId(null);
          removeSession(id);
        },
      },
    ]);
  };

  if (!log || !log.length) {
    return (
      <View>
        <Hero style={s.emptyHero}>
          <View style={s.emptyIcon}>
            <Ionicons name="trending-up" size={30} color="#fff" />
          </View>
          <Text style={s.emptyTitle}>{t('muscu.pr_emptyTitle')}</Text>
          <Text style={s.emptyText}>{t('muscu.pr_emptyText')}</Text>
        </Hero>
        <WeightCard />
      </View>
    );
  }

  const weekDone = stats.thisWeek >= stats.weekGoal;

  return (
    <View>
      {/* Semaine en cours */}
      <Hero>
        <Text style={s.heroKicker}>{t('muscu.pr_thisWeek')}</Text>
        <View style={s.heroRow}>
          <Text style={s.heroBig}>{stats.thisWeek}</Text>
          <Text style={s.heroGoal}>{` / ${stats.weekGoal}`}</Text>
          <Text style={s.heroUnit}>{t('muscu.pr_sessionsWord', { count: stats.weekGoal })}</Text>
        </View>
        <Text style={s.heroSub}>
          {weekDone
            ? t('muscu.pr_weekDone')
            : t('muscu.pr_weekLeft', { count: stats.weekGoal - stats.thisWeek })}
        </Text>
        <View style={s.dots}>
          {stats.weekDays.map((on, i) => (
            <View key={i} style={s.dotCol}>
              <View style={[s.dot, on && s.dotOn]}>
                {on ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
              </View>
              <Text style={[s.dotTxt, on && { color: '#fff' }]}>{dayLetters[i]}</Text>
            </View>
          ))}
        </View>
      </Hero>

      <Card style={s.statsCard}>
        <Stat
          icon="flame-outline"
          value={String(stats.streakWeeks)}
          label={t('muscu.pr_streak', { count: stats.streakWeeks })}
        />
        <View style={s.vSep} />
        <Stat
          icon="calendar-outline"
          value={String(stats.monthSessions)}
          label={t('muscu.pr_month')}
        />
        <View style={s.vSep} />
        <Stat
          icon="barbell-outline"
          value={volumeLabel(stats.weekVolume)}
          label={t('muscu.pr_weekVolume')}
        />
      </Card>

      {/* Séries par muscle */}
      <H2>{t('muscu.pr_setsTitle')}</H2>
      <Card>
        <Text style={s.hint}>
          {t('muscu.pr_setsHint', { min: WEEKLY_SETS.min, max: WEEKLY_SETS.max })}
        </Text>
        {MUSCLES.map((m, i) => {
          const v = stats.muscleSets[m] || 0;
          const ok = v >= WEEKLY_SETS.min;
          return (
            <View key={m} style={[s.muscleRow, i === MUSCLES.length - 1 && { marginBottom: 0 }]}>
              <View style={s.muscleHead}>
                <View style={[s.muscleDot, { backgroundColor: muscleColor(m) }]} />
                <Text style={s.muscleName} numberOfLines={1}>
                  {muscleName(m)}
                </Text>
                <Text style={[s.muscleVal, ok && { color: T.brandDark }]}>
                  {t('muscu.pr_setsValue', { n: v })}
                </Text>
              </View>
              <Bar
                value={v}
                max={BAR_MAX}
                color={muscleColor(m)}
                height={10}
                marks={[WEEKLY_SETS.min, WEEKLY_SETS.max]}
              />
            </View>
          );
        })}
      </Card>

      {/* Records */}
      {recs.length ? (
        <>
          <H2>{t('muscu.pr_records')}</H2>
          <Card style={{ paddingVertical: 4 }}>
            {recs.map(([id, r], i) => {
              const ex = exerciseById(id);
              return (
                <TouchableOpacity
                  key={id}
                  onPress={() => setDetail(id)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  style={[s.recRow, i < recs.length - 1 && s.divider]}
                >
                  <View style={[s.recRank, i === 0 && s.recRankTop]}>
                    {i === 0 ? (
                      <Ionicons name="trophy" size={16} color="#fff" />
                    ) : (
                      <Text style={s.recRankTxt}>{i + 1}</Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.recName} numberOfLines={1}>
                      {exName(id)}
                    </Text>
                    <View style={s.recMetaRow}>
                      <MuscleTag muscle={ex.muscle} label={muscleName(ex.muscle)} small />
                      <Text style={s.recMeta} numberOfLines={1}>
                        {`${t('muscu.pr_bestSet', { kg: fmt(r.kg), reps: r.reps })} · ${shortDate(
                          r.date,
                          lang
                        )}`}
                      </Text>
                    </View>
                  </View>
                  <View style={s.recRight}>
                    <Text style={s.recRm}>{fmt(r.oneRm, 0)}</Text>
                    <Text style={s.recRmLbl}>{t('muscu.pr_oneRm')}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </Card>
        </>
      ) : null}

      <WeightCard />

      {/* Historique */}
      <H2>{t('muscu.pr_history')}</H2>
      <Card style={{ paddingVertical: 4 }}>
        {history.map((x, i) => (
          <SessionRow
            key={x.id}
            session={x}
            last={i === history.length - 1}
            onPress={() => setOpenId(x.id)}
          />
        ))}
      </Card>

      <Sheet
        visible={!!opened}
        onClose={() => setOpenId(null)}
        title={opened ? dayName(opened) : ''}
        full
      >
        {opened ? <SessionDetail session={opened} onDelete={confirmDelete} /> : null}
      </Sheet>
      <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
    </View>
  );
}

/** Détail d'une séance passée : résumé puis chaque exercice et ses séries. */
function SessionDetail({ session, onDelete }) {
  const { t, exName, fmt, lang } = useMuscu();
  const st = sessionStats(session);
  return (
    <View style={{ paddingBottom: 16 }}>
      <Text style={s.detailDate}>{longDate(session.date, lang)}</Text>
      <View style={s.detailStats}>
        <Stat icon="time-outline" value={String(st.minutes)} label={t('muscu.pr_minLabel')} />
        <Stat icon="layers-outline" value={String(st.sets)} label={t('muscu.pr_setsLabel')} />
        <Stat
          icon="barbell-outline"
          value={st.volume >= 1000 ? fmt(st.volume / 1000, 1) : fmt(st.volume, 0)}
          label={st.volume >= 1000 ? t('muscu.pr_volumeTons') : t('muscu.pr_volumeKg')}
        />
      </View>
      {session.exercises.map((x, i) => {
        const ex = exerciseById(x.exId);
        const sec = ex && ex.unit === 'sec';
        const sets = (x.sets || []).filter((z) => z.done && z.reps > 0);
        if (!sets.length) return null;
        return (
          <View key={`${x.exId}-${i}`} style={s.detailEx}>
            <View style={s.detailExHead}>
              <View
                style={[s.muscleDot, { backgroundColor: ex ? muscleColor(ex.muscle) : T.faint }]}
              />
              <Text style={s.detailExName} numberOfLines={2}>
                {exName(x.exId)}
              </Text>
            </View>
            {sets.map((z, j) => (
              <View key={j} style={s.detailSet}>
                <Text style={s.detailSetNum}>{j + 1}</Text>
                <Text style={s.detailSetTxt}>
                  {sec
                    ? t('muscu.pr_setSec', { s: z.reps })
                    : z.kg > 0
                      ? t('muscu.pr_setKg', { kg: fmt(z.kg), reps: z.reps })
                      : t('muscu.pr_setBw', { reps: z.reps })}
                </Text>
              </View>
            ))}
          </View>
        );
      })}
      <View style={s.deleteWrap}>
        <GhostButton label={t('muscu.pr_delete')} icon="trash-outline" danger onPress={onDelete} />
      </View>
    </View>
  );
}

/** Courbe du poids de corps (12 dernières pesées) en barres. */
function WeightCard() {
  const { t, profile, fmt, lang } = useMuscu();
  const all = (profile && profile.weights) || [];
  const pts = all.slice(-12);
  return (
    <>
      <H2>{t('muscu.pr_weight')}</H2>
      <Card>
        {pts.length < 2 ? (
          <View style={s.weightEmpty}>
            <Ionicons name="scale-outline" size={26} color={T.brandDark} />
            <Text style={s.weightEmptyTxt}>{t('muscu.pr_weightEmpty')}</Text>
          </View>
        ) : (
          <WeightChart pts={pts} first={all[0]} t={t} fmt={fmt} lang={lang} />
        )}
      </Card>
    </>
  );
}

function WeightChart({ pts, first, t, fmt, lang }) {
  const kgs = pts.map((p) => p.kg);
  const min = Math.min(...kgs);
  const max = Math.max(...kgs);
  const span = Math.max(0.5, max - min);
  const last = pts[pts.length - 1];
  const diff = Math.round((last.kg - first.kg) * 10) / 10;
  const sign = diff > 0 ? '+' : '';
  return (
    <View>
      <View style={s.weightHead}>
        <View>
          <Text style={s.weightNow}>{t('muscu.kg', { n: fmt(last.kg) })}</Text>
          <Text style={s.weightSince}>
            {t('muscu.pr_weightSince', { date: shortDate(first.date, lang) })}
          </Text>
        </View>
        <View style={[s.diffPill, diff < 0 && s.diffDown, diff === 0 && s.diffFlat]}>
          <Ionicons
            name={diff > 0 ? 'arrow-up' : diff < 0 ? 'arrow-down' : 'remove'}
            size={14}
            color={diff === 0 ? T.muted : T.brandDark}
          />
          <Text style={[s.diffTxt, diff === 0 && { color: T.muted }]}>
            {t('muscu.kg', { n: `${sign}${fmt(diff)}` })}
          </Text>
        </View>
      </View>
      <View style={s.wChart}>
        <View style={s.wAxis}>
          <Text style={s.wAxisTxt}>{fmt(max)}</Text>
          <Text style={s.wAxisTxt}>{fmt(min)}</Text>
        </View>
        <View style={s.wBars}>
          {pts.map((p, i) => {
            const isLast = i === pts.length - 1;
            const h = 18 + ((p.kg - min) / span) * 82;
            return (
              <View key={p.date} style={s.wCol}>
                <View style={s.wTrack}>
                  <View
                    style={[
                      s.wFill,
                      { height: `${h}%`, backgroundColor: isLast ? MARCHE.vert : T.brandSoft },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>
      <View style={s.wDates}>
        <Text style={s.wAxisTxt}>{shortDate(pts[0].date, lang)}</Text>
        <Text style={s.wAxisTxt}>{shortDate(last.date, lang)}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  emptyHero: { alignItems: 'center', paddingVertical: 32 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 21, fontWeight: '800', color: '#fff', textAlign: 'center' },
  emptyText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 8,
  },
  heroKicker: {
    fontSize: 12,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.6)',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 },
  heroBig: { fontSize: 52, fontWeight: '800', color: '#fff', lineHeight: 58 },
  heroGoal: { fontSize: 26, fontWeight: '700', color: 'rgba(255,255,255,0.55)', marginBottom: 7 },
  heroUnit: { fontSize: 16, color: 'rgba(255,255,255,0.75)', marginLeft: 8, marginBottom: 10 },
  heroSub: { fontSize: 14, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  dots: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 },
  dotCol: { alignItems: 'center', flex: 1 },
  dot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOn: { backgroundColor: MARCHE.vert, borderColor: MARCHE.vert },
  dotTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.5)',
    marginTop: 6,
    textTransform: 'uppercase',
  },
  statsCard: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingVertical: 12 },
  vSep: { width: 1, alignSelf: 'stretch', backgroundColor: T.border, marginVertical: 6 },
  hint: { fontSize: 13, color: T.muted, lineHeight: 19, marginBottom: 16 },
  muscleRow: { marginBottom: 14 },
  muscleHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  muscleDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  muscleName: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink },
  muscleVal: { fontSize: 13, fontWeight: '700', color: T.muted },
  divider: { borderBottomWidth: 1, borderBottomColor: T.border },
  recRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 64 },
  recRank: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  recRankTop: { backgroundColor: MARCHE.vert },
  recRankTxt: { fontSize: 13, fontWeight: '800', color: T.muted },
  recName: { fontSize: 15, fontWeight: '700', color: T.ink },
  recMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  recMeta: { flex: 1, fontSize: 12, color: T.muted, marginBottom: 6 },
  recRight: { alignItems: 'flex-end', marginLeft: 10 },
  recRm: { fontSize: 22, fontWeight: '800', color: T.brandDark },
  recRmLbl: { fontSize: 10, color: T.faint, fontWeight: '700' },
  weightEmpty: { alignItems: 'center', paddingVertical: 16 },
  weightEmptyTxt: {
    fontSize: 14,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },
  weightHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  weightNow: { fontSize: 26, fontWeight: '800', color: T.ink },
  weightSince: { fontSize: 12, color: T.muted, marginTop: 2 },
  diffPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.brandSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  diffDown: { backgroundColor: T.brandSoft },
  diffFlat: { backgroundColor: T.subtle },
  diffTxt: { fontSize: 13, fontWeight: '800', color: T.brandDark, marginLeft: 4 },
  wChart: { flexDirection: 'row', height: 120 },
  wAxis: { justifyContent: 'space-between', marginRight: 8, paddingVertical: 2 },
  wAxisTxt: { fontSize: 11, color: T.faint, fontWeight: '600' },
  wBars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end' },
  wCol: { flex: 1, height: '100%', alignItems: 'center', marginHorizontal: 2 },
  wTrack: { flex: 1, width: '72%', justifyContent: 'flex-end' },
  wFill: { width: '100%', borderRadius: 6 },
  wDates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingLeft: 30 },
  histRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, minHeight: 72 },
  histIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  histTitle: { fontSize: 15, fontWeight: '700', color: T.ink },
  histDate: { fontSize: 13, color: T.muted, marginTop: 2, textTransform: 'capitalize' },
  histMeta: { fontSize: 12, color: T.faint, marginTop: 3 },
  detailDate: {
    fontSize: 14,
    color: T.muted,
    marginBottom: 12,
    textTransform: 'capitalize',
  },
  detailStats: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 20,
    paddingVertical: 10,
    marginBottom: 8,
  },
  detailEx: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: T.border },
  detailExHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  detailExName: { flex: 1, fontSize: 15, fontWeight: '700', color: T.ink },
  detailSet: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, paddingLeft: 16 },
  detailSetNum: { width: 24, fontSize: 13, fontWeight: '800', color: T.faint },
  detailSetTxt: { fontSize: 14, color: T.ink, fontWeight: '600' },
  deleteWrap: { alignItems: 'center', marginTop: 18 },
});
