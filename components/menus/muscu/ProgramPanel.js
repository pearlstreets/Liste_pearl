// Panneau Programme de la section Muscu : résumé du programme, une carte par séance (muscles, durée,
// exercices), modification exercice par exercice (séries, répétitions, repos, remplacement, ordre) et
// bibliothèque d'exercices. Rendu dans le ScrollView du parent : pas de défilement vertical ici.
import React, { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { PrimaryButton, GhostButton, Stepper } from '../ui';
import { useMuscu } from './MuscuContext';
import {
  Card,
  MuscleTag,
  Pill,
  IconBtn,
  Sheet,
  H2,
  clock,
  muscleColor,
  T,
  MARCHE,
  ask,
} from './kit';
import ExercisePicker from './ExercisePicker';
import ExerciseDetail from './ExerciseDetail';
import {
  swapInProgram,
  addToProgram,
  editInProgram,
  moveInProgram,
  estimateMinutes,
  nextDay,
} from '../../../lib/menus/muscuTraining';
import { exerciseById, alternativesOf } from '../../../lib/menus/muscuExercises';

/** Plage de répétitions lisible : « 8-12 » ou « 30-60 s » pour un exercice tenu. */
const repsRange = (x, ex, t) => {
  const r = x.repsMin === x.repsMax ? `${x.repsMin}` : `${x.repsMin}-${x.repsMax}`;
  return ex && ex.unit === 'sec' ? t('muscu.pg_seconds', { n: r }) : r;
};

/** Ligne d'un exercice dans la carte d'une séance. */
const ExerciseLine = memo(function ExerciseLine({ x, index, editing, onPress, last }) {
  const { exName, t } = useMuscu();
  const ex = exerciseById(x.exId);
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={[s.exLine, !last && s.exLineBorder]}
    >
      <View style={[s.exNum, ex && { borderColor: muscleColor(ex.muscle) }]}>
        <Text style={s.exNumTxt}>{index + 1}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.exName} numberOfLines={2}>
          {exName(x.exId)}
        </Text>
        <Text style={s.exMeta} numberOfLines={1}>
          {`${x.sets} x ${repsRange(x, ex, t)}`}
          {'   '}
          <Ionicons name="time-outline" size={12} color={T.faint} /> {clock(x.rest)}
        </Text>
      </View>
      <Ionicons
        name={editing ? 'create-outline' : 'chevron-forward'}
        size={18}
        color={editing ? T.brandDark : T.faint}
      />
    </TouchableOpacity>
  );
});

