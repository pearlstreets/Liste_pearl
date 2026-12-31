// Mode cuisine optimisé (maquette v15) : la recette en liste, dans l'ordre qui fait gagner le plus de
// temps. Pendant une cuisson on fait la suite ; ce qui vient d'être prêt passe devant ; ce qui se
// sert chaud est lancé juste à temps. Plan : lib/menus/cookPlan.js ; déroulé : lib/menus/cookEngine.js.
// Le repas en cours est sauvegardé : fermer l'écran ou l'application ne perd rien.
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  I18nManager,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Animated,
  AppState,
  Platform,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../ui/IoniconsSens';
import { scaleIngredients, normalizeLang } from '../../lib/menus';
import { appliquerSubstitutions } from '../../lib/menus/substitutions';
import { nomAvecQualite, qualiteDe } from '../../lib/menus/qualites';
import { getTexts } from '../../lib/menus/recipes';
import { buildCookPlan } from '../../lib/menus/cookPlan';
import { isMondeId } from '../../lib/menus/catalog';
import { texteRemplacements } from './cuisine/remplacements';
import useRecipeSteps, { StepsPending } from './useRecipeSteps';
import NoteRapide from './gouts/NoteRapide';
import useNotePrivee from './gouts/useNotePrivee';
import { activeMembers } from '../../lib/menus/needs';
import {
  initState,
  validState,
  current,
  stuck,
  can,
  missing,
  waitSec,
  allDone,
  doneCount,
  active,
  launch,
  passerAttente,
  finish,
  toggleStep,
  toggleCook,
  toggleAll,
  cancelCook,
  undo as undoState,
  advance,
  remaining,
  cookTaskIndex,
  MAX_UNDO,
} from '../../lib/menus/cookEngine';
import {
  feedback,
  keepScreenOn,
  askCookPermission,
  scheduleCookAlarms,
  cancelCookAlarms,
} from '../../services/cookAlerts';
import { TAILLES, RAYON, TYPO } from './theme';
import { MARCHE } from '../ui/marche';
import { useMenus } from './MenusContext';
import useLectureVoix from './useLectureVoix';
import BoutonLectureVoix from './BoutonLectureVoix';
import useT from './useT';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import { lierUnites, lierQuantite } from '../../lib/menus/espacesInsecables';
import { IngredientThumb } from './RecipeVisual';
import { creerStyles } from '../ui/apparence';
import { jouerSon } from '../../lib/natif/sons';
import { useSonsMinuteurs, sonLancement, ambianceDe } from '../../lib/natif/sonsMinuteur';
import TexteEquilibre from '../ui/TexteEquilibre';
import MinuteursLibres, { oublierMinuteursLibres } from './MinuteursLibres';
import { plusUneMinuteCuisson, plusUneMinuteEtape } from '../../lib/menus/minuteurs';
import useCuisineFinie from './useCuisineFinie';
import { repasCuisineFinie } from '../../lib/menus/menusElan';
import { dateDe } from '../../lib/menus/suivi';
import {
  lignesDeCles,
  clesParEtape,
  remplacementsParEtape,
  aPrevoir,
  dureeRecette,
} from '../../lib/menus/cuisineVue';
import {
  PleinEcran,
  Entete,
  Bouton,
  BoutonIcone,
  Progression,
  IngredientsEtape,
  RappelRemplacement,
  Feuille,
  Bandeau,
  toucher,
  useBas,
  CREME,
  SECOND,
  AVENIR,
  CONTOUR,
  CARTE,
  CARTE_HAUTE,
  ETEINT,
  ORANGE,
} from './cuisine/ui';
import Prep from './cuisine/Prep';
import Fin from './cuisine/Fin';
import { phraseDuree } from '../../lib/menus/duree';

// ancienne clé unique (un seul repas en cours pour toutes les recettes) : relue une fois pour migrer
export const SAVE_KEY = 'menus.cuisineEnCours';
// une sauvegarde par recette : cuisiner B ne fait plus perdre la progression ni les alarmes de A
export const saveKeyOf = (id) => `${SAVE_KEY}.${id}`;
// minuteurs libres (« + Minuteur ») d'une recette : à part du déroulé, eux aussi gardés à la fermeture
const libresKeyOf = (id) => `menus.minuteursLibres.${id}`;
const SAVE_MAX_MS = 12 * 3600 * 1000;
const TICK_MS = 500;

const fmt = (sec) => {
  const x = Math.max(0, Math.ceil(sec));
  const m = Math.floor(x / 60);
  const s = x % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};
const minutes = (sec) => Math.max(1, Math.round(sec / 60));
const planSig = (plan) =>
  plan.tasks.map((x) => `${x.src}:${x.d}:${x.cook ? x.cook.k : ''}`).join('|');

