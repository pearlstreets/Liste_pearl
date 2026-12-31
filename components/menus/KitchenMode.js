// Mode cuisine optimisé : un seul écran sans défilement (barre segmentée, cuissons sur le feu, grande carte
// « Maintenant », ligne « Ensuite »), dans l'ordre qui fait gagner le plus de temps. Pendant une cuisson on fait la suite ; ce qui vient d'être prêt passe devant ; ce qui se
// sert chaud est lancé juste à temps. Plan : lib/menus/cookPlan.js ; déroulé : lib/menus/cookEngine.js.
// Le repas en cours est sauvegardé : fermer l'écran ou l'application ne perd rien.
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  I18nManager,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  AppState,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../ui/IoniconsSens';
import { scaleIngredients, normalizeLang } from '../../lib/menus';
import { appliquerSubstitutions } from '../../lib/menus/substitutions';
import { nomAvecQualite, qualiteDe } from '../../lib/menus/qualites';
import { getTexts } from '../../lib/menus/recipes';
import { buildCookPlan } from '../../lib/menus/cookPlan';
import { actionsDeTache, decouperPlan, etatDecoupe } from '../../lib/menus/planActions';
import { lignesAvecParts } from '../../lib/menus/quantites';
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
import { TAILLES, RAYON } from './theme';
import { MARCHE } from '../ui/marche';
import { useMenus } from './MenusContext';
import useLectureVoix from './useLectureVoix';
import useT from './useT';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import { lierUnites, lierQuantite } from '../../lib/menus/espacesInsecables';
import { IngredientThumb } from './RecipeVisual';
import { creerStyles } from '../ui/apparence';
import { jouerSon } from '../../lib/natif/sons';
import { useSonsMinuteurs, sonLancement, ambianceDe } from '../../lib/natif/sonsMinuteur';
import TexteEquilibre from '../ui/TexteEquilibre';
import MinuteursLibres, { oublierMinuteursLibres, RappelMinuteurs } from './MinuteursLibres';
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
  clesNomCuisson,
} from '../../lib/menus/cuisineVue';
import { premierePhrase } from '../../lib/menus/phrases';
import {
  PleinEcran,
  EnteteEtapes,
  Bouton,
  BoutonIcone,
  Pilule,
  CarteFeu,
  Feuille,
  Bandeau,
  RappelRemplacement,
  tailleBouton,
  toucher,
  useBas,
  C,
} from './cuisine/ui';
import Maintenant, { CarteGlissee, partActions } from './cuisine/Maintenant';
import { actionsDesEtapes, clesDeLAction, suiteCourte } from './cuisine/LignesAliments';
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
// cartes « Sur le feu » montrées d'office ; les autres derrière « + N »
const FEUX_MAX = 2;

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
  const planEtapes = useMemo(() => {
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
  // actions de chaque étape, lues sur le texte français
  const actions = useMemo(
    () => actionsDesEtapes(recipe, steps, lang, persons),
    [recipe, steps, lang, persons]
  );
  // une action à la fois ; sans texte français utilisable (ou tâche ajoutée), la tâche en est une seule
  const actionsDe = useMemo(
    () => actionsDeTache(planEtapes, actions, steps.length),
    [planEtapes, actions, steps]
  );
  // un minuteur par cuisson : l'étape qui en a plusieurs, ou une suite, devient plusieurs tâches
  const plan = useMemo(() => decouperPlan(planEtapes, actionsDe), [planEtapes, actionsDe]);
  const best = useMemo(() => (plan.tasks.length ? remaining(plan, initState(plan)) : 0), [plan]);
  // une synchro distante recrée le plan à l'identique : seule une signature changée relance la reprise
  const sig = useMemo(() => planSig(plan), [plan]);
  const planRef = useRef(plan);
  planRef.current = plan;
  const planEtapesRef = useRef(planEtapes);
  planEtapesRef.current = planEtapes;
  const saveKey = saveKeyOf(id);
  const alarmGroup = String(id);

  const [S, setS] = useState(() => initState(plan));
  const [hist, setHist] = useState([]);
  // action en cours de chaque tâche pas encore lancée : { [tâche]: rang } (Infinity : la dernière)
  const [rangs, setRangs] = useState({});
  const [resumed, setResumed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // préparation passée (« C'est parti »), feuille ouverte : 'consigne' | 'ing' | 'etapes' | 'quitter' | null
  const [lance, setLance] = useState(false);
  const [feuille, setFeuille] = useState(null);
  // cuisson dont les actions sont ouvertes, cartes « + N » dépliées, minuteurs libres (rappel en haut)
  const [ouverte, setOuverte] = useState(null);
  const [toutesCuissons, setToutesCuissons] = useState(false);
  const [libres, setLibres] = useState([]);
  // sens du glissé de la carte (1 : étape suivante, -1 : retour) ; bandeau de reprise caché dès la 1re action
  const sens = useRef(1);
  const [agi, setAgi] = useState(false);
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
      // « u » (à la pièce) se traduit par rien : « 2 ail », pas « 2 u ail »
      return typeof v === 'string' && v !== `menus.${k}` && v !== k ? v : u;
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
      const origine = l.remplace || l.key; // clé que portent les étapes
      if (l.toTaste) return { key: l.key, origine, nom, qte: t('recipe.toTaste'), gout: true };
      const u = l.displayUnit ? unitLabel(l.displayUnit) : '';
      return {
        key: l.key,
        origine,
        nom,
        qte: lierQuantite(l.amount ? (u ? `${l.amount} ${u}` : String(l.amount)) : ''),
      };
    },
    [t, texts, unitLabel, qualites, id]
  );
  const toutes = useMemo(() => lines.map(ligneVue), [lines, ligneVue]);
  // ingrédient remplacé : rappelé sous la tâche dont l'étape cite encore l'ancien
  const rappels = useMemo(
    () => remplacementsParEtape(lines, steps, clesParEtape(planEtapes.tasks), texts.ingredientName),
    [lines, steps, planEtapes, texts]
  );
  const rappelDe = useCallback(
    (task) => {
      if (!task || task.part) return ''; // étape découpée : rappel sur son premier morceau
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
  const lignesDe = useCallback(
    (task, action, n) => {
      const l = lignesDeCles(clesDeLAction(action, task.keys, n === 1), lines);
      // seulement ce qui sert à cette étape : 2 cuillères d'huile sur 5
      return (
        action ? lignesAvecParts(l, action.parts, { lang: normalizeLang(lang), ingredients }) : l
      ).map(ligneVue);
    },
    [lines, ligneVue, lang, ingredients]
  );
  // une action en court : « Mélangez · Oignon »
  const courtDe = useCallback(
    (task, i = 0) => {
      const l = actionsDe(task);
      const noms = lignesDe(task, l[i], l.length).map((x) => x.nom);
      return suiteCourte(l[i], textOf(task), noms, lang, t);
    },
    [actionsDe, lignesDe, textOf, lang, t]
  );
  // la tâche en mots : son étape, ou seulement ses actions quand l'étape en fait plusieurs
  const dire = useCallback(
    (task) =>
      task && task.part != null
        ? actionsDe(task)
            .map((_, i) => courtDe(task, i))
            .join(', ')
        : textOf(task),
    [actionsDe, courtDe, textOf]
  );
  const estRepos = (task) => {
    const l = actionsDe(task);
    const a = l[l.length - 1];
    return !!a && a.geste === 'repos';
  };
  const kindOf = (k) => {
    const j = cookTaskIndex(plan, k);
    if (j < 0) return 'cuisson';
    const { kind } = plan.tasks[j].cook;
    return kind === 'cuisson' && estRepos(plan.tasks[j]) ? 'repos' : kind;
  };
  // libellé selon la cuisson : l'eau, le four, un repos, ou une autre cuisson
  const byKind = (k, eau, four, other, repos = other) =>
    t({ eau, four, repos }[kindOf(k)] || other);
  const alertTitle = (k) =>
    byKind(k, 'cook.k.waterAlert', 'cook.k.ovenAlert', 'cook.k.cookAlert', 'cook.k.restAlert');
  const consumerOf = (St, k) =>
    plan.tasks.findIndex((x, i) => x.need.includes(k) && St.st[i].s !== 'done');

  /* ------------------------------ sauvegarde ------------------------------ */

  useEffect(() => {
    let vivant = true;
    const plan = planRef.current;
    // plan changé (langue, recette modifiée) : l'état doit avoir une ligne par tâche
    setS((cur) => (cur.st.length === plan.tasks.length ? cur : initState(plan)));
    setHist([]);
    setRangs({});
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
        const ancien = planEtapesRef.current; // séance d'avant les actions courtes
        const memePlan = !!v && v.sig === sig;
        if (
          v &&
          v.id === id &&
          (memePlan || v.sig === planSig(ancien)) &&
          Date.now() - v.at < SAVE_MAX_MS
        ) {
          const st = memePlan ? validState(plan, v.S) : etatDecoupe(ancien, plan, v.S);
          if (st && vivant) {
            const dt = (Date.now() - v.at) / 1000;
            const res = advance(plan, st, dt);
            setS(res.S);
            setHist(
              memePlan && Array.isArray(v.H)
                ? v.H.map((h) => validState(plan, h)).filter(Boolean)
                : []
            );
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
          body: dire(plan.tasks[j >= 0 ? j : c.task]),
        });
      });
      St.st.forEach((x, i) => {
        if (x.s !== 'run' || x.pz || plan.tasks[i].est) return;
        list.push({
          id: `etape-${i}`,
          inSec: x.r,
          title: t('cook.timerDone'),
          body: dire(plan.tasks[i]),
        });
      });
      scheduleCookAlarms(list, t('cook.k.channel'), alarmGroup);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, dire, t, alarmGroup]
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
      sens.current = 1;
      // une tâche passe devant (sa cuisson est prête) : swoosh d'étape suivante
      if ((x.need.length || x.sync) && !res.ready.length) feedback('swoosh');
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
    setAgi(true);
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
    sens.current = 1;
    // cuisson ou étape minutée : remontage, puis l'ambiance de la cuisson (bulles, poêle) ; sinon « go »
    const task = plan.tasks[i];
    const minute = !!task && (!!task.cook || !task.est);
    act((St) => launch(plan, St, i), minute ? null : 'go');
    if (minute) sonLancement(ambianceDe(task.cook, texteFr(task)));
  };
  const onDone = (i) => {
    sens.current = 1;
    act((St) => finish(plan, St, i), 'ok');
  };
  // « Suivant » pendant une attente : l'étape d'après sans attendre la fin du minuteur
  const onSuivant = () => {
    sens.current = 1;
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
    sens.current = -1;
    const avant = SRef.current;
    const quittee = current(plan, avant);
    act((St) => undoState(plan, St, prev), 'undo', { history: false });
    // étape retrouvée : à sa dernière action ; celle qu'on quitte repartira de la première
    const c = current(plan, SRef.current);
    if (c >= 0 && (c !== quittee || avant.st[c].s === 'run'))
      setRangs((r) => ({ ...r, [quittee]: 0, [c]: Infinity }));
  };
  const onRestart = () => {
    setHist([]);
    setRangs({});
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

  // Lecture à voix haute : l'étape « Maintenant », relue à chaque nouvelle étape tant qu'elle est active.
  const texteVoix = useMemo(() => {
    try {
      if (!plan.tasks.length || S.st.length !== plan.tasks.length || S.pz || allDone(plan, S))
        return '';
      let c = current(plan, S);
      if (c < 0) c = stuck(plan, S);
      const x = c >= 0 ? plan.tasks[c] : null;
      return x ? [dire(x), rappelDe(x)].filter(Boolean).join('\n') : '';
    } catch {
      return '';
    }
  }, [plan, S, dire, rappelDe]);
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

  const lesActions = cur >= 0 ? actionsDe(plan.tasks[cur]) : [null];
  const nActions = lesActions.length;
  // déjà lancée : à sa dernière action, celle du bouton « Lancer »
  const iAction =
    cur >= 0 && S.st[cur].s === 'todo' ? Math.min(rangs[cur] || 0, nActions - 1) : nActions - 1;
  const allerAction = (i) => {
    sens.current = i > iAction ? 1 : -1;
    setAgi(true);
    toucher('page');
    if (i > iAction) jouerSon('swoosh');
    setRangs((r) => ({ ...r, [cur]: i }));
  };
  const actionAvant = !S.pz && cur >= 0 && S.st[cur].s === 'todo' && iAction > 0;
  const plusUne = (onPress) => (
    <Pilule
      label={t('recettesPlus.timer.plusOne')}
      a11y={t('recettesPlus.timer.plusOneA11y')}
      onPress={onPress}
    />
  );
  const pilulePause = (enPause, onPress) => (
    <Pilule
      icone={enPause ? 'play' : 'pause'}
      label={enPause ? t('cook.resume') : t('cook.pause')}
      onPress={onPress}
    />
  );
  // nom court d'une tâche sur sa carte : ses ingrédients (« Poulet, Riz »), sinon sa première phrase
  const nomCourt = (x) => {
    const cles = clesNomCuisson((x.keys || []).filter((k) => lines.some((l) => l.key === k)));
    if (cles.length)
      return lignesDeCles(cles, lines)
        .map((l) => ligneVue(l).nom)
        .join(', ');
    // sinon ceux de l'action qui cuit, ou cette action en court
    const l = actionsDe(x);
    const a = l[l.length - 1];
    if (!a) return premierePhrase(textOf(x), lang).titre;
    const noms = lignesDe(x, a, l.length).map((y) => y.nom);
    return noms.length ? noms.slice(0, 2).join(', ') : courtDe(x, l.length - 1);
  };
  const lieu = (x) => {
    if (x.cook.kind === 'four' || x.cook.oven) return t('cook.b.auFour', 'Au four');
    return x.cook.kind === 'eau' || ambianceDe(x.cook, texteFr(x))
      ? t('cook.b.surLeFeu', 'Sur le feu')
      : t('cook.b.enCours', 'En cours'); // pâte ou viande au repos
  };
  const petitEcran = fenetre.height < 700;

  const enPauseTxt = t('cook.k.paused').replace(/^./u, (c) => c.toLocaleUpperCase());

  // cuissons (eau, four, autre) et étapes qui tournent à côté de l'étape en cours : une carte chacune
  const feux = [];
  plan.tasks.forEach((x, i) => {
    const c = x.cook && S.cooks.find((k) => k.k === x.cook.k);
    if (!c || c.passe || S.st[i].s !== 'done') return;
    const cle = `c-${c.k}`;
    const pause = !!(c.pz || S.pz) && !c.ok;
    const j = c.ok ? consumerOf(S, c.k) : -1;
    const nom =
      x.cook.kind === 'eau'
        ? t(c.ok ? 'cook.k.waterReady' : 'cook.k.waterHeating')
        : x.cook.kind === 'four'
          ? t(c.ok ? 'cook.k.ovenReady' : 'cook.k.ovenHeating')
          : nomCourt(x);
    const agir = !c.ok && !S.pz;
    feux.push({
      cle,
      prete: c.ok,
      props: {
        // prête et attendue : l'alerte (« L'eau bout ! ») et ce qu'il faut faire, si ce n'est pas déjà « Maintenant »
        etiquette: j >= 0 && j !== cur ? alertTitle(c.k) : pause ? enPauseTxt : lieu(x),
        nom: j >= 0 && j !== cur ? t('cook.k.toDo', { what: dire(plan.tasks[j]) }) : nom,
        temps: fmt(c.r),
        reste: c.r,
        total: c.tot,
        prete: c.ok,
        labelPrete: t('cook.k.ready'),
        pause,
        onPress: agir ? () => setOuverte((o) => (o === cle ? null : cle)) : undefined,
        children: agir ? (
          <>
            {pilulePause(c.pz, () => onCookPause(c.k))}
            {plusUne(() => onPlusCook(c.k))}
            <Pilule label={t('cook.k.cancel')} onPress={() => onCancel(c.k)} />
          </>
        ) : null,
      },
    });
  });
  plan.tasks.forEach((x, i) => {
    if (S.st[i].s !== 'run' || (i === cur && !S.pz)) return;
    const st = S.st[i];
    const cle = `r-${i}`;
    const pause = !!(st.pz || S.pz);
    feux.push({
      cle,
      prete: !pause && st.r <= 0, // temps écoulé : à terminer, passe devant aussi
      props: {
        etiquette: pause
          ? enPauseTxt
          : st.r <= 0
            ? t('cook.k.timeUp')
            : t('cook.b.enCours', 'En cours'),
        nom: x.part != null ? courtDe(x) : premierePhrase(textOf(x), lang).titre,
        temps: fmt(st.r),
        reste: st.r,
        total: x.d,
        pause,
        onPress: () => setOuverte((o) => (o === cle ? null : cle)),
        children: (
          <>
            <Pilule plein icone="checkmark" label={t('cook.k.done')} onPress={() => onDone(i)} />
            {st.r > 0 ? pilulePause(st.pz, () => onStepPause(i)) : null}
            {x.est ? null : plusUne(() => onPlusStep(i))}
          </>
        ),
      },
    });
  });
  // ce qui est prêt passe devant : jamais caché derrière « + N »
  feux.sort((a, b) => (b.prete ? 1 : 0) - (a.prete ? 1 : 0));
  const feuxVus = toutesCuissons ? feux : feux.slice(0, FEUX_MAX);
  const feuxCaches = feux.length - Math.min(feux.length, FEUX_MAX);
  const serre = petitEcran || (feuxVus.length > 1 && fenetre.height < 800);

  // action principale du bas : Lancer, C'est fait, ou Tout reprendre
  let principale = null;
  // la grande carte : à faire maintenant, tout en pause, ou rien à faire pour l'instant
  let carte = null;
  let cleCarte = 'vide';
  let attendue = -1;
  if (S.pz) {
    cleCarte = 'pause';
    carte = (
      <View style={s.centre}>
        <Ionicons name="pause-circle" size={56} color={C.vert} />
        <TexteEquilibre style={s.centreTitre}>{t('cook.k.allPaused')}</TexteEquilibre>
      </View>
    );
    principale = { label: t('cook.k.resumeAll'), icone: 'play', onPress: onAll };
  } else if (cur >= 0) {
    const x = plan.tasks[cur];
    const st = S.st[cur];
    const action = lesActions[iAction];
    const derniere = iAction === nActions - 1;
    const repos = estRepos(x);
    cleCarte = `etape-${cur}-${iAction}`;
    principale = !derniere
      ? {
          label: t('cook.next'),
          icone: 'chevron-forward',
          onPress: () => allerAction(iAction + 1),
        }
      : st.s === 'todo' && (x.cook || !x.est)
        ? {
            label: x.cook && !repos ? t('cook.k.launchCook') : t('cook.start'),
            icone: x.cook && !repos ? 'flame' : 'play',
            onPress: () => onLaunch(cur),
          }
        : st.s === 'todo' && nDone < N - 1
          ? // rien à minuter : une seule touche
            { label: t('cook.next'), icone: 'chevron-forward', onPress: () => onDone(cur) }
          : { label: t('cook.k.done'), icone: 'checkmark-circle', onPress: () => onDone(cur) };
    carte = (
      <Maintenant
        texte={textOf(x)}
        lang={lang}
        voix={voix}
        lignes={lignesDe(x, action, nActions)}
        action={action}
        onConsigne={() => setFeuille('consigne')}
        rappel={iAction === 0 || st.s !== 'todo' ? rappelDe(x) : ''}
        onPlus={() => setFeuille('ing')}
        a11yPlus={t('recipe.ingredients')}
        info={
          st.s === 'todo' && derniere && !(x.cook ? repos : action && action.reperes.min)
            ? lierUnites(
                x.cook
                  ? x.cook.kind === 'eau' || x.cook.kind === 'four'
                    ? t('cook.k.heatSelf', { min: minutes(x.d) })
                    : phraseDuree(t, 'cook.k.cookSelf', 'duree.seul', { min: minutes(x.d) })
                  : x.sync
                    ? phraseDuree(t, 'cook.k.aboutSync', 'duree.environEnsemble', {
                        min: minutes(x.d),
                      })
                    : phraseDuree(t, 'cook.k.about', 'duree.environ', { min: minutes(x.d) })
              )
            : null
        }
        minuteur={
          st.s === 'todo'
            ? null
            : {
                temps: fmt(st.r),
                valeur: 1 - st.r / x.d,
                pause: !!st.pz,
                fini: st.r <= 0,
                labelFini: t('cook.k.timeUp'),
                actions: (
                  <>
                    {st.r > 0 ? pilulePause(st.pz, () => onStepPause(cur)) : null}
                    {x.est ? null : plusUne(() => onPlusStep(cur))}
                  </>
                ),
              }
        }
      />
    );
  } else {
    // la plus proche des attentes
    let bestW = Infinity;
    plan.tasks.forEach((x, j) => {
      if (S.st[j].s !== 'todo') return;
      const sec = waitSec(plan, S, j);
      if (sec !== null && sec < bestW) {
        bestW = sec;
        attendue = j;
      }
    });
    if (attendue >= 0) {
      const m = missing(plan, S, attendue);
      cleCarte = `attente-${attendue}`;
      carte = (
        <ScrollView contentContainerStyle={s.centre} showsVerticalScrollIndicator={false}>
          <Text style={s.centreEtiq}>{t('cook.k.idle')}</Text>
          <TexteEquilibre style={s.centreTitre}>
            {m
              ? byKind(m, 'cook.k.waterIn', 'cook.k.ovenIn', 'cook.k.cookIn', 'cook.k.restIn')
              : t('cook.k.launchInTitle')}
          </TexteEquilibre>
          <Text
            style={[s.centreTemps, serre && s.centreTempsSerre]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {fmt(bestW)}
          </Text>
          <TexteEquilibre style={s.centreSuite}>
            {t('cook.k.then', { what: courtDe(plan.tasks[attendue]) })}
          </TexteEquilibre>
        </ScrollView>
      );
    }
  }
  const sousTitre = (x, i) => {
    const m = missing(plan, S, i);
    if (m)
      return {
        sub: byKind(m, 'cook.k.waitWater', 'cook.k.waitOven', 'cook.k.waitCook', 'cook.k.waitRest'),
        attente: true,
      };
    if (x.sync && !can(plan, S, i) && waitSec(plan, S, i) !== null)
      return { sub: t('cook.k.launchIn', { time: fmt(waitSec(plan, S, i)) }), attente: true };
    if (x.sync && !can(plan, S, i)) return { sub: t('cook.k.duringCook'), attente: true };
    return { sub: dureeDe(x), attente: false };
  };
  const dureeDe = (x) =>
    x.cook && !estRepos(x)
      ? phraseDuree(t, 'cook.k.cookMin', 'duree.cuisson', { min: minutes(x.d) })
      : phraseDuree(t, 'cook.k.min', 'duree.valeur', { min: minutes(x.d) });
  // la prochaine étape ; pendant une attente, celle qu'annonce la carte (« Puis »)
  const prochaine = plan.tasks.findIndex((_, i) => S.st[i].s === 'todo' && (S.pz || i !== cur));
  const suivante = attendue >= 0 ? attendue : prochaine;
  // segment en cours : il se remplit avec le minuteur de l'étape, un début de remplissage sinon
  const enCoursSt = cur >= 0 ? S.st[cur] : null;
  const partCours =
    enCoursSt && enCoursSt.s === 'run'
      ? Math.max(
          partActions(iAction, nActions),
          Math.min(0.95, 1 - enCoursSt.r / plan.tasks[cur].d)
        )
      : cur >= 0
        ? partActions(iAction, nActions)
        : 0;
  // « Ensuite » : l'action d'après dans l'étape, sinon la prochaine étape et sa durée
  const resteAction = !S.pz && cur >= 0 && iAction < nActions - 1;
  const ensuite = resteAction
    ? { quoi: courtDe(plan.tasks[cur], iAction + 1) }
    : suivante >= 0
      ? {
          quoi: courtDe(plan.tasks[suivante]),
          duree: lierUnites(
            phraseDuree(t, 'cook.k.min', 'duree.valeur', { min: minutes(plan.tasks[suivante].d) })
          ),
        }
      : null;
  // libellé du bouton du bas toujours sur une ligne : place entre les deux icônes, sans son icône ni ses marges
  const placeBouton =
    fenetre.width - 2 * TAILLES.marge - 2 * (barreEtroite ? 48 + 8 : 60 + 10) - 2 * 10 - 30;

  const peutPause = active(S) || S.pz;
  return (
    <PleinEcran onRetour={onRetour}>
      <View style={s.root}>
        <EnteteEtapes
          onFermer={demanderQuitter}
          labelFermer={t('cook.quit')}
          barre={{
            total: N,
            faits: nDone,
            part: partCours,
            label: `${titre}, ${t('cook.k.doneOf', { n: nDone, total: N })}`,
          }}
          ligne={phraseDuree(t, 'cook.k.readyInMin', 'duree.pretDans', { min: minutes(rest) })}
          actions={
            <BoutonIcone
              icone="list"
              onPress={() => setFeuille('etapes')}
              label={t('cook.v2.allSteps')}
            />
          }
        >
          <RappelMinuteurs liste={libres} onPress={() => setFeuille('etapes')} />
        </EnteteEtapes>
        {resumed && !agi ? (
          <Bandeau
            icone="play-skip-forward-outline"
            texte={t('cook.k.resumed')}
            lien={t('cook.k.restart')}
            onLien={onRestart}
          />
        ) : null}

        {feux.length ? (
          <ScrollView
            style={[s.feux, { maxHeight: Math.round(fenetre.height * 0.42) }]}
            contentContainerStyle={s.feuxIn}
            showsVerticalScrollIndicator={false}
          >
            {feuxVus.map((f) => (
              <CarteFeu key={f.cle} {...f.props} serre={serre} ouvert={ouverte === f.cle} />
            ))}
            {feuxCaches > 0 ? (
              <TouchableOpacity
                style={s.plusFeux}
                onPress={() => setToutesCuissons((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: toutesCuissons }}
                accessibilityLabel={`+ ${feuxCaches}, ${t('cook.b.surLeFeu', 'Sur le feu')}`}
              >
                {toutesCuissons ? null : <Text style={s.plusFeuxTxt}>{`+ ${feuxCaches}`}</Text>}
                <Ionicons
                  name={toutesCuissons ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={C.vert}
                />
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        ) : null}

        <CarteGlissee
          key={cleCarte}
          sens={sens.current}
          style={[s.carte, cur < 0 && !S.pz && s.carteAttente]}
        >
          {carte}
        </CarteGlissee>

        {ensuite ? (
          <TouchableOpacity
            style={s.ensuite}
            onPress={() => setFeuille('etapes')}
            accessibilityRole="button"
            accessibilityHint={t('cook.v2.allSteps')}
          >
            <Text style={s.ensuiteEtiq} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {t('cook.v2.next')}
            </Text>
            <Text style={s.ensuiteTxt} numberOfLines={2} maxFontSizeMultiplier={1.4}>
              {ensuite.quoi}
            </Text>
            {ensuite.duree ? (
              <Text style={s.ensuiteDuree} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                {ensuite.duree}
              </Text>
            ) : null}
          </TouchableOpacity>
        ) : (
          <View style={{ height: 12 }} />
        )}

        <View style={[s.ft, { paddingBottom: bas }]}>
          <BoutonIcone
            icone={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
            onPress={actionAvant ? () => allerAction(iAction - 1) : onUndo}
            disabled={!actionAvant && !hist.length}
            label={actionAvant ? t('cook.prev') : t('cook.k.undo')}
            couleur={actionAvant || hist.length ? C.texte : C.eteint}
            style={[s.ftIcone, barreEtroite && s.ftIconeEtroite]}
          />
          <View style={{ flex: 1, marginHorizontal: barreEtroite ? 8 : 10 }}>
            {principale ? (
              <Bouton
                grand
                lignes={1}
                taille={tailleBouton(principale.label, placeBouton)}
                style={s.ftBouton}
                icone={principale.icone}
                label={principale.label}
                onPress={principale.onPress}
              />
            ) : (
              <Bouton
                grand
                contour
                style={s.ftBouton}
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
            couleur={peutPause ? undefined : C.eteint}
            style={[s.ftIcone, barreEtroite && s.ftIconeEtroite]}
          />
        </View>

        <Feuille
          visible={feuille === 'consigne'}
          onFermer={() => setFeuille(null)}
          titre={titre}
          labelFermer={t('common.close')}
        >
          <Text style={s.consigne}>{cur >= 0 ? textOf(plan.tasks[cur]) : ''}</Text>
          <RappelRemplacement
            texte={cur >= 0 ? rappelDe(plan.tasks[cur]) : ''}
            style={{ marginTop: 12, justifyContent: 'flex-start' }}
          />
        </Feuille>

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
          garde={
            <MinuteursLibres
              storageKey={libresKeyOf(id)}
              group={alarmGroup}
              onEtat={setLibres}
              style={{ marginBottom: 4 }}
            />
          }
        >
          <Bouton
            contour
            icone="basket-outline"
            label={t('recipe.ingredients')}
            onPress={() => setFeuille('ing')}
            style={{ marginBottom: 14 }}
          />
          <Text style={s.feuilleTitre}>{titre}</Text>
          <Text style={s.feuilleSous}>{t('cook.k.doneOf', { n: nDone, total: N })}</Text>
          {best > 0 && plan.seqSec - best >= 60 ? (
            <Text style={s.feuilleSous}>
              {lierUnites(
                phraseDuree(t, 'cook.k.optimized', 'duree.optimise', {
                  opt: minutes(best),
                  seq: minutes(plan.seqSec),
                })
              )}
            </Text>
          ) : null}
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
                    {dire(x)}
                  </Text>
                  {etat === 'todo' && !ici ? (
                    <Text style={[s.rs, sousTitre(x, i).attente && { color: C.orange }]}>
                      {sousTitre(x, i).sub}
                    </Text>
                  ) : null}
                </View>
                {etat === 'run' ? <Text style={s.etTemps}>{fmt(S.st[i].r)}</Text> : null}
              </View>
            );
          })}
          {resumed && agi ? (
            <Bouton
              contour
              icone="refresh"
              label={t('cook.k.restart')}
              onPress={() => {
                setFeuille(null);
                onRestart();
              }}
              style={{ marginTop: 14 }}
            />
          ) : null}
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

// Couleurs du thème (clair ou sombre) : cuisine/ui.js.
const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: MARCHE.bg },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  nt: { fontSize: 18, fontWeight: '700', color: C.texte, marginTop: 8, textAlign: 'center' },
  feux: { flexGrow: 0, flexShrink: 1 },
  feuxIn: { paddingHorizontal: TAILLES.marge },
  plusFeux: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TAILLES.boutonPetit,
    columnGap: 6,
  },
  plusFeuxTxt: { fontSize: 15, fontWeight: '700', color: C.vert },
  carte: {
    flex: 1,
    minHeight: 150,
    marginTop: 4,
    overflow: 'hidden',
    backgroundColor: MARCHE.bg,
  },
  carteAttente: {
    marginTop: 12,
    marginHorizontal: TAILLES.marge,
    borderRadius: 26,
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
  },
  centre: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 18 },
  centreEtiq: { fontSize: 14, fontWeight: '700', color: C.orange, textAlign: 'center' },
  centreTitre: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: C.texte,
    marginTop: 8,
    textAlign: 'center',
  },
  centreTemps: {
    fontSize: 76,
    fontWeight: '800',
    letterSpacing: -2,
    color: C.texte,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  centreTempsSerre: { fontSize: 52 },
  centreSuite: { fontSize: 16, lineHeight: 23, color: C.second, marginTop: 8, textAlign: 'center' },
  ensuite: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    columnGap: 12,
    marginHorizontal: TAILLES.marge + 2,
  },
  ensuiteEtiq: { fontSize: 14, color: C.second, maxWidth: '30%' },
  ensuiteTxt: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    fontWeight: '700',
    color: C.texte,
    textAlign: 'left',
  },
  ensuiteDuree: { fontSize: 14, color: C.second },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.contour,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 12,
  },
  dotTxt: { fontSize: 13, color: C.second, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dotDone: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  dotOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  rt: { fontSize: 15, lineHeight: 20, color: C.texte, paddingTop: 3, textAlign: 'left' },
  rtDone: { color: C.eteint, textDecorationLine: 'line-through' },
  rs: { fontSize: 13, color: C.second, marginTop: 2, textAlign: 'left' },
  ft: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 2,
    backgroundColor: MARCHE.bg,
  },
  ftBouton: { minHeight: 60, paddingHorizontal: 10 },
  ftIcone: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: C.filet,
  },
  ftIconeEtroite: { width: 48, height: 48, borderRadius: 24 },
  feuilleTitre: { fontSize: 16, fontWeight: '700', color: C.texte, textAlign: 'left' },
  consigne: { fontSize: 19, lineHeight: 28, color: C.texte, textAlign: 'left', marginBottom: 8 },
  feuilleSous: { fontSize: 14, color: C.second, marginBottom: 8, textAlign: 'left' },
  ingRang: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 4 },
  ingTxt: { flex: 1, fontSize: 16, color: C.texte, textAlign: 'left' },
  ingQte: { fontWeight: '700', color: C.vert },
  etRang: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RAYON.bouton,
  },
  etRangOn: { backgroundColor: C.doux },
  etTemps: {
    fontSize: 18,
    fontWeight: '700',
    color: C.orange,
    marginStart: 8,
    fontVariant: ['tabular-nums'],
  },
  quitTitre: { fontSize: 20, fontWeight: '700', color: C.texte, textAlign: 'center', marginTop: 8 },
  quitTxt: {
    fontSize: 15,
    lineHeight: 21,
    color: C.second,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
}));
