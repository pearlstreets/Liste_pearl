// Montée en charge de la semaine (Muscu) : semaine de montée ou semaine allégée, séries par muscle (faites
// contre la zone cible, même calcul et même ligne que Progrès > Cette semaine par muscle), proposition d'une
// séance de plus, et petits textes réutilisés par les séances (étape suivante, consignes d'intensité).
import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import { useMuscu } from './MuscuContext';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { A, TYPE, Card, TextLink, ask, RingTimer, MARCHE, MAX_FONT, useRangeeSens } from './kit';
import { ESPACE } from '../../ui/marche';
import { dureeCourte } from '../../../lib/menus/muscuDuree';
import { extraSessionAdvice, stepFor } from '../../../lib/menus/muscuMontee';
import { activiteDe } from '../../../lib/menus/muscuTraining';
import { musclesDeLaSemaine } from '../../../lib/menus/muscuStats';
import { Ligne } from './progres/VolumeSemaine';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** « Niveau 2 sur 4 », « Prochaine étape : +2,5 kg »... (étape de muscuProgression.nextStep). */
export function stepLabel(t, fmt, step) {
  if (!step) return '';
  if (step.kind === 'level') return t('muscu.prog_level', { n: step.n, m: step.m });
  if (step.kind === 'kg') return t('muscu.prog_nextKg', { kg: fmt(step.kg, 2) });
  if (step.kind === 'secs')
    return step.n < 60
      ? t('muscu.prog_nextSecs', { n: step.n })
      : t('muscu.prog_nextDuree', { duree: dureeCourte(t, step.n) });
  return t('muscu.prog_nextReps');
}

/** « Semaine 3 de montée » ou « Semaine allégée » (état de muscuMontee.rampState). */
export function weekLabel(t, state) {
  if (!state) return '';
  return state.deload ? t('muscu.prog_weekDeload') : t('muscu.prog_weekRamp', { n: state.week });
}

/** Une ligne sobre : semaine de montée (ou allégée avec sa raison). */
export function WeekLine({ style }) {
  const { t, plan, program } = useMuscu();
  if (!plan || activiteDe(program) === 'yoga') return null;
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
      {(exerciseById(ex.exId) || {}).unit !== 'sec' ? (
        <TexteEquilibre style={TYPE.small}>{t('muscu.prog_rir')}</TexteEquilibre>
      ) : null}
    </View>
  );
}

/** Anneau d'un muscle (accueil) : séries faites au centre, plein au bas de la zone cible, puis ce qu'il reste. */
function AnneauMuscle({ v, nom, t, fmt }) {
  const fini = v.sets >= v.min;
  const ok = v.zone === 'optimal';
  const etat = !fini
    ? t('muscu.montee_reste', { n: fmt(v.min - v.sets) })
    : ok
      ? t('muscu.montee_atteint')
      : t('muscu.pg_zoneAu');
  return (
    <View
      style={s.cCase}
      accessible
      accessibilityLabel={`${nom}, ${t('muscu.pg_series', { count: v.sets, n: fmt(v.sets), defaultValue: '{{n}} séries' })}, ${t('muscu.pg_cible', { min: v.min, max: v.max, defaultValue: 'cible {{min}} à {{max}}' })}, ${etat}`}
    >
      <RingTimer
        progress={v.min > 0 ? v.sets / v.min : 1}
        size={76}
        thickness={8}
        color={fini ? A.green : MARCHE.accent}
        trackColor={A.line}
      >
        <Text style={s.cNombre} numberOfLines={1} maxFontSizeMultiplier={1}>
          {fmt(v.sets)}
        </Text>
      </RingTimer>
      <Text style={s.cNom} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
        {nom}
      </Text>
      <Text style={[s.cEtat, ok && s.cEtatOk]} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
        {etat}
      </Text>
    </View>
  );
}

export default function MonteeCard({ compact = false }) {
  const rangee = useRangeeSens();
  const { t, fmt, plan, program, log, today, profile, patchProfile, regenerate, muscleName, lecture } =
    useMuscu();
  // Muscles prévus ou déjà travaillés cette semaine : même liste, même ordre que Progrès (musclesDeLaSemaine).
  const rows = useMemo(
    () =>
      plan
        ? musclesDeLaSemaine(log, {
            today,
            goal: profile && profile.goal,
            level: profile && profile.level,
            program,
            planned: plan.planned,
          })
        : [],
    [log, today, profile, program, plan]
  );
  const extra = useMemo(
    () => extraSessionAdvice(log, { trainDays: profile.trainDays, today }),
    [log, profile.trainDays, today]
  );
  if (!plan) return null;
  // Yoga : pas de montée ni de séries par muscle, seulement la séance de plus proposée.
  const yoga = activiteDe(program) === 'yoga';
  if (yoga && (!extra.suggest || lecture)) return null;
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
  if (yoga)
    return (
      <Card style={s.card}>
        <TexteEquilibre style={TYPE.small}>{t('muscu.prog_extraText', { n: extra.days })}</TexteEquilibre>
        <TextLink label={t('muscu.prog_extraYes')} onPress={addSession} style={s.link} />
      </Card>
    );
  if (compact) {
    return (
      <Card style={s.cCarte}>
        <Text style={s.cTitre} maxFontSizeMultiplier={MAX_FONT}>
          {weekLabel(t, plan.state)}
        </Text>
        <Text style={s.cExplique} maxFontSizeMultiplier={MAX_FONT}>
          {t('muscu.montee_explique')}
        </Text>
        <View style={[s.cGrille, rangee]}>
          {rows.map((v) => (
            <AnneauMuscle key={v.muscle} v={v} nom={muscleName(v.muscle)} t={t} fmt={fmt} />
          ))}
        </View>
        {extra.suggest && !lecture ? (
          <View style={s.extra}>
            <TexteEquilibre style={TYPE.small}>
              {t('muscu.prog_extraText', { n: extra.days })}
            </TexteEquilibre>
            <TextLink label={t('muscu.prog_extraYes')} onPress={addSession} style={s.link} />
          </View>
        ) : null}
      </Card>
    );
  }
  return (
    <Card style={s.card}>
      <Text style={s.week}>{weekLabel(t, plan.state)}</Text>
      {plan.state.deload && plan.state.why ? (
        <TexteEquilibre style={TYPE.small}>{t(`muscu.prog_why_${plan.state.why}`)}</TexteEquilibre>
      ) : null}
      <Text style={[TYPE.label, s.head]}>{t('muscu.prog_setsTitle')}</Text>
      {rows.map((v) => (
        <Ligne key={v.muscle} v={v} nom={muscleName(v.muscle)} t={t} fmt={fmt} />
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
  extra: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: A.line },
  link: { alignSelf: 'flex-start' },
  cCarte: { paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.l, borderRadius: 20, borderWidth: 0 },
  cTitre: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: A.ink },
  cExplique: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '400',
    color: A.muted,
    marginTop: 4,
    marginBottom: ESPACE.m,
  },
  cGrille: { flexDirection: 'row', flexWrap: 'wrap', rowGap: ESPACE.l, marginBottom: ESPACE.xs },
  cCase: { width: '33.33%', alignItems: 'center', paddingHorizontal: 2 },
  cNombre: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: A.ink,
    fontVariant: ['tabular-nums'],
  },
  cNom: { marginTop: ESPACE.s, fontSize: 15, lineHeight: 19, color: A.ink, textAlign: 'center' },
  cEtat: { marginTop: 2, fontSize: 13, lineHeight: 17, color: A.muted, textAlign: 'center' },
  cEtatOk: { fontWeight: '700', color: A.greenText },
}));