/** Carte d'une séance du programme. */
const DayCard = memo(function DayCard({ day, onEditExercise, onAdd, onStartWorkout, onDetail }) {
  const { t, dayName, muscleName, active, start, program, whereOf } = useMuscu();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const minutes = estimateMinutes(day);
  const muscles = useMemo(() => {
    const out = [];
    for (const x of day.exercises) {
      const ex = exerciseById(x.exId);
      if (ex && !out.includes(ex.muscle)) out.push(ex.muscle);
    }
    return out;
  }, [day.exercises]);
  const showList = open || editing;

  const go = () => {
    if (!active) start(day);
    onStartWorkout && onStartWorkout();
  };

  return (
    <Card style={s.dayCard}>
      <View style={s.dayHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.dayName} numberOfLines={2}>
            {dayName(day)}
          </Text>
          <View style={s.pills}>
            <Pill icon="time-outline" label={t('muscu.pg_minutes', { n: minutes })} />
            <Pill
              icon="barbell-outline"
              label={t('muscu.pg_exercises', { count: day.exercises.length })}
            />
            {program && program.place === 'mixte' ? (
              <Pill
                icon={whereOf(day) === 'salle' ? 'business-outline' : 'home-outline'}
                label={t(`muscu.v2_${whereOf(day)}`)}
              />
            ) : null}
          </View>
        </View>
        <IconBtn
          name={editing ? 'checkmark' : 'pencil'}
          dark={editing}
          onPress={() => setEditing((v) => !v)}
          label={editing ? t('muscu.pg_doneEditing') : t('muscu.pg_edit')}
        />
      </View>

      {muscles.length ? (
        <View style={s.tags}>
          {muscles.map((m) => (
            <MuscleTag key={m} muscle={m} label={muscleName(m)} small />
          ))}
        </View>
      ) : null}

      {editing ? (
        <View style={s.editBanner}>
          <Ionicons name="information-circle-outline" size={16} color={T.brandDark} />
          <Text style={s.editBannerTxt}>{t('muscu.pg_editHint')}</Text>
        </View>
      ) : null}

      {!editing ? (
        <TouchableOpacity
          onPress={() => setOpen((v) => !v)}
          activeOpacity={0.7}
          accessibilityRole="button"
          style={s.toggle}
        >
          <Text style={s.toggleTxt}>
            {open ? t('muscu.pg_hideExercises') : t('muscu.pg_showExercises')}
          </Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={T.brandDark} />
        </TouchableOpacity>
      ) : null}

      {showList ? (
        <View style={s.exList}>
          {day.exercises.length ? (
            day.exercises.map((x, i) => (
              <ExerciseLine
                key={`${x.exId}-${i}`}
                x={x}
                index={i}
                editing={editing}
                last={i === day.exercises.length - 1}
                onPress={() => (editing ? onEditExercise(day.id, i) : onDetail(x.exId))}
              />
            ))
          ) : (
            <Text style={s.emptyDay}>{t('muscu.pg_emptyDay')}</Text>
          )}
          {editing ? (
            <TouchableOpacity
              onPress={() => onAdd(day.id)}
              activeOpacity={0.75}
              accessibilityRole="button"
              style={s.addBtn}
            >
              <Ionicons name="add-circle" size={20} color={T.brandDark} />
              <Text style={s.addTxt}>{t('muscu.pg_addExercise')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <PrimaryButton
        label={active ? t('muscu.pg_inProgress') : t('muscu.pg_startDay')}
        icon={active ? 'play-forward' : 'play'}
        onPress={go}
        soft={!!active}
        disabled={!day.exercises.length && !active}
        style={s.startBtn}
      />
    </Card>
  );
});

export default function ProgramPanel({ onStartWorkout }) {
  const {
    t,
    program,
    setProgram,
    regenerate,
    profile,
    exName,
    ownedFor,
    weekdays,
    dayName,
    lang,
    log,
  } = useMuscu();
  // Exercice en cours de modification : { dayId, index }.
  const [edit, setEdit] = useState(null);
  // Ajout dans une séance (dayId) ou bibliothèque (picker 'browse').
  const [picker, setPicker] = useState(null);
  const [detail, setDetail] = useState(null);

  const confirmRegenerate = useCallback(() => {
    ask(t('muscu.pg_regenTitle'), t('muscu.pg_regenText'), [
      { text: t('muscu.pg_cancel'), style: 'cancel' },
      { text: t('muscu.pg_regenConfirm'), style: 'destructive', onPress: () => regenerate() },
    ]);
  }, [t, regenerate]);

  if (!program) {
    return (
      <View>
        <Card style={s.emptyCard}>
          <View style={s.emptyIcon}>
            <Ionicons name="barbell" size={34} color={T.brandDark} />
          </View>
          <Text style={s.emptyTitle}>{t('muscu.pg_emptyTitle')}</Text>
          <Text style={s.emptyText}>{t('muscu.pg_emptyText')}</Text>
          <PrimaryButton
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
  const remove = () => {
    if (!edit) return;
    const { dayId, index } = edit;
    setEdit(null);
    setProgram(editInProgram(program, dayId, index, null));
  };
  const swap = (exId) => {
    if (!edit) return;
    setProgram(swapInProgram(program, edit.dayId, edit.index, exId));
  };

  const onPick = (exId) => {
    const target = picker;
    setPicker(null);
    if (target === 'browse') setDetail(exId);
    else if (target) setProgram(addToProgram(program, target, exId, profile && profile.goal));
  };

  const alternatives = editItem
    ? alternativesOf(editItem.exId, ownedFor(editDay)).filter(
        (a) => !editDay.exercises.some((e) => e.exId === a.id)
      )
    : [];
  const goal = profile && profile.goal;
  const pickerDay =
    picker && picker !== 'browse' ? program.days.find((d) => d.id === picker) : null;

  // Semaine type : jours d'entraînement (triés) associés aux séances du programme, dans l'ordre.
  const todayIdx = (new Date().getDay() + 6) % 7;
  const sorted = [...(weekdays || [])].sort((a, b) => a - b);
  // Séances à venir : à partir d'aujourd'hui, la prochaine séance du programme tombe sur le prochain jour
  // d'entraînement, puis les suivantes dans l'ordre (comme l'onglet Séance).
  const todayW = (new Date().getDay() + 6) % 7;
  const upcoming = [...sorted.filter((w) => w >= todayW), ...sorted.filter((w) => w < todayW)];
  const first = Math.max(
    0,
    program.days.findIndex((d) => d.id === (nextDay(program, log) || {}).id)
  );
  const week = Array.from({ length: 7 }, (_, w) => {
    const n = upcoming.indexOf(w);
    return {
      w,
      label: new Date(2026, 0, 5 + w).toLocaleDateString(lang, { weekday: 'short' }),
      day: n >= 0 && program.days.length ? program.days[(first + n) % program.days.length] : null,
    };
  });

  return (
    <View>
      <Card style={s.summary}>
        <View style={s.summaryTop}>
          <View style={s.summaryBadge}>
            <Text style={s.summaryBig}>{program.days.length}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.summaryTitle}>
              {t('muscu.pg_perWeek', { count: program.days.length })}
            </Text>
            <Text style={s.summarySub}>{t('muscu.pg_summarySub')}</Text>
          </View>
        </View>
        <View style={s.pills}>
          <Pill icon="location-outline" label={t(`muscu.place_${program.place}`)} />
          <Pill icon="stats-chart-outline" label={t(`muscu.level_${program.level}`)} />
          {goal ? <Pill icon="flag-outline" label={t(`muscu.goal_${goal}`)} /> : null}
        </View>
        <View style={s.summaryActions}>
          <GhostButton
            label={t('muscu.pg_regenerate')}
            icon="refresh"
            onPress={confirmRegenerate}
          />
          <GhostButton
            label={t('muscu.pg_library')}
            icon="library-outline"
            onPress={() => setPicker('browse')}
          />
        </View>
      </Card>

      <H2>{t('muscu.v2_yourWeek')}</H2>
      <Card style={s.week}>
        {week.map((r, i) => {
          const today = r.w === todayIdx;
          return (
            <View key={r.w} style={[s.wRow, i > 0 && s.wBorder, today && s.wToday]}>
              <Text style={[s.wDay, today && s.wDayToday]} numberOfLines={1}>
                {r.label.replace('.', '')}
              </Text>
              {r.day ? (
                <View style={s.wSession}>
                  <View style={s.wDot} />
                  <Text style={s.wName} numberOfLines={1}>
                    {dayName(r.day)}
                  </Text>
                </View>
              ) : (
                <Text style={s.wRest} numberOfLines={1}>
                  {t('muscu.v2_rest')}
                </Text>
              )}
              {today ? (
                <View style={s.wBadge}>
                  <Text style={s.wBadgeTxt}>{t('muscu.v2_today')}</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>

      <H2>{t('muscu.pg_sessionsTitle')}</H2>
      {program.days.map((day) => (
        <DayCard
          key={day.id}
          day={day}
          onEditExercise={(dayId, index) => setEdit({ dayId, index })}
          onAdd={(dayId) => setPicker(dayId)}
          onStartWorkout={onStartWorkout}
          onDetail={setDetail}
        />
      ))}

      <Sheet
        visible={!!editItem}
        onClose={() => setEdit(null)}
        title={editItem ? exName(editItem.exId) : ''}
      >
        {editItem ? (
          <View style={{ paddingBottom: 12 }}>
            <View style={s.setting}>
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
            <View style={[s.setting, { borderBottomWidth: 0 }]}>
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
                <Ionicons name="arrow-up" size={18} color={T.ink} />
                <Text style={s.moveTxt}>{t('muscu.pg_moveUp')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => move(1)}
                disabled={edit.index >= editDay.exercises.length - 1}
                activeOpacity={0.75}
                accessibilityRole="button"
                style={[s.moveBtn, edit.index >= editDay.exercises.length - 1 && s.off]}
              >
                <Ionicons name="arrow-down" size={18} color={T.ink} />
                <Text style={s.moveTxt}>{t('muscu.pg_moveDown')}</Text>
              </TouchableOpacity>
            </View>

            {alternatives.length ? (
              <>
                <Text style={s.sheetSection}>{t('muscu.pg_replace')}</Text>
                {alternatives.map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => swap(a.id)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    style={s.altRow}
                  >
                    <View style={[s.altDot, { backgroundColor: muscleColor(a.muscle) }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.altName} numberOfLines={2}>
                        {exName(a.id)}
                      </Text>
                      <Text style={s.altMeta} numberOfLines={1}>
                        {`${t(`muscu.equip_${a.equip}`)} · ${
                          a.kind === 'poly' ? t('muscu.pg_kindPoly') : t('muscu.pg_kindIso')
                        }`}
                      </Text>
                    </View>
                    <Ionicons name="swap-horizontal" size={18} color={T.brandDark} />
                  </TouchableOpacity>
                ))}
              </>
            ) : null}

            <View style={s.removeWrap}>
              <GhostButton
                label={t('muscu.pg_remove')}
                icon="trash-outline"
                danger
                onPress={remove}
              />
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
      />
      <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  week: { paddingVertical: 6, paddingHorizontal: 0, overflow: 'hidden' },
  wRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  wBorder: { borderTopWidth: 1, borderTopColor: T.border },
  wToday: { backgroundColor: T.brandSoft },
  wDay: {
    width: 56,
    fontSize: 13,
    fontWeight: '800',
    color: T.muted,
    textTransform: 'capitalize',
  },
  wDayToday: { color: T.brandDark },
  wSession: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  wDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: MARCHE.vert, marginRight: 8 },
  wName: { flex: 1, fontSize: 15, fontWeight: '700', color: T.ink },
  wRest: { flex: 1, fontSize: 15, color: T.faint },
  wBadge: {
    backgroundColor: MARCHE.noir,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 8,
  },
  wBadgeTxt: { fontSize: 11, fontWeight: '800', color: '#fff' },
  emptyCard: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 22 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 21, fontWeight: '800', color: T.ink, textAlign: 'center' },
  emptyText: {
    fontSize: 15,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 22,
  },
  emptyBtn: { alignSelf: 'stretch' },
  summary: { padding: 18 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  summaryBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  summaryBig: { fontSize: 26, fontWeight: '800', color: '#fff' },
  summaryTitle: { fontSize: 18, fontWeight: '800', color: T.ink },
  summarySub: { fontSize: 13, color: T.muted, marginTop: 3, lineHeight: 18 },
  summaryActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: T.border,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  dayCard: { marginBottom: 14, padding: 18 },
  dayHead: { flexDirection: 'row', alignItems: 'flex-start' },
  dayName: { fontSize: 19, fontWeight: '800', color: T.ink, marginRight: 10 },
  editBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.brandSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 8,
  },
  editBannerTxt: { flex: 1, fontSize: 13, color: T.brandDark, marginLeft: 8, lineHeight: 18 },
  toggle: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, marginTop: 2 },
  toggleTxt: { fontSize: 14, fontWeight: '700', color: T.brandDark, marginRight: 4 },
  exList: { marginTop: 6, marginBottom: 4 },
  exLine: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 56 },
  exLineBorder: { borderBottomWidth: 1, borderBottomColor: T.border },
  exNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  exNumTxt: { fontSize: 13, fontWeight: '800', color: T.ink },
  exName: { fontSize: 15, fontWeight: '600', color: T.ink },
  exMeta: { fontSize: 13, color: T.muted, marginTop: 3 },
  emptyDay: { fontSize: 14, color: T.muted, paddingVertical: 12 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.brand,
    borderRadius: 14,
    paddingVertical: 13,
    marginTop: 10,
  },
  addTxt: { fontSize: 15, fontWeight: '700', color: T.brandDark, marginLeft: 8 },
  startBtn: { marginTop: 14 },
  setting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  settingLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink, marginRight: 10 },
  moveRow: { flexDirection: 'row', marginTop: 10 },
  moveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.borderInput,
    paddingVertical: 12,
    marginHorizontal: 4,
  },
  moveTxt: { fontSize: 14, fontWeight: '700', color: T.ink, marginLeft: 6 },
  off: { opacity: 0.4 },
  sheetSection: {
    fontSize: 13,
    fontWeight: '800',
    color: T.faint,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 22,
    marginBottom: 4,
  },
  altRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    minHeight: 54,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  altDot: { width: 10, height: 10, borderRadius: 5, marginRight: 12 },
  altName: { fontSize: 15, fontWeight: '600', color: T.ink },
  altMeta: { fontSize: 12, color: T.muted, marginTop: 2 },
  removeWrap: { alignItems: 'center', marginTop: 16 },
});
