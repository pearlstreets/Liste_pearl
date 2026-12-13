// « Cette semaine par muscle » : séries de la semaine en cours par groupe musculaire contre la zone cible
// (selon niveau et objectif), barre colorée (en dessous, dans la zone, au-dessus) et repères de la zone.
// Toucher une ligne ouvre la récupération du muscle (carte du corps). La ligne sert aussi à la carte de
// montée d'Aujourd'hui : mêmes chiffres, même arrondi, même zone (volumeParMuscle).
import React, { memo, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../ui/IoniconsSens';
import { useMuscu } from '../MuscuContext';
import { A, Card, TextLink } from '../kit';
import { volumeParMuscle } from '../../../../lib/menus/muscuStats';
import { ESPACE } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import TexteEquilibre from '../../../ui/TexteEquilibre';
import { couleurZone, Titre } from './commun';

const COURT = 6;

export const Ligne = memo(function Ligne({ v, nom, t, fmt, onPress }) {
  const echelle = Math.max(v.max * 1.25, v.sets, 1);
  const pct = Math.min(1, v.sets / echelle);
  const c = couleurZone(v.zone);
  const zoneTxt =
    v.zone === 'sous'
      ? t('muscu.pg_zoneSous', 'En dessous')
      : v.zone === 'audessus'
        ? t('muscu.pg_zoneAu', 'Au-dessus')
        : t('muscu.pg_zoneOk', 'Dans la zone');
  const Cadre = onPress ? TouchableOpacity : View;
  return (
    <Cadre
      style={s.ligne}
      accessible
      {...(onPress
        ? {
            onPress: () => onPress(v.muscle),
            activeOpacity: 0.7,
            accessibilityRole: 'button',
            accessibilityHint: t('muscu.pg_voirRecupMuscle', 'Voir la récupération de ce muscle'),
          }
        : null)}
      accessibilityLabel={`${nom}, ${t('muscu.pg_series', {
        count: v.sets,
        n: fmt(v.sets),
        defaultValue: '{{n}} séries',
      })}, ${t('muscu.pg_cible', { min: v.min, max: v.max, defaultValue: 'cible {{min}} à {{max}}' })}, ${zoneTxt}`}
    >
      <Text style={s.nom} numberOfLines={2}>
        {nom}
      </Text>
      <View style={s.piste}>
        <View
          style={[
            s.zone,
            { left: `${(v.min / echelle) * 100}%`, width: `${((v.max - v.min) / echelle) * 100}%` },
          ]}
        />
        <View style={[s.barre, { width: `${pct * 100}%`, backgroundColor: c }]} />
      </View>
      <Text style={s.val} numberOfLines={1}>
        <Text style={[s.valN, { color: v.zone === 'optimal' ? A.greenText : A.ink }]}>
          {fmt(v.sets)}
        </Text>
        <Text style={s.valZ}>{` / ${v.min}-${v.max}`}</Text>
      </Text>
      {onPress ? (
        <Ionicons name="chevron-forward" size={14} color={A.muted} style={s.chevron} />
      ) : null}
    </Cadre>
  );
});

/** journal : séances affichées ; onMuscle(muscle) : toucher une ligne (récupération du muscle). */
function VolumeSemaine({ journal, onMuscle }) {
  const ctx = useMuscu();
  const { t, profile, program, today, muscleName, fmt } = ctx;
  const log = Array.isArray(journal) ? journal : ctx.log;
  const [tout, setTout] = useState(false);
  const [aide, setAide] = useState(false);
  const liste = useMemo(
    () =>
      volumeParMuscle(log, {
        today,
        goal: profile && profile.goal,
        level: profile && profile.level,
        program,
      }),
    [log, today, profile, program]
  );
  // Les muscles travaillés d'abord (les plus chargés en haut), puis ceux du programme pas encore faits.
  const tries = useMemo(
    () => [...liste].sort((a, b) => (b.sets > 0) - (a.sets > 0) || b.sets / b.max - a.sets / a.max),
    [liste]
  );
  if (!tries.length) return null;
  const vus = tout ? tries : tries.slice(0, COURT);
  const ok = liste.filter((v) => v.zone === 'optimal').length;
  return (
    <>
      <Titre>{t('muscu.pg_semaineMuscle', 'Cette semaine par muscle')}</Titre>
      <Card style={s.carte}>
        <TouchableOpacity
          onPress={() => setAide((x) => !x)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: aide }}
          style={s.tete}
        >
          <Text style={s.resume} numberOfLines={2}>
            {t('muscu.pg_zonesOk', {
              count: ok,
              total: liste.length,
              defaultValue: '{{count}} muscles sur {{total}} dans la zone',
            })}
          </Text>
          <Ionicons name="information-circle-outline" size={18} color={A.muted} />
        </TouchableOpacity>
        {aide ? (
          <TexteEquilibre style={s.aide}>
            {t(
              'muscu.pg_zonesAide',
              'Séries faites depuis lundi. Un muscle aidant compte pour une demi-série. La zone cible dépend de votre niveau et de votre objectif.'
            )}
          </TexteEquilibre>
        ) : null}
        {vus.map((v) => (
          <Ligne
            key={v.muscle}
            v={v}
            nom={muscleName(v.muscle)}
            t={t}
            fmt={fmt}
            onPress={onMuscle}
          />
        ))}
        <View style={s.legende}>
          {['sous', 'optimal', 'audessus'].map((z) => (
            <View key={z} style={s.leg}>
              <View style={[s.pastille, { backgroundColor: couleurZone(z) }]} />
              <Text style={s.legTxt}>
                {z === 'sous'
                  ? t('muscu.pg_zoneSous', 'En dessous')
                  : z === 'audessus'
                    ? t('muscu.pg_zoneAu', 'Au-dessus')
                    : t('muscu.pg_zoneOk', 'Dans la zone')}
              </Text>
            </View>
          ))}
        </View>
      </Card>
      {tries.length > COURT ? (
        <TextLink
          label={tout ? t('muscu.av_st_seeLess') : t('muscu.av_st_seeAll')}
          onPress={() => setTout((x) => !x)}
          style={s.voir}
        />
      ) : null}
    </>
  );
}

