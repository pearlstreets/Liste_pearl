// Volet « Ma semaine » de la section Muscu : les 7 jours comme la semaine des recettes, et pour le jour choisi
// tout ce qu'il y a à faire, dans l'ordre : la séance (exercices, séries, répétitions, charge) ou le repos, puis
// la journée heure par heure (réveil, repas en grammes, séance, coucher). Rendu dans le ScrollView de MuscuScreen.
// vue : 'semaine' (tout, comme avant), 'aujourdhui' (accueil, dans l'ordre : héros sombre du jour avec une seule
// action principale, ruban d'élan, CETTE SEMAINE, MÉDAILLES, RACCOURCIS (entrees), SUIVI DU JOUR (eau et suivi),
// MA PROGRESSION (montée), entrée en cascade une fois par jour) ou 'nutrition' (les 7 jours et la nutrition du jour).
import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, View, Text, TouchableOpacity } from 'react-native';
import { MARCHE, RAYON, TYPO, ESPACE, TAILLES } from '../../ui/marche';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import AvisLecture from '../suivi/AvisLecture';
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
  MAX_FONT,
} from './kit';
import AlerteFatigue from './progres/AlerteFatigue';
import CarteRecup from './progres/CarteRecup';
import {
  nextDay,
  suggestSets,
  sessionOpts,
  dateKey,
  estimateMinutes,
  trainingStats,
} from '../../../lib/menus/muscuTraining';
import { carteRepriseMuscu } from '../../../lib/menus/reprise';
import CarteReprise from '../CarteReprise';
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
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import ShareLink from '../ShareLink';
import { progressShareText } from '../../../lib/menus/partage';
import { leger } from '../../../lib/natif/haptique';
import { serieEnDanger, totalSeries } from '../../../lib/menus/muscuSerie';
import CarteSemaine from './CarteSemaine';
import SectionAccueil from './SectionAccueil';
import useMouvementReduit, {
  useCompteur,
  usePulsation,
  rebondir,
  useJouerUneFois,
} from './useMouvementReduit';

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

/** Vibration légère sans jamais bloquer l'action (module absent, réglage coupé). */
const tapoter = () => {
  try {
    leger();
  } catch {}
};

// Héros sombre : texte blanc, texte secondaire blanc doux, étiquette d'une séance manquée en orange doux.
const BLANC = '#FFFFFF';
const BLANC_DOUX = 'rgba(255,255,255,0.72)';
const ORANGE_DOUX = '#FFB86B';
const NUM = { fontVariant: ['tabular-nums'] };

/**
 * Apparition (native driver) de 0 (ou depart) vers 1, jouée seulement quand jouer devient vrai (décision prise
 * par useJouerUneFois avant l'affichage) ; sinon la valeur reste à 1, aucun état intermédiaire.
 */
function useApparition(jouer, { delai = 0, duree = 320, depart = 0, ressort = false } = {}) {
  const v = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    if (!jouer) return undefined;
    v.setValue(depart);
    const anim = ressort
      ? Animated.spring(v, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true })
      : Animated.timing(v, {
          toValue: 1,
          duration: duree,
          delay: delai,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        });
    anim.start();
    return () => {
      anim.stop();
      v.setValue(1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jouer]);
  return v;
}