export default function KitchenMode({ id, persons, onClose, mealKey }) {
  const t = useT();
  const {
    recipeById,
    texts,
    ingredients,
    lang,
    markCooked,
    profile,
    plan: planSemaine,
    substitutions,
    qualites,
  } = useMenus();
  const bas = useBas();
  // Écran étroit (320 px, ou texte agrandi) : icônes du bas à 48 (zone tactile >= 44), libellé entier.
  const fenetre = useWindowDimensions();
  const barreEtroite = fenetre.width / (fenetre.fontScale || 1) < 360;
  // repas de la semaine cuisiné : il compte dans l'élan de l'écran de fin
  const ajout = !!mealKey && !!repasCuisineFinie(planSemaine, mealKey, id, dateDe());
  const noterMange = useCuisineFinie(id, mealKey);
  const recipe = recipeById.get(id);
  // Fin du plat : « Vous avez aimé ? » en une touche, jamais bloquant (× l'écarte, Terminer reste là).
  const notePrivee = useNotePrivee(recipe && !recipe.custom ? id : null, null);
  const personnesFoyer = useMemo(() => activeMembers(profile), [profile]);
  const [noteFinOuverte, setNoteFinOuverte] = useState(true);
  const stepsSt = useRecipeSteps(recipe ? id : null, texts);
  const steps = stepsSt.steps;
  const plan = useMemo(() => {
    if (!recipe || !steps.length) return { tasks: [], seqSec: 0 };
    let fr = { recipeSteps: () => [], ingredientName: (k) => k };
    try {
      fr = getTexts('fr');
    } catch {}
    let frSteps = [];
    try {
      // recette du monde : etapes francaises seulement si elles sont celles affichees (sinon le texte affiche sert)
      frSteps = isMondeId(id) ? (lang === 'fr' ? steps : []) : fr.recipeSteps(id);
    } catch {}
    try {
      return buildCookPlan({ recipe, steps, frSteps, ingredientName: fr.ingredientName });
    } catch {
      // repli sûr : les étapes dans l'ordre, une à la fois
      return {
        tasks: steps.map((text, i) => ({
          src: i,
          text,
          keys: [],
          d: 120,
          est: true,
          need: [],
          after: i ? [i - 1] : [],
          prev: i - 1,
        })),
        seqSec: steps.length * 120,
      };
    }
  }, [recipe, steps, id, lang]);
  const best = useMemo(() => (plan.tasks.length ? remaining(plan, initState(plan)) : 0), [plan]);
  // une synchro distante recrée le plan à l'identique : seule une signature changée relance la reprise
  const sig = useMemo(() => planSig(plan), [plan]);
  const planRef = useRef(plan);
  planRef.current = plan;
  const saveKey = saveKeyOf(id);
  const alarmGroup = String(id);

  const [S, setS] = useState(() => initState(plan));
  const [hist, setHist] = useState([]);
  const [up, setUp] = useState(0);
  const [resumed, setResumed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // préparation passée (« C'est parti »), feuille ouverte : 'ing' | 'etapes' | 'quitter' | null
  const [lance, setLance] = useState(false);
  const [feuille, setFeuille] = useState(null);
  const last = useRef(Date.now());
  const SRef = useRef(S);
  SRef.current = S;
  const asked = useRef(false);
  const histRef = useRef(hist);
  histRef.current = hist;

  // quantités, dans la langue et pour le nombre de personnes choisi
  const lines = useMemo(
    () =>
      recipe
        ? appliquerSubstitutions(
            scaleIngredients(recipe, persons, { lang: normalizeLang(lang), ingredients }),
            substitutions && substitutions[id],
            { lang: normalizeLang(lang) }
          )
        : [],
    [recipe, persons, lang, ingredients, substitutions, id]
  );
  const unitLabel = useCallback(
    (u) => {
      const k = `units.${u}`;
      const v = t(k);
      return v && v !== `menus.${k}` && v !== k ? v : u;
    },
    [t]
  );
  // une ligne d'ingrédient pour les pastilles et la liste : quantité et nom séparés
  const ligneVue = useCallback(
    (l) => {
      const pl = l.plural ? t(`recipe.plural.${l.key}`, { defaultValue: '' }) : '';
      const nom = nomAvecQualite(
        pl && !pl.includes('recipe.plural.') ? pl : texts.ingredientName(l.key),
        qualiteDe(qualites, id, l.key),
        t
      );
      if (l.toTaste) return { key: l.key, nom, qte: t('recipe.toTaste') };
      const u = l.displayUnit ? unitLabel(l.displayUnit) : '';
      return {
        key: l.key,
        nom,
        qte: lierQuantite(l.amount ? (u ? `${l.amount} ${u}` : String(l.amount)) : ''),
      };
    },
    [t, texts, unitLabel, qualites, id]
  );
  const toutes = useMemo(() => lines.map(ligneVue), [lines, ligneVue]);
  // ingrédient remplacé : rappelé sous la tâche dont l'étape cite encore l'ancien
  const rappels = useMemo(
    () => remplacementsParEtape(lines, steps, clesParEtape(plan.tasks), texts.ingredientName),
    [lines, steps, plan, texts]
  );
  const rappelDe = useCallback(
    (task) => {
      if (!task) return '';
      const liste = [...(rappels[task.src] || [])];
      // étape sans tâche à elle dans ce plan : son rappel passe sur la première tâche
      if (task === plan.tasks[0])
        for (const i of Object.keys(rappels))
          if (!plan.tasks.some((x) => x.src === Number(i))) liste.push(...rappels[i]);
      return texteRemplacements(liste, t, texts.ingredientName);
    },
    [rappels, plan, t, texts]
  );
  const textOf = useCallback(
    (task) => {
      if (!task) return '';
      if (task.label) {
        const o = { ...(task.label.opts || {}) };
        if (o.key) {
          // féculent remplacé : la tâche ajoutée nomme directement le remplaçant
          const l = lines.find((x) => x.remplace === o.key);
          o.name = texts.ingredientName(l ? l.key : o.key);
        }
        return lierUnites(t(task.label.key, o));
      }
      return lierUnites(isolerUnitesLatines(task.text || '', lang));
    },
    [t, texts, lang, lines]
  );
  const kindOf = (k) => {
    const j = cookTaskIndex(plan, k);
    return j >= 0 ? plan.tasks[j].cook.kind : 'cuisson';
  };
  // libellé selon la cuisson : l'eau, le four, ou une autre cuisson
  const byKind = (k, eau, four, other) => t({ eau, four }[kindOf(k)] || other);
  const alertTitle = (k) => byKind(k, 'cook.k.waterAlert', 'cook.k.ovenAlert', 'cook.k.cookAlert');
  const consumerOf = (St, k) =>
    plan.tasks.findIndex((x, i) => x.need.includes(k) && St.st[i].s !== 'done');

  /* ------------------------------ sauvegarde ------------------------------ */

  useEffect(() => {
    let vivant = true;
    const plan = planRef.current;
    // plan changé (langue, recette modifiée) : l'état doit avoir une ligne par tâche
    setS((cur) => (cur.st.length === plan.tasks.length ? cur : initState(plan)));
    setHist([]);
    (async () => {
      try {
        let raw = await AsyncStorage.getItem(saveKeyOf(id));
        if (!raw) {
          // migration : l'ancienne sauvegarde unique, si elle est celle de cette recette
          const old = await AsyncStorage.getItem(SAVE_KEY);
          const o = old ? JSON.parse(old) : null;
          if (o && o.id === id) {
            raw = old;
            await AsyncStorage.setItem(saveKeyOf(id), old);
            await AsyncStorage.removeItem(SAVE_KEY);
          }
        }
        const v = raw ? JSON.parse(raw) : null;
        if (v && v.id === id && v.sig === sig && Date.now() - v.at < SAVE_MAX_MS) {
          const st = validState(plan, v.S);
          if (st && vivant) {
            const dt = (Date.now() - v.at) / 1000;
            const res = advance(plan, st, dt);
            setS(res.S);
            setHist(Array.isArray(v.H) ? v.H.map((h) => validState(plan, h)).filter(Boolean) : []);
            setResumed(true);
          }
        }
      } catch {}
      if (vivant) {
        last.current = Date.now();
        setLoaded(true);
      }
    })();
    return () => {
      vivant = false;
    };
  }, [id, sig]);

  const save = useCallback(
    (St) => {
      try {
        const fini = allDone(plan, St);
        const vide = doneCount(St) === 0 && !St.cooks.length && !St.st.some((x) => x.s === 'run');
        if (fini || vide) AsyncStorage.removeItem(saveKey).catch(() => {});
        else
          AsyncStorage.setItem(
            saveKey,
            JSON.stringify({
              id,
              sig: planSig(plan),
              at: Date.now(),
              S: St,
              H: histRef.current.slice(-20),
            })
          ).catch(() => {});
      } catch {}
    },
    [id, plan, saveKey]
  );

  /* ------------------------------ alarmes ------------------------------ */

  const syncAlarms = useCallback(
    (St) => {
      if (St.pz || allDone(plan, St)) {
        cancelCookAlarms(alarmGroup);
        return;
      }
      const list = [];
      St.cooks.forEach((c) => {
        if (c.ok || c.pz) return;
        const j = consumerOf(St, c.k);
        list.push({
          id: c.k,
          inSec: c.r,
          title: alertTitle(c.k),
          body: j >= 0 ? textOf(plan.tasks[j]) : textOf(plan.tasks[c.task]),
        });
      });
      St.st.forEach((x, i) => {
        if (x.s !== 'run' || x.pz || plan.tasks[i].est) return;
        list.push({
          id: `etape-${i}`,
          inSec: x.r,
          title: t('cook.timerDone'),
          body: textOf(plan.tasks[i]),
        });
      });
      scheduleCookAlarms(list, t('cook.k.channel'), alarmGroup);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, textOf, t, alarmGroup]
  );

  // Langue de l'app changée en pleine cuisson : canal et alarmes reprogrammés dans la nouvelle langue.
  const tPrec = useRef(t);
  useEffect(() => {
    if (tPrec.current === t) return;
    tPrec.current = t;
    if (!loaded) return;
    try {
      syncAlarms(SRef.current);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, loaded]);

  /* ------------------------------ temps ------------------------------ */

  const tick = useCallback(() => {
    const now = Date.now();
    const dt = (now - last.current) / 1000;
    last.current = now;
    const St = SRef.current;
    if (St.pz || allDone(plan, St) || dt <= 0) return;
    const before = current(plan, St);
    const res = advance(plan, St, dt);
    if (res.ready.length) {
      feedback('ready');
      toucher('ready');
    } else if (res.over.some((i) => !plan.tasks[i].est)) feedback('timer');
    const after = current(plan, res.S);
    if (after !== before && after >= 0) {
      const x = plan.tasks[after];
      if (x.need.length || x.sync) {
        setUp((n) => n + 1);
        // une tâche passe devant (sa cuisson est prête) : swoosh d'étape suivante
        if (!res.ready.length) feedback('swoosh');
      }
    }
    setS(res.S);
    if (res.ready.length || res.over.length) save(res.S);
  }, [plan, save]);

  useEffect(() => {
    if (!loaded) return undefined;
    const h = setInterval(tick, TICK_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') tick();
      else save(SRef.current);
    });
    return () => {
      clearInterval(h);
      if (sub && sub.remove) sub.remove();
    };
  }, [loaded, tick, save]);

  useEffect(() => {
    keepScreenOn(true);
    return () => keepScreenOn(false);
  }, []);

  // tic-tac des cuissons et étapes minutées qui tournent, écran ouvert (lib/natif/sonsMinuteur.js) ;
  // rien en pause générale ni pour une cuisson en pause
  const maintenant = Date.now();
  useSonsMinuteurs(
    `cuisine-${alarmGroup}`,
    S.pz || !S.cooks || !S.st
      ? []
      : [
          ...S.cooks
            .filter((c) => !c.ok && !c.pz && c.r > 0)
            .map((c) => ({ cle: c.k, finA: maintenant + c.r * 1000 })),
          ...S.st
            .map((x, i) => ({ x, i }))
            .filter(
              ({ x, i }) => x.s === 'run' && !x.pz && x.r > 0 && plan.tasks[i] && !plan.tasks[i].est
            )
            .map(({ x, i }) => ({ cle: `etape-${i}`, finA: maintenant + x.r * 1000 })),
        ]
  );
  // ambiance d'une cuisson : lue sur l'étape en français (elle sert à comprendre la recette)
  const texteFr = (task) => {
    if (!task) return '';
    try {
      if (task.src != null && !isMondeId(id)) {
        const fr = getTexts('fr').recipeSteps(id);
        if (fr && fr[task.src]) return fr[task.src];
      }
    } catch {}
    return task.text || '';
  };

  // chaque action : historique pour Défaire, son, sauvegarde, alarmes
  const act = (fn, sound, { history = true } = {}) => {
    const St = SRef.current;
    const next = fn(St);
    if (history) {
      const h = [...histRef.current.slice(-(MAX_UNDO - 1)), St];
      histRef.current = h;
      setHist(h);
    }
    setS(next);
    SRef.current = next;
    // plat fini : son et vibration joués une seule fois par l'écran de fin (bravo, ou médaille)
    if (!allDone(plan, next)) {
      feedback(sound);
      toucher(sound);
    }
    save(next);
    syncAlarms(next);
  };

  const onLaunch = (i) => {
    if (!asked.current) {
      asked.current = true;
      askCookPermission().then(() => syncAlarms(SRef.current));
    }
    recaler.current = true;
    // cuisson ou étape minutée : remontage, puis l'ambiance de la cuisson (bulles, poêle) ; sinon « go »
    const task = plan.tasks[i];
    const minute = !!task && (!!task.cook || !task.est);
    act((St) => launch(plan, St, i), minute ? null : 'go');
    if (minute) sonLancement(ambianceDe(task.cook, texteFr(task)));
  };
  const onDone = (i) => {
    recaler.current = true;
    act((St) => finish(plan, St, i), 'ok');
  };
  // « Suivant » pendant une attente : l'étape d'après sans attendre la fin du minuteur
  const onSuivant = () => {
    recaler.current = true;
    act((St) => passerAttente(plan, St), 'ok');
  };
  // son « pause » seulement à la mise en pause ; la reprise garde sa vibration seule
  const onStepPause = (i) => {
    const x = SRef.current.st && SRef.current.st[i];
    const enPause = !!x && x.s === 'run' && !x.pz;
    act((St) => toggleStep(St, i), enPause ? 'pause' : 'reprise', { history: false });
  };
  const onCookPause = (k) => {
    const c = (SRef.current.cooks || []).find((x) => x.k === k);
    const enPause = !!c && !c.ok && !c.pz;
    act((St) => toggleCook(St, k), enPause ? 'pause' : 'reprise', { history: false });
  };
  const onCancel = (k) => act((St) => cancelCook(plan, St, k), 'cancel');
  // « +1 min » sur une cuisson ou une étape minutée en cours : l'alarme suit (syncAlarms dans act)
  const onPlusCook = (k) => act((St) => plusUneMinuteCuisson(St, k), 'ok', { history: false });
  const onPlusStep = (i) => act((St) => plusUneMinuteEtape(St, i), 'ok', { history: false });
  const onAll = () => {
    last.current = Date.now();
    act((St) => toggleAll(St), SRef.current.pz ? 'reprise' : 'pause', { history: false });
  };
  const onUndo = () => {
    if (!hist.length) return;
    const prev = hist[hist.length - 1];
    const h = hist.slice(0, -1);
    histRef.current = h;
    setHist(h);
    recaler.current = true;
    act((St) => undoState(plan, St, prev), 'undo', { history: false });
  };
  const onRestart = () => {
    setHist([]);
    setResumed(false);
    const St = initState(plan);
    setS(St);
    SRef.current = St;
    AsyncStorage.removeItem(saveKey).catch(() => {});
    cancelCookAlarms(alarmGroup);
  };
  // Fermer l'écran de fin (croix, retour Android) enregistre la fin comme « Terminer » : la reprise est déjà
  // effacée, on ne pourrait plus y revenir.
  const enFin = useRef(false);
  const onFinish = async () => {
    if (enFin.current) return;
    enFin.current = true;
    try {
      await markCooked(id);
    } catch {}
    // repas de la semaine cuisiné : coché « Mangé » dans le suivi (élan de l'accueil)
    await noterMange();
    AsyncStorage.removeItem(saveKey).catch(() => {});
    cancelCookAlarms(alarmGroup);
    oublierMinuteursLibres(libresKeyOf(id), alarmGroup);
    onClose();
  };

  /* ------------------------------ défilement ------------------------------ */

  const scroll = useRef(null);
  const nowY = useRef(0);
  // Après Lancer / C'est fait / Défaire : la carte « À faire maintenant » est recalée en haut de la
  // liste dès sa nouvelle mise en page (titre entier, boutons visibles au-dessus de la barre du bas).
  const recaler = useRef(false);
  // Hauteur visible de la liste (entre l'en-tête, parfois sur 2 lignes, et la barre du bas) : petite hauteur =
  // minuteur compact, et une carte plus haute que la zone est recalée sur ses boutons (jamais rognés).
  const [hListe, setHListe] = useState(0);
  const hListeRef = useRef(0);
  const nowH = useRef(0);
  const surListe = (e) => {
    const h = Math.round(e.nativeEvent.layout.height);
    hListeRef.current = h;
    if (h !== hListe) setHListe(h);
  };
  const serre = hListe > 0 && hListe < 470;
  const surPlaceCarte = (y, h) => {
    nowY.current = y;
    nowH.current = h > 0 ? h : 0;
    if (!recaler.current) return;
    recaler.current = false;
    const St = SRef.current;
    // un bandeau d'alerte est en haut de la liste : il reste visible en entier
    const alerte = St.cooks.some((c) => c.ok && !c.passe && consumerOf(St, c.k) >= 0);
    let cible = alerte ? 0 : Math.max(0, y - 8);
    const vue = hListeRef.current;
    // carte plus haute que la zone visible : son bas (C'est fait, Pause) reste au-dessus de la barre du bas
    if (!alerte && vue > 0 && nowH.current + 16 > vue)
      cible = Math.max(0, y + nowH.current - vue + 16);
    if (scroll.current) scroll.current.scrollTo({ y: cible, animated: true });
  };
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!up) return;
    // la carte monte un peu et apparaît, sans passer sur les étapes suivantes
    anim.setValue(1);
    Animated.timing(anim, {
      toValue: 0,
      duration: 350,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    // recalage tout de suite, puis à la nouvelle mise en page de la carte
    recaler.current = true;
    surPlaceCarte(nowY.current);
    recaler.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up, anim]);

  // Lecture à voix haute : l'étape « Maintenant », relue à chaque nouvelle étape tant qu'elle est active.
  const texteVoix = useMemo(() => {
    try {
      if (!plan.tasks.length || S.st.length !== plan.tasks.length || S.pz || allDone(plan, S))
        return '';
      let c = current(plan, S);
      if (c < 0) c = stuck(plan, S);
      const x = c >= 0 ? plan.tasks[c] : null;
      return x ? [textOf(x), rappelDe(x)].filter(Boolean).join('\n') : '';
    } catch {
      return '';
    }
  }, [plan, S, textOf, rappelDe]);
  const voix = useLectureVoix(texteVoix, lang);

  /* ------------------------------ rendu ------------------------------ */

  const titre = recipe ? texts.recipeTitle(id) : '';
  // Fermer en pleine cuisson : confirmation (rien n'est perdu, le repas est gardé 12 h)
  const enCours =
    loaded &&
    S.st.length === plan.tasks.length &&
    !allDone(plan, S) &&
    (doneCount(S) > 0 || S.cooks.length > 0 || S.st.some((x) => x.s === 'run'));
  const demanderQuitter = () => {
    if (enCours) setFeuille('quitter');
    else onClose();
  };
  const onRetour = () => {
    if (feuille) setFeuille(null);
    else demanderQuitter();
  };

  if (!recipe || !plan.tasks.length) {
    return (
      <PleinEcran onRetour={onClose}>
        <View style={[s.root, s.center]}>
          {recipe && stepsSt.status !== 'ready' ? (
            <StepsPending
              status={stepsSt.status}
              retry={stepsSt.retry}
              t={t}
              style={{ alignSelf: 'stretch' }}
            />
          ) : (
            <TexteEquilibre style={s.nt}>{t('cook.none')}</TexteEquilibre>
          )}
          <Bouton
            label={t('common.close')}
            onPress={onClose}
            style={{ marginTop: 16, alignSelf: 'stretch' }}
          />
        </View>
      </PleinEcran>
    );
  }

  const N = plan.tasks.length;
  if (S.st.length !== N || !loaded)
    return (
      <PleinEcran onRetour={onClose}>
        <View style={s.root} />
      </PleinEcran>
    );
  const fini = allDone(plan, S);
  const nDone = doneCount(S);
  const rest = fini ? 0 : remaining(plan, S);
  let cur = current(plan, S);
  if (cur < 0) cur = stuck(plan, S);

  // Avant de commencer : les ingrédients à sortir, ce qu'il faut prévoir (four, feu, repos)
  if (!lance && !resumed && !enCours && !fini) {
    return (
      <PleinEcran onRetour={onClose}>
        <Prep
          t={t}
          recipe={recipe}
          titre={titre}
          personnes={persons}
          dureeMin={Math.max(dureeRecette(recipe), minutes(best))}
          nEtapes={N}
          lignes={toutes}
          prevoir={aPrevoir(recipe)}
          onFermer={onClose}
          onCommencer={() => {
            toucher('go');
            // départ de la recette
            jouerSon('go');
            setLance(true);
          }}
        />
      </PleinEcran>
    );
  }

  // Fini : écran de fin (photo, partage, note), Terminer marque le plat cuisiné et le repas mangé
  if (fini) {
    const duree =
      recipe && Number(recipe.timeMin) > 0
        ? phraseDuree(t, 'fix4menus.cuisineEnPrevu', 'duree.cuisineEnPrevu', {
            reel: minutes(S.t),
            prevu: Math.round(Number(recipe.timeMin)),
          })
        : t('fix4menus.cuisineEn', { reel: minutes(S.t), defaultValue: 'Cuisiné en {{reel}} min' });
    return (
      <PleinEcran onRetour={onFinish}>
        <Fin
          t={t}
          recipe={recipe}
          recipeId={id}
          titre={titre}
          duree={duree}
          ajout={ajout}
          plan={planSemaine}
          mealKey={mealKey}
          onTerminer={onFinish}
          onFermer={onFinish}
          note={
            noteFinOuverte && !recipe.custom ? (
              <NoteRapide
                sombre
                note={notePrivee.note}
                personnes={personnesFoyer}
                onNote={notePrivee.noter}
                onFermer={() => {
                  setNoteFinOuverte(false);
                  notePrivee.ecarter();
                }}
                style={{ alignSelf: 'stretch', marginTop: 20 }}
              />
            ) : null
          }
        />
      </PleinEcran>
    );
  }

  const shown = new Set();
  const body = [];
  const ingredientsDe = (task) => lignesDeCles(task.keys, lines).map(ligneVue);
  const mini = (label, onPress, a11y, on) => (
    <TouchableOpacity
      style={[s.miniBtn, on && s.miniOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y || label}
    >
      <Text style={[s.miniTxt, on && { color: MARCHE.surAccent }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  // bandeau : une cuisson est prête et une étape l'attend (rien si « Suivant » a passé l'attente)
  S.cooks.forEach((c) => {
    if (!c.ok || c.passe) return;
    const j = consumerOf(S, c.k);
    if (j < 0) return;
    body.push(
      <View key={`al-${c.k}`} style={s.al}>
        <Ionicons
          name="notifications"
          size={20}
          color={MARCHE.surAccent}
          style={{ marginEnd: 12 }}
        />
        <View style={{ flex: 1 }}>
          <Text style={s.alTitle}>{alertTitle(c.k)}</Text>
          <Text style={s.alTxt} numberOfLines={2}>
            {t('cook.k.toDo', { what: textOf(plan.tasks[j]) })}
          </Text>
        </View>
      </View>
    );
  });
  // déjà faites : repliées en une ligne (la liste complète dans « Toutes les étapes »)
  plan.tasks.forEach((x, i) => {
    if (S.st[i].s === 'done' && !(x.cook && S.cooks.some((c) => c.k === x.cook.k && !c.passe))) shown.add(i);
  });
  const nFaites = shown.size;
  if (nFaites) {
    body.push(
      <TouchableOpacity
        key="faites"
        style={s.faites}
        onPress={() => setFeuille('etapes')}
        accessibilityRole="button"
      >
        <View style={[s.dot, s.dotDone]}>
          <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} />
        </View>
        <Text style={s.faitesTxt} numberOfLines={1}>
          {t('cook.v2.doneSteps', { count: nFaites })}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={SECOND} />
      </TouchableOpacity>
    );
  }
  // cuissons (eau, four, autre) : compactes, Pause / Annuler / +1 min
  plan.tasks.forEach((x, i) => {
    const c = x.cook && S.cooks.find((k) => k.k === x.cook.k);
    if (!c || c.passe || S.st[i].s !== 'done') return;
    shown.add(i);
    const p = c.pz || S.pz;
    const name =
      x.cook.kind === 'eau'
        ? t(c.ok ? 'cook.k.waterReady' : 'cook.k.waterHeating')
        : x.cook.kind === 'four'
          ? t(c.ok ? 'cook.k.ovenReady' : 'cook.k.ovenHeating')
          : textOf(x);
    body.push(
      <View key={`c-${i}`} style={[s.ck, c.ok && s.ckOk]}>
        <View style={[s.dot, c.ok ? s.dotOk : s.dotCook]}>
          {c.ok ? (
            <Ionicons name="checkmark" size={16} color={MARCHE.accent} />
          ) : (
            <Ionicons name="flame-outline" size={15} color={ORANGE} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.ckName} numberOfLines={2}>
            {name}
            {p && !c.ok ? ` (${t('cook.k.paused')})` : ''}
          </Text>
          {!c.ok && !S.pz ? (
            <View style={s.mini}>
              {mini(c.pz ? t('cook.resume') : t('cook.pause'), () => onCookPause(c.k))}
              {mini(t('cook.k.cancel'), () => onCancel(c.k))}
              {mini(
                t('recettesPlus.timer.plusOne'),
                () => onPlusCook(c.k),
                t('recettesPlus.timer.plusOneA11y')
              )}
            </View>
          ) : null}
        </View>
        <Text style={[s.ckTime, c.ok && { color: MARCHE.accent, fontSize: 18 }]}>
          {c.ok ? t('cook.k.ready') : fmt(c.r)}
        </Text>
      </View>
    );
  });

  // action principale du bas : Lancer, C'est fait, ou Tout reprendre
  let principale = null;
  // à faire maintenant (en grand), ou rien à faire pour l'instant
  if (S.pz) {
    body.push(
      <View key="pz" style={s.wait}>
        <Ionicons name="pause-circle" size={44} color={SECOND} />
        <Text style={[s.nt, { textAlign: 'center' }]}>{t('cook.k.allPaused')}</Text>
      </View>
    );
    principale = { label: t('cook.k.resumeAll'), icone: 'play', onPress: onAll };
  } else if (cur >= 0) {
    shown.add(cur);
    const x = plan.tasks[cur];
    const st = S.st[cur];
    const ings = ingredientsDe(x);
    principale =
      st.s === 'todo'
        ? {
            label: x.cook ? t('cook.k.launchCook') : t('cook.start'),
            icone: x.cook ? 'flame' : 'play',
            onPress: () => onLaunch(cur),
          }
        : { label: t('cook.k.done'), icone: 'checkmark-circle', onPress: () => onDone(cur) };
    body.push(
      <Animated.View
        key={`now-${cur}`}
        style={[
          s.nw,
          {
            opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [
              { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) },
            ],
          },
        ]}
        onLayout={(e) => surPlaceCarte(e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
      >
        <View style={s.nwHaut}>
          <View style={s.pastille}>
            <Text style={s.pastilleTxt}>{cur + 1}</Text>
          </View>
          <Text style={s.nl} numberOfLines={1}>
            {t('cook.k.now')}
          </Text>
          <BoutonLectureVoix voix={voix} />
        </View>
        <TexteEquilibre style={s.nowTitle}>{textOf(x)}</TexteEquilibre>
        <RappelRemplacement texte={rappelDe(x)} style={{ marginTop: 12 }} />
        <IngredientsEtape lignes={ings} style={{ marginTop: 14 }} />
        {st.s === 'todo' ? (
          <TexteEquilibre style={[s.nd, { marginTop: 14 }]}>
            {lierUnites(
              x.cook
                ? x.cook.kind === 'eau' || x.cook.kind === 'four'
                  ? t('cook.k.heatSelf', { min: minutes(x.d) })
                  : phraseDuree(t, 'cook.k.cookSelf', 'duree.seul', { min: minutes(x.d) })
                : x.sync
                  ? phraseDuree(t, 'cook.k.aboutSync', 'duree.environEnsemble', {
                      min: minutes(x.d),
                    })
                  : phraseDuree(t, 'cook.k.about', 'duree.environ', { min: minutes(x.d) })
            )}
          </TexteEquilibre>
        ) : (
          <View style={s.minut}>
            <Text
              style={[
                s.big,
                serre && s.bigSerre,
                st.pz && { color: SECOND },
                st.r <= 0 && { color: ORANGE },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {fmt(st.r)}
            </Text>
            <Progression valeur={1 - st.r / x.d} style={{ alignSelf: 'stretch', marginTop: 10 }} />
            {st.r <= 0 ? (
              <TexteEquilibre style={s.over}>{t('cook.k.timeUp')}</TexteEquilibre>
            ) : null}
            <View style={[s.mini, { justifyContent: 'center' }]}>
              {st.r > 0
                ? mini(st.pz ? t('cook.resume') : t('cook.pause'), () => onStepPause(cur))
                : null}
              {x.est
                ? null
                : mini(
                    t('recettesPlus.timer.plusOne'),
                    () => onPlusStep(cur),
                    t('recettesPlus.timer.plusOneA11y')
                  )}
            </View>
          </View>
        )}
      </Animated.View>
    );
  } else {
    // la plus proche des attentes
    let w = -1;
    let bestW = Infinity;
    plan.tasks.forEach((x, j) => {
      if (S.st[j].s !== 'todo') return;
      const sec = waitSec(plan, S, j);
      if (sec !== null && sec < bestW) {
        bestW = sec;
        w = j;
      }
    });
    if (w >= 0) {
      const m = missing(plan, S, w);
      body.push(
        <View key="wait" style={s.wait} onLayout={(e) => surPlaceCarte(e.nativeEvent.layout.y)}>
          <Text style={[s.nl, { color: ORANGE }]}>{t('cook.k.idle')}</Text>
          <TexteEquilibre style={[s.nt, { textAlign: 'center' }]}>
            {m
              ? byKind(m, 'cook.k.waterIn', 'cook.k.ovenIn', 'cook.k.cookIn')
              : t('cook.k.launchInTitle')}
          </TexteEquilibre>
          <Text style={[s.big, { color: ORANGE }]}>{fmt(bestW)}</Text>
          <TexteEquilibre style={[s.nd, { textAlign: 'center' }]}>
            {t('cook.k.then', { what: textOf(plan.tasks[w]) })}
          </TexteEquilibre>
        </View>
      );
    }
  }
  // en cours, à côté de la tâche principale
  plan.tasks.forEach((x, i) => {
    if (shown.has(i) || S.st[i].s !== 'run') return;
    shown.add(i);
    const st = S.st[i];
    body.push(
      <View key={`r-${i}`} style={s.ck}>
        <View style={[s.dot, { borderColor: MARCHE.accent }]}>
          <Text style={[s.dotTxt, { color: CREME }]}>{i + 1}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.ckName} numberOfLines={2}>
            {textOf(x)}
          </Text>
          <View style={s.mini}>
            {mini(t('cook.k.done'), () => onDone(i), null, true)}
            {st.r > 0
              ? mini(st.pz ? t('cook.resume') : t('cook.pause'), () => onStepPause(i))
              : null}
            {x.est
              ? null
              : mini(
                  t('recettesPlus.timer.plusOne'),
                  () => onPlusStep(i),
                  t('recettesPlus.timer.plusOneA11y')
                )}
          </View>
        </View>
        <Text style={s.ckTime}>{fmt(st.r)}</Text>
      </View>
    );
  });
  // la suite : les deux prochaines, le reste dans « Toutes les étapes »
  const sousTitre = (x, i) => {
    const m = missing(plan, S, i);
    if (m)
      return {
        sub: byKind(m, 'cook.k.waitWater', 'cook.k.waitOven', 'cook.k.waitCook'),
        attente: true,
      };
    if (x.sync && !can(plan, S, i) && waitSec(plan, S, i) !== null)
      return { sub: t('cook.k.launchIn', { time: fmt(waitSec(plan, S, i)) }), attente: true };
    if (x.sync && !can(plan, S, i)) return { sub: t('cook.k.duringCook'), attente: true };
    return {
      sub: x.cook
        ? phraseDuree(t, 'cook.k.cookMin', 'duree.cuisson', { min: minutes(x.d) })
        : phraseDuree(t, 'cook.k.min', 'duree.valeur', { min: minutes(x.d) }),
      attente: false,
    };
  };
  const suite = plan.tasks.map((x, i) => i).filter((i) => !shown.has(i) && S.st[i].s === 'todo');
  if (suite.length)
    body.push(
      <Text key="ensuite" style={s.section}>
        {t('cook.v2.next')}
      </Text>
    );
  suite.slice(0, 2).forEach((i) => {
    const x = plan.tasks[i];
    const { sub, attente } = sousTitre(x, i);
    body.push(
      <View key={`t-${i}`} style={s.rw}>
        <View style={s.dot}>
          <Text style={s.dotTxt}>{i + 1}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.rt} numberOfLines={3}>
            {textOf(x)}
          </Text>
          <Text style={[s.rs, attente && { color: ORANGE }]}>{sub}</Text>
        </View>
      </View>
    );
  });
  if (suite.length > 2) {
    body.push(
      <TouchableOpacity
        key="plus"
        style={s.voirTout}
        onPress={() => setFeuille('etapes')}
        accessibilityRole="button"
      >
        <Text style={s.voirToutTxt} numberOfLines={1}>
          {t('cook.v2.moreSteps', { count: suite.length - 2 })}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={MARCHE.accent} />
      </TouchableOpacity>
    );
  }

  const peutPause = active(S) || S.pz;
  return (
    <PleinEcran onRetour={onRetour}>
      <View style={s.root}>
        <Entete
          titre={titre}
          sousTitre={`${t('cook.k.doneOf', { n: nDone, total: N })} · ${phraseDuree(t, 'cook.k.readyInMin', 'duree.pretDans', { min: minutes(rest) })}`}
          onFermer={demanderQuitter}
          labelFermer={t('cook.quit')}
          progression={nDone / N}
          actions={
            <>
              <BoutonIcone
                icone="reorder-three-outline"
                onPress={() => setFeuille('etapes')}
                label={t('cook.v2.allSteps')}
              />
              <BoutonIcone
                icone="basket-outline"
                onPress={() => setFeuille('ing')}
                label={t('recipe.ingredients')}
              />
            </>
          }
        />
        {resumed ? (
          <Bandeau
            icone="play-skip-forward-outline"
            texte={t('cook.k.resumed')}
            lien={t('cook.k.restart')}
            onLien={onRestart}
          />
        ) : null}

        <ScrollView
          ref={scroll}
          style={s.ls}
          onLayout={surListe}
          contentContainerStyle={s.lsIn}
          showsVerticalScrollIndicator={false}
        >
          {best > 0 && plan.seqSec - best >= 60 ? (
            <View style={s.opt}>
              <Ionicons
                name="flash-outline"
                size={14}
                color={MARCHE.accent}
                style={{ marginEnd: 6 }}
              />
              <TexteEquilibre style={s.optTxt}>
                {lierUnites(
                  phraseDuree(t, 'cook.k.optimized', 'duree.optimise', {
                    opt: minutes(best),
                    seq: minutes(plan.seqSec),
                  })
                )}
              </TexteEquilibre>
            </View>
          ) : null}
          {body}
          <View style={{ marginTop: 20 }}>
            <MinuteursLibres storageKey={libresKeyOf(id)} group={alarmGroup} />
          </View>
        </ScrollView>

        <View style={[s.ft, { paddingBottom: bas }]}>
          <BoutonIcone
            icone={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
            onPress={onUndo}
            disabled={!hist.length}
            label={t('cook.k.undo')}
            couleur={hist.length ? CREME : ETEINT}
            style={[s.ftIcone, barreEtroite && s.ftIconeEtroite]}
          />
          <View style={{ flex: 1, marginHorizontal: barreEtroite ? 8 : 10 }}>
            {principale ? (
              <Bouton
                grand
                icone={principale.icone}
                label={principale.label}
                onPress={principale.onPress}
              />
            ) : (
              <Bouton
                grand
                contour
                icone="play-skip-forward"
                label={t('cook.next')}
                onPress={onSuivant}
              />
            )}
          </View>
          <BoutonIcone
            icone={S.pz ? 'play' : 'pause'}
            onPress={onAll}
            disabled={!peutPause}
            label={S.pz ? t('cook.k.resumeAll') : t('cook.k.pauseAll')}
            actif={S.pz}
            couleur={peutPause ? undefined : ETEINT}
            style={[s.ftIcone, barreEtroite && s.ftIconeEtroite]}
          />
        </View>

        <Feuille
          visible={feuille === 'ing'}
          onFermer={() => setFeuille(null)}
          titre={t('recipe.ingredients')}
          labelFermer={t('common.close')}
        >
          <Text style={s.feuilleSous}>{t('cook.k.forPersons', { count: persons })}</Text>
          {toutes.map((l, i) => (
            <View key={`${l.key}-${i}`} style={s.ingRang}>
              <IngredientThumb ingKey={l.key} size={32} style={{ marginEnd: 12 }} />
              <Text style={s.ingTxt}>
                {l.qte ? <Text style={s.ingQte}>{l.qte} </Text> : null}
                {l.nom}
              </Text>
            </View>
          ))}
        </Feuille>

        <Feuille
          visible={feuille === 'etapes'}
          onFermer={() => setFeuille(null)}
          titre={t('cook.v2.allSteps')}
          labelFermer={t('common.close')}
        >
          {plan.tasks.map((x, i) => {
            const etat = S.st[i].s;
            const ici = i === cur;
            return (
              <View key={i} style={[s.etRang, ici && s.etRangOn]}>
                <View style={[s.dot, etat === 'done' && s.dotDone, ici && s.dotOn]}>
                  {etat === 'done' ? (
                    <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} />
                  ) : (
                    <Text style={[s.dotTxt, ici && { color: MARCHE.surAccent }]}>{i + 1}</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.rt, etat === 'done' && s.rtDone]} numberOfLines={3}>
                    {textOf(x)}
                  </Text>
                  {etat === 'todo' && !ici ? (
                    <Text style={[s.rs, sousTitre(x, i).attente && { color: ORANGE }]}>
                      {sousTitre(x, i).sub}
                    </Text>
                  ) : null}
                </View>
                {etat === 'run' ? <Text style={s.ckTime}>{fmt(S.st[i].r)}</Text> : null}
              </View>
            );
          })}
        </Feuille>

        <Feuille
          visible={feuille === 'quitter'}
          onFermer={() => setFeuille(null)}
          labelFermer={t('common.close')}
          defile={false}
        >
          <Text style={s.quitTitre}>{t('cook.v2.quit.title')}</Text>
          <TexteEquilibre style={s.quitTxt}>{t('cook.v2.quit.body')}</TexteEquilibre>
          <Bouton grand label={t('cook.v2.quit.stay')} onPress={() => setFeuille(null)} />
          <Bouton contour label={t('cook.quit')} onPress={onClose} style={{ marginTop: 10 }} />
        </Feuille>
      </View>
    </PleinEcran>
  );
}

// Mode cuisine en style Marché : fond sombre dans les deux modes, textes clairs, accent vert fluo.
const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: MARCHE.nuit },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  ls: { flex: 1 },
  lsIn: { paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 24 },
  opt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  optTxt: { fontSize: 13, color: SECOND, flexShrink: 1, textAlign: 'center' },
  al: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.accent,
    borderRadius: RAYON.carte,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  alTitle: { color: MARCHE.surAccent, fontSize: 17, fontWeight: '700', textAlign: 'left' },
  alTxt: { color: MARCHE.surAccent, fontSize: 14, marginTop: 2, textAlign: 'left' },
  faites: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  faitesTxt: { flex: 1, fontSize: 15, color: SECOND, fontWeight: '600', textAlign: 'left' },
  rw: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 4 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: AVENIR,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 12,
  },
  dotTxt: { fontSize: 13, color: SECOND, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dotDone: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  dotOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  dotCook: { borderColor: ORANGE },
  dotOk: { borderColor: MARCHE.accent },
  rt: { fontSize: 15, lineHeight: 20, color: CREME, paddingTop: 3, textAlign: 'left' },
  rtDone: { color: ETEINT, textDecorationLine: 'line-through' },
  rs: { fontSize: 13, color: SECOND, marginTop: 2, textAlign: 'left' },
  ck: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: CARTE,
    borderRadius: RAYON.carte,
    padding: 12,
    marginBottom: 10,
  },
  ckOk: { borderWidth: 1, borderColor: MARCHE.accent },
  ckName: { fontSize: 15, fontWeight: '700', color: CREME, lineHeight: 20, textAlign: 'left' },
  ckTime: {
    fontSize: 20,
    fontWeight: '700',
    color: ORANGE,
    marginStart: 8,
    fontVariant: ['tabular-nums'],
  },
  mini: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  miniBtn: {
    minHeight: TAILLES.boutonPetit,
    minWidth: TAILLES.boutonPetit,
    paddingHorizontal: 14,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: CONTOUR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  miniTxt: { ...TYPO.boutonPetit, color: CREME, textAlign: 'center' },
  nw: {
    backgroundColor: CARTE_HAUTE,
    borderRadius: RAYON.grand,
    padding: 20,
    marginBottom: 16,
  },
  nwHaut: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  pastille: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 10,
  },
  pastilleTxt: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCHE.surAccent,
    fontVariant: ['tabular-nums'],
  },
  nl: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: MARCHE.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    textAlign: 'left',
  },
  nowTitle: { fontSize: 24, lineHeight: 32, fontWeight: '700', color: CREME, textAlign: 'left' },
  nt: { fontSize: 18, fontWeight: '700', color: CREME, marginTop: 8 },
  nd: { fontSize: 14, color: SECOND, lineHeight: 20, textAlign: 'left' },
  minut: { alignItems: 'center', marginTop: 16 },
  big: {
    fontSize: 56,
    fontWeight: '700',
    color: CREME,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  bigSerre: { fontSize: 40 },
  over: { textAlign: 'center', color: ORANGE, fontWeight: '700', fontSize: 15, marginTop: 8 },
  wait: {
    alignItems: 'center',
    backgroundColor: CARTE,
    borderRadius: RAYON.grand,
    padding: 20,
    marginBottom: 16,
  },
  section: {
    fontSize: 12,
    fontWeight: '700',
    color: SECOND,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: 8,
    marginBottom: 2,
    paddingHorizontal: 4,
    textAlign: 'left',
  },
  voirTout: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 4 },
  voirToutTxt: { fontSize: 14, fontWeight: '700', color: MARCHE.accent, marginEnd: 4 },
  ft: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: AVENIR,
    backgroundColor: MARCHE.nuit,
  },
  ftIcone: { width: 56, height: 56, borderRadius: RAYON.bouton },
  ftIconeEtroite: { width: 48 },
  feuilleSous: { fontSize: 14, color: SECOND, marginBottom: 8, textAlign: 'left' },
  ingRang: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 4 },
  ingTxt: { flex: 1, fontSize: 16, color: CREME, textAlign: 'left' },
  ingQte: { fontWeight: '700', color: MARCHE.accent },
  etRang: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RAYON.bouton,
  },
  etRangOn: { backgroundColor: CARTE_HAUTE },
  quitTitre: { fontSize: 20, fontWeight: '700', color: CREME, textAlign: 'center', marginTop: 8 },
  quitTxt: {
    fontSize: 15,
    lineHeight: 21,
    color: SECOND,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
}));
