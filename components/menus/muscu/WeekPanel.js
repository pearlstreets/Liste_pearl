
import { MARCHE, RAYON, TYPO, ESPACE } from '../../ui/marche';// Volet « Ma semaine » de la section Muscu : les 7 jours comme la semaine des recettes, et pour le jour choisi
// tout ce qu'il y a à faire, dans l'ordre : la séance (exercices, séries, répétitions, charge) ou le repos, puis
// la journée heure par heure (réveil, repas en grammes, séance, coucher). Rendu dans le ScrollView de MuscuScreen.
// vue : 'semaine' (tout, comme avant), 'aujourdhui' (séance, eau, montée et suivi du jour, sans la nutrition ;
// les actions rares de la séance passent dans un menu ⋯) ou 'nutrition' (les 7 jours et la nutrition du jour).
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import NutritionPanel from './NutritionPanel';
import MonteeCard, { stepLabel } from './MonteeCard';
import ExerciseDetail from './ExerciseDetail';
import { AnimPoster } from './AnimLoop';
import { animFor } from '../../../lib/menus/muscuAnim';
import {
  A,
  TYPE,
  Card,
  BlackButton,
  TextLink,
  InfoLine,
  Bar,
  IconBtn,
  ask,
  useRangeeSens,
} from './kit';
import { nextDay, suggestSets, dateKey, estimateMinutes } from '../../../lib/menus/muscuTraining';
import { hourLabel, waterGoalL, waterOf, WATER_GLASS_L } from '../../../lib/menus/muscu';
import { tiredFor } from '../../../lib/menus/muscuSetup';
import { stepFor } from '../../../lib/menus/muscuMontee';
import {
  movedWeekPlan,
  weekDates,
  nextFreeDay,
  movePairAt,
  SKIP,
} from '../../../lib/menus/muscuMoves';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const DAY_MS = 86400000;

/** Lundi de la semaine du jour donné ('AAAA-MM-JJ', midi local) et index du jour (lundi = 0). */
function weekBase(today) {
  const [y, mo, d] = String(today).split('-').map(Number);
  const now = y ? new Date(y, mo - 1, d, 12) : new Date();
  const todayIdx = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayIdx, 12);
  return { todayIdx, monday: monday.getTime() };
}

