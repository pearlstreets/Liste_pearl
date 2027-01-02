// Panneau Progrès de la section Muscu (design Atelier Vert, écran 11) : semaine et régularité, poids de
// corps avec courbe et saisie, records, récupération par muscle et historique des séances.
// Rendu dans le ScrollView du parent : pas de défilement vertical ici.
// Avec `suivi` (onglet Muscu) : pesées du suivi du jour et de Muscu réunies (une seule courbe, chaque pesée
// écrite dans les deux), graphiques semaine / mois / année du suivi et carte repliable « Photos et mesures ».
// Analyses (components/menus/muscu/progres) : séries de la semaine par muscle, plateaux, score de force et
// records, carte de récupération du corps, calendrier, historique complet, partage et import Strong / Hevy.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { GhostButton, Field } from '../ui';
import ShareLink from '../ShareLink';
import useProposal from '../useProposal';
import { mondayISO } from '../../../lib/menus/weeks';
import { LIEN_PEARL_LIST, progressShareText } from '../../../lib/menus/partage';
import { useMuscu } from './MuscuContext';
import { parseNum } from './ProfileForm';
import {
  A,
  TYPE,
  Card,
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
import { dureeLongue, texteDuree } from '../../../lib/menus/muscuDuree';
import { weightTrend, currentWeight } from '../../../lib/menus/muscu';
import { pointsPoids } from '../../../lib/menus/suivi';
import { GraphiquesSuivi } from '../suivi/TableauSuivi';
import AvantApres from '../suivi/AvantApres';
import { ETATS, RAYON, ESPACE, MARCHE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { effortSeance, volumeExercice, texteSeance } from '../../../lib/menus/muscuStats';
import VolumeSemaine from './progres/VolumeSemaine';
import CarteRecup from './progres/CarteRecup';
import MedaillesSerie from './MedaillesSerie';
import Plateaux from './progres/Plateaux';
import ScoreForce from './progres/ScoreForce';
import CalendrierSeances from './progres/CalendrierSeances';
import ImportCsv from './progres/ImportCsv';
import Outils from './progres/Outils';
import useArchives from './progres/useArchives';
import { partagerTexte } from './progres/commun';

const HISTORY_SHORT = 5;
/** Séances ajoutées à l'historique à chaque « Voir plus » (liste complète sans tout dessiner d'un coup). */
const HISTORY_STEP = 20;
const RECORDS_MAX = 4;
const CHART_H = 96;
/** Délai pour annuler la suppression d'une séance (elle n'est retirée du journal qu'ensuite). */
const UNDO_MS = 10000;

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
        link: LIEN_PEARL_LIST,
        signature: t('share.signature'),
      })}
      etape="partage_sport"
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
      <Ionicons name="chevron-forward" size={18} color={A.muted} />
    </TouchableOpacity>
  );
});

/**
 * Séance commencée mais pas terminée (gardée par « Reprendre plus tard ») : nom, début, séries faites et
 * exercices commencés ; « Reprendre » rouvre la séance, « Réinitialiser » l'efface après confirmation.
 * Mode lecture : carte seule, sans boutons.
 */
