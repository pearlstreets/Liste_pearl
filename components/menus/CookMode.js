// Mode cuisine. Une recette : mode optimisé (KitchenMode, maquette v15). Cuisine en lot (guided) et
// « Le faire moi-même » d'un pain, d'un gâteau ou d'une viennoiserie (pasAPas) : une étape à la fois, en
// grand et centrée, minuteurs, grands boutons Précédent / Suivant toujours au même endroit en bas
// (au pouce), écran gardé allumé, étape et minuteurs repris si l'on quitte.
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Animated, Platform, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { scaleIngredients, normalizeLang } from '../../lib/menus';
import { SERIF, TAILLES, RAYON, TYPO } from './theme';
import { MARCHE } from '../ui/marche';
import { useMenus } from './MenusContext';
import useT from './useT';
import useRecipeSteps, { StepsPending } from './useRecipeSteps';
import { IngredientThumb } from './RecipeVisual';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import KitchenMode from './KitchenMode';
import {
  feedback,
  keepScreenOn,
  askCookPermission,
  scheduleCookAlarms,
  cancelCookAlarms,
} from '../../services/cookAlerts';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import MinuteursLibres, { oublierMinuteursLibres } from './MinuteursLibres';
import useLectureVoix from './useLectureVoix';
import BoutonLectureVoix from './BoutonLectureVoix';
import { plusUneMinute } from '../../lib/menus/minuteurs';
import useCuisineFinie from './useCuisineFinie';

// minuteurs de la cuisine en lot : alarmes à part de celles des recettes, fins gardées si l'app est tuée
const LOT_GROUP = 'lot';
const LOT_KEY = 'menus.cuisineLotMinuteurs';
const LOT_MAX_MS = 12 * 3600 * 1000;
// minuteurs libres (« + Minuteur ») de la cuisine en lot
const LOT_LIBRES_KEY = 'menus.cuisineLotMinuteursLibres';
// pas à pas d'une recette : étape en cours gardée par recette (reprise après fermeture, 12 h au plus)
const PAS_KEY = 'menus.pasAPas';
const pasKeyOf = (id) => `${PAS_KEY}.${id}`;
const lotSig = (steps) => {
  const str = steps.join('|');
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return `${steps.length}:${h}`;
};

// Mode cuisine en style Marché : fond sombre dans les deux modes, textes clairs, accent vert fluo.
const CREME = '#F5F6F0';
const SECOND = '#A9AEA4';
const AVENIR = '#34373C';
const CONTOUR = '#42464C';
const CARTE = '#1E2024';