/** Bloc de l'accueil qui entre en cascade : opacité 0 vers 1, translateY 12 vers 0, 320 ms, 40 ms par rang. */
function Entree({ index, jouer, children }) {
  const v = useApparition(jouer, { delai: index * 40, duree: 320 });
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Jour de la semaine de l'accueil : rond verrouillé de 34 px. Fait = plein vert et coche blanche ; aujourd'hui =
 * anneau encre de 3 px (haltère si séance, sinon point) ; prévu = rond vert fluo plein et haltère encre ; manqué =
 * contour en pointillés ; repos = rond gris ; choisi = rond plein encre, icône vert fluo. Séance du jour commencée
 * mais pas finie = sablier (16/12), finie = coche.
 */
const DayDisque = memo(function DayDisque({ label, selected, today, state, onPress, a11y, anime, enCours }) {
  const point = usePulsation(anime && today && !selected && state !== 'done' && !enCours, {
    bas: 1,
    haut: 0.4,
    periode: 1400,
  });
  const fait = state === 'done';
  const clair = A.card;
  const rond = selected
    ? [s.dSel, today && s.dJour]
    : fait
      ? [s.dFait, today && s.dJourFait]
      : today
        ? s.dJour
        : state === 'train'
          ? s.dPrevu
          : state === 'missed'
            ? s.dManque
            : s.dRepos;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={s.jour}
    >
      <Text
        style={[s.jourTxt, (selected || today) && s.jourTxtOn]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={MAX_FONT}
      >
        {label}
      </Text>
      <View style={[s.disque, rond]}>
        {fait ? (
          <Ionicons name="checkmark" size={20} color={selected ? MARCHE.accent : '#FFFFFF'} />
        ) : enCours ? (
          <Ionicons name="hourglass-outline" size={17} color={selected ? MARCHE.accent : A.ink} />
        ) : state === 'train' ? (
          <Ionicons
            name="barbell-outline"
            size={16}
            color={selected ? MARCHE.accent : MARCHE.surAccent}
          />
        ) : today ? (
          <Animated.View
            style={[s.pointJour, selected && { backgroundColor: clair }, { opacity: point }]}
          />
        ) : null}
      </View>
    </TouchableOpacity>
  );
});

/** Compteur du héros : chiffre compté de 0 à valeur (une fois par jour si cle) et son unité. */
const Compteur = memo(function Compteur({ valeur, lbl, cle, delai, reduit }) {
  const n = useCompteur(valeur, { cle, duree: 700, delai, reduit });
  return (
    <View style={s.compteur} accessible accessibilityLabel={`${valeur} ${lbl}`}>
      <Text style={[s.compteurVal, NUM]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {n}
      </Text>
      <Text style={s.compteurLbl} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {lbl}
      </Text>
    </View>
  );
});

/** Pastilles de muscles qui montent en place en cascade, une fois par jour et par jour affiché (cle). */
function TagsCascade({ cle, reduit, children }) {
  const jouer = useJouerUneFois(cle, reduit);
  return (
    <View style={s.tags}>
      {React.Children.map(children, (c, i) => (
        <TagCascade index={i} jouer={jouer}>
          {c}
        </TagCascade>
      ))}
    </View>
  );
}

/** Pastille de muscle qui monte en place (translateY 8 vers 0 et opacité), décalée de 60 ms par rang. */
const TagCascade = memo(function TagCascade({ index, jouer, children }) {
  const v = useApparition(jouer, { delai: index * 60, duree: 280 });
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
});

/** Bouton principal du héros : pleine largeur, 56 de haut, vert fluo ; pulse doucement (1 vers 1,02) si anime. */
function BoutonHeros({ actif, label, icon = 'play', onPress }) {
  const echelle = usePulsation(actif, { haut: 1.02, periode: 1600 });
  const rangee = useRangeeSens();
  return (
    <Animated.View style={[s.hBoutonBloc, { transform: [{ scale: echelle }] }]}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          tapoter();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[s.hBouton, rangee]}
      >
        {icon ? <Ionicons name={icon} size={20} color={MARCHE.surAccent} /> : null}
        <Text
          style={s.hBoutonTxt}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={MAX_FONT}
        >
          {label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

/** Lien blanc du héros (souligné ou doux au besoin, chevron facultatif). */
function LienHeros({ label, onPress, souligne, doux, chevron, expanded }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
      style={s.hLien}
    >
      <Text
        style={[s.hLienTxt, doux && { color: BLANC_DOUX }, souligne && s.souligne]}
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_FONT}
      >
        {label}
      </Text>
      {chevron ? <Ionicons name={chevron} size={16} color={doux ? BLANC_DOUX : BLANC} /> : null}
    </TouchableOpacity>
  );
}

/** Coche de la séance faite : arrive en ressort (une fois par jour), puis « Séance faite, bravo ». */
function CocheFaite({ label, cle, reduit }) {
  const jouer = useJouerUneFois(cle, reduit);
  const v = useApparition(jouer, { depart: 0.4, ressort: true });
  return (
    <View style={[s.row, s.faite]}>
      <Animated.View style={{ transform: [{ scale: v }] }}>
        <Ionicons name="checkmark-circle" size={26} color={MARCHE.accent} />
      </Animated.View>
      <Text style={s.faiteTxt} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
        {label}
      </Text>
    </View>
  );
}

export default function WeekPanel({
  // Résultat de usePersonnes() déjà calculé par MuscuScreen (pas de seconde lecture).
  personnes: personnesProp,
  onOpenWorkout,
  onScrollTop,
  vue = 'semaine',
  suiviJour,
  renderSuivi,
  entrees,
  onCreateProgram,
  onOpenProgres,
  focused,
  lienSuivi = null,
}) {
  const rangee = useRangeeSens();
  // Accueil vivant : animations coupées si « réduire les animations » est actif, boucles arrêtées hors focus.
  // Réglage pas encore lu (null) : rien ne s'anime ; les enfants reçoivent « réduit » tant qu'il n'est pas faux.
  const reduit = useMouvementReduit();
  const pret = reduit !== null;
  const anime = pret && !reduit && focused !== false;
  const reduitEnfants = reduit !== false;
  // Fin de Pearl One : personne passée en lecture seule signalée une fois (même message qu'Aujourd'hui).
  const personnes = personnesProp;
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
    plan,
    patchProfile,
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
    const cles = [];
    for (let i = 0; i < 7; i++) cles.push(dateKey(monday + i * DAY_MS));
    for (const x of Array.isArray(log) ? log : []) {
      const i = cles.indexOf(x.date);
      if (i >= 0) out[i] = x;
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
      const sets = suggestSets(log, p, snap, profile, sessionOpts(session));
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
  // Verre ajouté : le dernier verre plein arrive en ressort et le téléphone vibre légèrement.
  const verreEchelle = useRef(new Animated.Value(1)).current;
  // Largeur de la rangée de verres (lignes égales) et plus grande hauteur du héros vue (page stable).
  const [largeurVerres, setLargeurVerres] = useState(0);
  const [hautHeros, setHautHeros] = useState(0);
  const changerEau = (delta) => {
    if (delta < 0 && glasses <= 0) return;
    addWaterGlass(delta);
    if (suiviJour && typeof suiviJour.ajouterEau === 'function') suiviJour.ajouterEau(delta, glasses);
    if (delta > 0 && compact) {
      tapoter();
      if (reduit === false) rebondir(verreEchelle, 1.25);
    }
  };

  const Pilule = compact ? DayDisque : DayPill;
  const pills = Array.from({ length: 7 }, (_, i) => (
    <Pilule
      key={i}
      anime={anime}
      label={t(`days.short.${i}`)}
      a11y={t(`days.long.${i}`)}
      selected={i === sel}
      today={i === todayIdx}
      enCours={i === todayIdx && !!active && !doneByDay[i]}
      state={
        doneByDay[i]
          ? 'done'
          : compact && i < todayIdx && planned[i]
            ? 'missed'
            : trainAt(i)
              ? 'train'
              : 'rest'
      }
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
    ? React.cloneElement(suiviRendu, {
        appui: appuiJour,
        ...(compact ? { style: s.suiviAccueil, titreStyle: s.suiviAccueilTitre } : null),
      })
    : suiviRendu;

  // Accueil (vue Aujourd'hui) : bande de progrès d'après le journal (séances de la semaine, régularité,
  // dernier record).
  const resume = useMemo(
    () => (compact ? resumeAccueil(log, profile.trainDays, today) : null),
    [compact, log, profile.trainDays, today]
  );
  // Reprise après une absence (lib/menus/reprise.js) : carte « Bon retour » montrée une fois en haut de
  // l'accueil, avec ce qui est gardé (série d'affilée, sinon record).
  const repriseCalc = useMemo(
    () =>
      compact && !lecture
        ? carteRepriseMuscu(log, today, profile.reprise, { trainDays: profile.trainDays })
        : null,
    [compact, lecture, log, today, profile.reprise, profile.trainDays]
  );
  // Montrée une seule fois : notée vue dès l'affichage (elle reste à l'écran tant que l'accueil est ouvert),
  // fermée par « C'est parti » ou « Garder mes charges ».
  const [reprise, setReprise] = useState(null);
  useEffect(() => {
    if (!repriseCalc) return;
    setReprise(repriseCalc);
    patchProfile({ reprise: { cle: repriseCalc.cle, vu: true, garder: false } });
  }, [repriseCalc, patchProfile]);
  const carteReprise = useMemo(() => {
    if (!reprise) return null;
    const st = trainingStats(log, profile.trainDays, today);
    const count = reprise.jours;
    const pct = Math.round(reprise.pct * 100);
    const texte = reprise.volumeDepart
      ? t('muscu.reprise_texte_depart', { count, pct })
      : pct > 0
        ? t('muscu.reprise_texte', { count, pct })
        : t('muscu.reprise_texte_series', { count });
    const garde =
      st.streakWeeks > 0
        ? t('muscu.reprise_garde_serie', { count: st.streakWeeks })
        : st.recordWeeks > 0
          ? t('muscu.reprise_garde_record', { count: st.recordWeeks })
          : '';
    const choisir = (garder) => {
      setReprise(null);
      patchProfile({ reprise: { cle: reprise.cle, vu: true, garder } });
    };
    return (
      <CarteReprise
        titre={t('muscu.reprise_titre')}
        texte={texte}
        garde={garde}
        principal={t('muscu.reprise_go')}
        onPrincipal={() => choisir(false)}
        secondaire={pct > 0 || reprise.moinsUneSerie ? t('muscu.reprise_garder') : null}
        onSecondaire={() => choisir(true)}
      />
    );
  }, [reprise, log, profile.trainDays, today, t, patchProfile]);
  // Liste des exercices de la carte : repliée pour aujourd'hui (la carte reste lisible d'un coup d'œil),
  // dépliée pour un autre jour (c'est ce qu'on vient voir) et hors de l'accueil.
  const [voirExos, setVoirExos] = useState(false);
  useEffect(() => {
    setVoirExos(false);
  }, [sel]);
  const listeOuverte = !compact || !isToday || voirExos;
  const jourLbl = isToday ? t('muscu.v2_today') : dayLabel;
  // Accueil : entrée en cascade des blocs, une fois par jour (décidée après la lecture du réglage).
  const entree = useJouerUneFois(`${today}:entree`, reduit, compact);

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

  // Exercices de la séance faite : « 3 séries de 10 répétitions à 20 kg » ou chaque série faite.
  const listeFaite = done ? (
    <View style={s.exList}>
      {done.exercises.map((x, i) => {
        const sets = x.sets.filter((st) => st.done);
        const first = sets[0] || {};
        const sec = (exerciseById(x.exId) || {}).unit === 'sec';
        // Séries toutes pareilles : « 3 séries de 10 répétitions à 20 kg » ; sinon chaque série faite.
        const same = sets.every((st) => st.reps === first.reps && (st.kg || 0) === (first.kg || 0));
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
  ) : null;

  // Exercices de la séance prévue : séries, répétitions, charge et étape suivante.
  const listePrevue = session ? (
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
                (exerciseById(p.exId) || {}).unit === 'sec' ? 'muscu.wk_setsSec' : 'muscu.wk_sets',
                { n, reps }
              )}
              {kg > 0 ? `${t('muscu.wk_atKg', { kg: fmt(kg) })}` : ''}
            </Text>
            {step ? <Text style={s.exStep}>{step}</Text> : null}
          </View>
        </TouchableOpacity>
      ))}
    </View>
  ) : null;

  const entrainerQuandMeme = () => {
    start(nextDay(program, log));
    onOpenWorkout();
  };
  const peutForcer = isToday && !!program && program.days.length > 0;
  // Trois conseils de récupération : coucher, eau, marche.
  const conseils = [
    {
      icone: 'moon-outline',
      valeur: hourLabel(profile.sleepHour * 60),
      lbl: t('muscu.av_st_k_dodo'),
    },
    {
      icone: 'water-outline',
      valeur: waterGoal
        ? t('muscu.planning_liters', { n: fmt(waterGoal) })
        : t('muscu.av_today_waterVal'),
      lbl: t('muscu.planning_water'),
    },
    {
      icone: 'walk-outline',
      valeur: t('muscu.av_today_walkVal'),
      lbl: t('muscu.hero_walk', 'Marche'),
    },
  ];
  const creerProgramme = () => (onCreateProgram ? onCreateProgram() : regenerate());

  // Hors accueil (vues Semaine et Nutrition) : carte du jour classique.
  let sessionBlock = null;
  if (compact) {
    sessionBlock = null;
  } else if (isToday && active) {
    sessionBlock = (
      <Card style={s.card}>
        {etiquette(t('muscu.av_today_inProgress'), 'time-outline')}
        <Text style={s.sessionName}>{dayName(active)}</Text>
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
      <Card style={s.card}>
        {etiquette(t('muscu.wk_done'), 'checkmark-circle')}
        <Text style={s.sessionName}>{dayName(done)}</Text>
        {listeFaite}
      </Card>
    );
  } else if (!hasProgram) {
    // Pas de programme : les trois questions du démarrage (objectif, lieu, séances par semaine) le créent.
    sessionBlock = (
      <Card style={s.card}>
        <TexteEquilibre style={s.sessionName}>{t('muscu.td_noProgram')}</TexteEquilibre>
        <TexteEquilibre style={s.heroSub}>
          {t('muscu.hero_noProgramSub', 'Trois questions et votre programme est prêt.')}
        </TexteEquilibre>
        <BlackButton label={t('muscu.td_create')} onPress={creerProgramme} style={s.btnHero} />
      </Card>
    );
  } else if (session) {
    const quand = isPast
      ? t('muscu.wk_missed')
      : t('muscu.wk_sessionAt', { hour: hourLabel(profile.trainHour * 60) });
    sessionBlock = (
      <Card style={s.card}>
        {etiquette(quand, isPast ? 'alert-circle-outline' : 'barbell-outline')}
        <Text style={s.sessionName}>{dayName(session)}</Text>
        <Text style={s.sessionMeta}>
          {t('muscu.wk_sessionMeta', {
            // Même durée que Programme et la journée heure par heure (durée estimée de la séance).
            min: estimateMinutes(session),
            count: session.exercises.length,
          })}
        </Text>
        {/* Muscles de la séance encore fatigués : une ligne, touchée = carte du corps. Rien si tout est récupéré. */}
        {isToday ? (
          <AlerteFatigue
            plan={session}
            compact
            onPress={() => setCorpsOuvert(true)}
            style={s.alerteFatigue}
          />
        ) : null}
        {isToday ? (
          <BlackButton label={t('muscu.wk_start')} icon="play" onPress={go} style={s.btnHero} />
        ) : null}
        {listePrevue}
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
      </Card>
    );
  } else if (pair && pair.from === sel && planned[pair.to]) {
    sessionBlock = (
      <Card style={s.card}>
        {etiquette(t('muscu.planning_moved', { day: t(`days.long.${pair.to}`) }), 'swap-horizontal')}
        <Text style={s.sessionName}>{dayName(planned[pair.to])}</Text>
        <TextLink label={t('muscu.planning_unskip')} onPress={unmove} style={s.anyway} />
      </Card>
    );
  } else if (skipped) {
    sessionBlock = (
      <Card style={s.card}>
        {etiquette(t('muscu.planning_skipped'))}
        <Text style={s.sessionName}>{dayName(skipped)}</Text>
        <TextLink
          label={t('muscu.planning_unskip')}
          onPress={() => unskipSession(dates[sel])}
          style={s.anyway}
        />
      </Card>
    );
  } else {
    sessionBlock = (
      <Card style={s.card}>
        {etiquette(t('muscu.av_today_recovery'), 'leaf-outline')}
        <Text style={s.sessionName}>{t('muscu.av_today_restDay')}</Text>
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
      </Card>
    );
  }

  // Accueil vivant (avec un programme) : ruban d'élan et médailles. Série en danger : aujourd'hui est le
  // dernier jour prévu de la semaine, rien de fait ni en cours.
  const vitrineSerie = compact && !!resume && hasProgram;
  let aujourdHuiDernierJourPrevu = trainAt(todayIdx);
  for (let i = todayIdx + 1; i < 7 && aujourdHuiDernierJourPrevu; i++)
    if (trainAt(i)) aujourdHuiDernierJourPrevu = false;
  const danger =
    vitrineSerie &&
    serieEnDanger({
      semaines: resume.semaines,
      seances: resume.seances,
      aujourdHuiDernierJourPrevu,
      faite: !!doneByDay[todayIdx],
      active: !!active,
    });
  const messagePartage =
    resume && resume.semaines >= 1
      ? progressShareText({
          message: t('muscu.serie_partage_msg', { count: resume.semaines }),
          signature: t('share.signature'),
        })
      : null;

  // Eau du jour : verres de 25 cl (bleus, tous vert fluo à l'objectif), au plus 16 verres puis une barre.
  const objectifVerres = waterGoal ? Math.max(1, Math.ceil(waterGoal / WATER_GLASS_L - 1e-9)) : 0;
  const eauAtteinte = objectifVerres > 0 && glasses >= objectifVerres;
  const nbVerres = Math.max(objectifVerres, glasses);
  const bleu = SOMBRE ? '#3E8FB5' : '#7DC4E8';
  // Verres en lignes égales : autant de lignes que nécessaire, verres répartis au plus juste (13 = 7 + 6).
  const verresMax = largeurVerres > 0 ? Math.max(1, Math.floor((largeurVerres + 8) / 28)) : 0;
  const verresParLigne =
    verresMax > 0 && nbVerres > 0 ? Math.ceil(nbVerres / Math.ceil(nbVerres / verresMax)) : 0;
  // Chiffre de l'eau en grand à taille fixe, le reste de la phrase plus petit (plus de saut de taille).
  const MARQUE_EAU = '@@N@@';
  const eauParts = t('muscu.planning_waterOf', { n: MARQUE_EAU, goal: fmt(waterGoal) }).split(
    MARQUE_EAU
  );
  const eauCarte =
    avecSeance && isToday && waterGoal ? (
      <Card style={[s.card, compact ? s.eauAccueil : s.waterCard]}>
        <View style={[s.row, rangee]}>
          <View style={{ flex: 1 }}>
            <Text style={s.eauTitre} maxFontSizeMultiplier={MAX_FONT}>
              {t('muscu.planning_water')}
            </Text>
            <Text style={[s.eauVal, NUM]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
              {eauParts[0] ? <Text style={s.eauReste}>{eauParts[0]}</Text> : null}
              {fmt(glasses * WATER_GLASS_L, 2)}
              {eauParts[1] ? <Text style={s.eauReste}>{eauParts[1]}</Text> : null}
            </Text>
          </View>
          <View
            style={glasses <= 0 ? s.inactif : null}
            pointerEvents={glasses <= 0 ? 'none' : 'auto'}
          >
            <IconBtn
              name="remove"
              size={44}
              label={t('muscu.planning_waterLess')}
              onPress={() => changerEau(-1)}
            />
          </View>
          <View style={{ width: 10 }} />
          <IconBtn
            name="add"
            size={44}
            dark
            label={t('muscu.planning_waterMore')}
            onPress={() => changerEau(1)}
          />
        </View>
        {nbVerres <= 16 ? (
          <View onLayout={(e) => setLargeurVerres(Math.round(e.nativeEvent.layout.width))}>
            <View
              style={[
                s.verres,
                rangee,
                verresParLigne > 0 && {
                  width: verresParLigne * 26 - 6,
                  alignSelf: rangee ? 'flex-end' : 'flex-start',
                },
              ]}
            >
              {Array.from({ length: nbVerres }, (_, i) => {
                const plein = i < glasses;
                const verre = (
                  <View
                    style={[
                      s.verre,
                      plein
                        ? {
                            backgroundColor: eauAtteinte ? MARCHE.accent : bleu,
                            borderColor: 'transparent',
                          }
                        : null,
                    ]}
                  />
                );
                return i === glasses - 1 ? (
                  <Animated.View key={i} style={{ transform: [{ scale: verreEchelle }] }}>
                    {verre}
                  </Animated.View>
                ) : (
                  <View key={i}>{verre}</View>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={{ marginTop: 12 }}>
            <Bar
              value={glasses * WATER_GLASS_L}
              max={waterGoal}
              color={eauAtteinte ? MARCHE.accent : bleu}
            />
          </View>
        )}
        <Text style={s.eauLegende} maxFontSizeMultiplier={MAX_FONT}>
          {t('muscu.planning_glasses', { n: glasses })}
        </Text>
      </Card>
    ) : null;

  // Accueil : héros sombre du jour (une seule action principale), ruban d'élan, puis les sections.
  if (compact) {
    const retour = !isToday ? (
      <LienHeros
        label={t('muscu.hero_backToday', "Revenir à aujourd'hui")}
        onPress={() => {
          setSel(todayIdx);
          setAppuiJour((n) => n + 1);
        }}
        chevron="arrow-undo-outline"
      />
    ) : null;
    const bascule = (n) =>
      isToday ? (
        <LienHeros
          label={
            voirExos
              ? t('muscu.hero_hideExercises', 'Masquer les exercices')
              : t('muscu.hero_showExercises', { n, defaultValue: 'Voir les exercices ({{n}})' })
          }
          onPress={() => setVoirExos((v) => !v)}
          chevron={voirExos ? 'chevron-up' : 'chevron-down'}
          expanded={voirExos}
        />
      ) : null;
    let lbl = null;
    let lblCouleur = MARCHE.accent;
    let nom = null;
    let contenu = null;
    let liste = null;
    if (isToday && active) {
      lbl = t('muscu.av_today_inProgress');
      nom = dayName(active);
      contenu = !lecture ? (
        <>
          <BoutonHeros actif={anime} label={t('muscu.serie_reprendre')} onPress={onOpenWorkout} />
          {/* Abandonner sans rouvrir la séance : confirmé, les séries notées ne sont pas enregistrées. */}
          <LienHeros label={t('muscu.wk_discard_ok')} onPress={abandonner} souligne doux />
        </>
      ) : null;
    } else if (done) {
      lbl = `${jourLbl} · ${t('muscu.wk_done')}`;
      nom = dayName(done);
      contenu = (
        <>
          {isToday ? (
            <CocheFaite
              label={t('muscu.serie_faite')}
              cle={`${today}:coche`}
              reduit={reduitEnfants}
            />
          ) : null}
          {isToday && messagePartage && !lecture ? (
            <ShareLink
              label={t('muscu.serie_partager')}
              message={messagePartage}
              style={s.hPartage}
            />
          ) : null}
          {bascule(done.exercises.length)}
          {retour}
        </>
      );
      liste = listeOuverte ? listeFaite : null;
    } else if (!hasProgram) {
      nom = t('muscu.td_noProgram');
      contenu = (
        <>
          <Text style={s.hSous} maxFontSizeMultiplier={MAX_FONT}>
            {t('muscu.hero_noProgramSub', 'Trois questions et votre programme est prêt.')}
          </Text>
          {!lecture ? (
            <BoutonHeros
              actif={anime}
              icon={null}
              label={t('muscu.td_create')}
              onPress={creerProgramme}
            />
          ) : null}
        </>
      );
    } else if (session) {
      const muscles = musclesSeance(session, exerciseById).slice(0, 4);
      const quand = isPast
        ? t('muscu.wk_missed')
        : t('muscu.wk_sessionAt', { hour: hourLabel(profile.trainHour * 60) });
      lbl = `${jourLbl} · ${quand}`;
      if (missed) lblCouleur = ORANGE_DOUX;
      nom = dayName(session);
      const nSeries = totalSeries(lines);
      contenu = (
        <>
          <View style={[s.compteurs, rangee]}>
            {[
              // Même durée que Programme et la journée heure par heure (durée estimée de la séance).
              { cle: 'min', v: estimateMinutes(session), lbl: t('muscu.serie_unite_min') },
              {
                cle: 'exos',
                v: session.exercises.length,
                lbl: t('muscu.serie_unite_exos', { count: session.exercises.length }),
              },
              { cle: 'series', v: nSeries, lbl: t('muscu.serie_unite_series', { count: nSeries }) },
            ].map((c, i) => (
              <Compteur
                key={c.cle}
                valeur={c.v}
                lbl={c.lbl}
                cle={isToday ? `${today}:${c.cle}` : undefined}
                delai={i * 120}
                reduit={reduitEnfants}
              />
            ))}
          </View>
          {muscles.length ? (
            <TagsCascade key={`tags-${sel}`} cle={`${today}:tags:${sel}`} reduit={reduitEnfants}>
              {muscles.map((m) => (
                <MuscleTag key={m} muscle={m} label={muscleName(m)} small />
              ))}
            </TagsCascade>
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
          {isToday && !lecture ? (
            <BoutonHeros actif={anime} label={t('muscu.wk_start')} onPress={go} />
          ) : null}
          {missed && !lecture && (todayFree || freeIdx >= 0) ? (
            <BoutonHeros
              actif={false}
              icon="calendar-outline"
              label={
                todayFree
                  ? t('muscu.planning_doToday')
                  : t('muscu.planning_onDay', { day: t(`days.long.${freeIdx}`) })
              }
              onPress={todayFree ? doToday : () => moveTo(freeIdx)}
            />
          ) : null}
          {bascule(lines.length)}
          {missed && !lecture ? (
            <LienHeros
              label={t('muscu.planning_skip')}
              onPress={() => skipSession(dates[sel])}
              doux
            />
          ) : null}
          {pair && pair.to === sel && !lecture ? (
            <LienHeros label={t('muscu.planning_unskip')} onPress={unmove} />
          ) : null}
          {retour}
        </>
      );
      liste = listeOuverte ? listePrevue : null;
    } else if (pair && pair.from === sel && planned[pair.to]) {
      lbl = t('muscu.planning_moved', { day: t(`days.long.${pair.to}`) });
      nom = dayName(planned[pair.to]);
      contenu = (
        <>
          {!lecture ? <LienHeros label={t('muscu.planning_unskip')} onPress={unmove} /> : null}
          {retour}
        </>
      );
    } else if (skipped) {
      lbl = t('muscu.planning_skipped');
      nom = dayName(skipped);
      contenu = (
        <>
          {!lecture ? (
            <LienHeros
              label={t('muscu.planning_unskip')}
              onPress={() => unskipSession(dates[sel])}
            />
          ) : null}
          {retour}
        </>
      );
    } else {
      // Repos : prochaine séance de la semaine (demain ou tel jour), d'après le plan avec déplacements.
      let prochaine = -1;
      if (isToday) {
        for (let i = todayIdx + 1; i < 7; i++) {
          if (planned[i] && !doneByDay[i]) {
            prochaine = i;
            break;
          }
        }
      }
      const heure = hourLabel(profile.trainHour * 60);
      lbl = t('muscu.av_today_recovery');
      nom = t('muscu.av_today_restDay');
      contenu = (
        <>
          <Text style={s.hSous} maxFontSizeMultiplier={MAX_FONT}>
            {isToday ? t('muscu.av_today_restSub') : t('muscu.planning_restSub')}
          </Text>
          {prochaine >= 0 ? (
            <View style={[s.row, rangee, s.hProchaine]}>
              <Ionicons name="calendar-outline" size={16} color={MARCHE.accent} />
              <Text style={s.hProchaineTxt} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
                {prochaine === todayIdx + 1
                  ? t('muscu.av_today_nextTomorrow', { hour: heure })
                  : t('muscu.av_today_nextOn', {
                      weekday: t(`days.long.${prochaine}`),
                      hour: heure,
                    })}
              </Text>
            </View>
          ) : null}
          <View style={[s.puces, rangee]}>
            {conseils.map((c) => (
              <View
                key={c.icone}
                style={[s.puce, rangee]}
                accessible
                accessibilityLabel={`${c.lbl}, ${c.valeur}`}
              >
                <Ionicons name={c.icone} size={14} color={MARCHE.accent} />
                <Text style={[s.puceTxt, NUM]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {c.valeur}
                </Text>
              </View>
            ))}
          </View>
          {peutForcer && !lecture ? (
            <BoutonHeros
              actif={false}
              label={t('muscu.av_today_trainAnyway')}
              onPress={entrainerQuandMeme}
            />
          ) : null}
          {retour}
        </>
      );
    }
    const heros = (
      <View>
        <View
          style={[s.heros, hautHeros > 0 && { minHeight: hautHeros }]}
          onLayout={(e) => {
            const h = Math.ceil(e.nativeEvent.layout.height);
            if (h > hautHeros) setHautHeros(h);
          }}
        >
          <View pointerEvents="none" style={[s.halo, rangee ? { left: -70 } : { end: -70 }]} />
          {lbl ? (
            <Text
              style={[s.hLbl, { color: lblCouleur }]}
              numberOfLines={2}
              maxFontSizeMultiplier={MAX_FONT}
            >
              {lbl}
            </Text>
          ) : null}
          <Text
            style={s.hNom}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={MAX_FONT}
          >
            {nom}
          </Text>
          {contenu}
        </View>
        {liste ? <Card style={s.exCarte}>{liste}</Card> : null}
      </View>
    );

    return (
      <View>
        <AvisLecture p={personnes} />
        {carteReprise}
        <Entree index={0} jouer={entree}>
          {heros}
        </Entree>
        {vitrineSerie || hasProgram ? (
          <Entree index={1} jouer={entree}>
            <View style={s.apresHeros}>
              <CarteSemaine
                resume={resume}
                lundi={dates[0]}
                danger={danger}
                onPress={onOpenProgres}
                reduit={reduitEnfants}
                lecture={!!lecture}
                avecSerie={vitrineSerie}
                pills={hasProgram ? pills : null}
                partageLabel={t('muscu.serie_partager')}
                partageMessage={messagePartage}
              />
            </View>
          </Entree>
        ) : null}
        {entrees ? (
          <Entree index={2} jouer={entree}>
            <View style={s.apresHeros}>{entrees}</View>
          </Entree>
        ) : null}
        {eauCarte || suiviDuJour ? (
          <Entree index={5} jouer={entree}>
            <SectionAccueil titre={t('muscu.section_suivi')}>
              {eauCarte}
              {/* Suivi du jour (humeur, repas, énergie) : jours passés et aujourd'hui, jamais un jour à venir. */}
              {suiviDuJour ? <View style={eauCarte ? s.ecart : null}>{suiviDuJour}</View> : null}
              {lienSuivi}
            </SectionAccueil>
          </Entree>
        ) : null}
        {plan && hasProgram ? (
          <Entree index={6} jouer={entree}>
            <SectionAccueil titre={t('muscu.section_progression')}>
              <MonteeCard compact />
            </SectionAccueil>
          </Entree>
        ) : null}
        {eauCarte || suiviDuJour ? null : lienSuivi}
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
  pills: { flexDirection: 'row', justifyContent: 'space-between', marginTop: ESPACE.s },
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
  dayTitle: { ...TYPE.title, fontSize: 26, lineHeight: 31, marginTop: ESPACE.l },
  daySub: { fontSize: 14, color: A.muted, marginTop: 2, marginBottom: ESPACE.s },
  card: { paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
  row: { flexDirection: 'row', alignItems: 'center' },
  etiquette: { flexShrink: 1 },
  etiquetteIcone: { marginRight: 6 },
  sessionName: { ...TYPE.title, fontSize: 21, lineHeight: 26, marginTop: 4 },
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
  btnHero: { marginTop: ESPACE.m },
  alerteFatigue: { marginTop: ESPACE.m, paddingVertical: ESPACE.s },
  btnSecond: { borderWidth: 1, borderColor: A.line },
  anyway: { alignSelf: 'center', marginTop: ESPACE.s },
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
  waterCard: { marginTop: 12 },
  // Accueil : héros sombre du jour.
  heros: {
    padding: ESPACE.l,
    borderRadius: 24,
    backgroundColor: '#3A4048', // gris ardoise (cartes sombres éclaircies, 16/12)
    overflow: 'hidden',
    borderWidth: SOMBRE ? 1 : 0,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  halo: {
    position: 'absolute',
    top: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: MARCHE.accent,
    opacity: 0.12,
  },
  hLbl: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  hNom: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: BLANC,
    marginTop: ESPACE.s,
  },
  hSous: { fontSize: 15, lineHeight: 21, color: BLANC_DOUX, marginTop: ESPACE.xs },
  compteurs: { flexDirection: 'row', marginTop: ESPACE.l, columnGap: 24 },
  compteur: { minWidth: 56 },
  compteurVal: { fontSize: 20, lineHeight: 24, fontWeight: '800', color: MARCHE.accent },
  compteurLbl: { fontSize: 12, fontWeight: '600', color: BLANC_DOUX },
  hBoutonBloc: { marginTop: ESPACE.l },
  hBouton: {
    height: TAILLES.bouton,
    borderRadius: 14,
    backgroundColor: MARCHE.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: ESPACE.s,
    paddingHorizontal: ESPACE.l,
  },
  hBoutonTxt: { flexShrink: 1, fontSize: 17, fontWeight: '800', color: MARCHE.surAccent },
  hLien: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    minHeight: 44,
    marginTop: ESPACE.s,
    columnGap: 4,
  },
  hLienTxt: { fontSize: 15, fontWeight: '700', color: BLANC },
  souligne: { textDecorationLine: 'underline' },
  hPartage: { marginTop: ESPACE.l, height: TAILLES.bouton, borderRadius: 14, backgroundColor: MARCHE.accent },
  hProchaine: { marginTop: ESPACE.m, columnGap: 6 },
  hProchaineTxt: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: BLANC },
  puces: { flexDirection: 'row', flexWrap: 'wrap', marginTop: ESPACE.m, gap: ESPACE.s },
  puce: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  puceTxt: { fontSize: 12, fontWeight: '600', color: BLANC },
  faite: { marginTop: ESPACE.m },
  faiteTxt: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: BLANC,
    marginLeft: ESPACE.s,
    flexShrink: 1,
  },
  exCarte: {
    marginTop: ESPACE.m,
    paddingVertical: ESPACE.s,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 0,
  },
  apresHeros: { marginTop: ESPACE.m },
  // Accueil : semaine en 7 ronds.
  semaine: { flexDirection: 'row', justifyContent: 'space-between' },
  jour: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 2 },
  jourTxt: { fontSize: 12, fontWeight: '600', color: A.muted, marginBottom: 6 },
  jourTxtOn: { color: A.ink, fontWeight: '800' },
  // Rond verrouillé : largeur = hauteur, jamais rétréci ni étiré par la rangée.
  disque: {
    width: 34,
    height: 34,
    minWidth: 34,
    minHeight: 34,
    maxWidth: 34,
    maxHeight: 34,
    flexShrink: 0,
    flexGrow: 0,
    alignSelf: 'center',
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dSel: { backgroundColor: SOMBRE ? A.ink : '#3A4048' },
  dFait: { backgroundColor: A.green },
  dJour: { borderWidth: 3, borderColor: SOMBRE ? MARCHE.accent : A.ink },
  dJourFait: { borderWidth: 3, borderColor: A.ink },
  dPrevu: { backgroundColor: MARCHE.accent },
  dRepos: { backgroundColor: SOMBRE ? 'rgba(255,255,255,0.10)' : '#DADDD6' },
  dManque: { borderWidth: 1.5, borderColor: A.muted, borderStyle: 'dashed' },
  pointJour: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: A.ink },
  // Accueil : eau du jour en verres.
  eauAccueil: { paddingVertical: ESPACE.m, paddingHorizontal: ESPACE.l, borderRadius: 20, borderWidth: 0 },
  eauTitre: { fontSize: 12, fontWeight: '600', color: A.muted },
  eauVal: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: A.ink, marginTop: 2 },
  eauReste: { fontSize: 15, fontWeight: '700' },
  verres: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s, marginTop: ESPACE.m },
  verre: {
    width: 20,
    height: 26,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 7,
    borderWidth: 1.5,
    borderColor: A.line,
  },
  eauLegende: { fontSize: 12, fontWeight: '600', color: A.muted, marginTop: ESPACE.s },
  inactif: { opacity: 0.4 },
  ecart: { marginTop: ESPACE.m },
  // Carte « Mon suivi du jour » de l'accueil : même famille que les autres cartes (sans contour, ombre douce).
  suiviAccueil: {
    marginTop: 0,
    marginBottom: 0,
    paddingVertical: ESPACE.m,
    paddingHorizontal: ESPACE.l,
    borderRadius: 20,
    borderWidth: 0,
    backgroundColor: A.card,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  suiviAccueilTitre: { fontStyle: 'normal', fontWeight: '700', fontSize: 20, lineHeight: 26 },
}));
