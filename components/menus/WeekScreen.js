// Accueil "Ma semaine" : budget estimé, jours, cartes repas, validation en un geste.
import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  InteractionManager,
  useWindowDimensions,
  Alert,
  Share,
  Linking,
  BackHandler,
} from 'react-native';
import { readMyLists, pendingLines } from '../../lib/menus/listBridge';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '../ui/IoniconsSens';
import {
  mealsByDay,
  formatEur,
  budgetStatus,
  refineCheapest,
  normalizeProfile,
  personnesAuRepas,
} from '../../lib/menus';
import { T, SERIF, TAILLES as TAILLES_THEME } from './theme';
import { PrimaryButton, Empty, ErrorBox, Stepper, EnTete } from './ui';
import MealCard, { isolerPrix } from './MealCard';
import { CeSoirSheet } from './CeSoir';
import { repasCeSoir, peutEchanger } from '../../lib/menus/ceSoir';
import { dateDuRepas, repasMange } from '../../lib/menus/suivi';
import SectionAccueil from './muscu/SectionAccueil';
import Raccourcis from './muscu/Raccourcis';
import RubanElan from './muscu/RubanElan';
import useMouvementReduit, { useJouerUneFois } from './muscu/useMouvementReduit';
import HerosCeSoir, { useCuisineEnCours } from './semaine/HerosCeSoir';
import BandeSemaine from './semaine/BandeSemaine';
import MedaillesMenus from './semaine/MedaillesMenus';
import PastillesSemaine from './semaine/PastillesSemaine';
import Entree from './semaine/Entree';
import useElanMenus from './semaine/useElanMenus';
import CarteReprise from './CarteReprise';
import {
  SwapSheet,
  AddedSheet,
  GuestsSheet,
  BudgetSheet,
  BudgetUpdateSheet,
  EconomieSheet,
  FeuilleActions,
  SidePickSheet,
  guestsText,
} from './Sheets';
import { economieSemaine } from '../../lib/menus/economie';
import { useMenus } from './MenusContext';
import useT from './useT';
import { weekTarget, parseISO, dayIndexIn } from '../../lib/menus/weeks';
import { nearbyShops } from '../../lib/menus/pearl';
import { promosReperees, nombreDeRepas } from '../../lib/menus/accueil';
import { usePearlShops, useKnownPlace, openShopFromMenus } from './usePearl';
import { dayTotals, mealSide, needsSide, sideIdOf } from '../../lib/menus/sides';
import { portionTarget, recipePortionScale } from '../../lib/menus/needs';
import { allerA, ROUTE_ACHETER, SEGMENT_COMPARER, SOURCE_MENUS } from '../../app/onglets';
import { acheterIngredients, choisirPourAchat, messageAchat } from '../../lib/menus/acheterIngredients';
import ToastAnnuler from './courses/ToastAnnuler';
import { SettingsBar, SettingsSheet, ComposingScreen } from './Parcours';
import { weekShareText, weekLink } from '../../lib/menus/partage';
import { creerLienSemaine } from '../../services/partageSemaine';
import { priceLevel, mainIngredientKeys } from '../../lib/menus/parcours';
import { ETATS, MARCHE, RAYON, TYPO } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { loadMuscu } from '../../lib/menus/storage';
import { heuresDesCreneaux, evenementsSemaine } from '../../lib/menus/calendrierSemaine';
import { calendrierDisponible, ajouterSemaineAuCalendrier } from '../../lib/natif/calendrier';
import { DejaChezVousFeuille, AAcheterFeuille } from './DejaChezVous';
import { testeurFrigo, resumeCourses, alimentsUtilises, clesChezVous } from '../../lib/menus/dejaChezVous';
import { lireStock } from '../../lib/menus/goutsModele';
import DuelCarte from './gouts/DuelCarte';
import { useAntiGaspi, AntiGaspiFeuille } from './gouts/AntiGaspi';
import { raisonsRepas, refuserRecette, effacerRefus } from './gouts/api';
import { ligneRaisons } from './gouts/logique';
import { dureeTexte } from '../../lib/menus/duree';

// Écran d'attente de la composition : affiché au moins ce temps (plancher court), pour ne pas clignoter.
const WAIT_MIN_MS = 300;

/**
 * Entrées du menu « ⋯ » de Ma semaine, dans l'ordre d'affichage. Rien n'est perdu de l'ancien en-tête et des liens :
 * chaque fonction disponible y figure (2 touches au plus). `dispo` dit ce que l'écran sait ouvrir.
 */
export function menuSemaineCles(dispo = {}) {
  const d = dispo || {};
  const out = [];
  if (d.month) out.push('month');
  if (d.batch) out.push('batch');
  if (d.express) out.push('express');
  if (d.plan && d.shop) out.push('shop');
  if (d.plan && d.buy) out.push('buy');
  if (d.plan && d.share) out.push('share');
  if (d.plan && d.calendar) out.push('calendar');
  if (d.shared) out.push('shared');
  if (d.antigaspi) out.push('antigaspi');
  out.push('settings');
  if (d.plan) out.push('regenerate');
  return out;
}

/**
 * Entrées de la feuille « ⋯ » d'une carte repas (plat posé) : convives, garder, accompagnement,
 * « Moins souvent » et « Ne plus proposer » (moteur de goûts), retirer.
 */
export function menuRepasCles(dispo = {}) {
  const d = dispo || {};
  const out = ['guests', 'lock'];
  if (d.side) out.push('side');
  if (d.gouts) out.push('less', 'never');
  out.push('remove');
  return out;
}

