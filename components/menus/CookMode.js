// Mode cuisine. Une recette : mode optimisé (KitchenMode, maquette v15). Cuisine en lot (guided) et
// « Le faire moi-même » d'un pain, d'un gâteau ou d'une viennoiserie (pasAPas) : plein écran sans la barre
// d'onglets, préparation (ingrédients à cocher), une étape à la fois en grand (glisser ou Suivant), ses
// ingrédients, minuteur en une touche, écran de fin (photo, partage). Écran gardé allumé, étape et minuteurs
// repris si l'on quitte. Briques communes : components/menus/cuisine/.
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Animated,
  Platform,
  Linking,
  PanResponder,
  I18nManager,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../ui/IoniconsSens';
import { scaleIngredients, normalizeLang } from '../../lib/menus';
import { appliquerSubstitutions } from '../../lib/menus/substitutions';
import { nomAvecQualite, qualiteDe } from '../../lib/menus/qualites';
import { TAILLES, RAYON } from './theme';
import { MARCHE } from '../ui/marche';
import { useMenus } from './MenusContext';
import useT from './useT';
import useRecipeSteps, { StepsPending } from './useRecipeSteps';
import { IngredientThumb } from './RecipeVisual';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import { lierUnites, lierQuantite } from '../../lib/menus/espacesInsecables';
import KitchenMode from './KitchenMode';
import { clesDesEtapes, texteRemplacements } from './cuisine/remplacements';
import {
  feedback,
  keepScreenOn,
  askCookPermission,
  scheduleCookAlarms,
  cancelCookAlarms,
} from '../../services/cookAlerts';
import { creerStyles } from '../ui/apparence';
import { jouerSon } from '../../lib/natif/sons';
import { useSonsMinuteurs, sonLancement, ambianceDe } from '../../lib/natif/sonsMinuteur';
import TexteEquilibre from '../ui/TexteEquilibre';
import MinuteursLibres, { oublierMinuteursLibres } from './MinuteursLibres';
import useLectureVoix from './useLectureVoix';
import BoutonLectureVoix from './BoutonLectureVoix';
import { plusUneMinute, clesCuisson, CUISSON_LOT } from '../../lib/menus/minuteurs';
import useCuisineFinie from './useCuisineFinie';
import { repasCuisineFinie } from '../../lib/menus/menusElan';
import { dateDe } from '../../lib/menus/suivi';
import {
  lignesDeCles,
  remplacementsParEtape,
  aPrevoir,
  sensGlisse,
  gesteHorizontal,
  dureeRecette,
} from '../../lib/menus/cuisineVue';
import {
  PleinEcran,
  Entete,
  Bouton,
  BoutonIcone,
  Pilule,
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
  ORANGE,
} from './cuisine/ui';
import Prep from './cuisine/Prep';
import Fin from './cuisine/Fin';

// minuteurs et étape reprise : gardés si l'app est tuée, 12 h au plus
const LOT_MAX_MS = 12 * 3600 * 1000;
// pas à pas d'une recette : étape en cours gardée par recette (reprise après fermeture, 12 h au plus)
const PAS_KEY = 'menus.pasAPas';
const pasKeyOf = (id) => `${PAS_KEY}.${id}`;
const lotSig = (steps) => {
  const str = steps.join('|');
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return `${steps.length}:${h}`;
};

const fmt = (sec) => {
  const x = Math.max(0, sec);
  const mm = Math.floor(x / 60);
  const ss = x % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
};

// guided (cuisine en lot) : { steps:[{ text, title, timerSec }], startIdx, onAdvance(i), onFinish() }.
// pasAPas : une recette, étape par étape (« Le faire moi-même »).
export default function CookMode({ id, persons, onClose, guided, pasAPas, mealKey }) {
  if (!guided && !pasAPas)
    return <KitchenMode id={id} persons={persons} onClose={onClose} mealKey={mealKey} />;
  return <StepCook id={id} persons={persons} onClose={onClose} guided={guided} mealKey={mealKey} />;
}

