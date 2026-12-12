// Panneau Progrès de la section Muscu (design Atelier Vert, écran 11) : semaine et régularité, poids de
// corps avec courbe et saisie, records, récupération par muscle et historique des séances.
// Rendu dans le ScrollView du parent : pas de défilement vertical ici.
import React, { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { GhostButton, Field } from '../ui';
import ShareLink from '../ShareLink';
import useProposal from '../useProposal';
import { mondayISO } from '../../../lib/menus/weeks';
import { progressShareText } from '../../../lib/menus/partage';
import { useMuscu } from './MuscuContext';
import { parseNum } from './ProfileForm';
import {
  A,
  TYPE,
  Card,
  StatBox,
  ProgressSegments,
  Bar,
  Sheet,
  BlackButton,
  TextLink,
  Stat,
  muscleColor,
  ask,
  keyboardDone,
} from './kit';
import ExerciseDetail, { shortDate } from './ExerciseDetail';
import { trainingStats, records, sessionStats } from '../../../lib/menus/muscuTraining';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { addWeight, todayKey, weightTrend, currentWeight } from '../../../lib/menus/muscu';
import { ETATS, RAYON, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const HISTORY_SHORT = 5;
const RECORDS_MAX = 4;
const RECOVERY_MAX = 6;
const CHART_H = 96;

/** Date 'AAAA-MM-JJ' en libellé long localisé (« samedi 28 novembre », « Monday, November 30 »). */
const longDate = (key, lang) => {
  const d = new Date(`${key}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? key
    : d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' });
};

const dayMs = (key) => new Date(`${key}T12:00:00`).getTime();

/** Semaine tenue (objectif de séances atteint) : une seule proposition de partage par semaine. */
function SemaineTenue({ stats }) {
  const { t } = useMuscu();
  const tenue = stats.weekGoal > 0 && stats.thisWeek >= stats.weekGoal;
  const offer = useProposal(`muscu-semaine:${mondayISO()}`, tenue);
  if (!offer) return null;
  return (
    <ShareLink
      label={t('viral.weekHeldShare')}
      message={progressShareText({
        message: t('viral.weekHeldMsg', { count: stats.thisWeek }),
        signature: t('share.signature'),
      })}
      style={{ marginTop: 12 }}
    />
  );
}

/** Une ligne compacte de l'historique. */
const SessionRow = memo(function SessionRow({ session, onPress, last }) {
  const { t, dayName, lang } = useMuscu();
  const st = sessionStats(session);
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={[s.histRow, !last && s.divider]}
    >
      <View style={{ flex: 1 }}>
        <Text style={s.histTitle} numberOfLines={1}>
          {dayName(session)}
        </Text>
        <Text style={s.histMeta} numberOfLines={1}>
          {`${longDate(session.date, lang)} · ${t('muscu.pr_minutes', { n: st.minutes })}`}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={A.faint} />
    </TouchableOpacity>
  );
});

export default function ProgressPanel() {
  const {
    t,
    log,
    profile,
    patchProfile,
    exName,
    dayName,
    muscleName,
    removeSession,
    recovery,
    fmt,
    today,
  } = useMuscu();
  const [detail, setDetail] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [weightOpen, setWeightOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const stats = useMemo(
    () => trainingStats(log, (profile && profile.trainDays) || 3, today),
    [log, profile, today]
  );
  const recs = useMemo(() => {
    const all = [...records(log).entries()]
      // Poids du corps (tractions, pompes) : record en répétitions, après les charges.
      .filter(([id, r]) => {
        const ex = exerciseById(id);
        return !!ex && (r.oneRm > 0 || (r.reps > 0 && ex.unit !== 'sec'));
      })
      .sort((a, b) => b[1].oneRm - a[1].oneRm || b[1].reps - a[1].reps);
    // Le meilleur record au poids du corps garde toujours une place (les charges ne le masquent pas).
    const loaded = all.filter(([, r]) => r.oneRm > 0);
    const bw = all.filter(([, r]) => !(r.oneRm > 0));
    const nb = bw.length ? Math.min(bw.length, Math.max(1, RECORDS_MAX - loaded.length)) : 0;
    return [...loaded.slice(0, RECORDS_MAX - nb), ...bw.slice(0, nb)];
  }, [log]);
  const history = useMemo(() => [...(log || [])].sort((a, b) => b.startedAt - a.startedAt), [log]);
  const recList = useMemo(
    () =>
      Object.entries(recovery || {})
        .map(([muscle, v]) => ({ muscle, pct: v.pct }))
        // Les muscles les moins récupérés d'abord : ce sont ceux à ménager.
        .sort((a, b) => a.pct - b.pct)
        .slice(0, RECOVERY_MAX),
    [recovery]
  );

  const opened = openId ? history.find((x) => x.id === openId) : null;
  const shown = showAll ? history : history.slice(0, HISTORY_SHORT);

  const confirmDelete = () => {
    if (!opened) return;
    const id = opened.id;
    ask(t('muscu.pr_deleteTitle'), t('muscu.pr_deleteText'), [
      { text: t('muscu.pr_cancel'), style: 'cancel' },
      {
        text: t('muscu.pr_deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          setOpenId(null);
          if (!(await removeSession(id)))
            ask(t('muscu.pr_deleteErrorTitle'), t('muscu.pr_deleteErrorText'), [
              { text: 'OK', style: 'cancel' },
            ]);
        },
      },
    ]);
  };

  const hasLog = !!log && log.length > 0;

  return (
    <View>
      {hasLog ? (
        <View style={s.statsRow}>
          <StatBox
            label={t('muscu.pr_thisWeek')}
            value={String(stats.thisWeek)}
            unit={t('muscu.av_st_outOf', { n: stats.weekGoal })}
            style={s.statBox}
          >
            <ProgressSegments
              total={Math.max(1, stats.weekGoal)}
              current={Math.min(stats.thisWeek, stats.weekGoal)}
              style={{ marginTop: ESPACE.m }}
            />
          </StatBox>
          <StatBox
            label={t('muscu.av_st_regularity')}
            value={String(stats.streakWeeks)}
            unit={t('muscu.av_st_weeksUnit', { count: stats.streakWeeks })}
            style={s.statBox}
          >
            <ProgressSegments
              total={4}
              current={Math.min(4, stats.streakWeeks)}
              style={{ marginTop: ESPACE.m }}
            />
          </StatBox>
        </View>
      ) : (
        <Card style={s.empty}>
          <Ionicons name="trending-up" size={28} color={A.greenText} />
          <TexteEquilibre style={s.emptyTitle}>{t('muscu.pr_emptyTitle')}</TexteEquilibre>
          <TexteEquilibre style={s.emptyText}>{t('muscu.pr_emptyText')}</TexteEquilibre>
        </Card>
      )}

      {hasLog ? <SemaineTenue stats={stats} /> : null}

      <WeightCard profile={profile} onAdd={() => setWeightOpen(true)} />

      {recs.length ? (
        <>
          <Text style={s.sectionLabel}>{t('muscu.pr_records')}</Text>
          <View>
            {recs.map(([id, r], i) => (
              <TouchableOpacity
                key={id}
                onPress={() => setDetail(id)}
                activeOpacity={0.7}
                accessibilityRole="button"
                style={[s.recRow, i < recs.length - 1 && s.divider]}
              >
                <Text style={s.recName} numberOfLines={1}>
                  {exName(id)}
                </Text>
                <Text style={s.recVal}>
                  {r.kg > 0 ? t('muscu.kg', { n: fmt(r.kg) }) : ''}
                  <Text style={s.recReps}>{`${r.kg > 0 ? ' ' : ''}${t('muscu.av_st_times', {
                    n: r.reps,
                  })}`}</Text>
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : null}

      {recList.length ? (
        <>
          <Text style={s.sectionLabel}>{t('muscu.av_st_recovery')}</Text>
          {recList.map((r) => (
            <View key={r.muscle} style={s.recvRow}>
              <Text style={s.recvName} numberOfLines={1}>
                {muscleName(r.muscle)}
              </Text>
              <View style={s.recvBar}>
                <Bar value={r.pct} max={1} color={A.green} height={6} />
              </View>
              <Text style={s.recvPct}>{t('muscu.av_st_pct', { n: Math.round(r.pct * 100) })}</Text>
            </View>
          ))}
        </>
      ) : null}

      {hasLog ? (
        <>
          <Text style={s.sectionLabel}>{t('muscu.pr_history')}</Text>
          <Card style={{ paddingVertical: ESPACE.xs, paddingHorizontal: ESPACE.l }}>
            {shown.map((x, i) => (
              <SessionRow
                key={x.id}
                session={x}
                last={i === shown.length - 1}
                onPress={() => setOpenId(x.id)}
              />
            ))}
          </Card>
          {history.length > HISTORY_SHORT ? (
            <TextLink
              label={showAll ? t('muscu.av_st_seeLess') : t('muscu.av_st_seeAll')}
              onPress={() => setShowAll((v) => !v)}
              style={s.seeAll}
            />
          ) : null}
        </>
      ) : null}

      <Sheet
        visible={!!opened}
        onClose={() => setOpenId(null)}
        title={opened ? dayName(opened) : ''}
        full
      >
        {opened ? <SessionDetail session={opened} onDelete={confirmDelete} /> : null}
      </Sheet>
      <WeightSheet
        visible={weightOpen}
        onClose={() => setWeightOpen(false)}
        profile={profile}
        patchProfile={patchProfile}
      />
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
                style={[s.muscleDot, { backgroundColor: ex ? muscleColor(ex.muscle) : A.faint }]}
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

/** Carte du poids : poids actuel, variation depuis la plus ancienne pesée des 30 derniers jours, courbe. */
function WeightCard({ profile, onAdd }) {
  const { t, fmt, lang } = useMuscu();
  const all = useMemo(() => (profile && profile.weights) || [], [profile]);
  const pts = all.slice(-8);
  const last = all[all.length - 1];
  const now = last ? last.kg : profile ? currentWeight(profile) : null;
  // Variation : dernière pesée contre la plus ancienne des 30 derniers jours.
  let change = null;
  let since = '';
  if (all.length >= 2) {
    const lastMs = dayMs(last.date);
    const base = all.find((x) => lastMs - dayMs(x.date) <= 30 * 86400000);
    if (base && base !== last) {
      change = Math.round((last.kg - base.kg) * 10) / 10;
      // Date réelle de la pesée de départ (la période n'est pas toujours de 30 jours).
      const [y, mo, d] = base.date.split('-').map(Number);
      try {
        since = new Date(y, mo - 1, d, 12).toLocaleDateString(lang, {
          day: 'numeric',
          month: 'short',
        });
      } catch {
        since = base.date;
      }
    }
  }
  const changeTxt =
    change === null
      ? null
      : change === 0
        ? t('muscu.av_st_stable')
        : t(change < 0 ? 'muscu.av_st_less' : 'muscu.av_st_more', {
            n: fmt(Math.abs(change)),
            date: since,
          });
  return (
    <Card style={s.weightCard}>
      <View style={s.weightTop}>
        <Text style={TYPE.label}>{t('muscu.av_st_weight')}</Text>
        {changeTxt ? <Text style={s.weightChange}>{changeTxt}</Text> : null}
      </View>
      <Text style={s.weightNow}>
        {now ? fmt(now) : '-'}
        <Text style={s.weightUnit}>{` ${t('muscu.kg', { n: '' }).trim()}`}</Text>
      </Text>
      {pts.length >= 2 ? (
        <LineChart pts={pts} />
      ) : (
        <TexteEquilibre style={s.weightEmpty}>{t('muscu.av_st_weightEmpty')}</TexteEquilibre>
      )}
      <TextLink label={t('muscu.av_st_addWeight')} onPress={onAdd} style={s.addLink} />
    </Card>
  );
}

/** Courbe construite avec des Views : segments tournés entre les points, point final cerclé. */
function LineChart({ pts }) {
  const [w, setW] = useState(0);
  const kgs = pts.map((p) => p.kg);
  const min = Math.min(...kgs);
  const max = Math.max(...kgs);
  const span = Math.max(0.5, max - min);
  const pad = 10;
  const xy = pts.map((p, i) => ({
    x: pad + (i / (pts.length - 1)) * Math.max(0, w - pad * 2),
    y: pad + (1 - (p.kg - min) / span) * (CHART_H - pad * 2),
  }));
  return (
    <View style={s.chart} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0
        ? xy.slice(1).map((b, i) => {
            const a = xy[i];
            const len = Math.hypot(b.x - a.x, b.y - a.y);
            const ang = Math.atan2(b.y - a.y, b.x - a.x);
            return (
              <View
                key={i}
                style={[
                  s.seg,
                  {
                    width: len,
                    left: (a.x + b.x) / 2 - len / 2,
                    top: (a.y + b.y) / 2 - 1.5,
                    transform: [{ rotate: `${ang}rad` }],
                  },
                ]}
              />
            );
          })
        : null}
      {w > 0 ? (
        <View style={[s.endDot, { left: xy[xy.length - 1].x - 6, top: xy[xy.length - 1].y - 6 }]} />
      ) : null}
    </View>
  );
}

/** Feuille de saisie du poids : champ, tendance, dernières pesées supprimables. */
function WeightSheet({ visible, onClose, profile, patchProfile }) {
  const { t, fmt, lang } = useMuscu();
  const [txt, setTxt] = useState('');
  const trend = useMemo(() => (profile ? weightTrend(profile) : null), [profile]);
  const valid = parseNum(txt, 30, 300) != null;

  const add = useCallback(() => {
    const n = parseNum(txt, 30, 300);
    if (n === undefined || n === null) return;
    // La fiche suit la dernière pesée (même poids dans Profil et dans les calculs).
    patchProfile({ weightKg: n, weights: addWeight(profile, todayKey(), n).weights });
    setTxt('');
  }, [txt, profile, patchProfile]);

  const remove = useCallback(
    (date) => patchProfile({ weights: profile.weights.filter((x) => x.date !== date) }),
    [profile, patchProfile]
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={t('muscu.av_st_addWeight')}>
      <View style={{ paddingBottom: 12 }}>
        <Field
          {...keyboardDone}
          value={txt}
          onChangeText={setTxt}
          keyboardType="decimal-pad"
          maxLength={5}
          placeholder={t('muscu.weightToday')}
          onSubmitEditing={add}
        />
        {txt.trim() && !valid ? (
          <TexteEquilibre style={s.rangeBad}>{t('muscu.av_range', { min: 30, max: 300, unit: 'kg' })}</TexteEquilibre>
        ) : null}
        <BlackButton
          label={t('muscu.add')}
          onPress={add}
          disabled={!valid}
          height={54}
          style={{ marginTop: 12 }}
        />
        {trend ? (
          <View style={s.trend}>
            <TexteEquilibre style={s.trendTxt}>
              {t('muscu.trend', {
                change: (trend.change > 0 ? '+' : '') + fmt(trend.change),
                days: trend.days,
                perWeek: (trend.perWeek > 0 ? '+' : '') + fmt(trend.perWeek),
              })}
            </TexteEquilibre>
          </View>
        ) : (
          <TexteEquilibre style={s.trendEmpty}>{t('muscu.trendEmpty')}</TexteEquilibre>
        )}
        {((profile && profile.weights) || [])
          .slice(-8)
          .reverse()
          .map((x) => (
            <View key={x.date} style={[s.wRow, s.divider]}>
              <Text style={s.wDate}>{shortDate(x.date, lang)}</Text>
              <Text style={s.wKg}>{t('muscu.kg', { n: fmt(x.kg) })}</Text>
              <TouchableOpacity
                onPress={() => remove(x.date)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('muscu.remove')}
              >
                <Ionicons name="close" size={18} color={A.faint} />
              </TouchableOpacity>
            </View>
          ))}
      </View>
    </Sheet>
  );
}

const s = creerStyles(() => ({
  statsRow: { flexDirection: 'row', gap: 12 },
  statBox: { flex: 1 },
  empty: { alignItems: 'center', paddingVertical: ESPACE.xl, paddingHorizontal: ESPACE.xl },
  emptyTitle: { ...TYPE.title, marginTop: ESPACE.m, textAlign: 'center' },
  emptyText: { ...TYPE.small, textAlign: 'center', marginTop: ESPACE.s },
  sectionLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: A.muted,
    marginTop: ESPACE.xl,
    marginBottom: ESPACE.s,
  },
  weightCard: { marginTop: ESPACE.m, paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
  weightTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weightChange: { fontSize: 13, fontWeight: '700', color: A.greenText },
  weightNow: { ...TYPE.number, marginTop: 6 },
  weightUnit: { fontSize: 16, fontWeight: '600', color: A.muted, letterSpacing: 0 },
  weightEmpty: { ...TYPE.small, marginTop: 12 },
  chart: { height: CHART_H, marginTop: 12 },
  seg: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: A.green },
  endDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: A.card,
    borderWidth: 3,
    borderColor: A.green,
  },
  addLink: { alignSelf: 'flex-start', marginTop: ESPACE.m },
  divider: { borderBottomWidth: 1, borderBottomColor: A.line },
  recRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
  },
  recName: { flex: 1, fontSize: 14, fontWeight: '600', color: A.ink, marginRight: 12 },
  recVal: { fontSize: 14, fontWeight: '600', color: A.ink },
  recReps: { fontSize: 12, fontWeight: '500', color: A.muted },
  recvRow: { flexDirection: 'row', alignItems: 'center', height: 26 },
  recvName: { width: 96, fontSize: 12, fontWeight: '600', color: A.ink },
  recvBar: { flex: 1, marginHorizontal: ESPACE.s },
  recvPct: { width: 40, textAlign: 'right', fontSize: 12, fontWeight: '600', color: A.muted },
  histRow: { flexDirection: 'row', alignItems: 'center', height: 62 },
  histTitle: { fontSize: 16, fontWeight: '700', color: A.ink },
  histMeta: { fontSize: 13, color: A.muted, marginTop: 2 },
  seeAll: { alignSelf: 'center', marginTop: ESPACE.m },
  trend: { backgroundColor: A.greenPale, borderRadius: RAYON.petit, padding: ESPACE.m, marginTop: ESPACE.m },
  trendTxt: { fontSize: 14, fontWeight: '600', color: A.ink },
  trendEmpty: { ...TYPE.small, marginTop: ESPACE.m },
  rangeBad: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: ETATS.alerte.texte, marginTop: 8 },
  wRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.m },
  wDate: { flex: 1, fontSize: 14, color: A.muted },
  wKg: { fontSize: 14, fontWeight: '700', color: A.ink, marginRight: ESPACE.m },
  muscleDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  detailDate: { fontSize: 14, color: A.muted, marginBottom: 12 },
  detailStats: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: A.line,
    borderRadius: RAYON.carte,
    paddingVertical: ESPACE.m,
    marginBottom: ESPACE.s,
  },
  detailEx: { paddingVertical: ESPACE.m, borderBottomWidth: 1, borderBottomColor: A.line },
  detailExHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  detailExName: { flex: 1, fontSize: 15, fontWeight: '700', color: A.ink },
  detailSet: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, paddingLeft: 16 },
  detailSetNum: { width: 24, fontSize: 13, fontWeight: '800', color: A.muted },
  detailSetTxt: { fontSize: 14, color: A.ink, fontWeight: '600' },
  deleteWrap: { alignItems: 'center', marginTop: ESPACE.l },
}));