function SeanceNonTerminee({ onReprendre }) {
  const { t, active, discard, lecture, lang, dayName, exName } = useMuscu();
  if (!active) return null;
  const exos = Array.isArray(active.exercises) ? active.exercises : [];
  const faites = exos.reduce((n, x) => n + (x.sets || []).filter((z) => z && z.done).length, 0);
  const commences = exos.filter((x) => (x.sets || []).some((z) => z && z.done));
  const d = new Date(Number(active.startedAt) || Date.now());
  const cle = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
  const reinitialiser = () =>
    ask(t('muscu.pr_enCoursResetTitle'), t('muscu.pr_enCoursResetText'), [
      { text: t('muscu.wk_cancel'), style: 'cancel' },
      { text: t('muscu.pr_enCoursReset'), style: 'destructive', onPress: () => discard() },
    ]);
  return (
    <Card style={s.enCours}>
      <View style={s.enCoursTete}>
        <Ionicons name="time-outline" size={16} color={A.greenText} />
        <Text style={s.enCoursLbl} numberOfLines={1}>
          {t('muscu.pr_enCoursTitle')}
        </Text>
      </View>
      <Text style={s.enCoursNom} numberOfLines={2}>
        {dayName(active)}
      </Text>
      <Text style={s.histMeta} numberOfLines={1}>
        {`${longDate(cle, lang)} · ${t('muscu.pr_enCoursSeries', { count: faites, n: faites })}`}
      </Text>
      {commences.length ? (
        <View style={s.enCoursExos}>
          {commences.map((x, i) => (
            <Text key={`${x.exId}-${i}`} style={s.enCoursExo} numberOfLines={1}>
              {`· ${exName(x.exId)}`}
            </Text>
          ))}
        </View>
      ) : null}
      {lecture ? null : (
        <>
          <BlackButton
            label={t('muscu.pr_enCoursResume')}
            icon="play"
            onPress={onReprendre}
            style={s.enCoursBtn}
          />
          <BlackButton
            white
            label={t('muscu.pr_enCoursReset')}
            icon="refresh-outline"
            onPress={reinitialiser}
            style={s.enCoursBtn2}
          />
        </>
      )}
    </Card>
  );
}

