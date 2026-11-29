// Fiche d'un exercice de la section Muscu : muscles, matériel, conseil, record, courbe du meilleur 1RM
// estimé par séance et dernières séances. Feuille du bas (kit Sheet).
import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { Sheet, MuscleTag, Stat, muscleColor, T, MARCHE } from './kit';
import { exerciseHistory, records } from '../../../lib/menus/muscuTraining';
import { exerciseById } from '../../../lib/menus/muscuExercises';

/** Date 'AAAA-MM-JJ' en libellé court localisé (« 12 nov. »). */
export const shortDate = (key, lang, numeric) => {
  const d = new Date(`${key}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? key
    : d.toLocaleDateString(lang, { day: 'numeric', month: numeric ? 'numeric' : 'short' });
};

export default function ExerciseDetail({ exId, visible, onClose }) {
  const { t, log, exName, exTip, muscleName, fmt, lang } = useMuscu();
  const ex = exId ? exerciseById(exId) : null;
  const isSec = ex && ex.unit === 'sec';
  const history = useMemo(() => (exId ? exerciseHistory(log, exId) : []), [log, exId]);
  const record = useMemo(() => (exId ? records(log).get(exId) : null), [log, exId]);

  const setLabel = (st) =>
    isSec
      ? st.kg > 0
        ? t('muscu.ed_setSecKg', { s: st.reps, kg: fmt(st.kg) })
        : t('muscu.ed_setSec', { s: st.reps })
      : st.kg > 0
        ? t('muscu.ed_setKg', { kg: fmt(st.kg), reps: st.reps })
        : t('muscu.ed_setBw', { reps: st.reps });

  const chart = history.slice(-12);
  const maxRm = Math.max(1, ...chart.map((h) => h.oneRm || 0));
  const color = ex ? muscleColor(ex.muscle) : MARCHE.vert;
  const recent = history.slice(-5).reverse();

  return (
    <Sheet visible={visible && !!ex} onClose={onClose} title={ex ? exName(ex.id) : ''} full>
      {ex ? (
        <View style={{ paddingBottom: 16 }}>
          <View style={s.tags}>
            <MuscleTag muscle={ex.muscle} label={muscleName(ex.muscle)} />
            {(ex.also || []).map((m) => (
              <MuscleTag key={m} muscle={m} label={muscleName(m)} small />
            ))}
          </View>

          <View style={s.facts}>
            <View style={s.fact}>
              <Ionicons name="barbell-outline" size={18} color={T.brandDark} />
              <Text style={s.factLabel}>{t('muscu.ed_equipment')}</Text>
              <Text style={s.factValue} numberOfLines={1}>
                {t(`muscu.equip_${ex.equip}`)}
              </Text>
            </View>
            <View style={s.fact}>
              <Ionicons name="git-network-outline" size={18} color={T.brandDark} />
              <Text style={s.factLabel}>{t('muscu.ed_type')}</Text>
              <Text style={s.factValue} numberOfLines={1}>
                {ex.kind === 'poly' ? t('muscu.ed_kindPoly') : t('muscu.ed_kindIso')}
              </Text>
            </View>
          </View>

          <View style={s.tip}>
            <View style={s.tipHead}>
              <Ionicons name="bulb-outline" size={17} color={T.brandDark} />
              <Text style={s.tipTitle}>{t('muscu.ed_tip')}</Text>
            </View>
            <Text style={s.tipTxt}>{exTip(ex.id)}</Text>
          </View>

          {!history.length ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}>
                <Ionicons name="trending-up" size={26} color={T.brandDark} />
              </View>
              <Text style={s.emptyTitle}>{t('muscu.ed_emptyTitle')}</Text>
              <Text style={s.emptyText}>{t('muscu.ed_emptyText')}</Text>
            </View>
          ) : (
            <>
              <Text style={s.section}>{t('muscu.ed_record')}</Text>
              <View style={s.statRow}>
                {!isSec ? (
                  <Stat
                    icon="trophy-outline"
                    value={t('muscu.kg', { n: fmt(record ? record.oneRm : 0) })}
                    label={t('muscu.ed_oneRm')}
                  />
                ) : null}
                <Stat
                  icon="ribbon-outline"
                  value={record ? setLabel(record) : '-'}
                  label={t('muscu.ed_bestSet')}
                />
                <Stat
                  icon="calendar-outline"
                  value={String(history.length)}
                  label={t('muscu.ed_sessions', { count: history.length })}
                />
              </View>

              {chart.length >= 2 ? (
                <>
                  <Text style={s.section}>
                    {isSec ? t('muscu.ed_chartSec') : t('muscu.ed_chartRm')}
                  </Text>
                  <View style={s.chart}>
                    {chart.map((h, i) => {
                      const last = i === chart.length - 1;
                      return (
                        <View key={`${h.date}-${i}`} style={s.barCol}>
                          <Text style={[s.barVal, last && { color: T.ink }]} numberOfLines={1}>
                            {fmt(h.oneRm, 0)}
                          </Text>
                          <View style={s.barTrack}>
                            <View
                              style={[
                                s.barFill,
                                {
                                  height: `${Math.max(6, (h.oneRm / maxRm) * 100)}%`,
                                  backgroundColor: last ? color : T.brandSoft,
                                },
                              ]}
                            />
                          </View>
                          <Text style={s.barDate} numberOfLines={1}>
                            {shortDate(h.date, lang, true)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </>
              ) : null}

              <Text style={s.section}>{t('muscu.ed_recent')}</Text>
              {recent.map((h, i) => (
                <View
                  key={`${h.date}-${i}`}
                  style={[s.sess, i === recent.length - 1 && s.sessLast]}
                >
                  <Text style={s.sessDate}>{shortDate(h.date, lang)}</Text>
                  <View style={s.sets}>
                    {h.sets.map((st, j) => (
                      <View key={j} style={s.setChip}>
                        <Text style={s.setTxt}>{setLabel(st)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </>
          )}
        </View>
      ) : null}
    </Sheet>
  );
}

const s = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  facts: { flexDirection: 'row', marginHorizontal: -5, marginTop: 4 },
  fact: {
    flex: 1,
    backgroundColor: T.subtle,
    borderRadius: 16,
    padding: 14,
    marginHorizontal: 5,
  },
  factLabel: { fontSize: 12, color: T.muted, marginTop: 8 },
  factValue: { fontSize: 15, fontWeight: '700', color: T.ink, marginTop: 2 },
  tip: { backgroundColor: T.brandSoft, borderRadius: 16, padding: 16, marginTop: 12 },
  tipHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  tipTitle: { fontSize: 14, fontWeight: '800', color: T.brandDark, marginLeft: 6 },
  tipTxt: { fontSize: 15, color: T.ink, lineHeight: 22 },
  section: {
    fontSize: 13,
    fontWeight: '800',
    color: T.faint,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 24,
    marginBottom: 10,
  },
  statRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 20,
    paddingVertical: 10,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 150,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 8,
  },
  barCol: { flex: 1, alignItems: 'center', height: '100%', marginHorizontal: 2 },
  barVal: { fontSize: 9, color: T.faint, fontWeight: '700', marginBottom: 3 },
  barTrack: { flex: 1, width: '70%', justifyContent: 'flex-end' },
  barFill: { width: '100%', borderRadius: 6 },
  barDate: { fontSize: 9, color: T.faint, marginTop: 4 },
  sess: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.border },
  sessLast: { borderBottomWidth: 0 },
  sessDate: { fontSize: 14, fontWeight: '700', color: T.ink, marginBottom: 8 },
  sets: { flexDirection: 'row', flexWrap: 'wrap' },
  setChip: {
    backgroundColor: T.subtle,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 6,
    marginBottom: 6,
  },
  setTxt: { fontSize: 13, fontWeight: '600', color: T.ink },
  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 12 },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: T.ink, textAlign: 'center' },
  emptyText: { fontSize: 14, color: T.muted, textAlign: 'center', lineHeight: 20, marginTop: 6 },
});
