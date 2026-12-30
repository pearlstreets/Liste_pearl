// Réglages de la section Muscu : rangées groupées avec un résumé d'une ligne, chacune ouvre une feuille
// qui reprend les champs détaillés de la fiche (ProfileForm). Tout est facultatif. « Ajouter une personne »
// (suivre l'entraînement d'un proche) vit ici, plus en haut de l'écran Muscu. Repos par défaut, programmes
// précédents et rappels : components/menus/muscu/ReglagesMuscu.js.
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Share } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, TYPE, Sheet, BlackButton, ScreenTitle, ask } from './kit';
import { RAYON, TAILLES, ESPACE, MARCHE, rondNav, ICONE_NAV } from '../../ui/marche';
import { Fields, summary, useFmt } from './ProfileForm';
import { hourLabel, clockLabel } from '../../../lib/menus/muscu';
import { lieuAffiche } from '../../../lib/menus/sport';
import MaterielManquant, { useSportPrefs } from './MaterielManquant';
import AjoutPersonne from '../personnes/AjoutPersonne';
import { ouvrirAbonnement } from '../personnes/usePersonnes';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { exporterCsv, lireSuivi } from '../../../lib/menus/suivi';
import { PersonnageAnimations, ReposDefaut, ProgrammesPrecedents, RappelsMuscu } from './ReglagesMuscu';

// Rangées : clé, rubrique de ProfileForm, partie des champs.
const GROUPS = [
  {
    key: 'you',
    rows: [
      { key: 'profile', step: 'you' },
      { key: 'goal', step: 'goal', part: 'goal' },
    ],
  },
  {
    key: 'train',
    rows: [
      { key: 'gear', step: 'gear' },
      { key: 'week', step: 'week', part: 'week' },
      { key: 'focus', step: 'goal', part: 'focus' },
    ],
  },
  { key: 'nutri', rows: [{ key: 'day', step: 'week', part: 'day' }] },
];

/** Heure pleine « 18h00 » (l'heure peut avoir des minutes), à l'usage de la langue. */
const hourFull = (h) => clockLabel(Math.round(h * 60));

/** Résumé du matériel : disques, haltères, barre, kettlebells et accessoires, sinon le résumé de la fiche. */
function gearSummary(v, t, fmt, sport) {
  if (v.place === 'salle') return summary('gear', v, t, fmt, sport);
  const h = v.home || {};
  const list = (a) => {
    const x = a.map((n) => fmt(n));
    return x.length > 1
      ? `${x.slice(0, -1).join(', ')} ${t('muscu.av_hub_and')} ${x[x.length - 1]}`
      : x[0];
  };
  const parts = [];
  // Salle et maison : le lieu d'abord (« Les deux »), puis tout le matériel de la maison.
  if (v.place === 'mixte') parts.push(t('muscu.pf2_place_mixte'));
  const dehors = lieuAffiche(v.place, sport) === 'exterieur';
  if (dehors) parts.push(t('muscu.sp_lieu_exterieur'));
  if (h.halteres === 'disques' && (h.disques || []).length)
    parts.push(
      t('muscu.av_hub_gearPlates', {
        list: list([...h.disques].map((d) => d.kg).sort((a, b) => a - b)),
      })
    );
  else if (h.halteres === 'fixes' && (h.fixes || []).length)
    parts.push(t('muscu.av_hub_gearFixes', { list: list(h.fixes) }));
  if (h.barre) parts.push(t('muscu.pf2_bar'));
  if ((h.kettlebells || []).length)
    parts.push(t('muscu.av_hub_gearKb', { list: list(h.kettlebells) }));
  (h.items || []).forEach((x) => parts.push(t(`muscu.pf2_item_${x}`)));
  return parts.length > (v.place === 'mixte' || dehors ? 1 : 0)
    ? parts.join(', ')
    : summary('gear', v, t, fmt, sport);
}

/** Ce qui oblige à refaire le programme quand cela change. */
const planKey = (p) =>
  JSON.stringify([
    p.trainDays,
    p.trainWeekdays,
    p.trainMin,
    p.place,
    p.gymDays,
    p.level,
    p.goal,
    p.activite,
    p.focus,
    p.home,
  ]);

