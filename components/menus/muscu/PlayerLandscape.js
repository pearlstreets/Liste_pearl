// Lecteur plein écran (paysage) : l'application est verrouillée en portrait, la vue est donc tournée de 90
// degrés et l'utilisateur tourne son téléphone. Le lecteur déroule la séance tout seul : les répétitions
// se comptent au rythme choisi (TempoControl, 3 s par défaut), la série est validée à la fin, puis vient la récupération.
// Les données passent par setActive, comme l'écran portrait.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  Modal,
  Pressable,
  Vibration,
  AppState,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { A, TYPE, IconBtn, RingTimer, ProgressSegments, ask } from './kit';
import { useMuscu } from './MuscuContext';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import AnimLoop from './AnimLoop';
import TempoControl, { useTempo } from './TempoControl';
import { beatBetween, defaultTempo, repClock } from '../../../lib/menus/muscuTempo';
import SoundPills from './SoundPills';
import { inheritedKg, records } from '../../../lib/menus/muscuTraining';
import { findCursor, restAfter, targetOf } from '../../../lib/menus/muscuSeance';
import { beatsRecord, buzzRecord, keepScreenAwake, tapSet } from '../../../lib/menus/muscuFeedback';
import {
  muscuAudioAvailable,
  beginSoundSession,
  endSoundSession,
  playBeat,
  sayPhrase,
  setMusic,
  stopAll,
  keepSounds,
  releaseSoon,
  useSoundPrefs,
} from '../../../services/muscuAudio';
import { sonPendantSerie } from './seanceRegles';
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { programmerFinRepos, annulerFinRepos } from '../../../services/menuReminders';
import { jouerSon, sonsActifs, dureeSon } from '../../../lib/natif/sons';
import { succes } from '../../../lib/natif/haptique';

const TEMPO_SEC = 1000; // exercice chronométré : une seconde par seconde
// Cibles tactiles d'au moins 44 px pour les boutons de 34 à 38 px de haut.
const SLOP = { top: 6, bottom: 6, left: 4, right: 4 };

// Curseur (supersets alternés A1 B1 A2 B2) et cible : logique pure partagée avec l'écran portrait.
export { findCursor, targetOf };

/**
 * Props :
 *  - onClose : retour à l'écran portrait ;
 *  - onFinish : appelé quand la dernière série est faite (sinon onClose) ;
 *  - setInfo(exId, kg, reps) : textes de la série venant de l'écran portrait, { sideTxt (disques par côté),
 *    prevTxt (« Précédent »), deltaTxt (écart) } ; facultatif ;
 *  - prevRecords : records des séances d'avant (records()), sinon calculés ici ;
 *  - cursorOf(active) : série à faire (exercice choisi sur l'écran portrait), sinon findCursor ;
 *  - animationSource : animation 3D de l'exercice en cours (lib/menus/muscuAnim.js), { count, fps } : une
 *    boucle d'images = une répétition, calée sur le compteur. Sans source, une silhouette simple est dessinée.
 * Une seule horloge par répétition (rythme réglable) pilote le compteur, l'image de l'animation et la voix ;
 * « Répétition faite » (ou toucher l'animation) compte tout de suite et recale l'horloge.
 * Sons (services/muscuAudio.js), seulement pendant la série en cours : la voix compte les répétitions et
 * annonce début, série ou exercice suivant, dernière série et fin ; musique de fond en boucle. Rien au repos
 * ni en pause. Musique et voix se coupent séparément.
 */
