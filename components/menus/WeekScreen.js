// Accueil "Ma semaine" : budget estimé, jours, cartes repas, validation en un geste.
import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  DeviceEventEmitter,
  InteractionManager,
  useWindowDimensions,
  Alert,
  Share,
  Linking,
} from 'react-native';
import { prefillProducts, readMyLists, pendingLines } from '../../lib/menus/listBridge';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '../ui/IoniconsSens';
import {
  mealsByDay,
  formatEur,
  budgetStatus,
  refineCheapest,
  normalizeProfile,
  headsFor,
} from '../../lib/menus';
import { T, SERIF, TAILLES as TAILLES_THEME } from './theme';
import { PrimaryButton, GhostButton, Empty, ErrorBox, RoundIcon, Stepper } from './ui';
import MealCard, { isolerPrix } from './MealCard';
import { SwapSheet, AddedSheet, GuestsSheet, BudgetSheet, BudgetUpdateSheet, askResetAll, guestsText } from './Sheets';
import { useMenus } from './MenusContext';
import useT from './useT';
import { weekTarget, parseISO, dayIndexIn } from '../../lib/menus/weeks';
import { nearbyShops } from '../../lib/menus/pearl';
import { promosReperees } from '../../lib/menus/accueil';
import { usePearlShops, useKnownPlace, openShopFromMenus } from './usePearl';
import { dayTotals, mealSide, needsSide, sideIdOf } from '../../lib/menus/sides';
import { portionTarget, recipePortionScale } from '../../lib/menus/needs';
import { allerA } from '../../app/onglets';
import { acheterIngredients, choisirPourAchat, messageAchat } from '../../lib/menus/acheterIngredients';
import { SettingsBar, SettingsSheet, ComposingScreen } from './Parcours';
import { weekShareText, weekLink } from '../../lib/menus/partage';
import { priceLevel, mainIngredientKeys } from '../../lib/menus/parcours';
import { ETATS, MARCHE, RAYON, TYPO } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { loadMuscu } from '../../lib/menus/storage';
import { heuresDesCreneaux, evenementsSemaine } from '../../lib/menus/calendrierSemaine';
import { calendrierDisponible, ajouterSemaineAuCalendrier } from '../../lib/natif/calendrier';

// Écran d'attente de la composition : affiché au moins ce temps, pour ne pas clignoter.
const WAIT_MIN_MS = 900;
// « Annuler » proposé 8 s après une recomposition ou un repas remplacé.
const UNDO_MS = 8000;

