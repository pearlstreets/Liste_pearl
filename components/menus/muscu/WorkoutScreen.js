
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';// Séance en cours, plein écran (écran « Atelier Vert ») : une série à la fois. L'application propose la
// charge et les répétitions (− / + pour ajuster, « Pourquoi cette charge ? »), « Valider la série » en un
// toucher, le repos démarre dans un bandeau fixe en haut (effort ressenti « Facile / Bien / Dur »). Liste
// « Exercices » : aller à n'importe quel exercice, réordonner, passer, ajouter ou retirer des séries,
// remplacer, retirer (avec « Annuler »). Supersets alternés, échauffement automatique, options repliées.
// Le lecteur paysage (PlayerLandscape) suit le même déroulé. Chaque changement passe par setActive, écrit
// tout de suite sur l'appareil (format de séance inchangé : les séances reprises d'avant restent lisibles).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Keyboard,
  Linking,
  Switch,
  useWindowDimensions,
  Modal,
  Animated,
  ImageBackground,
  Pressable,
  AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import ShareLink from '../ShareLink';
import useProposal from '../useProposal';
import { succes } from '../../../lib/natif/haptique';
import { jouerSon, dureeSon } from '../../../lib/natif/sons';
import { progressShareText } from '../../../lib/menus/partage';
import {
  A,
  TYPE,
  Card,
  IconBtn,
  Row,
  Sheet,
  InfoLine,
  BlackButton,
  TextLink,
  ProgressSegments,
  MuscleTag,
  ChipToggle,
  ask as askNative,
  RingTimer,
  useRangeeSens,
} from './kit';
import PastillesConseils from './PastillesConseils';
import PastillesSeries from './PastillesSeries';
import CarteExerciceFini, { detailExerciceFini } from './CarteExerciceFini';
import LecteurPortrait, { AnneauRepos, Fondu, partSerie } from './LecteurPortrait';
import BoutonSon from './BoutonSon';
import { CLE as CLE_VIDEO } from './BoutonVideo';
import { useMuscu } from './MuscuContext';
import ExercisePicker from './ExercisePicker';
import FeuilleQuitter, { avanceeExercices } from './FeuilleQuitter';
import AnimLoop, { FOND_ANIM } from './AnimLoop';
import TempoControl, { useTempo } from './TempoControl';
import { useAnimFor } from './AnimPerso';
import {
  muscuAudioAvailable,
  useSoundPrefs,
  beginSoundSession,
  endSoundSession,
  playBeat,
  setMusic as setBgMusic,
  stopAll,
} from '../../../services/muscuAudio';
import {
  boutonSerie,
  boutonVideo,
  doitLancerSeule,
  doitValiderSeule,
  gelerRepos,
  pasSerie,
} from '../../../lib/menus/muscuSerieAuto';
import { colonneVideo, etapesApres, nSur } from '../../../lib/menus/muscuColonne';
import {
  compareWithLast,
  inheritedKg,
  fillLoads,
  lastPerformance,
  needsLoad,
  records,
  sessionExercise,
  sessionStats,
  trainingStats,
} from '../../../lib/menus/muscuTraining';
import { recentPerformances } from '../../../lib/menus/muscuProgression';
import {
  MAX_EXERCISES,
  MAX_SETS,
  addExercise,
  addSet,
  effortAdvice,
  effortOfSet,
  explainLoad,
  findCursor,
  restAfter,
  firstUndone,
  moveExercise,
  moveExerciseToEnd,
  progressOf,
  removeExercise,
  removeSet,
  reopenSet,
  replaceExercise,
  setEffort,
  setKgAt,
  setRepsAt,
  skipTarget,
  stepKg,
  stepReps,
  suspendreRepos,
  targetOf,
  undoRemoveExercise,
  undoRemoveSet,
  validateSet,
  warmupIndex,
  warmupSets,
  defilementBande,
} from '../../../lib/menus/muscuSeance';
import { NOTE_MAX } from '../../../lib/menus/muscuSeanceReglages';
import { useSeanceReglages } from './seanceReglages';
import {
  EffortChips,
  RestBand,
  Stepper,
  UndoToast,
  effortLabel,
  parseKg,
  parseReps,
} from './SeanceParts';
import {
  beatsRecord,
  buzzRecord,
  keepScreenAwake,
  prevDelta,
  tapSet,
  topSet,
} from '../../../lib/menus/muscuFeedback';
import ExerciseDetail from './ExerciseDetail';
import { exerciseById, alternativesOf, iconeExercice } from '../../../lib/menus/muscuExercises';
import { chronoDuree, dureeLongue, minutesEnSecondes, secMax, texteDuree } from '../../../lib/menus/muscuDuree';
import { idealDay, hourLabel } from '../../../lib/menus/muscu';
import { programmerFinRepos, annulerFinRepos } from '../../../services/menuReminders';
import { marquerSeanceAffichee, noterPlusTard, oublierPlusTard } from '../../../lib/menus/muscuResume';
import { cleObjectif, objectifAFeter, resumeAccueil } from '../../../lib/menus/muscuAccueil';
import { mondayISO } from '../../../lib/menus/weeks';
import { claimProposal } from '../../../services/partageMenus';
import { noterBilan, noterFete } from '../../../services/muscuFetes';
import { BarreSemaine } from './CarteSemaine';
import { couleursFete } from './MedaillesSerie';
import CarteRappel from '../CarteRappel';
import { actionFlecheGauche, actionValider, lireEchauffements, noterEchauffements, sonPendantSerie } from './seanceRegles';
import { creerStyles, selonMode } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from '../../ui/GlisserPourFermer';
import useMouvementReduit from './useMouvementReduit';
import { Celebration, useCompteur, RESSORT, RESSORT_REBOND, DELAI_LECTURE_MS } from '../../ui/anim';

// Fond de l'écran du lecteur au repos (chrono bordeaux lisible, thème sombre compris).
// Lecteur paysage chargé au premier passage en paysage (module paresseux, identité stable).
let PlayerCharge = null;
function PlayerLandscape(props) {
  if (!PlayerCharge) PlayerCharge = require('./PlayerLandscape').default;
  const E = PlayerCharge;
  return <E {...props} />;
}

const FOND_REPOS = () => selonMode('#F0F1EF', '#1F2225');

// Exercices tenus avec UN seul haltère : la charge n'est pas « par haltère ».
const ONE_DUMBBELL = [
  'goblet-squat',
  'extension-nuque-haltere',
  'hip-thrust-haltere',
  'pullover-haltere',
];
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
/** « 24 kg x 10 » : une série pour le texte « Dernière fois » et le bilan. */
const setLine = (t, fmt, st, ex) => {
  const r = ex && ex.unit === 'sec' ? texteDuree(t, st.reps) : `${st.reps}`;
  if (st.kg > 0) return `${fmt(st.kg)} kg x ${r}`;
  return ex && ex.unit === 'sec' ? r : `${t('muscu.wk_bw')} x ${r}`;
};

/** Bilan de séance (écran 10) : trophée, chiffres, repas conseillé, prochaine séance. */
const IMG_HERO = require('../../../assets/muscu/hero-green.png');

// Séances dont le son de début a déjà joué (une remontée de l'écran ne le rejoue pas).
const debutsJoues = new Set();
const DEBUT_RECENT_MS = 20000;

/**
 * Arrivée en rebond (depart vers 1, ressort mou) jouée une fois au montage, seulement si le réglage
 * « réduire les animations » est lu et faux à temps ; sinon échelle 1 directement. -> Animated.Value.
 */
