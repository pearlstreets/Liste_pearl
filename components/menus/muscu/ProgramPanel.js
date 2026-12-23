// Panneau Programme de la section Muscu (design Atelier Vert) : « Votre semaine », une ligne par jour,
// la séance du jour ou la prochaine dépliée en carte blanche, page « Modifier » (SeanceSheet :
// remplacer, régler, retirer, ajouter un exercice), séance renommée, dupliquée, retirée ou
// déplacée à un autre jour, modèles de programme et bibliothèque d'exercices.
// Séries, repos et durée affichés : toujours ceux de la semaine (plan du contexte), les mêmes que la séance.
// Rendu dans le ScrollView du parent : pas de défilement vertical ici.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Stepper, GhostButton, Field } from '../ui';
import { useMuscu } from './MuscuContext';
import {
  Card,
  MuscleTag,
  Sheet,
  BlackButton,
  TextLink,
  ChipToggle,
  A,
  TYPE,
  clock,
  muscleColor,
  MUSCLE_TINT,
  keyboardDone,
} from './kit';
import JourSemaine from './JourSemaine';
import ExercisePicker from './ExercisePicker';
import MaterielManquant, { useSportPrefs } from './MaterielManquant';
import ModelesSheet from './ModelesSheet';
import ComposerSheet from './ComposerSheet';
import { materielManquant } from '../../../lib/menus/sport';
import ExerciseDetail from './ExerciseDetail';
import SeanceSheet from './SeanceSheet';
import { AnimPoster } from './AnimLoop';
import {
  swapInProgram,
  addToProgram,
  editInProgram,
  moveInProgram,
  estimateMinutes,
  dateKey,
  cleanProgram,
} from '../../../lib/menus/muscuTraining';
import {
  renameDay,
  duplicateDay,
  removeDay,
  moveWeekday,
  setSetsInProgram,
  setRestInProgram,
  autoInProgram,
  activeOverride,
  cleanOverride,
} from '../../../lib/menus/muscuProgramme';
import { movedWeekPlan } from '../../../lib/menus/muscuMoves';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { animFor } from '../../../lib/menus/muscuAnim';
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { leger, selection } from '../../../lib/natif/haptique';

const JOURS = [0, 1, 2, 3, 4, 5, 6];
/** Exercices d'une séance, au plus (même limite que le programme). */
const MAX_EXERCICES = 15;

/** Plage de répétitions lisible : « 8-12 » ou « 30-60 s » pour un exercice tenu. */
const repsRange = (x, ex, t) => {
  const r = x.repsMin === x.repsMax ? `${x.repsMin}` : `${x.repsMin}-${x.repsMax}`;
  return ex && ex.unit === 'sec' ? t('muscu.pg_seconds', { n: r }) : r;
};

/** Image de l'exercice, ou une icône sobre (exercice personnel, sans animation). */
const Vignette = memo(function Vignette({ exId, style }) {
  const anim = animFor(exId);
  if (anim && anim.poster) return <AnimPoster anim={anim} style={[s.poster, style]} />;
  const ex = exerciseById(exId);
  return (
    <View
      style={[s.poster, s.vignette, { backgroundColor: (ex && MUSCLE_TINT[ex.muscle]) ? MUSCLE_TINT[ex.muscle][0] : A.rest }, style]}
    >
      <Ionicons name="barbell-outline" size={18} color={ex ? muscleColor(ex.muscle) : A.muted} />
    </View>
  );
});

/** Ligne d'un exercice dans la carte du jour : image du mouvement, nom, « 3 x 8-12 » en gras à droite. */
const ExerciseLine = memo(function ExerciseLine({ x, onPress, first }) {
  const { exName, t } = useMuscu();
  const ex = exerciseById(x.exId);
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={[s.exLine, !first && s.exLineSep]}
    >
      <Vignette exId={x.exId} style={s.posterSeance} />
      <Text style={s.exName} numberOfLines={2}>
        {exName(x.exId)}
      </Text>
      <Text style={s.exSets}>{`${x.sets} x ${repsRange(x, ex, t)}`}</Text>
    </TouchableOpacity>
  );
});