/** Bandeau « Semaine recomposée · Annuler » : en bas de l'écran (au-dessus des onglets), 8 s. */
function UndoToast({ message, actionLabel, onUndo }) {
  return (
    <View style={s.undo} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={s.undoTxt} numberOfLines={2}>
        {message}
      </Text>
      <TouchableOpacity
        onPress={onUndo}
        style={s.undoBtn}
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      >
        <Text style={s.undoBtnTxt} numberOfLines={1}>
          {actionLabel}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// Repli quand le thème est simulé (tests) : les styles se créent au chargement du module.
const TAILLES = TAILLES_THEME || {};

/** Libellé exact de la semaine ("Semaine du 2 novembre"), jamais une formule vague. */
export function weekLabel(weekStart, lang, t) {
  const iso = parseISO(weekStart) ? weekStart : weekTarget().start;
  const date = parseISO(iso);
  let txt = iso;
  try {
    txt = date.toLocaleDateString(lang || undefined, { day: 'numeric', month: 'long' });
  } catch {}
  return t('week.weekOf', { date: txt });
}

// Empreinte des repas d'une semaine (plat, repas libre, convives par case).
const mealsSignature = (p) =>
  (p && Array.isArray(p.meals) ? p.meals : [])
    .filter((x) => x && x.key)
    .map(
      (x) =>
        `${x.key}:${x.recipeId || ''}:${x.free ? 1 : 0}:${Math.round((Number(x.persons) || 0) * 10)}:${typeof x.sideId === 'string' ? x.sideId : ''}`
    )
    .sort()
    .join('|');

/**
 * Semaine modifiee depuis son dernier ajout a la liste ? L'historique ne garde la semaine en cours que lorsqu'elle
 * a ete envoyee a une liste (sendToList) : sans envoi pour cette semaine, rien a signaler.
 */
export function changedSinceLastSend(plan, history) {
  if (!plan || !plan.weekStart || !Array.isArray(history)) return false;
  let sent = null;
  for (const h of history) if (h && h.weekStart === plan.weekStart) sent = h;
  return !!sent && mealsSignature(sent) !== mealsSignature(plan);
}

/** Nombre entier de convives d'un repas pour le foyer actuel (adultes + enfants, enfants a la cantine le midi en semaine). */
export function headcountFor(profile, day, slot) {
  const p = normalizeProfile(profile);
  const adults = Math.max(0, Math.floor(Number(p.adults) || 0));
  const children = Math.max(0, Math.floor(Number(p.children) || 0));
  const cantine = !!p.kidsCantine && slot === 'midi' && day >= 0 && day <= 4;
  return Math.max(1, adults + (cantine ? 0 : children));
}

const DayPill = React.memo(function DayPill({
  d,
  selected,
  count,
  today,
  alert,
  onPress,
  label,
  a11y,
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(d)}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      style={[s.pill, selected && s.pillOn]}
    >
      <Text style={[s.pillTxt, selected && { color: MARCHE.surAccent }]}>{label}</Text>
      <View style={s.pillDots}>
        {(count > 2 ? [0, 1, 2] : [0, 1]).map((i) => (
          <View
            key={i}
            style={[
              s.pillDot,
              i < count && { backgroundColor: selected ? MARCHE.surAccent : T.brand },
              selected && i >= count && { backgroundColor: 'rgba(20,22,10,0.3)' },
            ]}
          />
        ))}
      </View>
      {today && !selected ? <View style={s.today} /> : null}
      {alert ? <View style={s.pillAlert} /> : null}
    </TouchableOpacity>
  );
});

export default function WeekScreen({
  navigation,
  onOpenRecipe,
  onOpenShop,
  onOpenShopRecipes,
  onBack,
  onOpenBatch,
  onOpenExpress,
  onOpenShared,
  onOpenMonth,
}) {
  const t = useT();
  // Petit écran : en-tête et pied resserrés, le premier repas reste visible sans défiler.
  const compact = useWindowDimensions().height < 700;
  const m = useMenus();
  const { plan, busy, genError, texts, recipeById, ingredients, lang } = m;
  const todayIdx = plan ? dayIndexIn(plan.weekStart) : -1;
  const [day, setDay] = useState(Math.max(0, todayIdx));
  const weekKey = plan ? plan.weekStart : null;
  useEffect(() => {
    setDay(Math.max(0, weekKey ? dayIndexIn(weekKey) : -1));
  }, [weekKey]);
  const target0 = weekTarget();
  // Restaurants et traiteurs autour de vous : seulement si un repas libre est prévu et que la ville est déjà connue.
  const hasFree = !!plan && plan.meals.some((x) => x && x.free);
  const restaurants = usePearlShops('food_drink', hasFree);
  const knownPlace = useKnownPlace(hasFree);
  const nearby = useMemo(
    () => (hasFree ? nearbyShops(restaurants, knownPlace) : []),
    [hasFree, restaurants, knownPlace]
  );
  // Produits des boutiques proches retenus pour les ingrédients du menu (même choix que Courses, Par recette) :
  // combien sont à un vrai prix promo.
  const pearlShops = usePearlShops('product_purchase', !!plan);
  const nPromos = useMemo(() => {
    if (!plan || !Array.isArray(pearlShops) || !pearlShops.length) return 0;
    return promosReperees(choisirPourAchat(m.activeLines || [], pearlShops));
  }, [plan, pearlShops, m.activeLines]);
  const { t: tn } = useTranslation();
  const calendrierPossible = calendrierDisponible();
  const [calBusy, setCalBusy] = useState(false);
  const [swapKey, setSwapKey] = useState(null);
  // Plan d'avant une recomposition ou un remplacement : « Annuler » le rétablit tel quel pendant 8 s.
  const [undo, setUndo] = useState(null);
  const swapBase = useRef(null);
  const offerUndo = useCallback(
    (prev, msgKey) => {
      if (prev && Array.isArray(prev.meals)) setUndo({ prev, msg: t(msgKey), at: Date.now() });
    },
    [t]
  );
  useEffect(() => {
    if (!undo) return undefined;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo]);
  const onUndo = useCallback(async () => {
    const prev = undo && undo.prev;
    setUndo(null);
    if (prev) await m.restorePlan(prev);
  }, [undo, m]);
  // Recomposer la même semaine, avec « Annuler ».
  const regenerate = useCallback(async () => {
    const prev = m.plan;
    const next = await m.generate();
    if (next && prev && next.weekStart === prev.weekStart)
      offerUndo(prev, 'recettesPlus.undo.recomposed');
  }, [m, offerUndo]);
  const openSwap = useCallback(
    (key) => {
      swapBase.current = m.plan;
      setSwapKey(key);
    },
    [m.plan]
  );
  // Réglage ouvert depuis la barre (foyer, regime, gouts, equipement) ou les repas de la semaine (repas).
  const [settingsKind, setSettingsKind] = useState(null);
  // Écran d'attente : suit `busy` (composition en cours), gardé WAIT_MIN_MS au minimum.
  const [waiting, setWaiting] = useState(false);
  const waitStart = useRef(0);
  useEffect(() => {
    if (busy) {
      waitStart.current = Date.now();
      setWaiting(true);
      return undefined;
    }
    const left = WAIT_MIN_MS - (Date.now() - waitStart.current);
    if (left <= 0) {
      setWaiting(false);
      return undefined;
    }
    const id = setTimeout(() => setWaiting(false), left);
    return () => clearTimeout(id);
  }, [busy]);
  const [guestsKey, setGuestsKey] = useState(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  // Budget changé dans la fenêtre : à la fermeture, proposer de recomposer la semaine pour qu'elle colle au budget.
  const budgetStart = useRef(undefined);
  const [budgetAsk, setBudgetAsk] = useState(false);
  const curBudget = m.profile ? m.profile.budget : null;
  const openBudget = () => {
    budgetStart.current = curBudget;
    setBudgetOpen(true);
  };
  const [added, setAdded] = useState(null);
  const [addedName, setAddedName] = useState('');
  const [sending, setSending] = useState(false);
  const [replacing, setReplacing] = useState(false);
  // Même libellé que l'onglet Courses : déjà ajouté, différence seulement, ou ajout complet (liste active).
  const [listState, setListState] = useState({ kind: 'new', count: 0 });
  const focused = useIsFocused();
  useEffect(() => {
    if (budgetOpen || budgetStart.current === undefined) return undefined;
    if (curBudget === budgetStart.current) {
      // le dernier chiffre part à la fermeture de la fenêtre : on lui laisse le temps d'arriver
      const id = setTimeout(() => {
        budgetStart.current = undefined;
      }, 800);
      return () => clearTimeout(id);
    }
    budgetStart.current = undefined;
    if (curBudget == null) return undefined;
    setBudgetAsk(true);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budgetOpen, curBudget]);
  const activeLines = m.activeLines;
  const planWeekStart = (plan && plan.weekStart) || null;
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!activeLines || activeLines.length === 0) {
        if (alive) setListState({ kind: 'empty', count: 0 });
        return;
      }
      try {
        const { activeId } = await readMyLists();
        const diff = await pendingLines(
          activeId,
          activeLines,
          (l) => texts.ingredientName(l.key),
          planWeekStart
        );
        if (!alive) return;
        if (diff.length === 0) setListState({ kind: 'already', count: 0 });
        else
          setListState({
            kind: diff.length < activeLines.length ? 'delta' : 'new',
            count: diff.length,
          });
      } catch {
        if (alive) setListState({ kind: 'new', count: activeLines.length });
      }
    })();
    return () => {
      alive = false;
    };
  }, [activeLines, added, focused, texts, planWeekStart]);
  // Repas qui ne conviennent plus au profil (allergie ou régime ajouté après la composition).
  const unsuitable = useMemo(() => m.unsuitable || [], [m.unsuitable]);
  const badKeys = useMemo(() => new Set(unsuitable.map((x) => x.key)), [unsuitable]);
  const badDays = useMemo(() => {
    const out = new Set();
    for (const k of badKeys) out.add(Number(String(k).split('-')[0]));
    return out;
  }, [badKeys]);

  const days = useMemo(() => (plan ? mealsByDay(plan) : []), [plan]);
  // Apports par personne et par jour (accompagnements compris), cible si des personnes sont renseignées.
  const totals = useMemo(
    () => (plan ? dayTotals(plan, recipeById, m.profile) : []),
    [plan, recipeById, m.profile]
  );
  // Suggestion d'accompagnement sur la carte : seulement si la personne l'a demandé (prefs.sides).
  const sidesOn = !!(m.profile && m.profile.prefs && m.profile.prefs.sides === true);
  const { sidesFor } = m;
  const dayMeals = days[day];
  const sideIdeas = useMemo(() => {
    const out = {};
    if (!sidesOn || !dayMeals) return out;
    for (const meal of [dayMeals.midi, dayMeals.soir]) {
      if (!meal || meal.free || !meal.recipeId || sideIdOf(meal)) continue;
      const r = recipeById.get(meal.recipeId);
      if (!r || !needsSide(r, ingredients)) continue;
      const idea = sidesFor(r, 1)[0];
      if (idea) out[meal.key] = idea;
    }
    return out;
  }, [sidesOn, dayMeals, recipeById, ingredients, sidesFor]);
  const costs = useMemo(() => {
    const out = {};
    if (plan) {
      // Portions réellement cuisinées : ajustées aux besoins des personnes renseignées, comme le budget et les Courses.
      const pt = portionTarget(m.profile);
      for (const meal of plan.meals) {
        const r = meal.recipeId && recipeById.get(meal.recipeId);
        if (!r || meal.free) continue;
        const sc = pt ? recipePortionScale(m.profile, r, pt) : 1;
        const c = m.costOf(r, sc === 1 ? meal.persons : meal.persons * sc);
        out[meal.key] =
          sc === 1 || !(meal.persons > 0)
            ? c.perPerson
            : Math.round((c.total / meal.persons) * 100) / 100;
        // Accompagnement choisi : compté dans le prix de la carte, comme dans le budget et les Courses.
        const sd = mealSide(meal, recipeById);
        if (sd) {
          out[meal.key] =
            Math.round((out[meal.key] + (m.costOf(sd, meal.persons).perPerson || 0)) * 100) / 100;
        }
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, recipeById, m.costOf, m.profile]);

  // Jauge : budget et foyer actuels appliques au plan courant (les repas ne sont pas recomposes).
  const [searchTick, setSearchTick] = useState(0);
  const budgetArgs = useMemo(
    () =>
      plan
        ? {
            plan,
            recipes: recipeById,
            ingredients,
            profile: { ...m.profile, month: new Date().getMonth() },
          }
        : null,
    [plan, recipeById, ingredients, m.profile]
  );
  const status = useMemo(
    () => (budgetArgs ? budgetStatus(budgetArgs) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [budgetArgs, searchTick]
  );
  // Recherche du plan le moins cher pas finie : poursuivie par morceaux quand l'ecran est au repos.
  const searching = !!(status && status.searching);
  useEffect(() => {
    if (!searching || !budgetArgs) return undefined;
    let alive = true;
    let timer = null;
    let task = null;
    const step = () => {
      task = InteractionManager.runAfterInteractions(() => {
        if (!alive) return;
        refineCheapest(budgetArgs);
        if (alive) setSearchTick((x) => x + 1);
      });
    };
    timer = setTimeout(step, 250);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      if (task && task.cancel) task.cancel();
    };
  }, [searching, budgetArgs, searchTick]);

  const changedSinceSent = useMemo(() => changedSinceLastSend(plan, m.history), [plan, m.history]);

  const onReplace = useCallback(async () => {
    if (replacing) return;
    setReplacing(true);
    const prev = m.plan;
    try {
      const n = await m.replaceUnsuitable();
      if (n > 0) offerUndo(prev, 'recettesPlus.undo.replaced');
    } finally {
      setReplacing(false);
    }
  }, [m, replacing, offerUndo]);

  const send = useCallback(async () => {
    if (sending) return;
    setSending(true);
    const r = await m.sendToList(null, m.activeLines);
    const { lists, activeId } = await readMyLists().catch(() => ({ lists: [], activeId: null }));
    const l = lists.find((x) => x.id === activeId);
    setAddedName((l && l.name) || t('shop.defaultList'));
    setSending(false);
    setAdded(r);
  }, [m, sending, t]);

  // Repas qui ne conviennent plus : jamais envoyés à la liste sans accord explicite.
  const onValidate = useCallback(() => {
    if (sending) return;
    const n = unsuitable.length;
    if (n === 0) {
      send();
      return;
    }
    Alert.alert(t('myRecipes.confirmTitle'), t('week.unsuitableConfirm', { count: n }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('week.unsuitableAction', { count: n }), onPress: onReplace },
      { text: t('myRecipes.confirmAdd'), style: 'destructive', onPress: send },
    ]);
  }, [sending, unsuitable.length, send, onReplace, t]);

  // « Acheter les ingrédients » : même logique que « Commander » (Courses), sans étape de plus.
  const [buying, setBuying] = useState(false);
  const acheter = useCallback(async () => {
    if (buying || sending) return;
    setBuying(true);
    try {
      const r = await acheterIngredients({
        lines: m.activeLines || [],
        shops: pearlShops,
        envoyerALaListe: (lignes) => m.sendToList(null, lignes),
      });
      if (!r.ok) throw new Error('panier');
      const msg = messageAchat(r);
      if (r.n > 0 || r.m > 0) allerA(navigation, r.n > 0 ? 'cart' : 'myList');
      Alert.alert(t(msg.key, msg.opts));
    } catch {
      Alert.alert(t('added.err.error'));
    } finally {
      setBuying(false);
    }
  }, [buying, sending, m, pearlShops, navigation, t]);

  const goList = async (screen) => {
    setAdded(null);
    if (screen === 'products') {
      await prefillProducts();
      try {
        DeviceEventEmitter.emit('PRODUCTS_RESET');
      } catch {}
    }
    try {
      allerA(navigation, screen);
    } catch {}
  };

  if (busy && !plan) return <ComposingScreen profile={m.profile} />;

  if (!plan) {
    return (
      <View style={{ flex: 1 }}>
        <Empty
          icon="restaurant-outline"
          title={t('week.emptyTitle')}
          text={`${weekLabel(target0.start, lang, t)}\n${t('week.emptyText')}`}
          action={
            <PrimaryButton
              icon="sparkles"
              label={t('week.compose')}
              loading={busy}
              onPress={() => m.generate({ fresh: true })}
              style={[s.btn, s.btnNoir]}
            />
          }
        />
        {onOpenExpress ? (
          <TouchableOpacity onPress={onOpenExpress} style={s.barLink} accessibilityRole="button">
            <Text style={s.barLinkTxt} numberOfLines={1}>{t('express.open')}</Text>
          </TouchableOpacity>
        ) : null}
        {onOpenShared ? (
          <TouchableOpacity onPress={onOpenShared} style={s.barLink} accessibilityRole="button">
            <Text style={s.barLinkTxt} numberOfLines={1}>{t('week.sharedLink')}</Text>
          </TouchableOpacity>
        ) : null}
        {genError ? (
          <View style={{ paddingHorizontal: TAILLES.marge }}>
            <ErrorBox
              text={t('week.error')}
              onRetry={() => m.generate({ fresh: true })}
              retryLabel={t('common.retry')}
            />
          </View>
        ) : null}
      </View>
    );
  }

  const b = status || {};
  const target = b.target;
  const ratio = target ? Math.min(1, (b.estimated || 0) / target) : 0;
  const over = !!(target && b.over);
  const cur = days[day] || { midi: null, soir: null };
  const warn = (plan.warnings || []).find((w) =>
    ['no_eligible', 'few_recipes', 'over_budget', 'no_slots', 'no_recipes'].includes(w.code)
  );
  const hasMeals = plan.meals.some((x) => x.recipeId || x.free);
  // Recettes de la semaine (repas avec un plat), dans l'ordre des jours et des créneaux.
  const SLOT_RANK = { matin: 0, midi: 1, soir: 2 };
  const ordre = (a, b) => a.day - b.day || (SLOT_RANK[a.slot] || 0) - (SLOT_RANK[b.slot] || 0);
  const recipeMeals = plan.meals.filter((x) => x && x.recipeId && !x.free).sort(ordre);
  const openMeals = plan.meals.filter((x) => x && !(x.recipeId && !x.free)).sort(ordre);
  // Stepper « N recettes » : moins = le dernier repas non verrouillé devient libre, plus = le premier repas
  // libre reçoit un plat (mêmes gestes que les cartes).
  const onCount = (v) => {
    if (busy) return;
    if (v < recipeMeals.length) {
      const last = [...recipeMeals].reverse().find((x) => !x.locked);
      if (last) m.setFree(last.key, true);
    } else if (v > recipeMeals.length && openMeals.length) {
      m.setFree(openMeals[0].key, false);
    }
  };
  // Ajouter : choisir le plat du premier repas libre ; sans repas libre, régler les repas de la semaine.
  const onAdd = () => {
    if (openMeals.length) setSwapKey(openMeals[0].key);
    else setSettingsKind('repas');
  };

  // Partage de la semaine : texte soigné (7 jours, kcal moyennes, prix estimé) ; le lien n'est ajouté
  // que si le serveur a donné un code de partage (aucun pour l'instant).
  const shareWeek = async () => {
    const start = parseISO(plan.weekStart);
    const dayLabel = (d) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d);
      try {
        const n = date.toLocaleDateString(lang, { weekday: 'long' });
        return n.charAt(0).toUpperCase() + n.slice(1);
      } catch {
        return String(d + 1);
      }
    };
    const dishes = (x) =>
      [x.matin, x.midi, x.soir]
        .filter(Boolean)
        .map((meal) =>
          meal.free ? t('viral.free') : meal.recipeId ? texts.recipeTitle(meal.recipeId) : ''
        )
        .filter(Boolean);
    const actifs = totals.filter((x) => x && x.meals > 0 && x.kcal > 0);
    const kcal = actifs.length
      ? Math.round(actifs.reduce((a, x) => a + x.kcal, 0) / actifs.length / 10) * 10
      : 0;
    const message = weekShareText({
      title: t('viral.weekTitle'),
      range: weekLabel(plan.weekStart, lang, t),
      days: days.map((x) => ({ label: dayLabel(x.day), dishes: dishes(x) })),
      kcal: kcal ? t('viral.weekKcal', { kcal }) : '',
      price: b.estimated > 0 ? t('viral.weekPrice', { price: formatEur(b.estimated, lang) }) : '',
      link: weekLink(plan.shareCode),
      signature: t('share.signature'),
    });
    try {
      await Share.share({ message, title: t('viral.weekTitle') });
    } catch {}
  };

  // « Ajouter à mon calendrier » : un événement par repas aux heures des créneaux (journée type de la
  // fiche Muscu, sinon 8 h, 12 h 30, 19 h 30), dans le calendrier « Pearl List » ; refait = mis à jour.
  const ajouterAuCalendrier = async () => {
    if (calBusy) return;
    const titreAlerte = tn('natif.calendrierTitre');
    let fiche = null;
    try {
      fiche = await loadMuscu();
    } catch {}
    const moments = { matin: tn('natif.repasMatin'), midi: tn('natif.repasMidi'), soir: tn('natif.repasSoir') };
    const evenements = evenementsSemaine({
      plan,
      heures: heuresDesCreneaux(fiche),
      titreDe: (meal) => {
        const plat = meal.free ? tn('natif.repasLibre') : meal.recipeId ? texts.recipeTitle(meal.recipeId) : '';
        return plat ? { titre: tn('natif.titreEvenement', { moment: moments[meal.slot], plat }), notes: 'Pearl List' } : null;
      },
    });
    if (!evenements.length) {
      Alert.alert(titreAlerte, tn('natif.calendrierRien'));
      return;
    }
    setCalBusy(true);
    const r = await ajouterSemaineAuCalendrier({ evenements, weekStart: plan.weekStart, stockage: AsyncStorage });
    setCalBusy(false);
    if (r.statut === 'ok') Alert.alert(titreAlerte, tn('natif.calendrierOk'));
    else if (r.statut === 'refus')
      Alert.alert(titreAlerte, tn('natif.calendrierRefus'), [
        { text: tn('natif.annuler'), style: 'cancel' },
        { text: tn('natif.reglages'), onPress: () => Linking.openSettings().catch(() => {}) },
      ]);
    else Alert.alert(titreAlerte, tn('natif.calendrierErreur'));
  };

  const renderMeal = (meal) => {
    if (!meal) return null;
    const recipe = meal.recipeId ? recipeById.get(meal.recipeId) : null;
    const price = costs[meal.key];
    const side = recipe ? mealSide(meal, recipeById) : null;
    const idea = recipe && !side ? sideIdeas[meal.key] : null;
    const card = (
      <MealCard
        key={meal.key}
        meal={meal}
        recipe={recipe}
        title={recipe ? texts.recipeTitle(recipe.id) : ''}
        ingredients={ingredients}
        priceText={t('week.perPerson', { price: formatEur(price || 0, lang) })}
        people={
          meal.eaters || meal.heads
            ? headsFor(m.profile, meal.day, meal.slot, meal).heads
            : headcountFor(m.profile, meal.day, meal.slot)
        }
        onGuests={() => setGuestsKey(meal.key)}
        guestsText={guestsText(m.profile, meal, t)}
        priceLevel={priceLevel(price)}
        mainText={
          recipe
            ? mainIngredientKeys(recipe, ingredients, 3)
                .map((k) => texts.ingredientName(k))
                .join(', ')
            : ''
        }
        onPeople={
          // couverts en un geste sans personnes détaillées ; sinon « Pour qui ? » choisit les personnes
          m.profile && m.profile.members
            ? undefined
            : (v) =>
                m.setGuests(
                  meal.key,
                  v === headcountFor(m.profile, meal.day, meal.slot) ? {} : { heads: v }
                )
        }
        onOpen={() => onOpenRecipe(meal.recipeId, meal.key)}
        onChange={() => openSwap(meal.key)}
        onLock={() => m.toggleLock(meal.key)}
        onFree={(free) => m.setFree(meal.key, free)}
        nearby={meal.free ? nearby : undefined}
        onOpenShop={(sh) => openShopFromMenus(navigation, sh)}
        side={side}
        sideTitle={side ? texts.recipeTitle(side.id) : ''}
        sideBad={side ? !!m.conflictOf(side) : false}
        onOpenSide={side ? () => onOpenRecipe(side.id) : undefined}
        sideIdea={idea}
        sideIdeaTitle={idea ? texts.recipeTitle(idea.id) : ''}
        onAddSide={idea ? () => m.setMealSide(meal.key, idea.id) : undefined}
        style={badKeys.has(meal.key) ? s.cardInBad : null}
      />
    );
    if (!badKeys.has(meal.key)) return card;
    return (
      <View key={meal.key} style={s.badCard}>
        <View style={s.badHead}>
          <Ionicons name="warning" size={16} color={T.danger} />
          <Text style={s.badHeadTxt} numberOfLines={1}>{t('week.unsuitableBadge')}</Text>
        </View>
        {card}
      </View>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.titleRow}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              style={s.back}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="chevron-back" size={24} color={T.ink} />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={[s.big, compact && s.bigCompact]} numberOfLines={1}>{t('week.title')}</Text>
            <Text style={s.sub} numberOfLines={1}>{weekLabel(plan.weekStart, lang, t)}</Text>
          </View>
          <RoundIcon
            name="layers"
            label={t(m.batch ? 'batch.resumeOpen' : 'batch.open')}
            onPress={onOpenBatch}
            color={T.brandDark}
          />
          {onOpenMonth ? (
            <View style={{ marginLeft: 8 }}>
              <RoundIcon
                name="calendar-outline"
                label={t('month.view')}
                onPress={onOpenMonth}
                color={T.brandDark}
              />
            </View>
          ) : null}
          {onOpenExpress ? (
            <View style={{ marginLeft: 8 }}>
              <RoundIcon
                name="mic-outline"
                label={t('express.open')}
                onPress={onOpenExpress}
                color={T.brandDark}
              />
            </View>
          ) : null}
          <View style={{ marginLeft: 8 }}>
            <RoundIcon
              name="refresh"
              label={t('week.regenerate')}
              onPress={regenerate}
              color={T.brandDark}
            />
          </View>
        </View>

        {nPromos > 0 && onOpenShopRecipes ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onOpenShopRecipes}
            style={s.promo}
            accessibilityRole="button"
          >
            <Ionicons name="pricetag-outline" size={18} color={T.brandDark} />
            <Text style={s.promoTxt} numberOfLines={1}>{t('accueil.promos', { count: nPromos })}</Text>
            <Ionicons name="chevron-forward" size={18} color={T.brandDark} />
          </TouchableOpacity>
        ) : null}

        <View style={s.barLinks}>
          {hasMeals ? (
            <TouchableOpacity
              onPress={shareWeek}
              style={s.barLink}
              accessibilityRole="button"
              accessibilityLabel={t('viral.shareWeek')}
            >
              <Text style={s.barLinkTxt} numberOfLines={1}>{t('viral.shareWeek')}</Text>
            </TouchableOpacity>
          ) : null}
          {hasMeals && calendrierPossible ? (
            <TouchableOpacity
              onPress={ajouterAuCalendrier}
              disabled={calBusy}
              style={s.barLink}
              accessibilityRole="button"
              accessibilityState={{ busy: calBusy }}
            >
              <Text style={s.barLinkTxt} numberOfLines={1}>
                {calBusy ? tn('natif.calendrierEnCours') : tn('natif.calendrierAjouter')}
              </Text>
            </TouchableOpacity>
          ) : null}
          {onOpenShared ? (
            <TouchableOpacity onPress={onOpenShared} style={s.barLink} accessibilityRole="button">
              <Text style={s.barLinkTxt} numberOfLines={1}>{t('week.sharedLink')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <SettingsBar profile={m.profile} onOpen={setSettingsKind} style={{ marginTop: 12 }} />

        <View style={s.countRow}>
          <Stepper
            value={recipeMeals.length}
            min={0}
            max={plan.meals.length}
            onChange={onCount}
            label={t('parcours.recipes', { count: recipeMeals.length })}
          />
          <Text style={s.countTxt} numberOfLines={1}>
            {t('parcours.recipes', { count: recipeMeals.length })}
          </Text>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onAdd}
            style={s.addBtn}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={16} color={MARCHE.surAccent} />
            <Text style={s.addBtnTxt}>{t('parcours.add')}</Text>
          </TouchableOpacity>
        </View>

        {unsuitable.length > 0 ? (
          <View style={s.alert} accessibilityRole="alert">
            <View style={s.alertRow}>
              <Ionicons name="warning" size={20} color={T.danger} />
              <TexteEquilibre style={[s.alertTxt, { alignSelf: 'center' }]}>{t('week.unsuitable', { count: unsuitable.length })}</TexteEquilibre>
            </View>
            <PrimaryButton
              icon="swap-horizontal"
              label={t('week.unsuitableAction', { count: unsuitable.length })}
              loading={replacing || busy}
              onPress={onReplace}
              style={[s.btn, s.btnNoir]}
            />
          </View>
        ) : null}

        {target0.proposeNext && plan.weekStart !== target0.next ? (
          <View style={s.nextBox}>
            <TexteEquilibre style={s.nextTxt}>
              {t('week.nextBanner', { date: weekLabel(target0.next, lang, t) })}
            </TexteEquilibre>
            <PrimaryButton
              icon="sparkles"
              label={t('week.composeNext')}
              loading={busy}
              onPress={() => m.generate({ fresh: true, weekStart: target0.next })}
              style={[s.btn, s.btnNoir]}
            />
          </View>
        ) : null}

        <View style={[s.gauge, s.gaugeCompact]}>
          <View style={s.gaugeTop}>
            <View>
              <Text style={s.gaugeLabel} numberOfLines={1}>{t('week.estimated')}</Text>
              <Text style={[s.gaugeVal, s.gaugeValCompact]} numberOfLines={1}>
                {formatEur(b.estimated || 0, lang)}
              </Text>
            </View>
            {/* Budget changé ici en un geste (même réglage que dans les réglages), ou ajouté s'il n'y en a pas. */}
            {target ? (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={openBudget}
                style={{ alignItems: 'flex-end' }}
                accessibilityRole="button"
                accessibilityLabel={t('week.budgetChange')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <View style={s.gaugeEdit}>
                  <Text style={s.gaugeLabel} numberOfLines={1}>{t('week.budget')}</Text>
                  <Ionicons name="pencil" size={12} color={T.muted} style={{ marginLeft: 4 }} />
                </View>
                <Text style={s.gaugeTarget} numberOfLines={1}>{formatEur(target, lang)}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={openBudget}
                style={[s.gaugeNoBudget, s.gaugeEdit]}
                accessibilityRole="button"
                accessibilityLabel={t('week.budgetChange')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={s.gaugeNoBudgetTxt} numberOfLines={1}>{t('week.noBudget')}</Text>
                <Ionicons name="pencil" size={12} color={T.muted} style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            )}
          </View>
          {target ? (
            <>
              <View style={s.track}>
                <View
                  style={[
                    s.fill,
                    {
                      width: `${Math.max(4, Math.round(ratio * 100))}%`,
                      backgroundColor: over ? T.accent : T.brand,
                    },
                  ]}
                />
              </View>
              <TexteEquilibre style={[s.gaugeNote, over && { color: ETATS.alerte.texte }]}>
                {over
                  ? t('week.overBudget', { amount: formatEur(b.estimated - target, lang) })
                  : t('week.underBudget', {
                      amount: formatEur(Math.max(0, target - (b.estimated || 0)), lang),
                    })}
              </TexteEquilibre>
              {over && b.unreachable && b.minimum > 0 ? (
                <TexteEquilibre style={[s.gaugeNote, { color: ETATS.alerte.texte }]}>
                  {isolerPrix(
                    b.cheaper
                      ? t('week.warn.budget_unreachable_recompose', {
                          minimum: formatEur(b.minimum, lang),
                          action: t('week.regenerate'),
                        })
                      : t('week.warn.budget_unreachable', { minimum: formatEur(b.minimum, lang) }),
                    lang
                  )}
                </TexteEquilibre>
              ) : null}
            </>
          ) : null}
          {m.shopping && m.shopping.unpricedCount > 0 ? (
            <TexteEquilibre style={s.gaugeFoot}>
              {t('shop.unpriced', { count: m.shopping.unpricedCount })}
            </TexteEquilibre>
          ) : null}
        </View>

        {warn && warn.code !== 'over_budget' ? (
          <ErrorBox text={t(`week.warn.${warn.code}`)} />
        ) : null}
        {genError ? (
          <ErrorBox
            text={t('week.error')}
            onRetry={() => m.generate()}
            retryLabel={t('common.retry')}
          />
        ) : null}

        <View style={[s.pills, compact && { marginTop: 12 }]}>
          {days.map((dd) => {
            const count = [dd.matin, dd.midi, dd.soir].filter(
              (x) => x && (x.recipeId || x.free)
            ).length;
            return (
              <DayPill
                key={dd.day}
                d={dd.day}
                selected={dd.day === day}
                count={count}
                today={dd.day === todayIdx}
                alert={badDays.has(dd.day)}
                onPress={setDay}
                label={t(`days.short.${dd.day}`)}
                a11y={t(`days.long.${dd.day}`)}
              />
            );
          })}
        </View>
        <Text style={[s.dayTitle, compact && s.dayTitleCompact]} numberOfLines={1}>{t(`days.long.${day}`)}</Text>
        {totals[day] && totals[day].meals > 0 && totals[day].members.length > 0 ? (
          <Text style={s.dayNutri}>
            {totals[day].members.length <= 4
              ? [t('kcalInfo.dayHeader')]
                  .concat(
                    totals[day].members.map((p) =>
                      t('kcalInfo.dayPerson', {
                        name: (p.name || '').trim() || t('nutri.person', { n: p.n }),
                        kcal: p.kcal,
                        protein: p.protein,
                        targetKcal: p.targetKcal,
                        targetProtein: p.targetProtein,
                      })
                    )
                  )
                  .join('\n')
              : t('kcalInfo.dayHousehold', totals[day].household)}
          </Text>
        ) : totals[day] && totals[day].meals > 0 ? (
          <Text style={s.dayNutri}>
            {t('kcalInfo.day', { kcal: totals[day].kcal, protein: totals[day].protein })}
            {totals[day].target
              ? `\n${t('kcalInfo.dayTarget', {
                  kcal: totals[day].target.kcal,
                  protein: totals[day].target.protein,
                })}`
              : ''}
          </Text>
        ) : null}

        {busy ? <TexteEquilibre style={s.composing}>{t('week.composing')}</TexteEquilibre> : null}
        {renderMeal(cur.matin)}
        {renderMeal(cur.midi)}
        {renderMeal(cur.soir)}
        {!cur.matin && !cur.midi && !cur.soir ? (
          <TexteEquilibre style={s.none}>{t('week.noMeal')}</TexteEquilibre>
        ) : null}
        {/* Même confirmation et même effacement que « Tout réinitialiser » des réglages. */}
        <View style={{ marginTop: 0, alignItems: 'center' }}>
          <GhostButton
            danger
            icon="trash-outline"
            label={t('settings.reset')}
            onPress={() => askResetAll({ t, resetAll: m.resetAll })}
          />
        </View>
      </ScrollView>

      <View style={s.bar}>
        <PrimaryButton
          icon="cart"
          label={
            listState.kind === 'already'
              ? t('shop.alreadyAdded')
              : listState.kind === 'delta'
                ? t('shop.addDelta', { count: listState.count })
                : t('recipe.addToList')
          }
          disabled={!hasMeals || !m.shopping || m.activeLines.length === 0}
          loading={sending}
          onPress={onValidate}
          style={[s.btn, s.btnNoir]}
        />
        <View style={s.barLinks}>
          <TouchableOpacity
            onPress={onOpenShop}
            style={[s.barLink, compact && { paddingTop: 8 }]}
            accessibilityRole="button"
          >
            <Text style={s.barLinkTxt} numberOfLines={1}>{t('week.reviewShopping')}</Text>
          </TouchableOpacity>
          {hasMeals && m.activeLines.length > 0 ? (
            <TouchableOpacity
              onPress={acheter}
              disabled={buying}
              style={[s.barLink, compact && { paddingTop: 8 }]}
              accessibilityRole="button"
              accessibilityState={{ busy: buying }}
            >
              <Text style={s.barLinkTxt} numberOfLines={1}>
                {buying ? t('courses.acheterEnCours') : t('courses.acheterIngredients')}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {swapKey ? (
        <SwapSheet
          mealKey={swapKey}
          onClose={() => setSwapKey(null)}
          onSwapped={() => offerUndo(swapBase.current, 'recettesPlus.undo.swapped')}
        />
      ) : null}
      {settingsKind ? (
        <SettingsSheet
          kind={settingsKind}
          onClose={() => setSettingsKind(null)}
          onRegenerate={regenerate}
        />
      ) : null}
      {waiting ? <ComposingScreen profile={m.profile} /> : null}
      {guestsKey ? <GuestsSheet mealKey={guestsKey} onClose={() => setGuestsKey(null)} /> : null}
      {budgetOpen ? <BudgetSheet onClose={() => setBudgetOpen(false)} /> : null}
      {budgetAsk ? (
        <BudgetUpdateSheet
          onClose={() => setBudgetAsk(false)}
          onUpdate={() => {
            setBudgetAsk(false);
            regenerate();
          }}
        />
      ) : null}
      {undo && !waiting ? (
        <UndoToast
          key={undo.at}
          message={undo.msg}
          actionLabel={t('recettesPlus.undo.action')}
          onUndo={onUndo}
        />
      ) : null}
      {added ? (
        <AddedSheet
          result={added}
          listName={addedName}
          onClose={() => setAdded(null)}
          onSeeList={() => goList('myList')}
          onCompare={() => goList('products')}
        />
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  undo: {
    position: 'absolute',
    left: TAILLES.marge,
    right: TAILLES.marge,
    bottom: 12,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.ink,
    borderRadius: RAYON.carte,
    paddingLeft: 16,
    paddingRight: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  undoTxt: { flex: 1, color: MARCHE.bg, fontSize: 14, fontWeight: '600', paddingVertical: 12 },
  undoBtn: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, justifyContent: 'center' },
  undoBtnTxt: {
    color: MARCHE.bg,
    fontSize: 14,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  nextBox: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 12,
    gap: 12,
  },
  nextTxt: { color: T.brandDark, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  scroll: { paddingHorizontal: TAILLES.marge, paddingBottom: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  back: { marginRight: 6, marginLeft: -4 },
  promo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.brandSoft,
    borderRadius: RAYON.carte,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 12,
  },
  promoTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: T.brandDark, marginHorizontal: 12 },
  big: { fontSize: 34, fontWeight: '800', color: T.ink, letterSpacing: -0.68, lineHeight: 40 },
  bigCompact: { fontSize: 24 },
  sub: { fontSize: 14, color: T.muted, fontWeight: '600', marginTop: 2 },
  gauge: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: T.border,
    ...T.shadow,
  },
  gaugeCompact: { padding: 16, marginTop: 12, borderRadius: RAYON.carte },
  gaugeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  gaugeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  gaugeVal: { flexShrink: 0, fontSize: 32, fontWeight: '800', color: T.ink, marginTop: 2, fontVariant: ['tabular-nums'] },
  gaugeValCompact: { fontSize: 24 },
  gaugeTarget: { flexShrink: 0, fontSize: 18, fontWeight: '700', color: T.ink, marginTop: 2, fontVariant: ['tabular-nums'] },
  gaugeNoBudget: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.puce,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  gaugeEdit: { flexDirection: 'row', alignItems: 'center' },
  gaugeNoBudgetTxt: { ...TYPO.boutonPetit, color: T.muted },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: T.subtle,
    marginTop: 12,
    overflow: 'hidden',
  },
  fill: { height: 6, borderRadius: 3 },
  gaugeNote: { fontSize: 13, fontWeight: '700', color: T.brandDark, marginTop: 6 },
  gaugeFoot: { fontSize: 12, color: T.faint, marginTop: 8, lineHeight: 17 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.accentSoft,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 12,
  },
  bannerTxt: { flex: 1, fontSize: 13, color: ETATS.alerte.texte, fontWeight: '600', marginHorizontal: 8 },
  bannerAct: { fontSize: 13, fontWeight: '600', color: ETATS.alerte.texte, textDecorationLine: 'underline' },
  pills: { flexDirection: 'row', marginTop: 24, gap: 8 },
  pill: {
    flex: 1,
    minWidth: 0,
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
  },
  pillOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  pillTxt: { ...TYPO.boutonPetit, color: T.muted, fontVariant: ['tabular-nums'] },
  pillDots: { flexDirection: 'row', marginTop: 4 },
  pillDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    flexShrink: 0,
    backgroundColor: T.border,
    marginHorizontal: 1.5,
  },
  today: {
    position: 'absolute',
    top: 7,
    right: 9,
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
    backgroundColor: T.brand,
  },
  alert: {
    backgroundColor: T.dangerSoft,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: T.danger,
  },
  alertRow: { flexDirection: 'row', alignItems: 'center' },
  alertTxt: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    lineHeight: 20,
    color: T.ink,
    fontWeight: '700',
  },
  badCard: {
    borderWidth: 2,
    borderColor: T.danger,
    borderRadius: RAYON.grand,
    padding: 4,
    marginBottom: 12,
  },
  cardInBad: { marginBottom: 0 },
  badHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  badHeadTxt: { flex: 1, marginLeft: 6, fontSize: 13, fontWeight: '600', color: T.danger },
  pillAlert: {
    position: 'absolute',
    top: 7,
    left: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
    backgroundColor: T.danger,
  },
  dayTitle: {
    fontSize: 20,
    fontWeight: '800',
    fontStyle: 'italic',
    letterSpacing: -0.2,
    lineHeight: 28,
    color: T.ink,
    marginTop: 24,
    marginBottom: 12,
  },
  dayTitleCompact: { fontSize: 18, marginTop: 12, marginBottom: 8 },
  composing: { fontSize: 13, color: T.muted, marginBottom: 8, fontWeight: '600' },
  countRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  countTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink, marginLeft: 12 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.accent,
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
  },
  addBtnTxt: { color: MARCHE.surAccent, ...TYPO.boutonPetit, marginLeft: 8 },
  dayNutri: { fontSize: 13, color: T.muted, marginTop: -6, marginBottom: 12, lineHeight: 18 },
  none: { fontSize: 15, color: T.muted, textAlign: 'center', paddingVertical: 24 },
  bar: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: T.bg,
    borderTopWidth: 1,
    borderTopColor: T.border,
  },
  btn: {
    alignSelf: 'stretch',
    height: TAILLES.bouton,
    minHeight: TAILLES.bouton,
    borderRadius: RAYON.bouton,
  },
  btnNoir: { backgroundColor: MARCHE.accent },
  barLink: { alignItems: 'center', paddingTop: 12, paddingBottom: 2 },
  barLinks: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: 24 },
  barLinkTxt: { ...TYPO.boutonPetit, color: T.muted },
}));