export default memo(VolumeSemaine);

const s = creerStyles(() => ({
  carte: { paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.l },
  tete: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.s, minHeight: 28 },
  resume: { flex: 1, fontSize: 14, fontWeight: '700', color: A.ink, marginEnd: ESPACE.s },
  aide: { fontSize: 13, lineHeight: 18, color: A.muted, marginBottom: ESPACE.s },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 30, paddingVertical: 2 },
  // Nom sur deux lignes au besoin (« Ischio-jambiers », langues longues), jamais coupé par « … ».
  nom: { width: 92, fontSize: 13, lineHeight: 16, fontWeight: '600', color: A.ink },
  piste: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: A.line,
    marginHorizontal: ESPACE.s,
    overflow: 'hidden',
  },
  zone: { position: 'absolute', top: 0, bottom: 0, backgroundColor: A.greenPale },
  barre: { height: 8, borderRadius: 4 },
  val: { minWidth: 62, textAlign: 'right' },
  valN: { fontSize: 13, fontWeight: '800' },
  valZ: { fontSize: 12, fontWeight: '500', color: A.muted },
  chevron: { marginStart: 4 },
  legende: { flexDirection: 'row', flexWrap: 'wrap', marginTop: ESPACE.s, gap: ESPACE.m },
  leg: { flexDirection: 'row', alignItems: 'center' },
  pastille: { width: 8, height: 8, borderRadius: 4, marginEnd: 6 },
  legTxt: { fontSize: 12, color: A.muted },
  voir: { alignSelf: 'center', marginTop: ESPACE.s },
}));
