// Score de force : 1RM estimé (Epley) rapporté au poids du corps, par groupe musculaire et global (100 = niveau
// avancé), avec la tendance sur 4 semaines. « Détails » : score de chaque muscle et records par exercice
// (plus lourde charge, plus de répétitions, meilleure série en volume).
import React, { memo, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../ui/IoniconsSens';
import { useMuscu } from '../MuscuContext';
import { A, Card, Bar, Sheet, TextLink } from '../kit';
import { shortDate } from '../ExerciseDetail';
import { scoreForce, recordsDetail, niveauScore } from '../../../../lib/menus/muscuStats';
import { currentWeight } from '../../../../lib/menus/muscu';
import { dureeLongue, texteDuree } from '../../../../lib/menus/muscuDuree';
import { ETATS, ESPACE, RAYON } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import TexteEquilibre from '../../../ui/TexteEquilibre';
import { Titre } from './commun';

const RECORDS_COURT = 12;

const libNiveau = (t, n) =>
  n === 'debutant'
    ? t('muscu.pg_nivDebutant', 'Débutant')
    : n === 'intermediaire'
      ? t('muscu.pg_nivInter', 'Intermédiaire')
      : n === 'avance'
        ? t('muscu.pg_nivAvance', 'Avancé')
        : t('muscu.pg_nivElite', 'Élite');

function Tendance({ v, t }) {
  if (v === null || v === undefined) return null;
  const c = v > 0 ? A.greenText : v < 0 ? ETATS.erreur.texte : A.muted;
  return (
    <Text style={[s.tend, { color: c }]}>
      {v === 0
        ? t('muscu.av_st_stable')
        : t('muscu.pg_tendance', {
            n: `${v > 0 ? '+' : ''}${v}`,
            defaultValue: '{{n}} en 4 semaines',
          })}
    </Text>
  );
}

function ScoreForce({ onOuvrir, journal }) {
  const ctx = useMuscu();
  const { t, profile, today, muscleName, exName, fmt, lang } = ctx;
  const log = Array.isArray(journal) ? journal : ctx.log;
  const [ouvert, setOuvert] = useState(false);
  const [tous, setTous] = useState(false);
  const poids = useMemo(() => {
    try {
      return profile ? currentWeight(profile) : null;
    } catch {
      return null;
    }
  }, [profile]);
  const score = useMemo(
    () => scoreForce(log, { poidsKg: poids, sex: profile && profile.sex, today }),
    [log, poids, profile, today]
  );
  const recs = useMemo(() => (ouvert ? recordsDetail(log) : []), [ouvert, log]);
  if (!score) return null;
  const top = score.parMuscle.slice(0, 3);
  const recsVus = tous ? recs : recs.slice(0, RECORDS_COURT);
  const kg = (n) => t('muscu.kg', { n: fmt(n) });
  const serie = (r, unit) =>
    unit === 'sec'
      ? dureeLongue(r.reps)
        ? texteDuree(t, r.reps)
        : t('muscu.pr_setSec', { s: r.reps })
      : r.kg > 0
        ? t('muscu.pr_setKg', { kg: fmt(r.kg), reps: r.reps })
        : t('muscu.pr_setBw', { reps: r.reps });

  return (
    <>
      <Titre>{t('muscu.pg_scoreForce', 'Score de force')}</Titre>
      <Card style={s.carte}>
        <TouchableOpacity
          onPress={() => setOuvert(true)}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityHint={t('muscu.pg_details', 'Détails')}
        >
          <View style={s.tete}>
            <Text style={s.score}>{score.global}</Text>
            <View style={{ flex: 1, marginStart: ESPACE.m }}>
              <Text style={s.niveau}>{libNiveau(t, score.niveau)}</Text>
              <Tendance v={score.tendance} t={t} />
            </View>
            <Ionicons name="chevron-forward" size={18} color={A.muted} />
          </View>
          {top.map((m) => (
            <View key={m.muscle} style={s.ligne}>
              <Text style={s.nom} numberOfLines={2}>
                {muscleName(m.muscle)}
              </Text>
              <View style={{ flex: 1, marginHorizontal: ESPACE.s }}>
                <Bar value={Math.min(100, m.score)} max={100} color={A.green} height={6} />
              </View>
              <Text style={s.val}>{m.score}</Text>
            </View>
          ))}
          {score.poidsEstime ? (
            <TexteEquilibre style={s.note}>
              {t('muscu.pg_poidsEstime', 'Ajoutez votre poids pour un score plus juste.')}
            </TexteEquilibre>
          ) : null}
        </TouchableOpacity>
      </Card>

      <Sheet
        visible={ouvert}
        onClose={() => setOuvert(false)}
        title={t('muscu.pg_scoreForce', 'Score de force')}
        full
      >
        <TexteEquilibre style={s.aide}>
          {t(
            'muscu.pg_scoreAide',
            'Votre meilleure série des 90 derniers jours, en 1RM estimé rapporté à votre poids. 100 correspond à un niveau avancé.'
          )}
        </TexteEquilibre>
        {score.parMuscle.map((m) => (
          <View key={m.muscle} style={s.ligneG}>
            <Text style={s.nomG} numberOfLines={2}>
              {muscleName(m.muscle)}
            </Text>
            <View style={{ flex: 1, marginHorizontal: ESPACE.s }}>
              <Bar value={Math.min(100, m.score)} max={100} color={A.green} height={6} />
            </View>
            <Text style={s.val}>{m.score}</Text>
            <Text style={s.nivMini} numberOfLines={1}>
              {libNiveau(t, niveauScore(m.score))}
            </Text>
          </View>
        ))}

        {recs.length ? (
          <>
            <Titre>{t('muscu.pg_records', 'Records par exercice')}</Titre>
            {recsVus.map((r) => (
              <TouchableOpacity
                key={r.exId}
                onPress={() => {
                  setOuvert(false);
                  // Une feuille à la fois : la fiche de l'exercice s'ouvre une fois celle-ci fermée (iOS).
                  if (onOuvrir) setTimeout(() => onOuvrir(r.exId), 400);
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                style={s.rec}
              >
                <View style={s.recTete}>
                  <Text style={s.recNom} numberOfLines={1}>
                    {exName(r.exId)}
                  </Text>
                  <Text style={s.recDate}>{shortDate(r.dernier, lang)}</Text>
                </View>
                <View style={s.recVals}>
                  {r.charge ? (
                    <Text style={s.puce}>
                      {`${t('muscu.pg_recCharge', 'Charge')} · ${serie(r.charge, r.unit)}`}
                    </Text>
                  ) : null}
                  {r.reps &&
                  !(r.charge && r.charge.reps === r.reps.reps && r.charge.kg === r.reps.kg) ? (
                    <Text style={s.puce}>
                      {`${t('muscu.pg_recReps', 'Répétitions')} · ${serie(r.reps, r.unit)}`}
                    </Text>
                  ) : null}
                  {r.volume ? (
                    <Text style={s.puce}>
                      {`${t('muscu.pg_recVolume', 'Volume')} · ${kg(r.volume.volume)}`}
                    </Text>
                  ) : null}
                  {r.e1rm > 0 ? <Text style={s.puce}>{`1RM · ${kg(r.e1rm)}`}</Text> : null}
                </View>
              </TouchableOpacity>
            ))}
            {recs.length > RECORDS_COURT ? (
              <TextLink
                label={tous ? t('muscu.av_st_seeLess') : t('muscu.av_st_seeAll')}
                onPress={() => setTous((x) => !x)}
                style={{ marginTop: ESPACE.m }}
              />
            ) : null}
          </>
        ) : null}
        <View style={{ height: ESPACE.l }} />
      </Sheet>
    </>
  );
}

export default memo(ScoreForce);

const s = creerStyles(() => ({
  carte: { paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
  tete: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.s },
  score: { fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -1, color: A.ink },
  niveau: { fontSize: 15, fontWeight: '700', color: A.ink },
  tend: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 26 },
  nom: { width: 92, fontSize: 13, fontWeight: '600', color: A.ink },
  val: { width: 30, textAlign: 'right', fontSize: 13, fontWeight: '700', color: A.ink },
  note: { fontSize: 12, color: A.muted, marginTop: ESPACE.s },
  aide: { fontSize: 13, lineHeight: 18, color: A.muted, marginBottom: ESPACE.m },
  ligneG: { flexDirection: 'row', alignItems: 'center', minHeight: 34 },
  nomG: { width: 96, fontSize: 14, fontWeight: '600', color: A.ink },
  nivMini: { width: 92, textAlign: 'right', fontSize: 12, color: A.muted, marginStart: ESPACE.s },
  rec: { paddingVertical: ESPACE.m, borderBottomWidth: 1, borderBottomColor: A.line },
  recTete: { flexDirection: 'row', alignItems: 'center' },
  recNom: { flex: 1, fontSize: 15, fontWeight: '700', color: A.ink, marginEnd: ESPACE.s },
  recDate: { fontSize: 12, color: A.muted },
  recVals: { flexDirection: 'row', flexWrap: 'wrap', marginTop: ESPACE.xs, gap: 6 },
  puce: {
    fontSize: 12,
    fontWeight: '600',
    color: A.ink,
    backgroundColor: A.greenPale,
    borderRadius: RAYON.puce,
    paddingHorizontal: ESPACE.s,
    paddingVertical: 3,
    overflow: 'hidden',
  },
}));