export default function SettingsPanel({ onBack, bottomPad = 60, p, personnes }) {
  const { t, profile, patchProfile, program, regenerate, log, personneId } = useMuscu();
  const { kg: fmt, days } = useFmt();
  const [sport] = useSportPrefs();
  const [open, setOpen] = useState(null);
  const [ajout, setAjout] = useState(false);
  // Ajout d'une personne : mêmes conditions que l'ancien « + » des pastilles (limite atteinte : Pearl One).
  const ajoutPossible = !!(p && p.pret && (p.peutAjouter || p.limiteAtteinte));
  const before = useRef(null);
  const scroll = useRef(null);
  // Dernière version de regenerate : la feuille se ferme avant que la question ne soit posée.
  const regen = useRef(regenerate);
  regen.current = regenerate;

  const openRow = useCallback(
    (row) => {
      before.current = planKey(profile);
      setOpen(row);
    },
    [profile]
  );

  // Fermeture : si les jours, le lieu, le niveau, les muscles ou le matériel ont changé, proposer d'adapter.
  const close = useCallback(() => {
    setOpen(null);
    if (program && before.current !== null && before.current !== planKey(profile)) {
      ask(t('muscu.hub_updateTitle'), t('muscu.av_hub_updateText'), [
        { text: t('muscu.hub_keep'), style: 'cancel' },
        { text: t('muscu.hub_update'), onPress: () => regen.current() },
      ]);
    }
    before.current = null;
  }, [program, profile, t]);

  // Séances et suivi en CSV (texte), partagés par la feuille de partage du téléphone.
  const [exportEnCours, setExportEnCours] = useState(false);
  const exporter = useCallback(async () => {
    if (exportEnCours) return;
    setExportEnCours(true);
    try {
      const suivi = await lireSuivi(personneId).catch(() => null);
      const csv = exporterCsv(
        suivi,
        { muscu: profile, log },
        {
          seances: t('muscu.export_seances'),
          suivi: t('muscu.export_suivi'),
          date: t('muscu.export_date'),
          seance: t('muscu.export_seance'),
          duree: t('muscu.export_duree'),
          series: t('muscu.export_series'),
          volume: t('muscu.export_volume'),
          poids: t('muscu.export_poids'),
          eau: t('muscu.export_eau'),
          sommeil: t('muscu.export_sommeil'),
          humeur: t('muscu.export_humeur'),
          kcal: t('muscu.export_kcal'),
          faite: t('muscu.export_faite'),
        }
      );
      await Share.share({ title: t('muscu.export_titre'), message: csv });
    } catch {
      // partage annulé ou indisponible : rien à faire
    } finally {
      setExportEnCours(false);
    }
  }, [exportEnCours, personneId, profile, log, t]);

  const sum = (row) => {
    const v = profile;
    if (row.key === 'profile') return summary('you', v, t, fmt);
    if (row.key === 'goal') return t(`muscu.av_hub_goal_${v.goal}`);
    if (row.key === 'gear') return gearSummary(v, t, fmt, sport);
    if (row.key === 'week')
      return t('muscu.av_hub_weekSum', { count: v.trainDays, h: hourFull(v.trainHour) });
    if (row.key === 'focus') {
      const f = v.focus || [];
      return f.length ? f.map((m) => t(`muscu.muscle_${m}`)).join(', ') : t('muscu.pf2_focusAll');
    }
    return `${t('muscu.pf2_mealsN', { n: v.meals })}, ${t('muscu.pf2_wakeSleep', {
      w: hourLabel(v.wakeHour * 60),
      s: hourLabel(v.sleepHour * 60),
    })}`;
  };

  return (
    <ScrollView
      ref={scroll}
      style={s.fill}
      contentContainerStyle={[s.scroll, { paddingBottom: bottomPad }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      <TouchableOpacity
        onPress={onBack}
        style={s.back}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('muscu.hub_title')}
      >
        <View style={rondNav()}>
          <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
        </View>
        <Text style={s.backTxt}>{t('muscu.hub_title')}</Text>
      </TouchableOpacity>
      <ScreenTitle title={t('muscu.av_hub_settings')} small style={{ marginTop: 6 }} />
      {personnes ? <View style={s.personnes}>{personnes}</View> : null}

      {GROUPS.map((g) => (
        <View key={g.key}>
          <Text style={s.grp}>{t(`muscu.av_hub_grp_${g.key}`)}</Text>
          <View style={s.list}>
            {g.rows.map((row, i) => (
              <TouchableOpacity
                key={row.key}
                onPress={() => openRow(row)}
                activeOpacity={0.7}
                accessibilityRole="button"
                style={[s.row, i > 0 && s.sep]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.rowT}>{t(`muscu.av_hub_row_${row.key}`)}</Text>
                  <Text style={s.rowS} numberOfLines={row.key === 'gear' ? 3 : 2}>
                    {sum(row)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={A.muted} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
      <TexteEquilibre style={s.note}>{t('muscu.av_hub_optional')}</TexteEquilibre>

      <PersonnageAnimations />
      <ReposDefaut />
      <ProgrammesPrecedents />
      {/* Rappels : ceux de la personne principale (fiche et journal lus par les notifications). */}
      {!personneId ? <RappelsMuscu /> : null}

      {ajoutPossible ? (
        <>
          <Text style={s.grp}>{t('muscu.set_grpPersons', 'Personnes suivies')}</Text>
          <View style={s.list}>
            <TouchableOpacity
              onPress={() => (p.peutAjouter ? setAjout(true) : ouvrirAbonnement())}
              activeOpacity={0.7}
              accessibilityRole="button"
              style={s.row}
            >
              <Ionicons name="person-add-outline" size={20} color={A.ink} style={s.rowIcone} />
              <View style={{ flex: 1 }}>
                <Text style={s.rowT}>{t('personnes.ajouter')}</Text>
                <Text style={s.rowS} numberOfLines={2}>
                  {t('muscu.set_addPersonSub', "Suivez l'entraînement d'un proche")}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={A.muted} />
            </TouchableOpacity>
          </View>
        </>
      ) : null}

      <MaterielManquant profile={profile} t={t} />

      <Text style={s.grp}>{t('muscu.export_grp')}</Text>
      <View style={s.list}>
        <TouchableOpacity
          onPress={exporter}
          disabled={exportEnCours}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ busy: exportEnCours }}
          style={s.row}
        >
          <View style={{ flex: 1 }}>
            <Text style={s.rowT}>{t('muscu.export_titre')}</Text>
            <Text style={s.rowS} numberOfLines={2}>
              {t('muscu.export_aide')}
            </Text>
          </View>
          <Ionicons name="share-outline" size={18} color={A.faint} />
        </TouchableOpacity>
      </View>

      <Text style={s.grp}>{t('muscu.snd_about')}</Text>
      <View style={[s.list, s.about]}>
        <TexteEquilibre style={s.rowS}>{t('muscu.snd_credits')}</TexteEquilibre>
      </View>

      {ajout && p ? <AjoutPersonne p={p} onClose={() => setAjout(false)} /> : null}

      <Sheet
        visible={!!open}
        onClose={close}
        full={!!open && open.key !== 'profile'}
        title={open ? t(`muscu.av_hub_row_${open.key}`) : ''}
        footer={
          <BlackButton
            label={t('muscu.av_hub_done')}
            onPress={close}
            height={54}
            style={{ marginTop: 12 }}
          />
        }
      >
        {open ? (
          <View style={{ paddingBottom: 32 }}>
            <Fields
              step={open.step}
              part={open.part}
              v={profile}
              onPatch={patchProfile}
              t={t}
              fmt={fmt}
              days={days}
            />
          </View>
        ) : null}
      </Sheet>
    </ScrollView>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1 },
  scroll: { paddingHorizontal: TAILLES.marge, paddingBottom: 60 },
  back: { flexDirection: 'row', alignItems: 'center', height: 44, marginTop: 6 },
  backTxt: { fontSize: 15, fontWeight: '500', color: A.muted, marginLeft: 4 },
  grp: {
    fontSize: 13,
    fontWeight: '600',
    color: A.muted,
    textTransform: 'uppercase',
    marginTop: ESPACE.xl,
    marginBottom: ESPACE.s,
    marginLeft: ESPACE.xs,
  },
  list: {
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  row: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: ESPACE.m,
    paddingLeft: ESPACE.l,
    paddingRight: ESPACE.l,
  },
  sep: { borderTopWidth: 1, borderTopColor: A.line },
  rowT: { ...TYPE.title },
  rowS: { ...TYPE.small, marginTop: 3 },
  rowIcone: { marginRight: ESPACE.m },
  personnes: { marginTop: ESPACE.m },
  note: { ...TYPE.small, lineHeight: 20, marginTop: ESPACE.l, marginHorizontal: ESPACE.xs },
  about: { paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
}));