export default function ProgressPanel({ suivi: sp, onOuvrirAujourdhui, onReprendre } = {}) {
  const {
    t,
    log: logCtx,
    profile,
    dayName,
    removeSession,
    fmt,
    today,
    exName,
    lecture,
    personneId,
    program,
  } = useMuscu();
  const [detail, setDetail] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [weightOpen, setWeightOpen] = useState(false);
  const [nbVus, setNbVus] = useState(HISTORY_SHORT);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // Muscle touché dans « Cette semaine par muscle » : sa récupération sur la carte du corps, en feuille.
  const [muscleVu, setMuscleVu] = useState(null);
  // Journal du contexte : l'import CSV le met à jour lui-même (reloadLog), aucun journal gardé en double.
  const log = logCtx;

  // Suppression d'une séance : cachée tout de suite, retirée du journal après UNDO_MS sauf « Annuler ».
  // Départ de l'écran avant la fin : la suppression part aussitôt (jamais perdue ni oubliée).
  const [aRetirer, setARetirer] = useState(null);
  const retrait = useRef({ id: null, timer: null });
  const removeRef = useRef(removeSession);
  removeRef.current = removeSession;
  const errRef = useRef(null);
  const confirmerRetrait = useCallback(async (id) => {
    const ok = await removeRef.current(id);
    if (!ok && errRef.current) errRef.current();
  }, []);
  useEffect(
    () => () => {
      const r = retrait.current;
      if (r.timer) {
        clearTimeout(r.timer);
        r.timer = null;
        removeRef.current(r.id);
      }
    },
    []
  );

  const logVu = useMemo(
    () => (aRetirer && Array.isArray(log) ? log.filter((x) => x && x.id !== aRetirer) : log),
    [log, aRetirer]
  );

  // Pesées : suivi du jour et Muscu réunis (le suivi l'emporte le même jour), sinon la fiche seule.
  const pesees = useMemo(() => {
    if (sp && sp.suivi) return pointsPoids(sp.suivi, { muscu: profile });
    return (profile && profile.weights) || [];
  }, [sp, profile]);

  // Santé connectée (montre, balance) : passée par MuscuScreen depuis useSuivi, personne principale seulement.
  const santeSp = sp ? sp.sante : undefined;
  const extMuscu = useMemo(() => ({ muscu: profile, log, sante: santeSp }), [profile, log, santeSp]);

  const stats = useMemo(
    () => trainingStats(logVu, (profile && profile.trainDays) || 3, today),
    [logVu, profile, today]
  );
  const recs = useMemo(() => {
    const all = [...records(logVu).entries()]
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
  }, [logVu]);
  const history = useMemo(
    () => [...(logVu || [])].filter(Boolean).sort((a, b) => b.startedAt - a.startedAt),
    [logVu]
  );

  // Archives annuelles (séances au-delà du journal) : relues à la demande, en lecture seule, après le journal.
  const arch = useArchives(personneId, log);
  const histoire = useMemo(
    () => (arch.seances && arch.seances.length ? [...history, ...arch.seances] : history),
    [history, arch.seances]
  );
  const opened = openId ? histoire.find((x) => x.id === openId) : null;
  const openedArchive = !!opened && !history.some((x) => x.id === opened.id);
  const shown = histoire.slice(0, nbVus);

  errRef.current = () => {
    setARetirer(null);
    ask(t('muscu.pr_deleteErrorTitle'), t('muscu.pr_deleteErrorText'), [
      { text: 'OK', style: 'cancel' },
    ]);
  };

  const confirmDelete = () => {
    if (!opened) return;
    const id = opened.id;
    setOpenId(null);
    const r = retrait.current;
    // Une autre séance en attente : la sienne part maintenant (une seule annulation possible à la fois).
    if (r.timer) {
      clearTimeout(r.timer);
      confirmerRetrait(r.id);
    }
    r.id = id;
    r.timer = setTimeout(() => {
      r.timer = null;
      confirmerRetrait(id).finally(() => setARetirer((cur) => (cur === id ? null : cur)));
    }, UNDO_MS);
    setARetirer(id);
  };

  const annulerRetrait = () => {
    const r = retrait.current;
    if (r.timer) clearTimeout(r.timer);
    r.timer = null;
    r.id = null;
    setARetirer(null);
  };

  const hasLog = !!logVu && logVu.length > 0;

  return (
    <View>
      {/* Séance commencée, pas terminée : en haut, avant les tuiles ou la carte vide. */}
      <SeanceNonTerminee onReprendre={onReprendre || onOuvrirAujourdhui} />
      {hasLog ? (
        <View style={s.statsRow}>
          <View style={[s.tuile, s.tuileFoncee]}>
            <Text style={[s.tuileVal, s.tuileValFoncee]} numberOfLines={1} adjustsFontSizeToFit>
              {String(stats.monthSessions)}
            </Text>
            <Text style={[s.tuileLib, s.tuileLibFoncee]} numberOfLines={2}>
              {t('muscu.td_month')}
            </Text>
          </View>
          <View style={s.tuile}>
            <View style={s.tuileLigne}>
              <Ionicons name="flame" size={18} color={stats.streakWeeks > 0 ? '#FF7A1A' : A.muted} />
              <Text style={s.tuileVal} numberOfLines={1} adjustsFontSizeToFit>
                {String(stats.streakWeeks)}
              </Text>
            </View>
            <Text style={s.tuileLib} numberOfLines={2}>
              {t('muscu.td_streak', { count: stats.streakWeeks })}
            </Text>
          </View>
          <View style={s.tuile}>
            <Text style={s.tuileVal} numberOfLines={1} adjustsFontSizeToFit>
              {fmt(stats.weekVolume)}
            </Text>
            <Text style={s.tuileLib} numberOfLines={2}>
              {t('muscu.td_volume')}
            </Text>
          </View>
        </View>
      ) : (
        <Card style={s.empty}>
          <Ionicons name="trending-up" size={28} color={A.greenText} />
          <TexteEquilibre style={s.emptyTitle}>{t('muscu.pr_emptyTitle')}</TexteEquilibre>
          <TexteEquilibre style={s.emptyText}>{t('muscu.pr_emptyText')}</TexteEquilibre>
          {lecture ? null : (
            <BlackButton
              white
              label={t('muscu.pg_impVideBouton', 'Importer depuis Strong ou Hevy')}
              icon="download-outline"
              onPress={() => setImportOpen(true)}
              style={s.emptyBtn}
            />
          )}
        </Card>
      )}

      {hasLog ? <MedaillesSerie semaines={stats.streakWeeks} record={stats.recordWeeks} /> : null}

      <WeightCard profile={profile} all={pesees} onAdd={() => setWeightOpen(true)} />

      {recs.length ? (
        <>
          <Text style={s.sectionLabel}>{t('muscu.pr_records')}</Text>
          <Card style={s.recCard}>
            {recs.map(([id, r], i) => (
              <TouchableOpacity
                key={id}
                onPress={() => setDetail(id)}
                activeOpacity={0.7}
                accessibilityRole="button"
                style={[s.recRow, i < recs.length - 1 && s.divider]}
              >
                <View style={[s.trophee, i === 0 && s.tropheeOr]}>
                  <Ionicons name="trophy" size={15} color={i === 0 ? '#412402' : A.ink} />
                </View>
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
          </Card>
        </>
      ) : null}

      {hasLog ? <CarteRecup journal={logVu} /> : null}

      {hasLog ? <SemaineTenue stats={stats} /> : null}

      {hasLog ? <Plateaux journal={logVu} onOuvrir={setDetail} /> : null}

      {hasLog ? <VolumeSemaine journal={logVu} onMuscle={setMuscleVu} /> : null}


      {sp && sp.suivi ? (
        <>
          <Text style={s.sectionLabel}>{t('suivi.tableau')}</Text>
          <GraphiquesSuivi
            m={sp.m}
            suivi={sp.suivi}
            ext={extMuscu}
            onAjouter={lecture ? undefined : onOuvrirAujourdhui}
          />
        </>
      ) : null}

      {hasLog ? <ScoreForce journal={logVu} onOuvrir={setDetail} /> : null}



      {hasLog ? <CalendrierSeances journal={logVu} onOuvrir={setOpenId} /> : null}

      {aRetirer ? (
        <View style={s.undo} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Text style={s.undoTxt} numberOfLines={2}>
            {t('muscu.pr_deleted', 'Séance supprimée')}
          </Text>
          <TextLink label={t('muscu.pr_cancel')} onPress={annulerRetrait} style={s.undoBtn} />
        </View>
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
          {histoire.length > nbVus ? (
            <TextLink
              label={t('muscu.pg_voirPlus', {
                count: Math.min(HISTORY_STEP, histoire.length - nbVus),
                total: histoire.length,
                defaultValue: 'Voir {{count}} de plus ({{total}} au total)',
              })}
              onPress={() => setNbVus((v) => v + HISTORY_STEP)}
              style={s.seeAll}
            />
          ) : null}
          {histoire.length <= nbVus && arch.disponible ? (
            <TextLink
              label={
                arch.chargement
                  ? t('muscu.pg_archChargement', 'Chargement…')
                  : t('muscu.pg_archVoir', 'Voir les séances plus anciennes (archive)')
              }
              onPress={() => {
                if (arch.chargement) return;
                arch.charger();
                setNbVus((v) => v + HISTORY_STEP);
              }}
              style={s.seeAll}
            />
          ) : null}
          {histoire.length <= nbVus && histoire.length > HISTORY_SHORT ? (
            <TextLink
              label={t('muscu.av_st_seeLess')}
              onPress={() => setNbVus(HISTORY_SHORT)}
              style={s.seeAll}
            />
          ) : null}
        </>
      ) : null}

      {sp && sp.suivi ? (
        <Card style={s.photos}>
          <TouchableOpacity
            onPress={() => setPhotosOpen((v) => !v)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityState={{ expanded: photosOpen }}
            style={s.photosHead}
          >
            <Text style={[s.histTitle, { flex: 1 }]}>
              {t('muscu.pr_photos', 'Photos et mesures')}
            </Text>
            <Ionicons name={photosOpen ? 'chevron-up' : 'chevron-down'} size={20} color={A.muted} />
          </TouchableOpacity>
          {photosOpen ? (
            <AvantApres
              suivi={sp.suivi}
              ext={extMuscu}
              modifier={sp.modifier}
              lang={sp.m ? sp.m.lang : undefined}
              lecture={!!sp.lecture}
            />
          ) : null}
        </Card>
      ) : null}

      {/* Import Strong / Hevy toujours ici (aussi proposé plus haut quand le journal est vide), avec le partage. */}
      {hasLog || program ? <Outils onImporter={() => setImportOpen(true)} /> : null}

      <Sheet
        visible={!!opened}
        onClose={() => setOpenId(null)}
        title={opened ? dayName(opened) : ''}
        full
      >
        {opened ? (
          <SessionDetail
            session={opened}
            onDelete={lecture || openedArchive ? null : confirmDelete}
          />
        ) : null}
      </Sheet>
      <WeightSheet
        visible={weightOpen}
        onClose={() => setWeightOpen(false)}
        profile={profile}
        all={pesees}
      />
      <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
      <Sheet
        visible={!!muscleVu}
        onClose={() => setMuscleVu(null)}
        title={t('muscu.av_st_recovery')}
      >
        {muscleVu ? <CarteRecup key={muscleVu} journal={logVu} sansTitre muscle={muscleVu} /> : null}
      </Sheet>
      <ImportCsv
        visible={importOpen}
        onClose={() => setImportOpen(false)}
        journal={log}
      />
    </View>
  );
}

/** Détail d'une séance passée : résumé puis chaque exercice et ses séries. */
function SessionDetail({ session, onDelete }) {
  const { t, exName, fmt, lang, dayName } = useMuscu();
  const st = sessionStats(session);
  const effort = effortSeance(session);
  const partager = () =>
    partagerTexte(
      texteSeance(session, {
        titre: dayName(session),
        date: longDate(session.date, lang),
        exName,
        fmt,
        minutes: (n) => t('muscu.pr_minutes', { n }),
        series: (n) => t('muscu.pg_series', { count: n, n, defaultValue: '{{n}} séries' }),
        volume: (v) => t('muscu.kg', { n: v }),
        serieKg: (kg, reps) => t('muscu.pr_setKg', { kg, reps }),
        serieBw: (reps) => t('muscu.pr_setBw', { reps }),
        serieSec: (sec) => (dureeLongue(sec) ? texteDuree(t, sec) : t('muscu.pr_setSec', { s: sec })),
        signature: t('share.signature'),
      }),
      dayName(session)
    );
  return (
    <View style={{ paddingBottom: 16 }}>
      <View style={s.detailTop}>
        <Text style={[s.detailDate, { flex: 1, marginBottom: 0 }]}>
          {longDate(session.date, lang)}
        </Text>
        {effort ? (
          <Text style={s.effort}>
            {effort === 'easy'
              ? t('muscu.pg_effortEasy', 'Facile')
              : effort === 'hard'
                ? t('muscu.pg_effortHard', 'Difficile')
                : t('muscu.pg_effortOk', 'Correct')}
          </Text>
        ) : null}
      </View>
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
              {volumeExercice(x) > 0 ? (
                <Text style={s.detailExVol}>{t('muscu.kg', { n: fmt(volumeExercice(x), 0) })}</Text>
              ) : null}
            </View>
            {sets.map((z, j) => (
              <View key={j} style={s.detailSet}>
                <Text style={s.detailSetNum}>{j + 1}</Text>
                <Text style={s.detailSetTxt}>
                  {sec
                    ? dureeLongue(z.reps)
                      ? texteDuree(t, z.reps)
                      : t('muscu.pr_setSec', { s: z.reps })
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
        <BlackButton
          white
          label={t('muscu.pg_partSeance', 'Partager cette séance')}
          icon="share-outline"
          onPress={partager}
          style={s.shareBtn}
        />
        {onDelete ? (
          <GhostButton
            label={t('muscu.pr_delete')}
            icon="trash-outline"
            danger
            onPress={onDelete}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Carte du poids : poids actuel, variation depuis la plus ancienne pesée des 30 derniers jours, courbe. */
function WeightCard({ profile, all: allIn, onAdd }) {
  const { t, fmt, lang } = useMuscu();
  const all = useMemo(
    () => (Array.isArray(allIn) ? allIn : (profile && profile.weights) || []),
    [allIn, profile]
  );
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
  // Aucun poids connu : invitation centrée et bouton sur toute la largeur (pas de « - kg » à moitié vide).
  if (!now)
    return (
      <Card style={s.weightCard}>
        <Text style={TYPE.label}>{t('muscu.av_st_weight')}</Text>
        <View style={s.weightVide}>
          <Ionicons name="scale-outline" size={26} color={A.greenText} />
          <TexteEquilibre style={s.weightVideTxt}>
            {t('muscu.av_st_weightNone', 'Ajoutez votre poids pour suivre son évolution.')}
          </TexteEquilibre>
        </View>
        <BlackButton label={t('muscu.av_st_addWeight')} icon="add" onPress={onAdd} />
      </Card>
    );
  return (
    <Card style={s.weightCard}>
      <View style={s.weightTop}>
        <Text style={TYPE.label}>{t('muscu.av_st_weight')}</Text>
        {changeTxt ? <Text style={s.weightChange}>{changeTxt}</Text> : null}
      </View>
      <Text style={s.weightNow}>
        {fmt(now)}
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
            // En arabe, `left` est mis en miroir par React Native, pas l'angle.
            const ang = Math.atan2(b.y - a.y, b.x - a.x) * (I18nManager.isRTL ? -1 : 1);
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
function WeightSheet({ visible, onClose, profile, all }) {
  const { t, fmt, lang, addWeighIn, removeWeighIn } = useMuscu();
  const [txt, setTxt] = useState('');
  const liste = useMemo(
    () => (Array.isArray(all) ? all : (profile && profile.weights) || []),
    [all, profile]
  );
  const trend = useMemo(
    () => (profile ? weightTrend({ ...profile, weights: liste }) : null),
    [profile, liste]
  );
  const valid = parseNum(txt, 30, 300) != null;

  const add = useCallback(() => {
    const n = parseNum(txt, 30, 300);
    if (n === undefined || n === null) return;
    // Pesée écrite dans le suivi (même valeur dans « Aujourd'hui ») ; la fiche suit ce poids.
    addWeighIn(n);
    setTxt('');
  }, [txt, addWeighIn]);

  const remove = useCallback((date) => removeWeighIn(date), [removeWeighIn]);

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
          <TexteEquilibre style={s.rangeBad}>
            {t('muscu.av_range', { min: 30, max: 300, unit: 'kg' })}
          </TexteEquilibre>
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
        {liste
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
  statsRow: { flexDirection: 'row', gap: 8 },
  // Tuiles des 3 chiffres du haut : la première sombre (chiffre vert fluo), les autres blanches.
  tuile: {
    flex: 1,
    backgroundColor: A.card,
    borderRadius: 16,
    paddingVertical: ESPACE.m,
    paddingHorizontal: 10,
    minHeight: 78,
  },
  tuileFoncee: { backgroundColor: SOMBRE ? 'rgba(255,255,255,0.08)' : '#3A4048' },
  tuileLigne: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tuileVal: { fontSize: 22, lineHeight: 26, fontWeight: '800', color: A.ink, letterSpacing: -0.5 },
  tuileValFoncee: { color: MARCHE.accent },
  tuileLib: { fontSize: 11, lineHeight: 14, fontWeight: '600', color: A.muted, marginTop: 2 },
  tuileLibFoncee: { color: 'rgba(255,255,255,0.75)' },
  recCard: { paddingVertical: ESPACE.xs, paddingHorizontal: ESPACE.l },
  trophee: {
    width: 28,
    height: 28,
    minWidth: 28,
    minHeight: 28,
    maxWidth: 28,
    maxHeight: 28,
    borderRadius: 14,
    flexShrink: 0,
    backgroundColor: SOMBRE ? 'rgba(255,255,255,0.10)' : '#DADDD6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  tropheeOr: { backgroundColor: '#FFC83D' },
  empty: { alignItems: 'center', paddingVertical: ESPACE.xl, paddingHorizontal: ESPACE.xl },
  emptyTitle: { ...TYPE.title, marginTop: ESPACE.m, textAlign: 'center' },
  emptyText: { ...TYPE.small, textAlign: 'center', marginTop: ESPACE.s },
  emptyBtn: { alignSelf: 'stretch', marginTop: ESPACE.l },
  enCours: { marginBottom: ESPACE.l, paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
  enCoursTete: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  enCoursLbl: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: A.greenText },
  enCoursNom: { ...TYPE.title, marginTop: ESPACE.s },
  enCoursExos: { marginTop: ESPACE.s },
  enCoursExo: { ...TYPE.small, marginTop: 2 },
  enCoursBtn: { alignSelf: 'stretch', marginTop: ESPACE.l },
  enCoursBtn2: { alignSelf: 'stretch', marginTop: ESPACE.s },
  sectionLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: A.muted,
    marginTop: ESPACE.xl,
    marginBottom: ESPACE.s,
  },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: A.rest,
    borderRadius: RAYON.carte,
    paddingVertical: ESPACE.m,
    paddingHorizontal: ESPACE.l,
    marginTop: ESPACE.l,
  },
  undoTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: A.ink },
  undoBtn: { marginStart: ESPACE.m },
  photos: { marginTop: ESPACE.xl, paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.l },
  photosHead: { flexDirection: 'row', alignItems: 'center' },
  weightCard: { marginTop: ESPACE.m, paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.l },
  weightTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weightChange: { fontSize: 13, fontWeight: '700', color: A.greenText },
  weightNow: { ...TYPE.number, marginTop: ESPACE.xs },
  weightUnit: { fontSize: 16, fontWeight: '600', color: A.muted, letterSpacing: 0 },
  weightEmpty: { ...TYPE.small, marginTop: 12 },
  weightVide: { alignItems: 'center', paddingTop: ESPACE.m, paddingBottom: ESPACE.l },
  weightVideTxt: { ...TYPE.small, textAlign: 'center', marginTop: ESPACE.s },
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
  histRow: { flexDirection: 'row', alignItems: 'center', height: 60 },
  histTitle: { fontSize: 16, fontWeight: '700', color: A.ink },
  histMeta: { fontSize: 13, color: A.muted, marginTop: 2 },
  seeAll: { alignSelf: 'center', marginTop: ESPACE.m },
  trend: {
    backgroundColor: A.greenPale,
    borderRadius: RAYON.petit,
    padding: ESPACE.m,
    marginTop: ESPACE.m,
  },
  trendTxt: { fontSize: 14, fontWeight: '600', color: A.ink },
  trendEmpty: { ...TYPE.small, marginTop: ESPACE.m },
  rangeBad: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
    color: ETATS.alerte.texte,
    marginTop: 8,
  },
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
  detailExVol: { fontSize: 13, fontWeight: '600', color: A.muted, marginStart: ESPACE.s },
  detailTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  effort: {
    fontSize: 12,
    fontWeight: '700',
    color: A.ink,
    backgroundColor: A.greenPale,
    borderRadius: RAYON.puce,
    paddingHorizontal: ESPACE.s,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  shareBtn: { alignSelf: 'stretch', marginBottom: ESPACE.s },
  detailSet: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingLeft: 16 },
  detailSetNum: { width: 24, fontSize: 13, fontWeight: '800', color: A.muted },
  detailSetTxt: { fontSize: 14, color: A.ink, fontWeight: '600' },
  deleteWrap: { alignItems: 'center', marginTop: ESPACE.l },
}));
