// Montée en charge de la semaine (Muscu) : semaine de montée ou semaine allégée, séries par muscle (faites
// contre la zone cible, même calcul et même ligne que Progrès > Cette semaine par muscle), proposition d'une
// séance de plus, et petits textes réutilisés par les séances (étape suivante, consignes d'intensité).
import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, TYPE, Card, TextLink, ask, MARCHE, MAX_FONT, useRangeeSens } from './kit';
import { ESPACE } from '../../ui/marche';
import { extraSessionAdvice, stepFor } from '../../../lib/menus/muscuMontee';
import { musclesDeLaSemaine } from '../../../lib/menus/muscuStats';
import { Ligne } from './progres/VolumeSemaine';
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

/** Ratio d'avancement d'un muscle vers le bas de sa zone (tri « les moins avancés d'abord »). */
const avancement = (v) => (v.min > 0 ? v.sets / v.min : v.sets > 0 ? 1 : 0);

/** Ligne compacte de l'accueil : nom (38 %), barre 10 px avec les deux repères de la zone, « 3 / 8-14 ». */
function LigneCompacte({ v, nom, t, fmt }) {
  const rangee = useRangeeSens();
  const echelle = Math.max(v.max * 1.25, v.sets, 1);
  const pct = Math.min(1, v.sets / echelle);
  const ok = v.zone === 'optimal';
  const debut = rangee ? 'right' : 'start';
  return (
    <View
      style={[s.cLigne, rangee]}
      accessible
      accessibilityLabel={`${nom}, ${t('muscu.pg_series', { count: v.sets, n: fmt(v.sets), defaultValue: '{{n}} séries' })}, ${t('muscu.pg_cible', { min: v.min, max: v.max, defaultValue: 'cible {{min}} à {{max}}' })}`}
    >
      <Text style={s.cNom} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
        {nom}
      </Text>
      <View style={s.cPiste}>
        <View style={s.cFond} />
        <View
          style={[
            s.cBarre,
            { [debut]: 0, width: `${pct * 100}%`, backgroundColor: ok ? MARCHE.accent : A.muted },
          ]}
        />
        <View style={[s.cRepere, { [debut]: `${(v.min / echelle) * 100}%` }]} />
        <View style={[s.cRepere, { [debut]: `${(v.max / echelle) * 100}%` }]} />
      </View>
      <View style={[s.cVal, rangee]}>
        <Ionicons
          name="checkmark-circle"
          size={14}
          color={A.greenText}
          style={[s.cCoche, !ok && s.cCocheVide]}
        />
        <Text
          style={[s.cValTxt, ok && { color: A.greenText }]}
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_FONT}
        >
          {`${fmt(v.sets)} / ${v.min}-${v.max}`}
        </Text>
      </View>
    </View>
  );
}

export default function MonteeCard({ compact = false }) {
  const [tous, setTous] = useState(false);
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
  if (compact) {
    const visibles = tous
      ? rows
      : rows
          .map((v, i) => ({ v, i }))
          .sort((a, b) => avancement(a.v) - avancement(b.v) || a.i - b.i)
          .slice(0, 3)
          .map((x) => x.v);
    return (
      <Card style={s.cCarte}>
        <Text style={s.cTitre} maxFontSizeMultiplier={MAX_FONT}>
          {weekLabel(t, plan.state)}
        </Text>
        <Text style={s.cExplique} maxFontSizeMultiplier={MAX_FONT}>
          {t('muscu.montee_explique')}
        </Text>
        {visibles.map((v) => (
          <LigneCompacte key={v.muscle} v={v} nom={muscleName(v.muscle)} t={t} fmt={fmt} />
        ))}
        {rows.length > 3 ? (
          <TouchableOpacity
            onPress={() => setTous((x) => !x)}
            style={s.cBascule}
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={s.cBasculeTxt} maxFontSizeMultiplier={MAX_FONT}>
              {tous ? t('muscu.v2_seeLess') : t('muscu.montee_voir_tous', { n: rows.length })}
            </Text>
          </TouchableOpacity>
        ) : null}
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
  cLigne: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  cNom: { width: '38%', paddingRight: ESPACE.s, fontSize: 15, lineHeight: 18, color: A.ink },
  cPiste: { flex: 1, height: 14, justifyContent: 'center' },
  cFond: { height: 10, borderRadius: 5, backgroundColor: A.line },
  cBarre: { position: 'absolute', top: 2, height: 10, borderRadius: 5 },
  cRepere: {
    position: 'absolute',
    top: 0,
    width: 2,
    height: 14,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: A.ink,
  },
  cVal: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 96,
    justifyContent: 'flex-end',
    paddingLeft: ESPACE.s,
  },
  cCoche: { marginRight: ESPACE.xs },
  cCocheVide: { opacity: 0 },
  cValTxt: { fontSize: 13, fontWeight: '700', color: A.ink, fontVariant: ['tabular-nums'] },
  cBascule: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: ESPACE.xs,
  },
  cBasculeTxt: { fontSize: 15, fontWeight: '700', color: A.greenText },
}));