export default function ProgramPanel({ onReinitialiser }) {
  const {
    t,
    program,
    setProgram,
    regenerate,
    profile,
    patchProfile,
    exName,
    muscleName,
    ownedFor,
    weekdays,
    dayName,
    lang,
    log,
    today,
    adaptDay,
    plan,
    editProgram,
    offerUndo,
    lecture,
    active,
  } = useMuscu();
  // Dernier programme, lu par les actions répondues plus tard.
  const progRef = useRef(program);
  progRef.current = program;
  // Exercice en cours de modification : { dayId, index } (place dans le programme enregistré).
  const [edit, setEdit] = useState(null);
  // Réglages d'une séance (nom, dupliquer, jour, retirer) : { dayId, w }.
  const [dayEdit, setDayEdit] = useState(null);
  const [nom, setNom] = useState('');
  // Bibliothèque d'exercices ('browse').
  const [picker, setPicker] = useState(null);
  const [detail, setDetail] = useState(null);
  const [modeles, setModeles] = useState(false);
  // « Composer ma semaine » : le brouillon reste ici, fermer la feuille ne le perd pas.
  const [composer, setComposer] = useState(false);
  const [brouillon, setBrouillon] = useState(null);
  const [jourCompose, setJourCompose] = useState(null);
  // Programme ou jours changés ailleurs (modèle, « Recréer », à la main) : le brouillon repart de la nouvelle semaine.
  const semaineActuelle = useMemo(
    () => JSON.stringify([program ? program.days : null, weekdays]),
    [program, weekdays]
  );
  useEffect(() => {
    setBrouillon(null);
    setJourCompose(null);
  }, [semaineActuelle]);
  const fromLibrary = useRef(false);
  // Ligne dépliée (index de jour de semaine, null = automatique).
  const [openW, setOpenW] = useState(null);
  // Page « Modifier » : séance ouverte { dayId, w }, gardée le temps que la page glisse hors de l'écran.
  const [seance, setSeance] = useState(null);
  const [page, setPage] = useState(false);
  // Galerie de la page : { index } pour remplacer cet exercice, { ajout: true } pour en ajouter.
  const [galerie, setGalerie] = useState(null);
  // Programme d'avant le dernier exercice remplacé, ajouté ou retiré dans la page.
  const [avant, setAvant] = useState(null);
  // Matériel manquant (aussi dans les réglages) : nombre affiché sur le lien, détail dans une feuille.
  const [sport] = useSportPrefs();
  const [materielOpen, setMaterielOpen] = useState(false);
  const nbManquants = useMemo(() => {
    try {
      return materielManquant({
        place: profile && profile.place,
        home: profile && profile.home,
        souhaite: sport && sport.souhaite,
      }).length;
    } catch {
      return 0;
    }
  }, [profile, sport]);

  // Semaine type : même répartition que « Ma semaine » (weekPlan) ; un jour déjà fait montre la séance faite.
  // Aujourd'hui suit minuit et le retour dans l'app (today vient du contexte).
  const todayIdx = useMemo(() => {
    const [y, mo, d] = String(today).split('-').map(Number);
    return ((y ? new Date(y, mo - 1, d, 12) : new Date()).getDay() + 6) % 7;
  }, [today]);
  const week = useMemo(() => {
    if (!program) return [];
    const [y, mo, d] = String(today).split('-').map(Number);
    const now = y ? new Date(y, mo - 1, d, 12) : new Date();
    const byDate = {};
    for (const x of log || []) byDate[x.date] = x;
    const doneIdx = {};
    const whenOf = (w) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayIdx + w, 12);
    for (let w = 0; w <= todayIdx; w++) {
      const x = byDate[dateKey(whenOf(w).getTime())];
      if (x) doneIdx[w] = x;
    }
    // Séances manquées déplacées ou passées (« Ma semaine ») comprises : les deux écrans disent pareil.
    const wp = movedWeekPlan(
      program,
      log,
      weekdays,
      todayIdx,
      doneIdx,
      profile.moves,
      whenOf(0).getTime()
    );
    const sorted = Object.keys(wp)
      .map(Number)
      .sort((a, b) => a - b);
    // Ordre des séances à venir (pas encore faites), à partir d'aujourd'hui. Un jour passé sans séance
    // faite est « Séance non faite », comme sur Aujourd'hui, jamais « Prochaine ».
    const upcoming = sorted.filter((w) => w >= todayIdx && !doneIdx[w]);
    return Array.from({ length: 7 }, (_, w) => {
      const when = whenOf(w);
      const label = when.toLocaleDateString(lang, { weekday: 'short' }).replace('.', '');
      const fait = doneIdx[w];
      const faitDay = fait && fait.dayId ? program.days.find((x) => x.id === fait.dayId) : null;
      const n = upcoming.indexOf(w);
      return {
        w,
        label: label.charAt(0).toUpperCase() + label.slice(1),
        day: faitDay || wp[w] || null,
        done: !!fait,
        missed: !fait && w < todayIdx && !!wp[w],
        order: n >= 0 ? n : 99,
      };
    });
  }, [program, weekdays, log, lang, todayIdx, today, profile.moves]);

  // Consignes passagères de la barre « Demander » (sans jambes cette semaine, haltères seulement aujourd'hui).
  const ov = useMemo(() => activeOverride(profile.override, today), [profile.override, today]);
  const retablir = (part) => {
    const cur = cleanOverride(profile.override);
    patchProfile({
      override:
        part === 'muscles' ? { ...cur, muscles: [], until: null } : { ...cur, equip: [], equipDate: null },
    });
  };

  const feuilleComposer = (
    <ComposerSheet
      visible={composer}
      onClose={() => setComposer(false)}
      brouillon={brouillon}
      setBrouillon={setBrouillon}
      jour={jourCompose}
      setJour={setJourCompose}
      onValide={() => {
        setComposer(false);
        setOpenW(null);
      }}
    />
  );

  if (!program) {
    return (
      <View>
        <Card style={s.emptyCard}>
          <TexteEquilibre style={s.emptyTitle}>{t('muscu.pg_emptyTitle')}</TexteEquilibre>
          <TexteEquilibre style={s.emptyText}>{t('muscu.pg_emptyText')}</TexteEquilibre>
          <BlackButton
            label={t('muscu.pg_create')}
            icon="sparkles"
            onPress={() => regenerate()}
            style={s.emptyBtn}
          />
          {!lecture ? (
            <BlackButton
              white
              label={t('muscu.co_titre', 'Composer ma semaine')}
              icon="calendar"
              onPress={() => setComposer(true)}
              style={s.composerVide}
            />
          ) : null}
          <TextLink
            label={t('muscu.mp_modeles', 'Modèles')}
            onPress={() => setModeles(true)}
            style={s.emptyLink}
          />
        </Card>
        <ModelesSheet visible={modeles} onClose={() => setModeles(false)} />
        {feuilleComposer}
      </View>
    );
  }

  // Séance de la semaine telle qu'elle sera faite (plan) : séries, repos et durée de chaque exercice, par sa
  // place dans le programme enregistré (src).
  const planDay = (d) => (d && plan && plan.program.days.find((x) => x.id === d.id)) || null;
  const planned = (d, index) => {
    const pd = planDay(d);
    return (pd && pd.exercises.find((x) => x.src === index)) || null;
  };
  const shownDay = (d) => (!d ? d : adaptDay(d) || d);

  const editDay = edit ? program.days.find((d) => d.id === edit.dayId) : null;
  const editItem = editDay ? editDay.exercises[edit.index] : null;
  const editPlan = editItem ? planned(editDay, edit.index) : null;
  const editEx = editItem ? exerciseById(editItem.exId) : null;
  const isSec = editEx && editEx.unit === 'sec';
  const repMin = isSec ? 10 : 1;
  const repMax = isSec ? 300 : 30;
  const repStep = isSec ? 5 : 1;
  const fmtRep = (v) => (isSec ? t('muscu.pg_seconds', { n: v }) : String(v));

  const patch = (p) => {
    if (!edit) return;
    setProgram(editInProgram(program, edit.dayId, edit.index, p));
  };
  const setSets = (dayId, index, v) => setProgram(setSetsInProgram(progRef.current, dayId, index, v));
  const setRest = (v) => edit && setProgram(setRestInProgram(program, edit.dayId, edit.index, v));
  const setRepsMin = (v) => patch({ repsMin: v, repsMax: Math.max(v, editItem.repsMax) });
  const setRepsMax = (v) => patch({ repsMax: v, repsMin: Math.min(v, editItem.repsMin) });
  const move = (dir) => {
    if (!edit) return;
    const j = edit.index + dir;
    if (j < 0 || j >= editDay.exercises.length) return;
    setProgram(moveInProgram(program, edit.dayId, edit.index, dir));
    setEdit({ ...edit, index: j });
  };
  /* ---- page « Modifier » : remplacer, ajouter, retirer, avec « Annuler » dans la page ---- */
  const seanceDay = seance ? program.days.find((d) => d.id === seance.dayId) || null : null;
  const changerSeance = (next) => {
    const prec = progRef.current;
    const out = setProgram(next);
    if (!out) return;
    progRef.current = out;
    setAvant({ prec, out });
  };
  const annulable = avant && avant.out === program ? avant.prec : null;
  const ouvrirSeance = (d, w) => {
    setAvant(null);
    setSeance({ dayId: d.id, w });
    setPage(true);
  };
  const retirer = (dayId, index) => {
    selection();
    changerSeance(editInProgram(progRef.current, dayId, index, null));
  };
  const remove = () => {
    if (!edit || !editItem) return;
    const { dayId, index } = edit;
    setEdit(null);
    retirer(dayId, index);
  };
  // Exercices de la séance, variante de la semaine comprise (« Tractions négatives »).
  const prisDans = (d) =>
    d ? d.exercises.flatMap((x, i) => [x.exId, (planned(d, i) || x).exId]) : [];
  const choisirGalerie = (exId) => {
    if (!galerie || !seanceDay) return;
    leger();
    const dayId = seanceDay.id;
    const but = profile && profile.goal;
    if (!galerie.ajout) {
      setGalerie(null);
      changerSeance(swapInProgram(progRef.current, dayId, galerie.index, exId, but));
      return;
    }
    // Ajout : un appui ajoute, un second retire.
    const d = progRef.current.days.find((x) => x.id === dayId);
    const pris = d.exercises.findIndex((x, i) => x.exId === exId || (planned(d, i) || x).exId === exId);
    changerSeance(
      pris >= 0
        ? editInProgram(progRef.current, dayId, pris, null)
        : addToProgram(progRef.current, dayId, exId, but)
    );
  };

  const onPick = (exId) => {
    setPicker(null);
    fromLibrary.current = true;
    setDetail(exId);
  };

  /* ---- séance : nom, dupliquer, jour de la semaine, retirer ---- */
  const dayOfEdit = dayEdit ? program.days.find((d) => d.id === dayEdit.dayId) : null;
  const openDayEdit = (d, w) => {
    setNom(d.name || '');
    setDayEdit({ dayId: d.id, w });
  };
  const saveName = () => {
    if (!dayOfEdit || nom.trim() === (dayOfEdit.name || '')) return;
    setProgram(renameDay(progRef.current, dayOfEdit.id, nom));
  };
  const closeDayEdit = () => {
    saveName();
    setDayEdit(null);
  };
  const dupliquer = () => {
    if (!dayOfEdit) return;
    saveName();
    const r = duplicateDay(progRef.current, dayOfEdit.id);
    if (r) editProgram(r.program, 'mp_undoDuplique');
    setDayEdit(null);
    setPage(false);
  };
  const retirerSeance = () => {
    if (!dayOfEdit) return;
    const next = removeDay(progRef.current, dayOfEdit.id);
    setDayEdit(null);
    setPage(false);
    if (next) editProgram(next, 'mp_undoSeanceRetiree');
  };
  const changerJour = (to) => {
    if (!dayEdit) return;
    const r = moveWeekday(weekdays, dayEdit.w, to);
    if (!r) return;
    if (r.swap) {
      // Deux jours d'entraînement : leurs séances s'échangent (ordre de la semaine).
      const target = week[to] && week[to].day;
      const p = cleanProgram(progRef.current);
      const a = p ? p.days.findIndex((d) => d.id === dayEdit.dayId) : -1;
      const b = p && target ? p.days.findIndex((d) => d.id === target.id) : -1;
      if (a < 0 || b < 0 || a === b) return;
      const days = [...p.days];
      [days[a], days[b]] = [days[b], days[a]];
      editProgram({ ...p, days }, 'mp_undoJour');
    } else {
      const avant = profile.trainWeekdays;
      patchProfile({ trainWeekdays: r.weekdays });
      offerUndo('mp_undoJour', () => patchProfile({ trainWeekdays: avant }));
    }
    setOpenW(to);
    setDayEdit({ ...dayEdit, w: to });
    setSeance((x) => (x ? { ...x, w: to } : x));
  };

  // Exercice de la page en cours de remplacement (variante de la semaine comprise), ou null.
  const itemGalerie =
    galerie && !galerie.ajout && seanceDay ? seanceDay.exercises[galerie.index] : null;
  const aRemplacer = itemGalerie ? (planned(seanceDay, galerie.index) || itemGalerie).exId : null;

  // Ligne dépliée : celle choisie, sinon la séance d'aujourd'hui, sinon la prochaine à venir.
  const nextRow = week.filter((r) => r.day && r.order < 99).sort((a, b) => a.order - b.order)[0];
  const todayRow = week[todayIdx];
  const missedRow = week.find((r) => r.missed);
  const autoOpen =
    todayRow && todayRow.day
      ? todayIdx
      : nextRow
        ? nextRow.w
        : missedRow
          ? missedRow.w
          : null;
  const openIdx = openW === null ? autoOpen : openW;

  // Montée progressive : séances encore plus courtes que la durée choisie (expliqué, jamais une surprise).
  const choisi = Number(profile.trainMin) || 0;
  const court =
    plan &&
    plan.state &&
    !plan.state.deload &&
    choisi > 0 &&
    plan.minutes.length > 0 &&
    Math.max(...plan.minutes) <= choisi - 10;
  const groupe = (list) => list.map((m) => muscleName(m)).join(', ');

  return (
    <View>
      <Text style={s.title}>{t('muscu.v2_yourWeek')}</Text>
      {court ? (
        <TexteEquilibre style={s.hint}>
          {t('muscu.mp_monteeCourt', {
            n: choisi,
            defaultValue:
              'Montée progressive : séances un peu plus courtes que {{n}} min les premières semaines, le volume augmente ensuite.',
          })}
        </TexteEquilibre>
      ) : null}
      {ov.muscles.length ? (
        <View style={s.consigne}>
          <Text style={s.consigneTxt} numberOfLines={2}>
            {t('muscu.mp_sansSemaine', {
              list: groupe(ov.muscles),
              defaultValue: 'Cette semaine sans : {{list}}',
            })}
          </Text>
          <TextLink label={t('muscu.mp_retablir', 'Rétablir')} onPress={() => retablir('muscles')} />
        </View>
      ) : null}
      {ov.equip.length ? (
        <View style={s.consigne}>
          <Text style={s.consigneTxt} numberOfLines={2}>
            {t('muscu.mp_materielJour', {
              list: ov.equip.map((e) => t(`muscu.equip_${e}`)).join(', '),
              defaultValue: "Aujourd'hui seulement : {{list}}",
            })}
          </Text>
          <TextLink label={t('muscu.mp_retablir', 'Rétablir')} onPress={() => retablir('equip')} />
        </View>
      ) : null}

      {/* Les 7 jours en ronds (toujours des ronds) : un appui ouvre la séance de ce jour dessous. */}
      <View style={s.ronds}>
        {week.map((r) => {
          const sel = !!r.day && r.w === openIdx;
          const jour = r.w === todayIdx;
          return (
            <JourSemaine
              key={r.w}
              label={r.label}
              a11y={`${r.label}, ${r.day ? dayName(r.day) : t('muscu.v2_rest')}${r.missed ? `, ${t('muscu.wk_missed')}` : ''}`}
              selected={sel}
              today={jour}
              enCours={jour && !!active && !r.done}
              coche={!!r.done}
              state={r.done ? 'done' : r.missed ? 'missed' : r.day ? 'train' : 'rest'}
              onPress={r.day ? () => setOpenW(r.w) : undefined}
            />
          );
        })}
      </View>

      {(() => {
        const r = openIdx !== null && openIdx >= 0 ? week[openIdx] : null;
        if (!r || !r.day) return null;
        const day = shownDay(r.day);
        const raw = program.days.find((d) => d.id === r.day.id) || r.day;
        const isToday = r.w === todayIdx;
        return (
          <View key={r.w} style={s.openCard}>
            <View style={s.openHead}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setOpenW(-1)}
                accessibilityRole="button"
                accessibilityState={{ expanded: true }}
                style={s.openHeadMain}
              >
                <Text style={s.openDay} numberOfLines={1}>{r.label}</Text>
                <Text style={s.openName} numberOfLines={2}>
                  {dayName(day)}
                </Text>
                <Text style={s.openMeta} numberOfLines={1}>
                  {`${t('muscu.td_exercises', { count: day.exercises.length })} · ${t('muscu.pg_minutes', { n: estimateMinutes(day) })}`}
                </Text>
              </TouchableOpacity>
              <View style={s.tag}>
                <Text style={s.tagTxt} numberOfLines={1}>
                  {isToday
                    ? t('muscu.v2_today')
                    : r === nextRow
                      ? t('muscu.av_pg_next')
                      : r.missed
                        ? t('muscu.wk_missed')
                        : t('muscu.pg_minutes', { n: estimateMinutes(day) })}
                </Text>
              </View>
            </View>
            {day.exercises.length ? (
              day.exercises.map((x, i) => (
                <ExerciseLine
                  key={`${x.exId}-${i}`}
                  x={x}
                  first={i === 0}
                  onPress={() => setDetail(x.exId)}
                />
              ))
            ) : (
              <TexteEquilibre style={s.emptyDay}>{t('muscu.pg_emptyDay')}</TexteEquilibre>
            )}
            <TouchableOpacity
              onPress={() => ouvrirSeance(raw, r.w)}
              hitSlop={{ top: 4, bottom: 12, left: 12, right: 12 }}
              activeOpacity={0.7}
              accessibilityRole="button"
              style={s.modify}
            >
              <Text style={s.modifyTxt}>
                {t('muscu.av_pg_modify')}
              </Text>
            </TouchableOpacity>
          </View>
        );
      })()}

      {!lecture ? (
        <BlackButton
          label={t('muscu.co_titre', 'Composer ma semaine')}
          icon="calendar"
          onPress={() => setComposer(true)}
          style={s.composer}
        />
      ) : null}

      <View style={s.links}>
        <GhostButton
          label={t('muscu.mp_modeles', 'Modèles')}
          icon="albums-outline"
          onPress={() => setModeles(true)}
        />
        <GhostButton
          label={t('muscu.pg_library')}
          icon="search"
          onPress={() => setPicker('browse')}
        />
        {nbManquants > 0 ? (
          <GhostButton
            label={t('muscu.pg_materielManquant', {
              n: nbManquants,
              defaultValue: 'Matériel manquant ({{n}})',
            })}
            icon="cart-outline"
            onPress={() => setMaterielOpen(true)}
          />
        ) : null}
        {!lecture && onReinitialiser ? (
          <GhostButton label={t('muscu.pr_enCoursReset')} icon="refresh" onPress={onReinitialiser} />
        ) : null}
      </View>

      {/* Mention santé courte, non bloquante, sous le programme (même texte que l'onboarding). */}
      <Text style={s.hint}>{t('muscu.avertissementSante')}</Text>

      <ModelesSheet visible={modeles} onClose={() => setModeles(false)} />
      {feuilleComposer}

      <Sheet
        visible={materielOpen}
        onClose={() => setMaterielOpen(false)}
        title={t('muscu.pg_materielTitre', 'Matériel manquant')}
        full
      >
        {materielOpen ? (
          <View style={{ paddingBottom: 24 }}>
            <MaterielManquant profile={profile} t={t} />
          </View>
        ) : null}
      </Sheet>

      <SeanceSheet
        t={t}
        visible={page && !!seanceDay}
        onClose={() => setPage(false)}
        titre={seanceDay ? dayName(seanceDay) : ''}
        resume={
          seanceDay
            ? [
                t(`days.long.${seance.w}`),
                t('muscu.td_exercises', { count: seanceDay.exercises.length }),
                t('muscu.pg_minutes', { n: estimateMinutes(planDay(seanceDay) || seanceDay) }),
              ].join(' · ')
            : ''
        }
        lignes={(seanceDay ? seanceDay.exercises : []).map((x, i) => {
          const y = { ...x, ...(planned(seanceDay, i) || {}) };
          return {
            cle: `${x.exId}-${i}`,
            nom: exName(y.exId),
            detail: `${y.sets} x ${repsRange(y, exerciseById(y.exId), t)} · ${t('muscu.pg_rest')} ${clock(y.rest)}`,
            image: <Vignette exId={y.exId} style={s.posterPage} />,
          };
        })}
        plein={!!seanceDay && seanceDay.exercises.length >= MAX_EXERCICES}
        lecture={lecture}
        onRemplacer={(index) => setGalerie({ index })}
        onRegler={(index) => setEdit({ dayId: seanceDay.id, index })}
        onRetirer={(index) => retirer(seanceDay.id, index)}
        onAjouter={() => setGalerie({ ajout: true })}
        onReglerSeance={() => openDayEdit(seanceDay, seance.w)}
        onAnnuler={
          annulable
            ? () => {
                selection();
                setAvant(null);
                setProgram(annulable);
              }
            : null
        }
      >
        <Sheet
          visible={!!dayOfEdit}
          onClose={closeDayEdit}
          title={dayOfEdit ? dayName(dayOfEdit) : ''}
        >
          {dayOfEdit ? (
            <View style={{ paddingBottom: 12 }}>
              <Text style={s.fieldLabel}>{t('muscu.mp_nomSeance', 'Nom de la séance')}</Text>
              <Field
                {...keyboardDone}
                value={nom}
                onChangeText={setNom}
                onEndEditing={saveName}
                onSubmitEditing={saveName}
                placeholder={dayName({ ...dayOfEdit, name: '' })}
                maxLength={40}
                returnKeyType="done"
                style={s.nameField}
              />
              <Text style={s.fieldLabel}>{t('muscu.mp_jourSemaine', 'Jour de la semaine')}</Text>
              <View style={s.jours}>
                {JOURS.map((j) => (
                  <ChipToggle
                    key={j}
                    label={t(`days.short.${j}`)}
                    on={dayEdit.w === j}
                    onPress={() => changerJour(j)}
                  />
                ))}
              </View>
              <View style={s.moveRow}>
                <TouchableOpacity
                  onPress={dupliquer}
                  disabled={program.days.length >= 7}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  style={[s.moveBtn, program.days.length >= 7 && s.off]}
                >
                  <Ionicons name="copy-outline" size={16} color={A.ink} />
                  <Text style={s.moveTxt} numberOfLines={1}>{t('muscu.mp_dupliquer', 'Dupliquer')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={retirerSeance}
                  disabled={program.days.length <= 1}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  style={[s.moveBtn, program.days.length <= 1 && s.off]}
                >
                  <Ionicons name="trash-outline" size={18} color={A.ink} />
                  <Text style={s.moveTxt} numberOfLines={1}>{t('muscu.mp_retirerSeance', 'Retirer')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </Sheet>

        <Sheet
          visible={!!editItem}
          onClose={() => setEdit(null)}
          title={editItem ? exName((editPlan || editItem).exId) : ''}
        >
          {editItem ? (
            <View style={{ paddingBottom: 12 }}>
              {editEx ? (
                <View style={s.tags}>
                  <MuscleTag muscle={editEx.muscle} label={muscleName(editEx.muscle)} />
                </View>
              ) : null}
              <View style={[s.setting, s.settingFirst]}>
                <Text style={s.settingLabel}>{t('muscu.pg_sets')}</Text>
                <Stepper
                  value={editPlan ? editPlan.sets : editItem.sets}
                  min={1}
                  max={10}
                  onChange={(v) => setSets(edit.dayId, edit.index, v)}
                  label={t('muscu.pg_sets')}
                />
              </View>
              <View style={s.setting}>
                <Text style={s.settingLabel}>
                  {isSec ? t('muscu.pg_holdMin') : t('muscu.pg_repsMin')}
                </Text>
                <Stepper
                  value={editItem.repsMin}
                  min={repMin}
                  max={repMax}
                  step={repStep}
                  format={fmtRep}
                  onChange={setRepsMin}
                  label={isSec ? t('muscu.pg_holdMin') : t('muscu.pg_repsMin')}
                />
              </View>
              <View style={s.setting}>
                <Text style={s.settingLabel}>
                  {isSec ? t('muscu.pg_holdMax') : t('muscu.pg_repsMax')}
                </Text>
                <Stepper
                  value={editItem.repsMax}
                  min={repMin}
                  max={repMax}
                  step={repStep}
                  format={fmtRep}
                  onChange={setRepsMax}
                  label={isSec ? t('muscu.pg_holdMax') : t('muscu.pg_repsMax')}
                />
              </View>
              <View style={s.setting}>
                <Text style={s.settingLabel}>{t('muscu.pg_rest')}</Text>
                <Stepper
                  value={editPlan ? editPlan.rest : editItem.rest}
                  min={15}
                  max={300}
                  step={15}
                  format={clock}
                  onChange={setRest}
                  label={t('muscu.pg_rest')}
                />
              </View>
              {editItem.fixed || editItem.restFixed || editItem.choisi === 'main' ? (
                <TextLink
                  label={t('muscu.mp_auto', "Laisser l'app ajuster chaque semaine")}
                  onPress={() => setProgram(autoInProgram(program, edit.dayId, edit.index))}
                  style={s.autoLink}
                />
              ) : null}

              <View style={s.moveRow}>
                <TouchableOpacity
                  onPress={() => move(-1)}
                  disabled={edit.index === 0}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  style={[s.moveBtn, edit.index === 0 && s.off]}
                >
                  <Ionicons name="arrow-up" size={16} color={A.ink} />
                  <Text style={s.moveTxt} numberOfLines={1}>{t('muscu.pg_moveUp')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => move(1)}
                  disabled={edit.index >= editDay.exercises.length - 1}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  style={[s.moveBtn, edit.index >= editDay.exercises.length - 1 && s.off]}
                >
                  <Ionicons name="arrow-down" size={16} color={A.ink} />
                  <Text style={s.moveTxt} numberOfLines={1}>{t('muscu.pg_moveDown')}</Text>
                </TouchableOpacity>
              </View>

              <View style={s.removeWrap}>
                <TextLink label={t('muscu.pg_remove')} onPress={remove} />
              </View>
            </View>
          ) : null}
        </Sheet>

        <ExercisePicker
          galerie
          visible={!!galerie && !!seanceDay}
          onClose={() => setGalerie(null)}
          onPick={choisirGalerie}
          place={ownedFor(seanceDay || 'maison')}
          title={
            aRemplacer
              ? t('recettesPlus.sub.title', { name: exName(aRemplacer) })
              : t('muscu.pg_addExercise')
          }
          ajouterLabel={aRemplacer ? t('muscu.wk_menu_swap') : t('muscu.pg_addExercise')}
          remplace={aRemplacer}
          exclude={aRemplacer ? prisDans(seanceDay) : null}
          choisis={aRemplacer ? null : prisDans(seanceDay)}
          plein={!aRemplacer && !!seanceDay && seanceDay.exercises.length >= MAX_EXERCICES}
          pied={
            aRemplacer ? null : (
              <BlackButton
                label={t('muscu.av_pg_finish')}
                icon="checkmark"
                onPress={() => setGalerie(null)}
                height={54}
                style={s.piedGalerie}
              />
            )
          }
        />
      </SeanceSheet>

      <ExercisePicker
        visible={!!picker}
        onClose={() => setPicker(null)}
        onPick={onPick}
        place={ownedFor(program.place === 'salle' ? 'salle' : 'maison')}
        title={t('muscu.pg_library')}
        browse
      />
      <ExerciseDetail
        exId={detail}
        visible={!!detail}
        onClose={() => {
          setDetail(null);
          // Fiche ouverte depuis la bibliothèque : on y revient.
          if (fromLibrary.current) {
            fromLibrary.current = false;
            setPicker('browse');
          }
        }}
      />
    </View>
  );
}

// Fond sombre de la séance ouverte (vert presque noir ; en sombre, un cran plus clair que la carte).
const FONCE = () => (SOMBRE ? 'rgba(255,255,255,0.08)' : '#3A4048');

const s = creerStyles(() => ({
  title: { ...TYPE.h1, fontSize: 26, lineHeight: 28, letterSpacing: -0.8, marginTop: 2 },
  modify: { alignSelf: 'center', paddingTop: 12 },
  modifyTxt: {
    fontSize: 13,
    fontWeight: '500',
    color: A.muted,
    textDecorationLine: 'underline',
    textDecorationColor: MARCHE.faint,
  },
  hint: { ...TYPE.small, marginTop: 8 },
  week: { marginTop: ESPACE.m },
  dy: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  dySep: { borderTopWidth: 1, borderTopColor: A.line },
  dyDay: { width: 48, fontSize: 14, fontWeight: '700', color: A.muted },
  dyName: { flex: 1, fontSize: 16, fontWeight: '600', color: A.ink },
  dyRest: { color: A.muted, fontWeight: '500' },
  dyMin: { fontSize: 14, fontWeight: '500', color: A.muted },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: A.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ESPACE.s,
  },
  openCard: {
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    paddingHorizontal: ESPACE.l,
    paddingTop: ESPACE.s,
    paddingBottom: ESPACE.l,
    marginVertical: ESPACE.xs,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  // En-tête sombre de la séance ouverte (bord à bord dans la carte), texte blanc et vert fluo.
  openHead: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: FONCE(),
    marginHorizontal: -ESPACE.l,
    marginTop: -ESPACE.s,
    paddingHorizontal: ESPACE.l,
    paddingVertical: 12,
    borderTopLeftRadius: RAYON.carte,
    borderTopRightRadius: RAYON.carte,
    marginBottom: ESPACE.xs,
  },
  openDay: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: MARCHE.accent, textTransform: 'uppercase' },
  openName: { fontSize: 18, lineHeight: 22, fontWeight: '800', color: '#FFFFFF', marginRight: 8, marginTop: 2 },
  openMeta: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  tag: {
    backgroundColor: MARCHE.accent,
    borderRadius: 12,
    paddingHorizontal: ESPACE.s,
    paddingVertical: 4,
  },
  tagTxt: { fontSize: 12, fontWeight: '800', color: MARCHE.surAccent },
  ronds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: ESPACE.m, marginBottom: ESPACE.s },
  exLine: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.s },
  exLineSep: { borderTopWidth: 1, borderTopColor: A.line },
  poster: { marginRight: 12 },
  posterSeance: { width: 80, height: 45 },
  posterPage: { width: 112, height: 63 },
  piedGalerie: { marginTop: ESPACE.m },
  exName: { flex: 1, fontSize: 15, fontWeight: '500', color: A.ink, marginRight: ESPACE.s },
  exSets: { fontSize: 14, fontWeight: '700', color: A.ink },
  emptyDay: { ...TYPE.small, paddingVertical: 12 },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    columnGap: ESPACE.l,
    marginTop: ESPACE.xl,
  },
  emptyCard: { alignItems: 'center', paddingVertical: ESPACE.xxl, paddingHorizontal: ESPACE.xl },
  emptyTitle: { ...TYPE.h2, textAlign: 'center' },
  emptyText: { ...TYPE.small, textAlign: 'center', marginTop: ESPACE.s, marginBottom: ESPACE.xl },
  emptyBtn: { alignSelf: 'stretch' },
  composerVide: { alignSelf: 'stretch', marginTop: ESPACE.m, borderWidth: 1.5, borderColor: A.line },
  composer: { marginTop: ESPACE.l },
  tags: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: ESPACE.s },
  setting: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: A.line,
  },
  settingFirst: { borderTopWidth: 0 },
  settingLabel: { flex: 1, fontSize: 16, fontWeight: '500', color: A.ink, marginRight: ESPACE.m },
  moveRow: { flexDirection: 'row', marginTop: ESPACE.m, marginHorizontal: -ESPACE.xs },
  moveBtn: {
    flex: 1,
    height: TAILLES.boutonPetit,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton,
    backgroundColor: A.card,
    borderWidth: 1,
    borderColor: A.line,
    marginHorizontal: ESPACE.xs,
  },
  moveTxt: { ...TYPO.boutonPetit, color: A.ink, marginLeft: ESPACE.s },
  off: { opacity: 0.4 },
  removeWrap: { alignItems: 'center', marginTop: ESPACE.l },
  vignette: { width: 64, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  openHeadMain: { flex: 1, minHeight: 44, justifyContent: 'center' },
  consigne: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: A.rest,
    borderRadius: 14,
    paddingVertical: ESPACE.s,
    paddingHorizontal: ESPACE.m,
    marginTop: ESPACE.s,
    gap: ESPACE.m,
  },
  consigneTxt: { flex: 1, fontSize: 13, color: A.ink, lineHeight: 18 },
  emptyLink: { marginTop: ESPACE.l },
  fieldLabel: { ...TYPE.small, fontWeight: '600', marginTop: ESPACE.m, marginBottom: ESPACE.s },
  nameField: { borderRadius: RAYON.champ, height: TAILLES.champ },
  jours: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
  autoLink: { alignSelf: 'flex-start', marginTop: ESPACE.m },
}));