export default function PlayerLandscape({
  onClose,
  onFinish,
  animationSource,
  setInfo,
  prevRecords,
  cursorOf,
}) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { active, setActive, exName, t, fmt, log, prenom } = useMuscu();
  const activeRef = useRef(active);
  activeRef.current = active;
  const startedAt = active ? active.startedAt : 0;
  const recs = useMemo(
    () => prevRecords || records(log, startedAt || Infinity),
    [prevRecords, log, startedAt]
  );
  const recsRef = useRef(recs);
  recsRef.current = recs;
  // Pastille « Nouveau record » pendant 1,5 s après une série record.
  const [recordAt, setRecordAt] = useState(0);
  useEffect(() => {
    if (!recordAt) return undefined;
    const id = setTimeout(() => setRecordAt(0), 1500);
    return () => clearTimeout(id);
  }, [recordAt]);
  // Écran allumé tant que le lecteur est ouvert.
  useEffect(() => {
    keepScreenAwake(true, 'muscu-player');
    return () => keepScreenAwake(false, 'muscu-player');
  }, []);

  const [phase, setPhase] = useState('work'); // 'work' | 'rest'
  const [paused, setPaused] = useState(false);
  const [count, setCount] = useState(0);
  const [rest, setRest] = useState({ end: 0, total: 1 });
  // Son de début du repos en attente (après le son de série) : annulé si le repos est passé ou l'écran fermé.
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const sonReposRef = useRef(null);
  useEffect(() => () => clearTimeout(sonReposRef.current), []);
  const [now, setNow] = useState(Date.now());

  // Série à faire : celle choisie sur l'écran portrait (exercice sauté, choisi dans la liste) quand il la donne.
  const pickRef = useRef(cursorOf);
  pickRef.current = cursorOf;
  const pick = useCallback((a) => {
    try {
      return pickRef.current ? pickRef.current(a) : findCursor(a);
    } catch {
      return findCursor(a);
    }
  }, []);
  const cur = pick(active);
  const exs = (active && active.exercises) || [];
  const x = cur ? exs[cur.i] : null;
  const st = x ? x.sets[cur.j] : null;
  const ex = x ? exerciseById(x.exId) : null;
  const sec = !!ex && ex.unit === 'sec';
  const target = targetOf(x, st);
  const key = cur ? `${cur.i}-${cur.j}` : 'fin';
  const [tempo, changeTempo] = useTempo(ex);
  const repMs = sec ? TEMPO_SEC : tempo;

  // Sons : réglages gardés sur l'appareil, rien sans expo-audio.
  const sound = muscuAudioAvailable();
  // Même état que l'écran portrait et sa feuille Musique (services/muscuAudio.js, useSoundPrefs).
  const prefs = useSoundPrefs();
  // Son seulement pendant la série : rien au repos, en pause ni une fois la séance finie.
  const hasCur = !!cur;
  const enSerie = phase === 'work' && hasCur;
  const regle = { dispo: sound, pret: prefs.ready, enSerie, enPause: paused };
  const voiceRef = useRef(false);
  voiceRef.current = sonPendantSerie({ ...regle, reglage: prefs.voice });
  const musicOn = sonPendantSerie({ ...regle, reglage: prefs.music });
  useEffect(() => {
    setMusic(musicOn);
  }, [musicOn]);
  useEffect(() => {
    keepSounds();
    beginSoundSession();
    return () => {
      setMusic(false);
      endSoundSession();
      releaseSoon();
    };
  }, []);
  const timers = useRef([]);
  const say = useCallback((name, delay = 0) => {
    const id = setTimeout(() => voiceRef.current && sayPhrase(name), delay);
    timers.current.push(id);
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const finishAll = useCallback(() => {
    // Hors des minuteries du lecteur : le lecteur se ferme, le « bravo » doit quand même partir.
    const voix = voiceRef.current;
    // le bilan joue « fin de séance » : le « bravo » attend la fin de la fanfare
    setTimeout(() => voix && sayPhrase('bravo'), sonsActifs() ? dureeSon('fin_seance') + 300 : 700);
    return onFinish ? onFinish() : onClose();
  }, [onFinish, onClose]);

  // Pause et compteur du moment, lus par « Suivant ».
  const pauseRef = useRef({ paused: false, count: 0 });
  pauseRef.current = { paused, count };

  /**
   * Valide la série en cours avec les valeurs prescrites, puis lance la récupération. « Suivant » pendant
   * une pause en cours de série : seules les répétitions comptées sont notées.
   */
  const complete = useCallback(() => {
    const a = activeRef.current;
    const c = pick(a);
    if (!a || !c) return;
    const xx = a.exercises[c.i];
    const prevu = targetOf(xx, xx.sets[c.j]);
    const { paused: enPause, count: compte } = pauseRef.current;
    const reps = enPause && compte > 0 && compte < prevu ? compte : prevu;
    // Charge non saisie sur cette série : celle de la série faite juste avant (comme l'écran portrait).
    const kg = inheritedKg(xx, c.j);
    const patch = { done: true, reps };
    if (!(xx.sets[c.j].kg > 0) && kg > 0) patch.kg = kg;
    const earlier = [];
    a.exercises.forEach((e, n) => {
      if (e.exId !== xx.exId) return;
      e.sets.forEach((s2, m) => {
        if (s2.done && !(n === c.i && m === c.j))
          earlier.push({ kg: inheritedKg(e, m), reps: s2.reps });
      });
    });
    const eex = exerciseById(xx.exId);
    const record = beatsRecord(recsRef.current.get(xx.exId), earlier, kg, reps, !!eex && eex.unit === 'sec');
    if (record) {
      buzzRecord();
      setRecordAt(Date.now());
      succes();
    } else tapSet();
    const next = setActive({
      ...a,
      exercises: a.exercises.map((e, n) =>
        n === c.i
          ? { ...e, sets: e.sets.map((s2, m) => (m === c.j ? { ...s2, ...patch } : s2)) }
          : e
      ),
    });
    activeRef.current = next;
    setCount(0);
    const nc = pick(next);
    // record battu : la fanfare remplace le son de série (pas de doublon)
    const sonSerie = record ? 'record' : c.j === xx.sets.length - 1 ? 'serie_derniere' : 'serie_validee';
    // dernière série de la séance : le bilan joue « fin de séance », pas de second son par-dessus
    if (nc) {
      if (record) jouerSon('record');
      else jouerSon(c.j === xx.sets.length - 1 ? 'serie_derniere' : 'serie_validee');
    }
    if (!nc) {
      finishAll();
      return;
    }
    // Superset : repos court d'un membre au suivant dans le même tour, repos complet en fin de tour.
    const total = restAfter(next, c.i, c.j, nc);
    setRest({ end: Date.now() + total * 1000, total });
    setNow(Date.now());
    setPhase('rest');
    phaseRef.current = 'rest';
    // Sons actifs : « debut_repos » une fois le son de série (ou la fanfare du record) fini, puis la voix
    // « repos » après lui ; rien ne se chevauche. Sons coupés : la voix comme avant.
    clearTimeout(sonReposRef.current);
    if (sonsActifs()) {
      const apresSerie = dureeSon(sonSerie) + 80;
      sonReposRef.current = setTimeout(() => {
        sonReposRef.current = null;
        if (phaseRef.current === 'rest') jouerSon('debut_repos');
      }, apresSerie);
      say('repos', apresSerie + dureeSon('debut_repos') + 150);
    } else say('repos', 700);
  }, [setActive, finishAll, say, pick]);

  // Horloge des répétitions : départ de la répétition en cours, position gardée pendant la pause et au
  // changement de rythme, remise à zéro à chaque nouvelle série. Elle fait avancer le compteur et l'image.
  const nFrames = (animationSource && animationSource.count) || 0;
  const [fi, setFi] = useState(0);
  const clockRef = useRef({ start: null, frac: 0, key: null });
  const targetRef = useRef(target);
  targetRef.current = target;
  const countRef = useRef(0);
  countRef.current = count;
  const running = phase === 'work' && !paused && !!cur;
  useEffect(() => {
    if (!running) return undefined;
    const c = clockRef.current;
    if (c.key !== key) {
      c.key = key;
      c.frac = 0;
      setFi(0);
      // Début de série : « un » part avec le premier aller.
      if (!sec && voiceRef.current) playBeat('tac');
    }
    c.start = Date.now() - c.frac * repMs;
    const step = !sec && nFrames ? Math.min(250, repMs / nFrames) : 250;
    let last = Date.now();
    const id = setInterval(() => {
      const t0 = Date.now();
      // Minuterie suspendue (écran verrouillé, autre app) : le temps passé hors de l'app ne compte aucune
      // répétition, l'horloge reprend où elle était.
      if (t0 - last > Math.max(1500, step * 4)) c.start += t0 - last - step;
      last = t0;
      const r = repClock(c.start, t0, repMs);
      // Repères rythmiques : « tic » à mi-boucle (descente), « tac » en fin de boucle (montée).
      const beat = sec ? null : beatBetween(c.frac, r.done + r.phase);
      // Pas de « un » après le dernier retour : la série est finie.
      const finie = beat === 'tac' && countRef.current + r.done >= targetRef.current;
      if (beat && !finie && voiceRef.current) playBeat(beat);
      c.start = r.start;
      c.frac = r.phase;
      if (r.done > 0) setCount((n) => Math.min(targetRef.current, n + r.done));
      if (!sec && nFrames) setFi(Math.min(nFrames - 1, Math.floor(r.phase * nFrames)));
    }, step);
    return () => {
      clearInterval(id);
      c.frac = Math.min(0.999, Math.max(0, (Date.now() - c.start) / repMs));
    };
  }, [running, key, repMs, sec, nFrames]);

  // App quittée ou écran verrouillé pendant une série : pause, aucune répétition comptée en son absence.
  useEffect(() => {
    if (!running) return undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') setPaused(true);
    });
    return () => {
      if (sub && sub.remove) sub.remove();
    };
  }, [running]);

  /** Répétition faite : compte tout de suite (sans dépasser la cible) et recale l'horloge. */
  const repDone = () => {
    if (!running || sec) return;
    const c = clockRef.current;
    c.start = Date.now();
    c.frac = 0;
    setFi(0);
    setCount((n) => Math.min(targetRef.current, n + 1));
  };

  // Pause : la voix se tait et les annonces en attente sont annulées.
  useEffect(() => {
    if (!paused) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    stopAll();
  }, [paused]);
  // Repos : la voix déjà lancée (compte, annonce) et la musique se taisent tout de suite.
  useEffect(() => {
    if (phase === 'rest') stopAll();
  }, [phase]);

  useEffect(() => {
    if (phase === 'work' && cur && count > 0 && sec && target > 5 && target - count === 3)
      say('encore_trois');
    if (phase === 'work' && cur && count >= target) complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  // Annonces : « C'est parti » à l'ouverture, puis à chaque reprise après le repos la série suivante (ou la
  // dernière de l'exercice) ou l'exercice suivant.
  const prevPhase = useRef(null);
  const finRepos = useRef(false);
  useEffect(() => {
    if (!prefs.ready) return;
    const before = prevPhase.current;
    prevPhase.current = phase;
    if (phase !== 'work' || !cur || !x) return;
    if (before === null) say('c_est_parti');
    else if (before === 'rest') {
      // repos fini tout seul : la voix attend la fin du ding-ding
      const apres = finRepos.current && sonsActifs() ? dureeSon('fin_repos') + 100 : 0;
      finRepos.current = false;
      if (cur.j === 0) say('exercice_suivant', apres);
      else say(cur.j === x.sets.length - 1 ? 'derniere' : 'serie_suivante', apres);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, prefs.ready]);

  // Récupération : compte à rebours sur une heure de fin, vibration à la fin.
  useEffect(() => {
    if (phase !== 'rest') return undefined;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= rest.end) {
        Vibration.vibrate([0, 300, 150, 300]);
        // fin du repos : ding-ding
        finRepos.current = true;
        jouerSon('fin_repos');
        setCount(0);
        setPhase('work');
      }
    }, 250);
    return () => clearInterval(id);
  }, [phase, rest.end]);

  // Fin du repos notifiée écran verrouillé : programmée au début du repos, reprogrammée avec « +15 s »,
  // annulée quand on passe le repos, à sa fin ou en quittant le lecteur.
  const restDue = phase === 'rest' ? rest.end : 0;
  useEffect(() => {
    if (restDue)
      programmerFinRepos(restDue, {
        title: t('muscu.reposFiniTitre'),
        body: t('muscu.reposFiniTexte'),
      });
    else annulerFinRepos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restDue]);
  useEffect(() => () => void annulerFinRepos(), []);

  // Légère respiration de l'athlète pendant l'effort.
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (phase !== 'work' || paused) {
      bob.stopAnimation();
      return undefined;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: repMs / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: repMs / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [phase, paused, repMs, bob]);

  const skipRest = () => {
    clearTimeout(sonReposRef.current);
    sonReposRef.current = null;
    setCount(0);
    setPhase('work');
  };
  const addRest = () =>
    setRest((r) => {
      const end = r.end + 15000;
      return { end, total: Math.max(r.total, (end - Date.now()) / 1000) };
    });

  // Retour Android pendant une série commencée : pause et confirmation (les répétitions comptées de la série
  // en cours ne sont pas gardées en quittant) ; sinon retour direct à l'écran portrait.
  const onBack = () => {
    if (Platform.OS === 'web' || phase !== 'work' || count === 0) {
      onClose();
      return;
    }
    setPaused(true);
    ask(t('muscu.seance_player_back_title'), t('muscu.seance_player_back_text'), [
      { text: t('muscu.wk_cancel'), style: 'cancel' },
      { text: t('muscu.wk_close'), style: 'destructive', onPress: onClose },
    ]);
  };

  if (!cur || !x || !st) {
    // Tout est fait : on rend la main (l'écran portrait propose de terminer).
    return null;
  }

  /* ----------------------------------- chiffres affichés ----------------------------------- */
  const total = exs.reduce((n, e) => n + e.sets.length, 0);
  const done = exs.reduce((n, e) => n + e.sets.filter((s2) => s2.done).length, 0);
  // Minutes restantes : temps d'effort des séries à faire + récupérations.
  let left = 0;
  for (const e of exs) {
    const eex = exerciseById(e.exId);
    for (const s2 of e.sets)
      if (!s2.done)
        left +=
          (targetOf(e, s2) *
            (eex && eex.unit === 'sec' ? 1000 : e === x ? tempo : defaultTempo(eex))) /
            1000 +
          (e.rest || 90);
  }
  const minLeft = Math.max(1, Math.round(left / 60));
  const next = exs[cur.i + 1];
  const nextEx = next ? exerciseById(next.exId) : null;
  const restLeft = Math.max(0, Math.ceil((rest.end - now) / 1000));
  const sameNext = cur.j > 0; // la série qui vient est de l'exercice qu'on vient de faire
  const curKg = inheritedKg(x, cur.j);
  const info = setInfo ? setInfo(x.exId, curKg, target) : null;
  const soundBtns = <SoundPills sound={sound} prefs={prefs} ask={ask} t={t} />;

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onBack}>
      <View style={s.root}>
        <View style={[s.rotated, { width: H, height: W, left: (W - H) / 2, top: (H - W) / 2 }]}>
          <View
            style={[
              s.body,
              {
                paddingLeft: Math.max(20, insets.top + 6),
                paddingRight: Math.max(20, insets.bottom + 6),
              },
            ]}
          >
            {phase === 'work' ? (
              <View style={s.workRow}>
                {/* Colonne de gauche : série en cours, étape suivante, exercice suivant */}
                <View style={s.left}>
                  {/* Séance d'une autre personne que la principale : son prénom. */}
                  {prenom ? (
                    <Text style={s.pour} numberOfLines={1}>
                      {t('muscu.seancePour', { prenom })}
                    </Text>
                  ) : null}
                  <View style={s.tileNow}>
                    <View style={s.tileHead}>
                      <View style={s.icoNow}>
                        <Ionicons name="barbell" size={22} color="#fff" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.tileNowName} numberOfLines={2}>
                          {exName(x.exId)}
                        </Text>
                        <Text style={s.tileNowSub}>
                          {t('muscu.av_wk_p_set', { n: cur.j + 1, total: x.sets.length })}
                        </Text>
                      </View>
                    </View>
                    <View style={s.tileCount}>
                      <Text style={s.tileCountLab}>
                        {t(sec ? 'muscu.av_wk_p_secs' : 'muscu.av_wk_p_reps')}
                      </Text>
                      <Text style={s.tileCountVal} maxFontSizeMultiplier={1.1}>
                        {Math.min(count, target)}/{target}
                      </Text>
                    </View>
                    {curKg > 0 ? (
                      <>
                        <Text style={s.tileLoad} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                          <Text style={s.tileLoadKg}>{`${fmt(curKg, 2)} kg`}</Text>
                        </Text>
                        {/* Disques par côté : sur leur propre ligne, réduits pour tenir en entier */}
                        {info && info.sideTxt ? (
                          <Text
                            style={s.tileSide}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.7}
                            maxFontSizeMultiplier={1.2}
                          >
                            {info.sideTxt}
                          </Text>
                        ) : null}
                      </>
                    ) : null}
                    {info && info.prevTxt ? (
                      <Text style={s.tilePrev} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                        {info.prevTxt}
                        {info.deltaTxt ? (
                          <Text style={s.tileDelta}>{`  ${info.deltaTxt}`}</Text>
                        ) : null}
                      </Text>
                    ) : null}
                  </View>
                  <View style={s.tile}>
                    <View style={s.icoSoft}>
                      <Ionicons name="timer-outline" size={22} color={A.greenMid} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.tileTitle} numberOfLines={1}>
                        {t('muscu.av_wk_p_rest')}
                      </Text>
                      <Text style={s.tileSub} numberOfLines={1}>
                        {t('muscu.wk_sec', { n: x.rest || 90 })}
                      </Text>
                    </View>
                  </View>
                  {next && nextEx ? (
                    <View style={s.tile}>
                      <View style={s.icoSoft}>
                        <Ionicons name="barbell-outline" size={22} color={A.greenMid} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.tileTitle} numberOfLines={1}>
                          {exName(next.exId)}
                        </Text>
                        <Text style={s.tileSub} numberOfLines={1}>
                          {t('muscu.av_wk_p_sets_of', {
                            sets: next.sets.length,
                            reps: next.repsMin || '',
                          })}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>

                {/* Colonne de droite : titre, athlète, progression, boutons */}
                <View style={s.right}>
                  <View style={s.titleRow}>
                    <Text style={s.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                      {exName(x.exId)}
                    </Text>
                    <Text style={s.titleSide}>
                      {t('muscu.av_wk_p_ex', { n: cur.i + 1, total: exs.length })}
                    </Text>
                    <IconBtn nav name="close" onPress={onClose} label={t('muscu.wk_close')} />
                  </View>
                  <View style={s.stage}>
                    <View pointerEvents="none" style={s.stageRing} />
                    {/* Toucher l'animation compte la répétition (calque sous les réglages). */}
                    <Pressable
                      style={s.stageTap}
                      onPress={repDone}
                      disabled={sec}
                      accessibilityRole="button"
                      accessibilityLabel={t('muscu.rep_done')}
                    >
                      {nFrames ? (
                        <AnimLoop
                          anim={animationSource}
                          frame={sec ? undefined : fi}
                          playing={running}
                          radius={0}
                          resizeMode="contain"
                          style={s.frame}
                        />
                      ) : (
                        <Animated.View
                          style={[
                            s.athlete,
                            {
                              transform: [
                                {
                                  translateY: bob.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [0, -14],
                                  }),
                                },
                              ],
                            },
                          ]}
                        >
                          <View style={s.head} />
                          <View style={s.torso} />
                        </Animated.View>
                      )}
                    </Pressable>
                    {soundBtns ? <View style={s.sndStage}>{soundBtns}</View> : null}
                    {!sec ? (
                      <TempoControl value={tempo} onChange={changeTempo} style={s.tempoStage} />
                    ) : null}
                  </View>
                  <ProgressSegments total={Math.max(1, total)} current={done} height={4} gap={3} />
                  <View style={s.foot}>
                    <Text style={s.footTxt}>{t('muscu.av_wk_min_left', { n: minLeft })}</Text>
                    <View style={s.btns}>
                      {!sec ? (
                        <TouchableOpacity
                          onPress={repDone}
                          disabled={paused || count >= target}
                          activeOpacity={0.8}
                          hitSlop={SLOP}
                          accessibilityRole="button"
                          style={[s.btnWhite, (paused || count >= target) && s.btnOff]}
                        >
                          <Ionicons name="checkmark" size={16} color={A.ink} />
                          <Text style={s.btnWhiteTxt} numberOfLines={1}>
                            {t('muscu.rep_done')}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        onPress={() => setPaused((p) => !p)}
                        activeOpacity={0.8}
                        hitSlop={SLOP}
                        accessibilityRole="button"
                        style={s.btnWhite}
                      >
                        <Ionicons name={paused ? 'play' : 'pause'} size={16} color={A.ink} />
                        <Text style={s.btnWhiteTxt} numberOfLines={1}>
                          {t(paused ? 'muscu.av_wk_p_resume' : 'muscu.av_wk_p_pause')}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={complete}
                        activeOpacity={0.85}
                        hitSlop={SLOP}
                        accessibilityRole="button"
                        style={s.btnBlack}
                      >
                        <Text style={s.btnBlackTxt} numberOfLines={1}>
                          {t('muscu.av_wk_p_next')}
                        </Text>
                        <Ionicons
                          name="play"
                          size={16}
                          color={MARCHE.surAccent}
                          style={{ marginLeft: ESPACE.s }}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            ) : (
              <View style={s.restRow}>
                <View style={s.restRingBox}>
                  <RingTimer
                    progress={restLeft / Math.max(1, rest.total)}
                    size={Math.min(220, W - 70)}
                    thickness={18}
                  >
                    <Text style={s.restNum} maxFontSizeMultiplier={1.1}>
                      {restLeft}
                    </Text>
                    <Text style={s.restUnit}>{t('muscu.av_wk_p_seconds')}</Text>
                  </RingTimer>
                </View>
                <View style={s.restInfo}>
                  <Text style={s.restKicker}>{t('muscu.av_wk_p_recovery')}</Text>
                  <Text style={s.restTitle}>{t('muscu.av_wk_p_breathe')}</Text>
                  <View style={s.restNext}>
                    <View style={s.icoNext}>
                      <Ionicons name="barbell" size={22} color={A.greenMid} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.restNextLab}>{t('muscu.av_wk_p_then')}</Text>
                      <Text style={s.restNextName} numberOfLines={2}>
                        {sameNext
                          ? `${exName(x.exId)}, ${t('muscu.av_wk_p_set', {
                              n: cur.j + 1,
                              total: x.sets.length,
                            })}`
                          : exName(x.exId)}
                      </Text>
                    </View>
                  </View>
                  <View style={s.restBtns}>
                    <TouchableOpacity
                      onPress={addRest}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      style={[s.restBtn, s.restBtnWhite]}
                    >
                      <Text style={s.restBtnTxt} numberOfLines={1}>
                        {t('muscu.av_wk_plus15')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={skipRest}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      style={[s.restBtn, s.restBtnBlack]}
                    >
                      <Text style={[s.restBtnTxt, { color: MARCHE.surAccent }]} numberOfLines={1}>
                        {t('muscu.wk_rest_skip')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <View style={s.restClose}>
                  {soundBtns}
                  <IconBtn nav name="close" onPress={onClose} label={t('muscu.wk_close')} />
                </View>
              </View>
            )}
          </View>
          {recordAt ? (
            <View pointerEvents="none" style={s.recWrap}>
              <View style={s.recBadge} accessibilityLiveRegion="polite">
                <Ionicons name="trophy" size={16} color={A.ink} />
                <Text style={s.recTxt} maxFontSizeMultiplier={1.2}>
                  {t('muscu.seance_new_record')}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: A.bg, overflow: 'hidden' },
  rotated: { position: 'absolute', backgroundColor: A.bg, transform: [{ rotate: '90deg' }] },
  body: { flex: 1, paddingTop: 16, paddingBottom: 16 },
  workRow: { flex: 1, flexDirection: 'row' },
  left: { width: 196, marginRight: 16 },
  pour: { ...TYPO.boutonPetit, color: A.muted, marginBottom: ESPACE.xs },
  tileNow: {
    backgroundColor: A.greenMid,
    borderRadius: RAYON.carte,
    padding: ESPACE.m,
    marginBottom: ESPACE.s,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    elevation: 2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  tileHead: { flexDirection: 'row', alignItems: 'center' },
  icoNow: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  tileNowName: { color: '#fff', fontSize: 13, fontWeight: '700', lineHeight: 16 },
  tileNowSub: { color: A.greenLight, fontSize: 12, fontWeight: '500', marginTop: 2 },
  tileCount: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 10,
    paddingHorizontal: ESPACE.m,
    height: 40,
    marginTop: ESPACE.s,
  },
  tileCountLab: { color: A.greenLight, fontSize: 12, fontWeight: '600' },
  tileCountVal: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tileLoad: { color: A.greenLight, fontSize: 12, fontWeight: '600', marginTop: 8, lineHeight: 16 },
  tileLoadKg: { color: '#fff', fontWeight: '700' },
  tileSide: {
    color: A.greenLight,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
    lineHeight: 15,
  },
  tilePrev: { color: A.greenLight, fontSize: 12, fontWeight: '500', marginTop: 4, lineHeight: 16 },
  tileDelta: { color: '#fff', fontWeight: '700' },
  recWrap: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' },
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
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    padding: ESPACE.s,
    marginBottom: ESPACE.s,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  icoSoft: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: A.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  tileTitle: { fontSize: 13, fontWeight: '700', color: A.ink },
  tileSub: { fontSize: 12, fontWeight: '500', color: A.muted, marginTop: 1 },
  right: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  title: { ...TYPE.h2, flex: 1, fontSize: 20 },
  titleSide: { ...TYPE.label, marginHorizontal: ESPACE.s, flexShrink: 0 },
  stage: {
    flex: 1,
    backgroundColor: MARCHE.reussiFond,
    borderRadius: RAYON.carte,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: ESPACE.s,
  },
  stageTap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'flex-end' },
  stageRing: {
    position: 'absolute',
    left: '30%',
    top: -40,
    width: 250,
    height: 250,
    borderRadius: 125,
    borderWidth: 1.5,
    borderColor: 'rgba(47,125,56,0.18)',
  },
  frame: { width: '100%', height: '100%', aspectRatio: undefined, backgroundColor: 'transparent' },
  athlete: { alignItems: 'center', marginBottom: -4 },
  head: { width: 56, height: 56, borderRadius: 28, backgroundColor: A.greenMid, marginBottom: 6 },
  torso: {
    width: 150,
    height: 96,
    borderTopLeftRadius: 75,
    borderTopRightRadius: 75,
    backgroundColor: A.greenDark,
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  footTxt: { ...TYPE.label, fontSize: 12 },
  btns: { flexDirection: 'row', alignItems: 'center' },
  btnWhite: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.boutonPetit,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.bouton,
    backgroundColor: A.card,
    marginRight: ESPACE.m,
  },
  btnOff: { opacity: 0.45 },
  btnWhiteTxt: { marginLeft: ESPACE.s, ...TYPO.boutonPetit, color: A.ink },
  btnBlack: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.boutonPetit,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.bouton,
    backgroundColor: A.black,
  },
  btnBlackTxt: { ...TYPO.boutonPetit, color: MARCHE.surAccent },
  restRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  restRingBox: { marginRight: ESPACE.xl, alignItems: 'center', justifyContent: 'center' },
  restNum: { fontSize: 64, lineHeight: 66, fontWeight: '700', letterSpacing: -2, color: A.ink },
  restUnit: { fontSize: 15, fontWeight: '500', color: A.muted, marginTop: 2 },
  restInfo: { flex: 1 },
  restKicker: { fontSize: 15, fontWeight: '700', color: A.greenText },
  restTitle: { ...TYPE.h1, marginTop: ESPACE.xs, marginBottom: ESPACE.m },
  restNext: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    padding: ESPACE.m,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  icoNext: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: A.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  restNextLab: { ...TYPE.small },
  restNextName: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5, color: A.ink },
  restBtns: { flexDirection: 'row', justifyContent: 'space-between', marginTop: ESPACE.l },
  restBtn: {
    height: TAILLES.bouton,
    paddingHorizontal: ESPACE.xl,
    borderRadius: RAYON.bouton,
    justifyContent: 'center',
  },
  restBtnWhite: { backgroundColor: A.card },
  restBtnBlack: { backgroundColor: A.black },
  restBtnTxt: { ...TYPO.bouton, color: A.ink },
  restClose: { position: 'absolute', right: 0, top: 0, flexDirection: 'row', alignItems: 'center' },
  sndStage: { position: 'absolute', top: 10, right: 10 },
  tempoStage: { position: 'absolute', top: 10, left: 10 },
}));