function StepCook({ id, persons, onClose, guided, mealKey }) {
  const t = useT();
  const bas = useBas();
  const { recipeById, texts, ingredients, lang, markCooked, plan: planSemaine, substitutions, qualites } = useMenus();
  const noterMange = useCuisineFinie(id, mealKey);
  const { cle, groupe, cleLibres } = clesCuisson(!!guided, id);
  const recipe = recipeById.get(id);
  const seq = guided ? guided.steps : null;
  const stepsSt = useRecipeSteps(!seq && recipe ? id : null, texts);
  const steps = useMemo(() => (seq ? seq.map((x) => x.text) : stepsSt.steps), [seq, stepsSt.steps]);
  const [idx, setIdx] = useState(() => (guided ? Number(guided.startIdx) || 0 : 0));
  // minuteurs : { [étape]: { total, left, endAt } } ; endAt = fin prévue quand il tourne
  const [timers, setTimers] = useState({});
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  // pas à pas d'une recette : étape reprise (null = rien à reprendre)
  const [repris, setRepris] = useState(null);
  const [pasPret, setPasPret] = useState(!!guided);
  const asked = useRef(false);
  // fin enregistrée une seule fois (Terminer, puis fermeture ou retour pendant l'enregistrement)
  const enFin = useRef(false);
  // Notifications refusées : les minuteurs ne sonnent pas quand l'app est fermée, on le dit.
  const [sansAlarme, setSansAlarme] = useState(false);
  // écran : préparation (ingrédients à sortir), étapes, fin (photo, partage). La cuisine en lot va droit aux étapes.
  const [phase, setPhase] = useState(guided ? 'pas' : 'prep');
  const [feuille, setFeuille] = useState(null); // 'ing' | 'etapes' | 'quitter' | null
  const sig = useMemo(() => lotSig(steps), [steps]);

  useEffect(() => {
    keepScreenOn(true);
    return () => keepScreenOn(false);
  }, []);

  // pas à pas : reprise de l'étape en cours après fermeture de l'écran ou de l'application
  useEffect(() => {
    if (guided || !id) return undefined;
    let vivant = true;
    (async () => {
      try {
        const v = JSON.parse((await AsyncStorage.getItem(pasKeyOf(id))) || 'null');
        if (vivant && v && Number(v.idx) > 0 && Date.now() - Number(v.at) < LOT_MAX_MS) {
          setIdx(Number(v.idx));
          setRepris(Number(v.idx));
          // reprise : droit à l'étape en cours, sans repasser par la préparation
          setPhase('pas');
        }
      } catch {}
      if (vivant) setPasPret(true);
    })();
    return () => {
      vivant = false;
    };
  }, [guided, id]);
  useEffect(() => {
    if (guided || !id || !pasPret) return;
    try {
      if (idx > 0)
        AsyncStorage.setItem(pasKeyOf(id), JSON.stringify({ idx, at: Date.now() })).catch(() => {});
      else AsyncStorage.removeItem(pasKeyOf(id)).catch(() => {});
    } catch {}
  }, [guided, id, idx, pasPret]);

  // transition d'une étape à l'autre : glisse dans le sens du geste et apparaît
  const glisse = useRef(new Animated.Value(0)).current;
  const sens = useRef(1);
  const aller = useCallback(
    (to) => {
      sens.current = to >= idx ? 1 : -1;
      if (to !== idx) toucher('page');
      // passage à l'étape suivante : swoosh discret (rien en revenant en arrière)
      if (to > idx) jouerSon('swoosh');
      setIdx(to);
    },
    [idx]
  );
  useEffect(() => {
    glisse.setValue(1);
    Animated.timing(glisse, {
      toValue: 0,
      duration: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [idx, glisse]);

  // reprise des minuteurs après fermeture de l'écran ou de l'application
  useEffect(() => {
    // étapes pas encore arrivées (recette du monde) : rien à comparer, rien à effacer
    if (!steps.length) return undefined;
    let vivant = true;
    (async () => {
      try {
        let raw = await AsyncStorage.getItem(cle);
        // pas à pas lancé avant la mise à jour : ses minuteurs étaient sous les clés de la cuisine en lot
        if (!raw && !guided) {
          const ancien = await AsyncStorage.getItem(CUISSON_LOT.cle);
          if (ancien && JSON.parse(ancien).sig === sig) {
            raw = ancien;
            await AsyncStorage.setItem(cle, ancien);
            await AsyncStorage.removeItem(CUISSON_LOT.cle);
            cancelCookAlarms(CUISSON_LOT.groupe);
          }
        }
        const v = raw ? JSON.parse(raw) : null;
        if (v && v.sig === sig && Date.now() - v.at < LOT_MAX_MS && v.timers && vivant) {
          // fini pendant l'absence : l'alarme a déjà sonné, il reste affiché à zéro
          const back = {};
          for (const [k, x] of Object.entries(v.timers))
            back[k] = x.endAt && x.endAt <= Date.now() ? { ...x, endAt: null, left: 0 } : x;
          setTimers(back);
        }
      } catch {}
      if (vivant) setLoaded(true);
    })();
    return () => {
      vivant = false;
    };
  }, [sig, cle]);

  // sauvegarde et alarmes à chaque changement de minuteur (lancé, en pause, remis, terminé)
  useEffect(() => {
    if (!loaded || !steps.length) return;
    const list = [];
    for (const [k, v] of Object.entries(timers)) {
      if (!v.endAt) continue;
      list.push({
        id: `etape-${k}`,
        inSec: (v.endAt - Date.now()) / 1000,
        title: t('cook.timerDone'),
        body: steps[Number(k)] || '',
      });
    }
    scheduleCookAlarms(list, t('cook.k.channel'), groupe);
    try {
      if (Object.keys(timers).length)
        AsyncStorage.setItem(cle, JSON.stringify({ sig, at: Date.now(), timers })).catch(
          () => {}
        );
      else AsyncStorage.removeItem(cle).catch(() => {});
    } catch {}
  }, [timers, loaded, sig, steps, t, cle, groupe]);

  const running = Object.values(timers).some((x) => x.endAt);
  // tic-tac des minuteurs qui tournent, écran ouvert (lib/natif/sonsMinuteur.js)
  useSonsMinuteurs(
    'cuisine-pas-a-pas',
    Object.entries(timers)
      .filter(([, v]) => v.endAt)
      .map(([k, v]) => ({ cle: k, finA: v.endAt }))
  );
  // un minuteur d'étape tourne encore (repris) : la préparation est déjà passée
  useEffect(() => {
    if (running && phase === 'prep') setPhase('pas');
  }, [running, phase]);
  useEffect(() => {
    if (!running) return undefined;
    const h = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(h);
  }, [running]);

  // Un minuteur arrivé à zéro s'arrête et sonne.
  useEffect(() => {
    if (!running) return;
    if (Object.values(timers).some((v) => v.endAt && v.endAt <= now)) {
      feedback('timer');
      toucher('timer');
    }
    setTimers((cur) => {
      let ch = false;
      const next = { ...cur };
      for (const [k, v] of Object.entries(cur)) {
        if (v.endAt && v.endAt <= now) {
          next[k] = { ...v, endAt: null, left: 0 };
          ch = true;
        }
      }
      return ch ? next : cur;
    });
  }, [now, running, timers]);

  const timerOf = useCallback(
    (i) => {
      const secs = seq
        ? seq[i] && Number(seq[i].timerSec)
        : recipe &&
          Number(
            (recipe.stepTimers && recipe.stepTimers[String(i)]) ||
              (recipe.stepDurations && recipe.stepDurations[String(i)])
          );
      if (!secs || !(secs > 0)) return null;
      const cur = timers[i] || { total: secs, left: secs, endAt: null };
      const left = cur.endAt ? Math.max(0, Math.ceil((cur.endAt - now) / 1000)) : cur.left;
      return { ...cur, total: secs, left };
    },
    [seq, recipe, timers, now]
  );

  const startPause = (i) => {
    const cur = timerOf(i);
    if (!cur) return;
    toucher(cur.endAt ? 'pause' : 'go');
    // lancement : remontage, puis l'ambiance de la cuisson (bulles, poêle) quelques secondes ; mise en pause :
    // son « pause » ; reprise : aucun son
    if (cur.endAt) jouerSon('pause');
    else
      sonLancement(
        ambianceDe({ kind: recipe && recipe.stepKinds && recipe.stepKinds[String(i)] }, steps[i])
      );
    setNow(Date.now());
    if (!cur.endAt && !asked.current) {
      asked.current = true;
      // permission accordée : les alarmes sont reprogrammées
      askCookPermission()
        .then((ok) => {
          if (ok === false) setSansAlarme(true);
          setTimers((all) => ({ ...all }));
        })
        .catch(() => {});
    }
    setTimers((all) => {
      if (cur.endAt) return { ...all, [i]: { total: cur.total, left: cur.left, endAt: null } };
      const left = cur.left > 0 ? cur.left : cur.total;
      return { ...all, [i]: { total: cur.total, left, endAt: Date.now() + left * 1000 } };
    });
  };
  // « +1 min » sur le minuteur d'une étape (en marche, en pause ou fini) : l'alarme suit
  const plusOne = (i) => {
    const cur = timerOf(i);
    if (!cur) return;
    const at = Date.now();
    toucher('ok');
    setNow(at);
    setTimers((all) => ({ ...all, [i]: plusUneMinute(cur, at) }));
  };
  const reset = (i) => {
    const cur = timerOf(i);
    if (!cur) return;
    toucher('undo');
    // minuteur remis à zéro : son d'annulation
    jouerSon('cancel');
    setTimers((all) => ({ ...all, [i]: { total: cur.total, left: cur.total, endAt: null } }));
  };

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
  const labels = useMemo(
    () => ({
      g: t('units.g'),
      kg: t('units.kg'),
      ml: t('units.ml'),
      l: t('units.l'),
      u: t('units.u'),
      cs: t('units.cs'),
      cc: t('units.cc'),
    }),
    [t]
  );

  // une ligne d'ingrédient : quantité (unité traduite) et nom (au pluriel au-delà d'une pièce, comme la fiche)
  const ligneVue = useCallback(
    (l) => {
      const u = labels[l.displayUnit] !== undefined ? labels[l.displayUnit] : l.displayUnit;
      const pl = l.plural ? t(`recipe.plural.${l.key}`, { defaultValue: '' }) : '';
      const nom = nomAvecQualite(
        pl && !pl.includes('recipe.plural.') ? pl : texts.ingredientName(l.key),
        qualiteDe(qualites, id, l.key),
        t
      );
      const qte = lierQuantite(
        l.toTaste ? t('recipe.toTaste') : l.amount ? (u ? `${l.amount} ${u}` : String(l.amount)) : ''
      );
      return { key: l.key, nom, qte };
    },
    [labels, t, texts, qualites, id]
  );
  const toutes = useMemo(() => lines.map(ligneVue), [lines, ligneVue]);
  // ingrédients cités par chaque étape (plan du mode optimisé, sur le texte français quand il existe)
  const clesEtapes = useMemo(
    () => (seq ? {} : clesDesEtapes(recipe, steps, lang)),
    [seq, recipe, steps, lang]
  );
  // ingrédient remplacé : rappelé sous l'étape qui cite encore l'ancien (cuisine en lot : préparé par BatchScreen)
  const rappels = useMemo(() => {
    if (seq) return seq.map((x) => x.rappel || '');
    const r = remplacementsParEtape(lines, steps, clesEtapes, texts.ingredientName);
    return steps.map((_, i) => texteRemplacements(r[i], t, texts.ingredientName));
  }, [seq, lines, steps, clesEtapes, texts, t]);

  // glisser une étape (suivante / précédente), dans le sens de lecture ; l'étape suit le doigt
  const glisseDoigt = useRef(new Animated.Value(0)).current;
  const gestes = useRef({});
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => gesteHorizontal(g.dx, g.dy),
        onPanResponderMove: (_, g) => glisseDoigt.setValue(g.dx * 0.5),
        onPanResponderRelease: (_, g) => {
          const sensG = sensGlisse(g.dx, g.vx, I18nManager.isRTL);
          const f = gestes.current;
          if (sensG === 1 && f.peutSuivant && f.suivant) f.suivant();
          else if (sensG === -1 && f.peutPrecedent && f.precedent) f.precedent();
          Animated.spring(glisseDoigt, {
            toValue: 0,
            friction: 7,
            useNativeDriver: Platform.OS !== 'web',
          }).start();
        },
        onPanResponderTerminate: () =>
          Animated.spring(glisseDoigt, {
            toValue: 0,
            friction: 7,
            useNativeDriver: Platform.OS !== 'web',
          }).start(),
      }),
    [glisseDoigt]
  );

  // Lecture à voix haute : l'étape affichée, relue à chaque changement d'étape tant qu'elle est active.
  const iVoix = Math.min(idx, steps.length - 1);
  const voix = useLectureVoix(
    steps.length ? [steps[iVoix], rappels[iVoix]].filter(Boolean).join('\n') : '',
    lang
  );

  if (!pasPret)
    return (
      <PleinEcran onRetour={onClose}>
        <View style={s.root} />
      </PleinEcran>
    );
  if ((!recipe && !seq) || steps.length === 0) {
    const pending = !seq && recipe && stepsSt.status !== 'ready';
    return (
      <PleinEcran onRetour={onClose}>
        <View style={[s.root, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
          {pending ? (
            <StepsPending
              status={stepsSt.status}
              retry={stepsSt.retry}
              t={t}
              style={{ alignSelf: 'stretch' }}
            />
          ) : (
            <TexteEquilibre style={s.stepTxt}>{t('cook.none')}</TexteEquilibre>
          )}
          <View style={{ height: 16 }} />
          <Bouton label={t('common.close')} onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </View>
      </PleinEcran>
    );
  }

  const cur = Math.min(idx, steps.length - 1);
  const last = cur === steps.length - 1;
  const tm = timerOf(cur);
  const others = Object.keys(timers)
    .map((k) => Number(k))
    .filter((k) => k !== cur && timers[k].endAt);

  const finish = async () => {
    if (enFin.current) return;
    enFin.current = true;
    cancelCookAlarms(groupe);
    AsyncStorage.removeItem(cle).catch(() => {});
    if (!guided && id) AsyncStorage.removeItem(pasKeyOf(id)).catch(() => {});
    oublierMinuteursLibres(cleLibres, groupe);
    // Un échec d'enregistrement ne doit pas laisser l'écran bloqué ouvert.
    try {
      if (guided) {
        await guided.onAdvance(cur);
        await guided.onFinish();
      } else {
        await markCooked(id);
        await noterMange();
      }
    } catch {
      // ignorée : l'écran se ferme quand même
    } finally {
      onClose();
    }
  };
  const next = () => {
    if (guided) guided.onAdvance(cur);
    setRepris(null);
    aller(cur + 1);
  };
  const prev = () => {
    setRepris(null);
    aller(cur - 1);
  };
  // dernière étape : une recette passe par l'écran de fin (photo, partage) ; la cuisine en lot se termine
  const terminer = () => {
    if (guided) finish();
    else {
      // son et vibration de réussite joués par l'écran de fin (bravo, ou médaille au cap de repas)
      setPhase('fin');
    }
  };
  gestes.current = { suivant: next, precedent: prev, peutSuivant: !last, peutPrecedent: cur > 0 };
  // Fermer en pleine recette : confirmation (rien n'est perdu, les minuteurs continuent)
  const demanderQuitter = () => {
    if (phase === 'pas' && (cur > 0 || Object.keys(timers).length)) setFeuille('quitter');
    else onClose();
  };
  const onRetour = () => {
    if (feuille) setFeuille(null);
    else demanderQuitter();
  };

  const titre = seq ? seq[cur].title : texts.recipeTitle(id);
  const ajout = !guided && !!mealKey && !!repasCuisineFinie(planSemaine, mealKey, id, dateDe());

  if (phase === 'prep')
    return (
      <PleinEcran onRetour={onClose}>
        <Prep
          t={t}
          recipe={recipe}
          titre={titre}
          personnes={persons}
          dureeMin={dureeRecette(recipe)}
          nEtapes={steps.length}
          lignes={toutes}
          prevoir={aPrevoir(recipe)}
          onFermer={onClose}
          onCommencer={() => {
            toucher('go');
            // départ de la recette
            jouerSon('go');
            setPhase('pas');
          }}
        />
      </PleinEcran>
    );

  // fermer l'écran de fin (croix, retour Android) enregistre la fin comme Terminer : plat cuisiné,
  // repas coché « Mangé », reprise et minuteurs effacés (comme le bouton de la dernière étape avant)
  if (phase === 'fin')
    return (
      <PleinEcran onRetour={finish}>
        <Fin
          t={t}
          recipe={recipe}
          recipeId={id}
          titre={titre}
          ajout={ajout}
          plan={planSemaine}
          mealKey={mealKey}
          onTerminer={finish}
          onFermer={finish}
        />
      </PleinEcran>
    );

  const lignesEtape = lignesDeCles(clesEtapes[cur], lines).map(ligneVue);
  const texte = lierUnites(isolerUnitesLatines(steps[cur], lang));
  const long = String(texte || '').length > 160;
  const fini = tm && tm.left === 0 && !tm.endAt;
  const sensEntree = sens.current * (I18nManager.isRTL ? -1 : 1);

  return (
    <PleinEcran onRetour={onRetour}>
      <View style={s.root}>
        <Entete
          titre={titre}
          sousTitre={t('cook.stepOf', { n: cur + 1, total: steps.length })}
          onFermer={demanderQuitter}
          labelFermer={t('cook.quit')}
          progression={(cur + 1) / steps.length}
          actions={
            <>
              <BoutonIcone
                icone="reorder-three-outline"
                onPress={() => setFeuille('etapes')}
                label={t('cook.v2.allSteps')}
              />
              {seq ? null : (
                <BoutonIcone
                  icone="basket-outline"
                  onPress={() => setFeuille('ing')}
                  label={t('recipe.ingredients')}
                />
              )}
            </>
          }
        />

        {others.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.running}
            style={s.runningBox}
          >
            {others.map((k) => (
              <View key={k} style={s.runGroupe}>
                <Pilule
                  icone="timer-outline"
                  label={`${t('cook.stepShort', { n: k + 1 })} · ${fmt(timerOf(k).left)}`}
                  onPress={() => aller(k)}
                />
                <Pilule
                  label={t('recettesPlus.timer.plusOne')}
                  a11y={t('recettesPlus.timer.plusOneA11y')}
                  onPress={() => plusOne(k)}
                  style={{ marginStart: 6 }}
                />
              </View>
            ))}
          </ScrollView>
        ) : null}

        {sansAlarme ? (
          <Bandeau
            icone="notifications-off-outline"
            couleur={ORANGE}
            texte={t('cook.alarmOff')}
            lien={Platform.OS !== 'web' ? t('cook.alarmSettings') : null}
            onLien={() => Linking.openSettings().catch(() => {})}
          />
        ) : null}

        {repris !== null && repris === cur ? (
          <Bandeau
            icone="play-skip-forward-outline"
            texte={t('cook.pasAPas.repris', { n: cur + 1 })}
            lien={t('cook.k.restart')}
            onLien={() => {
              setRepris(null);
              aller(0);
            }}
          />
        ) : null}

        <View style={{ flex: 1 }} {...pan.panHandlers}>
          <Animated.View
            style={{
              flex: 1,
              opacity: glisse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
              transform: [
                {
                  translateX: Animated.add(
                    glisseDoigt,
                    glisse.interpolate({ inputRange: [0, 1], outputRange: [0, 40 * sensEntree] })
                  ),
                },
              ],
            }}
          >
            <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
              <View style={s.etapeHaut}>
                <View style={s.pastille}>
                  <Text style={s.pastilleTxt}>{cur + 1}</Text>
                </View>
                <BoutonLectureVoix voix={voix} style={{ marginStart: 12 }} />
              </View>
              <TexteEquilibre style={[s.stepTxt, long && s.stepTxtLong]}>{texte}</TexteEquilibre>
              <RappelRemplacement texte={rappels[cur]} style={{ marginTop: 16 }} />
              <IngredientsEtape lignes={lignesEtape} style={{ marginTop: 20 }} />
              {tm ? (
                <View style={[s.timer, fini && s.timerFini]}>
                  <Text style={[s.timerLabel, fini && { color: MARCHE.accent }]} numberOfLines={1}>
                    {fini ? t('cook.timerDone') : t('cook.timer')}
                  </Text>
                  <Text
                    style={[
                      s.timerVal,
                      tm.endAt ? null : !fini && tm.left < tm.total ? { color: SECOND } : null,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    accessibilityLiveRegion={fini ? 'assertive' : 'none'}
                  >
                    {fmt(tm.left)}
                  </Text>
                  <Progression
                    valeur={1 - tm.left / tm.total}
                    style={{ alignSelf: 'stretch', marginTop: 12 }}
                  />
                  <View style={s.timerBtns}>
                    <Bouton
                      style={{ flex: 1 }}
                      icone={tm.endAt ? 'pause' : 'play'}
                      label={
                        tm.endAt
                          ? t('cook.pause')
                          : tm.left > 0 && tm.left < tm.total
                            ? t('cook.resume')
                            : t('cook.start')
                      }
                      onPress={() => startPause(cur)}
                    />
                    {tm.endAt || tm.left < tm.total ? (
                      <Pilule
                        label={t('recettesPlus.timer.plusOne')}
                        a11y={t('recettesPlus.timer.plusOneA11y')}
                        onPress={() => plusOne(cur)}
                        style={s.timerPil}
                      />
                    ) : null}
                    {tm.left < tm.total ? (
                      <Pilule
                        icone="refresh"
                        a11y={t('cook.reset')}
                        onPress={() => reset(cur)}
                        style={s.timerPil}
                      />
                    ) : null}
                  </View>
                  {tm.endAt && !last ? (
                    <Text style={s.timerAide} numberOfLines={2}>
                      {t('cook.v2.timerKeepsRunning')}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View style={{ marginTop: 24 }}>
                <MinuteursLibres storageKey={cleLibres} group={groupe} />
              </View>
            </ScrollView>
          </Animated.View>
        </View>

        <View style={[s.nav, { paddingBottom: bas }]}>
          <Bouton
            grand
            contour
            icone="chevron-back"
            a11y={t('cook.prev')}
            disabled={cur === 0}
            onPress={prev}
            style={{ marginEnd: 12 }}
          />
          {last ? (
            <Bouton
              grand
              style={{ flex: 1 }}
              icone="checkmark-circle"
              label={guided ? t('cook.done') : t('cook.v2.finish')}
              onPress={terminer}
            />
          ) : (
            <Bouton
              grand
              style={{ flex: 1 }}
              icone="chevron-forward"
              label={t('cook.next')}
              onPress={next}
            />
          )}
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
          {steps.map((x, i) => (
            <TouchableOpacity
              key={i}
              style={[s.etRang, i === cur && s.etRangOn]}
              onPress={() => {
                setFeuille(null);
                setRepris(null);
                aller(i);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: i === cur }}
            >
              <View style={[s.etNum, i < cur && s.etNumFait, i === cur && s.etNumOn]}>
                {i < cur ? (
                  <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} />
                ) : (
                  <Text style={[s.etNumTxt, i === cur && { color: MARCHE.surAccent }]}>
                    {i + 1}
                  </Text>
                )}
              </View>
              <Text style={[s.etTxt, i < cur && { color: SECOND }]} numberOfLines={2}>
                {lierUnites(
                  isolerUnitesLatines(seq && seq[i].title ? `${seq[i].title} · ${x}` : x, lang)
                )}
              </Text>
              {timers[i] && timers[i].endAt ? (
                <Text style={s.etTemps}>{fmt(timerOf(i).left)}</Text>
              ) : null}
            </TouchableOpacity>
          ))}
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

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: MARCHE.nuit },
  runningBox: { flexGrow: 0 },
  running: { paddingHorizontal: TAILLES.marge, paddingTop: 4, paddingBottom: 4 },
  runGroupe: { flexDirection: 'row', marginEnd: 12 },
  body: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 16,
    paddingBottom: 24,
  },
  etapeHaut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  pastille: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleTxt: {
    fontSize: 18,
    fontWeight: '800',
    color: MARCHE.surAccent,
    fontVariant: ['tabular-nums'],
  },
  stepTxt: { fontSize: 26, lineHeight: 36, fontWeight: '700', color: CREME, textAlign: 'center' },
  stepTxtLong: { fontSize: 21, lineHeight: 30 },
  timer: {
    marginTop: 24,
    alignItems: 'center',
    backgroundColor: CARTE,
    borderRadius: RAYON.carte,
    padding: 16,
    borderWidth: 1,
    borderColor: CARTE,
  },
  timerFini: { borderColor: MARCHE.accent },
  timerLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: SECOND,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  timerVal: {
    fontSize: 56,
    fontWeight: '700',
    color: CREME,
    textAlign: 'center',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  timerBtns: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginTop: 14 },
  timerPil: { marginStart: 8, height: TAILLES.bouton },
  timerAide: { fontSize: 13, color: SECOND, textAlign: 'center', marginTop: 10 },
  nav: {
    flexDirection: 'row',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: AVENIR,
    backgroundColor: MARCHE.nuit,
  },
  feuilleSous: { fontSize: 14, color: SECOND, marginBottom: 8, textAlign: 'left' },
  ingRang: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 4 },
  ingTxt: { flex: 1, fontSize: 16, color: CREME, textAlign: 'left' },
  ingQte: { fontWeight: '700', color: MARCHE.accent },
  etRang: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: RAYON.bouton,
  },
  etRangOn: { backgroundColor: CARTE_HAUTE },
  etNum: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CONTOUR,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 12,
  },
  etNumFait: { backgroundColor: AVENIR, borderColor: AVENIR },
  etNumOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  etNumTxt: { fontSize: 14, fontWeight: '700', color: CREME, fontVariant: ['tabular-nums'] },
  etTxt: { flex: 1, fontSize: 15, color: CREME, textAlign: 'left' },
  etTemps: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCHE.accent,
    marginStart: 8,
    fontVariant: ['tabular-nums'],
  },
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
