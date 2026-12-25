// Fiche d'un exercice de la section Muscu : muscles, matériel, conseil, record, courbe du meilleur 1RM
// estimé par séance et dernières séances. Feuille du bas (kit Sheet).
import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { Sheet, MuscleTag, MUSCLE_TINT, Stat, muscleColor, A, TYPE } from './kit';
import { RAYON, ESPACE } from '../../ui/marche';
import { exerciseHistory, records } from '../../../lib/menus/muscuTraining';
import { exerciseById, iconeExercice } from '../../../lib/menus/muscuExercises';
import { dureeLongue, texteDuree } from '../../../lib/menus/muscuDuree';
import { useAnimFor } from './AnimPerso';
import AnimLoop from './AnimLoop';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Date 'AAAA-MM-JJ' en libellé court localisé (« 12 nov. »). */
export const shortDate = (key, lang, numeric) => {
  const d = new Date(`${key}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? key
    : d.toLocaleDateString(lang, { day: 'numeric', month: numeric ? 'numeric' : 'short' });
};

/** footer : action facultative en bas de la fiche (ajouter à un jour, changer d'exercice). */
export default function ExerciseDetail({ exId, visible, onClose, footer }) {
  const { t, log, exName, exTip, muscleName, fmt, lang } = useMuscu();
  const ex = exId ? exerciseById(exId) : null;
  const isSec = ex && ex.unit === 'sec';
  const history = useMemo(() => (exId ? exerciseHistory(log, exId) : []), [log, exId]);
  const record = useMemo(() => (exId ? records(log).get(exId) : null), [log, exId]);

  const setLabel = (st) =>
    isSec
      ? st.kg > 0
        ? t('muscu.ed_setSecKg', { s: st.reps, kg: fmt(st.kg) })
        : dureeLongue(st.reps)
          ? texteDuree(t, st.reps)
          : t('muscu.ed_setSec', { s: st.reps })
      : st.kg > 0
        ? t('muscu.ed_setKg', { kg: fmt(st.kg), reps: st.reps })
        : t('muscu.ed_setBw', { reps: st.reps });

  const chart = history.slice(-12);
  const maxRm = Math.max(1, ...chart.map((h) => h.oneRm || 0));
  const color = ex ? muscleColor(ex.muscle) : A.green;
  const recent = history.slice(-5).reverse();
  const animFor = useAnimFor();
  const anim = ex ? animFor(ex.id) : null;
  // Conseil : absent pour un exercice personnel (aucune carte vide).
  const tip = ex ? exTip(ex.id) : '';

  return (
    <Sheet visible={visible && !!ex} onClose={onClose} title={ex ? exName(ex.id) : ''} full footer={footer}>
      {ex ? (
        <View style={{ paddingBottom: 16 }}>
          {anim ? (
            <AnimLoop anim={anim} playing={visible} radius={22} style={s.anim} />
          ) : (
            // Pas d'animation : une icône sobre à la place.
            <View style={[s.persoIcone, { backgroundColor: (MUSCLE_TINT[ex.muscle] || [A.greenPale])[0] }]}>
              <Ionicons name={iconeExercice(ex)} size={40} color={color} />
            </View>
          )}
          <View style={s.tags}>
            <MuscleTag muscle={ex.muscle} label={muscleName(ex.muscle)} />
            {(ex.also || []).map((m) => (
              <MuscleTag key={m} muscle={m} label={muscleName(m)} small />
            ))}
          </View>

          <View style={s.facts}>
            <View style={s.fact}>
              <Ionicons name="barbell-outline" size={18} color={A.greenText} />
              <Text style={s.factLabel}>{t('muscu.ed_equipment')}</Text>
              <Text style={s.factValue} numberOfLines={1}>
                {t(`muscu.equip_${ex.lieu || ex.equip}`)}
              </Text>
            </View>
            <View style={s.fact}>
              <Ionicons name="git-network-outline" size={18} color={A.greenText} />
              <Text style={s.factLabel}>{t('muscu.ed_type')}</Text>
              <Text style={s.factValue} numberOfLines={1}>
                {ex.kind === 'poly' ? t('muscu.ed_kindPoly') : t('muscu.ed_kindIso')}
              </Text>
            </View>
          </View>

          {tip ? (
            <View style={s.tip}>
              <View style={s.tipHead}>
                <Ionicons name="bulb-outline" size={17} color={A.greenText} />
                <Text style={s.tipTitle}>{t('muscu.ed_tip')}</Text>
              </View>
              <TexteEquilibre style={s.tipTxt}>{tip}</TexteEquilibre>
            </View>
          ) : null}

          {!history.length ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}>
                <Ionicons name="trending-up" size={26} color={A.greenText} />
              </View>
              <TexteEquilibre style={s.emptyTitle}>{t('muscu.ed_emptyTitle')}</TexteEquilibre>
              <TexteEquilibre style={s.emptyText}>{t('muscu.ed_emptyText')}</TexteEquilibre>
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
                        <View
                          key={`${h.date}-${i}`}
                          style={s.barCol}
                          accessible
                          accessibilityLabel={`${shortDate(h.date, lang)}, ${
                            isSec
                              ? texteDuree(t, Math.round(h.oneRm))
                              : t('muscu.kg', { n: fmt(h.oneRm, 0) })
                          }`}
                        >
                          {/* Colonnes étroites (jusqu'à 12) : chiffres plafonnés aux grandes polices. */}
                          <Text
                            style={[s.barVal, last && { color: A.ink }]}
                            numberOfLines={1}
                            maxFontSizeMultiplier={1}
                          >
                            {fmt(h.oneRm, 0)}
                          </Text>
                          <View style={s.barTrack}>
                            <View
                              style={[
                                s.barFill,
                                {
                                  height: `${Math.max(6, (h.oneRm / maxRm) * 100)}%`,
                                  backgroundColor: last ? color : A.greenSoft,
                                },
                              ]}
                            />
                          </View>
                          <Text style={s.barDate} numberOfLines={1} maxFontSizeMultiplier={1}>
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

const s = creerStyles(() => ({
  anim: { width: '100%', marginBottom: ESPACE.m },
  persoIcone: {
    height: 120,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: ESPACE.m,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  facts: { flexDirection: 'row', marginHorizontal: -6, marginTop: ESPACE.xs },
  fact: {
    flex: 1,
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    padding: ESPACE.l,
    marginHorizontal: 6,
  },
  factLabel: { fontSize: 12, color: A.muted, marginTop: 8 },
  factValue: { fontSize: 15, fontWeight: '700', color: A.ink, marginTop: 2 },
  tip: { backgroundColor: A.greenPale, borderRadius: RAYON.carte, padding: ESPACE.l, marginTop: ESPACE.m },
  tipHead: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.s },
  tipTitle: { fontSize: 14, fontWeight: '800', color: A.greenText, marginLeft: ESPACE.s },
  tipTxt: { fontSize: 15, color: A.ink, lineHeight: 22 },
  section: { ...TYPE.title, marginTop: ESPACE.xl, marginBottom: ESPACE.m },
  statRow: {
    flexDirection: 'row',
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    paddingVertical: ESPACE.m,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 150,
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    paddingHorizontal: ESPACE.m,
    paddingTop: 12,
    paddingBottom: 8,
  },
  barCol: { flex: 1, alignItems: 'center', height: '100%', marginHorizontal: 2 },
  barVal: { fontSize: 12, color: A.muted, fontWeight: '700', marginBottom: 3 },
  barTrack: { flex: 1, width: '70%', justifyContent: 'flex-end' },
  barFill: { width: '100%', borderRadius: 6 },
  barDate: { fontSize: 12, color: A.muted, marginTop: 4 },
  sess: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: A.line },
  sessLast: { borderBottomWidth: 0 },
  sessDate: { fontSize: 14, fontWeight: '700', color: A.ink, marginBottom: 8 },
  sets: { flexDirection: 'row', flexWrap: 'wrap' },
  setChip: {
    backgroundColor: A.greenPale,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 6,
    marginBottom: 6,
  },
  setTxt: { fontSize: 13, fontWeight: '600', color: A.ink },
  empty: { alignItems: 'center', paddingVertical: ESPACE.xl, paddingHorizontal: ESPACE.m },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: A.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: A.ink, textAlign: 'center' },
  emptyText: { fontSize: 14, color: A.muted, textAlign: 'center', lineHeight: 20, marginTop: ESPACE.s },
}));
