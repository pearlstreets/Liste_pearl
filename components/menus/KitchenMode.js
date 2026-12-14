// Mode cuisine optimisé (maquette v15) : la recette en liste, dans l'ordre qui fait gagner le plus de
// temps. Pendant une cuisson on fait la suite ; ce qui vient d'être prêt passe devant ; ce qui se
// sert chaud est lancé juste à temps. Plan : lib/menus/cookPlan.js ; déroulé : lib/menus/cookEngine.js.
// Le repas en cours est sauvegardé : fermer l'écran ou l'application ne perd rien.
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Animated,
  AppState,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { scaleIngredients, normalizeLang } from '../../lib/menus';
import { getTexts } from '../../lib/menus/recipes';
import { buildCookPlan } from '../../lib/menus/cookPlan';
import { isMondeId } from '../../lib/menus/catalog';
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
import { T, SERIF, TAILLES, RAYON, TYPO } from './theme';
import { MARCHE } from '../ui/marche';
import { useMenus } from './MenusContext';
import useLectureVoix from './useLectureVoix';
import BoutonLectureVoix from './BoutonLectureVoix';
import useT from './useT';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import { IngredientThumb } from './RecipeVisual';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import MinuteursLibres, { oublierMinuteursLibres } from './MinuteursLibres';
import { plusUneMinuteCuisson, plusUneMinuteEtape } from '../../lib/menus/minuteurs';
import useCuisineFinie from './useCuisineFinie';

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
  const { recipeById, texts, ingredients, lang, markCooked, profile } = useMenus();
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
  const [showIng, setShowIng] = useState(false);
  const last = useRef(Date.now());
  const SRef = useRef(S);
  SRef.current = S;
  const asked = useRef(false);
  const histRef = useRef(hist);
  histRef.current = hist;

  // quantités, dans la langue et pour le nombre de personnes choisi
  const lines = useMemo(
    () =>
      recipe ? scaleIngredients(recipe, persons, { lang: normalizeLang(lang), ingredients }) : [],
    [recipe, persons, lang, ingredients]
  );
  const unitLabel = useCallback(
    (u) => {
      const k = `units.${u}`;
      const v = t(k);
      return v && v !== `menus.${k}` && v !== k ? v : u;
    },
    [t]
  );
  const lineText = useCallback(
    (l) => {
      const pl = l.plural ? t(`recipe.plural.${l.key}`, { defaultValue: '' }) : '';
      const nom = pl && !pl.includes('recipe.plural.') ? pl : texts.ingredientName(l.key);
      if (l.toTaste) return `${nom} : ${t('recipe.toTaste')}`;
      if (!l.amount) return nom;
      const u = l.displayUnit ? unitLabel(l.displayUnit) : '';
      return `${u ? `${l.amount} ${u}` : l.amount} ${nom}`;
    },
    [t, texts, unitLabel]
  );
  const qtyOf = useCallback(
    (task) =>
      task.keys
        .map((k) => lines.find((l) => l.key === k))
        .filter(Boolean)
        .map(lineText)
        .join(', '),
    [lines, lineText]
  );
  const textOf = useCallback(
    (task) => {
      if (!task) return '';
      if (task.label) {
        const o = { ...(task.label.opts || {}) };
        if (o.key) o.name = texts.ingredientName(o.key);
        return t(task.label.key, o);
      }
      return isolerUnitesLatines(task.text || '', lang);
    },
    [t, texts, lang]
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
    if (res.ready.length) feedback('ready');
    else if (res.over.some((i) => !plan.tasks[i].est)) feedback('timer');
    const after = current(plan, res.S);
    if (after !== before && after >= 0) {
      const x = plan.tasks[after];
      if (x.need.length || x.sync) {
        setUp((n) => n + 1);
        if (!res.ready.length) feedback('go');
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
    feedback(allDone(plan, next) ? 'bravo' : sound);
    save(next);
    syncAlarms(next);
  };

  const onLaunch = (i) => {
    if (!asked.current) {
      asked.current = true;
      askCookPermission().then(() => syncAlarms(SRef.current));
    }
    recaler.current = true;
    act((St) => launch(plan, St, i), 'go');
  };
  const onDone = (i) => {
    recaler.current = true;
    act((St) => finish(plan, St, i), 'ok');
  };
  const onStepPause = (i) => act((St) => toggleStep(St, i), 'pause', { history: false });
  const onCookPause = (k) => act((St) => toggleCook(St, k), 'pause', { history: false });
  const onCancel = (k) => act((St) => cancelCook(plan, St, k), 'cancel');
  // « +1 min » sur une cuisson ou une étape minutée en cours : l'alarme suit (syncAlarms dans act)
  const onPlusCook = (k) => act((St) => plusUneMinuteCuisson(St, k), 'ok', { history: false });
  const onPlusStep = (i) => act((St) => plusUneMinuteEtape(St, i), 'ok', { history: false });
  const onAll = () => {
    last.current = Date.now();
    act((St) => toggleAll(St), 'pause', { history: false });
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
  const onFinish = async () => {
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
    const alerte = St.cooks.some((c) => c.ok && consumerOf(St, c.k) >= 0);
    let cible = alerte ? 0 : Math.max(0, y - 8);
    const vue = hListeRef.current;
    // carte plus haute que la zone visible : son bas (C'est fait, Pause) reste au-dessus de la barre du bas
    if (!alerte && vue > 0 && nowH.current + 16 > vue) cible = Math.max(0, y + nowH.current - vue + 16);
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
      if (!plan.tasks.length || S.st.length !== plan.tasks.length || S.pz || allDone(plan, S)) return '';
      let c = current(plan, S);
      if (c < 0) c = stuck(plan, S);
      return c >= 0 ? textOf(plan.tasks[c]) : '';
    } catch {
      return '';
    }
  }, [plan, S, textOf]);
  const voix = useLectureVoix(texteVoix, lang);

  /* ------------------------------ rendu ------------------------------ */

  if (!recipe || !plan.tasks.length) {
    return (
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
        <TouchableOpacity
          style={[s.btn, { marginTop: 16, alignSelf: 'stretch' }]}
          onPress={onClose}
        >
          <Text style={s.btnTxt} numberOfLines={1}>{t('common.close')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const N = plan.tasks.length;
  if (S.st.length !== N) return <View style={s.root} />;
  const fini = allDone(plan, S);
  const nDone = doneCount(S);
  const rest = fini ? 0 : remaining(plan, S);
  let cur = current(plan, S);
  if (cur < 0) cur = stuck(plan, S);
  const shown = new Set();
  const body = [];

  const quantity = (task) => {
    const q = qtyOf(task);
    return q ? (
      <View style={s.qt}>
        <Text style={s.qtTxt}>{q}</Text>
      </View>
    ) : null;
  };

  if (fini) {
    body.push(
      <View key="fin" style={s.fin}>
        <TexteEquilibre style={s.finTitle}>{t('cook.k.bonAppetit')}</TexteEquilibre>
        {/* durée réelle, nommée comme telle, à côté du temps prévu de la recette (jamais « Prêt en 1 min » seul) */}
        <TexteEquilibre style={s.nd}>
          {recipe && Number(recipe.timeMin) > 0
            ? t('fix4menus.cuisineEnPrevu', {
                reel: minutes(S.t),
                prevu: Math.round(Number(recipe.timeMin)),
                defaultValue: 'Cuisiné en {{reel}} min (temps prévu : {{prevu}} min)',
              })
            : t('fix4menus.cuisineEn', { reel: minutes(S.t), defaultValue: 'Cuisiné en {{reel}} min' })}
        </TexteEquilibre>
        {noteFinOuverte && recipe && !recipe.custom ? (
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
        ) : null}
        <TouchableOpacity
          style={[s.btn, { marginTop: 24, alignSelf: 'stretch' }]}
          onPress={onFinish}
        >
          <Ionicons
            name="checkmark-circle"
            size={18}
            color={MARCHE.surAccent}
            style={{ marginRight: 8 }}
          />
          <Text style={s.btnTxt} numberOfLines={1}>{t('cook.done')}</Text>
        </TouchableOpacity>
      </View>
    );
  } else {
    // bandeau : une cuisson est prête et une étape l'attend
    S.cooks.forEach((c) => {
      if (!c.ok) return;
      const j = consumerOf(S, c.k);
      if (j < 0) return;
      body.push(
        <View key={`al-${c.k}`} style={s.al}>
          <Text style={s.alTitle}>{alertTitle(c.k)}</Text>
          <Text style={s.alTxt} numberOfLines={2}>
            {t('cook.k.toDo', { what: textOf(plan.tasks[j]) })}
          </Text>
        </View>
      );
    });
    // faites
    plan.tasks.forEach((x, i) => {
      if (S.st[i].s !== 'done' || (x.cook && S.cooks.some((c) => c.k === x.cook.k))) return;
      shown.add(i);
      body.push(
        <View key={`d-${i}`} style={s.rw}>
          <View style={[s.dot, s.dotDone]}>
            <Ionicons name="checkmark" size={16} color={MARCHE.blanc} />
          </View>
          <Text style={[s.rt, s.rtDone]} numberOfLines={2}>
            {textOf(x)}
          </Text>
        </View>
      );
    });
    // cuissons
    plan.tasks.forEach((x, i) => {
      const c = x.cook && S.cooks.find((k) => k.k === x.cook.k);
      if (!c || S.st[i].s !== 'done') return;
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
                <TouchableOpacity style={s.miniBtn} onPress={() => onCookPause(c.k)}>
                  <Text style={s.miniTxt} numberOfLines={1}>{c.pz ? t('cook.resume') : t('cook.pause')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.miniBtn} onPress={() => onCancel(c.k)}>
                  <Text style={s.miniTxt} numberOfLines={1}>{t('cook.k.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.miniBtn}
                  onPress={() => onPlusCook(c.k)}
                  accessibilityRole="button"
                  accessibilityLabel={t('recettesPlus.timer.plusOneA11y')}
                >
                  <Text style={s.miniTxt} numberOfLines={1}>
                    {t('recettesPlus.timer.plusOne')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
          <Text style={[s.ckTime, c.ok && { color: MARCHE.accent, fontSize: 18 }]}>
            {c.ok ? t('cook.k.ready') : fmt(c.r)}
          </Text>
        </View>
      );
    });
    // à faire maintenant, ou rien à faire pour l'instant
    if (S.pz) {
      body.push(
        <View key="pz" style={s.wait}>
          <Text style={s.nt}>{t('cook.k.allPaused')}</Text>
          <TouchableOpacity style={[s.btn, { marginTop: 12 }]} onPress={onAll}>
            <Text style={s.btnTxt} numberOfLines={1}>{t('cook.k.resumeAll')}</Text>
          </TouchableOpacity>
        </View>
      );
    } else if (cur >= 0) {
      shown.add(cur);
      const x = plan.tasks[cur];
      const st = S.st[cur];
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
          <Text style={s.nl}>{t('cook.k.now')}</Text>
          <TexteEquilibre style={s.nowTitle}>{textOf(x)}</TexteEquilibre>
          {quantity(x)}
          {st.s === 'todo' ? (
            <>
              <TexteEquilibre style={s.nd}>
                {x.cook
                  ? x.cook.kind === 'eau' || x.cook.kind === 'four'
                    ? t('cook.k.heatSelf', { min: minutes(x.d) })
                    : t('cook.k.cookSelf', { min: minutes(x.d) })
                  : x.sync
                    ? t('cook.k.aboutSync', { min: minutes(x.d) })
                    : t('cook.k.about', { min: minutes(x.d) })}
              </TexteEquilibre>
              <TouchableOpacity style={[s.btn, s.btnBig]} onPress={() => onLaunch(cur)}>
                <Ionicons
                  name={x.cook ? 'flame' : 'play'}
                  size={18}
                  color={MARCHE.surAccent}
                  style={{ marginRight: 8 }}
                />
                <Text style={s.btnBigTxt} numberOfLines={1}>{x.cook ? t('cook.k.launchCook') : t('cook.start')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={[s.ring, serre && s.ringSerre]}>
                <Text
                  style={[s.big, serre && s.bigSerre, st.pz && { color: SECOND }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {fmt(st.r)}
                </Text>
              </View>
              <View style={s.bar}>
                <View
                  style={[
                    s.barIn,
                    { width: `${Math.max(0, Math.min(100, 100 - (st.r / x.d) * 100))}%` },
                  ]}
                />
              </View>
              {st.r <= 0 ? <TexteEquilibre style={s.over}>{t('cook.k.timeUp')}</TexteEquilibre> : null}
              <View style={s.btns}>
                <TouchableOpacity
                  style={[s.btn, s.btnBig, { flex: 1, marginTop: 0 }]}
                  onPress={() => onDone(cur)}
                >
                  <Text style={s.btnBigTxt} numberOfLines={1}>{t('cook.k.done')}</Text>
                </TouchableOpacity>
                {st.r > 0 ? (
                  <TouchableOpacity
                    style={[s.btnSec, { marginLeft: 12 }]}
                    onPress={() => onStepPause(cur)}
                  >
                    <Text style={s.btnSecTxt} numberOfLines={1}>{st.pz ? t('cook.resume') : t('cook.pause')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {x.est ? null : (
                <View style={s.mini}>
                  <TouchableOpacity
                    style={s.miniBtn}
                    onPress={() => onPlusStep(cur)}
                    accessibilityRole="button"
                    accessibilityLabel={t('recettesPlus.timer.plusOneA11y')}
                  >
                    <Text style={s.miniTxt} numberOfLines={1}>
                      {t('recettesPlus.timer.plusOne')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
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
        <View key={`r-${i}`} style={s.ec}>
          <View style={[s.dot, { borderColor: MARCHE.accent }]}>
            <Text style={[s.dotTxt, { color: CREME }]}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.ckName} numberOfLines={2}>
              {textOf(x)}
            </Text>
            <View style={s.mini}>
              <TouchableOpacity style={[s.miniBtn, s.miniOn]} onPress={() => onDone(i)}>
                <Text style={[s.miniTxt, { color: MARCHE.surAccent }]} numberOfLines={1}>{t('cook.k.done')}</Text>
              </TouchableOpacity>
              {st.r > 0 ? (
                <TouchableOpacity style={s.miniBtn} onPress={() => onStepPause(i)}>
                  <Text style={s.miniTxt} numberOfLines={1}>{st.pz ? t('cook.resume') : t('cook.pause')}</Text>
                </TouchableOpacity>
              ) : null}
              {x.est ? null : (
                <TouchableOpacity
                  style={s.miniBtn}
                  onPress={() => onPlusStep(i)}
                  accessibilityRole="button"
                  accessibilityLabel={t('recettesPlus.timer.plusOneA11y')}
                >
                  <Text style={s.miniTxt} numberOfLines={1}>
                    {t('recettesPlus.timer.plusOne')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
          <Text style={s.ckTime}>{fmt(st.r)}</Text>
        </View>
      );
    });
    // la suite
    plan.tasks.forEach((x, i) => {
      if (shown.has(i) || S.st[i].s !== 'todo') return;
      const m = missing(plan, S, i);
      let sub;
      let waiting = true;
      if (m) sub = byKind(m, 'cook.k.waitWater', 'cook.k.waitOven', 'cook.k.waitCook');
      else if (x.sync && !can(plan, S, i) && waitSec(plan, S, i) !== null)
        sub = t('cook.k.launchIn', { time: fmt(waitSec(plan, S, i)) });
      else if (x.sync && !can(plan, S, i)) sub = t('cook.k.duringCook');
      else {
        waiting = false;
        sub = x.cook
          ? t('cook.k.cookMin', { min: minutes(x.d) })
          : t('cook.k.min', { min: minutes(x.d) });
      }
      body.push(
        <View key={`t-${i}`} style={s.rw}>
          <View style={s.dot}>
            <Text style={s.dotTxt}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.rt}>{textOf(x)}</Text>
            <Text style={[s.rs, waiting && { color: ORANGE }]}>{sub}</Text>
          </View>
        </View>
      );
    });
  }

  return (
    <View style={s.root}>
      <View style={s.hd}>
        <View style={s.hdTop}>
          <TouchableOpacity
            onPress={onClose}
            style={s.x}
            accessibilityLabel={t('cook.quit')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={26} color={CREME} />
          </TouchableOpacity>
          <Text style={s.h1} numberOfLines={2}>
            {texts.recipeTitle(id)}
          </Text>
          <TouchableOpacity
            onPress={() => setShowIng(!showIng)}
            style={s.x}
            accessibilityLabel={t('recipe.ingredients')}
          >
            <Ionicons
              name={showIng ? 'list' : 'list-outline'}
              size={24}
              color={showIng ? MARCHE.accent : CREME}
            />
          </TouchableOpacity>
        </View>
        <View style={s.h2}>
          <Text style={s.h2Txt}>
            {t('cook.k.forPersons', { count: persons })} ·{' '}
            {t('cook.k.doneOf', { n: nDone, total: N })}
          </Text>
          <Text style={s.h2Ok}>
            {fini ? t('cook.k.finished') : t('cook.k.readyInMin', { min: minutes(rest) })}
          </Text>
        </View>
        {fini ? null : <BoutonLectureVoix voix={voix} style={{ alignSelf: 'center', marginTop: 10 }} />}
        {best > 0 && plan.seqSec - best >= 60 ? (
          <TexteEquilibre style={[s.h2Txt, { marginTop: 2, paddingHorizontal: 4 }]}>
            {t('cook.k.optimized', { opt: minutes(best), seq: minutes(plan.seqSec) })}
          </TexteEquilibre>
        ) : null}
        <View style={s.pb}>
          {plan.tasks.map((_, i) => (
            <View
              key={i}
              style={[
                s.seg,
                i > 0 && { marginLeft: 3 },
                { backgroundColor: i < nDone ? MARCHE.accent : AVENIR },
              ]}
            />
          ))}
        </View>
        {resumed && !fini ? (
          <View style={s.resumed}>
            <TexteEquilibre style={[s.resumedTxt, { alignSelf: 'center' }]}>{t('cook.k.resumed')}</TexteEquilibre>
            <TouchableOpacity
              onPress={onRestart}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={s.restart} numberOfLines={1}>{t('cook.k.restart')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <ScrollView
        ref={scroll}
        style={s.ls}
        onLayout={surListe}
        contentContainerStyle={{
          paddingHorizontal: TAILLES.marge,
          paddingTop: 16,
          paddingBottom: 24,
        }}
      >
        {showIng ? (
          <View style={s.ingBox}>
            {lines.map((l, i) => (
              <View key={`${l.key}-${i}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <IngredientThumb ingKey={l.key} size={22} style={{ marginRight: 8 }} />
                <Text style={[s.ingTxt, { flex: 1 }]}>{lineText(l)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {fini ? null : <MinuteursLibres storageKey={libresKeyOf(id)} group={alarmGroup} />}
        {body}
      </ScrollView>

      {fini ? null : (
        <View style={s.ft}>
          <TouchableOpacity
            style={[s.ftBtn, !hist.length && s.ftOff]}
            onPress={onUndo}
            disabled={!hist.length}
          >
            <Ionicons
              name="arrow-undo-outline"
              size={18}
              color={hist.length ? CREME : ETEINT}
              style={{ marginRight: 8 }}
            />
            <Text style={[s.ftTxt, !hist.length && { color: ETEINT }]} numberOfLines={1}>{t('cook.k.undo')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.ftBtn, { marginLeft: 12 }, S.pz && s.ftOn, !(active(S) || S.pz) && s.ftOff]}
            onPress={onAll}
            disabled={!(active(S) || S.pz)}
          >
            <Ionicons
              name={S.pz ? 'play' : 'pause'}
              size={18}
              color={S.pz ? MARCHE.surAccent : active(S) ? CREME : ETEINT}
              style={{ marginRight: 8 }}
            />
            <Text
              numberOfLines={1}
              style={[
                s.ftTxt,
                S.pz && { color: MARCHE.surAccent },
                !(active(S) || S.pz) && { color: ETEINT },
              ]}
            >
              {S.pz ? t('cook.k.resumeAll') : t('cook.k.pauseAll')}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// Mode cuisine en style Marché : fond sombre dans les deux modes, textes clairs,
// accent vert fluo.
const CREME = '#F5F6F0'; // fixe : le mode cuisine reste sombre en clair comme en sombre
const SECOND = '#A9AEA4';
const AVENIR = '#34373C';
const CONTOUR = '#42464C';
const CARTE = '#1E2024';
const ETEINT = '#6E737A'; // bouton désactivé
const ORANGE = '#F5B04C'; // attente, lisible sur fond sombre
const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: MARCHE.nuit },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  hd: {
    backgroundColor: MARCHE.nuit,
    paddingHorizontal: TAILLES.marge - 4,
    paddingTop: 8,
    paddingBottom: 12,
  },
  hdTop: { flexDirection: 'row', alignItems: 'center' },
  x: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  h1: {
    flex: 1,
    
    fontSize: 20,
    fontWeight: '700',
    color: CREME,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  h2: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 4,
  },
  // Lignes d'infos et barre de progression alignées sur le bord de la carte du dessous.
  h2Txt: { fontSize: 14, color: SECOND, flexShrink: 1 },
  h2Ok: { fontSize: 14, fontWeight: '700', color: CREME, marginLeft: 8 },
  pb: { flexDirection: 'row', height: 4, marginTop: 12, marginHorizontal: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  resumed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingHorizontal: 8,
  },
  resumedTxt: { fontSize: 13, color: SECOND, flexShrink: 1 },
  restart: { ...TYPO.boutonPetit, color: CREME, marginLeft: 12 },
  ls: { flex: 1 },
  ingBox: {
    backgroundColor: CARTE,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginBottom: 12,
  },
  ingTxt: { fontSize: 15, color: CREME, fontWeight: '600', lineHeight: 26 },
  al: {
    backgroundColor: MARCHE.second,
    borderRadius: TAILLES.rayonCarte,
    borderLeftWidth: 4,
    borderLeftColor: MARCHE.accent,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  alTitle: { color: MARCHE.ink, fontSize: 17, fontWeight: '600' },
  alTxt: { color: MARCHE.ink, fontSize: 14, marginTop: 2 },
  rw: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 4 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: AVENIR,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    marginRight: 12,
  },
  dotTxt: { fontSize: 13, color: SECOND, fontWeight: '700' },
  dotDone: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  dotCook: { borderColor: ORANGE },
  dotOk: { borderColor: MARCHE.accent },
  rt: { fontSize: 15, lineHeight: 20, color: CREME, paddingTop: 4 },
  rtDone: { flex: 1, color: MARCHE.faint, textDecorationLine: 'line-through' },
  rs: { fontSize: 13, color: SECOND, marginTop: 2 },
  ck: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARTE,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginVertical: 6,
  },
  ckOk: { borderWidth: 1, borderColor: MARCHE.accent },
  ckName: { fontSize: 15, fontWeight: '700', color: CREME, lineHeight: 20 },
  ckTime: {
    fontSize: 24,
    fontWeight: '600',
    color: CREME,
    marginLeft: 8,
    fontVariant: ['tabular-nums'],
  },
  ec: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARTE,
    borderWidth: 2,
    borderColor: MARCHE.accent,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginVertical: 6,
  },
  mini: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginTop: 8 },
  miniBtn: {
    height: TAILLES.boutonPetit,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: CONTOUR,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  miniOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  miniTxt: { ...TYPO.boutonPetit, color: CREME, textAlign: 'center' },
  nw: {
    backgroundColor: CARTE,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 0,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: MARCHE.accent,
    ...T.shadow,
  },
  nl: {
    fontSize: 12,
    fontWeight: '600',
    color: ORANGE,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  nowTitle: {
    
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 34,
    color: CREME,
    marginTop: 8,
    marginBottom: 8,
  },
  nt: { fontSize: 18, fontWeight: '700', color: CREME, marginTop: 8 },
  qt: {
    alignSelf: 'flex-start',
    backgroundColor: AVENIR,
    borderRadius: RAYON.puce,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 8,
  },
  qtTxt: { fontSize: 14, fontWeight: '700', color: CREME },
  nd: { fontSize: 14, color: SECOND, lineHeight: 20 },
  // minuteur compact : C'est fait, Pause et +1 min restent visibles sans défiler
  ring: {
    alignSelf: 'center',
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 5,
    borderColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  big: {
    fontSize: 38,
    fontWeight: '600',
    textAlign: 'center',
    color: CREME,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  // petite zone visible (titre sur 2 lignes, petit écran) : minuteur plus bas, boutons toujours visibles
  ringSerre: { width: 92, height: 92, borderRadius: 46, borderWidth: 4, marginBottom: 8 },
  bigSerre: { fontSize: 28, marginTop: 2 },
  bar: { height: 6, backgroundColor: AVENIR, borderRadius: 3, overflow: 'hidden' },
  barIn: { height: 6, backgroundColor: MARCHE.accent },
  over: { textAlign: 'center', color: ORANGE, fontWeight: '700', fontSize: 15, marginTop: 8 },
  btns: { flexDirection: 'row', marginTop: 16 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.accent,
    borderRadius: RAYON.bouton,
    height: TAILLES.bouton,
    paddingHorizontal: 16,
  },
  btnTxt: { color: MARCHE.surAccent, ...TYPO.bouton, textAlign: 'center' },
  btnBig: { height: TAILLES.bouton, marginTop: 16 },
  btnBigTxt: { color: MARCHE.surAccent, ...TYPO.bouton, textAlign: 'center' },
  btnSec: {
    minWidth: 100,
    height: TAILLES.bouton,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: CONTOUR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecTxt: { color: CREME, ...TYPO.bouton, textAlign: 'center' },
  wait: {
    backgroundColor: CARTE,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 0,
    marginBottom: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: ORANGE,
    alignItems: 'stretch',
  },
  fin: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 8 },
  finTitle: {
    
    fontSize: 28,
    fontWeight: '700',
    color: CREME,
    marginBottom: 8,
    textAlign: 'center',
  },
  ft: {
    flexDirection: 'row',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: MARCHE.nuit,
    borderTopWidth: 1,
    borderTopColor: AVENIR,
  },
  ftBtn: {
    flex: 1,
    flexDirection: 'row',
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: CONTOUR,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  ftOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  ftOff: { borderColor: AVENIR },
  ftTxt: { ...TYPO.bouton, color: CREME, flexShrink: 1 },
}));
