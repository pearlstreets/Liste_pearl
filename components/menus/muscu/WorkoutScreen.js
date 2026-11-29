// Séance en cours, plein écran : une carte par exercice avec ses séries (charge, répétitions, validation),
// minuteur de repos flottant, ajout et remplacement d'exercices, puis résumé et records à la fin.
// Chaque changement passe par setActive, écrit tout de suite sur l'appareil.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  Vibration,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import {
  Card,
  MuscleTag,
  Pill,
  Stat,
  Bar,
  IconBtn,
  Row,
  Sheet,
  H2,
  clock,
  T,
  MARCHE,
  SERIF,
  ask,
  keyboardDone,
} from './kit';
import { PrimaryButton, GhostButton } from '../ui';
import { useMuscu } from './MuscuContext';
import ExercisePicker from './ExercisePicker';
import { lastPerformance, sessionExercise, sessionStats } from '../../../lib/menus/muscuTraining';
import { exerciseById, alternativesOf } from '../../../lib/menus/muscuExercises';

const MAX_SETS = 15;
// Apps de musique : lien de l'app, sinon le site.
const MUSIC = [
  {
    key: 'spotify',
    name: 'Spotify',
    icon: 'musical-notes',
    app: 'spotify:',
    web: 'https://open.spotify.com',
  },
  {
    key: 'apple',
    name: 'Apple Music',
    icon: 'logo-apple',
    ios: true,
    app: 'music://',
    web: 'https://music.apple.com',
  },
  { key: 'deezer', name: 'Deezer', icon: 'pulse', app: 'deezer://', web: 'https://www.deezer.com' },
  {
    key: 'youtube',
    name: 'YouTube Music',
    icon: 'logo-youtube',
    app: 'youtubemusic://',
    web: 'https://music.youtube.com',
  },
];
const MAX_EXERCISES = 20;

const parseKg = (txt) => {
  const brut = String(txt).replace(',', '.').trim();
  if (brut === '') return null;
  const v = Number(brut);
  return Number.isFinite(v) && v >= 0 && v <= 1000 ? Math.round(v * 10) / 10 : undefined;
};
const parseReps = (txt) => {
  const brut = String(txt).trim();
  if (brut === '') return null;
  const v = Number(brut);
  return Number.isInteger(v) && v >= 0 && v <= 1000 ? v : undefined;
};