// Bouton du mode cuisine : plein (fond blanc, texte noir) ou contour fin (texte crème), même hauteur.
function CookButton({ label, icon, onPress, disabled, outline, style, big }) {
  const color = outline ? CREME : MARCHE.surAccent;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[
        s.btn,
        big && s.btnBig,
        outline ? s.btnOutline : s.btnFull,
        disabled && { opacity: 0.45 },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={big ? 22 : 18} color={color} style={{ marginRight: 8 }} /> : null}
      <Text
        style={[s.btnTxt, big && s.btnTxtBig, { color }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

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
  const { recipeById, texts, ingredients, lang, markCooked } = useMenus();
  const noterMange = useCuisineFinie(id, mealKey);
  const recipe = recipeById.get(id);
  const seq = guided ? guided.steps : null;
  const stepsSt = useRecipeSteps(!seq && recipe ? id : null, texts);
  const steps = useMemo(() => (seq ? seq.map((x) => x.text) : stepsSt.steps), [seq, stepsSt.steps]);
  const [idx, setIdx] = useState(() => (guided ? Number(guided.startIdx) || 0 : 0));
  const [showIng, setShowIng] = useState(false);
  // minuteurs : { [étape]: { total, left, endAt } } ; endAt = fin prévue quand il tourne
  const [timers, setTimers] = useState({});
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  // pas à pas d'une recette : étape reprise (null = rien à reprendre)
  const [repris, setRepris] = useState(null);
  const [pasPret, setPasPret] = useState(!!guided);
  const asked = useRef(false);
  // Notifications refusées : les minuteurs ne sonnent pas quand l'app est fermée, on le dit.
  const [sansAlarme, setSansAlarme] = useState(false);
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
    let vivant = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(LOT_KEY);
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
  }, [sig]);

  // sauvegarde et alarmes à chaque changement de minuteur (lancé, en pause, remis, terminé)
  useEffect(() => {
    if (!loaded) return;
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
    scheduleCookAlarms(list, t('cook.k.channel'), LOT_GROUP);
    try {
      if (Object.keys(timers).length)
        AsyncStorage.setItem(LOT_KEY, JSON.stringify({ sig, at: Date.now(), timers })).catch(
          () => {}
        );
      else AsyncStorage.removeItem(LOT_KEY).catch(() => {});
    } catch {}
  }, [timers, loaded, sig, steps, t]);

  const running = Object.values(timers).some((x) => x.endAt);
  useEffect(() => {
    if (!running) return undefined;
    const h = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(h);
  }, [running]);

  // Un minuteur arrivé à zéro s'arrête et sonne.
  useEffect(() => {
    if (!running) return;
    if (Object.values(timers).some((v) => v.endAt && v.endAt <= now)) feedback('timer');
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
    setNow(at);
    setTimers((all) => ({ ...all, [i]: plusUneMinute(cur, at) }));
  };
  const reset = (i) => {
    const cur = timerOf(i);
    if (cur)
      setTimers((all) => ({ ...all, [i]: { total: cur.total, left: cur.total, endAt: null } }));
  };

  const lines = useMemo(
    () =>
      recipe ? scaleIngredients(recipe, persons, { lang: normalizeLang(lang), ingredients }) : [],
    [recipe, persons, lang, ingredients]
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

  // Lecture à voix haute : l'étape affichée, relue à chaque changement d'étape tant qu'elle est active.
  const voix = useLectureVoix(steps.length ? steps[Math.min(idx, steps.length - 1)] : '', lang);

  if (!pasPret) return <View style={s.root} />;
  if ((!recipe && !seq) || steps.length === 0) {
    const pending = !seq && recipe && stepsSt.status !== 'ready';
    return (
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
        <CookButton label={t('common.close')} onPress={onClose} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  const cur = Math.min(idx, steps.length - 1);
  const last = cur === steps.length - 1;
  const tm = timerOf(cur);
  const others = Object.keys(timers)
    .map((k) => Number(k))
    .filter((k) => k !== cur && timers[k].endAt);

  const finish = async () => {
    cancelCookAlarms(LOT_GROUP);
    AsyncStorage.removeItem(LOT_KEY).catch(() => {});
    if (!guided && id) AsyncStorage.removeItem(pasKeyOf(id)).catch(() => {});
    oublierMinuteursLibres(LOT_LIBRES_KEY, LOT_GROUP);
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

  return (
    <View style={s.root}>
      <View style={s.top}>
        <TouchableOpacity
          onPress={onClose}
          style={s.x}
          accessibilityLabel={t('cook.quit')}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="close" size={26} color={CREME} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.counter} accessibilityLiveRegion="polite">
            {t('cook.stepOf', { n: cur + 1, total: steps.length })}
          </Text>
          <Text style={s.name} numberOfLines={1}>
            {seq ? seq[cur].title : texts.recipeTitle(id)}
          </Text>
        </View>
        {seq ? (
          <View style={s.x} />
        ) : (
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
        )}
      </View>
      <View style={s.progress}>
        {steps.map((_, i) => (
          <View
            key={i}
            style={[
              s.seg,
              i > 0 && { marginLeft: 4 },
              { backgroundColor: i <= cur ? MARCHE.accent : AVENIR },
            ]}
          />
        ))}
      </View>

      {others.length ? (
        <View style={s.running}>
          {others.map((k) => (
            <React.Fragment key={k}>
              <TouchableOpacity onPress={() => aller(k)} style={s.runPill}>
                <Ionicons name="timer-outline" size={16} color={MARCHE.accent} />
                <Text style={s.runTxt} numberOfLines={1}>
                  {t('cook.stepShort', { n: k + 1 })} {fmt(timerOf(k).left)}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => plusOne(k)}
                style={s.runPill}
                accessibilityRole="button"
                accessibilityLabel={t('recettesPlus.timer.plusOneA11y')}
              >
                <Text style={[s.runTxt, { marginLeft: 0 }]} numberOfLines={1}>
                  {t('recettesPlus.timer.plusOne')}
                </Text>
              </TouchableOpacity>
            </React.Fragment>
          ))}
        </View>
      ) : null}

      {sansAlarme ? (
        <View style={s.repris} accessibilityLiveRegion="polite">
          <Text style={s.reprisTxt}>{t('cook.alarmOff')}</Text>
          {Platform.OS !== 'web' ? (
            <TouchableOpacity
              onPress={() => Linking.openSettings().catch(() => {})}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
            >
              <Text style={s.reprisLien} numberOfLines={1}>
                {t('cook.alarmSettings')}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {repris !== null && repris === cur ? (
        <View style={s.repris}>
          <Text style={s.reprisTxt} numberOfLines={1}>
            {t('cook.pasAPas.repris', { n: cur + 1 })}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setRepris(null);
              aller(0);
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
          >
            <Text style={s.reprisLien} numberOfLines={1}>
              {t('cook.k.restart')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[s.body, !showIng && s.bodyCentre]}
        showsVerticalScrollIndicator={false}
      >
        <MinuteursLibres storageKey={LOT_LIBRES_KEY} group={LOT_GROUP} />
        {showIng ? (
          <View style={s.ingBox}>
            {lines.map((l, i) => {
              const u = labels[l.displayUnit] !== undefined ? labels[l.displayUnit] : l.displayUnit;
              // nom au pluriel au-dela d'une piece (comme la fiche recette), sinon le nom habituel
              const pl = l.plural ? t(`recipe.plural.${l.key}`, { defaultValue: '' }) : '';
              const nom = pl && !pl.includes('recipe.plural.') ? pl : texts.ingredientName(l.key);
              return (
                <View key={`${l.key}-${i}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <IngredientThumb ingKey={l.key} size={22} style={{ marginRight: 8 }} />
                  <Text style={[s.ingTxt, { flex: 1 }]}>
                    {nom}
                    {l.toTaste
                      ? ` : ${t('recipe.toTaste')}`
                      : l.amount
                        ? ` : ${u ? `${l.amount} ${u}` : l.amount}`
                        : ''}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
        <Animated.View
          style={{
            opacity: glisse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [
              {
                translateX: glisse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 28 * sens.current],
                }),
              },
            ],
          }}
        >
        <BoutonLectureVoix voix={voix} style={{ marginBottom: 20 }} />
        <Text style={s.stepNum}>{cur + 1}</Text>
        <TexteEquilibre style={s.stepTxt}>{isolerUnitesLatines(steps[cur], lang)}</TexteEquilibre>
        {tm ? (
          <View style={s.timer}>
            <View style={[s.ring, tm.left === 0 && !tm.endAt && s.ringDone]}>
              <Text style={s.timerLabel} numberOfLines={2}>
                {tm.left === 0 && !tm.endAt ? t('cook.timerDone') : t('cook.timer')}
              </Text>
              <Text style={s.timerVal} numberOfLines={1} adjustsFontSizeToFit>
                {fmt(tm.left)}
              </Text>
            </View>
            <View style={s.timerBtns}>
              <CookButton
                style={{ flex: 1, marginRight: 12 }}
                icon={tm.endAt ? 'pause' : 'play'}
                label={
                  tm.endAt
                    ? t('cook.pause')
                    : tm.left > 0 && tm.left < tm.total
                      ? t('cook.resume')
                      : t('cook.start')
                }
                onPress={() => startPause(cur)}
              />
              <CookButton
                outline
                style={{ flex: 1 }}
                icon="refresh"
                label={t('cook.reset')}
                onPress={() => reset(cur)}
              />
            </View>
            {tm.endAt || tm.left < tm.total ? (
              <CookButton
                outline
                style={{ alignSelf: 'stretch', marginTop: 12 }}
                icon="add"
                label={t('recettesPlus.timer.plusOne')}
                onPress={() => plusOne(cur)}
              />
            ) : null}
          </View>
        ) : null}
        </Animated.View>
      </ScrollView>

      <View style={s.nav}>
        <CookButton
          big
          outline
          style={{ flex: 1, marginRight: 12 }}
          icon="chevron-back"
          label={t('cook.prev')}
          disabled={cur === 0}
          onPress={prev}
        />
        {last ? (
          <CookButton
            big
            style={{ flex: 1.4 }}
            icon="checkmark-circle"
            label={t('cook.done')}
            onPress={finish}
          />
        ) : (
          <CookButton
            big
            style={{ flex: 1.4 }}
            icon="chevron-forward"
            label={t('cook.next')}
            onPress={next}
          />
        )}
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: MARCHE.nuit },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge - 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  x: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: {
    fontSize: 14,
    fontWeight: '700',
    color: CREME,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  name: { fontSize: 14, fontWeight: '600', color: CREME, marginTop: 3, textAlign: 'center' },
  progress: { flexDirection: 'row', height: 6, marginHorizontal: TAILLES.marge },
  seg: { flex: 1, height: 6, borderRadius: 3 },
  repris: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
  },
  reprisTxt: { fontSize: 14, color: SECOND, marginRight: 12, flexShrink: 1 },
  reprisLien: { fontSize: 14, fontWeight: '700', color: CREME, textDecorationLine: 'underline' },
  running: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
  },
  runPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: TAILLES.boutonPetit,
    backgroundColor: CARTE,
    borderWidth: 1,
    borderColor: CONTOUR,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    marginRight: 8,
    marginBottom: 8,
  },
  runTxt: { ...TYPO.boutonPetit, color: CREME, marginLeft: 8 },
  body: { paddingHorizontal: TAILLES.marge, paddingTop: 16, paddingBottom: 24 },
  // étape seule : centrée dans la hauteur, bien visible
  bodyCentre: { flexGrow: 1, justifyContent: 'center' },
  stepNum: {
    fontSize: 15,
    fontWeight: '700',
    color: SECOND,
    textAlign: 'center',
    marginBottom: 12,
    fontVariant: ['tabular-nums'],
  },
  stepTxt: { fontSize: 26, lineHeight: 38, fontWeight: '700', color: CREME, textAlign: 'center' },
  ingBox: {
    backgroundColor: CARTE,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginBottom: 24,
  },
  ingTxt: { fontSize: 16, color: CREME, fontWeight: '600', lineHeight: 28 },
  timer: { marginTop: 24, alignItems: 'center' },
  ring: {
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 6,
    borderColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  ringDone: { backgroundColor: 'rgba(215, 242, 92, 0.18)' },
  timerLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: SECOND,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  timerVal: {
    fontSize: 48,
    fontWeight: '600',
    color: CREME,
    textAlign: 'center',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  timerBtns: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 24 },
  btn: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFull: { backgroundColor: MARCHE.accent },
  btnOutline: { borderWidth: 1, borderColor: CONTOUR, backgroundColor: 'transparent' },
  btnTxt: { ...TYPO.bouton, textAlign: 'center' },
  // Précédent / Suivant : grands, au pouce (mains mouillées), jamais sous 52.
  btnBig: { height: 56 },
  btnTxtBig: { fontSize: 18 },
  nav: {
    flexDirection: 'row',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: AVENIR,
    backgroundColor: MARCHE.nuit,
  },
}));
