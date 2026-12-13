// Panneau Programme de la section Muscu (design Atelier Vert) : « Votre semaine », une ligne par jour,
// la séance du jour ou la prochaine dépliée en carte blanche, modification exercice par exercice
// (séries, répétitions, repos, remplacement, ordre, ajout) et bibliothèque d'exercices.
// Rendu dans le ScrollView du parent : pas de défilement vertical ici.
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Stepper, GhostButton } from '../ui';
import { useMuscu } from './MuscuContext';
import {
  Card,
  MuscleTag,
  Sheet,
  BlackButton,
  TextLink,
  A,
  TYPE,
  clock,
  muscleColor,
  ask,
} from './kit';
import ExercisePicker from './ExercisePicker';
import MaterielManquant, { useSportPrefs } from './MaterielManquant';
import { materielManquant } from '../../../lib/menus/sport';
import ExerciseDetail from './ExerciseDetail';
import { AnimPoster } from './AnimLoop';
import {
  swapInProgram,
  addToProgram,
  editInProgram,
  moveInProgram,
  estimateMinutes,
  dateKey,
} from '../../../lib/menus/muscuTraining';
import { movedWeekPlan } from '../../../lib/menus/muscuMoves';
import { exerciseById, alternativesOf } from '../../../lib/menus/muscuExercises';
import { animFor } from '../../../lib/menus/muscuAnim';
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Plage de répétitions lisible : « 8-12 » ou « 30-60 s » pour un exercice tenu. */
const repsRange = (x, ex, t) => {
  const r = x.repsMin === x.repsMax ? `${x.repsMin}` : `${x.repsMin}-${x.repsMax}`;
  return ex && ex.unit === 'sec' ? t('muscu.pg_seconds', { n: r }) : r;
};

/** Ligne d'un exercice dans la carte du jour : nom à gauche, « 3 x 8-12 » en gras à droite. */
const ExerciseLine = memo(function ExerciseLine({ x, editing, onPress, first }) {
  const { exName, t } = useMuscu();
  const ex = exerciseById(x.exId);
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={[s.exLine, !first && s.exLineSep]}
    >
      <AnimPoster anim={animFor(x.exId)} style={s.poster} />
      <Text style={s.exName} numberOfLines={2}>
        {exName(x.exId)}
      </Text>
      <Text style={s.exSets}>{`${x.sets} x ${repsRange(x, ex, t)}`}</Text>
      {editing ? <Ionicons name="chevron-forward" size={16} color={A.faint} /> : null}
    </TouchableOpacity>
  );
});

