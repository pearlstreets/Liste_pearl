
import { MARCHE, RAYON, TYPO, ESPACE } from '../../ui/marche';// Volet « Ma semaine » de la section Muscu : les 7 jours comme la semaine des recettes, et pour le jour choisi
// tout ce qu'il y a à faire, dans l'ordre : la séance (exercices, séries, répétitions, charge) ou le repos, puis
// la journée heure par heure (réveil, repas en grammes, séance, coucher). Rendu dans le ScrollView de MuscuScreen.
// vue : 'semaine' (tout, comme avant), 'aujourdhui' (accueil : la carte du jour avec une seule action principale,
// la bande de progrès, la semaine compacte, les accès secondaires (entrees), l'eau, la montée et le suivi du jour,
// sans la nutrition) ou 'nutrition' (les 7 jours et la nutrition du jour).
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import AvisLecture from '../suivi/AvisLecture';
import usePersonnes from '../personnes/usePersonnes';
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
  MuscleTag,
  Bar,
  IconBtn,
  ask,
  useRangeeSens,
  Sheet,
} from './kit';
import AlerteFatigue from './progres/AlerteFatigue';
import CarteRecup from './progres/CarteRecup';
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
import { resumeAccueil, musclesSeance } from '../../../lib/menus/muscuAccueil';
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
  entrees,
  onCreateProgram,
  onOpenProgres,
}) {
  const rangee = useRangeeSens();
  // Fin de Pearl One : personne passée en lecture seule signalée une fois (même message qu'Aujourd'hui).
  const personnes = usePersonnes();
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
    discard,
    lecture,
  } = useMuscu();
  // Recalculé à minuit et au retour dans l'app (today vient du contexte).
  const { todayIdx, monday } = useMemo(() => weekBase(today), [today]);
  const [sel, setSel] = useState(todayIdx);
  // Pilules touchées (même la pilule déjà choisie) : le suivi du jour revient au jour de la pilule.
  const [appuiJour, setAppuiJour] = useState(0);
  const [detail, setDetail] = useState(null);
  // Carte du corps (récupération), ouverte depuis l'alerte de fatigue de la carte du jour.
  const [corpsOuvert, setCorpsOuvert] = useState(false);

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

  // Accueil (vue Aujourd'hui) : bande de progrès d'après le journal (séances de la semaine, régularité,
  // dernier record).
  const resume = useMemo(
    () => (compact ? resumeAccueil(log, profile.trainDays, today) : null),
    [compact, log, profile.trainDays, today]
  );
  // Liste des exercices de la carte : repliée pour aujourd'hui (la carte reste lisible d'un coup d'œil),
  // dépliée pour un autre jour (c'est ce qu'on vient voir) et hors de l'accueil.
  const [voirExos, setVoirExos] = useState(false);
  useEffect(() => {
    setVoirExos(false);
  }, [sel]);
  const listeOuverte = !compact || !isToday || voirExos;
  const jourLbl = isToday ? t('muscu.v2_today') : dayLabel;

  const basculeExos = (n) =>
    compact && isToday ? (
      <TouchableOpacity
        onPress={() => setVoirExos((v) => !v)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: voirExos }}
        style={s.toggle}
      >
        <Text style={s.toggleTxt}>
          {voirExos
            ? t('muscu.hero_hideExercises', 'Masquer les exercices')
            : t('muscu.hero_showExercises', { n, defaultValue: 'Voir les exercices ({{n}})' })}
        </Text>
        <Ionicons name={voirExos ? 'chevron-up' : 'chevron-down'} size={16} color={A.muted} />
      </TouchableOpacity>
    ) : null;

  // Autre jour affiché à l'accueil : retour direct à aujourd'hui.
  const retourAujourdhui =
    compact && !isToday ? (
      <TextLink
        label={t('muscu.hero_backToday', "Revenir à aujourd'hui")}
        onPress={() => {
          setSel(todayIdx);
          setAppuiJour((n) => n + 1);
        }}
        style={s.anyway}
      />
    ) : null;

  const etiquette = (txt, icone) => (
    <View style={s.row}>
      {icone ? <Ionicons name={icone} size={16} color={A.greenText} style={s.etiquetteIcone} /> : null}
      <Text style={[TYPE.label, s.etiquette]} numberOfLines={1}>
        {txt}
      </Text>
    </View>
  );

  const abandonner = () =>
    ask(t('muscu.wk_discard_title'), t('muscu.wk_discard_text'), [
      { text: t('muscu.wk_cancel'), style: 'cancel' },
      { text: t('muscu.wk_discard_ok'), style: 'destructive', onPress: () => discard() },
    ]);

  let sessionBlock = null;
  if (isToday && active) {
    sessionBlock = (
      <Card style={[s.card, compact && s.hero]}>
        {etiquette(t('muscu.av_today_inProgress'), 'time-outline')}
        <Text style={[s.sessionName, compact && s.heroName]}>{dayName(active)}</Text>
        <BlackButton
          label={t('muscu.av_today_resume')}
          icon="play"
          onPress={onOpenWorkout}
          style={s.btnHero}
        />
        {/* Abandonner sans rouvrir la séance : confirmé, les séries notées ne sont pas enregistrées. */}
        {!lecture ? (
          <BlackButton
            white
            label={t('muscu.wk_discard_ok')}
            onPress={abandonner}
            style={[s.btn, s.btnSecond]}
          />
        ) : null}
      </Card>
    );
  } else if (done) {
    sessionBlock = (
      <Card style={[s.card, compact && s.hero]}>
        {etiquette(
          compact ? `${jourLbl} · ${t('muscu.wk_done')}` : t('muscu.wk_done'),
          'checkmark-circle'
        )}
        <Text style={[s.sessionName, compact && s.heroName]}>{dayName(done)}</Text>
        {basculeExos(done.exercises.length)}
        {listeOuverte ? (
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
        ) : null}
        {retourAujourdhui}
      </Card>
    );
  } else if (!program || !program.days.length) {
    // Pas de programme : les trois questions du démarrage (objectif, lieu, séances par semaine) le créent.
    sessionBlock = (
      <Card style={[s.card, compact && s.hero]}>
        <TexteEquilibre style={[s.sessionName, compact && s.heroName]}>
          {t('muscu.td_noProgram')}
        </TexteEquilibre>
        <TexteEquilibre style={s.heroSub}>
          {t('muscu.hero_noProgramSub', 'Trois questions et votre programme est prêt.')}
        </TexteEquilibre>
        <BlackButton
          label={t('muscu.td_create')}
          onPress={() => (onCreateProgram ? onCreateProgram() : regenerate())}
          style={s.btnHero}
        />
      </Card>
    );
  } else if (session) {
    const muscles = musclesSeance(session, exerciseById);
    const quand = isPast
      ? t('muscu.wk_missed')
      : t('muscu.wk_sessionAt', { hour: hourLabel(profile.trainHour * 60) });
    sessionBlock = (
      <Card style={[s.card, compact && s.hero]}>
        {etiquette(compact ? `${jourLbl} · ${quand}` : quand, isPast ? 'alert-circle-outline' : 'barbell-outline')}
        <Text style={[s.sessionName, compact && s.heroName]}>{dayName(session)}</Text>
        <Text style={s.sessionMeta}>
          {t('muscu.wk_sessionMeta', {
            // Même durée que Programme et la journée heure par heure (durée estimée de la séance).
            min: estimateMinutes(session),
            count: session.exercises.length,
          })}
        </Text>
        {compact && muscles.length ? (
          <View style={s.tags}>
            {muscles.map((m) => (
              <MuscleTag key={m} muscle={m} label={muscleName(m)} small />
            ))}
          </View>
        ) : null}
        {/* Muscles de la séance encore fatigués : une ligne, touchée = carte du corps. Rien si tout est récupéré. */}
        {isToday ? (
          <AlerteFatigue
            plan={session}
            compact
            onPress={() => setCorpsOuvert(true)}
            style={s.alerteFatigue}
          />
        ) : null}
        {/* Commencer : sous le nom de la séance, visible sans défiler (au-dessus de la barre d'onglets) */}
        {isToday ? (
          <BlackButton label={t('muscu.wk_start')} icon="play" onPress={go} style={s.btnHero} />
        ) : null}
        {basculeExos(lines.length)}
        {listeOuverte ? (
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
        ) : null}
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
        {/* Actions rares, visibles seulement quand elles servent (plus de menu ⋯ caché). */}
        {missed ? (
          <TextLink
            label={t('muscu.planning_skip')}
            onPress={() => skipSession(dates[sel])}
            style={s.anyway}
          />
        ) : null}
        {pair && pair.to === sel ? (
          <TextLink label={t('muscu.planning_unskip')} onPress={unmove} style={s.anyway} />
        ) : null}
        {retourAujourdhui}
      </Card>
    );
  } else if (pair && pair.from === sel && planned[pair.to]) {
    sessionBlock = (
      <Card style={[s.card, compact && s.hero]}>
        {etiquette(t('muscu.planning_moved', { day: t(`days.long.${pair.to}`) }), 'swap-horizontal')}
        <Text style={[s.sessionName, compact && s.heroName]}>{dayName(planned[pair.to])}</Text>
        <TextLink label={t('muscu.planning_unskip')} onPress={unmove} style={s.anyway} />
        {retourAujourdhui}
      </Card>
    );
  } else if (skipped) {
    sessionBlock = (
      <Card style={[s.card, compact && s.hero]}>
        {etiquette(t('muscu.planning_skipped'))}
        <Text style={[s.sessionName, compact && s.heroName]}>{dayName(skipped)}</Text>
        <TextLink
          label={t('muscu.planning_unskip')}
          onPress={() => unskipSession(dates[sel])}
          style={s.anyway}
        />
        {retourAujourdhui}
      </Card>
    );
  } else {
    const entrainerQuandMeme = () => {
      start(nextDay(program, log));
      onOpenWorkout();
    };
    const peutForcer = isToday && !!program && program.days.length > 0;
    // Trois conseils de récupération, en tuiles compactes : coucher, eau, marche.
    const conseils = [
      { icone: 'moon-outline', valeur: hourLabel(profile.sleepHour * 60), lbl: t('muscu.av_st_k_dodo') },
      {
        icone: 'water-outline',
        valeur: waterGoal ? t('muscu.planning_liters', { n: fmt(waterGoal) }) : t('muscu.av_today_waterVal'),
        lbl: t('muscu.planning_water'),
      },
      { icone: 'walk-outline', valeur: t('muscu.av_today_walkVal'), lbl: t('muscu.hero_walk', 'Marche') },
    ];
    sessionBlock = (
      <Card style={[s.card, compact && s.hero]}>
        {etiquette(compact ? jourLbl : t('muscu.av_today_recovery'), 'leaf-outline')}
        <Text style={[s.sessionName, compact && s.heroName]}>{t('muscu.av_today_restDay')}</Text>
        <TexteEquilibre style={s.heroSub}>
          {isToday ? t('muscu.av_today_restSub') : t('muscu.planning_restSub')}
        </TexteEquilibre>
        <View style={[s.tips, rangee]}>
          {conseils.map((c) => (
            <View
              key={c.icone}
              style={s.tip}
              accessible
              accessibilityLabel={`${c.lbl}, ${c.valeur}`}
            >
              <Ionicons name={c.icone} size={18} color={A.greenText} />
              <Text style={s.tipVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {c.valeur}
              </Text>
              <Text style={s.tipLbl} numberOfLines={1}>
                {c.lbl}
              </Text>
            </View>
          ))}
        </View>
        {peutForcer ? (
          <BlackButton
            white
            label={t('muscu.av_today_trainAnyway')}
            onPress={entrainerQuandMeme}
            style={[s.btnHero, s.btnSecond]}
          />
        ) : null}
        {retourAujourdhui}
      </Card>
    );
  }

  // Bande de progrès (accueil) : touchée, elle ouvre le volet Progrès.
  let bande = null;
  if (compact && resume && hasProgram) {
    const rec = resume.record;
    const tuiles = [
      {
        cle: 'semaine',
        icone: 'calendar-outline',
        valeur: `${resume.seances}/${resume.objectif}`,
        lbl: t('muscu.pr_thisWeek'),
      },
    ];
    if (resume.semaines > 0)
      tuiles.push({
        cle: 'regularite',
        icone: 'flame-outline',
        valeur: `${resume.semaines} ${t('muscu.av_st_weeksUnit', { count: resume.semaines })}`,
        lbl: t('muscu.av_st_regularity'),
      });
    if (rec)
      tuiles.push({
        cle: 'record',
        icone: 'trophy-outline',
        valeur:
          rec.kg > 0
            ? `${t('muscu.kg', { n: fmt(rec.kg) })} ${t('muscu.av_st_times', { n: rec.reps })}`
            : t('muscu.av_st_times', { n: rec.reps }),
        lbl: exName(rec.exId),
      });
    const Conteneur = onOpenProgres ? TouchableOpacity : View;
    bande = (
      <Conteneur
        onPress={onOpenProgres}
        activeOpacity={0.8}
        accessibilityRole={onOpenProgres ? 'button' : undefined}
        accessibilityLabel={tuiles.map((x) => `${x.lbl} ${x.valeur}`).join(', ')}
        style={[s.bande, rangee]}
      >
        {tuiles.map((x, i) => (
          <View key={x.cle} style={[s.tuile, i > 0 && s.tuileSep]}>
            <View style={s.row}>
              <Ionicons name={x.icone} size={14} color={A.greenText} />
              <Text style={s.tuileLbl} numberOfLines={1}>
                {x.lbl}
              </Text>
            </View>
            <Text style={s.tuileVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {x.valeur}
            </Text>
          </View>
        ))}
      </Conteneur>
    );
  }

  const eauCarte =
    avecSeance && isToday && waterGoal ? (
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
    ) : null;

  // Accueil : la carte du jour d'abord (une seule action principale), puis la bande de progrès, la semaine
  // compacte (toucher un jour l'affiche dans la carte), les accès secondaires, l'eau, la montée et le suivi.
  if (compact) {
    return (
      <View>
        <AvisLecture p={personnes} />
        {sessionBlock}
        {bande}
        <Text style={s.sectionLbl}>{t('muscu.v2_yourWeek')}</Text>
        <View style={[s.pills, rangee]}>{pills}</View>
        {entrees || null}
        {eauCarte}
        <MonteeCard />
        {/* Suivi du jour (humeur, repas, énergie) : jours passés et aujourd'hui, jamais un jour à venir. */}
        {suiviDuJour}
        <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
        <Sheet
          visible={corpsOuvert}
          onClose={() => setCorpsOuvert(false)}
          title={t('muscu.av_st_recovery')}
        >
          {corpsOuvert ? <CarteRecup sansTitre /> : null}
        </Sheet>
      </View>
    );
  }

  return (
    <View>
      <AvisLecture p={personnes} />
      <View style={[s.pills, rangee]}>{pills}</View>
      <Text style={s.dayTitle}>{dayLabel}</Text>
      <Text style={s.daySub}>
        {isToday ? `${t('muscu.av_st_today')} · ` : ''}
        {/* Titre : séance manquée ou en cours = jour d'entraînement (la nutrition garde isTrainDay). */}
        {isTrainDay || missed || (isToday && active) ? t('muscu.trainDay') : t('muscu.restDay')}
      </Text>
      {avecSeance ? sessionBlock : null}
      {eauCarte}
      {avecSeance ? <MonteeCard /> : null}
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
      <Sheet
        visible={corpsOuvert}
        onClose={() => setCorpsOuvert(false)}
        title={t('muscu.av_st_recovery')}
      >
        {corpsOuvert ? <CarteRecup sansTitre /> : null}
      </Sheet>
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
  pillIcon: { height: 18, marginTop: 2, alignItems: 'center', justifyContent: 'center' },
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
  hero: { paddingVertical: ESPACE.xl },
  row: { flexDirection: 'row', alignItems: 'center' },
  etiquette: { flexShrink: 1 },
  etiquetteIcone: { marginRight: 6 },
  sessionName: { ...TYPE.title, fontSize: 21, lineHeight: 26, marginTop: 4 },
  heroName: { fontSize: 26, lineHeight: 31, letterSpacing: -0.6, marginTop: ESPACE.s },
  heroSub: { ...TYPE.small, marginTop: ESPACE.xs },
  sessionMeta: { fontSize: 14, color: A.muted, marginTop: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', marginTop: ESPACE.m, marginBottom: -6 },
  exList: { marginTop: ESPACE.s },
  exRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: ESPACE.m },
  exSep: { borderTopWidth: 1, borderTopColor: A.line },
  exNum: { width: 24, fontSize: 14, fontWeight: '700', color: MARCHE.terra, marginTop: 1 },
  poster: { marginRight: 12 },
  exName: { fontSize: 15, fontWeight: '700', color: A.ink, lineHeight: 20 },
  exSets: { fontSize: 13, color: A.muted, marginTop: 2 },
  exStep: { fontSize: 13, color: A.greenText, marginTop: 2, fontWeight: '600' },
  btn: { marginTop: ESPACE.m },
  btnHero: { marginTop: ESPACE.l },
  alerteFatigue: { marginTop: ESPACE.m, paddingVertical: ESPACE.s },
  btnSecond: { borderWidth: 1, borderColor: A.line },
  anyway: { alignSelf: 'center', marginTop: 12 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginTop: ESPACE.s,
  },
  toggleTxt: { fontSize: 14, fontWeight: '600', color: A.muted, marginRight: 4 },
  tips: { flexDirection: 'row', marginTop: ESPACE.m, gap: ESPACE.s },
  tip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: ESPACE.m,
    paddingHorizontal: ESPACE.xs,
    borderRadius: RAYON.petit,
    backgroundColor: MARCHE.terraSoft,
  },
  tipVal: { ...TYPE.title, fontSize: 16, marginTop: 4 },
  tipLbl: { ...TYPE.label, marginTop: 1 },
  bande: {
    flexDirection: 'row',
    marginTop: ESPACE.m,
    paddingVertical: ESPACE.m,
    borderRadius: RAYON.carte,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: A.line,
  },
  tuile: { flex: 1, minWidth: 0, paddingHorizontal: ESPACE.m },
  tuileSep: { borderLeftWidth: 1, borderLeftColor: A.line },
  tuileLbl: { ...TYPE.label, fontSize: 12, marginLeft: 4, flexShrink: 1 },
  tuileVal: { ...TYPE.title, fontSize: 17, marginTop: 4 },
  sectionLbl: { ...TYPE.label, marginTop: ESPACE.xl, marginBottom: ESPACE.s, marginLeft: ESPACE.xs },
  waterCard: { marginTop: 12 },
  waterVal: { ...TYPE.title, fontSize: 21, lineHeight: 26, marginTop: 4 },
}));
