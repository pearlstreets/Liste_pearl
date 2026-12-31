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
import { A, TYPE, IconBtn, ProgressSegments, ask } from './kit';
import { useMuscu } from './MuscuContext';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { chronoDuree, dureeLongue } from '../../../lib/menus/muscuDuree';
import AnimLoop from './AnimLoop';
import ColonneEtapes from './ColonneEtapes';
import ChronoRepos from './ChronoRepos';
import { useAnimFor } from './AnimPerso';
import { colonneVideo, etapesApres, nSur } from '../../../lib/menus/muscuColonne';
import TempoControl, { useTempo } from './TempoControl';
import { beatBetween, defaultTempo, repClock } from '../../../lib/menus/muscuTempo';
import BoutonSon from './BoutonSon';
import BoutonVideo, { RondVideo } from './BoutonVideo';
import { boutonVideo, gelerRepos } from '../../../lib/menus/muscuSerieAuto';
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
 * Décalage des ronds pour les poser dans les coins bas de l'image 16:9 affichée en contain dans la zone
 * { w, h } (bandes vides à gauche et à droite, ou en haut et en bas) ; zone pas encore mesurée : bords à 8.
 */
export function coinsImage169({ w, h }) {
  if (!(w > 0 && h > 0)) return { gauche: null, droite: null };
  const imgW = Math.min(w, (h * 16) / 9);
  const imgH = (imgW * 9) / 16;
  const bx = Math.max(0, Math.round((w - imgW) / 2));
  const by = Math.max(0, Math.round((h - imgH) / 2));
  return { gauche: { left: 8 + bx, bottom: 8 + by }, droite: { right: 8 + bx, bottom: 8 + by } };
}

