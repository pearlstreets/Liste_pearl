// Montée en charge de la semaine (Muscu) : semaine de montée ou semaine allégée, séries par muscle (faites sur
// prévues), proposition d'une séance de plus, et petits textes réutilisés par les séances (étape suivante,
// consignes d'intensité). Design épuré : jetons du kit, une barre sobre par muscle.
import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import { useMuscu } from './MuscuContext';
import { A, TYPE, Card, Bar, TextLink, ask } from './kit';
import { ESPACE } from '../../ui/marche';
import { doneThisWeek, extraSessionAdvice, stepFor } from '../../../lib/menus/muscuMontee';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** « Niveau 2 sur 4 », « Prochaine étape : +2,5 kg »... (étape de muscuProgression.nextStep). */
export function stepLabel(t, fmt, step) {
  if (!step) return '';
  if (step.kind === 'level') return t('muscu.prog_level', { n: step.n, m: step.m });
  if (step.kind === 'kg') return t('muscu.prog_nextKg', { kg: fmt(step.kg, 2) });
  if (step.kind === 'secs') return t('muscu.prog_nextSecs', { n: step.n });
  return t('muscu.prog_nextReps');
}

/** « Semaine 3 de montée » ou « Semaine allégée » (état de muscuMontee.rampState). */
export function weekLabel(t, state) {
  if (!state) return '';
  return state.deload ? t('muscu.prog_weekDeload') : t('muscu.prog_weekRamp', { n: state.week });
}

/** Une ligne sobre : semaine de montée (ou allégée avec sa raison). */
export function WeekLine({ style }) {
  const { t, plan } = useMuscu();
  if (!plan) return null;
  const st = plan.state;
  return (
    <View style={style}>
      <Text style={s.week}>{weekLabel(t, st)}</Text>
      {st.deload && st.why ? <TexteEquilibre style={TYPE.small}>{t(`muscu.prog_why_${st.why}`)}</TexteEquilibre> : null}
    </View>
  );
}

/**
 * Consignes de l'exercice en cours : niveau ou prochaine étape, variante débloquée, superset avec le
 * suivant, dernière série dégressive, repos, et la règle d'effort (1 à 2 répétitions de l'échec).
 * ex : exercice de la séance ; partner : l'autre exercice du superset (ou null) ; lastSet : dernière série.
 */
export function IntensityNotes({ ex, partner, lastSet }) {
  const { t, log, fmt, snapFor, whereOf, active, exName, plan } = useMuscu();
  if (!ex) return null;
  const step = stepLabel(t, fmt, stepFor(log, ex.exId, snapFor(whereOf(active))));
  const day = plan && active ? plan.program.days.find((d) => d.id === active.dayId) : null;
  const planned = day ? day.exercises.find((x) => x.exId === ex.exId) : null;
  const rest = partner ? Math.max(ex.rest || 0, partner.rest || 0, 60) : ex.rest;
  return (
    <View style={s.notes}>
      {step ? <Text style={s.step}>{step}</Text> : null}
      {planned && planned.from ? <TexteEquilibre style={TYPE.small}>{t('muscu.prog_newVariant')}</TexteEquilibre> : null}
      {planned && planned.tempo ? <TexteEquilibre style={TYPE.small}>{t('muscu.prog_tempo')}</TexteEquilibre> : null}
      {partner ? (
        <TexteEquilibre style={TYPE.small}>
          {t('muscu.prog_superset', { name: exName(partner.exId), s: rest })}
        </TexteEquilibre>
      ) : ex.rest > 0 ? (
        <TexteEquilibre style={TYPE.small}>{t('muscu.prog_restHint', { s: ex.rest })}</TexteEquilibre>
      ) : null}
      {ex.dropLast && lastSet ? <TexteEquilibre style={TYPE.small}>{t('muscu.prog_dropLast')}</TexteEquilibre> : null}
      <TexteEquilibre style={TYPE.small}>{t('muscu.prog_rir')}</TexteEquilibre>
    </View>
  );
}

export default function MonteeCard() {
  const { t, plan, log, today, profile, patchProfile, regenerate, muscleName, lecture } = useMuscu();
  const done = useMemo(() => doneThisWeek(log, today), [log, today]);
  const extra = useMemo(
    () => extraSessionAdvice(log, { trainDays: profile.trainDays, today }),
    [log, profile.trainDays, today]
  );
  if (!plan) return null;
  const rows = Object.entries(plan.planned)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  const addSession = () =>
    ask(t('muscu.prog_extraTitle'), t('muscu.prog_extraConfirm', { n: extra.days }), [
      { text: t('muscu.wk_cancel'), style: 'cancel' },
      {
        text: t('muscu.prog_extraYes'),
        onPress: () => {
          patchProfile({ trainDays: extra.days, trainWeekdays: null });
          regenerate({ trainDays: extra.days, trainWeekdays: null });
        },
      },
    ]);
  return (
    <Card style={s.card}>
      <Text style={s.week}>{weekLabel(t, plan.state)}</Text>
      {plan.state.deload && plan.state.why ? (
        <TexteEquilibre style={TYPE.small}>{t(`muscu.prog_why_${plan.state.why}`)}</TexteEquilibre>
      ) : null}
      <Text style={[TYPE.label, s.head]}>{t('muscu.prog_setsTitle')}</Text>
      {rows.map(([m, n]) => (
        <View key={m} style={s.row}>
          <Text style={s.name} numberOfLines={2}>
            {muscleName(m)}
          </Text>
          <View style={s.bar}>
            <Bar value={done[m] || 0} max={n} height={6} />
          </View>
          <Text style={s.val}>{t('muscu.prog_setsOf', { done: done[m] || 0, total: n })}</Text>
        </View>
      ))}
      {extra.suggest && !lecture ? (
        <View style={s.extra}>
          <TexteEquilibre style={TYPE.small}>{t('muscu.prog_extraText', { n: extra.days })}</TexteEquilibre>
          <TextLink label={t('muscu.prog_extraYes')} onPress={addSession} style={s.link} />
        </View>
      ) : null}
    </Card>
  );
}

const s = creerStyles(() => ({
  card: { marginTop: ESPACE.m, padding: ESPACE.l },
  notes: { marginBottom: ESPACE.m, marginTop: -8 },
  step: { fontSize: 14, fontWeight: '600', color: A.greenText, marginBottom: 2 },
  week: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: A.ink, letterSpacing: -0.3 },
  head: { marginTop: ESPACE.m, marginBottom: ESPACE.s },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.xs },
  // Nom sur deux lignes au besoin (« Ischio-jambiers », langues longues), jamais coupé par « … ».
  name: { width: 112, fontSize: 14, lineHeight: 18, fontWeight: '500', color: A.ink, textTransform: 'capitalize' },
  bar: { flex: 1, marginHorizontal: ESPACE.s },
  val: {
    width: 64,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
    color: A.muted,
    fontVariant: ['tabular-nums'],
  },
  extra: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: A.line },
  link: { alignSelf: 'flex-start' },
}));