/** Champ chiffré d'une série : texte libre pendant la saisie, valeur envoyée dès qu'elle est lisible. */
const SetInput = memo(function SetInput({ value, onCommit, decimal, sep, placeholder, done }) {
  const parse = decimal ? parseKg : parseReps;
  const show = (v) => (v == null ? '' : decimal ? String(v).replace('.', sep) : String(v));
  const [txt, setTxt] = useState(show(value));
  useEffect(() => {
    setTxt((cur) => (parse(cur) === value ? cur : show(value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <TextInput
      {...keyboardDone}
      value={txt}
      placeholder={placeholder}
      placeholderTextColor={T.faint}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      maxLength={decimal ? 6 : 4}
      selectTextOnFocus
      returnKeyType="done"
      style={[s.input, done && s.inputDone]}
      onChangeText={(v) => {
        setTxt(v);
        const n = parse(v);
        if (n !== undefined && n !== value) onCommit(n);
      }}
      onEndEditing={() => {
        if (parse(txt) === undefined) setTxt(show(value));
      }}
    />
  );
});

/** Temps écoulé depuis le début de la séance, rafraîchi chaque seconde (isolé pour ne pas tout redessiner). */
const Elapsed = memo(function Elapsed({ startedAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return <Text style={s.elapsed}>{clock((now - startedAt) / 1000)}</Text>;
});

/** Barre sombre du repos : compte à rebours sur une heure de fin (juste même si l'app a été mise en pause). */
const RestBar = memo(function RestBar({ rest, bottom, label, onAdd, onSkip, onDone, t }) {
  const [now, setNow] = useState(Date.now());
  const fini = useRef(false);
  useEffect(() => {
    fini.current = false;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      if (!fini.current && n >= rest.end) {
        fini.current = true;
        Vibration.vibrate([0, 300, 150, 300]);
        onDone();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [rest.end, onDone]);
  const left = Math.max(0, (rest.end - now) / 1000);
  return (
    <View style={[s.restWrap, { bottom }]} pointerEvents="box-none">
      <View style={s.rest}>
        <View style={s.restTop}>
          <View style={{ flex: 1 }}>
            <Text style={s.restLabel} numberOfLines={2}>
              {label}
            </Text>
            <Text style={s.restClock}>{clock(Math.ceil(left))}</Text>
          </View>
          <TouchableOpacity
            onPress={() => onAdd(-15)}
            style={s.restBtn}
            accessibilityRole="button"
            accessibilityLabel={t('muscu.wk_rest_minus')}
          >
            <Text style={s.restBtnTxt}>-15</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onAdd(15)}
            style={s.restBtn}
            accessibilityRole="button"
            accessibilityLabel={t('muscu.wk_rest_plus')}
          >
            <Text style={s.restBtnTxt}>+15</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onSkip}
            style={[s.restBtn, s.restSkip]}
            accessibilityRole="button"
          >
            <Text style={[s.restBtnTxt, { color: MARCHE.noir }]}>{t('muscu.wk_rest_skip')}</Text>
          </TouchableOpacity>
        </View>
        <View style={s.restBar}>
          <Bar value={left} max={Math.max(1, rest.total)} height={4} color={MARCHE.vert} />
        </View>
      </View>
    </View>
  );
});

/** Une ligne de série : numéro, précédent, charge, répétitions, validation. */
const SetRow = memo(function SetRow({
  i,
  j,
  set,
  prev,
  ex,
  sep,
  onSet,
  onToggle,
  t,
  possible,
  possibleTxt,
  sideTxt,
}) {
  const done = set.done;
  return (
    <>
      <View style={[s.setRow, done && s.setRowDone]}>
        <View style={[s.setNum, done && s.setNumDone]}>
          <Text style={[s.setNumTxt, done && { color: '#fff' }]}>{j + 1}</Text>
        </View>
        <Text style={s.prev} numberOfLines={1}>
          {prev}
        </Text>
        <View style={s.cell}>
          <SetInput
            value={set.kg}
            decimal
            sep={sep}
            done={done}
            placeholder={ex.bw ? t('muscu.wk_bw') : '0'}
            onCommit={(kg) => onSet(i, j, { kg })}
          />
        </View>
        <View style={s.cell}>
          <SetInput
            value={set.reps}
            done={done}
            placeholder="0"
            onCommit={(reps) => onSet(i, j, { reps })}
          />
        </View>
        <TouchableOpacity
          onPress={() => onToggle(i, j)}
          activeOpacity={0.8}
          hitSlop={6}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={t('muscu.wk_set_check', { n: j + 1 })}
          style={[s.check, done && s.checkDone]}
        >
          <Ionicons name="checkmark" size={24} color={done ? '#fff' : T.faint} />
        </TouchableOpacity>
      </View>
      {possibleTxt || sideTxt ? (
        <View style={s.plates}>
          {possibleTxt ? (
            <TouchableOpacity
              onPress={() => onSet(i, j, { kg: possible })}
              activeOpacity={0.75}
              hitSlop={6}
              accessibilityRole="button"
              style={[s.plateChip, s.plateChipTap]}
            >
              <Ionicons name="sparkles-outline" size={12} color={T.brandDark} />
              <Text style={[s.plateTxt, s.plateTap]}>{possibleTxt}</Text>
            </TouchableOpacity>
          ) : null}
          {sideTxt ? (
            <View style={s.plateChip}>
              <Ionicons name="disc-outline" size={12} color={T.muted} />
              <Text style={s.plateTxt} numberOfLines={2}>
                {sideTxt}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </>
  );
});

const ExerciseCard = memo(function ExerciseCard({
  i,
  x,
  last,
  fmtSet,
  fmtLast,
  sep,
  onSet,
  onToggle,
  onAddSet,
  onRemoveSet,
  onMenu,
  exName,
  muscleName,
  t,
  plateHint,
}) {
  const ex = exerciseById(x.exId);
  if (!ex) return null;
  const sec = ex.unit === 'sec';
  const doneCount = x.sets.filter((st) => st.done).length;
  const allDone = x.sets.length > 0 && doneCount === x.sets.length;
  const canRemove = x.sets.some((st) => !st.done);
  return (
    <Card style={s.exCard}>
      <View style={s.exHead}>
        <View style={{ flex: 1 }}>
          <View style={s.exTitleRow}>
            <Text style={s.exName} numberOfLines={2}>
              {exName(x.exId)}
            </Text>
            {allDone ? (
              <Ionicons
                name="checkmark-circle"
                size={20}
                color={MARCHE.vert}
                style={{ marginLeft: 6 }}
              />
            ) : null}
          </View>
          <View style={s.exTags}>
            <MuscleTag muscle={ex.muscle} label={muscleName(ex.muscle)} small />
            {x.repsMin != null ? (
              <Pill
                icon="flag-outline"
                label={t(sec ? 'muscu.wk_target_sec' : 'muscu.wk_target_reps', {
                  min: x.repsMin,
                  max: x.repsMax ?? x.repsMin,
                })}
              />
            ) : null}
            <Pill icon="timer-outline" label={t('muscu.wk_rest_pill', { time: clock(x.rest) })} />
          </View>
        </View>
        <IconBtn name="ellipsis-horizontal" onPress={() => onMenu(i)} label={t('muscu.wk_menu')} />
      </View>

      <View style={s.lastBox}>
        <Ionicons name="time-outline" size={15} color={T.muted} style={{ marginRight: 6 }} />
        <Text style={s.lastTxt} numberOfLines={2}>
          {last ? (
            <>
              <Text style={{ fontWeight: '700' }}>{t('muscu.wk_last')} </Text>
              {fmtLast(last.sets, ex)}
            </>
          ) : (
            t('muscu.wk_last_none')
          )}
        </Text>
      </View>

      <View style={s.tHead}>
        <Text style={[s.th, { width: 34 }]} numberOfLines={1}>
          #
        </Text>
        <Text style={[s.th, s.prevHead]}>{t('muscu.wk_col_prev')}</Text>
        <Text style={[s.th, s.cellHead]}>{t(ex.bw ? 'muscu.wk_col_lest' : 'muscu.wk_col_kg')}</Text>
        <Text style={[s.th, s.cellHead]}>{t(sec ? 'muscu.wk_col_sec' : 'muscu.wk_col_reps')}</Text>
        <View style={{ width: 48 }} />
      </View>
      {x.sets.map((st, j) => {
        const p = last && last.sets[j];
        const h = plateHint(x.exId, st.kg);
        return (
          <SetRow
            possible={h.possible}
            possibleTxt={h.possibleTxt}
            sideTxt={h.sideTxt}
            key={j}
            i={i}
            j={j}
            set={st}
            ex={ex}
            prev={p ? fmtSet(p, ex) : ''}
            sep={sep}
            onSet={onSet}
            onToggle={onToggle}
            t={t}
          />
        );
      })}

      <View style={s.setBtns}>
        <TouchableOpacity
          onPress={() => onAddSet(i)}
          disabled={x.sets.length >= MAX_SETS}
          style={[s.setBtn, x.sets.length >= MAX_SETS && { opacity: 0.4 }]}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={18} color={T.brandDark} />
          <Text style={s.setBtnTxt}>{t('muscu.wk_add_set')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onRemoveSet(i)}
          disabled={!canRemove}
          style={[s.setBtn, s.setBtnGrey, !canRemove && { opacity: 0.4 }]}
          accessibilityRole="button"
        >
          <Ionicons name="remove" size={18} color={T.muted} />
          <Text style={[s.setBtnTxt, { color: T.muted }]}>{t('muscu.wk_remove_set')}</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
});

/** Résumé affiché après « Terminer » : durée, séries, volume, exercices, records battus. */
function Summary({ result, onClose, insets }) {
  const { t, exName, dayName, fmt } = useMuscu();
  const { session, prs } = result;
  const st = sessionStats(session);
  const setTxt = (kg, reps, exId) => {
    const ex = exerciseById(exId);
    const r = ex && ex.unit === 'sec' ? t('muscu.wk_sec', { n: reps }) : `${reps}`;
    return kg > 0
      ? `${fmt(kg)} kg × ${r}`
      : ex && ex.unit === 'sec'
        ? r
        : `${t('muscu.wk_bw')} × ${r}`;
  };
  return (
    <ScrollView
      contentContainerStyle={[
        s.sumWrap,
        { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.sumIcon}>
        <Ionicons name="checkmark" size={52} color="#fff" />
      </View>
      <Text style={s.sumTitle}>{t('muscu.wk_done_title')}</Text>
      <Text style={s.sumSub}>{dayName(session)}</Text>

      <Card style={s.sumStats}>
        <Stat
          icon="time-outline"
          value={t('muscu.wk_min', { n: st.minutes })}
          label={t('muscu.wk_stat_time')}
        />
        <Stat icon="layers-outline" value={String(st.sets)} label={t('muscu.wk_stat_sets')} />
        <Stat
          icon="barbell-outline"
          value={`${fmt(st.volume, 0)}`}
          label={t('muscu.wk_stat_volume')}
        />
        <Stat
          icon="list-outline"
          value={String(st.exercises)}
          label={t('muscu.wk_stat_exercises')}
        />
      </Card>

      <H2>{t('muscu.wk_prs_title')}</H2>
      {prs.length ? (
        <Card>
          {prs.map((pr, n) => {
            const ex = exerciseById(pr.exId);
            const sec = ex && ex.unit === 'sec';
            return (
              <View key={pr.exId} style={[s.prRow, n > 0 && s.prSep]}>
                <View style={s.prIcon}>
                  <Ionicons name="trophy" size={20} color="#B98A00" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.prName} numberOfLines={2}>
                    {exName(pr.exId)}
                  </Text>
                  <Text style={s.prMain}>{setTxt(pr.kg, pr.reps, pr.exId)}</Text>
                  {!sec && pr.oneRm > 0 ? (
                    <Text style={s.prSub}>{t('muscu.wk_pr_1rm', { kg: fmt(pr.oneRm) })}</Text>
                  ) : null}
                  {pr.prev ? (
                    <Text style={s.prSub}>
                      {t('muscu.wk_pr_prev', { value: setTxt(pr.prev.kg, pr.prev.reps, pr.exId) })}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>
      ) : (
        <Card>
          <Text style={s.prNone}>{t('muscu.wk_prs_none')}</Text>
        </Card>
      )}

      <PrimaryButton
        label={t('muscu.wk_close')}
        icon="checkmark"
        onPress={onClose}
        style={{ marginTop: 28 }}
      />
    </ScrollView>
  );
}

export default function WorkoutScreen({ onClose }) {
  const insets = useSafeAreaInsets();
  const {
    profile,
    log,
    active,
    setActive,
    finish,
    discard,
    exName,
    exTip,
    muscleName,
    dayName,
    fmt,
    t,
    ownedFor,
    whereOf,
    loadFor,
    snapFor,
  } = useMuscu();
  const [rest, setRest] = useState(null); // { end, total, exId }
  const [menu, setMenu] = useState(null); // { i, mode: 'main' | 'tip' | 'swap' }
  const [picker, setPicker] = useState(false);
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState(false);
  const [music, setMusic] = useState(false);

  // Dernière version de la séance, pour des rappels stables (les cartes ne se redessinent pas pour rien).
  const ref = useRef(active);
  ref.current = active;
  const update = useCallback(
    (fn) => {
      const cur = ref.current;
      if (!cur) return;
      ref.current = setActive(fn(cur));
    },
    [setActive]
  );
  const patchEx = useCallback(
    (i, fn) =>
      update((cur) => ({
        ...cur,
        exercises: cur.exercises.map((x, n) => (n === i ? fn(x) : x)),
      })),
    [update]
  );

  const sep = useMemo(() => (fmt(1.5, 1).includes(',') ? ',' : '.'), [fmt]);
  const startedAt = active ? active.startedAt : 0;
  const lasts = useMemo(() => {
    const out = {};
    for (const x of active ? active.exercises : [])
      if (!(x.exId in out)) out[x.exId] = lastPerformance(log, x.exId, startedAt);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, startedAt, active && active.exercises.map((x) => x.exId).join('|')]);

  /* ----------------------------------------- formats ----------------------------------------- */

  const fmtSet = useCallback(
    (st, ex) => {
      const r = ex.unit === 'sec' ? t('muscu.wk_sec', { n: st.reps }) : `${st.reps}`;
      if (st.kg > 0) return `${fmt(st.kg)} × ${r}`;
      return ex.unit === 'sec' ? r : `${t('muscu.wk_bw')} × ${r}`;
    },
    [fmt, t]
  );
  /** « 60 kg × 8, 8, 7 » : séries regroupées par charge. */
  const fmtLast = useCallback(
    (sets, ex) => {
      const groups = [];
      for (const st of sets) {
        const g = groups[groups.length - 1];
        if (g && g.kg === (st.kg || 0)) g.reps.push(st.reps);
        else groups.push({ kg: st.kg || 0, reps: [st.reps] });
      }
      return groups
        .map((g) => {
          const r = g.reps
            .map((n) => (ex.unit === 'sec' ? t('muscu.wk_sec', { n }) : String(n)))
            .join(', ');
          if (g.kg > 0) return `${fmt(g.kg)} kg × ${r}`;
          return ex.unit === 'sec' ? r : `${t('muscu.wk_bw')} × ${r}`;
        })
        .join(' · ');
    },
    [fmt, t]
  );

  /* ----------------------------------------- disques ----------------------------------------- */

  // Lieu de la séance : charges réalisables (haltères, barre, disques) d'après le matériel.
  const where = whereOf(active);
  const owned = ownedFor(active);
  const snap = useMemo(() => snapFor(where), [snapFor, where]);
  /** Aide d'une série : charge réalisable si elle diffère, et disques d'un côté. */
  const plateHint = useCallback(
    (exId, kg) => {
      const none = { possible: null, possibleTxt: '', sideTxt: '' };
      if (!(kg > 0)) return none;
      const l = loadFor(exId, kg, where);
      if (!l) return none;
      const ex = exerciseById(exId);
      const out = { ...none };
      if (Math.abs(l.kg - kg) > 1e-6) {
        out.possible = l.kg;
        out.possibleTxt = t('muscu.v2_possible', { kg: fmt(l.kg, 2) });
      }
      if (l.perSide && l.perSide.length) {
        const list = l.perSide.map((p) => fmt(p, 2)).join(' + ');
        out.sideTxt = t(
          ex && ex.equip === 'halteres' ? 'muscu.v2_sideDumbbell' : 'muscu.v2_sideBar',
          { list }
        );
      }
      return out;
    },
    [loadFor, where, fmt, t]
  );

  /* ----------------------------------------- séries ----------------------------------------- */

  const onSet = useCallback(
    (i, j, patch) =>
      patchEx(i, (x) => ({
        ...x,
        sets: x.sets.map((st, n) => (n === j ? { ...st, ...patch } : st)),
      })),
    [patchEx]
  );

  const startRest = useCallback((sec, exId) => {
    const total = Math.max(5, sec || 90);
    setRest({ end: Date.now() + total * 1000, total, exId });
  }, []);

  const onToggle = useCallback(
    (i, j) => {
      const cur = ref.current;
      const x = cur && cur.exercises[i];
      const st = x && x.sets[j];
      if (!st) return;
      const done = !st.done;
      const patch = { done };
      // Validée sans répétitions saisies : on reprend la cible basse (ou la série d'avant).
      if (done && !(st.reps > 0)) {
        const avant = x.sets[j - 1];
        patch.reps = (avant && avant.reps) || x.repsMin || 1;
      }
      onSet(i, j, patch);
      if (done) {
        Keyboard.dismiss();
        startRest(x.rest, x.exId);
      }
    },
    [onSet, startRest]
  );

  const onAddSet = useCallback(
    (i) =>
      patchEx(i, (x) => {
        if (x.sets.length >= MAX_SETS) return x;
        const d = x.sets[x.sets.length - 1];
        const ex = exerciseById(x.exId);
        const n = d
          ? { kg: d.kg, reps: d.reps, done: false }
          : { kg: ex && ex.bw ? 0 : null, reps: x.repsMin, done: false };
        return { ...x, sets: [...x.sets, n] };
      }),
    [patchEx]
  );

  const onRemoveSet = useCallback(
    (i) =>
      patchEx(i, (x) => {
        let idx = -1;
        for (let n = x.sets.length - 1; n >= 0; n--)
          if (!x.sets[n].done) {
            idx = n;
            break;
          }
        return idx < 0 ? x : { ...x, sets: x.sets.filter((_, n) => n !== idx) };
      }),
    [patchEx]
  );

  const onMenu = useCallback((i) => setMenu({ i, mode: 'main' }), []);

  /* ----------------------------------------- exercices ----------------------------------------- */

  const move = (i, dir) => {
    update((cur) => {
      const list = [...cur.exercises];
      const k2 = i + dir;
      if (k2 < 0 || k2 >= list.length) return cur;
      [list[i], list[k2]] = [list[k2], list[i]];
      return { ...cur, exercises: list };
    });
    setMenu(null);
  };
  const removeEx = (i) => {
    update((cur) => ({ ...cur, exercises: cur.exercises.filter((_, n) => n !== i) }));
    setMenu(null);
  };
  // Remplacer : les séries déjà faites restent à l'ancien exercice (elles comptent dans le journal), le
  // nouvel exercice prend la suite avec les séries restantes.
  const replaceEx = (i, exId) => {
    const nx = sessionExercise(log, exId, profile.goal, snap);
    if (nx)
      update((cur) => {
        const old = cur.exercises[i];
        const faites = old ? old.sets.filter((st) => st.done) : [];
        if (!faites.length)
          return { ...cur, exercises: cur.exercises.map((x, n) => (n === i ? nx : x)) };
        const reste = Math.max(1, old.sets.length - faites.length);
        const suite = { ...nx, sets: nx.sets.slice(0, reste) };
        while (suite.sets.length < reste) suite.sets.push({ ...suite.sets[suite.sets.length - 1] });
        const ex = [...cur.exercises];
        ex.splice(i, 1, { ...old, sets: faites }, suite);
        return { ...cur, exercises: ex.slice(0, MAX_EXERCISES) };
      });
    setMenu(null);
  };
  const addEx = (exId) => {
    const nx = sessionExercise(log, exId, profile.goal, snap);
    if (nx)
      update((cur) => ({ ...cur, exercises: [...cur.exercises, nx].slice(0, MAX_EXERCISES) }));
  };

  /* ----------------------------------------- repos ----------------------------------------- */

  const restAdd = useCallback(
    (d) =>
      setRest((r) => {
        if (!r) return r;
        const end = r.end + d * 1000;
        const left = (end - Date.now()) / 1000;
        return { ...r, end, total: Math.max(r.total, left) };
      }),
    []
  );
  const restStop = useCallback(() => setRest(null), []);

  /* ----------------------------------------- fin ----------------------------------------- */

  const total = active ? active.exercises.reduce((n, x) => n + x.sets.length, 0) : 0;
  const done = active
    ? active.exercises.reduce((n, x) => n + x.sets.filter((st) => st.done).length, 0)
    : 0;

  const doFinish = async () => {
    setBusy(true);
    setRest(null);
    try {
      const r = await finish();
      if (!r || r.empty) onClose();
      else setSummary(r);
    } finally {
      setBusy(false);
    }
  };

  const onFinish = () => {
    Keyboard.dismiss();
    if (!done) {
      ask(t('muscu.wk_empty_title'), t('muscu.wk_empty_text'), [
        { text: t('muscu.wk_cancel'), style: 'cancel' },
        { text: t('muscu.wk_finish'), style: 'destructive', onPress: doFinish },
      ]);
    } else if (done < total) {
      ask(
        t('muscu.wk_finish_confirm_title'),
        t('muscu.wk_finish_confirm_text', { count: total - done }),
        [
          { text: t('muscu.wk_cancel'), style: 'cancel' },
          { text: t('muscu.wk_finish'), onPress: doFinish },
        ]
      );
    } else doFinish();
  };

  const onDiscard = () =>
    ask(t('muscu.wk_discard_title'), t('muscu.wk_discard_text'), [
      { text: t('muscu.wk_cancel'), style: 'cancel' },
      {
        text: t('muscu.wk_discard_ok'),
        style: 'destructive',
        onPress: () => {
          setRest(null);
          discard();
          onClose();
        },
      },
    ]);

  if (summary)
    return (
      <View style={[StyleSheet.absoluteFill, s.screen]}>
        <Summary result={summary} onClose={onClose} insets={insets} />
      </View>
    );
  if (!active) return null;

  const openMusic = (m) => {
    setMusic(false);
    Linking.openURL(m.app).catch(() => Linking.openURL(m.web).catch(() => {}));
  };

  const menuX = menu && active.exercises[menu.i];
  const menuEx = menuX && exerciseById(menuX.exId);
  const restEx = rest && exerciseById(rest.exId);
  const restBottom = Math.max(12, insets.bottom + 8);

  return (
    <View style={[StyleSheet.absoluteFill, s.screen]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* En-tête fixe : réduire, nom, chrono, terminer, progression */}
        <View style={[s.header, { paddingTop: insets.top + 8 }]}>
          <View style={s.headRow}>
            <IconBtn
              name="chevron-down"
              onPress={onClose}
              label={t('muscu.wk_minimize')}
              size={44}
            />
            <View style={s.headMid}>
              <Text style={s.headName} numberOfLines={1}>
                {dayName(active)}
              </Text>
              <Elapsed startedAt={active.startedAt} />
            </View>
            <View style={{ marginRight: 8 }}>
              <IconBtn
                name="musical-notes-outline"
                onPress={() => setMusic(true)}
                label={t('muscu.v2_music')}
                size={44}
              />
            </View>
            <TouchableOpacity
              onPress={onFinish}
              disabled={busy}
              activeOpacity={0.85}
              accessibilityRole="button"
              style={[s.finishBtn, busy && { opacity: 0.6 }]}
            >
              <Text style={s.finishTxt}>{t('muscu.wk_finish')}</Text>
            </TouchableOpacity>
          </View>
          <View style={s.progRow}>
            <View style={{ flex: 1 }}>
              <Bar value={done} max={Math.max(1, total)} height={6} />
            </View>
            <Text style={s.progTxt}>{t('muscu.wk_progress', { done, total })}</Text>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[s.content, { paddingBottom: (rest ? 140 : 40) + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {active.exercises.length === 0 ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}>
                <Ionicons name="barbell-outline" size={30} color={T.brandDark} />
              </View>
              <Text style={s.emptyTitle}>{t('muscu.wk_empty_list_title')}</Text>
              <Text style={s.emptyTxt}>{t('muscu.wk_empty_list_text')}</Text>
            </View>
          ) : null}
          {active.exercises.map((x, i) => (
            <ExerciseCard
              key={`${x.exId}-${i}`}
              i={i}
              x={x}
              last={lasts[x.exId]}
              fmtSet={fmtSet}
              fmtLast={fmtLast}
              sep={sep}
              onSet={onSet}
              onToggle={onToggle}
              onAddSet={onAddSet}
              onRemoveSet={onRemoveSet}
              onMenu={onMenu}
              exName={exName}
              muscleName={muscleName}
              t={t}
              plateHint={plateHint}
            />
          ))}

          {active.exercises.length < MAX_EXERCISES ? (
            <TouchableOpacity
              onPress={() => setPicker(true)}
              activeOpacity={0.8}
              accessibilityRole="button"
              style={s.addEx}
            >
              <Ionicons name="add-circle" size={22} color={T.brandDark} />
              <Text style={s.addExTxt}>{t('muscu.wk_add_exercise')}</Text>
            </TouchableOpacity>
          ) : null}

          <View style={s.discard}>
            <GhostButton
              label={t('muscu.wk_discard')}
              icon="trash-outline"
              danger
              onPress={onDiscard}
            />
          </View>
        </ScrollView>

        {rest ? (
          <RestBar
            rest={rest}
            bottom={restBottom}
            label={
              restEx
                ? t('muscu.wk_rest_label_ex', { name: exName(rest.exId) })
                : t('muscu.wk_rest_label')
            }
            onAdd={restAdd}
            onSkip={restStop}
            onDone={restStop}
            t={t}
          />
        ) : null}
      </KeyboardAvoidingView>

      {/* Menu d'un exercice : conseil, remplacer, monter, descendre, retirer */}
      <Sheet
        visible={!!menuX}
        onClose={() => setMenu(null)}
        title={menuX ? exName(menuX.exId) : ''}
      >
        {menuX && menu.mode === 'main' ? (
          <View>
            <Row
              icon="bulb-outline"
              title={t('muscu.wk_menu_tip')}
              onPress={() => setMenu({ ...menu, mode: 'tip' })}
            />
            <Row
              icon="swap-horizontal"
              title={t('muscu.wk_menu_swap')}
              subtitle={t('muscu.wk_menu_swap_sub')}
              onPress={() => setMenu({ ...menu, mode: 'swap' })}
            />
            {menu.i > 0 ? (
              <Row icon="arrow-up" title={t('muscu.wk_menu_up')} onPress={() => move(menu.i, -1)} />
            ) : null}
            {menu.i < active.exercises.length - 1 ? (
              <Row
                icon="arrow-down"
                title={t('muscu.wk_menu_down')}
                onPress={() => move(menu.i, 1)}
              />
            ) : null}
            <Row
              icon="trash-outline"
              tint={T.dangerSoft}
              title={t('muscu.wk_menu_remove')}
              onPress={() => removeEx(menu.i)}
            />
          </View>
        ) : null}
        {menuX && menu.mode === 'tip' ? (
          <View style={s.tipBox}>
            {menuEx ? <MuscleTag muscle={menuEx.muscle} label={muscleName(menuEx.muscle)} /> : null}
            <Text style={s.tipTxt}>{exTip(menuX.exId)}</Text>
            <GhostButton
              label={t('muscu.wk_back')}
              icon="chevron-back"
              onPress={() => setMenu({ ...menu, mode: 'main' })}
            />
          </View>
        ) : null}
        {menuX && menu.mode === 'swap' ? (
          <View>
            {alternativesOf(menuX.exId, owned)
              .filter((alt) => !active.exercises.some((e) => e.exId === alt.id))
              .map((alt) => (
                <Row
                  key={alt.id}
                  icon="barbell-outline"
                  title={exName(alt.id)}
                  subtitle={t(`muscu.equip_${alt.equip}`)}
                  onPress={() => replaceEx(menu.i, alt.id)}
                />
              ))}
            {alternativesOf(menuX.exId, owned).length === 0 ? (
              <Text style={s.tipTxt}>{t('muscu.wk_swap_none')}</Text>
            ) : null}
            <GhostButton
              label={t('muscu.wk_back')}
              icon="chevron-back"
              onPress={() => setMenu({ ...menu, mode: 'main' })}
            />
          </View>
        ) : null}
      </Sheet>

      {/* Musique : ouvre l'app choisie, la séance reste ouverte */}
      <Sheet visible={music} onClose={() => setMusic(false)} title={t('muscu.v2_music')}>
        <View>
          {MUSIC.filter((m) => !m.ios || Platform.OS === 'ios').map((m) => (
            <Row key={m.key} icon={m.icon} title={m.name} onPress={() => openMusic(m)} />
          ))}
          <View style={s.musicHint}>
            <Ionicons name="information-circle-outline" size={15} color={T.muted} />
            <Text style={s.musicHintTxt}>{t('muscu.v2_musicHint')}</Text>
          </View>
        </View>
      </Sheet>

      <ExercisePicker
        visible={picker}
        onClose={() => setPicker(false)}
        onPick={addEx}
        place={owned}
        title={t('muscu.wk_add_exercise')}
      />
    </View>
  );
}

const s = StyleSheet.create({
  plates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingLeft: 34,
    marginTop: -2,
    marginBottom: 6,
  },
  plateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.subtle,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: 6,
    marginTop: 4,
    maxWidth: '100%',
  },
  plateChipTap: { backgroundColor: T.brandSoft },
  plateTxt: { fontSize: 12, color: T.muted, fontWeight: '600', marginLeft: 4, flexShrink: 1 },
  plateTap: { color: T.brandDark, fontWeight: '700' },
  musicHint: { flexDirection: 'row', alignItems: 'center', paddingTop: 14, paddingHorizontal: 4 },
  musicHintTxt: { flex: 1, fontSize: 13, color: T.muted, marginLeft: 6, lineHeight: 18 },
  screen: { backgroundColor: T.bg, zIndex: 50, elevation: 50 },
  header: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  headRow: { flexDirection: 'row', alignItems: 'center' },
  headMid: { flex: 1, alignItems: 'center', paddingHorizontal: 10 },
  headName: { fontSize: 16, fontWeight: '800', color: T.ink },
  elapsed: {
    fontSize: 14,
    fontWeight: '700',
    color: T.brandDark,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  finishBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: MARCHE.vert,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  progRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  progTxt: {
    marginLeft: 10,
    fontSize: 12,
    fontWeight: '700',
    color: T.muted,
    fontVariant: ['tabular-nums'],
  },
  content: { padding: 16 },
  exCard: { marginBottom: 16, paddingHorizontal: 14 },
  exHead: { flexDirection: 'row', alignItems: 'flex-start' },
  exTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, paddingRight: 8 },
  exName: { fontSize: 18, fontWeight: '800', color: T.ink, flexShrink: 1 },
  exTags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  lastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.subtle,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 6,
  },
  lastTxt: { flex: 1, fontSize: 13, color: T.muted, lineHeight: 18 },
  tHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 4,
    paddingHorizontal: 6,
  },
  th: {
    fontSize: 11,
    fontWeight: '700',
    color: T.faint,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  prevHead: { flex: 1, marginLeft: 6 },
  cellHead: { width: 72, textAlign: 'center', marginHorizontal: 4 },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 14,
    marginTop: 4,
  },
  setRowDone: { backgroundColor: T.brandSoft },
  setNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  setNumDone: { backgroundColor: T.brandDark },
  setNumTxt: { fontSize: 13, fontWeight: '800', color: T.ink },
  prev: { flex: 1, fontSize: 13, color: T.faint, marginLeft: 6, fontVariant: ['tabular-nums'] },
  cell: { width: 72, marginHorizontal: 4 },
  input: {
    height: 44,
    borderRadius: 12,
    backgroundColor: T.subtle,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: T.ink,
    paddingHorizontal: 6,
    paddingVertical: 0,
    fontVariant: ['tabular-nums'],
  },
  inputDone: { backgroundColor: '#fff' },
  check: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginLeft: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.subtle,
    borderWidth: 1,
    borderColor: T.border,
  },
  checkDone: { backgroundColor: MARCHE.vert, borderColor: MARCHE.vert },
  setBtns: { flexDirection: 'row', marginTop: 12 },
  setBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: T.brandSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  setBtnGrey: { backgroundColor: T.subtle, marginRight: 0, marginLeft: 0 },
  setBtnTxt: { fontSize: 14, fontWeight: '700', color: T.brandDark, marginLeft: 4 },
  addEx: {
    height: 56,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  addExTxt: { fontSize: 16, fontWeight: '800', color: T.brandDark, marginLeft: 8 },
  discard: { alignItems: 'center', marginTop: 28 },
  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: T.ink, marginTop: 14, textAlign: 'center' },
  emptyTxt: { fontSize: 14, color: T.muted, marginTop: 6, textAlign: 'center', lineHeight: 20 },
  restWrap: { position: 'absolute', left: 12, right: 12 },
  rest: {
    backgroundColor: MARCHE.noir,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  restTop: { flexDirection: 'row', alignItems: 'center' },
  restLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: '700' },
  restClock: {
    color: '#fff',
    fontSize: 36,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  restBtn: {
    minWidth: 48,
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  restSkip: { backgroundColor: '#fff' },
  restBtnTxt: { color: '#fff', fontSize: 15, fontWeight: '800' },
  restBar: { marginTop: 12 },
  tipBox: { paddingBottom: 8 },
  tipTxt: { fontSize: 15, color: T.ink, lineHeight: 22, marginVertical: 12 },
  sumWrap: { paddingHorizontal: 20 },
  sumIcon: {
    alignSelf: 'center',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: MARCHE.vert,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sumTitle: {
    fontFamily: SERIF,
    fontSize: 30,
    fontWeight: '700',
    color: T.ink,
    textAlign: 'center',
    marginTop: 20,
  },
  sumSub: { fontSize: 15, color: T.muted, textAlign: 'center', marginTop: 6 },
  sumStats: { flexDirection: 'row', marginTop: 24, paddingHorizontal: 6 },
  prRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10 },
  prSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border },
  prIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF4CC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  prName: { fontSize: 15, fontWeight: '700', color: T.ink },
  prMain: { fontSize: 18, fontWeight: '800', color: T.brandDark, marginTop: 2 },
  prSub: { fontSize: 13, color: T.muted, marginTop: 2 },
  prNone: { fontSize: 14, color: T.muted, lineHeight: 20, textAlign: 'center' },
});