const DayPill = memo(function DayPill({ label, selected, today, state, onPress, a11y }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      style={[s.pill, selected && s.pillOn]}
    >
      <Text style={[s.pillTxt, selected && { color: MARCHE.surAccent }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={s.pillIcon}>
        {state === 'done' ? (
          <Ionicons name="checkmark-circle" size={16} color={selected ? MARCHE.surAccent : A.green} />
        ) : state === 'train' ? (
          <Ionicons name="barbell-outline" size={16} color={selected ? MARCHE.surAccent : MARCHE.terra} />
        ) : (
          <View style={[s.restDot, selected && { backgroundColor: MARCHE.surAccent, opacity: 0.5 }]} />
        )}
      </View>
      {today && !selected ? <View style={s.todayMark} /> : null}
    </TouchableOpacity>
  );
});

export default function WeekPanel({
  onOpenWorkout,
  onScrollTop,
  vue = 'semaine',
  suiviJour,
  renderSuivi,
}) {
  const rangee = useRangeeSens();
  const compact = vue === 'aujourdhui';
  const avecSeance = vue !== 'nutrition';
  const avecNutrition = vue !== 'aujourdhui';
  const {
    t,
    profile,
    program,
    log,
    active,
    start,
    dayName,
    exName,
    weekdays,
    whereOf,
    snapFor,
    fmt,
    regenerate,
    exerciseById,
    today,
    recovery,
    muscleName,
    addWaterGlass,
    skipSession,
    unskipSession,
    moveSession,
    unmoveSession,
    adaptDay,
  } = useMuscu();
  // Recalculé à minuit et au retour dans l'app (today vient du contexte).
  const { todayIdx, monday } = useMemo(() => weekBase(today), [today]);
  const [sel, setSel] = useState(todayIdx);
  // Pilules touchées (même la pilule déjà choisie) : le suivi du jour revient au jour de la pilule.
  const [appuiJour, setAppuiJour] = useState(0);
  const [detail, setDetail] = useState(null);

  // Séances déjà faites cette semaine, par jour.
  const doneByDay = useMemo(() => {
    const out = {};
    for (const x of Array.isArray(log) ? log : []) {
      for (let i = 0; i < 7; i++) {
        if (x.date === dateKey(monday + i * DAY_MS)) out[i] = x;
      }
    }
    return out;
  }, [log, monday]);

  // Séance prévue pour chaque jour d'entraînement à venir : la suivante du programme, puis la rotation
  // (séances manquées déplacées ou passées comprises).
  const moves = profile.moves;
  const dates = useMemo(() => weekDates(monday), [monday]);
  const planned = useMemo(
    () => movedWeekPlan(program, log, weekdays, todayIdx, doneByDay, moves, monday),
    [program, log, weekdays, todayIdx, doneByDay, moves, monday]
  );
  // Jour d'entraînement : séance prévue ce jour-là (plan avec déplacements) ; sans programme, jour choisi
  // sauf séance passée ou déplacée.
  const hasProgram = !!(program && program.days && program.days.length);
  const trainAt = (i) =>
    hasProgram
      ? !!planned[i]
      : weekdays.includes(i) &&
        !(moves && (moves[dates[i]] === 'rest' || moves[dates[i]] === SKIP));

  useEffect(() => {
    setSel(todayIdx);
  }, [todayIdx, monday]);

  // Séance passée (« Passer ») ce jour-là : laquelle, pour la remettre (annulable).
  const skipped = useMemo(() => {
    const date = dates[sel];
    if (doneByDay[sel] || !moves || moves[date] !== SKIP) return null;
    const rest = { ...moves };
    delete rest[date];
    return movedWeekPlan(program, log, weekdays, todayIdx, doneByDay, rest, monday)[sel] || null;
  }, [sel, dates, moves, program, log, weekdays, todayIdx, doneByDay, monday]);

  // Séance déplacée qui touche ce jour (origine ou jour qui la reçoit), pour la remettre (annulable).
  const pair = useMemo(() => {
    if (!moves) return null;
    const base = movedWeekPlan(program, log, weekdays, todayIdx, doneByDay, null, monday);
    const pr = movePairAt(moves, base, dates, sel);
    return pr && !doneByDay[pr.to] && !(active && pr.to === todayIdx) ? pr : null;
  }, [sel, dates, moves, program, log, weekdays, todayIdx, doneByDay, monday, active]);
  const unmove = () => {
    unmoveSession(dates[pair.from], dates[pair.to]);
    setSel(pair.from);
  };

  const isToday = sel === todayIdx;
  const isPast = sel < todayIdx;
  const done = doneByDay[sel] || null;
  // Séance de la semaine : séries ajustées à la montée, variante du jour, repos et supersets.
  const session = adaptDay(planned[sel]) || null;
  // Séance manquée (jour passé, prévue, pas faite) : la faire aujourd'hui, ou la passer.
  const missed = isPast && !done && !!session;
  // Nutrition et journée heure par heure : jour de repos si la séance est manquée, passée ou déplacée.
  const isTrainDay = !!done || (trainAt(sel) && !missed);
  const dayLabel = t(`days.long.${sel}`);

  // Séries prescrites de la séance prévue (charges calées sur le matériel du lieu).
  const lines = useMemo(() => {
    if (!session) return [];
    const snap = snapFor(whereOf(session));
    return session.exercises.map((p) => {
      const sets = suggestSets(log, p, snap, profile, session.deload ? { hold: true } : undefined);
      const first = sets[0] || {};
      return {
        p,
        n: sets.length || p.sets || 3,
        reps: first.reps || p.repsMin,
        kg: first.kg,
        step: stepLabel(t, fmt, stepFor(log, p.exId, snap)),
      };
    });
  }, [session, log, snapFor, whereOf, profile, t, fmt]);

  const go = () => {
    start(session);
    onOpenWorkout();
  };

  // Aujourd'hui libre seulement sans séance déjà prévue : sinon elle serait écrasée et perdue.
  const todayFree = !active && !doneByDay[todayIdx] && !planned[todayIdx];
  const freeIdx = missed ? nextFreeDay(planned, doneByDay, todayIdx) : -1;
  const moveTo = (i) => {
    moveSession(dates[sel], dates[i], session.id);
    setSel(i);
    // Le jour choisi s'ouvre en haut (sa séance), pas au milieu de la nutrition.
    if (onScrollTop) onScrollTop();
  };
  const doToday = () => {
    // Muscles de cette séance encore fatigués : proposer le prochain jour libre.
    const tired = tiredFor(session, recovery || {}, exerciseById);
    if (!tired.length) {
      moveTo(todayIdx);
      return;
    }
    const muscles = tired.map((x) => muscleName(x.muscle)).join(', ');
    const buttons = [{ text: t('muscu.wk_cancel'), style: 'cancel' }];
    if (freeIdx >= 0)
      buttons.push({
        text: t('muscu.planning_onDay', { day: t(`days.long.${freeIdx}`) }),
        onPress: () => moveTo(freeIdx),
      });
    if (todayFree)
      buttons.push({ text: t('muscu.planning_todayAnyway'), onPress: () => moveTo(todayIdx) });
    ask(
      t('muscu.planning_tiredTitle'),
      freeIdx >= 0
        ? t('muscu.planning_tiredText', { muscles, day: t(`days.long.${freeIdx}`) })
        : t('muscu.planning_tiredTextNoFree', { muscles }),
      buttons
    );
  };

  // Eau du jour (verres de 25 cl) vers l'objectif du jour (séance ou repos).
  const waterGoal = waterGoalL(profile, isTrainDay);
  // Une source pour l'eau : le suivi du jour d'abord (MENUS_SUIVI), sinon la fiche Muscu ; chaque appui écrit
  // dans les deux (aucune des deux n'est retirée).
  const eauSuivi = suiviJour && Number.isFinite(suiviJour.eau) ? suiviJour.eau : null;
  const glasses = eauSuivi !== null ? eauSuivi : waterOf(profile, today);
  const changerEau = (delta) => {
    if (delta < 0 && glasses <= 0) return;
    addWaterGlass(delta);
    if (suiviJour && typeof suiviJour.ajouterEau === 'function') suiviJour.ajouterEau(delta, glasses);
  };

  const pills = Array.from({ length: 7 }, (_, i) => (
    <DayPill
      key={i}
      label={t(`days.short.${i}`)}
      a11y={t(`days.long.${i}`)}
      selected={i === sel}
      today={i === todayIdx}
      state={doneByDay[i] ? 'done' : trainAt(i) ? 'train' : 'rest'}
      onPress={() => {
        setSel(i);
        setAppuiJour((n) => n + 1);
      }}
    />
  ));

  // Suivi du jour : « appui » transmis au volet (même pilule retouchée = retour à son jour), que le parent
  // le relaie ou non.
  const suiviRendu =
    compact && typeof renderSuivi === 'function' && sel <= todayIdx ? renderSuivi(dates[sel], appuiJour) : null;
  const suiviDuJour = React.isValidElement(suiviRendu)
    ? React.cloneElement(suiviRendu, { appui: appuiJour })
    : suiviRendu;

  // Menu ⋯ (vue Aujourd'hui) : actions rares de la carte, en feuille à libellés texte.
  const plus = (titre, actions) =>
    compact && actions.length ? (
      <View style={s.plus}>
        <IconBtn
          name="ellipsis-horizontal"
          size={36}
          label={t('muscu.wk_plus', "Plus d'actions")}
          onPress={() =>
            ask(titre, undefined, [{ text: t('muscu.wk_cancel'), style: 'cancel' }, ...actions])
          }
        />
      </View>
    ) : null;

  let sessionBlock = null;
  if (isToday && active) {
    sessionBlock = (
      <Card style={s.card}>
        <Text style={TYPE.label}>{t('muscu.av_today_inProgress')}</Text>
        <Text style={s.sessionName}>{dayName(active)}</Text>
        <BlackButton label={t('muscu.av_today_resume')} onPress={onOpenWorkout} style={s.btn} />
      </Card>
    );
  } else if (done) {
    sessionBlock = (
      <Card style={s.card}>
        <View style={s.row}>
          <Ionicons name="checkmark-circle" size={22} color={A.green} />
          <Text style={[TYPE.label, { marginLeft: 8 }]}>{t('muscu.wk_done')}</Text>
        </View>
        <Text style={s.sessionName}>{dayName(done)}</Text>
        <View style={s.exList}>
          {done.exercises.map((x, i) => {
            const sets = x.sets.filter((st) => st.done);
            const first = sets[0] || {};
            const sec = (exerciseById(x.exId) || {}).unit === 'sec';
            // Séries toutes pareilles : « 3 séries de 10 répétitions à 20 kg » ; sinon chaque série faite.
            const same = sets.every(
              (st) => st.reps === first.reps && (st.kg || 0) === (first.kg || 0)
            );
            const one = (st) => {
              const r = sec ? t('muscu.wk_sec', { n: st.reps }) : String(st.reps);
              if (st.kg > 0) return `${fmt(st.kg)} kg x ${r}`;
              return sec ? r : `${t('muscu.wk_bw')} x ${r}`;
            };
            return (
              <TouchableOpacity
                key={`${x.exId}-${i}`}
                activeOpacity={0.8}
                accessibilityRole="button"
                onPress={() => setDetail(x.exId)}
                style={[s.exRow, i > 0 && s.exSep]}
              >
                <Text style={s.exNum}>{i + 1}</Text>
                <AnimPoster anim={animFor(x.exId)} style={s.poster} />
                <View style={{ flex: 1 }}>
                  <Text style={s.exName} numberOfLines={2}>
                    {exName(x.exId)}
                  </Text>
                  {sets.length && same ? (
                    <Text style={s.exSets}>
                      {t(sec ? 'muscu.wk_setsSec' : 'muscu.wk_sets', {
                        n: sets.length,
                        reps: first.reps,
                      })}
                      {first.kg > 0 ? t('muscu.wk_atKg', { kg: fmt(first.kg) }) : ''}
                    </Text>
                  ) : sets.length ? (
                    <Text style={s.exSets}>{sets.map(one).join(', ')}</Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>
    );
  } else if (!program || !program.days.length) {
    sessionBlock = (
      <Card style={s.card}>
        <TexteEquilibre style={s.sessionName}>{t('muscu.td_noProgram')}</TexteEquilibre>
        <BlackButton label={t('muscu.td_create')} onPress={() => regenerate()} style={s.btn} />
      </Card>
    );
  } else if (session) {
    const actionsPlus = [];
    if (missed)
      actionsPlus.push({ text: t('muscu.planning_skip'), onPress: () => skipSession(dates[sel]) });
    if (pair && pair.to === sel) actionsPlus.push({ text: t('muscu.planning_unskip'), onPress: unmove });
    sessionBlock = (
      <Card style={s.card}>
        {plus(dayName(session), actionsPlus)}
        <Text style={[TYPE.label, compact && actionsPlus.length ? s.avecPlus : null]}>
          {isPast
            ? t('muscu.wk_missed')
            : t('muscu.wk_sessionAt', { hour: hourLabel(profile.trainHour * 60) })}
        </Text>
        <Text style={[s.sessionName, compact && actionsPlus.length ? s.avecPlus : null]}>
          {dayName(session)}
        </Text>
        <Text style={s.sessionMeta}>
          {t('muscu.wk_sessionMeta', {
            // Même durée que Programme et la journée heure par heure (durée estimée de la séance).
            min: estimateMinutes(session),
            count: session.exercises.length,
          })}
        </Text>
        {/* Commencer : sous le nom de la séance, visible sans défiler (au-dessus de la barre d'onglets) */}
        {isToday ? <BlackButton label={t('muscu.wk_start')} onPress={go} style={s.btn} /> : null}
        <View style={s.exList}>
          {lines.map(({ p, n, reps, kg, step }, i) => (
            <TouchableOpacity
              key={`${p.exId}-${i}`}
              activeOpacity={0.8}
              accessibilityRole="button"
              onPress={() => setDetail(p.exId)}
              style={[s.exRow, i > 0 && s.exSep]}
            >
              <Text style={s.exNum}>{i + 1}</Text>
              <AnimPoster anim={animFor(p.exId)} style={s.poster} />
              <View style={{ flex: 1 }}>
                <Text style={s.exName} numberOfLines={2}>
                  {exName(p.exId)}
                </Text>
                <Text style={s.exSets}>
                  {t(
                    (exerciseById(p.exId) || {}).unit === 'sec'
                      ? 'muscu.wk_setsSec'
                      : 'muscu.wk_sets',
                    { n, reps }
                  )}
                  {kg > 0 ? `${t('muscu.wk_atKg', { kg: fmt(kg) })}` : ''}
                </Text>
                {step ? <Text style={s.exStep}>{step}</Text> : null}
              </View>
            </TouchableOpacity>
          ))}
        </View>
        {missed && (todayFree || freeIdx >= 0) ? (
          <BlackButton
            label={
              todayFree
                ? t('muscu.planning_doToday')
                : t('muscu.planning_onDay', { day: t(`days.long.${freeIdx}`) })
            }
            onPress={todayFree ? doToday : () => moveTo(freeIdx)}
            style={s.btn}
          />
        ) : null}
        {missed && !compact ? (
          <TextLink
            label={t('muscu.planning_skip')}
            onPress={() => skipSession(dates[sel])}
            style={s.anyway}
          />
        ) : null}
        {pair && pair.to === sel && !compact ? (
          <TextLink label={t('muscu.planning_unskip')} onPress={unmove} style={s.anyway} />
        ) : null}
      </Card>
    );
  } else if (pair && pair.from === sel && planned[pair.to]) {
    sessionBlock = (
      <Card style={s.card}>
        <Text style={TYPE.label}>
          {t('muscu.planning_moved', { day: t(`days.long.${pair.to}`) })}
        </Text>
        <Text style={s.sessionName}>{dayName(planned[pair.to])}</Text>
        <TextLink label={t('muscu.planning_unskip')} onPress={unmove} style={s.anyway} />
      </Card>
    );
  } else if (skipped) {
    sessionBlock = (
      <Card style={s.card}>
        <Text style={TYPE.label}>{t('muscu.planning_skipped')}</Text>
        <Text style={s.sessionName}>{dayName(skipped)}</Text>
        <TextLink
          label={t('muscu.planning_unskip')}
          onPress={() => unskipSession(dates[sel])}
          style={s.anyway}
        />
      </Card>
    );
  } else {
    const entrainerQuandMeme = () => {
      start(nextDay(program, log));
      onOpenWorkout();
    };
    const peutForcer = isToday && !!program && program.days.length > 0;
    sessionBlock = (
      <Card style={s.card}>
        {plus(
          t('muscu.av_today_recovery'),
          peutForcer ? [{ text: t('muscu.av_today_trainAnyway'), onPress: entrainerQuandMeme }] : []
        )}
        <Text style={[TYPE.label, compact && peutForcer ? s.avecPlus : null]}>
          {t('muscu.av_today_recovery')}
        </Text>
        <TexteEquilibre style={[s.sessionName, compact && peutForcer ? s.avecPlus : null]}>
          {isToday ? t('muscu.av_today_restSub') : t('muscu.planning_restSub')}
        </TexteEquilibre>
        <View style={{ marginTop: 6 }}>
          <InfoLine
            first
            label={t('muscu.av_today_sleep')}
            value={hourLabel(profile.sleepHour * 60)}
          />
          <InfoLine
            label={t('muscu.planning_water')}
            value={
              waterGoal
                ? t('muscu.planning_liters', { n: fmt(waterGoal) })
                : t('muscu.av_today_waterVal')
            }
          />
          <InfoLine label={t('muscu.av_today_walk')} value={t('muscu.av_today_walkVal')} />
        </View>
        {peutForcer && !compact ? (
          <TextLink
            label={t('muscu.av_today_trainAnyway')}
            onPress={entrainerQuandMeme}
            style={s.anyway}
          />
        ) : null}
      </Card>
    );
  }

  return (
    <View>
      <View style={[s.pills, rangee]}>{pills}</View>
      <Text style={s.dayTitle}>{dayLabel}</Text>
      <Text style={s.daySub}>
        {isToday ? `${t('muscu.av_st_today')} · ` : ''}
        {/* Titre : séance manquée ou en cours = jour d'entraînement (la nutrition garde isTrainDay). */}
        {isTrainDay || missed || (isToday && active) ? t('muscu.trainDay') : t('muscu.restDay')}
      </Text>
      {avecSeance ? sessionBlock : null}
      {avecSeance && isToday && waterGoal ? (
        <Card style={[s.card, s.waterCard]}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={TYPE.label}>{t('muscu.planning_water')}</Text>
              <Text style={s.waterVal}>
                {t('muscu.planning_waterOf', {
                  n: fmt(glasses * WATER_GLASS_L, 2),
                  goal: fmt(waterGoal),
                })}
              </Text>
              <Text style={s.sessionMeta}>{t('muscu.planning_glasses', { n: glasses })}</Text>
            </View>
            <IconBtn
              name="remove"
              label={t('muscu.planning_waterLess')}
              onPress={() => changerEau(-1)}
            />
            <View style={{ width: 10 }} />
            <IconBtn
              name="add"
              dark
              label={t('muscu.planning_waterMore')}
              onPress={() => changerEau(1)}
            />
          </View>
          <View style={{ marginTop: 12 }}>
            <Bar value={glasses * WATER_GLASS_L} max={waterGoal} />
          </View>
        </Card>
      ) : null}
      {avecSeance ? <MonteeCard /> : null}
      {/* Suivi du jour (humeur, repas, énergie) : jours passés et aujourd'hui, jamais un jour à venir. */}
      {suiviDuJour}
      {avecNutrition ? (
        <>
          {avecSeance ? <View style={{ height: ESPACE.l }} /> : null}
          <NutritionPanel
            dayTraining={isTrainDay}
            isToday={isToday}
            dayLabel={dayLabel}
            sessionDay={isTrainDay ? session || done || undefined : undefined}
          />
        </>
      ) : null}
      <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
    </View>
  );
}

const s = creerStyles(() => ({
  pills: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  pill: {
    flex: 1,
    marginHorizontal: ESPACE.xs,
    paddingVertical: ESPACE.s,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
  },
  pillOn: { backgroundColor: A.black },
  pillTxt: { ...TYPO.boutonPetit, color: A.ink },
  pillIcon: { height: 18, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  restDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: A.line },
  todayMark: {
    position: 'absolute',
    bottom: 4,
    width: 16,
    height: 3,
    borderRadius: 2,
    backgroundColor: MARCHE.accent,
  },
  dayTitle: { ...TYPE.title, fontSize: 26, lineHeight: 31, marginTop: ESPACE.xl },
  daySub: { fontSize: 14, color: A.muted, marginTop: 2, marginBottom: 12 },
  card: { paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
  row: { flexDirection: 'row', alignItems: 'center' },
  sessionName: { ...TYPE.title, fontSize: 21, lineHeight: 26, marginTop: 4 },
  sessionMeta: { fontSize: 14, color: A.muted, marginTop: 2 },
  exList: { marginTop: 12 },
  exRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: ESPACE.m },
  exSep: { borderTopWidth: 1, borderTopColor: A.line },
  exNum: { width: 24, fontSize: 14, fontWeight: '700', color: MARCHE.terra, marginTop: 1 },
  poster: { marginRight: 12 },
  exName: { fontSize: 15, fontWeight: '700', color: A.ink, lineHeight: 20 },
  exSets: { fontSize: 13, color: A.muted, marginTop: 2 },
  exStep: { fontSize: 13, color: A.greenText, marginTop: 2, fontWeight: '600' },
  btn: { marginTop: ESPACE.m },
  anyway: { alignSelf: 'center', marginTop: 12 },
  waterCard: { marginTop: 12 },
  plus: { position: 'absolute', top: ESPACE.m, end: ESPACE.m, zIndex: 2 },
  avecPlus: { marginEnd: 44 },
  waterVal: { ...TYPE.title, fontSize: 21, lineHeight: 26, marginTop: 4 },
}));