export default function ProgramPanel() {
  const {
    t,
    program,
    setProgram,
    regenerate,
    profile,
    exName,
    muscleName,
    ownedFor,
    weekdays,
    dayName,
    lang,
    log,
    today,
    adaptDay,
  } = useMuscu();
  // Dernier programme, lu par la confirmation de retrait (répondue plus tard).
  const progRef = useRef(program);
  progRef.current = program;
  // Exercice en cours de modification : { dayId, index }.
  const [edit, setEdit] = useState(null);
  // Ajout dans une séance (dayId) ou bibliothèque (picker 'browse').
  const [picker, setPicker] = useState(null);
  const [detail, setDetail] = useState(null);
  const fromLibrary = useRef(false);
  // Mode modification de la semaine et ligne dépliée (index de jour de semaine, null = automatique).
  const [editing, setEditing] = useState(false);
  const [openW, setOpenW] = useState(null);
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

  const confirmRegenerate = useCallback(() => {
    ask(t('muscu.pg_regenTitle'), t('muscu.pg_regenText'), [
      { text: t('muscu.pg_cancel'), style: 'cancel' },
      { text: t('muscu.pg_regenConfirm'), style: 'destructive', onPress: () => regenerate() },
    ]);
  }, [t, regenerate]);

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
    const plan = movedWeekPlan(
      program,
      log,
      weekdays,
      todayIdx,
      doneIdx,
      profile.moves,
      whenOf(0).getTime()
    );
    const sorted = Object.keys(plan)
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
        day: faitDay || plan[w] || null,
        done: !!fait,
        missed: !fait && w < todayIdx && !!plan[w],
        order: n >= 0 ? n : 99,
      };
    });
  }, [program, weekdays, log, lang, todayIdx, today, profile.moves]);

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
        </Card>
      </View>
    );
  }

  const editDay = edit ? program.days.find((d) => d.id === edit.dayId) : null;
  const editItem = editDay ? editDay.exercises[edit.index] : null;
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
  const setRepsMin = (v) => patch({ repsMin: v, repsMax: Math.max(v, editItem.repsMax) });
  const setRepsMax = (v) => patch({ repsMax: v, repsMin: Math.min(v, editItem.repsMin) });
  const move = (dir) => {
    if (!edit) return;
    const j = edit.index + dir;
    if (j < 0 || j >= editDay.exercises.length) return;
    setProgram(moveInProgram(program, edit.dayId, edit.index, dir));
    setEdit({ ...edit, index: j });
  };
  // Retirer : confirmé d'abord (les réglages de l'exercice, séries, répétitions et repos, sont perdus).
  const remove = () => {
    if (!edit || !editItem) return;
    const { dayId, index } = edit;
    const exId = editItem.exId;
    ask(t('muscu.pg_removeTitle', { name: exName(exId) }), t('muscu.pg_removeText'), [
      { text: t('muscu.pg_cancel'), style: 'cancel' },
      {
        text: t('muscu.pg_remove'),
        style: 'destructive',
        onPress: () => {
          setEdit(null);
          const cur = progRef.current;
          const d = cur && cur.days.find((x) => x.id === dayId);
          // Toujours le même exercice (rien n'a bougé entre-temps).
          if (d && d.exercises[index] && d.exercises[index].exId === exId)
            setProgram(editInProgram(cur, dayId, index, null));
        },
      },
    ]);
  };
  const swap = (exId) => {
    if (!edit) return;
    setProgram(swapInProgram(program, edit.dayId, edit.index, exId));
  };

  const onPick = (exId) => {
    const target = picker;
    setPicker(null);
    if (target === 'browse') {
      fromLibrary.current = true;
      setDetail(exId);
    } else if (target) setProgram(addToProgram(program, target, exId, profile && profile.goal));
  };

  const alternatives = editItem
    ? alternativesOf(editItem.exId, ownedFor(editDay)).filter(
        (a) => !editDay.exercises.some((e) => e.exId === a.id)
      )
    : [];
  const pickerDay =
    picker && picker !== 'browse' ? program.days.find((d) => d.id === picker) : null;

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
  // Séance de la semaine telle qu'elle sera faite (semaine de montée ou allégée : séries ajustées), comme sur
  // Aujourd'hui ; en modification, la séance du programme elle-même (c'est elle que l'on change).
  const shownDay = (d) => (editing || !d ? d : adaptDay(d) || d);
  const openIdx = openW === null ? autoOpen : openW;

  return (
    <View>
      <Text style={s.title}>{t('muscu.v2_yourWeek')}</Text>
      {editing ? <TexteEquilibre style={s.hint}>{t('muscu.pg_editHint')}</TexteEquilibre> : null}

      <View style={s.week}>
        {week.map((r) => {
          const open = r.day && r.w === openIdx;
          if (open) {
            const day = shownDay(r.day);
            const isToday = r.w === todayIdx;
            return (
              <View key={r.w} style={s.openCard}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setOpenW(-1)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: true }}
                  style={s.openHead}
                >
                  <Text style={s.openDay}>{r.label}</Text>
                  <Text style={s.openName} numberOfLines={2}>
                    {dayName(day)}
                  </Text>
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
                </TouchableOpacity>
                {day.exercises.length ? (
                  day.exercises.map((x, i) => (
                    <ExerciseLine
                      key={`${x.exId}-${i}`}
                      x={x}
                      first={i === 0}
                      editing={editing}
                      onPress={() =>
                        editing ? setEdit({ dayId: day.id, index: i }) : setDetail(x.exId)
                      }
                    />
                  ))
                ) : (
                  <TexteEquilibre style={s.emptyDay}>{t('muscu.pg_emptyDay')}</TexteEquilibre>
                )}
                {editing ? (
                  <TouchableOpacity
                    onPress={() => setPicker(day.id)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    style={s.addBtn}
                  >
                    <Ionicons name="add" size={16} color={A.greenText} />
                    <Text style={s.addTxt} numberOfLines={1}>{t('muscu.pg_addExercise')}</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => setEditing((v) => !v)}
                  hitSlop={{ top: 4, bottom: 12, left: 12, right: 12 }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  style={s.modify}
                >
                  <Text style={s.modifyTxt}>
                    {editing ? t('muscu.av_pg_finish') : t('muscu.av_pg_modify')}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          }
          const Row = r.day ? TouchableOpacity : View;
          return (
            <Row
              key={r.w}
              activeOpacity={0.7}
              onPress={r.day ? () => setOpenW(r.w) : undefined}
              accessibilityRole={r.day ? 'button' : undefined}
              accessibilityState={r.day ? { expanded: false, checked: !!r.done } : undefined}
              style={[s.dy, r.w > 0 && s.dySep]}
            >
              <Text style={s.dyDay}>{r.label}</Text>
              <Text style={[s.dyName, !r.day && s.dyRest]} numberOfLines={1}>
                {r.day ? dayName(r.day) : t('muscu.v2_rest')}
              </Text>
              {r.done ? (
                <View style={s.check}>
                  <Ionicons name="checkmark" size={13} color={A.white} />
                </View>
              ) : null}
              {r.day ? (
                <Text style={s.dyMin}>
                  {t('muscu.pg_minutes', { n: estimateMinutes(shownDay(r.day)) })}
                </Text>
              ) : null}
            </Row>
          );
        })}
      </View>

      <View style={s.links}>
        {openIdx === null || openIdx < 0 || !week[openIdx] || !week[openIdx].day ? (
          <TextLink
            label={editing ? t('muscu.av_pg_finish') : t('muscu.av_pg_modify')}
            onPress={() => setEditing((v) => !v)}
          />
        ) : null}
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
        <GhostButton
          label={t('muscu.pg_regenerate')}
          icon="refresh"
          danger
          onPress={confirmRegenerate}
        />
      </View>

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

      <Sheet
        visible={!!editItem}
        onClose={() => setEdit(null)}
        title={editItem ? exName(editItem.exId) : ''}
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
                value={editItem.sets}
                min={1}
                max={10}
                onChange={(v) => patch({ sets: v })}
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
                value={editItem.rest}
                min={30}
                max={300}
                step={15}
                format={clock}
                onChange={(v) => patch({ rest: v })}
                label={t('muscu.pg_rest')}
              />
            </View>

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

            {alternatives.length ? (
              <>
                <Text style={s.sheetSection}>{t('muscu.pg_replace')}</Text>
                {alternatives.map((a, i) => (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => swap(a.id)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    style={[s.altRow, i === 0 && s.altFirst]}
                  >
                    <View style={[s.altDot, { backgroundColor: muscleColor(a.muscle) }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.altName} numberOfLines={2}>
                        {exName(a.id)}
                      </Text>
                      <Text style={s.altMeta} numberOfLines={1}>
                        {`${t(`muscu.equip_${a.equip}`)}, ${
                          a.kind === 'poly' ? t('muscu.pg_kindPoly') : t('muscu.pg_kindIso')
                        }`}
                      </Text>
                    </View>
                    <Ionicons name="swap-horizontal" size={18} color={A.greenText} />
                  </TouchableOpacity>
                ))}
              </>
            ) : null}

            <View style={s.removeWrap}>
              <TextLink label={t('muscu.pg_remove')} onPress={remove} />
            </View>
          </View>
        ) : null}
      </Sheet>

      <ExercisePicker
        visible={!!picker}
        onClose={() => setPicker(null)}
        onPick={onPick}
        place={
          pickerDay ? ownedFor(pickerDay) : ownedFor(program.place === 'salle' ? 'salle' : 'maison')
        }
        title={picker === 'browse' ? t('muscu.pg_library') : t('muscu.pg_addExercise')}
        browse={picker === 'browse'}
        exclude={pickerDay ? pickerDay.exercises.map((e) => e.exId) : null}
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

const s = creerStyles(() => ({
  title: { ...TYPE.h1, fontSize: 26, lineHeight: 28, letterSpacing: -0.8, marginTop: 2 },
  modify: { alignSelf: 'flex-end', paddingTop: 8 },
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
    marginVertical: 6,
    shadowColor: A.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 1,
  },
  openHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  openDay: { width: 48, fontSize: 14, fontWeight: '700', color: A.greenText },
  openName: { flex: 1, fontSize: 16, fontWeight: '700', color: A.ink, marginRight: 8 },
  tag: {
    backgroundColor: A.greenSoft,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagTxt: { fontSize: 12, fontWeight: '700', color: A.greenText },
  exLine: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  exLineSep: { borderTopWidth: 1, borderTopColor: A.line },
  poster: { marginRight: 12 },
  exName: { flex: 1, fontSize: 15, fontWeight: '500', color: A.ink, marginRight: ESPACE.s },
  exSets: { fontSize: 14, fontWeight: '700', color: A.ink },
  emptyDay: { ...TYPE.small, paddingVertical: 12 },
  addBtn: {
    height: TAILLES.boutonPetit,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton,
    backgroundColor: A.greenSoft,
    marginTop: ESPACE.s,
  },
  addTxt: { ...TYPO.boutonPetit, color: A.greenText, marginLeft: ESPACE.s },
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
  tags: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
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
  moveRow: { flexDirection: 'row', marginTop: ESPACE.m, marginHorizontal: -6 },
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
    marginHorizontal: 6,
  },
  moveTxt: { ...TYPO.boutonPetit, color: A.ink, marginLeft: ESPACE.s },
  off: { opacity: 0.4 },
  sheetSection: { ...TYPE.title, marginTop: 24, marginBottom: 4 },
  altRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: ESPACE.m,
    borderTopWidth: 1,
    borderTopColor: A.line,
  },
  altFirst: { borderTopWidth: 0 },
  altDot: { width: 10, height: 10, borderRadius: 5, marginRight: 12 },
  altName: { fontSize: 15, fontWeight: '600', color: A.ink },
  altMeta: { fontSize: 12, color: A.muted, marginTop: 2 },
  removeWrap: { alignItems: 'center', marginTop: 20 },
}));
