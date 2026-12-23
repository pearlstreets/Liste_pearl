// Consignes de l'exercice en cours (écran de séance portrait) en une seule ligne de pastilles compactes :
// prochaine étape (« +1 répétition », « +2,5 kg »), variante, tempo, superset ou repos (« Repos 2 min 30 »),
// dernière série dégressive, règle d'effort. Mêmes données que IntensityNotes (MonteeCard.js) ; une pastille
// touchée montre sa phrase complète dessous (retouchée : refermée).
import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useMuscu } from './MuscuContext';
import { A, TYPE } from './kit';
import { ESPACE, RAYON, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { stepFor } from '../../../lib/menus/muscuMontee';
import { stepLabel } from './MonteeCard';

/** « 45 s », « 2 min », « 2 min 30 ». */
export function dureeCourte(t, sec) {
  const v = Math.max(0, Math.round(Number(sec) || 0));
  if (v < 60) return t('muscu.wk_sec', { n: v });
  const m = Math.floor(v / 60);
  const r = v % 60;
  return r
    ? t('muscu.av_wk_dur_ms', { m, s: String(r).padStart(2, '0') })
    : t('muscu.av_wk_dur_m', { m });
}

/** Libellé court de l'étape suivante (muscuProgression.nextStep), '' sans étape. */
function etapeCourte(t, fmt, step) {
  if (!step) return '';
  if (step.kind === 'level') return t('muscu.sx.chip_level', { n: step.n, m: step.m });
  if (step.kind === 'kg') return t('muscu.sx.chip_kg', { kg: fmt(step.kg, 2) });
  if (step.kind === 'secs') return t('muscu.sx.chip_secs', { n: step.n });
  return t('muscu.sx.chip_reps');
}

export default function PastillesConseils({ ex, partner, lastSet }) {
  const { t, log, fmt, snapFor, whereOf, active, exName, plan } = useMuscu();
  const [ouverte, setOuverte] = useState(null);
  if (!ex) return null;
  const step = stepFor(log, ex.exId, snapFor(whereOf(active)));
  const day = plan && active ? plan.program.days.find((d) => d.id === active.dayId) : null;
  const planned = day ? day.exercises.find((x) => x.exId === ex.exId) : null;
  const rest = partner ? Math.max(ex.rest || 0, partner.rest || 0, 60) : ex.rest;
  const items = [];
  const court = etapeCourte(t, fmt, step);
  if (court) items.push({ key: 'step', court, long: stepLabel(t, fmt, step) });
  if (planned && planned.from)
    items.push({ key: 'variant', court: t('muscu.sx.chip_variant'), long: t('muscu.prog_newVariant') });
  if (planned && planned.tempo)
    items.push({ key: 'tempo', court: t('muscu.sx.chip_tempo'), long: t('muscu.prog_tempo') });
  if (partner)
    items.push({
      key: 'rest',
      court: t('muscu.sx.chip_rest', { d: dureeCourte(t, rest) }),
      long: t('muscu.prog_superset', { name: exName(partner.exId), s: rest }),
    });
  else if (ex.rest > 0)
    items.push({
      key: 'rest',
      court: t('muscu.sx.chip_rest', { d: dureeCourte(t, ex.rest) }),
      long: t('muscu.prog_restHint', { s: ex.rest }),
    });
  if (ex.dropLast && lastSet)
    items.push({ key: 'drop', court: t('muscu.sx.chip_drop'), long: t('muscu.prog_dropLast') });
  items.push({ key: 'rir', court: t('muscu.sx.chip_rir'), long: t('muscu.prog_rir') });
  const detail = items.find((it) => it.key === ouverte);
  return (
    <View style={s.bloc}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.rangee}
        keyboardShouldPersistTaps="handled"
      >
        {items.map((it) => {
          const on = it.key === ouverte;
          return (
            <TouchableOpacity
              key={it.key}
              onPress={() => setOuverte(on ? null : it.key)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={it.long}
              accessibilityState={{ expanded: on }}
              style={[s.pastille, on && s.pastilleOn]}
            >
              <Text style={[s.txt, on && s.txtOn]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {it.court}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      {detail ? <TexteEquilibre style={[TYPE.small, s.detail]}>{detail.long}</TexteEquilibre> : null}
    </View>
  );
}

const s = creerStyles(() => ({
  bloc: { marginBottom: ESPACE.m },
  rangee: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
  pastille: {
    minHeight: 44,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: A.line,
    backgroundColor: A.greenPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleOn: { borderColor: A.greenText },
  txt: { ...TYPO.boutonPetit, color: A.ink },
  txtOn: { color: A.greenText },
  detail: { marginTop: ESPACE.s },
}));