function useRebondArrivee(reduit, depart = 0.6) {
  const v = useRef(new Animated.Value(1)).current;
  const decide = useRef(false);
  const monte = useRef(Date.now());
  useLayoutEffect(() => {
    if (decide.current || reduit === null) return undefined;
    decide.current = true;
    if (reduit || Date.now() - monte.current > DELAI_LECTURE_MS) return undefined;
    v.setValue(depart);
    const a = Animated.spring(v, { toValue: 1, ...RESSORT_REBOND, useNativeDriver: true });
    a.start();
    // Démontage ou passage à « réduire » : arrêt, état final.
    return () => {
      a.stop();
      v.setValue(1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduit]);
  return v;
}

/** Vrai juste après le montage (permet à Celebration de voir un passage de faux à vrai). */
function useApresMontage() {
  const [pret, setPret] = useState(false);
  useEffect(() => {
    setPret(true);
  }, []);
  return pret;
}

/** Pastille « Nouveau record » : entrée en rebond et petits confettis (remontée à chaque record, via key). */
function BadgeRecord({ top, t }) {
  const reduit = useMouvementReduit();
  const echelle = useRebondArrivee(reduit);
  const pret = useApresMontage();
  return (
    <View pointerEvents="none" style={[s.recWrap, { top }]}>
      <Animated.View style={{ transform: [{ scale: echelle }] }}>
        <View style={s.recBadge} accessibilityLiveRegion="polite">
          <Ionicons name="trophy" size={16} color={A.ink} />
          <Text style={s.recTxt} maxFontSizeMultiplier={1.2}>
            {t('muscu.seance_new_record')}
          </Text>
        </View>
        <Celebration visible={pret && reduit === false} taille="mini" />
      </Animated.View>
    </View>
  );
}

/**
 * La semaine dans le bilan : barre en segments, séances sur l'objectif, puis semaines d'affilée. Objectif tout juste
 * atteint : ligne dorée en ressort, une fois par semaine. La clé est réservée ici, la carte « Cette semaine » ne
 * refait donc pas la fête au retour ; ni son ni vibration de plus que ceux du bilan.
 * onDecision(fete) : dit au bilan si l'objectif est fêté maintenant.
 */
function SemaineBilan({ session, reduit, onDecision }) {
  const { t, log, profile, personneId } = useMuscu();
  const rangee = useRangeeSens();
  const resume = useMemo(
    () => resumeAccueil(log, profile.trainDays, session.date),
    [log, profile.trainDays, session.date]
  );
  const { seances, objectif, semaines } = resume;
  const aFeter = objectifAFeter(log, profile.trainDays, session.date);
  // null : réponse pas encore connue (la place de la ligne est gardée, rien ne saute).
  const [fete, setFete] = useState(aFeter ? null : false);
  useEffect(() => {
    if (!aFeter) return undefined;
    let vivant = true;
    const lundi = mondayISO(new Date(`${session.date}T12:00:00`));
    claimProposal(cleObjectif(lundi, personneId)).then((ok) => {
      if (ok) noterFete(session.date);
      if (vivant) setFete(ok);
    });
    return () => {
      vivant = false;
    };
    // Une seule fois, au montage du bilan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (fete !== null) onDecision(fete);
  }, [fete, onDecision]);
  const echelle = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    if (!fete || reduit !== false) return undefined;
    echelle.setValue(0.8);
    const a = Animated.spring(echelle, { toValue: 1, ...RESSORT_REBOND, useNativeDriver: true });
    a.start();
    return () => {
      a.stop();
      echelle.setValue(1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fete]);
  return (
    <View style={s.semBox}>
      <BarreSemaine seances={seances} objectif={objectif} atteint={aFeter} style={s.semBarre} />
      <Text style={s.semTxt} maxFontSizeMultiplier={1.3}>
        {seances > objectif
          ? t('muscu.bilan_seances', {
              count: seances,
              defaultValue: '{{count}} séances cette semaine',
            })
          : t('muscu.bilan_semaine', {
              count: seances,
              goal: objectif,
              defaultValue: '{{count}} séances sur {{goal}} cette semaine',
            })}
      </Text>
      {fete === false ? (
        semaines > 0 ? (
          <Text style={s.semSerie} maxFontSizeMultiplier={1.3}>
            {t('muscu.bilan_serie', {
              count: semaines,
              defaultValue: "{{count}} semaines d'affilée",
            })}
          </Text>
        ) : null
      ) : (
        <Animated.View
          style={[s.semOr, rangee, { opacity: fete ? 1 : 0, transform: [{ scale: echelle }] }]}
          accessibilityElementsHidden={!fete}
          importantForAccessibility={fete ? 'auto' : 'no-hide-descendants'}
        >
          <Ionicons name="ribbon" size={20} color={selonMode('#BA7517', '#FFC83D')} />
          <Text style={s.semOrTxt} maxFontSizeMultiplier={1.3}>
            {t('muscu.bilan_objectif', 'Objectif de la semaine atteint. Belle régularité !')}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

function Summary({ result, onClose, insets }) {
  const { t, exName, fmt, profile, weekdays, lang, log, personneId } = useMuscu();
  const { session, prs } = result;
  // Séance faite « quand même » un jour de repos : bilan sobre, sans fête ni bloc de la semaine.
  const sobre = session.horsPlan === true;
  // Apparition du bilan : seul son du bilan, avec une vibration de réussite. Aucune autre fenêtre de fête ensuite.
  useEffect(() => {
    noterBilan();
    if (sobre) return;
    jouerSon('fin_seance');
    succes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Petit écran (moins de 700 de haut) : image du bilan moins haute, les chiffres restent visibles.
  const { height: hauteurBilan } = useWindowDimensions();
  const st = sessionStats(session);
  // Animations du bilan : trophée en rebond, confettis, chiffres comptés (format final inchangé).
  const reduit = useMouvementReduit();
  const trophee = useRebondArrivee(sobre ? true : reduit);
  const pret = useApresMontage();
  const cleBilan = `bilan:${session.id}`;
  const minutesC = useCompteur(st.minutes, { cle: `${cleBilan}:min`, delai: 150, reduit });
  const volumeC = useCompteur(st.volume, { cle: `${cleBilan}:kg`, delai: 150, reduit });
  const seriesC = useCompteur(st.sets, { cle: `${cleBilan}:series`, delai: 150, reduit });
  // Compteur arrivé au bout (ou valeur hors compteur) : valeur d'origine, formatée comme avant.
  const aff = (c, v) => (!Number.isFinite(v) || c === Math.max(0, Math.round(v)) ? v : c);
  // Comparaison avec la dernière séance du même jour de programme (rien sans séance précédente).
  const cmp = useMemo(() => compareWithLast(log, session), [log, session]);
  const [detail, setDetail] = useState(null);
  // null : objectif de la semaine pas encore décidé ; fêté : le rappel attend la fin suivante.
  const [objectifFete, setObjectifFete] = useState(null);
  const unitTxt = (p, v) =>
    p.unit === 'kg'
      ? `${fmt(v, 2)} kg`
      : p.unit === 'sec'
        ? texteDuree(t, v)
        : t('muscu.seance_reps_n', { n: v });
  const best = prs[0];
  // Record battu : le partage est proposé une seule fois pour cette séance.
  const offerPr = useProposal(`muscu-record:${session.id}`, !!best);
  const post = useMemo(() => {
    const jour = idealDay(profile);
    return jour.find((e) => e.kind === 'post') || jour.find((e) => e.kind === 'diner');
  }, [profile]);
  // Prochaine séance : le prochain jour d'entraînement choisi, à l'heure habituelle.
  const nextTxt = useMemo(() => {
    const now = new Date();
    for (let d = 1; d <= 7; d++) {
      // Jour du calendrier (pas + 24 h) : juste aux changements d'heure.
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12);
      if (weekdays.includes((date.getDay() + 6) % 7)) {
        const w =
          d === 1
            ? t('muscu.av_wk_tomorrow')
            : (() => {
                const n = date.toLocaleDateString(lang, { weekday: 'long' });
                return n.charAt(0).toUpperCase() + n.slice(1);
              })();
        return `${w} ${hourLabel(profile.trainHour * 60)}`;
      }
    }
    return '';
  }, [weekdays, lang, profile.trainHour, t]);
  return (
    <View style={s.sumWrap}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 32,
          paddingHorizontal: TAILLES.marge,
          paddingBottom: 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={s.sumKicker}>{t('muscu.wk_done_title')}</Text>
        <TexteEquilibre style={TYPE.h1}>{t('muscu.av_wk_well_done')}</TexteEquilibre>
        <ImageBackground
          source={IMG_HERO}
          resizeMode="cover"
          style={[s.sumHero, hauteurBilan < 700 && s.sumHeroSerre]}
          imageStyle={{ width: '100%', height: '100%' }}
        >
          <Animated.View style={{ transform: [{ scale: trophee }] }}>
            <Ionicons name="trophy" size={78} color="#F2B630" />
          </Animated.View>
          <TexteEquilibre style={s.sumHeroTitle}>
            {prs.length
              ? t('muscu.av_wk_record', { count: prs.length })
              : t('muscu.av_wk_no_record')}
          </TexteEquilibre>
          <Text style={s.sumHeroSub} numberOfLines={2}>
            {best
              ? `${exName(best.exId)}, ${setLine(t, fmt, best, exerciseById(best.exId))}`
              : t('muscu.av_wk_no_record_sub')}
          </Text>
        </ImageBackground>
        {sobre ? null : (
          <SemaineBilan session={session} reduit={reduit} onDecision={setObjectifFete} />
        )}
        {/* Rappel de la personne principale seulement : il suit sa fiche. */}
        {sobre || personneId ? null : <CarteRappel type="seance" actif={objectifFete === false} />}
        {offerPr ? (
          <ShareLink
            label={t('viral.prShare')}
            message={progressShareText({
              message: t('viral.prMsg', {
                exercise: exName(best.exId),
                set: setLine(t, fmt, best, exerciseById(best.exId)),
              }),
              signature: t('share.signature'),
            })}
            style={{ marginTop: ESPACE.m }}
          />
        ) : null}
        <View style={s.sumStats}>
          {[
            [t('muscu.wk_stat_time'), String(aff(minutesC, st.minutes)), 'min', String(st.minutes)],
            [t('muscu.av_wk_stat_volume'), fmt(aff(volumeC, st.volume), 0), 'kg', fmt(st.volume, 0)],
            [t('muscu.wk_stat_sets'), String(aff(seriesC, st.sets)), '', String(st.sets)],
          ].map(([label, value, unit, fin], i) => (
            <View key={label} style={[s.sumStatCol, i > 0 && s.sumStatDiv]}>
              <Text style={s.sumStatLab} numberOfLines={1}>
                {label}
              </Text>
              <Text
                style={[
                  s.sumStatVal,
                  // Chiffre long (volume « 3 968 ») : plus petit, pour rester lisible en entier (le web
                  // ne réduit pas tout seul). Taille d'après la valeur finale : stable pendant le compteur.
                  fin.length > 3 && {
                    fontSize: fin.length > 5 ? 16 : fin.length > 4 ? 18 : 22,
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {value}
                {unit ? <Text style={s.sumStatUnit}>{` ${unit}`}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
        {cmp && (cmp.volumePct !== null || cmp.progress.length) ? (
          <View style={s.cmpBox}>
            {cmp.volumePct !== null ? (
              <Text style={[s.cmpPct, cmp.volumePct < 0 && { color: A.muted }]}>
                {t('muscu.seance_vs_last', {
                  pct: `${cmp.volumePct > 0 ? '+' : ''}${cmp.volumePct}`,
                })}
              </Text>
            ) : null}
            {cmp.progress.length ? (
              <>
                <Text style={[s.cmpLab, cmp.volumePct !== null && { marginTop: 12 }]}>
                  {t('muscu.seance_progress')}
                </Text>
                {cmp.progress.slice(0, 6).map((p) => (
                  <TouchableOpacity
                    key={p.exId}
                    onPress={() => setDetail(p.exId)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    style={s.cmpRow}
                  >
                    <Text style={s.cmpName} numberOfLines={1}>
                      {exName(p.exId)}
                    </Text>
                    <Text style={s.cmpFrom} maxFontSizeMultiplier={1.3}>
                      {unitTxt(p, p.from)}
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      size={13}
                      color={A.greenText}
                      style={{ marginHorizontal: 5 }}
                    />
                    <Text style={s.cmpTo} maxFontSizeMultiplier={1.3}>
                      {unitTxt(p, p.to)}
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color={A.muted} />
                  </TouchableOpacity>
                ))}
              </>
            ) : null}
          </View>
        ) : null}
        <View style={{ marginTop: ESPACE.m }}>
          {post ? (
            <InfoLine first label={t('muscu.av_wk_meal')} value={hourLabel(post.at)} />
          ) : null}
          {nextTxt ? (
            <InfoLine first={!post} label={t('muscu.av_wk_next_session')} value={nextTxt} />
          ) : null}
        </View>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
        <BlackButton label={t('muscu.wk_close')} onPress={onClose} />
      </View>
      {/* Confettis une fois à l'arrivée du bilan (couche décorative, ne bloque pas le toucher) */}
      <Celebration
        visible={!sobre && pret && reduit === false}
        taille="grande"
        couleurs={couleursFete()}
      />
      <ExerciseDetail exId={detail} visible={!!detail} onClose={() => setDetail(null)} />
    </View>
  );
}

// Deux-points selon la langue : espace avant en français, pleine chasse en chinois et japonais.
const deuxPoints = (lang) => {
  const l = String(lang || '');
  if (l.startsWith('fr')) return ' : ';
  return /^(ja|zh)/.test(l) ? '：' : ': ';
};

export default function WorkoutScreen({ onClose, onOpenPlayer }) {
  const insets = useSafeAreaInsets();
  // Séance à l'écran : la notification de fin du repos n'a rien à rouvrir.
  useEffect(() => {
    marquerSeanceAffichee(true);
    return () => marquerSeanceAffichee(false);
  }, []);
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
    fmt,
    t,
    lang,
    ownedFor,
    whereOf,
    loadFor,
    snapFor,
    prenom,
    personneId,
  } = useMuscu();
  // « Reprendre plus tard » ne vaut que pour la personne principale, seule rouverte au lancement.
  useEffect(() => {
    if (!personneId) oublierPlusTard();
  }, [personneId]);
  const animFor = useAnimFor();
  // Réglages de l'écran (échauffement, compteur automatique, notes par exercice), gardés sur l'appareil.
  const reg = useSeanceReglages(personneId);
  const [rest, setRest] = useState(null); // { end, total, fromI, at, warm, gel (ms restantes, en pause) }
  // Fin du repos notifiée écran verrouillé : programmée à chaque début de repos et reprogrammée quand on
  // change le temps (même identifiant), annulée quand le repos est passé, en pause ou la séance terminée.
  const restEnd = rest && rest.gel == null ? rest.end : 0;
  useEffect(() => {
    // Plein écran ouvert : c'est lui qui tient la notification (sinon on annulerait la sienne).
    if (player) return;
    try {
      if (restEnd)
        programmerFinRepos(restEnd, {
          title: t('muscu.reposFiniTitre'),
          body: t('muscu.reposFiniTexte'),
        });
      else annulerFinRepos();
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restEnd]);
  useEffect(() => () => void annulerFinRepos(), []);
  // Feuille unique (jamais deux fenêtres l'une sur l'autre) : { mode: 'list' | 'ex' | 'tip' | 'swap' |
  // 'options', i }.
  const [sheet, setSheet] = useState(null);
  const [picker, setPicker] = useState(null); // { mode: 'add' } | { mode: 'swap', i }
  const [summary, setSummary] = useState(null);
  const [confirm, setConfirm] = useState(null);
  // Feuille du bas « Faire une pause ? » (croix, poignée, retour avec des séries notées).
  const [quitter, setQuitter] = useState(false);
  const [alerte, setAlerte] = useState(false); // alerte native de ask() à l'écran
  // Poignée du haut : la toucher ou glisser l'écran vers le bas fait comme la croix (onQuit : rien de noté =
  // fermée sans trace, séries notées = feuille « Faire une pause ? »). Bilan affiché : fermer. Même geste sur la
  // fenêtre de confirmation du web (vaut « fermer », comme le retour).
  // Progression partagée par l'anneau des répétitions et celui de la récupération : glisse d'une valeur à l'autre
  // (~300 ms) au lieu de sauter quand l'un remplace l'autre.
  const anneauV = useRef(new Animated.Value(0)).current;
  const quitRef = useRef(onClose);
  const glisser = useGlisserPourFermer(() => quitRef.current());
  const glisserConfirm = useGlisserPourFermer(() => setConfirm(null));
  /** Confirmation : fenêtre maison sur le web (Alert y est muet, window.confirm peut être bloqué). */
  const ask = (title, text, buttons = []) => {
    if (Platform.OS !== 'web') {
      // Alerte native ouverte : la séance attend la réponse (voir « suspendu »).
      setAlerte(true);
      return askNative(
        title,
        text,
        buttons.map((b) => ({
          ...b,
          onPress: () => {
            setAlerte(false);
            if (b.onPress) b.onPress();
          },
        }))
      );
    }
    setConfirm({ title, text, buttons });
    return undefined;
  };
  const [busy, setBusy] = useState(false);
  // Musique de fond et voix du lecteur : même état que le lecteur plein écran, gardé sur l'appareil.
  const sound = muscuAudioAvailable();
  const sndPrefs = useSoundPrefs();
  const [player, setPlayer] = useState(false);
  // Exercice choisi (liste « Exercices » ou « Passer ») : gardé tant qu'il lui reste des séries.
  const [focus, setFocusState] = useState(null);
  const focusRef = useRef(null);
  const setFocus = useCallback((v) => {
    focusRef.current = v;
    setFocusState(v);
  }, []);
  const [openRow, setOpenRow] = useState(null); // série corrigée sur place : `${i}-${j}`
  const [why, setWhy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const hideToast = useCallback(() => setToast(null), []);
  const showToast = useCallback((msg, onUndo) => setToast({ id: Date.now(), msg, onUndo }), []);
  const [lastDone, setLastDone] = useState(null); // dernière série validée : { i, j, exId }
  // Échauffements faits : { `${séance}:${exId}`: nombre }, gardés hors de l'écran (seanceRegles.js) : la
  // séance rouverte reprend au bon endroit au lieu de reproposer les échauffements.
  const [wDone, setWDone] = useState(lireEchauffements);
  const [footH, setFootH] = useState(0);
  const scrollRef = useRef(null);
  // Bande de repos posée PAR-DESSUS la liste : la liste reçoit la même hauteur en haut et défile d'autant,
  // en même temps. Le contenu ne bouge donc pas à l'écran quand la bande apparaît, grandit (puces
  // d'effort, conseil de charge) ou disparaît ; ce qu'elle recouvre se lit en remontant la liste.
  const scrollY = useRef(0);
  const [bandH, setBandH] = useState(0);
  const [listH, setListH] = useState(0);
  const padTop = rest ? bandH : 0;
  const padPrev = useRef(0);
  useLayoutEffect(() => {
    const avant = padPrev.current;
    padPrev.current = padTop;
    if (avant === padTop || !scrollRef.current) return;
    const y = defilementBande(scrollY.current, avant, padTop);
    scrollY.current = y;
    try {
      scrollRef.current.scrollTo({ y, animated: false });
    } catch {
      // défilement impossible : la liste garde sa place, rien n'est perdu
    }
  }, [padTop]);
  // Série faite rouverte : l'éditeur qui s'ouvre sous elle est amené à l'écran (sinon caché sous « Valider »).
  const setListY = useRef(0);
  const editeurVu = useRef(null);
  const montrerEditeur = useCallback((k, y) => {
    if (editeurVu.current === k) return;
    editeurVu.current = k;
    try {
      if (scrollRef.current) scrollRef.current.scrollTo({ y: Math.max(0, setListY.current + y - ESPACE.xl), animated: true });
    } catch {
      // défilement impossible : l'éditeur reste ouvert à sa place
    }
  }, []);

  // Dernière version de la séance, pour des rappels stables.
  const ref = useRef(active);
  ref.current = active;
  const update = useCallback(
    (fn) => {
      const cur = ref.current;
      if (!cur) return;
      let next = cur;
      try {
        next = fn(cur);
      } catch {
        next = cur;
      }
      if (next && next !== cur) ref.current = setActive(next);
    },
    [setActive]
  );

  const startedAt = active ? active.startedAt : 0;
  const exKey = active ? active.exercises.map((x) => x.exId).join('|') : '';
  const lasts = useMemo(() => {
    const out = {};
    for (const x of active ? active.exercises : [])
      if (!(x.exId in out)) out[x.exId] = lastPerformance(log, x.exId, startedAt);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, startedAt, exKey]);
  // Deux dernières fois de chaque exercice : « Pourquoi cette charge ? ».
  const perfs = useMemo(() => {
    const out = {};
    for (const x of active ? active.exercises : [])
      if (!(x.exId in out)) out[x.exId] = recentPerformances(log, x.exId, 2, startedAt || Infinity);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, startedAt, exKey]);
  // Séances faites au total (sans flamme : la flamme veut dire « semaines d'affilée »).
  const nbSeances = useMemo(() => trainingStats(log).total, [log]);
  // Records des séances d'avant, lus une fois par séance : record battu en direct (pastille et vibration).
  const prevRecs = useMemo(() => records(log, startedAt || Infinity), [log, startedAt]);
  const [recordAt, setRecordAt] = useState(0);
  // Bas de l'en-tête de séance (mesuré) : la pastille « Nouveau record » se pose dessous, jamais sur la croix.
  const [basEntete, setBasEntete] = useState(0);
  useEffect(() => {
    if (!recordAt) return undefined;
    const id = setTimeout(() => setRecordAt(0), 1500);
    return () => clearTimeout(id);
  }, [recordAt]);
  /** Série validée : petite vibration, ou pastille « Nouveau record » et vibration plus longue. -> son joué. */
  const feedback = useCallback(
    (cur, i, j, kg, reps) => {
      const x = cur && cur.exercises[i];
      if (!x) return;
      const ex = exerciseById(x.exId);
      const earlier = [];
      cur.exercises.forEach((e, n) => {
        if (e.exId !== x.exId) return;
        e.sets.forEach((st, m) => {
          if (st.done && !(n === i && m === j))
            earlier.push({ kg: inheritedKg(e, m), reps: st.reps });
        });
      });
      if (beatsRecord(prevRecs.get(x.exId), earlier, kg, reps, !!ex && ex.unit === 'sec')) {
        buzzRecord();
        setRecordAt(Date.now());
        // record battu : la fanfare remplace le son de série (pas de doublon)
        jouerSon('record');
        return 'record';
      }
      tapSet();
      const son = j === x.sets.length - 1 ? 'serie_derniere' : 'serie_validee';
      jouerSon(son);
      return son;
    },
    [prevRecs]
  );
  // Écran allumé pendant toute la séance (lecteur compris), libéré à la réduction, à la fin et au bilan.
  const awake = !!active && !summary;
  useEffect(() => {
    if (!awake) return undefined;
    keepScreenAwake(true, 'muscu');
    return () => keepScreenAwake(false, 'muscu');
  }, [awake]);

  /* ----------------------------------------- disques ----------------------------------------- */

  // Lieu de la séance : charges réalisables (haltères, barre, disques) d'après le matériel.
  const where = whereOf(active);
  const owned = ownedFor(active);
  const snap = useMemo(() => snapFor(where), [snapFor, where]);
  // Charge toujours proposée par l'app : une série chargée sans charge (séance reprise d'avant les charges
  // de départ, exercice ajouté, journal sans charge) prend la charge de départ calée sur le matériel.
  useEffect(() => {
    if (!active) return;
    const filled = fillLoads(active, profile, snap);
    if (filled !== active) update(() => filled);
  }, [active, profile, snap, update]);
  /** Aide d'une charge : valeur réalisable si elle diffère, disques d'un côté. */
  const plateHint = (exId, kg) => {
    const none = { possible: null, possibleTxt: '', sideTxt: '', plates: [] };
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
      out.plates = l.perSide;
      out.sideTxt =
        ex && ex.equip === 'halteres'
          ? t('muscu.v2_sideDumbbell', { list })
          : t('muscu.av_wk_side', { list });
    }
    return out;
  };
  /** Pour le lecteur : disques par côté et « Précédent » avec l'écart, d'une série (charge, répétitions). */
  const setInfo = (exId, kg, reps) => {
    const ex = exerciseById(exId);
    const last = lasts[exId];
    const top = last ? topSet(last.sets) : null;
    const d = prevDelta(top, kg, reps);
    let deltaTxt = '';
    if (d && top.kg > 0 && d.kg > 0) deltaTxt = t('muscu.seance_delta_kg', { n: fmt(d.kg, 2) });
    else if (d && d.kg === 0 && d.reps > 0) deltaTxt = t('muscu.seance_delta_reps', { n: d.reps });
    return {
      sideTxt: plateHint(exId, kg).sideTxt,
      prevTxt: top ? t('muscu.seance_prev', { last: setLine(t, fmt, top, ex) }) : '',
      deltaTxt,
    };
  };

  /* ----------------------------------------- séries ----------------------------------------- */

  const total = active ? active.exercises.reduce((n, x) => n + x.sets.length, 0) : 0;
  const done = active
    ? active.exercises.reduce((n, x) => n + x.sets.filter((st) => st.done).length, 0)
    : 0;

  const doFinish = async () => {
    setBusy(true);
    setRest(null);
    try {
      const r = await finish();
      if (r && r.error) {
        // Écriture impossible : la séance reste ouverte, toutes les séries sont gardées.
        ask(t('muscu.wk_save_error_title'), t('muscu.wk_save_error_text'), [
          { text: 'OK', style: 'cancel' },
        ]);
      } else if (!r || r.empty) onClose();
      else setSummary(r);
    } catch {
      ask(t('muscu.wk_save_error_title'), t('muscu.wk_save_error_text'), [
        { text: 'OK', style: 'cancel' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const cursor = findCursor(active, focus);
  const cx = cursor && active.exercises[cursor.i];
  const cstRaw = cx && cx.sets[cursor.j];
  const cst = cstRaw && { ...cstRaw, kg: inheritedKg(cx, cursor.j) };
  const cex = cx && exerciseById(cx.exId);
  // Rythme des répétitions, partagé avec le lecteur : une boucle de l'animation = une répétition.
  const [tempo, changeTempo] = useTempo(cex);

  // Échauffement automatique : premier polyarticulaire à la barre ou à la machine, avant sa première série
  // (rien d'enregistré : il ne compte ni dans le volume ni dans les records).
  const wIdx = reg.warmup && active ? warmupIndex(active) : -1;
  const wx = wIdx >= 0 ? active.exercises[wIdx] : null;
  const wKg = wx ? inheritedKg(wx, 0) : 0;
  const wExId = wx ? wx.exId : null;
  const wSets = useMemo(
    () => (wExId ? warmupSets(wKg, exerciseById(wExId), snap) : []),
    [wExId, wKg, snap]
  );
  const wKey = active && wExId ? `${active.id}:${wExId}` : '';
  const wCount = wDone[wKey] || 0;
  const inWarm = !!cursor && cursor.i === wIdx && wCount < wSets.length;
  const wCur = inWarm ? wSets[wCount] : null;

  // Séance sonore (services/muscuAudio.js), ouverte tant que la séance est à l'écran : musique de fond, voix
  // et repères rythmiques, seulement pendant la série en cours (coupés au repos, à la pause, à la réduction,
  // à la fin et à l'abandon). Lecteur plein écran ouvert : c'est lui qui pilote la musique.
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  // Feuille, choix d'exercice ou confirmation ouverte : rien n'avance derrière (ni série, ni repos). Distinct de
  // « paused » pour ne pas écraser la pause voulue par l'utilisateur.
  const feuilleVisible = !!sheet && (sheet.i === undefined || !!(active && active.exercises[sheet.i]));
  const suspendu = !!(quitter || feuilleVisible || picker || confirm || alerte);
  const suspenduRef = useRef(false);
  suspenduRef.current = suspendu;
  useEffect(() => {
    setRest((r) => suspendreRepos(r, suspendu, Date.now()));
  }, [suspendu]);
  // Séance lancée avec « Commencer » sur la vidéo (demande du 16/12) : gardé d'une série et d'un exercice à
  // l'autre, tout s'enchaîne seul jusqu'à la fin (doitLancerSeule). Jamais rien tout seul avant.
  const [enchainement, setEnchainement] = useState(false);
  const enchainementRef = useRef(false);
  enchainementRef.current = enchainement;
  useEffect(() => {
    beginSoundSession();
    return () => endSoundSession();
  }, []);
  // Début de séance (écran portrait) : un seul son, pour une séance tout juste lancée (pas à la reprise).
  const activeId = active ? active.id : null;
  useEffect(() => {
    if (!activeId || !startedAt || debutsJoues.has(activeId)) return;
    debutsJoues.add(activeId);
    if (Date.now() - startedAt < DEBUT_RECENT_MS) jouerSon('debut_seance');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);
  const hasCursor = !!cursor;
  const ended = !!summary;
  const regleSon = {
    dispo: sound,
    pret: sndPrefs.ready,
    enSerie: hasCursor && !ended && !rest,
    enPause: paused,
  };
  const bgMusicOn = sonPendantSerie({ ...regleSon, reglage: sndPrefs.music });
  useEffect(() => {
    if (player) return;
    setBgMusic(bgMusicOn);
  }, [player, bgMusicOn]);
  useEffect(() => {
    if (paused) stopAll();
  }, [paused]);
  // Début du repos : la voix déjà lancée (compte des répétitions) et la musique se taisent tout de suite.
  const enRepos = !!rest;
  useEffect(() => {
    if (enRepos) stopAll();
  }, [enRepos]);
  const voiceOn = useRef(false);
  voiceOn.current = sonPendantSerie({ ...regleSon, reglage: sndPrefs.voice });

  // Horloge des répétitions : une boucle de l'animation = une répétition ; elle fait avancer le compteur,
  // l'image et la voix (« un » au départ de l'aller, « deux » au départ du retour). Elle part avec « Commencer »
  // sur la vidéo puis seule à chaque série (lib/menus/muscuSerieAuto.js) : la série se valide seule à la dernière répétition. Compteur
  // automatique du réglage (option, coupé par défaut) : elle part seule et s'arrête à la cible, l'utilisateur
  // valide. Exercices en secondes : jamais d'horloge (minuteur, sans voix).
  // Séance lancée : l'échauffement (sa cible) et l'exercice en secondes (minuteur, une « répétition » par
  // seconde, sans voix) passent aussi par l'horloge et se valident seuls.
  const cSec = !!cex && cex.unit === 'sec';
  const repKey = cursor ? (inWarm ? `w${wCount}-${cursor.i}` : `${cursor.i}-${cursor.j}`) : 'fin';
  const repTarget = inWarm && wCur ? wCur.reps : cx && cst ? targetOf(cx, cst) : 0;
  const repMs = cSec ? 1000 : tempo;
  // Longue durée (course, vélo...) : le temps continue écran éteint, compté en minutes.
  const longue = cSec && !inWarm && dureeLongue(repTarget);
  const cAnim = cx ? animFor(cx.exId) : null;
  const animN = (cAnim && cAnim.count) || 0;
  const [reps, setReps] = useState({ key: null, n: 0 });
  const repCount = reps.key === repKey ? reps.n : 0;
  // Série lancée (« Commencer » ou enchaînement) : clé de la série (`${i}-${j}`), oubliée à la validation.
  const [serieLancee, setSerieLancee] = useState(null);
  const lancee = !!cursor && serieLancee === repKey;
  const clockOn =
    (lancee || (reg.autoReps && !inWarm && !cSec)) && !!cursor && !rest && !ended && repTarget > 0;
  const repRunning = clockOn && !paused && !suspendu && !player && repCount < repTarget;
  const [fi, setFi] = useState(0);
  const clockRef = useRef({ start: 0, frac: 0, key: null });
  const repCountRef = useRef(0);
  repCountRef.current = repCount;
  useEffect(() => {
    if (!repRunning) return undefined;
    const c = clockRef.current;
    if (c.key !== repKey) {
      c.key = repKey;
      c.frac = 0;
      setFi(0);
      // Début de série : bip aigu avec le premier aller (minuteur en secondes : sans voix).
      if (voiceOn.current && !cSec) playBeat('tac');
    }
    c.start = Date.now() - c.frac * repMs;
    const step = animN && !cSec ? Math.min(100, repMs / animN) : 100;
    let lastTick = Date.now();
    const id = setInterval(() => {
      const t0 = Date.now();
      // Minuterie suspendue (écran verrouillé) : le temps passé hors de l'app ne compte aucune répétition.
      if (!longue && t0 - lastTick > Math.max(1500, step * 4)) c.start += t0 - lastTick - step;
      lastTick = t0;
      // Pas de bip aigu après le dernier retour : la série est finie (pasSerie).
      const r = pasSerie({
        start: c.start,
        frac: c.frac,
        now: t0,
        tempo: repMs,
        count: repCountRef.current,
        target: repTarget,
      });
      if (r.beat && voiceOn.current && !cSec) playBeat(r.beat);
      // Dernière répétition finie : triple bip, une seule fois.
      if (r.bipFin && voiceOn.current && !cSec) playBeat('fin');
      const fait = r.count - repCountRef.current;
      c.start = r.start;
      c.frac = r.frac;
      if (fait > 0) {
        repCountRef.current = r.count;
        setReps((p) => ({
          key: repKey,
          n: Math.min(repTarget, (p.key === repKey ? p.n : 0) + fait),
        }));
      }
      if (animN && !cSec) setFi(Math.min(animN - 1, Math.floor(r.frac * animN)));
    }, step);
    return () => {
      clearInterval(id);
      c.frac = Math.min(0.999, Math.max(0, (Date.now() - c.start) / repMs));
    };
  }, [repRunning, repKey, repMs, cSec, animN, repTarget, longue]);
  // App quittée ou écran verrouillé pendant une série : pause.
  useEffect(() => {
    if (!repRunning || longue) return undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') setPaused(true);
    });
    return () => {
      if (sub && sub.remove) sub.remove();
    };
  }, [repRunning, longue]);
  /** Répétition faite : compte tout de suite (sans dépasser la cible) et recale l'horloge. */
  const onRepDone = () => {
    if (!repRunning || cSec) return;
    const c = clockRef.current;
    c.start = Date.now();
    c.frac = 0;
    setFi(0);
    // Dernière répétition comptée à la main : triple bip, comme à l'horloge.
    if (repCountRef.current + 1 >= repTarget && voiceOn.current) playBeat('fin');
    setReps((p) => ({ key: repKey, n: Math.min(repTarget, (p.key === repKey ? p.n : 0) + 1) }));
  };
  const repsReached = clockOn && repCount >= repTarget;
  /** Retour du plein écran : la série continue au compte atteint là-bas (même série), pas à l'ancien. */
  const repKeyRef = useRef(repKey);
  repKeyRef.current = repKey;
  const reprendreCompte = useCallback((k, n) => {
    if (k !== repKeyRef.current) return;
    setReps((p) => (p.key === k && p.n === n ? p : { key: k, n }));
  }, []);

  const startRest = (sec, fromI, warm) => {
    const at = Date.now();
    // Séance lancée et en pause (série finie à la main) : le repos part figé, il repart avec « Reprendre ».
    const r = { end: at + sec * 1000, total: sec, fromI, at, warm: !!warm };
    const fige = gelerRepos(r, enchainementRef.current && pausedRef.current, at);
    setRest(suspenduRef.current ? suspendreRepos(fige, true, at) : fige);
    return at;
  };
  // Début du repos après une série validée : « debut_repos » part une fois le son de série (ou la fanfare
  // du record) fini, jamais par-dessus ; annulé si le repos est passé, remplacé ou l'écran démonté avant.
  const restRef = useRef(rest);
  restRef.current = rest;
  const sonReposRef = useRef(null);
  useEffect(() => () => clearTimeout(sonReposRef.current), []);
  const sonDebutRepos = (at, apres) => {
    clearTimeout(sonReposRef.current);
    sonReposRef.current = setTimeout(
      () => {
        sonReposRef.current = null;
        // Repos figé (séance en pause) : pas de « debut_repos ».
        const r = restRef.current;
        if (r && r.at === at && r.gel == null) jouerSon('debut_repos');
      },
      (apres ? dureeSon(apres) : 0) + 80
    );
  };

  // Bouton « Valider » qui s'enfonce (0,96) puis revient en ressort ; rien si les animations sont réduites.
  const reduitAnim = useMouvementReduit();
  const enfonce = useRef(new Animated.Value(1)).current;
  const animEnfonce = useRef(null);
  const enfoncer = () => {
    if (animEnfonce.current) animEnfonce.current.stop();
    if (reduitAnim !== false) {
      enfonce.setValue(1);
      return;
    }
    animEnfonce.current = Animated.sequence([
      Animated.timing(enfonce, { toValue: 0.96, duration: 80, useNativeDriver: true }),
      Animated.spring(enfonce, { toValue: 1, ...RESSORT, useNativeDriver: true }),
    ]);
    animEnfonce.current.start();
  };
  useEffect(
    () => () => {
      if (animEnfonce.current) animEnfonce.current.stop();
    },
    []
  );

  /** Séance sans le temps gardé de la série `cle` (validée, rouverte ou remise à zéro). */
  const sansChrono = (c, cle) => {
    if (!c.chrono || c.chrono.k !== cle) return c;
    const { chrono: _oublie, ...reste } = c;
    return reste;
  };

  /**
   * Valide la série (i, j) avec ses valeurs (réglées avec − / +), puis repos ou fin de séance.
   * `faites` : répétitions ou secondes réellement comptées d'une série arrêtée avant la cible.
   */
  const validate = (i, j, faites) => {
    const cur = ref.current;
    const x = cur && cur.exercises[i];
    const st = x && x.sets[j];
    if (!st || st.done) return;
    const sonSerie = feedback(cur, i, j, inheritedKg(x, j), faites || targetOf(x, st));
    update((c) =>
      sansChrono(
        validateSet(faites ? setRepsAt(c, i, j, faites, repMaxOf(x)) : c, i, j),
        `${x.exId}:${j}`
      )
    );
    setSerieLancee(null);
    setLastDone({ i, j, exId: x.exId });
    setOpenRow(null);
    setWhy(false);
    succes(); // fin de série : retour haptique de réussite
    Keyboard.dismiss();
    const nxt = findCursor(ref.current, focusRef.current);
    if (!nxt) {
      doFinish();
      return;
    }
    // Superset : repos court d'un membre au suivant dans le même tour, repos complet en fin de tour.
    sonDebutRepos(startRest(restAfter(ref.current, i, j, nxt), i, false), sonSerie);
    setTimeout(() => scrollRef.current && scrollRef.current.scrollTo({ y: 0, animated: true }), 80);
  };

  const onDonePress = (faites) => {
    // Double appui sur « Valider » : le second (juste après la série validée) est ignoré (seanceRegles.js).
    const action = actionValider({ cursor, busy, rest, inWarm });
    if (action === 'rien') return;
    enfoncer();
    if (action === 'echauffement') {
      tapSet();
      // dernière série d'échauffement : petit ding (rien pour les précédentes)
      if (wCount + 1 >= wSets.length) jouerSon('echauffement_fini');
      setWDone(noterEchauffements(wKey, wCount + 1));
      startRest(wCount + 1 < wSets.length ? 45 : 60, cursor.i, true);
      return;
    }
    // Exercice chargé sans charge (séance reprise d'avant les charges de départ) : charge de départ posée.
    if (cex && needsLoad(cex) && !(cst.kg > 0)) {
      const filled = fillLoads(ref.current, profile, snap);
      if (filled !== ref.current) update(() => filled);
    }
    // Appelé aussi par un bouton (événement en argument) : seul un nombre est un compte partiel.
    validate(cursor.i, cursor.j, typeof faites === 'number' ? faites : undefined);
  };
  const skipWarm = () => setWDone(noterEchauffements(wKey, wSets.length));
  // Bouton principal : validation manuelle (« Valider la série », finir plus tôt) ; le départ est sur la vidéo.
  const bouton = cursor
    ? boutonSerie({ inWarm, sec: cSec, auto: reg.autoReps, lancee, target: repTarget })
    : 'valider';
  /**
   * Lance la série en cours : l'horloge part de zéro (« un » tout de suite), le repos éventuel s'arrête.
   * Compteur automatique déjà parti sur cette série (enchaînement) : il continue, sans second « un ».
   */
  const lancerSerie = (remettre) => {
    if (remettre || !clockOn) {
      clockRef.current.key = null;
      repCountRef.current = 0;
      setReps({ key: repKey, n: 0 });
    }
    setRest(null);
    setSerieLancee(repKey);
  };
  /** ⏮ sur une série entamée : elle repart de zéro ; en pause, elle reste en pause jusqu'à « Reprendre ». */
  const recommencerSerie = () => {
    const c = clockRef.current;
    c.start = Date.now();
    c.frac = 0;
    if (!repRunning) c.key = null;
    else if (voiceOn.current && !cSec) playBeat('tac');
    repCountRef.current = 0;
    setFi(0);
    setReps({ key: repKey, n: 0 });
    tapSet();
  };
  /** « Commencer » sur la vidéo : la séance est lancée et s'enchaîne seule jusqu'à la fin. */
  const commencer = () => {
    // Double appui sur « Valider » : le second ne lance pas la série suivante (même règle que « Valider »).
    if (actionValider({ cursor, busy, rest, inWarm }) === 'rien') return;
    tapSet();
    setEnchainement(true);
    setPaused(false);
    lancerSerie(true);
  };
  /** Pause / Reprendre (bouton de la vidéo et boutons « Pause ») : fige l'horloge, la voix et le repos. */
  const basculerPause = () => {
    const p = !pausedRef.current;
    pausedRef.current = p;
    setPaused(p);
    setRest((r) => gelerRepos(r, p, Date.now()));
  };
  // Compteur automatique du réglage déjà parti : la vidéo montre « Pause » / « Reprendre », pas « Commencer ».
  const etatVideo = boutonVideo({ enchainement, paused, enCours: clockOn });
  const onBoutonVideo = etatVideo === 'commencer' ? commencer : basculerPause;
  // Séance lancée : fin du repos, série ou exercice suivant, échauffement, minuteur en secondes : la série
  // à faire part seule (avec la voix), jamais en pause ni lecteur plein écran ouvert.
  const lanceSeule = doitLancerSeule({
    enchainement,
    paused: paused || suspendu,
    rest,
    ended,
    hasCursor: !!cursor && repTarget > 0,
    busy,
    lancee,
    player,
  });
  const lancerRef = useRef(lancerSerie);
  lancerRef.current = lancerSerie;
  useEffect(() => {
    if (lanceSeule) lancerRef.current(false);
  }, [lanceSeule, repKey]);
  // Longue série (course, vélo...) : son temps est gardé avec la séance en cours, pour le retrouver après
  // « Reprendre plus tard » ou un arrêt de l'app. En marche : heure de départ (le temps court écran éteint).
  const cleChrono = longue && cx ? `${cx.exId}:${cursor.j}` : '';
  // En plein écran, c'est le lecteur qui compte : la série court aussi.
  const court =
    repRunning || (player && enchainement && !paused && repCount > 0 && repCount < repTarget);
  const palier = court ? Math.floor(repCount / 10) : repCount;
  useEffect(() => {
    if (!cleChrono || reps.key !== repKey) return;
    update((c) => {
      if (!court && !repCount) return sansChrono(c, cleChrono);
      const depart = court ? { depuis: Date.now() - repCount * 1000 } : {};
      return { ...c, chrono: { k: cleChrono, sec: repCount, ...depart } };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleChrono, court, palier, reps.key]);
  // Retour sur cette série : le temps gardé revient, en pause (« Reprendre »). Jamais à la cible : rien n'est
  // validé tout seul à la réouverture. Après l'enchaînement ci-dessus : il ne doit pas repartir de zéro.
  useEffect(() => {
    const ch = active && active.chrono;
    if (!cleChrono || !ch || ch.k !== cleChrono || reps.key === repKey) return;
    const ecoule = ch.depuis ? Math.floor((Date.now() - ch.depuis) / 1000) : 0;
    const n = Math.min(Math.max(ch.sec, ecoule), repTarget - 1);
    if (!(n > 0)) return;
    clockRef.current = { start: 0, frac: 0, key: repKey };
    repCountRef.current = n;
    setReps({ key: repKey, n });
    setSerieLancee(repKey);
    pausedRef.current = true;
    setPaused(true);
    setEnchainement(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleChrono, repKey]);
  // Série lancée : la dernière répétition comptée la valide seule (même chemin que « Valider la série »).
  const onDoneRef = useRef(onDonePress);
  onDoneRef.current = onDonePress;
  const valideSeule = doitValiderSeule({ lancee, clockOn, count: repCount, target: repTarget });
  useEffect(() => {
    if (valideSeule) onDoneRef.current();
  }, [valideSeule]);

  /** Charge d'une série avec − / + (palier du matériel). */
  const stepKgAt = (i, j, dir) => {
    const x = ref.current && ref.current.exercises[i];
    if (!x || !x.sets[j]) return;
    const ex = exerciseById(x.exId);
    update((c) => setKgAt(c, i, j, stepKg(inheritedKg(x, j), dir, ex, snap)));
  };
  const typeKgAt = (i, j, v) => update((c) => setKgAt(c, i, j, v));
  const repMaxOf = (x) => {
    const ex = x && exerciseById(x.exId);
    return ex && ex.unit === 'sec' ? secMax(ex) : 100;
  };
  const stepRepsAt = (i, j, dir) => {
    const x = ref.current && ref.current.exercises[i];
    if (!x || !x.sets[j]) return;
    const max = repMaxOf(x);
    update((c) => setRepsAt(c, i, j, stepReps(targetOf(x, x.sets[j]), dir, max > 100, max), max));
  };
  const typeRepsAt = (i, j, v) => {
    const x = ref.current && ref.current.exercises[i];
    update((c) => setRepsAt(c, i, j, v, repMaxOf(x)));
  };
  const pickEffort = (i, j, e) => update((c) => setEffort(c, i, j, e));

  const restAdd = useCallback(
    (d) =>
      setRest((r) => {
        if (!r) return r;
        // Repos en pause : le temps restant figé change, il repart à la reprise.
        if (r.gel != null) {
          const gel = r.gel + d * 1000;
          if (gel <= 500) return null;
          return { ...r, gel, total: Math.max(d > 0 ? r.total + d : r.total, gel / 1000) };
        }
        const end = r.end + d * 1000;
        // −15 s au-delà de la fin : le repos est fini.
        if (end <= Date.now() + 500) return null;
        const left = (end - Date.now()) / 1000;
        return { ...r, end, total: Math.max(d > 0 ? r.total + d : r.total, left) };
      }),
    []
  );
  const restStop = useCallback(() => setRest(null), []);

  /* ----------------------------------------- exercices ----------------------------------------- */

  /** Exercice choisi dans la liste : ses séries passent tout de suite. */
  const jumpTo = (i) => {
    setFocus(i);
    setSheet(null);
    setOpenRow(null);
    setWhy(false);
    setNoteOpen(false);
  };
  /** « Passer » : l'exercice suivant qui a des séries à faire ; celui-ci reste dans la liste, pour plus tard. */
  const skipEx = (i) => {
    const k = skipTarget(ref.current, i);
    setSheet(null);
    if (k === null) {
      showToast(t('muscu.sx.skip_none', 'Aucun autre exercice à faire'));
      return;
    }
    jumpTo(k);
    // Plus de bandeau « Passé : … À reprendre dans « Exercices » » (retiré à la demande du 16/12).
  };
  /** « Passer » un exercice qui n'est pas en cours : placé en fin de séance, à faire après les autres. */
  const passerEnFin = (i) => {
    const x = ref.current && ref.current.exercises[i];
    if (!x) return;
    update((c) => moveExerciseToEnd(c, i));
    const f = focusRef.current;
    if (f !== null && f !== undefined && f > i) setFocus(f - 1);
    setOpenRow(null);
    setSheet(null);
    showToast(t('muscu.sx.passeFin', { defaultValue: 'Passé : {{name}}. Placé en fin de séance', name: exName(x.exId) }));
  };
  const moveEx = (i, dir) => {
    const k = i + (dir < 0 ? -1 : 1);
    update((c) => moveExercise(c, i, dir));
    const f = focusRef.current;
    if (f === i) setFocus(k);
    else if (f === k) setFocus(i);
  };
  const addSetTo = (i) => update((c) => addSet(c, i));
  const removeSetAt = (i, j) => {
    const r = removeSet(ref.current, i, j);
    if (!r.undo) return;
    update(() => r.session);
    setOpenRow(null);
    showToast(t('muscu.sx.set_removed', 'Série retirée'), () =>
      update((c) => undoRemoveSet(c, r.undo))
    );
  };
  /** « Refaire la série » : une série faite redevient à faire ; en pause, elle attend « Reprendre » ou « Commencer ». */
  const refaireSerie = (i, j) => {
    const x = ref.current && ref.current.exercises[i];
    update((c) => sansChrono(reopenSet(c, i, j), `${x && x.exId}:${j}`));
    setRest(null);
    setSerieLancee(null);
    // Compte de la première fois oublié (même clé de série) : elle repart de zéro.
    clockRef.current.key = null;
    setReps({ key: null, n: 0 });
    setFi(0);
    // En pause seulement si la suite partirait seule : sinon rien ne proposerait « Reprendre » et la musique resterait coupée.
    if (enchainementRef.current || reg.autoReps) {
      pausedRef.current = true;
      setPaused(true);
    }
    jumpTo(i);
    tapSet();
  };
  /** « Retirer une série » du menu : la dernière à faire (sinon la dernière). */
  const removeLastSet = (i) => {
    const x = ref.current && ref.current.exercises[i];
    if (!x) return;
    let j = -1;
    for (let n = x.sets.length - 1; n >= 0; n--)
      if (!x.sets[n].done) {
        j = n;
        break;
      }
    removeSetAt(i, j >= 0 ? j : x.sets.length - 1);
  };
  // Retirer : tout de suite, avec « Annuler » pendant 10 s. Les séries déjà faites restent au journal.
  const removeExAt = (i) => {
    const cur = ref.current;
    const r = removeExercise(cur, i);
    setSheet(null);
    if (!r.undo) return;
    const name = exName(cur.exercises[i].exId);
    update(() => r.session);
    setOpenRow(null);
    const f = focusRef.current;
    if (r.undo.kind === 'whole' && f !== null) setFocus(f === i ? null : f > i ? f - 1 : f);
    showToast(t('muscu.sx.removed', { defaultValue: 'Retiré : {{name}}', name }), () => {
      update((c) => undoRemoveExercise(c, r.undo));
      const g = focusRef.current;
      if (r.undo.kind === 'whole' && g !== null && g >= i) setFocus(g + 1);
    });
  };
  // Remplacer : même nombre de séries ; les séries déjà faites restent visibles sous l'ancien exercice.
  const replaceAt = (i, exId) => {
    const nx = sessionExercise(log, exId, profile.goal, snap, profile);
    const cur = ref.current;
    const old = cur && cur.exercises[i];
    setSheet(null);
    if (!nx || !old) return;
    const hadDone = old.sets.some((st) => st.done);
    const next = replaceExercise(cur, i, nx);
    if (next === cur) {
      showToast(t('muscu.sx.full', 'Séance pleine : retirez d’abord un exercice'));
      return;
    }
    update(() => next);
    setOpenRow(null);
    const f = focusRef.current;
    if (hadDone && f !== null && f >= i) setFocus(f + 1);
    if (hadDone)
      showToast(
        t('muscu.sx.replaced_kept', {
          defaultValue: 'Séries faites gardées sous {{name}}',
          name: exName(old.exId),
        })
      );
  };
  const addEx = (exId) => {
    const nx = sessionExercise(log, exId, profile.goal, snap, profile);
    if (nx) update((cur) => addExercise(cur, nx));
  };

  /** Effort de la dernière série validée et conseil pour la suite (un toucher l'applique). */
  const ld = lastDone;
  const ldx =
    ld && active && active.exercises[ld.i] && active.exercises[ld.i].exId === ld.exId
      ? active.exercises[ld.i]
      : null;
  const ldst = ldx && ldx.sets[ld.j] && ldx.sets[ld.j].done ? ldx.sets[ld.j] : null;
  const ldEffort = ldst ? effortOfSet(ldst) : null;
  const ldFini = !!ldx && ldx.sets.length > 0 && ldx.sets.every((st) => st && st.done);
  const ldNext = ldx ? firstUndone(ldx) : -1;
  const ldKg = ldst ? inheritedKg(ldx, ld.j) : 0;
  let advice = null;
  if (ldst && ldEffort && ldNext >= 0) {
    const lo = ldx.repsMin || ldst.reps;
    const a = effortAdvice({
      effort: ldEffort,
      reps: ldst.reps,
      target: ldEffort === 'hard' ? lo + 1 : lo,
      kg: ldKg,
      ex: exerciseById(ldx.exId),
      snap,
    });
    // Charge de la suite déjà changée à la main : pas de conseil.
    if (a && Math.abs(inheritedKg(ldx, ldNext) - ldKg) < 0.05) advice = a;
  }
  const applyAdvice = () => {
    if (!advice || !ld) return;
    const { i } = ld;
    const j = ldNext;
    const before = ldKg;
    update((c) => setKgAt(c, i, j, advice.kg));
    showToast(
      t('muscu.sx.advice_done', { defaultValue: 'Séries suivantes à {{kg}} kg', kg: fmt(advice.kg, 2) }),
      () => update((c) => setKgAt(c, i, j, before))
    );
  };

  /* ----------------------------------------- fin ----------------------------------------- */

  const onFinish = () => {
    Keyboard.dismiss();
    setSheet(null);
    if (!done) {
      ask(t('muscu.wk_empty_title'), t('muscu.wk_empty_text'), [
        { text: t('muscu.wk_cancel'), style: 'cancel' },
        { text: t('muscu.wk_finish'), style: 'destructive', onPress: doFinish },
      ]);
    } else if (done < total) {
      // Fenêtre maison avec anneau de l'avancée (choix B du 16/12), sur toutes les plateformes, plus l'alerte Apple.
      setConfirm({
        anneau: { done, total },
        title: t('muscu.wk_finish_ring_title'),
        text: t('muscu.wk_finish_ring_text', { count: total - done }),
        buttons: [
          { text: t('muscu.wk_keep_going'), style: 'cancel' },
          { text: t('muscu.wk_finish_anyway'), onPress: doFinish },
        ],
      });
    } else doFinish();
  };

  const onDiscard = () => {
    setSheet(null);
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
  };

  // Croix, poignée du haut et retour Android. Séance pas entamée : fermée et oubliée, sans question (rien à
  // perdre, plus de « Séance en cours » fantôme). Entamée ou séries notées : feuille du bas
  // FeuilleQuitter, « Reprendre plus tard » (la séance reste enregistrée sur l'appareil), « Abandonner la
  // séance » (seul choix qui efface) ou « Continuer la séance » (ferme la feuille).
  const onQuit = () => {
    Keyboard.dismiss();
    if (summary || !active) {
      onClose();
      return;
    }
    // Série lancée, temps ou échauffement noté, séance ouverte depuis plus de 2 minutes : on demande avant.
    const entamee =
      serieLancee !== null ||
      repCount > 0 ||
      wCount > 0 ||
      !!active.chrono ||
      (startedAt > 0 && Date.now() - startedAt > 120000);
    if (!done && entamee) {
      setSheet(null);
      setQuitter(true);
      return;
    }
    if (!done) {
      setRest(null);
      discard();
      onClose();
      return;
    }
    setSheet(null);
    setQuitter(true);
  };
  const quitterPlusTard = () => {
    if (!personneId) noterPlusTard(active && active.id);
    setQuitter(false);
    onClose();
  };
  const quitterAbandon = () => {
    setQuitter(false);
    setRest(null);
    discard();
    onClose();
  };
  quitRef.current = onQuit;

  // Repos passé au plein écran puis rendu au retour : un seul écran le tient à la fois (une seule minuterie, un
  // seul son, une seule notification de fin).
  const reposPlein = useRef(null);
  const noterReposPlein = useCallback((r) => {
    reposPlein.current = r;
  }, []);
  const openPlayer = () => {
    reposPlein.current = rest;
    setRest(null);
    if (onOpenPlayer) onOpenPlayer();
    else setPlayer(true);
  };
  const fermerPlayer = () => {
    const r = reposPlein.current;
    // Repos d'une série validée en plein écran : « Ressenti ? » porte sur elle, pas sur la dernière du portrait.
    const x = r && r.fromJ !== undefined && ref.current ? ref.current.exercises[r.fromI] : null;
    if (x) setLastDone({ i: r.fromI, j: r.fromJ, exId: x.exId });
    setRest(r);
    // Série commencée en plein écran : elle continue au retour, au même compte.
    if (repCount > 0 && repCount < repTarget) setSerieLancee(repKey);
    setPlayer(false);
  };
  const playerCursor = useCallback((a) => findCursor(a, focusRef.current), []);

  if (summary)
    return (
      <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onClose}>
        <Animated.View style={[s.screen, glisser.style]}>
          <Summary result={summary} onClose={onClose} insets={insets} />
          <ZoneFermer
            glisser={glisser}
            label={t('common.close')}
            style={[s.zoneResume, { top: insets.top + 4 }]}
          />
        </Animated.View>
      </Modal>
    );
  if (!active) return null;

  const openMusic = (m) => {
    setSheet(null);
    Linking.openURL(m.app).catch(() => Linking.openURL(m.web).catch(() => {}));
  };

  /* ----------------------------------------- affichage ----------------------------------------- */

  const exCount = active.exercises.length;
  const sheetX = sheet && sheet.i !== undefined ? active.exercises[sheet.i] : null;
  const sheetEx = sheetX && exerciseById(sheetX.exId);
  const sec = !!cex && cex.unit === 'sec';
  const last = cx ? lasts[cx.exId] : null;
  const lastTop = last
    ? last.sets.reduce((b, st) => (!b || (st.kg || 0) > (b.kg || 0) ? st : b), null)
    : null;
  // Première fois : la charge affichée est la charge de départ calculée par l'app. Conseil montré seulement
  // avant la première série validée de l'exercice (ensuite il n'apprend plus rien et resterait affiché).
  const noLoad = !!cex && (cex.bw || cex.equip === 'elastique');
  const premiereSerie = !!cx && !cx.sets.some((st) => st && st.done);
  let lastTxt = !premiereSerie
    ? ''
    : cst && cst.kg > 0
      ? t('muscu.wk_last_start_ajuster', 'Charge de départ calculée pour vous. Trop lourd ? Ajustez-la avec − et +.')
      : sec
        ? t('muscu.wk_last_first_sec')
        : noLoad
          ? t('muscu.wk_last_first_bw')
          : t('muscu.wk_last_none');
  if (lastTop && cst) {
    const line = setLine(t, fmt, lastTop, cex);
    const r = targetOf(cx, cst);
    if ((cst.kg || 0) > (lastTop.kg || 0))
      lastTxt = t('muscu.av_wk_last_up', {
        last: line,
        diff: fmt((cst.kg || 0) - (lastTop.kg || 0), 2),
      });
    else if (r > lastTop.reps) lastTxt = t('muscu.av_wk_last_more', { last: line });
    else lastTxt = t('muscu.av_wk_last_same', { last: line });
  }
  // « Pourquoi cette charge ? » : une phrase.
  const whyInfo =
    cx && cst && !inWarm
      ? explainLoad({
          perfs: perfs[cx.exId],
          planned: { repsMin: cx.repsMin, repsMax: cx.repsMax, sets: cx.sets.length },
          ex: cex,
          kg: cst.kg,
          fit: (kg, dir) => snap(cx.exId, kg, dir),
          reprise: active.reprise,
        })
      : null;
  let whyTxt = '';
  if (whyInfo) {
    const lastLine = whyInfo.last ? setLine(t, fmt, whyInfo.last, cex) : '';
    const diff = whyInfo.last ? fmt(Math.max(0, (cst.kg || 0) - whyInfo.last.kg), 2) : '';
    const W = {
      first: t('muscu.sx.why_first', 'Première fois : charge de départ prudente, estimée d’après votre profil et votre matériel. Ajustez avec − et +.'),
      up: t('muscu.sx.why_up', { defaultValue: 'La dernière fois : {{last}}, en haut de la fourchette, d’où +{{diff}} kg.', last: lastLine, diff }),
      reps: t('muscu.sx.why_reps', { defaultValue: 'La dernière fois : {{last}}. Même charge, visez une répétition de plus.', last: lastLine }),
      fail: t('muscu.sx.why_fail', { defaultValue: 'La dernière fois : {{last}}, sous la fourchette. Même charge pour la réussir.', last: lastLine }),
      fail2: t('muscu.sx.why_fail2', 'Deux séances difficiles de suite : charge allégée d’environ 10 % pour repartir.'),
      top: t('muscu.sx.why_top', 'Haut de la fourchette atteint et rien de plus lourd avec votre matériel : visez plus de répétitions.'),
      hold: t('muscu.sx.why_hold', { defaultValue: 'Semaine allégée : charge de la dernière fois ({{last}}) gardée pour récupérer.', last: lastLine }),
      custom: t('muscu.sx.why_custom', { defaultValue: 'Charge choisie par vous. Charge proposée : {{kg}} kg.', kg: fmt(whyInfo.proposed, 2) }),
      reprise: t('muscu.sx.why_reprise', { count: whyInfo.jours || 0, pct: whyInfo.pct || 0, last: lastLine }),
    };
    // Déjà fait (« Dernière fois … » affiché) sans décision possible : pas de « Première fois » contradictoire.
    whyTxt = whyInfo.kind === 'first' && (whyInfo.last || lastTop) ? '' : W[whyInfo.kind] || '';
  }
  const hint = inWarm && wCur && cx ? plateHint(cx.exId, wCur.kg) : cst && cx ? plateHint(cx.exId, cst.kg) : null;
  const showKg = !!cex && !sec && (!(cex.bw || cex.equip === 'elastique') || (cst && cst.kg > 0));
  const perDumbbell = !!cex && cex.equip === 'halteres' && !ONE_DUMBBELL.includes(cex.id);
  // Suite après le repos : échauffement suivant, série suivante du même exercice, sinon l'exercice suivant.
  const restNext =
    rest && cursor
      ? inWarm
        ? t('muscu.sx.warm_next', { defaultValue: 'échauffement {{n}}', n: wCount + 1 })
        : cursor.i === rest.fromI
          ? t('muscu.av_wk_next_set', { n: cursor.j + 1 })
          : exName(active.exercises[cursor.i].exId)
      : '';
  // Sous le nom pendant la récupération (16/12), sur une ligne : la série qui vient du même exercice, sinon
  // ce qui vient ensuite (échauffement suivant, autre exercice).
  const ligneRepos =
    rest && cursor && cx
      ? !inWarm && cursor.i === rest.fromI
        ? t('muscu.sx.recup_prochaine', {
            defaultValue: 'Récupération · prochaine série {{n}}/{{total}}',
            n: cursor.j + 1,
            total: cx.sets.length,
          })
        : t('muscu.sx.recup_ensuite', { defaultValue: 'Récupération · ensuite {{nom}}', nom: restNext })
      : '';
  // Carte suivante de la colonne de gauche (« comme la vidéo », demande du 16/12) : le repos qui suit la série,
  // ou l'étape qui suit sans repos ; pendant le repos, la série qui vient. Échauffement : repos de 45 s (60 s
  // après le dernier) ; pendant ce repos, l'échauffement suivant.
  const pickCol = (a) => findCursor(a, focusRef.current);
  const butCol = (x, j) => targetOf(x, x.sets[j]);
  const secCol = (x) => {
    const e = exerciseById(x.exId);
    return !!e && e.unit === 'sec';
  };
  const suivantCol =
    !cursor || !cx || !cst
      ? null
      : inWarm
        ? rest
          ? {
              nom: exName(cx.exId),
              anim: cAnim,
              detail: `${t('muscu.sx.col_echauffement', 'Échauffement')} ${nSur(wCount + 1, wSets.length)}`,
            }
          : { repos: wCount + 1 < wSets.length ? 45 : 60 }
        : colonneVideo(
            [...(rest ? [{ type: 'serie', i: cursor.i, j: cursor.j }] : []), ...etapesApres(active, cursor, pickCol, restAfter, 2)],
            active.exercises,
            { t, nom: (x) => exName(x.exId), anim: (x) => animFor(x.exId), sec: secCol, but: butCol }
          ).suivant;
  // Lecteur portrait (design 3, 16/12) : carte jaune « Série 1/2 · Rép. 1/6 » (échauffement, durée en secondes).
  const serieLect = !cursor || !cx
    ? ''
    : inWarm
      ? `${t('muscu.sx.col_echauffement_court', 'Échauf.')} ${nSur(wCount + 1, wSets.length)}`
      : `${t('muscu.sx.col_serie', 'Série')} ${nSur(cursor.j + 1, cx.sets.length)}`;
  // Sous le nom (rangement clair, 16/12) : la cible fixée par l'app, « 10 répétitions » / « 30 s ».
  const cibleLect = !cursor || !cx || !cst
    ? ''
    : sec
      ? longue
        ? texteDuree(t, repTarget)
        : t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: repTarget })
      : repTarget === 1
        ? t('muscu.sx.col_une_rep', '1 répétition')
        : t('muscu.sx.col_n_reps', { defaultValue: '{{n}} répétitions', n: repTarget });
  // « Ensuite : … » sous « Valider la série » : repos à venir ou exercice suivant.
  const ensuiteLect = !suivantCol
    ? ''
    : suivantCol.repos > 0
      ? `${t('muscu.sx.col_recuperation', 'Récupération')} ${t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: suivantCol.repos })}`
      : suivantCol.nom || '';
  // ⏮ : l'exercice d'avant (hors superset en cours) qui a encore des séries à faire ; aucun : grisé.
  let prevEx = -1;
  if (cursor && cx)
    for (let k = cursor.i - 1; k >= 0; k--) {
      const y = active.exercises[k];
      if (!y || (cx.superset && y.superset === cx.superset)) continue;
      if (Array.isArray(y.sets) && y.sets.some((st) => st && !st.done)) {
        prevEx = k;
        break;
      }
    }
  // ⏮ : série entamée, il la recommence ; revenue au début, il passe à l'exercice d'avant (demande du 22/12).
  const recommence = actionFlecheGauche({ enSerie: clockOn, count: repCount, sec: cSec }) === 'recommencer';
  const flecheOff = !recommence && prevEx < 0;
  const onFleche = () => {
    if (recommence) recommencerSerie();
    else if (prevEx >= 0) jumpTo(prevEx);
  };
  const partner =
    cx && cx.superset ? active.exercises.find((y, k) => k !== cursor.i && y.superset === cx.superset) : null;
  /** « 60 kg x 10 », « 45 s » ou « PDC x 12 » pour une série de l'exercice x. */
  const rowText = (x, j) => {
    const ex = exerciseById(x.exId);
    const st = x.sets[j];
    return setLine(t, fmt, { kg: inheritedKg(x, j), reps: targetOf(x, st) }, ex);
  };
  const note = cx ? reg.notes[cx.exId] || '' : '';

  /** Corrections sur place d'une série (faite ou à venir) : − / +, effort, retirer. */
  const rowEditor = (x, i, j) => {
    const ex = exerciseById(x.exId);
    const st = x.sets[j];
    const isSec = !!ex && ex.unit === 'sec';
    const kgOn = !!ex && !isSec && (!(ex.bw || ex.equip === 'elastique') || inheritedKg(x, j) > 0);
    const r = targetOf(x, st);
    // Longue durée : réglée et saisie en minutes.
    const enMin = isSec && dureeLongue(r);
    return (
      <View style={s.rowEdit}>
        <View style={s.steppers}>
          {kgOn ? (
            <Stepper
              label={t('muscu.av_wk_field_kg')}
              value={inheritedKg(x, j)}
              display={fmt(inheritedKg(x, j), 2)}
              decimal
              parse={parseKg}
              onStep={(d) => stepKgAt(i, j, d)}
              onSubmit={(v) => typeKgAt(i, j, v)}
              t={t}
            />
          ) : null}
          {kgOn ? <View style={{ width: ESPACE.l }} /> : null}
          <Stepper
            label={t(enMin ? 'muscu.pr_minLabel' : isSec ? 'muscu.av_wk_field_secs' : 'muscu.av_wk_field_reps')}
            value={r}
            display={enMin ? fmt(r / 60, 2) : String(r)}
            decimal={enMin}
            parse={(v) => (enMin ? minutesEnSecondes(v, secMax(ex)) : parseReps(v, isSec ? secMax(ex) : 100))}
            onStep={(d) => stepRepsAt(i, j, d)}
            onSubmit={(v) => typeRepsAt(i, j, v)}
            t={t}
          />
        </View>
        {st.done ? (
          <EffortChips
            value={effortOfSet(st)}
            onPick={(e) => pickEffort(i, j, e)}
            t={t}
            label={t('muscu.sx.effort', 'Ressenti')}
          />
        ) : null}
        {st.done ? (
          <TouchableOpacity
            onPress={() => refaireSerie(i, j)}
            accessibilityRole="button"
            hitSlop={6}
            style={[s.smallBtn, s.refaireBtn]}
          >
            <Ionicons name="refresh" size={18} color={A.ink} />
            <Text style={s.smallBtnTxt} numberOfLines={1}>
              {t('muscu.sx.redo_set', 'Refaire la série')}
            </Text>
          </TouchableOpacity>
        ) : null}
        <View style={s.rowEditBtns}>
          {x.sets.length > 1 ? (
            <TouchableOpacity
              onPress={() => removeSetAt(i, j)}
              accessibilityRole="button"
              hitSlop={6}
              style={s.smallBtn}
            >
              <Ionicons name="trash-outline" size={18} color={A.ink} />
              <Text style={s.smallBtnTxt} numberOfLines={1}>
                {t('muscu.sx.remove_set', 'Retirer la série')}
              </Text>
            </TouchableOpacity>
          ) : (
            <View />
          )}
          <TouchableOpacity
            onPress={() => setOpenRow(null)}
            accessibilityRole="button"
            hitSlop={6}
            style={[s.smallBtn, s.smallBtnOk]}
          >
            <Text style={[s.smallBtnTxt, { color: MARCHE.surAccent, marginLeft: 0 }]} numberOfLines={1}>
              {t('muscu.sx.done_ok', 'OK')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const sheetTitle = !sheet
    ? ''
    : sheet.mode === 'list'
      ? t('muscu.sx.exercises', 'Exercices')
      : sheet.mode === 'options'
        ? t('muscu.sx.options', 'Options')
        : sheetX
          ? exName(sheetX.exId)
          : '';

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onQuit}>
      <Animated.View style={[s.screen, glisser.style]}>
        <ZoneFermer
          glisser={glisser}
          label={t('common.close')}
          style={[s.zoneHaut, { paddingTop: insets.top + 4 }]}
        />
        {/* En-tête : fermer, progression par exercice, liste des exercices, options */}
        <View
          style={s.header}
          onLayout={(e) => setBasEntete(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
        >
          <IconBtn nav name="close" onPress={onQuit} label={t('common.close')} />
          <View style={s.headBars}>
            <ProgressSegments total={Math.max(1, exCount)} current={cursor ? cursor.i + 1 : exCount} />
          </View>
          <Text style={s.headCount} maxFontSizeMultiplier={1.2}>
            {t('muscu.av_wk_of', { n: cursor ? cursor.i + 1 : exCount, total: exCount })}
          </Text>
          <IconBtn
            name="list-outline"
            onPress={() => setSheet({ mode: 'list' })}
            label={t('muscu.sx.exercises', 'Exercices')}
            size={34}
          />
          <IconBtn
            name="ellipsis-horizontal"
            onPress={() => setSheet({ mode: 'options' })}
            label={t('muscu.sx.options', 'Options')}
            size={34}
          />
        </View>
        {/* Séance d'une autre personne que la principale : son prénom, pour ne pas se tromper. */}
        {prenom ? (
          <Text style={s.pour} numberOfLines={1}>
            {t('muscu.seancePour', { prenom })}
          </Text>
        ) : null}
        <View style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[
            s.content,
            !cursor && s.contentEmpty,
            padTop > 0 && { paddingTop: ESPACE.m + padTop, minHeight: listH + padTop },
          ]}
          onLayout={(e) => setListH(Math.round(e.nativeEvent.layout.height))}
          onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={32}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {cursor && cx && cst ? (
            <>
              {/* En haut : nom de la séance en gros (trait fin retiré le 16/12) ; le nom de l'exercice est sous les boutons du lecteur */}
              <Text style={s.titreSeance} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                {active.name || t('muscu.av_today_sessionOfDay')}
              </Text>
              {/* Style lecteur vidéo (design 3, demande du 16/12) : image de l'exercice en pleine largeur, rien posé
                  dessus ; au repos, la vidéo de ce qui vient, figée et voilée. Barre, boutons, nom et cartes dessous. */}
              <View style={[s.ecran, { backgroundColor: rest && !cAnim ? FOND_REPOS() : FOND_ANIM }]}>
                {/* Récupération (16/12) : la vidéo de ce qui vient, figée et voilée, badge « À suivre · Après la
                    récupération » (ne pas le faire maintenant) ; fondu entre série et récupération. */}
                <Fondu cle={rest ? 'repos' : 'serie'} style={s.ecranFondu}>
                  {cAnim ? (
                    <AnimLoop
                      anim={cAnim}
                      playing={!player && !rest}
                      repMs={sec ? undefined : tempo}
                      frame={clockOn && !cSec ? fi : undefined}
                      radius={0}
                      resizeMode="contain"
                      style={s.animScene}
                    />
                  ) : null}
                  {rest ? (
                    <View style={[s.voileRepos, !cAnim && s.voileVide]} pointerEvents="none">
                      <View style={s.badgeSuivre}>
                        <Text style={s.badgeSuivreTitre} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                          {t('muscu.sx.recup_a_suivre', 'À suivre')}
                        </Text>
                        <Text style={s.badgeSuivreSous} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                          {t('muscu.sx.recup_apres', 'Après la récupération')}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </Fondu>
                {/* Plein écran : petit rond dans le coin de l'image (rangement clair, 16/12). Pas pendant
                    l'échauffement : le lecteur ne le connaît pas et noterait la série à pleine charge. */}
                {inWarm ? null : (
                  <TouchableOpacity
                    onPress={openPlayer}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={t('muscu.av_wk_fullscreen')}
                    hitSlop={8}
                    style={s.pleinEcran}
                  >
                    <Ionicons name="expand-outline" size={18} color={A.ink} />
                  </TouchableOpacity>
                )}
                {/* Son : en bas à droite de l'image (demande du 16/12) */}
                <BoutonSon t={t} size={34} style={s.sonEcran} />
              </View>
              <LecteurPortrait
                t={t}
                etat={etatVideo}
                onPlay={onBoutonVideo}
                onPrev={() => prevEx >= 0 && jumpTo(prevEx)}
                prevOff={prevEx < 0}
                onNext={rest ? restStop : () => skipEx(cursor.i)}
                nextOff={!rest && skipTarget(active, cursor.i) === null}
                auRepos={!!rest}
                nom={exName(cx.exId)}
                ligne={rest ? ligneRepos : `${serieLect} · ${cibleLect}`}
                anneau={
                  rest ? (
                    <AnneauRepos repos={{ end: rest.end, total: rest.total, gel: rest.gel }} t={t} lisse={anneauV} />
                  ) : inWarm && wCur ? null : (
                <RingTimer
                  progress={clockOn ? partSerie(repCount, repTarget) : 0}
                  size={80}
                  thickness={8}
                  color={MARCHE.accent}
                  trackColor={A.line}
                  lisse={anneauV}
                >
                  <Fondu cle="serie" entree style={s.compteurFondu}>
                  <Text style={[s.compteurNb, longue && s.compteurLong]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
                    {longue
                      ? chronoDuree(Math.min(clockOn ? repCount : 0, repTarget))
                      : Math.min(clockOn ? repCount : 0, repTarget)}
                  </Text>
                  <Text style={s.compteurSur} numberOfLines={1} maxFontSizeMultiplier={1.1}>
                    {longue
                      ? `/ ${chronoDuree(repTarget)}`
                      : sec
                      ? `/ ${t('muscu.sx.col_s', { defaultValue: '{{n}} s', n: repTarget })}`
                      : `/ ${repTarget}`}
                  </Text>
                  </Fondu>
                </RingTimer>
                  )
                }
                part={clockOn ? partSerie(repCount, repTarget) : 0}
                repos={rest ? { end: rest.end, total: rest.total, gel: rest.gel } : null}
              />
              {/* Exercice terminé (toutes ses séries faites) : carte à partager pendant le repos qui suit. */}
              {rest && !rest.warm && ldFini ? (
                <CarteExerciceFini
                  nom={exName(ldx.exId)}
                  detail={detailExerciceFini(t, ldx, exerciseById(ldx.exId))}
                  t={t}
                />
              ) : null}
              {/* Série en cours : compteur de répétitions tenu par l'app (rien à régler), charge − / + si besoin,
                  « Valider la série » en bas (rangement clair, 16/12) */}
              {/* Carte : charge et conseil en vert ; « Répétitions / Compteur… » retiré (l'anneau est à côté du nom, 16/12) */}
              {(inWarm && wCur) || showKg || lastTxt || whyTxt ? (
              <Card style={s.now}>
                {inWarm && wCur ? (
                  <>
                    <Text style={s.warmBig} maxFontSizeMultiplier={1.1}>
                      {`${fmt(wCur.kg, 2)} kg × ${wCur.reps}`}
                    </Text>
                    <TexteEquilibre style={[TYPE.small, { marginTop: 4 }]}>
                      {t('muscu.sx.warm_hint', {
                        defaultValue: '{{pct}} % de votre charge de travail. L’échauffement ne compte ni dans le volume ni dans les records.',
                        pct: Math.round(wCur.pct * 100),
                      })}
                    </TexteEquilibre>
                  </>
                ) : (
                  <>
                    <View>
                      {showKg ? (
                        <Stepper
                          big
                          label={t(perDumbbell ? 'muscu.av_wk_per_dumbbell' : 'muscu.av_wk_load')}
                          value={cst.kg || 0}
                          display={fmt(cst.kg || 0, 2)}
                          unit="kg"
                          decimal
                          parse={parseKg}
                          onStep={(d) => stepKgAt(cursor.i, cursor.j, d)}
                          onSubmit={(v) => typeKgAt(cursor.i, cursor.j, v)}
                          t={t}
                        />
                      ) : null}
                    </View>
                    {lastTxt || whyTxt ? (
                      <TouchableOpacity
                        onPress={whyTxt ? () => setWhy((w) => !w) : undefined}
                        disabled={!whyTxt}
                        activeOpacity={0.75}
                        accessibilityRole={whyTxt ? 'button' : undefined}
                        accessibilityState={whyTxt ? { expanded: why } : undefined}
                        style={[s.lastBox, !showKg && { marginTop: 0 }]}
                      >
                        {lastTxt ? <Text style={s.lastTxt}>{lastTxt}</Text> : null}
                        {whyTxt ? (
                          <View style={s.whyRow}>
                            <Ionicons
                              name={why ? 'information-circle' : 'information-circle-outline'}
                              size={15}
                              color={A.greenText}
                            />
                            <Text style={why ? s.whyTxt : s.whyLink}>
                              {why ? whyTxt : t('muscu.sx.why', 'Pourquoi cette charge ?')}
                            </Text>
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    ) : null}
                    {why && whyInfo && whyInfo.kind === 'custom' && whyInfo.proposed > 0 ? (
                      <TextLink
                        label={t('muscu.sx.why_reset', { defaultValue: 'Revenir à {{kg}} kg', kg: fmt(whyInfo.proposed, 2) })}
                        onPress={() => typeKgAt(cursor.i, cursor.j, whyInfo.proposed)}
                        style={{ alignSelf: 'flex-start', marginTop: 2 }}
                      />
                    ) : null}
                  </>
                )}
                {hint && hint.sideTxt ? (
                  <View style={s.plateRow}>
                    <Text style={s.plateTxt} numberOfLines={2}>
                      {hint.sideTxt}
                    </Text>
                    <View style={s.dots}>
                      {hint.plates.slice(0, 5).map((p, n) => (
                        <View key={n} style={[s.dot, { width: 14 + Math.min(10, p * 2.5) }]} />
                      ))}
                    </View>
                  </View>
                ) : null}
                {!inWarm && hint && hint.possibleTxt ? (
                  <TouchableOpacity
                    onPress={() => typeKgAt(cursor.i, cursor.j, hint.possible)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    hitSlop={10}
                    style={s.possible}
                  >
                    <Ionicons name="sparkles-outline" size={13} color={A.greenText} />
                    <Text style={s.possibleTxt}>{hint.possibleTxt}</Text>
                  </TouchableOpacity>
                ) : null}
              </Card>
              ) : null}

              {/* Séries de l'exercice en pastilles rondes : échauffement, faites (touchées : corrigées sur place
                  dessous), en cours, à venir */}
              <View style={s.setList} onLayout={(e) => (setListY.current = e.nativeEvent.layout.y)}>
                {/* Titre au-dessus des ronds pour comprendre (16/12) : séries calculées, un rond touché les ajuste. */}
                <Text style={s.setTitre} maxFontSizeMultiplier={1.2}>
                  {t('muscu.sx.series_titre', 'Séries')}
                </Text>
                <Text style={s.setAide} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                  {t('muscu.sx.series_aide', 'Calculées pour vous. Touchez un rond pour ajuster.')}
                </Text>
                <PastillesSeries
                  t={t}
                  items={[
                    ...(cursor.i === wIdx
                      ? wSets.map((w, n) => ({
                          key: `w${n}`,
                          n: n + 1,
                          state: n < wCount ? 'warm' : 'warmTodo',
                          label: `${t('muscu.sx.warm_label', {
                            defaultValue: 'Échauffement {{n}} sur {{total}}',
                            n: n + 1,
                            total: wSets.length,
                          })}, ${setLine(t, fmt, w, cex)}`,
                        }))
                      : []),
                    ...cx.sets.map((st, j) => {
                      const k = `${cursor.i}-${j}`;
                      const isCur = j === cursor.j && !inWarm;
                      const base = `${t('muscu.av_wk_set_label', { n: j + 1, total: cx.sets.length })}, ${rowText(cx, j)}`;
                      return {
                        key: k,
                        n: j + 1,
                        state: st.done ? 'done' : isCur ? 'current' : 'todo',
                        open: openRow === k,
                        label: st.done
                          ? t('muscu.sx.pastille_faite', { label: base })
                          : isCur
                            ? `${base}, ${t('muscu.sx.now', 'En cours')}`
                            : base,
                        onPress: isCur
                          ? undefined
                          : () => {
                              editeurVu.current = null;
                              setOpenRow(openRow === k ? null : k);
                            },
                      };
                    }),
                  ]}
                />
                {openRow && openRow.startsWith(`${cursor.i}-`) && cx.sets[Number(openRow.split('-')[1])] ? (
                  <View onLayout={(e) => montrerEditeur(openRow, e.nativeEvent.layout.y)}>
                    {rowEditor(cx, cursor.i, Number(openRow.split('-')[1]))}
                  </View>
                ) : null}
                <View style={s.listBtns}>
                  {cx.sets.length < MAX_SETS ? (
                    <TouchableOpacity
                      onPress={() => addSetTo(cursor.i)}
                      accessibilityRole="button"
                      hitSlop={6}
                      style={s.smallBtn}
                    >
                      <Ionicons name="add" size={16} color={A.ink} />
                      <Text style={s.smallBtnTxt} numberOfLines={1}>
                        {t('muscu.sx.add_set', 'Ajouter une série')}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => setNoteOpen((o) => !o)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: noteOpen }}
                    hitSlop={6}
                    style={s.smallBtn}
                  >
                    <Ionicons name={note ? 'document-text' : 'document-text-outline'} size={15} color={A.ink} />
                    <Text style={s.smallBtnTxt} numberOfLines={1}>
                      {t('muscu.sx.note', 'Note')}
                    </Text>
                  </TouchableOpacity>
                </View>
                {noteOpen ? (
                  <TextInput
                    value={note}
                    onChangeText={(v) => reg.setNote(cx.exId, v)}
                    placeholder={t('muscu.sx.note_ph', 'Réglage, prise, sensation… (gardé pour la prochaine fois)')}
                    placeholderTextColor={A.faint}
                    multiline
                    maxLength={NOTE_MAX}
                    style={s.noteInput}
                  />
                ) : note ? (
                  <TouchableOpacity onPress={() => setNoteOpen(true)} accessibilityRole="button">
                    <Text style={s.notePreview} numberOfLines={2}>
                      {note}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {/* Consignes (niveau, repos, effort) et total des séances : en bas, pour garder le haut simple (16/12) */}
              <View style={s.labelRow}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                  {cx.superset ? (
                    <View style={s.ssBadge}>
                      <Text style={s.ssTxt} numberOfLines={1}>
                        {t('muscu.sx.superset', { defaultValue: 'Superset {{tag}}', tag: cx.superset })}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {nbSeances > 0 ? (
                  <View
                    style={s.total}
                    accessible
                  >
                    <Text style={s.totalTxt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                      {t('muscu.serie_total', {
                        count: nbSeances,
                        defaultValue: '{{count}} séances au total',
                      })}
                    </Text>
                  </View>
                ) : null}
              </View>
              <PastillesConseils ex={cx} partner={partner} lastSet={cursor.j === cx.sets.length - 1} />

            </>
          ) : (
            <View style={s.emptyBox}>
              <TexteEquilibre style={[TYPE.h1, s.emptyTitle]}>
                {t(exCount ? 'muscu.wk_done_title' : 'muscu.wk_empty_list_title')}
              </TexteEquilibre>
              {exCount ? null : (
                <TexteEquilibre style={[TYPE.small, { textAlign: 'center' }]}>
                  {t('muscu.wk_empty_list_text')}
                </TexteEquilibre>
              )}
              {exCount < MAX_EXERCISES ? (
                <TextLink
                  label={t('muscu.wk_add_exercise')}
                  onPress={() => setPicker({ mode: 'add' })}
                  style={{ marginTop: ESPACE.m }}
                />
              ) : null}
            </View>
          )}
        </ScrollView>
        {/* Repos : bandeau fixe par-dessus le haut de la liste, toujours visible ; effort de la série
            qu'on vient de faire. Sa hauteur est rendue à la liste (padTop), sans faire bouger le contenu. */}
        {rest ? (
          <View style={s.bandWrap} onLayout={(e) => setBandH(Math.round(e.nativeEvent.layout.height))}>
            <RestBand rest={rest} next={restNext} onAdd={restAdd} onSkip={restStop} onDone={restStop} t={t} sansChrono={!!cursor}>
              {!rest.warm && ldst ? (
                <EffortChips
                  value={ldEffort}
                  onPick={(e) => pickEffort(ld.i, ld.j, e)}
                  t={t}
                  label={t('muscu.sx.how', 'Ressenti ?')}
                />
              ) : null}
              {!rest.warm && advice ? (
                <TouchableOpacity onPress={applyAdvice} accessibilityRole="button" hitSlop={8} style={s.advice}>
                  <Ionicons
                    name={advice.kind === 'up' ? 'trending-up' : 'trending-down'}
                    size={15}
                    color={A.greenText}
                  />
                  <Text style={s.adviceTxt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                    {t('muscu.sx.advice', { defaultValue: 'Passer à {{kg}} kg pour la suite', kg: fmt(advice.kg, 2) })}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </RestBand>
          </View>
        ) : null}
        </View>

        {recordAt ? (
          <BadgeRecord key={recordAt} top={Math.max(insets.top + 60, basEntete + 8)} t={t} />
        ) : null}

        <View
          style={[s.footer, { paddingBottom: Math.max(16, insets.bottom + 8) }]}
          onLayout={(e) => setFootH(e.nativeEvent.layout.height)}
        >
          {cursor ? (
            <>
              <Animated.View style={{ transform: [{ scale: enfonce }] }}>
                {/* Bouton du bas : Commencer / Pause / Reprendre (demande du 16/12) ; la série se valide seule à
                    la dernière répétition, « Valider » ne revient que si le compte est atteint sans validation. */}
                {repsReached ? (
                  <BlackButton
                    label={
                      bouton === 'echauffement'
                        ? t('muscu.sx.warm_done', 'Valider l’échauffement')
                        : t('muscu.sx.validate', 'Valider la série')
                    }
                    icon="checkmark"
                    onPress={onDonePress}
                    disabled={busy}
                    style={s.doneHi}
                  />
                ) : (
                  // Choix C du 16/12 : ⏮ rond, grand Commencer / Pause / Reprendre, ⏭ rond (mêmes actions que la rangée).
                  <View style={s.basRangee}>
                    <TouchableOpacity
                      onPress={onFleche}
                      disabled={flecheOff}
                      accessibilityRole="button"
                      accessibilityLabel={t(recommence ? 'cook.k.restart' : 'muscu.wk_col_prev')}
                      style={[s.basRond, flecheOff && s.basRondOff]}
                    >
                      <Ionicons name={recommence ? 'refresh' : 'play-skip-back'} size={recommence ? 24 : 20} color={A.ink} />
                    </TouchableOpacity>
                    <View style={s.basGrand}>
                      <BlackButton
                        label={t(CLE_VIDEO[etatVideo] || CLE_VIDEO.commencer)}
                        icon={etatVideo === 'pause' ? 'pause' : 'play'}
                        onPress={onBoutonVideo}
                        disabled={busy}
                      />
                    </View>
                    <TouchableOpacity
                      onPress={rest ? restStop : () => skipEx(cursor.i)}
                      disabled={!rest && skipTarget(active, cursor.i) === null}
                      accessibilityRole="button"
                      accessibilityLabel={t(rest ? 'muscu.wk_rest_skip' : 'muscu.av_wk_p_next')}
                      style={[s.basRond, !rest && skipTarget(active, cursor.i) === null && s.basRondOff]}
                    >
                      <Ionicons name="play-skip-forward" size={20} color={A.ink} />
                    </TouchableOpacity>
                  </View>
                )}
              </Animated.View>
              {/* Série arrêtée avant la cible (en pause) : elle se note avec le compte réel. */}
              {clockOn && paused && !inWarm && repCount > 0 && repCount < repTarget ? (
                <TextLink
                  label={t('muscu.sx.validate', 'Valider la série')}
                  onPress={() => onDonePress(repCount)}
                  style={{ marginTop: ESPACE.s }}
                />
              ) : null}
              {ensuiteLect ? (
                <Text style={s.ensuite} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {`${t('muscu.av_wk_p_then')}${deuxPoints(lang)}${ensuiteLect}`}
                </Text>
              ) : null}
              {inWarm ? (
                <TextLink
                  label={t('muscu.sx.warm_skip', 'Passer l’échauffement')}
                  onPress={skipWarm}
                  style={{ marginTop: ESPACE.s }}
                />
              ) : null}
            </>
          ) : (
            <BlackButton label={t('muscu.av_wk_finish_all')} onPress={onFinish} disabled={busy} />
          )}
        </View>

        <UndoToast toast={toast} onHide={hideToast} bottom={footH + ESPACE.s} t={t} />

        {/* Feuille unique : exercices, actions d'un exercice, conseil, remplacer, options */}
        <Sheet
          visible={!!sheet && (sheet.mode === 'list' || sheet.mode === 'options' || !!sheetX)}
          onClose={() => setSheet(null)}
          title={sheetTitle}
        >
          {sheet && sheet.mode === 'list' ? (
            <View>
              {active.exercises.map((x, i) => {
                const p = progressOf(x);
                const isCur = !!cursor && cursor.i === i;
                const fini = p.total > 0 && p.done === p.total;
                return (
                  <View key={`${x.exId}-${i}`} style={[s.exRow, isCur && s.exRowCur]}>
                    <TouchableOpacity
                      onPress={() => (fini ? setSheet({ mode: 'ex', i }) : jumpTo(i))}
                      accessibilityRole="button"
                      accessibilityLabel={`${exName(x.exId)}, ${p.done}/${p.total}`}
                      style={s.exMain}
                    >
                      <View style={[s.exProg, fini && s.exProgDone]}>
                        {fini ? (
                          <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} />
                        ) : (
                          <Text style={s.exProgTxt} maxFontSizeMultiplier={1.1}>
                            {`${p.done}/${p.total}`}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.exName2} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                          {exName(x.exId)}
                        </Text>
                        {x.superset || isCur ? (
                          <Text style={s.exSub} numberOfLines={1}>
                            {[
                              x.superset
                                ? t('muscu.sx.superset', { defaultValue: 'Superset {{tag}}', tag: x.superset })
                                : '',
                              isCur ? t('muscu.sx.now', 'En cours') : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                    <IconBtn
                      name="chevron-up"
                      size={32}
                      label={t('muscu.sx.up', 'Monter')}
                      onPress={i > 0 ? () => moveEx(i, -1) : undefined}
                      color={i > 0 ? A.ink : A.line}
                    />
                    <IconBtn
                      name="chevron-down"
                      size={32}
                      label={t('muscu.sx.down', 'Descendre')}
                      onPress={i < exCount - 1 ? () => moveEx(i, 1) : undefined}
                      color={i < exCount - 1 ? A.ink : A.line}
                    />
                    <IconBtn
                      name="ellipsis-horizontal"
                      size={32}
                      label={t('muscu.wk_menu')}
                      onPress={() => setSheet({ mode: 'ex', i })}
                    />
                  </View>
                );
              })}
              {exCount < MAX_EXERCISES ? (
                <Row
                  icon="add-circle-outline"
                  title={t('muscu.wk_add_exercise')}
                  onPress={() => {
                    setSheet(null);
                    setPicker({ mode: 'add' });
                  }}
                />
              ) : null}
            </View>
          ) : null}
          {sheet && sheet.mode === 'ex' && sheetX ? (
            <View>
              {(() => {
                const p = progressOf(sheetX);
                const left = p.total - p.done;
                const isCur = !!cursor && cursor.i === sheet.i;
                return (
                  <>
                    {left > 0 && !isCur ? (
                      <Row icon="play-outline" title={t('muscu.sx.go', 'Faire maintenant')} onPress={() => jumpTo(sheet.i)} />
                    ) : null}
                    {left > 0 && !isCur && sheet.i < exCount - 1 ? (
                      <Row
                        icon="play-skip-forward-outline"
                        title={t('muscu.sx.skip', 'Passer')}
                        subtitle={t('muscu.sx.passeFin_sub', 'Placé en fin de séance, à faire après les autres')}
                        onPress={() => passerEnFin(sheet.i)}
                      />
                    ) : null}
                    {isCur && skipTarget(active, sheet.i) !== null ? (
                      <Row
                        icon="play-skip-forward-outline"
                        title={t('muscu.sx.skip', 'Passer')}
                        subtitle={t('muscu.sx.skip_sub', 'Il reste dans la liste, à reprendre plus tard')}
                        onPress={() => skipEx(sheet.i)}
                      />
                    ) : null}
                    {/* Exercice qui n'est plus à l'écran : ses ronds ne sont pas touchables, ses séries faites
                        se refont d'ici. */}
                    {isCur
                      ? null
                      : sheetX.sets.map((st, j) =>
                          st.done ? (
                            <Row
                              key={`refaire-${j}`}
                              icon="refresh"
                              title={t('muscu.sx.redo_set_n', { defaultValue: 'Refaire la série {{n}}', n: j + 1 })}
                              subtitle={rowText(sheetX, j)}
                              onPress={() => refaireSerie(sheet.i, j)}
                            />
                          ) : null
                        )}
                    <Row icon="bulb-outline" title={t('muscu.wk_menu_tip')} onPress={() => setSheet({ ...sheet, mode: 'tip' })} />
                    {p.total < MAX_SETS ? (
                      <Row
                        icon="add"
                        title={t('muscu.sx.add_set', 'Ajouter une série')}
                        // Compteur à jour dans la feuille : chaque appui se voit tout de suite.
                        subtitle={t('muscu.sx.seriesTotal', { count: p.total, defaultValue: '{{count}} séries au total' })}
                        onPress={() => addSetTo(sheet.i)}
                      />
                    ) : null}
                    {p.total > 1 ? (
                      <Row icon="remove" title={t('muscu.sx.remove_one', 'Retirer une série')} onPress={() => removeLastSet(sheet.i)} />
                    ) : null}
                    {left > 0 ? (
                      <Row
                        icon="swap-horizontal"
                        title={t('muscu.wk_menu_swap')}
                        subtitle={t('muscu.sx.swap_sub', 'Même nombre de séries, séries faites gardées')}
                        onPress={() => setSheet({ ...sheet, mode: 'swap' })}
                      />
                    ) : null}
                    {left > 0 ? (
                      <Row icon="trash-outline" title={t('muscu.wk_menu_remove')} onPress={() => removeExAt(sheet.i)} />
                    ) : null}
                    <TextLink label={t('muscu.wk_back')} onPress={() => setSheet({ mode: 'list' })} />
                  </>
                );
              })()}
            </View>
          ) : null}
          {sheet && sheet.mode === 'tip' && sheetX ? (
            <View style={s.tipBox}>
              {sheetEx ? <MuscleTag muscle={sheetEx.muscle} label={muscleName(sheetEx.muscle)} /> : null}
              <TexteEquilibre style={s.tipTxt}>{exTip(sheetX.exId)}</TexteEquilibre>
              <TextLink label={t('muscu.wk_back')} onPress={() => setSheet({ ...sheet, mode: 'ex' })} />
            </View>
          ) : null}
          {sheet && sheet.mode === 'swap' && sheetX ? (
            <View>
              {alternativesOf(sheetX.exId, owned)
                .filter((alt) => !active.exercises.some((e) => e.exId === alt.id))
                // Les plus proches ; le reste s'ouvre avec « Autre exercice de la bibliothèque ».
                .sort((a, b) => (a.biblio ? 1 : 0) - (b.biblio ? 1 : 0))
                .slice(0, 12)
                .map((alt) => (
                  <Row
                    key={alt.id}
                    icon={iconeExercice(alt)}
                    title={exName(alt.id)}
                    subtitle={t(`muscu.equip_${alt.lieu || alt.equip}`)}
                    onPress={() => replaceAt(sheet.i, alt.id)}
                  />
                ))}
              {alternativesOf(sheetX.exId, owned).length === 0 ? (
                <TexteEquilibre style={s.tipTxt}>{t('muscu.wk_swap_none')}</TexteEquilibre>
              ) : null}
              <Row
                icon="search-outline"
                title={t('muscu.sx.swap_library', 'Autre exercice de la bibliothèque')}
                onPress={() => {
                  const i = sheet.i;
                  setSheet(null);
                  setPicker({ mode: 'swap', i });
                }}
              />
              <TextLink label={t('muscu.wk_back')} onPress={() => setSheet({ ...sheet, mode: 'ex' })} />
            </View>
          ) : null}
          {sheet && sheet.mode === 'options' ? (
            <View>
              {sound ? (
                <View style={s.sndRow}>
                  <ChipToggle
                    label={t('muscu.snd_music')}
                    on={sndPrefs.music}
                    onPress={() => sndPrefs.toggle('music')}
                  />
                  <ChipToggle
                    label={t('muscu.snd_voice')}
                    on={sndPrefs.voice}
                    onPress={() => sndPrefs.toggle('voice')}
                    style={{ marginLeft: 8 }}
                  />
                </View>
              ) : null}
              {cAnim && !sec ? (
                <View style={s.optBlock}>
                  <Text style={s.optLab}>{t('muscu.sx.tempo', 'Rythme des répétitions')}</Text>
                  <TempoControl value={tempo} onChange={changeTempo} />
                </View>
              ) : null}
              <Row
                icon="speedometer-outline"
                title={t('muscu.sx.auto_reps', 'Compteur de répétitions automatique')}
                subtitle={t('muscu.sx.auto_reps_sub', 'Compte au rythme de l’animation')}
                onPress={() => reg.setAutoReps(!reg.autoReps)}
                right={
                  <Switch
                    value={!!reg.autoReps}
                    onValueChange={reg.setAutoReps}
                    trackColor={{ true: MARCHE.accent, false: A.line }}
                    ios_backgroundColor={A.line}
                  />
                }
              />
              <Row
                icon="flame-outline"
                title={t('muscu.sx.warmup', 'Échauffement automatique')}
                subtitle={t('muscu.sx.warmup_sub', '1er exercice à la barre ou à la machine : 40, 60 et 80 %')}
                onPress={() => reg.setWarmup(!reg.warmup)}
                right={
                  <Switch
                    value={!!reg.warmup}
                    onValueChange={reg.setWarmup}
                    trackColor={{ true: MARCHE.accent, false: A.line }}
                    ios_backgroundColor={A.line}
                  />
                }
              />
              <Text style={[s.optLab, { marginTop: ESPACE.m }]}>{t('muscu.v2_music')}</Text>
              {MUSIC.filter((m) => !m.ios || Platform.OS === 'ios').map((m) => (
                <Row key={m.key} icon={m.icon} title={m.name} onPress={() => openMusic(m)} />
              ))}
              <View style={s.musicHint}>
                <Ionicons name="information-circle-outline" size={15} color={A.muted} />
                <TexteEquilibre style={s.musicHintTxt}>{t('muscu.v2_musicHint')}</TexteEquilibre>
              </View>
              <View style={{ height: ESPACE.m }} />
              <Row icon="checkmark-done-outline" title={t('muscu.wk_finish')} onPress={onFinish} />
              <Row icon="close-circle-outline" title={t('muscu.wk_discard')} onPress={onDiscard} />
            </View>
          ) : null}
        </Sheet>

        <Modal
          visible={!!confirm}
          transparent
          statusBarTranslucent
          animationType="fade"
          onRequestClose={() => setConfirm(null)}
        >
          <View style={s.cfBack}>
            <Animated.View style={[s.cfBox, glisserConfirm.style]}>
              <ZoneFermer glisser={glisserConfirm} label={t('common.close')} style={s.cfZone} />
              {confirm && confirm.anneau ? (
                <View style={s.cfAnneau} accessible accessibilityLabel={`${confirm.anneau.done}/${confirm.anneau.total}`}>
                  <RingTimer
                    progress={confirm.anneau.done / Math.max(1, confirm.anneau.total)}
                    size={88}
                    thickness={8}
                    color={MARCHE.accent}
                    trackColor={A.line}
                  >
                    <Text style={s.cfAnneauTxt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                      {`${confirm.anneau.done}/${confirm.anneau.total}`}
                    </Text>
                  </RingTimer>
                </View>
              ) : null}
              <TexteEquilibre style={[s.cfTitle, confirm && confirm.anneau && s.cfCentre]}>
                {confirm ? confirm.title : ''}
              </TexteEquilibre>
              <TexteEquilibre style={[s.cfText, confirm && confirm.anneau && s.cfCentre]}>
                {confirm ? confirm.text : ''}
              </TexteEquilibre>
              {confirm && confirm.anneau ? (
                <View style={s.cfPile}>
                  {confirm.buttons.map((b, n) => (
                    <Pressable
                      key={b.text}
                      accessibilityRole="button"
                      style={[s.cfPileBtn, { backgroundColor: n === 0 ? MARCHE.accent : A.rest }]}
                      onPress={() => {
                        setConfirm(null);
                        if (b.onPress) b.onPress();
                      }}
                    >
                      <Text
                        style={[s.cfPileTxt, n === 0 && { color: MARCHE.surAccent }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        {b.text}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
              <View style={s.cfBtns}>
                {(confirm ? confirm.buttons : []).map((b) => (
                  <Pressable
                    key={b.text}
                    accessibilityRole="button"
                    style={[s.cfBtn, { backgroundColor: b.style === 'cancel' ? A.rest : A.black }]}
                    onPress={() => {
                      setConfirm(null);
                      if (b.onPress) b.onPress();
                    }}
                  >
                    <Text
                      style={[s.cfBtnTxt, b.style !== 'cancel' && { color: MARCHE.surAccent }]}
                      numberOfLines={1}
                    >
                      {b.text}
                    </Text>
                  </Pressable>
                ))}
              </View>
              )}
            </Animated.View>
          </View>
        </Modal>

        <FeuilleQuitter
          visible={quitter}
          t={t}
          {...avanceeExercices(active)}
          onContinuer={() => setQuitter(false)}
          onPlusTard={quitterPlusTard}
          onAbandonner={quitterAbandon}
        />

        <ExercisePicker
          visible={!!picker}
          onClose={() => setPicker(null)}
          onPick={(exId) => {
            const p = picker;
            if (p && p.mode === 'swap') replaceAt(p.i, exId);
            else addEx(exId);
          }}
          place={owned}
          title={t(picker && picker.mode === 'swap' ? 'muscu.wk_menu_swap' : 'muscu.wk_add_exercise')}
          exclude={active.exercises.map((e) => e.exId)}
        />

        {player ? (
          <PlayerLandscape
            lanceDepart={enchainement}
            pauseDepart={enchainement && paused}
            onLancer={() => setEnchainement(true)}
            onPause={setPaused}
            compteDepart={clockOn ? { key: repKey, n: repCount } : null}
            onCompte={reprendreCompte}
            reposDepart={reposPlein.current}
            onRepos={noterReposPlein}
            animationSource={cursor ? animFor(active.exercises[cursor.i].exId) : null}
            setInfo={setInfo}
            prevRecords={prevRecs}
            cursorOf={playerCursor}
            onPrev={() => prevEx >= 0 && jumpTo(prevEx)}
            prevOff={prevEx < 0}
            onClose={fermerPlayer}
            onFinish={() => {
              setPlayer(false);
              doFinish();
            }}
          />
        ) : null}
      </Animated.View>
    </Modal>
  );
}

const s = creerStyles(() => ({
  screen: { flex: 1, backgroundColor: A.bg },
  total: {
    minHeight: 32,
    paddingHorizontal: ESPACE.s,
    marginRight: ESPACE.s,
    borderRadius: 16,
    backgroundColor: A.greenPale,
    justifyContent: 'center',
  },
  totalTxt: { ...TYPO.boutonPetit, color: A.ink, fontVariant: ['tabular-nums'] },
  pour: {
    ...TYPO.boutonPetit,
    color: A.muted,
    textAlign: 'center',
    paddingHorizontal: ESPACE.l,
    paddingBottom: ESPACE.xs,
  },
  repBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ESPACE.s,
    marginBottom: ESPACE.m,
  },
  repBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: A.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: A.line,
  },
  repBtnTxt: { marginLeft: ESPACE.s, ...TYPO.boutonPetit, color: A.ink },
  doneHi: { backgroundColor: A.greenMid },
  basRangee: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
  basGrand: { flex: 1 },
  basRond: {
    width: TAILLES.bouton,
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: A.rest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  basRondOff: { opacity: 0.4 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingBottom: 8 },
  headBars: { flex: 1, marginHorizontal: ESPACE.s },
  headCount: { ...TYPE.label, marginRight: 6, fontVariant: ['tabular-nums'] },
  content: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.m, paddingBottom: ESPACE.xl },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: ESPACE.s },
  titreSeance: { fontSize: 26, lineHeight: 31, fontWeight: '800', letterSpacing: -0.6, color: A.ink, textAlign: 'center' },
  trait: { height: StyleSheet.hairlineWidth * 2, backgroundColor: A.ring, marginTop: ESPACE.s },
  ecran: {
    width: '100%',
    aspectRatio: 16 / 9,
    marginTop: ESPACE.m,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sonEcran: { position: 'absolute', right: 8, bottom: 8 },
  pleinEcran: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  compteurNb: { fontSize: 26, lineHeight: 30, fontWeight: '800', color: A.ink, fontVariant: ['tabular-nums'] },
  compteurLong: { fontSize: 18, lineHeight: 22 },
  compteurSur: { fontSize: 11, lineHeight: 13, color: A.muted, fontVariant: ['tabular-nums'] },
  ensuite: { fontSize: 13, lineHeight: 18, color: A.muted, textAlign: 'center', marginTop: ESPACE.s },
  animScene: { width: '100%', height: '100%', aspectRatio: undefined, backgroundColor: 'transparent' },
  ecranFondu: { width: '100%', height: '100%' },
  voileRepos: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  voileVide: { backgroundColor: 'transparent' },
  badgeSuivre: {
    alignItems: 'center',
    maxWidth: '80%',
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.s,
    borderRadius: 16,
    backgroundColor: A.card,
    borderWidth: 1,
    borderColor: A.line,
  },
  badgeSuivreTitre: { fontSize: 20, lineHeight: 25, fontWeight: '800', color: A.ink },
  badgeSuivreSous: { marginTop: 2, fontSize: 14, lineHeight: 18, fontWeight: '600', color: A.muted },
  compteurFondu: { alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: A.card,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  chipTxt: { marginLeft: ESPACE.s, ...TYPO.boutonPetit, color: A.ink },
  contentEmpty: { flexGrow: 1, justifyContent: 'center' },
  emptyBox: { alignItems: 'center', paddingHorizontal: ESPACE.l },
  emptyTitle: { textAlign: 'center', marginBottom: ESPACE.s },
  ssBadge: {
    height: 22,
    paddingHorizontal: ESPACE.s,
    borderRadius: RAYON.puce,
    backgroundColor: MARCHE.accent,
    justifyContent: 'center',
    marginRight: ESPACE.s,
  },
  ssTxt: { fontSize: 12, fontWeight: '700', color: MARCHE.surAccent },
  warmBig: { ...TYPE.number, fontSize: 30 },
  steppers: { flexDirection: 'row', alignItems: 'flex-end' },
  whyRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: ESPACE.s },
  whyLink: { flex: 1, marginLeft: ESPACE.xs, fontSize: 13, fontWeight: '700', color: A.greenText, textDecorationLine: 'underline' },
  whyTxt: { flex: 1, marginLeft: ESPACE.xs, fontSize: 13, lineHeight: 18, fontWeight: '500', color: A.ink },
  setList: { marginTop: ESPACE.m, marginBottom: ESPACE.m },
  setTitre: { ...TYPO.boutonPetit, color: A.ink, textAlign: 'center' },
  setAide: { fontSize: 12, lineHeight: 16, color: A.muted, textAlign: 'center', marginTop: 2, marginBottom: ESPACE.s },
  listBtns: { flexDirection: 'row', flexWrap: 'wrap', marginTop: ESPACE.s, rowGap: ESPACE.s },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: A.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: A.line,
    marginRight: ESPACE.s,
  },
  refaireBtn: { alignSelf: 'flex-start', marginTop: ESPACE.m },
  smallBtnOk: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent, marginRight: 0, minWidth: 64, justifyContent: 'center' },
  smallBtnTxt: { marginLeft: 6, ...TYPO.boutonPetit, fontSize: 13, color: A.ink },
  noteInput: {
    marginTop: ESPACE.s,
    minHeight: 64,
    borderRadius: RAYON.champ,
    borderWidth: 1,
    borderColor: A.line,
    backgroundColor: A.card,
    paddingHorizontal: ESPACE.m,
    paddingVertical: ESPACE.s,
    fontSize: 15,
    color: A.ink,
    textAlignVertical: 'top',
  },
  notePreview: { ...TYPE.small, marginTop: ESPACE.s, fontStyle: 'italic' },
  rowEdit: {
    marginTop: 2,
    marginBottom: ESPACE.s,
    padding: ESPACE.m,
    borderRadius: RAYON.petit,
    backgroundColor: A.greenPale,
  },
  rowEditBtns: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: ESPACE.m },
  advice: { flexDirection: 'row', alignItems: 'center', marginTop: ESPACE.s, minHeight: 28 },
  bandWrap: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: A.bg },
  adviceTxt: { marginLeft: 6, fontSize: 13, fontWeight: '700', color: A.greenText, textDecorationLine: 'underline', flexShrink: 1 },
  exRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingRight: 2, borderRadius: RAYON.petit },
  exRowCur: { backgroundColor: A.greenPale },
  exMain: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.s, paddingLeft: ESPACE.s },
  exProg: {
    minWidth: 40,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: A.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ESPACE.m,
  },
  exProgDone: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  exProgTxt: { fontSize: 13, fontWeight: '700', color: A.ink, fontVariant: ['tabular-nums'] },
  exName2: { fontSize: 15, fontWeight: '600', color: A.ink },
  exSub: { ...TYPE.label, marginTop: 1 },
  optBlock: { paddingHorizontal: 4, paddingBottom: ESPACE.m },
  optLab: { ...TYPE.label, paddingHorizontal: 4, marginBottom: ESPACE.s },
  now: { paddingHorizontal: ESPACE.l, paddingVertical: ESPACE.m },
  lastBox: { backgroundColor: A.greenPale, borderRadius: RAYON.petit, paddingHorizontal: ESPACE.m, paddingVertical: ESPACE.s, marginTop: ESPACE.s },
  lastTxt: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: MARCHE.terra },
  plateRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  plateTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: A.ink },
  dots: { flexDirection: 'row', alignItems: 'center' },
  dot: { height: 22, borderRadius: 11, backgroundColor: A.greenDark, marginLeft: 4 },
  possible: { flexDirection: 'row', alignItems: 'center', marginTop: ESPACE.s },
  possibleTxt: { marginLeft: 6, fontSize: 13, fontWeight: '700', color: A.greenText },
  footer: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.m },
  tipBox: { paddingBottom: 8 },
  tipTxt: { ...TYPE.body, marginTop: ESPACE.xs, marginBottom: ESPACE.xs },
  sndRow: { flexDirection: 'row', paddingBottom: ESPACE.s, paddingHorizontal: 4 },
  musicHint: { flexDirection: 'row', alignItems: 'center', paddingTop: ESPACE.s, paddingHorizontal: 4 },
  musicHintTxt: { flex: 1, fontSize: 13, color: A.muted, marginLeft: 6, lineHeight: 18 },
  sumWrap: { flex: 1 },
  recWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  recBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.puce,
    backgroundColor: '#F2B630',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  recTxt: { marginLeft: ESPACE.s, ...TYPO.boutonPetit, color: A.ink },
  cmpBox: {
    marginTop: ESPACE.m,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cmpPct: { fontSize: 15, fontWeight: '700', color: A.greenText },
  cmpLab: { ...TYPE.label, marginBottom: 2 },
  cmpRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  cmpName: { flex: 1, fontSize: 15, fontWeight: '600', color: A.ink, marginRight: 8 },
  cmpFrom: { fontSize: 14, fontWeight: '600', color: A.muted, fontVariant: ['tabular-nums'] },
  cmpTo: {
    fontSize: 14,
    fontWeight: '700',
    color: A.greenText,
    marginRight: 6,
    fontVariant: ['tabular-nums'],
  },
  sumKicker: { fontSize: 16, fontWeight: '700', color: A.greenText, marginBottom: 2 },
  sumHero: {
    height: 232,
    marginTop: ESPACE.l,
    borderRadius: RAYON.carte,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sumHeroSerre: { height: 208 },
  cfBack: {
    flex: 1,
    backgroundColor: MARCHE.voile,
    justifyContent: 'center',
    padding: ESPACE.xl,
  },
  // Pas de voile sombre derrière : un trait fin et une ombre détachent la fenêtre de l'écran.
  cfBox: {
    backgroundColor: A.bg,
    borderRadius: RAYON.grand,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: A.line,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  // Poignée en haut de la fenêtre centrée : prend la place du haut du rembourrage.
  cfZone: { minHeight: 0, paddingTop: 0, paddingBottom: ESPACE.m, marginTop: -ESPACE.m },
  // Poignée en haut de la séance : à la place des 10 pt au-dessus de l'en-tête (même hauteur au total).
  zoneHaut: { minHeight: 0, paddingBottom: 2 },
  // Poignée du bilan : posée dans l'espace vide au-dessus du titre, au centre.
  zoneResume: { position: 'absolute', left: 72, right: 72 },
  cfTitle: { fontSize: 18, fontWeight: '700', color: A.ink },
  cfText: { fontSize: 15, color: A.muted, marginTop: 8, lineHeight: 21 },
  // Boutons des confirmations : ils passent à la ligne plutôt que de déborder.
  cfBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    marginTop: ESPACE.l,
    rowGap: ESPACE.s,
  },
  cfBtn: {
    height: TAILLES.boutonPetit,
    justifyContent: 'center',
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.bouton,
    marginLeft: ESPACE.s,
  },
  cfBtnTxt: { ...TYPO.boutonPetit, color: A.ink },
  // Fenêtre « Déjà fini ? » (choix B) : anneau de l'avancée, textes centrés, deux grands boutons empilés.
  cfAnneau: { alignSelf: 'center', marginBottom: ESPACE.m },
  cfAnneauTxt: { fontSize: 20, fontWeight: '800', color: A.ink, fontVariant: ['tabular-nums'] },
  cfCentre: { textAlign: 'center' },
  cfPile: { marginTop: ESPACE.l, gap: ESPACE.s },
  cfPileBtn: {
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.bouton,
  },
  cfPileTxt: { ...TYPO.bouton, color: A.ink, textAlign: 'center' },
  sumHeroTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: '#fff',
    marginTop: ESPACE.s,
  },
  sumHeroSub: { fontSize: 14, color: A.greenLight, marginTop: 4, textAlign: 'center' },
  // La semaine, sous le trophée : même carte que les chiffres.
  semBox: {
    marginTop: ESPACE.m,
    padding: ESPACE.l,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  semBarre: { marginTop: 0 },
  semTxt: { fontSize: 16, fontWeight: '700', color: A.ink, marginTop: ESPACE.m },
  semSerie: { fontSize: 14, fontWeight: '600', color: A.muted, marginTop: 2 },
  semOr: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: ESPACE.s,
    marginTop: ESPACE.m,
    paddingVertical: 9,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.petit,
    backgroundColor: selonMode('#FFE2A8', 'rgba(255,200,61,0.18)'),
  },
  semOrTxt: { flex: 1, fontSize: 14, fontWeight: '700', color: selonMode('#633806', '#FFE2A0') },
  sumStats: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    marginTop: ESPACE.m,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    paddingVertical: ESPACE.m,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  sumStatCol: { flex: 1, paddingHorizontal: ESPACE.m },
  sumStatDiv: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: MARCHE.border },
  sumStatLab: { fontSize: 14, fontWeight: '600', color: A.muted },
  sumStatVal: { fontSize: 28, fontWeight: '700', letterSpacing: -1, color: A.ink, marginTop: ESPACE.xs },
  sumStatUnit: { fontSize: 15, fontWeight: '600', color: A.muted, letterSpacing: 0 },
}));