/**
 * Props :
 *  - onClose : retour à l'écran portrait ;
 *  - onFinish : appelé quand la dernière série est faite (sinon onClose) ;
 *  - setInfo(exId, kg, reps) : textes de la série venant de l'écran portrait, { sideTxt (disques par côté),
 *    prevTxt (« Précédent »), deltaTxt (écart) } ; facultatif ;
 *  - prevRecords : records des séances d'avant (records()), sinon calculés ici ;
 *  - onPrev, prevOff : « Précédent » (exercice d'avant, grisé au premier), à la place de « Répétition faite » ;
 *  - cursorOf(active) : série à faire (exercice choisi sur l'écran portrait), sinon findCursor ;
 *  - lanceDepart : séance déjà lancée avec « Commencer » sur l'écran portrait (absent : part tout seul, comme
 *    avant) ; sinon rien ne démarre avant « Commencer » (bouton en bas à gauche de la vidéo, demande du 16/12) ;
 *  - pauseDepart, onPause(p) : pause partagée avec l'écran portrait ; onLancer : « Commencer » touché ici ;
 *  - compteDepart { key, n } : répétitions déjà comptées sur l'écran portrait pour la série en cours (le compte
 *    continue au lieu de repartir de zéro) ; onCompte(key, n) : le compte rendu à l'écran portrait ;
 *  - reposDepart : repos en cours sur l'écran portrait ({ end, total, gel… } ou null), continué ici ;
 *    onRepos(repos ou null) : le repos en cours ici, que l'écran portrait reprend à la fermeture ;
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
  onPrev,
  prevOff = false,
  lanceDepart,
  pauseDepart,
  onLancer,
  onPause,
  compteDepart,
  onCompte,
  reposDepart,
  onRepos,
  chauffe = null, // série d'échauffement en cours { cle, kg, reps, n, total } : validée par onChauffe, jamais notée
  onChauffe,
}) {
  const { width: W, height: H } = useWindowDimensions();
  // Écran déjà en paysage (tablette, fenêtre large) : le lecteur n'est pas couché.
  const couche = H >= W;
  const long = Math.max(W, H);
  const court = Math.min(W, H);
  const insets = useSafeAreaInsets();
  const { active, setActive, exName, t, fmt, log, prenom } = useMuscu();
  const animFor = useAnimFor();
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
  // Haut de l'animation sous le titre (mesuré) : la carte en cours de la colonne commence au même niveau.
  const [hautTitre, setHautTitre] = useState(52);
  // Taille de la zone de l'animation (mesurée) : les ronds se posent dans les coins de l'image 16:9 en contain,
  // pas aux bords de la zone (demande du 16/12).
  const [stageDim, setStageDim] = useState({ w: 0, h: 0 });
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

  const [phase, setPhase] = useState(reposDepart ? 'rest' : 'work'); // 'work' | 'rest'
  // Séance lancée (« Commencer ») : tout s'enchaîne seul ; pause partagée avec l'écran portrait.
  const [lance, setLance] = useState(lanceDepart === undefined ? true : !!lanceDepart);
  const [paused, setPaused] = useState(!!pauseDepart);
  const onPauseRef = useRef(onPause);
  onPauseRef.current = onPause;
  useEffect(() => {
    if (onPauseRef.current) onPauseRef.current(paused);
  }, [paused]);
  // Série lancée sur l'écran portrait : le compte reprend où il en était (même série), sans « un » de départ.
  const [depart] = useState(() => {
    if (!compteDepart || !(compteDepart.n > 0) || !active) return null;
    let c0;
    try {
      c0 = cursorOf ? cursorOf(active) : findCursor(active);
    } catch {
      c0 = findCursor(active);
    }
    const cle0 = chauffe ? chauffe.cle : c0 && `${c0.i}-${c0.j}`;
    return c0 && cle0 === compteDepart.key ? compteDepart : null;
  });
  const [count, setCount] = useState(depart ? depart.n : 0);
  const [rest, setRest] = useState(reposDepart || { end: 0, total: 1 }); // gel : ms restantes figées pendant la pause
  // Repos rendu à l'écran portrait : en revenant, il continue au lieu de lancer la série suivante.
  const onReposRef = useRef(onRepos);
  onReposRef.current = onRepos;
  useEffect(() => {
    if (onReposRef.current) onReposRef.current(phase === 'rest' ? rest : null);
  }, [phase, rest]);
  // Son de début du repos en attente (après le son de série) : annulé si le repos est passé ou l'écran fermé.
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const sonReposRef = useRef(null);
  useEffect(() => () => clearTimeout(sonReposRef.current), []);
  // Heure courante : redessine pendant le repos (le chrono affiché suit sa propre horloge).
  const [, setNow] = useState(Date.now());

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
  const target = chauffe ? chauffe.reps : targetOf(x, st);
  const key = !cur ? 'fin' : chauffe ? chauffe.cle : `${cur.i}-${cur.j}`;
  const chauffeRef = useRef(null);
  chauffeRef.current = chauffe ? { ...chauffe, faite: onChauffe } : null;
  const [tempo, changeTempo] = useTempo(ex);
  const repMs = sec ? TEMPO_SEC : tempo;

  // Sons : réglages gardés sur l'appareil, rien sans expo-audio.
  const sound = muscuAudioAvailable();
  // Même état que l'écran portrait et sa feuille Musique (services/muscuAudio.js, useSoundPrefs).
  const prefs = useSoundPrefs();
  // Son seulement pendant la série : rien au repos, en pause ni une fois la séance finie.
  const hasCur = !!cur;
  const enSerie = lance && phase === 'work' && hasCur;
  const regle = { dispo: sound, pret: prefs.ready, enSerie, enPause: paused };
  const voiceRef = useRef(false);
  voiceRef.current = sonPendantSerie({ ...regle, reglage: prefs.voice });
  // Musique : même règle que l'écran portrait (elle y joue déjà avant « Commencer »), agrandir ne la coupe pas.
  const musicOn = sonPendantSerie({ ...regle, enSerie: phase === 'work' && hasCur, reglage: prefs.music });
  useEffect(() => {
    setMusic(musicOn);
  }, [musicOn]);
  useEffect(() => {
    keepSounds();
    beginSoundSession();
    // La musique n'est pas coupée ici : l'écran portrait la continue ; dernier écran fermé, endSoundSession la coupe.
    return () => {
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
  const pauseRef = useRef({ paused: false, count: 0, lance: false });
  pauseRef.current = { paused, count, lance };

  /**
   * Valide la série en cours avec les valeurs prescrites, puis lance la récupération. « Suivant » pendant
   * une pause en cours de série : seules les répétitions comptées sont notées.
   */
  const complete = useCallback(() => {
    const a = activeRef.current;
    const c = pick(a);
    if (!a || !c) return;
    // Échauffement : rien n'est noté dans la séance ni dans les records, seulement un repos court.
    const w = chauffeRef.current;
    if (w) {
      chauffeRef.current = null; // double appui : le second ne valide rien de plus
      tapSet();
      const derniere = w.n + 1 >= w.total;
      if (derniere) jouerSon('echauffement_fini');
      if (w.faite) w.faite();
      setCount(0);
      const sec0 = derniere ? 60 : 45;
      const t0 = Date.now();
      const repos0 = { end: t0 + sec0 * 1000, total: sec0, fromI: c.i, at: t0, warm: true };
      setRest(gelerRepos(repos0, pauseRef.current.lance && pauseRef.current.paused, t0));
      setNow(t0);
      setPhase('rest');
      phaseRef.current = 'rest';
      return;
    }
    const xx = a.exercises[c.i];
    const prevu = targetOf(xx, xx.sets[c.j]);
    const { paused: enPause, count: compte, lance: lancee } = pauseRef.current;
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
    // « Suivant » en pause : le repos part figé, il repart avec « Reprendre ».
    const t1 = Date.now();
    // fromI, fromJ : la série qui vient d'être faite, pour l'écran portrait.
    const repos = { end: t1 + total * 1000, total, fromI: c.i, fromJ: c.j, at: t1 };
    setRest(gelerRepos(repos, lancee && enPause, t1));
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
  const clockRef = useRef({ start: null, frac: 0, key: depart ? depart.key : null });
  const targetRef = useRef(target);
  targetRef.current = target;
  const countRef = useRef(0);
  countRef.current = count;
  // Compte rendu à l'écran portrait : en revenant, la série continue au même compte.
  const onCompteRef = useRef(onCompte);
  onCompteRef.current = onCompte;
  useEffect(() => {
    if (onCompteRef.current && cur) onCompteRef.current(key, count);
  }, [key, count]);
  const running = lance && phase === 'work' && !paused && !!cur;
  const longue = sec && dureeLongue(target);
  useEffect(() => {
    if (!running) return undefined;
    const c = clockRef.current;
    if (c.key !== key) {
      c.key = key;
      c.frac = 0;
      setFi(0);
      // Début de série : bip aigu avec le premier aller.
      if (!sec && voiceRef.current) playBeat('tac');
    }
    c.start = Date.now() - c.frac * repMs;
    const step = !sec && nFrames ? Math.min(250, repMs / nFrames) : 250;
    let last = Date.now();
    const id = setInterval(() => {
      const t0 = Date.now();
      // Minuterie suspendue (écran verrouillé, autre app) : le temps passé hors de l'app ne compte aucune
      // répétition, l'horloge reprend où elle était.
      // Longue durée (course, vélo) : le temps passé écran éteint compte.
      if (!longue && t0 - last > Math.max(1500, step * 4)) c.start += t0 - last - step;
      last = t0;
      const r = repClock(c.start, t0, repMs);
      // Repères rythmiques : « tic » à mi-boucle (descente), « tac » en fin de boucle (montée).
      const beat = sec ? null : beatBetween(c.frac, r.done + r.phase);
      // Pas de bip aigu après le dernier retour : la série est finie.
      const finie = beat === 'tac' && countRef.current + r.done >= targetRef.current;
      if (beat && !finie && voiceRef.current) playBeat(beat);
      // Dernière répétition finie : triple bip, une seule fois.
      const bipFin =
        !sec && countRef.current < targetRef.current && countRef.current + r.done >= targetRef.current;
      if (bipFin && voiceRef.current) playBeat('fin');
      c.start = r.start;
      c.frac = r.phase;
      if (r.done > 0) setCount((n) => Math.min(targetRef.current, n + r.done));
      if (!sec && nFrames) setFi(Math.min(nFrames - 1, Math.floor(r.phase * nFrames)));
    }, step);
    return () => {
      clearInterval(id);
      c.frac = Math.min(0.999, Math.max(0, (Date.now() - c.start) / repMs));
    };
  }, [running, key, repMs, sec, nFrames, longue]);

  // App quittée ou écran verrouillé pendant une série : pause, aucune répétition comptée en son absence.
  useEffect(() => {
    if (!running || longue) return undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') setPaused(true);
    });
    return () => {
      if (sub && sub.remove) sub.remove();
    };
  }, [running, longue]);

  /** Répétition faite : compte tout de suite (sans dépasser la cible) et recale l'horloge. */
  const repDone = () => {
    if (!running || sec) return;
    const c = clockRef.current;
    c.start = Date.now();
    c.frac = 0;
    setFi(0);
    // Dernière répétition comptée à la main : triple bip, comme à l'horloge.
    if (countRef.current < targetRef.current && countRef.current + 1 >= targetRef.current && voiceRef.current)
      playBeat('fin');
    setCount((n) => Math.min(targetRef.current, n + 1));
  };

  // Deux boutons (31/12) : « Précédent » passe à l'exercice d'avant ; « Recommencer » remet la série à zéro (en
  // pause, elle reste en pause).
  const precedentOff = prevOff || !onPrev;
  const onPrecedent = () => {
    if (precedentOff) return;
    setCount(0);
    onPrev();
  };
  const recommencerOff = !lance || count === 0;
  const onRecommencer = () => {
    if (recommencerOff) return;
    const c = clockRef.current;
    c.start = Date.now();
    c.frac = 0;
    if (!running) c.key = null;
    else if (!sec && voiceRef.current) playBeat('tac');
    countRef.current = 0;
    setFi(0);
    setCount(0);
    tapSet();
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
    if (!prefs.ready || !lance) return;
    const before = prevPhase.current;
    prevPhase.current = phase;
    if (phase !== 'work' || !cur || !x) return;
    if (before === null) say('c_est_parti');
    else if (before === 'rest') {
      // repos fini tout seul : la voix attend la fin du ding-ding
      const apres = finRepos.current && sonsActifs() ? dureeSon('fin_repos') + 100 : 0;
      finRepos.current = false;
      if (cur.j === 0 && !rest.warm) say('exercice_suivant', apres);
      else say(cur.j === x.sets.length - 1 ? 'derniere' : 'serie_suivante', apres);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, prefs.ready, lance]);

  // Récupération : compte à rebours sur une heure de fin, vibration à la fin.
  const restGel = rest.gel != null;
  useEffect(() => {
    // Repos en pause : figé, il ne finit jamais seul.
    if (phase !== 'rest' || restGel) return undefined;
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
  }, [phase, rest.end, restGel]);

  // Fin du repos notifiée écran verrouillé : programmée au début du repos, reprogrammée avec « +15 s »,
  // annulée quand on passe le repos, à sa fin ou en quittant le lecteur.
  const restDue = phase === 'rest' && !restGel ? rest.end : 0;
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
          isInteraction: false,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: repMs / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
          isInteraction: false,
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
      if (r.gel != null) return { ...r, gel: r.gel + 15000, total: Math.max(r.total, (r.gel + 15000) / 1000) };
      const end = r.end + 15000;
      return { ...r, end, total: Math.max(r.total, (end - Date.now()) / 1000) };
    });

  /** « Commencer » (bouton de la vidéo) : la séance part et s'enchaîne seule jusqu'à la fin. */
  const commencer = () => {
    tapSet();
    setPaused(false);
    setLance(true);
    if (onLancer) onLancer();
  };
  /** Pause / Reprendre (bouton de la vidéo et « Pause ») : fige l'horloge, la voix et le repos. */
  const basculerPause = () => {
    const p = !pauseRef.current.paused;
    pauseRef.current = { ...pauseRef.current, paused: p };
    setPaused(p);
    setRest((r) => gelerRepos(r, p, Date.now()));
  };
  const etatVideo = boutonVideo({ enchainement: lance, paused });
  const coinsImage = coinsImage169(stageDim);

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
  // Colonne des étapes « comme la vidéo » (environ 27 % de la largeur couchée). Vignettes bornées à la hauteur
  // libre : la carte en cours commence au niveau de l'animation (hautTitre, mesuré), et il reste de la place
  // pour la liste « À suivre » (iPhone SE couché compris).
  const colW = Math.round(Math.min(240, Math.max(170, long * 0.27)));
  const libreCol = Math.max(0, court - 32 - hautTitre - (prenom ? 20 : 0) - 200);
  const hautVignette = Math.round(Math.max(44, Math.min(colW * 0.56, libreCol * 0.6)));
  const hautSuivant = Math.round(Math.max(36, Math.min(colW * 0.44, libreCol * 0.4)));
  const chronoGrand = Math.round(Math.max(90, Math.min(200, court - 200)));
  // Plein écran : toutes les étapes suivantes jusqu'à la fin de la séance (demande du 16/12) : la prochaine en
  // carte grise, le reste dans « À suivre » (séries d'un même exercice regroupées, repos en petite ligne). En
  // série : repos qui suit, suite de l'exercice, exercice suivant… ; pendant le repos : la série qui vient.
  const etapes =
    phase === 'rest' || chauffe
      ? [{ type: 'serie', i: cur.i, j: cur.j }, ...etapesApres(active, cur, pick, restAfter)]
      : etapesApres(active, cur, pick, restAfter);
  const colonne = colonneVideo(etapes, exs, {
    t,
    nom: (xe) => exName(xe.exId),
    anim: (xe) => animFor(xe.exId),
    sec: (xe) => {
      const ee = exerciseById(xe.exId);
      return !!ee && ee.unit === 'sec';
    },
    but: (xe, j) => targetOf(xe, xe.sets[j]),
  });
  const curKg = chauffe ? chauffe.kg : inheritedKg(x, cur.j);
  const info = setInfo && !chauffe ? setInfo(x.exId, curKg, target) : null;
  // Sous la vidéo : la charge et la fois d'avant, seulement quand il y en a une.
  const chargeTxt = curKg > 0 ? [`${fmt(curKg, 2)} kg`, info && info.sideTxt].filter(Boolean).join(' · ') : '';
  const avantTxt = (info && info.prevTxt) || '';
  // Petit téléphone couché : les quatre boutons tiennent sur une ligne sans leurs icônes.
  const serre = stageDim.w > 0 && stageDim.w < 500;

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onBack}>
      <View style={s.root}>
        <View
          style={[
            s.rotated,
            couche
              ? { width: H, height: W, left: (W - H) / 2, top: (H - W) / 2 }
              : { width: W, height: H, left: 0, top: 0, transform: [] },
          ]}
        >
          <View
            style={[
              s.body,
              {
                paddingLeft: Math.max(20, (couche ? insets.top : insets.left) + 6),
                paddingRight: Math.max(20, (couche ? insets.bottom : insets.right) + 6),
              },
              // Pas couché : la barre d'état et la barre du bas sont en haut et en bas du lecteur.
              couche
                ? null
                : {
                    paddingTop: Math.max(16, insets.top + 6),
                    paddingBottom: Math.max(16, insets.bottom + 6),
                  },
            ]}
          >
            <View style={s.workRow}>
              {/* Colonne des étapes à gauche « comme la vidéo » (carte en cours bordée de jaune, carte suivante grise, puis
                  « À suivre »), alignée sur le haut de l'animation, demande du 16/12 */}
              <View style={[s.left, { width: colW, paddingTop: Math.max(0, hautTitre - (prenom ? 20 : 0)) }]}>
                {/* Temps restant tout en haut à gauche, à la hauteur du titre de la séance (31/12). */}
                <View style={[s.resteBox, { height: Math.max(20, hautTitre - 10 - (prenom ? 20 : 0)) }]}>
                  <Text style={s.resteTxt} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                    {t('muscu.av_wk_min_left', { n: minLeft })}
                  </Text>
                </View>
                {/* Séance d'une autre personne que la principale : son prénom. */}
                {prenom ? (
                  <Text style={s.pour} numberOfLines={1}>
                    {t('muscu.seancePour', { prenom })}
                  </Text>
                ) : null}
                <ColonneEtapes
                  t={t}
                  largeur={colW}
                  hautVignette={hautVignette}
                  hautSuivant={hautSuivant}
                  nom={exName(x.exId)}
                  anim={animationSource}
                  repos={phase === 'rest' ? rest : null}
                  serie={
                    chauffe
                      ? {
                          label: t('muscu.sx.col_echauffement_court', 'Échauf.'),
                          valeur: nSur(chauffe.n + 1, chauffe.total),
                        }
                      : { label: t('muscu.sx.col_serie', 'Série'), valeur: nSur(cur.j + 1, x.sets.length) }
                  }
                  reps={
                    sec
                      ? {
                          label: t('muscu.sx.col_duree', 'Durée'),
                          court: t('muscu.sx.col_duree_court', 'Durée'),
                          valeur: dureeLongue(target)
                            ? `${chronoDuree(Math.min(count, target))} / ${chronoDuree(target)}`
                            : `${nSur(count, target)} s`,
                        }
                      : {
                          label: t('muscu.sx.col_reps', 'Répétitions'),
                          court: t('muscu.sx.col_reps_court', 'Rép.'),
                          valeur: nSur(count, target),
                        }
                  }
                  repsA11y={sec ? undefined : t('muscu.wk_reps_count', { n: Math.min(count, target), total: target })}
                  enPause={paused}
                  suivant={colonne.suivant}
                  reste={colonne.reste}
                />
              </View>

              {/* À droite : titre de la séance, trait fin, grande animation (ou chrono du
                  repos), progression et boutons */}
              <View style={s.right}>
                <View style={s.titleRow}>
                  <Text style={s.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                    {active.name || t('muscu.av_today_sessionOfDay')}
                  </Text>
                  <Text style={s.titleSide}>
                    {t('muscu.av_wk_p_ex', { n: cur.i + 1, total: exs.length })}
                  </Text>
                  <IconBtn nav name="close" onPress={onClose} label={t('muscu.wk_close')} />
                </View>
                <View style={s.trait} />
                <View
                  style={s.stage}
                  onLayout={(e) => {
                    const l = e.nativeEvent.layout;
                    setHautTitre(Math.round(l.y));
                    setStageDim({ w: Math.round(l.width), h: Math.round(l.height) });
                  }}
                >
                  {phase === 'work' ? (
                    <>
                      {/* Toucher l'animation compte la répétition. */}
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
                    </>
                  ) : (
                    <ChronoRepos rest={rest} size={chronoGrand} texte t={t} />
                  )}
                  {/* Ronds compacts dans les coins bas de l'image : Commencer, puis Pause / Reprendre à gauche, son
                      (voix, musique, bruitages) à droite (demande du 16/12) */}
                  <BoutonVideo
                    t={t}
                    etat={etatVideo}
                    onPress={etatVideo === 'commencer' ? commencer : basculerPause}
                    style={[s.departStage, coinsImage.gauche]}
                  />
                  <RondVideo
                    icone="contract-outline"
                    onPress={onClose}
                    label={t('muscu.wk_close')}
                    style={[s.reduireStage, coinsImage.droite && { right: coinsImage.droite.right, top: coinsImage.droite.bottom }]}
                  />
                  <BoutonSon t={t} style={[s.sonStage, coinsImage.droite]} />
                </View>
                {/* Rythme hors de l'image, sous l'animation, sur une ligne : rien ne cache le personnage (16/12) */}
                {phase === 'work' && !sec ? (
                  <TempoControl value={tempo} onChange={changeTempo} style={s.tempoLigne} />
                ) : null}
                <ProgressSegments total={Math.max(1, total)} current={done} height={4} gap={3} />
                {phase === 'work' && (chargeTxt || avantTxt) ? (
                  <Text style={s.footTxt} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                    {[chargeTxt, avantTxt].filter(Boolean).join('   ')}
                    {avantTxt && info.deltaTxt ? <Text style={s.tileDelta}>{`  ${info.deltaTxt}`}</Text> : null}
                  </Text>
                ) : null}
                <View style={s.foot}>
                  {phase === 'work' ? (
                    <View style={s.btns}>
                      {/* « Précédent » (exercice d'avant, grisé au premier) à gauche de « Recommencer » (31/12). */}
                      <TouchableOpacity
                        onPress={onPrecedent}
                        disabled={precedentOff}
                        activeOpacity={0.8}
                        hitSlop={SLOP}
                        accessibilityRole="button"
                        style={[s.btnWhite, precedentOff && s.btnOff]}
                      >
                        {serre ? null : <Ionicons name="play-back" size={16} color={A.ink} />}
                        <Text style={[s.btnWhiteTxt, serre && s.sansIcone]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>
                          {t('muscu.wk_col_prev')}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={onRecommencer}
                        disabled={recommencerOff}
                        activeOpacity={0.85}
                        hitSlop={SLOP}
                        accessibilityRole="button"
                        style={[s.btnBlack, recommencerOff && s.btnOff]}
                      >
                        {serre ? null : (
                          <Ionicons name="refresh" size={16} color={MARCHE.surAccent} style={{ marginRight: 6 }} />
                        )}
                        <Text style={s.btnBlackTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>
                          {t('cook.k.restart')}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={basculerPause}
                        activeOpacity={0.8}
                        hitSlop={SLOP}
                        accessibilityRole="button"
                        style={s.btnWhite}
                      >
                        {serre ? null : <Ionicons name={paused ? 'play' : 'pause'} size={16} color={A.ink} />}
                        <Text style={[s.btnWhiteTxt, serre && s.sansIcone]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>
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
                        <Text style={s.btnBlackTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>
                          {t('muscu.av_wk_p_next')}
                        </Text>
                        {serre ? null : (
                          <Ionicons name="play" size={16} color={MARCHE.surAccent} style={{ marginLeft: 6 }} />
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={s.btns}>
                      <TouchableOpacity
                        onPress={addRest}
                        activeOpacity={0.8}
                        hitSlop={SLOP}
                        accessibilityRole="button"
                        style={s.btnWhite}
                      >
                        <Text style={[s.btnWhiteTxt, { marginLeft: 0 }]} numberOfLines={1}>
                          {t('muscu.av_wk_plus15')}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={skipRest}
                        activeOpacity={0.85}
                        hitSlop={SLOP}
                        accessibilityRole="button"
                        style={s.btnBlack}
                      >
                        <Text style={s.btnBlackTxt} numberOfLines={1}>
                          {t('muscu.wk_rest_skip')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            </View>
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
  left: { marginRight: 18 },
  pour: { ...TYPO.boutonPetit, color: A.muted, marginBottom: ESPACE.xs },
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
  right: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  title: { flex: 1, fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.5, color: A.ink },
  trait: { height: StyleSheet.hairlineWidth * 2, backgroundColor: A.ring, marginBottom: ESPACE.s },
  resteBox: { position: 'absolute', top: 0, left: 0, right: 0, justifyContent: 'center' },
  resteTxt: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: A.muted },
  tileDelta: { color: A.ink, fontWeight: '700' },
  titleSide: { ...TYPE.label, marginHorizontal: ESPACE.s, flexShrink: 0 },
  stage: {
    flex: 1,
    backgroundColor: A.bg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: ESPACE.s,
  },
  stageTap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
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
  foot: { marginTop: 8 },
  footTxt: { ...TYPE.label, fontSize: 12, marginTop: 6 },
  // Boutons sur toute la largeur, même écart partout.
  btns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btnWhite: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    flexShrink: 1,
    height: TAILLES.boutonPetit,
    paddingHorizontal: 10,
    borderRadius: RAYON.bouton,
    backgroundColor: A.card,
    borderWidth: 1,
    borderColor: A.line,
  },
  btnOff: { opacity: 0.45 },
  btnWhiteTxt: { marginLeft: 6, flexShrink: 1, ...TYPO.boutonPetit, color: A.ink },
  sansIcone: { marginLeft: 0 },
  btnBlack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    flexShrink: 1,
    height: TAILLES.boutonPetit,
    paddingHorizontal: 10,
    borderRadius: RAYON.bouton,
    backgroundColor: A.black,
  },
  btnBlackTxt: { flexShrink: 1, ...TYPO.boutonPetit, color: MARCHE.surAccent },
  tempoLigne: { alignSelf: 'center', marginBottom: ESPACE.s },
  reduireStage: { position: 'absolute', right: 8, top: 8 },
  sonStage: { position: 'absolute', right: 8, bottom: 8 },
  departStage: { position: 'absolute', left: 8, bottom: 8 },
}));