// Raisons du moteur de goûts traduites par type (sinon son libellé, en français).
const RAISONS_TRADUITES = ['aime', 'favori', 'saison', 'rapide', 'budget', 'variete', 'proteines', 'duel', 'nouveau'];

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
// Ombre douce des cartes de l'accueil (sans bordure).
const OMBRE_CARTE = {
  shadowColor: '#000',
  shadowOpacity: 0.06,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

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

// Jours écrits en entier en arabe : plus petits, pour tenir dans le rond.
const ARABE = /[\u0600-\u06ff]/;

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
      style={s.pill}
    >
      <View style={[s.pillRond, selected && s.pillOn]}>
        <Text
          style={[s.pillTxt, ARABE.test(label) && s.pillTxtArabe, selected && { color: MARCHE.surAccent }]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {today && !selected ? <View style={s.today} /> : null}
        {alert ? <View style={s.pillAlert} /> : null}
      </View>
      <View style={s.pillDots}>
        {(count > 2 ? [0, 1, 2] : [0, 1]).map((i) => (
          <View
            key={i}
            style={[
              s.pillDot,
              i < count && { backgroundColor: T.brand },
            ]}
          />
        ))}
      </View>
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
  // Ouverture directe (sans l'ancien Accueil) : l'état vide reprend le nombre de repas et le budget, sans retour.
  directe = false,
  // Réglages complets des menus (facultatif) ; sans lui, « Réglages » ouvre la fenêtre du foyer.
  onOpenSettings,
  // Mode cuisine (id, personnes, { mealKey, pasAPas }) : bouton « Cuisiner » du héros Ce soir.
  onCook,
  // Écran caché sous une autre page (recette, mode cuisine) ou un autre onglet : boucles arrêtées, reprise relue.
  recouvert = false,
  // Barre Semaine / Recettes : elle défile avec la page.
  entete = null,
  // Faux pendant qu'un onglet est déplacé au doigt.
  defilable = true,
}) {
  const t = useT();
  // Petit écran : en-tête et pied resserrés, le premier repas reste visible sans défiler.
  const compact = useWindowDimensions().height < 700;
  const m = useMenus();
  const { plan, busy, genError, texts, recipeById, ingredients, lang } = m;
  const todayIdx = plan ? dayIndexIn(plan.weekStart) : -1;
  const [day, setDay] = useState(Math.max(0, todayIdx));
  const [reglagesOuverts, setReglagesOuverts] = useState(false);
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
  const partageEnCours = useRef(false);
  const [swapKey, setSwapKey] = useState(null);
  // « Ce soir » : feuille « Envie d'autre chose ? » ouverte.
  const [ceSoirOpen, setCeSoirOpen] = useState(false);
  // Plan d'avant une recomposition ou un remplacement : « Annuler » le rétablit tel quel pendant 8 s.
  const [undo, setUndo] = useState(null);
  const swapBase = useRef(null);
  const offerUndo = useCallback(
    (prev, msgKey) => {
      if (prev && Array.isArray(prev.meals)) setUndo({ prev, msg: t(msgKey), at: Date.now() });
    },
    [t]
  );
  // « Annuler » d'un geste de goût (Ne plus proposer, Moins souvent) : plan d'avant facultatif, `annuler` en plus.
  const offrirAnnuler = useCallback((message, prev, annuler) => {
    setUndo({
      prev: prev && Array.isArray(prev.meals) ? prev : null,
      msg: message,
      annuler: typeof annuler === 'function' ? annuler : null,
      at: Date.now(),
    });
  }, []);
  useEffect(() => {
    if (!undo) return undefined;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo]);
  const onUndo = useCallback(async () => {
    const prev = undo && undo.prev;
    const annuler = undo && undo.annuler;
    setUndo(null);
    if (annuler) {
      try {
        await annuler();
      } catch {}
    }
    if (prev) await m.restorePlan(prev);
  }, [undo, m]);
  // Repas remplacé (« Changer ») : « Plat mis de côté · Annuler » ; Annuler remet le plat et efface le refus
  // doux posé par le moteur. Sans plat mis de côté (choix à la main) : « Annuler » du remplacement seul.
  const annulerMiseDeCote = m.annulerMiseDeCote;
  const onSwapped = useCallback(
    (r) => {
      const id = r && r.misDeCote;
      if (id && typeof annulerMiseDeCote === 'function') {
        offrirAnnuler(t('gouts.misDeCote', 'Plat mis de côté'), swapBase.current, () =>
          annulerMiseDeCote(id)
        );
      } else offerUndo(swapBase.current, 'recettesPlus.undo.swapped');
    },
    [annulerMiseDeCote, offrirAnnuler, offerUndo, t]
  );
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
  // Feuilles « ⋯ » : celle de l'en-tête, celle d'une carte repas (clé du repas), et le choix d'un accompagnement.
  const [menuOpen, setMenuOpen] = useState(false);
  const [mealMenuKey, setMealMenuKey] = useState(null);
  const [sideKey, setSideKey] = useState(null);
  // État vide (ouverture directe) : nombre de repas choisi avant de composer.
  const [nChoisi, setNChoisi] = useState(null);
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
  // « Ce que j'ai déjà » (frigo du foyer) : reconnu même écrit autrement (pluriel, accents, ingrédient libre).
  const [chezVousOpen, setChezVousOpen] = useState(false);
  const [aAcheterOpen, setAAcheterOpen] = useState(false);
  // Cartes repas : aliments du frigo seulement (les basiques « Toujours », sel ou huile, ne sont pas signalés),
  // sans ceux dont la date est passée (même règle que m.chezVous).
  const fridgeTest = useMemo(
    () => testeurFrigo(lireStock(m.fridge, m.fridgeDetails).cles, (k) => texts.ingredientName(k)),
    [m.fridge, m.fridgeDetails, texts]
  );
  // Courses : même source que l'écran Courses, frigo « Cette semaine » et « Toujours » du foyer (m.chezVous).
  const chezVousCles = Array.isArray(m.chezVous) ? m.chezVous : m.fridge;
  const coursesTest = useMemo(
    () => testeurFrigo(chezVousCles, (k) => texts.ingredientName(k)),
    [chezVousCles, texts]
  );
  // Courses de la semaine : ce qui est déjà chez vous n'est pas ajouté à la liste (proposé à part, décoché).
  // total = prix de « À acheter » seulement, le même que l'écran Courses (budget affiché plus bas).
  const partage = useMemo(
    () => resumeCourses(m.activeLines, coursesTest),
    [m.activeLines, coursesTest]
  );
  const activeLines = partage.aAcheter;
  // Anti-gaspi : produits à utiliser vite (bandeau d'une ligne), feuille des recettes et des dates.
  const antiGaspi = useAntiGaspi(m.fridge, texts, {
    details: m.fridgeDetails,
    poserDetail: m.setFridgeDetail,
  });
  const [antiGaspiOpen, setAntiGaspiOpen] = useState(false);
  // « Pourquoi : … » sous les plats du jour affiché (moteur de goûts), calculé hors du rendu.
  const [raisons, setRaisons] = useState({});
  const repasDuJour = useMemo(
    () =>
      plan && Array.isArray(plan.meals)
        ? plan.meals.filter((x) => x && x.day === day && x.recipeId && !x.free && !x.leftoverOf)
        : [],
    [plan, day]
  );
  useEffect(() => {
    let vivant = true;
    const fr = String(lang || 'fr').slice(0, 2) === 'fr';
    const traduire = (r) => {
      // moteur : clé de traduction (menus.raisons.<type>) + texte français de secours, `count` interpolé
      if (typeof r.key === 'string' && r.key) {
        const repli =
          !fr && RAISONS_TRADUITES.includes(r.type)
            ? t(`gouts.raison.${r.type}`, { defaultValue: r.label || '' })
            : r.label || '';
        return t(r.key.replace(/^menus\./, ''), { count: r.count, n: r.n, defaultValue: repli });
      }
      if (fr && r.label) return r.label;
      const cles = Array.isArray(r.keys) ? r.keys : Array.isArray(r.ingredients) ? r.ingredients : null;
      if (r.type === 'frigo' && cles && cles.length)
        return t('gouts.raison.frigo', {
          noms: cles.slice(0, 2).map((k) => texts.ingredientName(k)).join(', '),
          defaultValue: r.label,
        });
      if (RAISONS_TRADUITES.includes(r.type)) return t(`gouts.raison.${r.type}`, { defaultValue: r.label });
      return r.label;
    };
    (async () => {
      const out = {};
      for (const meal of repasDuJour) {
        const recipe = recipeById.get(meal.recipeId);
        if (!recipe) continue;
        const rs = await raisonsRepas(recipe, {
          meal,
          plan,
          profile: m.profile,
          fridge: m.fridge,
          favorites: m.favorites,
          cooked: m.cooked,
          ingredients,
        });
        // « déjà chez vous » est déjà écrit sur la carte : pas deux fois
        const dejaLa = alimentsUtilises(recipe, fridgeTest).length > 0;
        // la raison principale seule : lisible en entier sur la carte
        const ligne = ligneRaisons(rs, {
          traduire,
          max: 1,
          exclure: dejaLa ? ['frigo'] : [],
          prefixe: t('gouts.raison.prefixe', 'Pourquoi :'),
        });
        if (ligne) out[meal.key] = ligne;
      }
      if (vivant) setRaisons(out);
    })().catch(() => {});
    return () => {
      vivant = false;
    };
  }, [repasDuJour, recipeById, plan, m.profile, m.fridge, m.favorites, m.cooked, ingredients, fridgeTest, lang, texts, t]);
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
          planWeekStart,
          m.besoinsCourses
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
  }, [activeLines, added, focused, texts, planWeekStart, m.besoinsCourses, m.retraitCourses]);
  // Repas qui ne conviennent plus au profil (allergie ou régime ajouté après la composition).
  const unsuitable = useMemo(() => m.unsuitable || [], [m.unsuitable]);
  const badKeys = useMemo(() => new Set(unsuitable.map((x) => x.key)), [unsuitable]);
  const badDays = useMemo(() => {
    const out = new Set();
    for (const k of badKeys) out.add(Number(String(k).split('-')[0]));
    return out;
  }, [badKeys]);

  const days = useMemo(() => (plan ? mealsByDay(plan) : []), [plan]);
  // « Ce soir » : plat du soir prévu aujourd'hui (semaine en cours seulement).
  const soir = useMemo(() => (plan ? repasCeSoir(plan, todayIdx) : null), [plan, todayIdx]);
  const soirRecipe = soir ? recipeById.get(soir.recipeId) || null : null;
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

  // Économie estimée : mêmes coûts par repas et mêmes convives que les cartes et le budget ; null = carte cachée.
  const economie = useMemo(() => economieSemaine({ meals: plan && plan.meals, costs }), [plan, costs]);
  const [economieInfo, setEconomieInfo] = useState(false);

  // Accueil vivant : élan lu dans le suivi, entrée en cascade une fois par jour, boucles seulement à l'écran ;
  // « réduire les animations » (ou réglage pas encore lu) : rien ne bouge.
  const elan = useElanMenus({ plan, costs });
  // Reprise après une absence : « Bon retour ! N jours sans menu », les jours qui restent recomposés.
  const [repriseOccupe, setRepriseOccupe] = useState(false);
  const reprendre = useCallback(
    async (opts) => {
      if (repriseOccupe) return;
      setRepriseOccupe(true);
      try {
        const n = await m.reprendreAujourdhui(opts);
        if (n !== null) elan.masquerReprise();
      } finally {
        setRepriseOccupe(false);
      }
    },
    [repriseOccupe, m, elan]
  );
  const carteReprise = elan.reprise ? (
    <CarteReprise
      titre={t('accueilSemaine.reprise_titre')}
      texte={t('accueilSemaine.reprise_texte', { count: elan.reprise.jours })}
      garde={
        elan.semaines > 0
          ? t('accueilSemaine.reprise_garde_serie', { count: elan.semaines })
          : elan.record > 0
            ? t('accueilSemaine.reprise_garde_record', { count: elan.record })
            : ''
      }
      principal={t('accueilSemaine.reprise_action')}
      onPrincipal={() => reprendre()}
      occupe={repriseOccupe || busy}
      style={s.repriseCarte}
    />
  ) : null;
  const reduit = useMouvementReduit();
  const anime = reduit === false && focused !== false && !recouvert;
  const entree = useJouerUneFois(`${elan.today}:menus-entree`, reduit, !!plan);
  // Cuisine commencée du plat de ce soir : relue au retour sur l'écran (mode cuisine fermé).
  const enCours = useCuisineEnCours(
    soir ? soir.recipeId : null,
    `${recouvert ? 1 : 0}:${focused ? 1 : 0}:${soir ? soir.key : ''}`
  );
  // Rond d'un jour touché : ce jour s'affiche et l'écran descend jusqu'à MES REPAS.
  const defilement = useRef(null);
  const repasY = useRef(0);
  const choisirJour = useCallback(
    (d) => {
      setDay(d);
      if (defilement.current && repasY.current > 0)
        defilement.current.scrollTo({ y: Math.max(0, repasY.current - 8), animated: reduit === false });
    },
    [reduit]
  );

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

  const send = useCallback(async (lines) => {
    if (sending) return;
    setSending(true);
    let r;
    try {
      r = await m.sendToList(null, lines);
    } catch {
      r = { status: 'error' };
    }
    try {
      const { lists, activeId } = await readMyLists().catch(() => ({ lists: [], activeId: null }));
      const l = (Array.isArray(lists) ? lists : []).find((x) => x && x.id === activeId);
      setAddedName((l && l.name) || t('shop.defaultList'));
    } catch {
      setAddedName(t('shop.defaultList'));
    }
    setSending(false);
    setAdded(r || { status: 'error' });
  }, [m, sending, t]);

  // Avant l'ajout : feuille « À acheter (n) » (tout coché) et « Déjà chez vous (m) » repliée.
  const openAAcheter = useCallback(() => setAAcheterOpen(true), []);
  const onConfirmAAcheter = useCallback(
    (lines) => {
      setAAcheterOpen(false);
      send(lines);
    },
    [send]
  );
  // Repas qui ne conviennent plus : jamais envoyés à la liste sans accord explicite.
  const onValidate = useCallback(() => {
    if (sending) return;
    const n = unsuitable.length;
    if (n === 0) {
      openAAcheter();
      return;
    }
    Alert.alert(t('myRecipes.confirmTitle'), t('week.unsuitableConfirm', { count: n }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('week.unsuitableAction', { count: n }), onPress: onReplace },
      { text: t('myRecipes.confirmAdd'), style: 'destructive', onPress: openAAcheter },
    ]);
  }, [sending, unsuitable.length, openAAcheter, onReplace, t]);

  // « Acheter les ingrédients » : même logique que « Commander » (Courses), sans étape de plus.
  const [buying, setBuying] = useState(false);
  const acheter = useCallback(async () => {
    if (buying || sending) return;
    setBuying(true);
    try {
      const r = await acheterIngredients({
        lines: partage.aAcheter, // ce qui est déjà chez vous n'est pas acheté
        shops: pearlShops,
        suivi: m.suiviCourses((await readMyLists()).activeId),
        envoyerALaListe: (lignes) => m.sendToList(null, lignes),
      });
      if (!r.ok) throw new Error('panier');
      const msg = messageAchat(r);
      if (r.n > 0 || r.m > 0 || r.deja > 0) allerA(navigation, r.n > 0 || !r.m ? 'cart' : 'myList');
      Alert.alert(t(msg.key, msg.opts));
    } catch {
      Alert.alert(t('added.err.error'));
    } finally {
      setBuying(false);
    }
  }, [buying, sending, m, partage, pearlShops, navigation, t]);

  const goList = (screen) => {
    setAdded(null);
    try {
      allerA(navigation, screen);
    } catch {
      Alert.alert(t('added.err.error'));
    }
  };
  // Fin d'ajout : ce sont les courses des menus de la semaine qui viennent d'être ajoutées, donc source Menus.
  const goAcheter = () => {
    setAdded(null);
    try {
      allerA(navigation, ROUTE_ACHETER, { segment: SEGMENT_COMPARER, source: SOURCE_MENUS, n: Date.now() });
    } catch {
      Alert.alert(t('added.err.error'));
    }
  };

  // Retour Android : ferme d'abord la feuille ouverte de Ma semaine (le reste est géré par l'onglet Menus).
  const feuilleOuverte = !!(
    menuOpen ||
    mealMenuKey ||
    sideKey ||
    swapKey ||
    guestsKey ||
    budgetOpen ||
    economieInfo ||
    settingsKind ||
    added ||
    ceSoirOpen ||
    chezVousOpen ||
    aAcheterOpen ||
    antiGaspiOpen
  );
  useEffect(() => {
    if (!focused || !feuilleOuverte || !BackHandler || !BackHandler.addEventListener) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenuOpen(false);
      setMealMenuKey(null);
      setSideKey(null);
      setSwapKey(null);
      setGuestsKey(null);
      setBudgetOpen(false);
      setEconomieInfo(false);
      setSettingsKind(null);
      setAdded(null);
      setCeSoirOpen(false);
      setChezVousOpen(false);
      setAAcheterOpen(false);
      setAntiGaspiOpen(false);
      return true;
    });
    return () => sub && sub.remove && sub.remove();
  }, [focused, feuilleOuverte]);
  // Autre onglet du bas touché : les feuilles se ferment (on revient sur Ma semaine, pas sur une feuille
  // oubliée). Réglages : ils se ferment eux-mêmes (ouvert={focused}) pour garder le brouillon.
  useEffect(() => {
    if (focused) return;
    setMenuOpen(false);
    setMealMenuKey(null);
    setSideKey(null);
    setSwapKey(null);
    setGuestsKey(null);
    setBudgetOpen(false);
    setEconomieInfo(false);
    setAdded(null);
    setCeSoirOpen(false);
    setChezVousOpen(false);
    setAAcheterOpen(false);
    setAntiGaspiOpen(false);
  }, [focused]);

  const askRegenerate = () =>
    Alert.alert(
      t('week.regenerate'),
      t('week.regenerateConfirm', 'Les repas non gardés seront remplacés par de nouvelles idées.'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('week.regenerate'), onPress: regenerate },
      ]
    );

  // Menu « ⋯ » de l'en-tête : les actions rares, en libellés texte (clés existantes).
  const hasMealsMenu = !!plan && plan.meals.some((x) => x && (x.recipeId || x.free));
  const canBuy = hasMealsMenu && Array.isArray(m.activeLines) && m.activeLines.length > 0;
  const shareRef = useRef(null);
  // « Ajouter à mon calendrier » (1.0.18) : défini plus bas, appelé par la même voie que le partage.
  const calendrierRef = useRef(null);
  const menuDefs = {
    month: { icon: 'calendar-outline', label: t('month.view'), onPress: onOpenMonth },
    batch: { icon: 'layers-outline', label: t(m.batch ? 'batch.resumeOpen' : 'batch.open'), onPress: onOpenBatch },
    express: { icon: 'mic-outline', label: t('express.open'), onPress: onOpenExpress },
    shop: { icon: 'basket-outline', label: t('week.reviewShopping'), onPress: onOpenShop },
    buy: {
      icon: 'storefront-outline',
      label: buying ? t('courses.acheterEnCours') : t('courses.acheterIngredients'),
      onPress: acheter,
    },
    share: { icon: 'share-outline', label: t('viral.shareWeek'), onPress: () => shareRef.current && shareRef.current() },
    calendar: {
      icon: 'calendar-number-outline',
      label: calBusy ? tn('natif.calendrierEnCours') : tn('natif.calendrierAjouter'),
      onPress: () => calendrierRef.current && calendrierRef.current(),
    },
    shared: { icon: 'people-outline', label: t('week.sharedLink'), onPress: onOpenShared },
    antigaspi: {
      icon: 'hourglass-outline',
      label: t('gouts.antigaspi.titre', 'Produits à utiliser vite'),
      onPress: () => setAntiGaspiOpen(true),
    },
    settings: onOpenSettings
      ? { icon: 'settings-outline', label: t('settings.title'), onPress: () => onOpenSettings('foyer') }
      : { icon: 'settings-outline', label: t('parcours.sheet.foyer'), onPress: () => setSettingsKind('foyer') },
    regenerate: { icon: 'refresh', label: t('week.regenerate'), onPress: askRegenerate, aPart: true },
  };
  const menuActions = menuSemaineCles({
    plan: !!plan,
    month: !!onOpenMonth,
    batch: !!onOpenBatch,
    express: !!onOpenExpress,
    shop: !!onOpenShop,
    buy: canBuy,
    share: hasMealsMenu,
    calendar: hasMealsMenu && calendrierPossible,
    shared: !!onOpenShared,
    antigaspi: Array.isArray(m.fridge) && m.fridge.length > 0,
  }).map((k) => ({ key: k, ...menuDefs[k] }));
  const plusAction = {
    key: 'plus',
    icon: 'ellipsis-horizontal',
    label: t('week.moreActions', "Plus d'actions"),
    onPress: () => setMenuOpen(true),
  };
  const menuSheet = menuOpen ? (
    <FeuilleActions grille titre={t('week.title')} actions={menuActions} onClose={() => setMenuOpen(false)} />
  ) : null;

  const barreOnglets = entete ? <View style={s.barreOnglets}>{entete}</View> : null;

  if (busy && !plan)
    return (
      <View style={{ flex: 1 }}>
        {entete}
        <View style={{ flex: 1 }}>
          <ComposingScreen profile={m.profile} />
        </View>
      </View>
    );

  if (!plan) {
    if (directe) {
      // Ouverture directe : l'état vide reprend l'ancien Accueil (nombre de repas, composition, budget).
      const max = nombreDeRepas(m.profile, null);
      const n = Math.max(1, Math.min(Math.max(1, max), nChoisi == null ? max || 1 : nChoisi));
      return (
        <View style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={[s.scroll, s.vide]}
            showsVerticalScrollIndicator={false}
            scrollEnabled={defilable}
          >
            {barreOnglets}
            <EnTete
              titre={t('week.title')}
              sousTitre={weekLabel(target0.start, lang, t)}
              compact={compact}
              actions={[plusAction]}
              style={s.enTete}
            />
            {carteReprise}
            <View style={s.videCentre}>
              {/* Semaine vide : le héros sombre porte la seule action pleine, « Composer ma semaine », avec le
                  nombre de recettes juste au-dessus. */}
              <View style={carteReprise ? s.herosApresReprise : null}>
                <HerosCeSoir
                  kicker={t('accueilSemaine.section_ceSoir')}
                  titre={t('accueilSemaine.heros_vide')}
                  sous={t('accueil.howMany')}
                  anime={anime}
                  action={{
                    icon: 'sparkles',
                    label: t('week.compose'),
                    disabled: max <= 0 || busy,
                    onPress: () => m.generate({ fresh: true, count: n }),
                  }}
                >
                  <View style={s.herosCompte}>
                    <Stepper
                      value={n}
                      min={1}
                      max={Math.max(1, max)}
                      onChange={setNChoisi}
                      format={(v) => t('parcours.recipes', { count: v })}
                      label={t('parcours.recipes', { count: n })}
                    />
                  </View>
                </HerosCeSoir>
              </View>
              <SectionAccueil titre={t('accueilSemaine.section_budget')}>
              <View style={[s.videCarte, s.videBudget]}>
                <Ionicons name="wallet-outline" size={22} color={T.brandDark} />
                <View style={{ flex: 1, marginHorizontal: 12 }}>
                  <TexteEquilibre style={s.videBudgetTitre}>{t('accueil.budgetTitle')}</TexteEquilibre>
                  {curBudget != null ? (
                    <TexteEquilibre style={s.videBudgetSous}>
                      {t('accueil.budgetNow', { price: formatEur(curBudget, lang) })}
                    </TexteEquilibre>
                  ) : null}
                </View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setBudgetOpen(true)}
                  style={s.gaugeNoBudget}
                  accessibilityRole="button"
                  hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                >
                  <Text style={s.gaugeNoBudgetTxt} numberOfLines={1}>{t('accueil.budgetStart')}</Text>
                </TouchableOpacity>
              </View>
              </SectionAccueil>
              {genError ? (
                <ErrorBox
                  text={t('week.error')}
                  onRetry={() => m.generate({ fresh: true, count: n })}
                  retryLabel={t('common.retry')}
                />
              ) : null}
            </View>
          </ScrollView>
          {menuSheet}
          {settingsKind ? (
            <SettingsSheet kind={settingsKind} ouvert={focused} onClose={() => setSettingsKind(null)} />
          ) : null}
          {budgetOpen ? <BudgetSheet onClose={() => setBudgetOpen(false)} /> : null}
          {waiting ? <ComposingScreen profile={m.profile} /> : null}
        </View>
      );
    }
    return (
      <View style={{ flex: 1 }}>
        {entete}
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

  // Budget estimé = total des Courses (ce qui est déjà chez vous déduit) dès que la liste est prête ; sinon
  // l'estimation du plan. Le minimum atteignable reste celui du générateur.
  const b0 = status || {};
  const parCourses = !!m.shopping;
  const b = parCourses
    ? {
        ...b0,
        estimated: partage.total,
        over: !!(b0.target && partage.total > b0.target),
        unreachable: !!(b0.unreachable && partage.total > b0.target),
      }
    : b0;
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

  // Partage de la semaine : les jours et leurs plats, puis le lien si le serveur a donné un code
  // (sans compte, hors ligne ou en cas de refus : le texte seul). Un second appui pendant l'attente est ignoré.
  const shareWeek = async () => {
    if (partageEnCours.current) return;
    partageEnCours.current = true;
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
    try {
      const message = weekShareText({
        title: t('viral.weekTitle'),
        range: weekLabel(plan.weekStart, lang, t),
        days: days.map((x) => ({ label: dayLabel(x.day), dishes: dishes(x) })),
        link: weekLink(await creerLienSemaine(plan.meals, m.recipeById)),
        signature: t('share.signature'),
      });
      await Share.share({ message, title: t('viral.weekTitle') });
    } catch {
      Alert.alert(t('added.err.error'));
    } finally {
      partageEnCours.current = false;
    }
  };
  shareRef.current = shareWeek;

  // Feuille « ⋯ » de la carte repas : convives, garder, accompagnement de légumes, retirer (avec confirmation).
  const mealMenu = (() => {
    if (!mealMenuKey) return null;
    const meal = plan.meals.find((x) => x && x.key === mealMenuKey);
    const recipe = meal && meal.recipeId ? recipeById.get(meal.recipeId) : null;
    if (!meal || !recipe) return null;
    const side = mealSide(meal, recipeById);
    let sideOk = false;
    try {
      sideOk = !side && needsSide(recipe, ingredients);
    } catch {
      sideOk = false;
    }
    const gt = guestsText(m.profile, meal, t);
    const defs = {
      guests: {
        icon: 'people-outline',
        label: t('guests.title'),
        hint: gt || undefined,
        onPress: () => setGuestsKey(meal.key),
      },
      lock: {
        icon: meal.locked ? 'lock-open-outline' : 'lock-closed-outline',
        label: meal.locked ? t('week.unlock') : t('week.lock'),
        onPress: () => m.toggleLock(meal.key),
      },
      side: { icon: 'leaf-outline', label: t('sides.title'), onPress: () => setSideKey(meal.key) },
      // Moins souvent : le plat reste ce soir ; Annuler efface le refus.
      less: {
        icon: 'trending-down-outline',
        label: t('gouts.moins', 'Moins souvent'),
        onPress: async () => {
          const id = recipe.id;
          await refuserRecette(id, { definitif: false });
          offrirAnnuler(t('gouts.moinsFait', 'Ce plat sera proposé moins souvent'), null, () => effacerRefus(id));
        },
      },
      // Ne plus proposer : refus définitif et autre plat tout de suite ; Annuler rétablit les deux.
      never: {
        icon: 'close-circle-outline',
        label: t('gouts.jamais', 'Ne plus proposer'),
        onPress: async () => {
          const id = recipe.id;
          const prev = m.plan;
          await refuserRecette(id, { definitif: true });
          try {
            await m.swap(meal.key, undefined);
          } catch {}
          offrirAnnuler(t('gouts.jamaisFait', 'Ce plat ne vous sera plus proposé'), prev, () => effacerRefus(id));
        },
      },
      remove: {
        icon: 'trash-outline',
        label: t('parcours.removeMeal'),
        danger: true,
        onPress: () =>
          Alert.alert(
            t('parcours.removeMeal'),
            t('week.removeMealConfirm', 'Ce repas devient libre. Vous pourrez reprendre une recette à tout moment.'),
            [
              { text: t('common.cancel'), style: 'cancel' },
              { text: t('parcours.removeMeal'), style: 'destructive', onPress: () => m.setFree(meal.key, true) },
            ]
          ),
      },
    };
    return {
      titre: texts.recipeTitle(recipe.id),
      actions: menuRepasCles({ side: sideOk, gouts: !recipe.custom }).map((k) => ({ key: k, ...defs[k] })),
    };
  })();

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
  calendrierRef.current = ajouterAuCalendrier;

  const renderMeal = (meal) => {
    if (!meal) return null;
    const recipe = meal.recipeId ? recipeById.get(meal.recipeId) : null;
    const price = costs[meal.key];
    const side = recipe ? mealSide(meal, recipeById) : null;
    const idea = recipe && !side ? sideIdeas[meal.key] : null;
    const dejaLa = recipe && !meal.leftoverOf ? alimentsUtilises(recipe, fridgeTest) : [];
    const card = (
      <MealCard
        key={meal.key}
        meal={meal}
        recipe={recipe}
        title={recipe ? texts.recipeTitle(recipe.id) : ''}
        ingredients={ingredients}
        priceText={t('week.perPerson', { price: formatEur(price || 0, lang) })}
        people={personnesAuRepas(m.profile, meal)}
        onGuests={() => setGuestsKey(meal.key)}
        onMore={() => setMealMenuKey(meal.key)}
        guestsText={guestsText(m.profile, meal, t)}
        priceLevel={priceLevel(price)}
        mainText={
          recipe
            ? mainIngredientKeys(recipe, ingredients, 3)
                .map((k) => texts.ingredientName(k))
                .join(', ')
            : ''
        }
        chezVousText={
          dejaLa.length
            ? t('chezVous.utilise', {
                noms: dejaLa.map((k) => texts.ingredientName(k)).join(', '),
                defaultValue: 'Utilise : {{noms}} (déjà chez vous)',
              })
            : ''
        }
        reasonText={recipe ? raisons[meal.key] || '' : ''}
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

  // ── Accueil : héros Ce soir ──
  // Une seule action pleine : Cuisiner (mode cuisine du repas), Reprendre si la cuisine est commencée,
  // Voir la recette si le repas est déjà coché « Mangé ». « Envie d'autre chose ? » reste un lien discret.
  const soirDate = soir ? dateDuRepas(plan.weekStart, soir.day) : null;
  const soirMange =
    !!(soir && soirDate && elan.suivi) && repasMange(elan.suivi, soirDate, `menu:${soir.key}`, soir.recipeId);
  // Reste ou plat préparé en lot : déjà cuisiné, on ne relance pas le mode cuisine (comme reminders.js et batch.js).
  const soirDejaCuisine = !!(soir && (soir.leftoverOf || soir.batchOf));
  const cuisinerSoir = () => {
    if (!soir || !soirRecipe) return;
    if (!onCook || soirDejaCuisine) {
      onOpenRecipe(soir.recipeId, soir.key);
      return;
    }
    const base = soir.cookPersons > soir.persons + 0.01 ? soir.cookPersons : soir.persons;
    const sc = recipePortionScale(m.profile, soirRecipe);
    const persons = sc === 1 ? base : Math.round(base * sc * 100) / 100;
    onCook(soir.recipeId, persons, { mealKey: soir.key, ...(enCours === 'pasAPas' ? { pasAPas: true } : null) });
  };
  const soirAction = soirMange || soirDejaCuisine
    ? { icon: 'book-outline', label: t('accueilSemaine.heros_voir'), onPress: () => onOpenRecipe(soir.recipeId, soir.key) }
    : enCours
      ? { icon: 'play', label: t('accueilSemaine.heros_reprendre'), onPress: cuisinerSoir }
      : { icon: 'flame', label: t('accueilSemaine.heros_cuisiner'), onPress: cuisinerSoir };
  const heros =
    soir && soirRecipe ? (
      <HerosCeSoir
        recipe={soirRecipe}
        ingredients={ingredients}
        kicker={t('accueilSemaine.section_ceSoir')}
        titre={texts.recipeTitle(soirRecipe.id)}
        sous={[
          soirRecipe.timeMin > 0 ? dureeTexte(t, soirRecipe.timeMin) : '',
          t('week.persons', {
            count: personnesAuRepas(m.profile, soir) > 0
              ? personnesAuRepas(m.profile, soir)
              : Math.max(1, Math.round(Number(soir.persons) || 1)),
          }),
          costs[soir.key] > 0 ? t('week.perPerson', { price: formatEur(costs[soir.key], lang) }) : '',
        ]
          .filter(Boolean)
          .join(' · ')}
        onOpen={() => onOpenRecipe(soir.recipeId, soir.key)}
        action={soirAction}
        lien={!soirMange && peutEchanger(plan, soir) ? { label: t('ceSoir.other'), onPress: () => setCeSoirOpen(true) } : null}
        anime={anime}
      />
    ) : (
      <HerosCeSoir
        kicker={t('accueilSemaine.section_ceSoir')}
        titre={t('accueilSemaine.heros_rien')}
        action={onOpenExpress ? { icon: 'flash-outline', label: t('express.open'), onPress: onOpenExpress } : null}
        anime={anime}
      />
    );

  // ── Accueil : ruban d'élan (série de semaines, anneau repas faits / prévus, message, partage) ──
  const partageElan = t('accueilSemaine.partage_message', { count: elan.total });
  const ruban = (
    <RubanElan
      t={t}
      cleFete="menus-objectif"
      resume={{ semaines: elan.semaines, seances: elan.faits, objectif: elan.prevus }}
      objectifVide={elan.prevus === 0}
      lundi={elan.lundi}
      today={elan.today}
      anime={anime}
      reduit={reduit !== false}
      lecture={false}
      textes={{
        message: elan.message,
        unite: t('accueilSemaine.ruban_unite', { count: elan.semaines }),
        lancez: t('accueilSemaine.ruban_lancez'),
        accrocheZero: t('accueilSemaine.ruban_accroche'),
        uniteAnneau: t('accueilSemaine.ruban_anneau'),
        a11y: t('accueilSemaine.ruban_a11y', { count: elan.semaines, n: elan.faits, goal: elan.prevus }),
      }}
      partageVisible={elan.faits > 0 || elan.semaines > 0}
      partageLabel={t('accueilSemaine.partager')}
      partageMessage={`${partageElan}\n${t('share.signature')}`}
    />
  );

  // ── Accueil : deux grandes tuiles, puis les pastilles (promos, anti-gaspi, Ce que j'ai déjà) ──
  const nCourses = partage.aAcheter.length;
  const tuiles = [
    onOpenShop
      ? {
          cle: 'courses',
          icone: 'cart-outline',
          titre: t('accueilSemaine.tuile_courses'),
          sous: nCourses
            ? t('accueilSemaine.tuile_courses_sous', { count: nCourses })
            : t('accueilSemaine.tuile_courses_vide'),
          badge: nCourses ? String(nCourses) : null,
          onPress: onOpenShop,
        }
      : null,
    onOpenExpress
      ? {
          cle: 'express',
          icone: 'flash-outline',
          titre: t('accueilSemaine.tuile_express'),
          sous: t('accueilSemaine.tuile_express_sous'),
          onPress: onOpenExpress,
        }
      : null,
  ].filter(Boolean);
  const nChezVous = clesChezVous(m.fridge, m.profile && m.profile.pantry).length;
  const nGaspi = antiGaspi && antiGaspi.bandeauVisible ? antiGaspi.items.length : 0;
  const pastilles = [
    {
      cle: 'regler',
      icone: reglagesOuverts ? 'chevron-up' : 'options-outline',
      label: t('accueilSemaine.puce_regler'),
      onPress: () => setReglagesOuverts((v) => !v),
    },
    nPromos > 0 && onOpenShopRecipes
      ? {
          cle: 'promos',
          icone: 'pricetag-outline',
          label: t('accueilSemaine.puce_promos'),
          a11y: t('accueil.promos', { count: nPromos }),
          badge: String(nPromos),
          onPress: onOpenShopRecipes,
        }
      : null,
    nGaspi
      ? {
          cle: 'antigaspi',
          icone: 'hourglass-outline',
          label: t('accueilSemaine.puce_antigaspi'),
          a11y: t('gouts.antigaspi.titre', 'Produits à utiliser vite'),
          badge: String(nGaspi),
          onPress: () => setAntiGaspiOpen(true),
          onFermer: antiGaspi.fermerAujourdhui,
          fermerLabel: t('common.close'),
        }
      : null,
    {
      cle: 'chezVous',
      icone: 'basket-outline',
      label: t('chezVous.titre'),
      badge: nChezVous ? String(nChezVous) : null,
      onPress: () => setChezVousOpen(true),
    },
  ].filter(Boolean);

  // ── Accueil : bande des chiffres de la semaine (budget estimé mis en avant, recettes, repas faits, courses) ──
  const chiffres = [
    {
      cle: 'budget',
      valeur: isolerPrix(formatEur(b.estimated || 0, lang), lang),
      label: t('week.estimated'),
      a11y: `${t('week.estimated')} ${formatEur(b.estimated || 0, lang)}. ${t('week.budgetChange')}`,
      avant: true,
      onPress: openBudget,
    },
    {
      cle: 'recettes',
      valeur: String(recipeMeals.length),
      label: t('navCourt.discover'),
      a11y: t('parcours.recipes', { count: recipeMeals.length }),
    },
    {
      cle: 'faits',
      valeur: `${elan.faits}/${elan.prevus}`,
      label: t('accueilSemaine.ruban_anneau'),
    },
    onOpenShop
      ? {
          cle: 'courses',
          valeur: String(nCourses),
          label: t('accueilSemaine.tuile_courses'),
          a11y: nCourses
            ? t('accueilSemaine.tuile_courses_sous', { count: nCourses })
            : t('accueilSemaine.tuile_courses_vide'),
          onPress: onOpenShop,
        }
      : null,
  ];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={defilement}
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        scrollEnabled={defilable}
      >
        {barreOnglets}
        <EnTete
          titre={t('week.title')}
          sousTitre={weekLabel(plan.weekStart, lang, t)}
          onRetour={onBack && !directe ? onBack : undefined}
          retourLabel={t('common.back')}
          compact={compact}
          actions={[plusAction]}
          style={s.enTete}
        />
        {genError ? (
          <ErrorBox text={t('week.error')} onRetry={() => m.generate()} retryLabel={t('common.retry')} />
        ) : null}
        {carteReprise}

        {/* CE SOIR : héros sombre (surtitre CE SOIR dans la carte), une seule action pleine (Cuisiner ou Reprendre),
            puis la bande sombre des chiffres de la semaine en ronds. */}
        <Entree index={0} jouer={entree}>
          <View style={carteReprise ? s.herosApresReprise : null}>
            {heros}
            <BandeSemaine items={chiffres} />
          </View>
        </Entree>

        {/* MES REPAS : réglages, nombre de recettes, alertes, jours et cartes repas (tout ce qu'il y avait). */}
        <View
          onLayout={(e) => {
            repasY.current = e.nativeEvent.layout.y;
          }}
        >
          <SectionAccueil titre={t('accueilSemaine.section_repas')}>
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
                  style={[s.btn, s.btnCarte, s.btnNoir]}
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
                  style={[s.btn, s.btnCarte, s.btnNoir]}
                />
              </View>
            ) : null}
            {warn && warn.code !== 'over_budget' ? (
              <ErrorBox text={t(`week.warn.${warn.code}`)} />
            ) : null}
            <View style={s.pills}>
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
            {/* « Ce soir, A ou B ? » : sous les repas du jour (le premier repas reste visible sans défiler). */}
            {hasMeals ? (
              <DuelCarte
                ctx={{
                  plan,
                  profile: m.profile,
                  fridge: m.fridge,
                  favorites: m.favorites,
                  cooked: m.cooked,
                  ingredients,
                  // liste fermée (le moteur ne parcourt pas l'index des recettes générées)
                  recettes: Array.isArray(m.recipes) ? m.recipes : [],
                }}
                recipeById={recipeById}
                texts={texts}
                ingredients={ingredients}
                style={{ marginTop: 4 }}
              />
            ) : null}
          </SectionAccueil>
        </View>

        {/* Raccourcis (design B, 16/12) : sous les repas du jour, les deux tuiles Mes courses et Idée express, puis les
            pastilles ; « Régler ma semaine » déplie foyer, régime, goûts, équipement et nombre de recettes. */}
        <Entree index={1} jouer={entree}>
          <View style={s.raccourcis}>
            {tuiles.length ? <Raccourcis items={tuiles} /> : null}
            <PastillesSemaine items={pastilles} />
            {reglagesOuverts ? (
              <View style={s.reglages}>
                <SettingsBar profile={m.profile} onOpen={setSettingsKind} compact />

                {/* Nombre de recettes (le chiffre n'apparaît qu'une fois, dans le compteur). Le libellé dit ce que fait le
                    bouton : « Choisir un plat » (plat du premier repas libre) s'il en reste un, sinon « Repas de la
                    semaine » (même titre que la fenêtre ouverte). Bouton secondaire : un seul bouton plein par écran. */}
                <View style={s.countRow}>
                  <Stepper
                    value={recipeMeals.length}
                    min={0}
                    max={plan.meals.length}
                    onChange={onCount}
                    format={(v) => t('parcours.recipes', { count: v })}
                    label={t('parcours.recipes', { count: recipeMeals.length })}
                  />
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={onAdd}
                    style={s.addBtn}
                    accessibilityRole="button"
                    accessibilityLabel={openMeals.length ? undefined : t('parcours.sheet.repas', 'Repas de la semaine')}
                  >
                    <Ionicons name={openMeals.length ? 'add' : 'calendar-outline'} size={16} color={T.ink} />
                    <Text style={s.addBtnTxt} numberOfLines={1}>
                      {openMeals.length
                        ? t('week.choisirPlat', 'Choisir un plat')
                        : t('week.mesRepas', 'Mes repas')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </View>
        </Entree>

        {/* MON ÉLAN : semaines d'affilée avec un repas fait maison, anneau repas faits / prévus, message. */}
        <Entree index={2} jouer={entree}>
          <SectionAccueil titre={t('accueilSemaine.section_elan')}>{ruban}</SectionAccueil>
        </Entree>

        <MedaillesMenus medailles={elan.medailles} obtenues={elan.obtenues} t={t} lang={lang} />

        {/* BUDGET ET COURSES : budget estimé, jauge, fait maison et économie (même carte, restylée). */}
        <SectionAccueil titre={t('accueilSemaine.section_budget')}>
          {/* Carte « argent » compacte : une ligne « Budget estimé  65,16 € / 80,00 € » (touchée = changer le budget),
              une jauge fine, l'alerte de dépassement si besoin, puis l'économie en une ligne (détail dans sa fenêtre). */}
          <View style={s.gauge}>
            <View style={s.gaugeTop}>
              <Text style={[s.gaugeLabel, s.gaugeLabelLigne]} numberOfLines={1}>{t('week.estimated')}</Text>
              {target ? (
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={openBudget}
                  style={s.gaugeEdit}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('week.estimated')} ${formatEur(b.estimated || 0, lang)}, ${t('week.budget')} ${formatEur(target, lang)}. ${
                    over
                      ? t('week.overBudget', { amount: formatEur(b.estimated - target, lang) })
                      : t('week.underBudget', {
                          amount: formatEur(Math.max(0, target - (b.estimated || 0)), lang),
                        })
                  }. ${t('week.budgetChange')}`}
                  hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                >
                  <Text style={s.gaugeMontant} numberOfLines={1}>
                    <Text style={over ? { color: ETATS.alerte.texte } : null}>
                      {isolerPrix(formatEur(b.estimated || 0, lang), lang)}
                    </Text>
                    <Text style={s.gaugeSur}>{` / ${isolerPrix(formatEur(target, lang), lang)}`}</Text>
                  </Text>
                  <Ionicons name="pencil" size={12} color={T.muted} style={{ marginLeft: 6 }} />
                </TouchableOpacity>
              ) : (
                <View style={s.gaugeEdit}>
                  <Text style={s.gaugeMontant} numberOfLines={1}>
                    {isolerPrix(formatEur(b.estimated || 0, lang), lang)}
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={openBudget}
                    style={[s.gaugeNoBudget, s.gaugeEdit, { marginLeft: 8 }]}
                    accessibilityRole="button"
                    accessibilityLabel={t('week.budgetChange')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={s.gaugeNoBudgetTxt} numberOfLines={1}>{t('week.noBudget')}</Text>
                    <Ionicons name="pencil" size={12} color={T.muted} style={{ marginLeft: 4 }} />
                  </TouchableOpacity>
                </View>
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
                        // dépassé : même orange d'alerte que le texte « au-dessus du budget », jamais vert
                        backgroundColor: over ? ETATS.alerte.texte : MARCHE.accent,
                      },
                    ]}
                  />
                </View>
                {over ? (
                  <TexteEquilibre style={[s.gaugeNote, { color: ETATS.alerte.texte }]}>
                    {t('week.overBudget', { amount: formatEur(b.estimated - target, lang) })}
                  </TexteEquilibre>
                ) : null}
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
            {/* Fait maison (« Je le fais ») : la recette maison est de la semaine ; touchée, elle s'ouvre. */}
            {m.shopping && Array.isArray(m.shopping.made)
              ? m.shopping.made.map((x) => (
                  <TouchableOpacity
                    key={`fait-${x.key}`}
                    activeOpacity={0.7}
                    onPress={() => onOpenRecipe(x.recipeId)}
                    style={s.eco}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="restaurant-outline"
                      size={16}
                      color={T.brandDark}
                      style={s.ecoIcon}
                    />
                    <Text style={s.ecoTitre} numberOfLines={1}>
                      {t('faitMaison.ligne', { name: texts.recipeTitle(x.recipeId) })}
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color={T.muted} style={s.ecoInfo} />
                  </TouchableOpacity>
                ))
              : null}
            {/* Économie estimée : une ligne dans la même carte ; touchée, sa fenêtre donne le détail et la méthode. */}
            {economie ? (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setEconomieInfo(true)}
                style={s.eco}
                accessibilityRole="button"
                accessibilityLabel={`${t('economie.titre', { montant: formatEur(economie.economie, lang) })}. ${t('economie.infoTitre')}`}
              >
                <Ionicons name="leaf-outline" size={16} color={T.brandDark} style={s.ecoIcon} />
                <Text style={s.ecoTitre} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                  {isolerPrix(t('economie.titre', { montant: formatEur(economie.economie, lang) }), lang)}
                </Text>
                <Ionicons name="information-circle-outline" size={18} color={T.muted} style={s.ecoInfo} />
              </TouchableOpacity>
            ) : null}
          </View>
        </SectionAccueil>
      </ScrollView>

      <View style={s.bar}>
        <PrimaryButton
          icon="cart"
          label={
            listState.kind === 'already'
              ? t('shop.alreadyAdded')
              : listState.kind === 'delta'
                ? t('shop.addDelta', { count: listState.count })
                : t('shop.addWeek', { count: m.activeLines.length })
          }
          disabled={!hasMeals || !m.shopping || m.activeLines.length === 0}
          loading={sending}
          onPress={onValidate}
          style={[s.btn, s.btnNoir]}
        />
      </View>

      {chezVousOpen ? (
        <DejaChezVousFeuille
          menuKeys={(m.activeLines || []).map((l) => l.key)}
          onClose={() => setChezVousOpen(false)}
          onRecompose={hasMealsMenu ? regenerate : undefined}
        />
      ) : null}
      {aAcheterOpen ? (
        <AAcheterFeuille
          aAcheter={partage.aAcheter}
          dejaLa={partage.dejaLa}
          onClose={() => setAAcheterOpen(false)}
          onConfirm={onConfirmAAcheter}
        />
      ) : null}
      {antiGaspiOpen ? (
        <AntiGaspiFeuille
          antiGaspi={antiGaspi}
          onClose={() => setAntiGaspiOpen(false)}
          onOpenRecipe={(id) => onOpenRecipe(id)}
        />
      ) : null}
      {swapKey ? (
        <SwapSheet
          mealKey={swapKey}
          onClose={() => setSwapKey(null)}
          onSwapped={onSwapped}
        />
      ) : null}
      {ceSoirOpen && soir ? (
        <CeSoirSheet
          mealKey={soir.key}
          today={todayIdx}
          costs={costs}
          exclude={badKeys}
          onClose={() => setCeSoirOpen(false)}
        />
      ) : null}
      {settingsKind ? (
        <SettingsSheet
          kind={settingsKind}
          ouvert={focused}
          onClose={() => setSettingsKind(null)}
          onRegenerate={regenerate}
        />
      ) : null}
      {waiting ? <ComposingScreen profile={m.profile} /> : null}
      {guestsKey ? <GuestsSheet mealKey={guestsKey} onClose={() => setGuestsKey(null)} /> : null}
      {budgetOpen ? <BudgetSheet onClose={() => setBudgetOpen(false)} /> : null}
      {economieInfo ? (
        <EconomieSheet
          onClose={() => setEconomieInfo(false)}
          resume={
            economie
              ? isolerPrix(t('economie.titre', { montant: formatEur(economie.economie, lang) }), lang)
              : null
          }
          detail={
            economie
              ? isolerPrix(
                  t('economie.detail', {
                    maison: formatEur(economie.coutParPers, lang),
                    dehors: formatEur(economie.prixDehors, lang),
                  }),
                  lang
                )
              : null
          }
        />
      ) : null}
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
      ) : m.retraitCourses && !waiting ? (
        <ToastAnnuler
          key={m.retraitCourses.at}
          message={t('courses.retires', { count: m.retraitCourses.n })}
          onFin={m.finRetraitCourses}
        />
      ) : null}
      {added ? (
        <AddedSheet
          result={added}
          listName={addedName}
          onClose={() => setAdded(null)}
          onSeeList={() => goList('myList')}
          onBuy={goAcheter}
        />
      ) : null}
      {menuSheet}
      {mealMenu ? (
        <FeuilleActions
          titre={mealMenu.titre}
          actions={mealMenu.actions}
          onClose={() => setMealMenuKey(null)}
        />
      ) : null}
      {sideKey ? <SidePickSheet mealKey={sideKey} onClose={() => setSideKey(null)} /> : null}
    </View>
  );
}

const s = creerStyles(() => ({
  raccourcis: { marginTop: 4, marginBottom: 8 },
  reglages: { marginTop: 12 },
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
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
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
    padding: 12,
    marginTop: 12,
    gap: 8,
  },
  nextTxt: { color: T.brandDark, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  scroll: { paddingHorizontal: TAILLES.marge, paddingBottom: 16 },
  // En-tête « Ma semaine » : 12 avant le premier bloc (carte de reprise ou CE SOIR).
  enTete: { marginBottom: 8 },
  // La barre d'onglets garde sa largeur : la marge de la page est annulée.
  barreOnglets: { marginHorizontal: -TAILLES.marge },
  // Carte de reprise de Ma semaine : la section CE SOIR qui suit porte l'écart de 24 (comme entre sections).
  repriseCarte: { marginBottom: 0 },
  // Héros CE SOIR (son surtitre est dans la carte) : 24 sous la carte de reprise, comme entre sections.
  herosApresReprise: { marginTop: 24 },
  // État vide (ouverture directe) : en-tête en haut, contenu centré verticalement dans la hauteur libre.
  vide: { flexGrow: 1 },
  // Collé sous le titre, comme la semaine remplie (centré, il laissait un grand vide au-dessus de Ce soir).
  videCentre: { paddingBottom: 16 },
  // Cartes de l'accueil : rayon 20, sans bordure, ombre douce (mêmes cartes que l'accueil Muscu).
  videCarte: {
    backgroundColor: MARCHE.card,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    gap: 12,
    ...OMBRE_CARTE,
  },
  herosCompte: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: MARCHE.card,
  },
  videBudget: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  videBudgetTitre: { fontSize: 15, fontWeight: '700', color: T.ink, lineHeight: 20 },
  videBudgetSous: { fontSize: 13, color: T.muted, marginTop: 2 },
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
  gauge: {
    backgroundColor: MARCHE.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...OMBRE_CARTE,
  },
  tuiles: { marginTop: 12 },
  gaugeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 22 },
  gaugeLabelLigne: { flexShrink: 1, marginRight: 12 },
  gaugeMontant: { flexShrink: 0, fontSize: 17, fontWeight: '800', color: T.ink, fontVariant: ['tabular-nums'] },
  gaugeSur: { fontSize: 15, fontWeight: '600', color: T.muted },
  gaugeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  gaugeNoBudget: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.puce,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  gaugeEdit: { flexDirection: 'row', alignItems: 'center' },
  gaugeNoBudgetTxt: { ...TYPO.boutonPetit, color: T.muted },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: T.subtle,
    marginTop: 8,
    overflow: 'hidden',
  },
  fill: { height: 4, borderRadius: 2 },
  gaugeNote: { fontSize: 13, fontWeight: '700', color: T.brandDark, marginTop: 8 },
  gaugeFoot: { fontSize: 12, color: T.muted, marginTop: 8, lineHeight: 17 },
  // Économie : une ligne fine sous la jauge (sans filet), toute la ligne reste touchable.
  eco: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 24,
    marginTop: 8,
  },
  ecoIcon: { marginRight: 8 },
  ecoTitre: { flex: 1, fontSize: 13, fontWeight: '700', color: T.brandDark },
  ecoInfo: { marginLeft: 8 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.accentSoft,
    borderRadius: RAYON.carte,
    padding: 12,
    marginTop: 12,
  },
  bannerTxt: { flex: 1, fontSize: 13, color: ETATS.alerte.texte, fontWeight: '600', marginHorizontal: 8 },
  bannerAct: { fontSize: 13, fontWeight: '600', color: ETATS.alerte.texte, textDecorationLine: 'underline' },
  pills: { flexDirection: 'row', marginTop: 12, gap: 4 },
  // Jour en rond verrouillé (largeur = hauteur), points des repas en dessous ; jour actif plein vert fluo.
  pill: { flex: 1, minWidth: 0, alignItems: 'center' },
  pillRond: {
    width: TAILLES.boutonPetit,
    height: TAILLES.boutonPetit,
    minWidth: TAILLES.boutonPetit,
    borderRadius: TAILLES.boutonPetit / 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 1,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
  },
  pillOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  pillTxt: { ...TYPO.boutonPetit, alignSelf: 'stretch', textAlign: 'center', color: T.muted },
  pillTxtArabe: { fontSize: 12 },
  pillDots: { flexDirection: 'row', marginTop: 5 },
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
    top: 2,
    right: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
    backgroundColor: T.brand,
  },
  alert: {
    backgroundColor: T.dangerSoft,
    borderRadius: RAYON.carte,
    padding: 12,
    marginTop: 12,
    gap: 8,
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
    paddingVertical: 8,
  },
  badHeadTxt: { flex: 1, marginLeft: 8, fontSize: 13, fontWeight: '600', color: T.danger },
  pillAlert: {
    position: 'absolute',
    top: 1,
    left: 1,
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
    marginTop: 12,
    marginBottom: 8,
  },
  dayTitleCompact: { fontSize: 18, marginTop: 8, marginBottom: 4 },
  composing: { fontSize: 13, color: T.muted, marginBottom: 8, fontWeight: '600' },
  countRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    rowGap: 8,
    columnGap: 12,
  },
  // flexGrow : sur la même ligne que le compteur, le bouton prend la place restante ; s'il ne tient pas
  // (langue longue, petit écran), il passe seul en dessous sur toute la largeur, texte centré.
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    flexShrink: 1,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
  },
  addBtnTxt: { color: T.ink, ...TYPO.boutonPetit, marginLeft: 8, flexShrink: 1 },
  dayNutri: { fontSize: 13, color: T.muted, marginBottom: 8, lineHeight: 17 },
  none: { fontSize: 15, color: T.muted, textAlign: 'center', paddingVertical: 16 },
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
  // Bouton principal dans une carte (alerte, semaine suivante) : 48 ; la barre basse garde 52.
  btnCarte: { height: 48, minHeight: 48 },
  btnNoir: { backgroundColor: MARCHE.accent },
  barLink: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingVertical: 8 },
  barLinks: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: 24 },
  barLinkTxt: { ...TYPO.boutonPetit, color: T.muted },
}));
