// Fiche recette : photo (croix, cœur, menu ⋯), titre et note, infos, portions, ingrédients cochables, étapes ;
// boutiques, accompagnement, nutrition et note perso en sections repliables ; barre basse à action unique.
import React, { memo, useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Share,
  useWindowDimensions,
  DeviceEventEmitter,
  Alert,
  Platform,
  ActivityIndicator,
  AppState,
} from 'react-native';
import { prefillProducts } from '../../lib/menus/listBridge';
import { Ionicons } from '../ui/IoniconsSens';
import {
  scaleIngredients,
  formatEur,
  recipeNutrition,
  normalizeLang,
  readMyLists,
  headsFor,
  portionsForHeads,
} from '../../lib/menus';
import { needsSide, mealSide, withSideNutrition, mealTargetOf } from '../../lib/menus/sides';
import { recipePortionScale, activeMembers } from '../../lib/menus/needs';
import { recipeHasAlcohol } from '../../lib/menus/allergens';
import { testeurFrigo } from '../../lib/menus/dejaChezVous';
import { isMondeId } from '../../lib/menus/catalog';
import { useMinuteursEtapes, PuceMinuteur } from './gouts/MinuteurEtape';
import { jouerSon } from '../../lib/natif/sons';
import NoteRapide from './gouts/NoteRapide';
import useNotePrivee from './gouts/useNotePrivee';
import { dureesEtapes, resumePortion } from './gouts/logique';
import { T, SERIF, TAILLES } from './theme';
import { MARCHE, RAYON, TYPO } from '../ui/marche';
import { Chip, PrimaryButton, Stepper, Field, Empty, RoundIcon } from './ui';
import RecipeVisual, { IngredientThumb } from './RecipeVisual';
import {
  AddedSheet,
  PlanPickSheet,
  PickProductsSheet,
  Sheet,
  SubstituteSheet,
  FaitMaisonSheet,
  CarnetsSheet,
  FeuilleActions,
  warningList,
} from './Sheets';
import {
  appliquerSubstitutions,
  substitutsDe,
  cleanSubstitutions,
  choisirSubstitution,
  substituerLigne,
  etiquettesRemplacant,
} from '../../lib/menus/substitutions';
import { nomAvecQualite, qualiteDe, qualitesDe } from '../../lib/menus/qualites';
import { loadSubstitutions, updateSubstitutions } from '../../lib/menus/storage';
import { recettesMaisonDe, recetteChoisie } from '../../lib/menus/faitMaison';
import { useMenus, conflictList } from './MenusContext';
import useT from './useT';
import useKeyboardLift from './useKeyboardLift';
import { texteRemplacements } from './cuisine/remplacements';
import { substituerRecette } from '../../lib/menus/coursesFoyer';
import useRecipeSteps, { StepsPending } from './useRecipeSteps';
import { matchLines } from '../../lib/menus/pearl';
import { getTexts } from '../../lib/menus/recipes';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import { isolerPrix } from './MealCard';
import { usePearlShops } from './usePearl';
import { requestOpenShop } from '../../lib/openShop';
import { ficheInfos } from '../../lib/menus/ficheInfos';
import { etiquettesCuisinees, etiquettesRompues, prepareElig, remplacantsAcceptes } from '../../lib/menus/pool';
import { CASHER, estCasher } from '../../lib/menus/casher';
import { versionPour, versionsDe } from '../../lib/menus/variantes';
import { recipeLink, withLink } from '../../lib/menus/partage';
import { allerA, ROUTE_ACHETER, SEGMENT_COMPARER, SOURCE_LISTE } from '../../app/onglets';
import { acheterIngredients, messageAchat } from '../../lib/menus/acheterIngredients';
import {
  priceLevel,
  recipeNutriGrade,
  inSeason,
  stepIngredient,
  weekMealOf,
} from '../../lib/menus/parcours';
import useAvisRecette from './avis/useAvisRecette';
import { NoteEnTete, AvisSection } from './avis/AvisSection';
import { AvisSheet } from './avis/AvisSheet';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { FaireOuAcheter, AcheterToutFaitSheet } from './FaireOuAcheter';
import { estAchetable, termeAchat } from '../../lib/menus/toutFait';
import { dureeTexte, phraseDuree } from '../../lib/menus/duree';

// Ajout à la semaine : écran du calendrier chargé au premier ajout seulement.
const AddToWeekSheet = (props) => {
  const Feuille = require('./MonthScreen').AddToWeekSheet;
  return <Feuille {...props} />;
};

// Section repliable de la fiche : en-tête touchable (titre + chevron), contenu monté seulement une fois ouvert.
const Repli = memo(function Repli({ titre, ouvert: ouvertInitial, children }) {
  const [ouvert, setOuvert] = useState(!!ouvertInitial);
  return (
    <View style={s.side}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => setOuvert((o) => !o)}
        style={s.repliTete}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        accessibilityLabel={titre}
      >
        <Text style={[s.sideTitle, { flex: 1 }]} numberOfLines={2}>
          {titre}
        </Text>
        <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={18} color={T.muted} />
      </TouchableOpacity>
      {ouvert ? children : null}
    </View>
  );
});

// Infos pratiques de la fiche : seules les valeurs établies (non null) sont affichées.
function FicheInfos({ fiche, t, name }) {
  const rows = [];
  const tm = fiche.times;
  if (tm) {
    const parts = [
      phraseDuree(t, 'fiche.prep', 'duree.prep', { n: tm.prep }),
      phraseDuree(t, 'fiche.cookTime', 'duree.cuissonFiche', { n: tm.cook }),
    ];
    if (tm.rest > 0) parts.push(phraseDuree(t, 'fiche.rest', 'duree.repos', { n: tm.rest }));
    rows.push({ key: 'time', text: [parts.join(' · ')] });
  }
  if (fiche.utensils.length)
    rows.push({
      key: 'ut',
      label: t('fiche.utensils'),
      text: [fiche.utensils.map((u) => t(`fiche.utensil.${u}`)).join(t('fiche.listSep'))],
    });
  if (fiche.pantry.length)
    rows.push({
      key: 'pantry',
      label: t('fiche.pantry'),
      text: [fiche.pantry.map(name).join(t('fiche.listSep'))],
    });
  const a = fiche.allergens;
  if (a) {
    const list = (keys) => keys.map((k) => t(`fiche.allergen.${k}`)).join(t('fiche.listSep'));
    const text = [
      a.contains.length
        ? t('fiche.contains', { list: list(a.contains) })
        : t('fiche.allergensNone'),
    ];
    if (a.mayContain.length) text.push(t('fiche.mayContain', { list: list(a.mayContain) }));
    rows.push({ key: 'alg', label: t('fiche.allergens'), text, note: t('fiche.allergensNote') });
  }
  if (fiche.storage)
    rows.push({
      key: 'keep',
      label: t('fiche.storage'),
      text: [
        t('fiche.keepDays', { count: fiche.storage.fridgeDays }) +
          (fiche.storage.freezable ? ` ${t('fiche.freezable')}` : ''),
      ],
    });
  const plus = [];
  if (fiche.vegPerPortion) plus.push(t('fiche.veg', { g: fiche.vegPerPortion }));
  if (fiche.cuisine)
    plus.push(t('fiche.cuisine', { name: t(`discover.cuisines.${fiche.cuisine}`) }));
  if (plus.length) rows.push({ key: 'plus', text: plus });
  if (!rows.length) return null;
  return (
    <View style={s.side}>
      <Text style={s.sideTitle}>{t('fiche.title')}</Text>
      {rows.map((r) => (
        <View key={r.key} style={s.ficheRow}>
          {r.label ? <Text style={s.ficheLab}>{r.label}</Text> : null}
          {r.text.map((x, i) => (
            <Text key={i} style={s.ficheTxt}>
              {x}
            </Text>
          ))}
          {r.note ? <TexteEquilibre style={s.nutriNote}>{r.note}</TexteEquilibre> : null}
        </View>
      ))}
    </View>
  );
}

// Tableau des valeurs nutritionnelles (table Ciqual) : par portion, et pour 100 g quand le poids est sûr.
// Une ligne sans valeur établie n'est pas affichée.
const NUTRI_ROWS = [
  ['energy', null],
  ['fat', 'lipides'],
  ['saturates', 'satures'],
  ['carbs', 'glucides'],
  ['sugars', 'sucres'],
  ['fibre', 'fibres'],
  ['protein', 'proteines'],
  ['salt', 'sel'],
];
// Virgule décimale selon la langue, comme les quantités (lib/menus/scaling.js) : « 13,8 g » en français.
function dec(x, lang) {
  const s = String(x);
  return ['en', 'ja', 'zh', 'th'].includes(String(lang || 'fr').slice(0, 2))
    ? s
    : s.replace('.', ',');
}
function NutritionTable({ n, t, lang }) {
  const p = n.perPortion;
  const c = n.per100;
  const val = (o, k) => {
    if (!o) return '';
    if (!k) return t('fiche.nutri.energyValue', { kj: o.kj, kcal: o.kcal });
    return o[k] === null ? '' : t('fiche.nutri.gram', { n: dec(o[k], lang) });
  };
  const rows = NUTRI_ROWS.filter(([, k]) => !k || p[k] !== null);
  return (
    <View style={s.nutriTable}>
      <Text style={s.ficheLab}>{t('fiche.nutri.title')}</Text>
      <View style={s.nutriTr}>
        <Text style={s.nutriTd} />
        <Text style={s.nutriTh}>{t('fiche.nutri.perPortion')}</Text>
        {c ? <Text style={s.nutriTh}>{t('fiche.nutri.per100')}</Text> : null}
      </View>
      {rows.map(([lab, k]) => (
        <View key={lab} style={s.nutriTr}>
          <Text style={[s.nutriTd, lab === 'saturates' || lab === 'sugars' ? s.nutriSub : null]}>
            {t(`fiche.nutri.${lab}`)}
          </Text>
          <Text style={s.nutriNum}>{val(p, k)}</Text>
          {c ? <Text style={s.nutriNum}>{val(c, k)}</Text> : null}
        </View>
      ))}
      <TexteEquilibre style={s.nutriNote}>{t('fiche.nutri.source')}</TexteEquilibre>
    </View>
  );
}

// Grand classique en plusieurs versions : celle du régime choisi s'ouvre d'abord, le sélecteur en change sur place.
// Repas de la semaine : la recette prévue s'ouvre telle quelle (ses courses sont faites pour elle) ; une autre version
// se lit hors de ce repas.
export default function RecipeScreen(props) {
  const { recipeById, profile } = useMenus();
  const existe = (x) => !!recipeById.get(x);
  const [id, setId] = useState(() =>
    props.mealKey ? props.id : versionPour(props.id, profile && profile.diets, existe)
  );
  return (
    <FicheRecette
      key={id}
      {...props}
      id={id}
      mealKey={id === props.id ? props.mealKey : undefined}
      versions={versionsDe(id, existe)}
      onVersion={setId}
    />
  );
}

function FicheRecette({
  id,
  versions,
  onVersion,
  mealKey,
  onClose,
  onCook,
  onEdit,
  onOpenRecipe,
  navigation,
}) {
  const t = useT();
  // Petit écran : photo réduite, sinon la recette ne se voit plus.
  const fenetre = useWindowDimensions();
  const compact = fenetre.height < 700;
  // Écran étroit (320 px, ou texte agrandi) : les deux boutons du bas l'un au-dessus de l'autre, libellé entier.
  const m = useMenus();
  const { recipeById, texts, ingredients, lang, profile, plan, favorites, notes, cooked } = m;
  const recipe = recipeById.get(id);
  // titre français : nom à chercher chez les enseignes (sites français) et détection des viennoiseries
  const titreFr = useMemo(() => {
    try {
      return getTexts('fr').recipeTitle(id) || '';
    } catch {
      return '';
    }
  }, [id]);
  const achetable = useMemo(() => estAchetable(recipe, titreFr), [recipe, titreFr]);
  const meal = mealKey && plan ? plan.meals.find((x) => x.key === mealKey) : null;
  // Personnes affichées en têtes (comme la carte du repas) ; les quantités comptent les enfants 0,6.
  const mDay = meal ? meal.day : null;
  const mSlot = meal ? meal.slot : null;
  const foyer = headsFor(profile, mDay, mSlot, meal);
  const [heads, setHeads] = useState(foyer.heads);
  // Repas cuisiné en double pour un reste prévu : on cuisine aussi les parts du reste.
  const cookExtra =
    meal && !meal.leftoverOf && !meal.free && meal.cookPersons > meal.persons + 0.01
      ? meal.cookPersons - meal.persons
      : 0;
  const mealCook = cookExtra ? meal.cookPersons : 0;
  const persons = useMemo(() => {
    if (mealCook && heads === foyer.heads) return mealCook;
    // convives choisis pour ce repas (Pour qui ?) : les portions du repas, tant que le nombre n'est pas changé ici
    if (meal && heads === foyer.heads && (meal.eaters || meal.heads) && meal.persons > 0)
      return Math.round((meal.persons + cookExtra) * 100) / 100;
    return portionsForHeads(profile, mDay, mSlot, heads) + cookExtra;
  }, [profile, mDay, mSlot, heads, mealCook, cookExtra, foyer.heads, meal]);
  // Repas de la semaine : portions ajustées aux besoins des personnes renseignées, comme les Courses et les apports.
  const fitScale = useMemo(
    () => (meal && !meal.free && recipe ? recipePortionScale(profile, recipe) : 1),
    [meal, recipe, profile]
  );
  const fitPersons = fitScale === 1 ? persons : Math.round(persons * fitScale * 100) / 100;
  const kidsShown = Math.min(foyer.children, Math.max(0, heads - foyer.adults));
  // « J'ai déjà » prérempli avec le frigo (Ce que j'ai déjà) : ces ingrédients ne partent pas dans la liste.
  const [have, setHave] = useState(() => {
    const h = {};
    const deja = Array.isArray(m.chezVous) ? m.chezVous : Array.isArray(m.fridge) ? m.fridge : [];
    for (const k of deja) if (typeof k === 'string' && k) h[k] = true;
    return h;
  });
  const [added, setAdded] = useState(null);
  const [addedName, setAddedName] = useState('');
  const [adding, setAdding] = useState(false);
  const [planPick, setPlanPick] = useState(false);
  const [addWeek, setAddWeek] = useState(false);
  const [pickLines, setPickLines] = useState(null);
  const [menu, setMenu] = useState(false);
  // pain, gâteau, viennoiserie : « Le faire moi-même » ou « L'acheter tout fait »
  const [acheterToutFait, setAcheterToutFait] = useState(false);
  const [note, setNoteTxt] = useState(notes[id] || '');
  const noteFocused = useRef(false);
  // Note tapée mais pas encore enregistrée : écrite aussi en quittant la fiche ou l'app (sans « blur »).
  const noteAEnregistrer = useRef(null);
  const enregistrerNote = m.setNote;
  useEffect(() => {
    const ecrire = () => {
      if (noteAEnregistrer.current == null) return;
      enregistrerNote(id, noteAEnregistrer.current);
      noteAEnregistrer.current = null;
    };
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') ecrire();
    });
    return () => {
      sub.remove();
      ecrire();
    };
  }, [id, enregistrerNote]);
  // Android (bord à bord, la fenêtre ne rétrécit pas) : la page remonte au-dessus du clavier (champ de note).
  const racine = useRef(null);
  const leveeClavier = useKeyboardLift(racine, Platform.OS === 'android');
  useEffect(() => setNoteTxt(notes[id] || ''), [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Note arrivée du compte : affichée, sauf si la personne est en train d'écrire.
  useEffect(() => {
    if (!noteFocused.current) setNoteTxt(notes[id] || '');
  }, [notes[id]]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const pearlShops = usePearlShops('product_purchase');
  const lines = useMemo(
    () =>
      recipe
        ? scaleIngredients(recipe, fitPersons, { lang: normalizeLang(lang), ingredients })
        : [],
    [recipe, fitPersons, lang, ingredients]
  );
  // Ingrédients remplacés pour cette recette (« Remplacer ») : mémorisés sur l'appareil, quantités recalculées.
  const [subs, setSubs] = useState({});
  const [subFor, setSubFor] = useState(null);
  // « Je le fais / je l'achète » : ingrédient dont la feuille est ouverte (choix tenu par MenusContext).
  const [faitFor, setFaitFor] = useState(null);
  const [carnetsOpen, setCarnetsOpen] = useState(false);
  // Autre onglet du bas touché : les feuilles se ferment (pas de feuille oubliée au retour).
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) return;
    setMenu(false);
    setSubFor(null);
    setFaitFor(null);
    setCarnetsOpen(false);
    setPlanPick(false);
    setAddWeek(false);
  }, [focused]);
  // Remplacements tenus par MenusContext (mêmes données que les courses) ; relus du disque à l'ouverture
  // si le contexte ne les fournit pas.
  const subsCtx = m.substitutions;
  useEffect(() => {
    if (subsCtx && typeof subsCtx === 'object') {
      setSubs(cleanSubstitutions(subsCtx)[id] || {});
      return undefined;
    }
    let vivant = true;
    setSubs({});
    loadSubstitutions()
      .then((v) => {
        if (vivant) setSubs(cleanSubstitutions(v)[id] || {});
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [id, subsCtx]);
  const updateSub = m.updateSubstitution;
  const choisirSub = useCallback(
    (de, par) => {
      setSubs((cur) => {
        const next = { ...cur };
        if (par) next[de] = par;
        else delete next[de];
        return next;
      });
      setSubFor(null);
      // par MenusContext : les courses de la semaine achètent tout de suite l'ingrédient remplacé
      if (typeof updateSub === 'function') updateSub(id, de, par);
      else updateSubstitutions((cur) => choisirSubstitution(cur, id, de, par)).catch(() => {});
    },
    [id, updateSub]
  );
  const shownLines = useMemo(
    () => appliquerSubstitutions(lines, subs, { lang: normalizeLang(lang) }),
    [lines, subs, lang]
  );
  // Équivalents de chaque ingrédient d'origine que le profil accepte, et celui déjà choisi.
  const profilActuel = m.profile;
  const equivalents = useMemo(() => {
    const e = prepareElig(profilActuel);
    return new Map(
      shownLines.map((l) => {
        const de = l.remplace || l.key;
        const toutes = substitutsDe(de, ingredients);
        const ok = remplacantsAcceptes(toutes, { de, lignes: shownLines, ingredients, profile: e });
        return [de, toutes.filter((o) => ok.includes(o) || o.par === l.key)];
      })
    );
  }, [shownLines, ingredients, profilActuel]);
  // Rappel au-dessus des étapes : leur texte cite encore l'ingrédient d'origine.
  const rappelSubs = useMemo(
    () =>
      texteRemplacements(
        shownLines.filter((l) => l.remplace).map((l) => ({ de: l.remplace, par: l.key })),
        t,
        texts.ingredientName
      ),
    [shownLines, t, texts]
  );
  // Recette telle qu'elle sera cuisinée : allergènes, alerte et prix suivent les remplacements.
  const recetteCuisinee = useMemo(() => substituerRecette(recipe, subs), [recipe, subs]);
  // Recettes maison possibles par ingrédient (jamais la recette ouverte elle-même) et choix « je le fais ».
  const peutFaitMaison = typeof m.updateFaitMaison === 'function';
  const maisonDe = (key) => (peutFaitMaison ? recettesMaisonDe(key, recipeById, id) : []);
  const faitDe = (key) =>
    peutFaitMaison && maisonDe(key).length ? recetteChoisie(m.faitMaison, key, recipeById) : null;
  const pearlRows = useMemo(() => {
    const fr = getTexts('fr');
    const r = matchLines(
      lines.filter((l) => !l.optional),
      pearlShops,
      (k) => fr.ingredientName(k)
    );
    return r.covered.map((key) => ({
      key,
      count: r.byKey[key].count,
      min: r.byKey[key].min,
      shop: r.byKey[key].offers[0].shop,
    }));
  }, [lines, pearlShops]);
  const { costOf } = m;
  // Prix par personne : total des portions cuisinées partagé entre les convives, comme sur la carte du repas.
  const cost = useMemo(() => {
    if (!recipe) return null;
    // Portions non arrondies, comme la carte (sinon 3,27 € ici contre 3,26 € sur la carte).
    const c = costOf(recetteCuisinee, fitScale === 1 ? persons : persons * fitScale);
    return fitScale === 1 || !(persons > 0)
      ? c
      : { ...c, perPerson: Math.round((c.total / persons) * 100) / 100 };
  }, [recipe, recetteCuisinee, fitScale, persons, costOf]);
  const stepsSt = useRecipeSteps(recipe ? id : null, texts);
  // Notes et avis : recettes du catalogue seulement (une recette personnelle n'est vue que de son auteur).
  const avis = useAvisRecette(recipe && !recipe.custom ? id : null);
  const steps = stepsSt.steps;
  // Infos pratiques (allergènes, ustensiles, temps, placard, conservation) : déduites des données, lues
  // dans les étapes françaises quelle que soit la langue ; jamais pour une recette personnelle.
  const fiche = useMemo(() => {
    if (!recipe || recipe.custom) return null;
    try {
      const o = { ingredients, stepsFr: getTexts('fr').recipeSteps(id) };
      const f = ficheInfos(recipe, o);
      if (!f || recetteCuisinee === recipe) return f;
      // Calories et valeurs nutritionnelles : celles de la recette d'origine, toutes ensemble. Seuls les
      // allergènes, le placard et les légumes suivent les remplacements.
      const { allergens, pantry, vegPerPortion } = ficheInfos(recetteCuisinee, o);
      return { ...f, allergens, pantry, vegPerPortion };
    } catch {
      return null;
    }
  }, [recipe, recetteCuisinee, ingredients, id]);
  // Minuteurs touchables des étapes : durée lue dans l'étape (même logique que le mode cuisine).
  const dureesMinuteurs = useMemo(() => {
    if (!recipe || !steps.length) return [];
    let fr = [];
    try {
      fr = isMondeId(id) ? (normalizeLang(lang) === 'fr' ? steps : []) : getTexts('fr').recipeSteps(id);
    } catch {
      fr = [];
    }
    return dureesEtapes(recipe, steps, fr);
  }, [recipe, steps, id, lang]);
  const minuteurs = useMinuteursEtapes(recipe ? id : null);
  // « Déjà chez vous » : ingrédients reconnus dans le frigo du foyer (même écrits autrement).
  // Déjà chez vous : frigo « Cette semaine » et « Toujours » (même source que Ma semaine et Courses).
  const chezVousCles = Array.isArray(m.chezVous) ? m.chezVous : m.fridge;
  const fridgeTest = useMemo(
    () => testeurFrigo(chezVousCles, (k) => texts.ingredientName(k)),
    [chezVousCles, texts]
  );
  // Note privée : invitation « Vous avez aimé ? » en haut d'un plat cuisiné récemment, sinon après les étapes.
  const notePrivee = useNotePrivee(recipe && !recipe.custom ? id : null, cooked ? cooked[id] : null);
  const personnesFoyer = useMemo(() => activeMembers(profile), [profile]);
  const [noteEnHaut, setNoteEnHaut] = useState(false);
  useEffect(() => setNoteEnHaut(false), [id]);
  useEffect(() => {
    if (notePrivee.demander) setNoteEnHaut(true);
  }, [notePrivee.demander]);
  const ecarterNote = notePrivee.ecarter;
  const fermerNoteEnHaut = useCallback(() => {
    setNoteEnHaut(false);
    ecarterNote();
  }, [ecarterNote]);
  // En-tête : croix, ⋯ et cœur sur la photo ; passé la photo, barre pleine avec le titre (jamais sur le texte).
  const hautPhoto = compact ? 220 : 320;
  const [entetePlein, setEntetePlein] = useState(false);
  const entetePleinRef = useRef(false);
  const surDefilement = useCallback(
    (e) => {
      const y = e && e.nativeEvent && e.nativeEvent.contentOffset ? e.nativeEvent.contentOffset.y : 0;
      const plein = y > hautPhoto - 22 - (TAILLES.icone + 24);
      if (plein !== entetePleinRef.current) {
        entetePleinRef.current = plein;
        setEntetePlein(plein);
      }
    },
    [hautPhoto]
  );

  // Accompagnement de légumes : celui du repas s'il y en a un, sinon 2 ou 3 idées pour un plat pauvre en légumes.
  const { sidesFor, setMealSide } = m;
  const side = useMemo(() => (meal ? mealSide(meal, recipeById) : null), [meal, recipeById]);
  const wantsSide = !!recipe && !side && needsSide(recipe, ingredients);
  const sideOptions = useMemo(
    () => (wantsSide ? sidesFor(recipe) : []),
    [wantsSide, recipe, sidesFor]
  );
  const [sideBusy, setSideBusy] = useState(false);
  const pickSide = useCallback(
    async (sideId) => {
      if (sideBusy || adding) return;
      setSideBusy(true);
      try {
        if (meal) {
          await setMealSide(meal.key, sideId);
        } else {
          // Hors semaine : ses ingrédients rejoignent la liste, aux mêmes portions que le plat.
          const r = await m.sendRecipeToList(sideId, persons);
          let name = t('shop.defaultList');
          try {
            const mine = await readMyLists();
            const l = mine.lists.find((x) => String(x.id) === String(r.listId));
            if (l && l.name) name = l.name;
          } catch {}
          setAddedName(name);
          setAdded(r);
        }
      } catch {
        /* rien n'est perdu : la fiche reste ouverte */
      } finally {
        setSideBusy(false);
      }
    },
    [sideBusy, adding, meal, setMealSide, m, persons, t]
  );
  const mealNeed = useMemo(
    () => (meal && !meal.free ? mealTargetOf(profile, meal.day, meal.slot, meal) : null),
    [meal, profile]
  );

  const openPick = useCallback(() => {
    if (adding) return;
    setPickLines(m.recipeLinesFor(id, fitPersons));
  }, [adding, m, id, fitPersons]);
  const addToMyList = useCallback(
    async (keys) => {
      if (adding) return;
      setPickLines(null);
      setAdding(true);
      const r = await m.sendRecipeToList(id, fitPersons, keys);
      let name = t('shop.defaultList');
      try {
        const mine = await readMyLists();
        const l = mine.lists.find((x) => String(x.id) === String(r.listId));
        if (l && l.name) name = l.name;
      } catch {}
      setAddedName(name);
      setAdding(false);
      setAdded(r);
    },
    [adding, m, id, fitPersons, t]
  );
  // « Acheter les ingrédients » : même choix de produits que « Commander » (Courses), les ingrédients
  // cochés « j'ai » restent de côté, ceux sans produit partent dans Ma Liste, puis l'onglet Panier s'ouvre.
  const [buying, setBuying] = useState(false);
  const acheter = useCallback(async () => {
    if (buying || adding) return;
    setBuying(true);
    try {
      const all = m.recipeLinesFor(id, fitPersons) || [];
      const out = Object.keys(have).filter((k) => have[k]);
      const r = await acheterIngredients({
        lines: all,
        shops: pearlShops,
        out,
        suivi: await m.suiviRecette(id),
        envoyerALaListe: (lignes) =>
          m.sendRecipeToList(
            id,
            fitPersons,
            lignes.map((l) => l.key)
          ),
      });
      if (!r.ok) throw new Error('panier');
      const msg = messageAchat(r);
      if (r.n > 0 || r.m > 0 || r.deja > 0) {
        onClose();
        allerA(navigation, r.n > 0 || !r.m ? 'cart' : 'myList');
      }
      Alert.alert(t(msg.key, msg.opts));
    } catch {
      Alert.alert(t('added.err.error'));
    } finally {
      setBuying(false);
    }
  }, [buying, adding, m, id, fitPersons, have, pearlShops, onClose, navigation, t]);
  // Boutique d'un ingrédient : ouverte dans Acheter, segment Boutiques.
  const ouvrirBoutique = (shop) => {
    if (requestOpenShop(shop)) allerA(navigation, 'shops');
  };
  const goList = async (screen) => {
    setAdded(null);
    try {
      onClose();
      allerA(navigation, screen);
    } catch {}
  };
  // Fin d'ajout : les ingrédients de la recette viennent d'entrer dans Ma liste, donc source Ma liste (rechargée).
  const goAcheter = async () => {
    setAdded(null);
    try {
      await prefillProducts();
      DeviceEventEmitter.emit('PRODUCTS_RESET');
    } catch {}
    try {
      onClose();
      allerA(navigation, ROUTE_ACHETER, { segment: SEGMENT_COMPARER, source: SOURCE_LISTE, n: Date.now() });
    } catch {}
  };

  const qtyText = (l) => {
    if (l.toTaste) return t('recipe.toTaste');
    if (!l.amount) return '';
    const u = labels[l.displayUnit] !== undefined ? labels[l.displayUnit] : l.displayUnit;
    return u ? `${l.amount} ${u}` : `${l.amount}`;
  };

  // Nom au pluriel quand plus d'une pièce (« Œufs » pour 5), si la langue en a un ; sinon le nom habituel.
  const nameOf = (l) => {
    const name = texts.ingredientName(l.key);
    if (!l.plural) return name;
    const pl = t(`recipe.plural.${l.key}`, { defaultValue: '' });
    return pl && !pl.includes('recipe.plural.') ? pl : name;
  };

  const nomComplet = (l) => nomAvecQualite(nameOf(l), qualiteDe(m.qualites, id, l.key), t);

  // Feuille « Remplacer » : quantité recalculée et étiquettes de chaque équivalent.
  const optionsSub = (de) => {
    const ligne = lines.find((l) => l.key === de);
    return (equivalents.get(de) || []).map((o) => ({
      ...o,
      qte: ligne ? qtyText(substituerLigne(ligne, o.par, { lang: normalizeLang(lang) })) : '',
      etiquettes: etiquettesRemplacant(de, o.par, ingredients),
    }));
  };

  const askDelete = () =>
    Alert.alert(t('myRecipes.deleteTitle'), t('myRecipes.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('myRecipes.delete'),
        style: 'destructive',
        onPress: async () => {
          noteAEnregistrer.current = null; // pas de note orpheline
          if (await m.removeMyRecipe(id)) onClose();
        },
      },
    ]);

  const share = useCallback(async () => {
    if (!recipe) return;
    const text = [
      texts.recipeTitle(id),
      t('share.for', { count: heads }),
      '',
      t('recipe.ingredients') + ' :',
      ...shownLines
        .filter((l) => !l.optional)
        .map((l) => {
          const q = qtyText(l);
          return `- ${nomComplet(l)}${q ? ` : ${q}` : ''}`;
        }),
      '',
      t('recipe.steps') + ' :',
      ...(rappelSubs ? [rappelSubs] : []),
      ...steps.map((st, i) => `${i + 1}. ${st}`),
      '',
      t('share.signature'),
    ].join('\n');
    // Lien /list/recette/<id> à rétablir quand la page web existera (recipeLink dans lib/menus/partage.js).
    const lien = '';
    const message = withLink(text, lien);
    try {
      await Share.share({ message, title: texts.recipeTitle(id) });
    } catch {}
  }, [recipe, texts, id, heads, shownLines, steps, rappelSubs, t]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!recipe) {
    return (
      <View style={{ flex: 1, backgroundColor: T.bg }}>
        <View style={{ paddingHorizontal: TAILLES.marge, paddingVertical: 12 }}>
          <RoundIcon name="chevron-back" onPress={onClose} label={t('common.back')} />
        </View>
        <Empty
          icon="search-outline"
          title={t('recipe.missingTitle')}
          text={t('recipe.missingText')}
        />
      </View>
    );
  }

  const fav = favorites.includes(id);
  const mine = !!recipe.custom;
  const nut = mine ? null : recipeNutrition(recipe);
  // Allergie, régime ou ingrédient écarté : signalé sur toutes les recettes, pas seulement les recettes perso.
  const warning = mine ? m.warningOf(recetteCuisinee) : m.conflictOf(recetteCuisinee);
  const times = cooked[id] ? cooked[id].count : 0;
  const rompues = etiquettesRompues(recetteCuisinee, ingredients);
  const shownTags = (recipe.tags || [])
    .filter((t) => !rompues.includes(t))
    .filter((x) => !['hiver', 'printemps', 'ete', 'automne'].includes(x))
    .concat(estCasher(recetteCuisinee, etiquettesCuisinees(recetteCuisinee, ingredients)) ? [CASHER] : [])
    .slice(0, 6);

  // Repas de la semaine qui sert cette recette : « Retirer du menu » le rend libre, comme la corbeille de Ma semaine.
  // pastille ⇄ : un équivalent à choisir, ou une qualité (bio, AOP...)
  const optionsPour = (l) => equivalents.get(l.remplace || l.key) || [];
  const aChoisir = (l) =>
    optionsPour(l).length > 0 || qualitesDe(l.key).length > 0;

  const weekMeal = mine ? null : weekMealOf(plan, id, mealKey);
  const removeFromMenu = () => {
    if (weekMeal) m.setFree(weekMeal.key, true);
  };
  const addToMenu = () => (mine ? setPlanPick(true) : setAddWeek(true));
  const pLevel = !mine && cost ? priceLevel(cost.perPerson) : null;
  const grade = fiche ? recipeNutriGrade(fiche) : null;
  const seasonal = !mine && inSeason(recipe, new Date().getMonth());
  const tm = fiche && fiche.times;
  const portion = resumePortion({
    kcal: nut ? nut.kcal : 0,
    proteines: nut ? nut.protein : 0,
    prix: cost && !(mine && cost.unpriced > 0) ? cost.perPerson : 0,
  });
  const chezVousDe = (k) => {
    try {
      return fridgeTest.size > 0 && fridgeTest.has(k);
    } catch {
      return false;
    }
  };
  const nbChezVous = fridgeTest.size > 0 ? shownLines.filter((l) => chezVousDe(l.key)).length : 0;
  const desc = typeof recipe.description === 'string' ? recipe.description.trim() : '';
  const tip = (notes[id] || '').trim();
  const stepKeys = steps.map((st) =>
    stepIngredient(st, lines, (k) => texts.ingredientName(k), ingredients)
  );
  const costText =
    cost && !(mine && cost.unpriced > 0)
      ? isolerPrix(
          t('recipe.costNote', {
            total: formatEur(cost.total, lang),
            per: formatEur(cost.perPerson, lang),
          }),
          lang
        )
      : null;
  // Cuisiner pas à pas : sans étapes, un message au lieu d'un bouton masqué.
  const texteSansEtapes = t(
    'recipe.noSteps',
    'Les étapes de cette recette ne sont pas encore disponibles.'
  );
  const cuisiner = (opts) => {
    if (steps.length) {
      // repas de la semaine : sa clé suit, la fin du mode cuisine le coche « Mangé »
      onCook(id, fitPersons, meal ? { ...(opts || {}), mealKey: meal.key } : opts);
      return;
    }
    if (stepsSt.status === 'offline') {
      Alert.alert(t('recipe.stepsOffline'), '', [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.retry'), onPress: stepsSt.retry },
      ]);
      return;
    }
    if (stepsSt.status !== 'loading') Alert.alert(texteSansEtapes);
  };
  // Menu ⋯ : actions rares, en libellés texte.
  const actionsMenu = [
    weekMeal
      ? null
      : { key: 'cook', icon: 'play-outline', label: t('recipe.cook'), run: () => cuisiner() },
    {
      key: 'buy',
      icon: 'bag-handle-outline',
      label: buying ? t('courses.acheterEnCours') : t('courses.acheterIngredients'),
      run: acheter,
    },
    weekMeal
      ? {
          key: 'remove',
          icon: 'remove-circle-outline',
          label: t('parcours.recipe.removeFromMenu'),
          run: removeFromMenu,
        }
      : null,
    fav
      ? {
          key: 'carnets',
          icon: 'bookmark-outline',
          label: t('recettesPlus.carnets.button'),
          run: () => setCarnetsOpen(true),
        }
      : null,
    mine
      ? { key: 'edit', icon: 'create-outline', label: t('myRecipes.edit'), run: () => onEdit(id) }
      : null,
    mine
      ? {
          key: 'delete',
          icon: 'trash-outline',
          label: t('myRecipes.delete'),
          danger: true,
          run: askDelete,
        }
      : null,
  ].filter(Boolean);
  const noteField = (
    <Field
      value={note}
      onChangeText={(v) => {
        noteAEnregistrer.current = v;
        setNoteTxt(v);
      }}
      onFocus={() => {
        noteFocused.current = true;
      }}
      onBlur={() => {
        noteFocused.current = false;
        noteAEnregistrer.current = null;
        m.setNote(id, note);
      }}
      placeholder={t('recipe.notePlaceholder')}
      multiline
      style={{ minHeight: 84, textAlignVertical: 'top' }}
    />
  );

  return (
    <View ref={racine} style={{ flex: 1, backgroundColor: T.bg, paddingBottom: leveeClavier }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        // iOS : la zone remonte au-dessus du clavier, le champ touché reste visible ; glisser ferme le clavier.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
        onScroll={surDefilement}
        scrollEventThrottle={32}
      >
        <View>
          <RecipeVisual
            recipe={recipe}
            ingredients={ingredients}
            height={hautPhoto}
            zoomable
          />
          {seasonal || grade ? (
            <View style={s.photoBadges} pointerEvents="none">
              {seasonal ? (
                <View style={[s.photoBadge, s.photoBadgeSombre]}>
                  <Ionicons name="leaf" size={12} color={MARCHE.accent} />
                  <Text style={[s.photoBadgeTxt, { color: '#FFFFFF', marginLeft: 4 }]} numberOfLines={1}>
                    {t('parcours.recipe.season')}
                  </Text>
                </View>
              ) : null}
              {grade ? (
                <View style={s.photoBadge} accessibilityLabel={t('parcours.recipe.nutriScore', { grade })}>
                  <Text style={s.photoBadgeTxt} numberOfLines={1}>
                    {`${t('parcours.recipe.nutriScoreShort')} ${grade}`}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        <View style={s.sheet}>
          <Text style={s.course} numberOfLines={1}>
            {[
              t(`course.${recipe.course}`),
              mine ? null : t(`recipe.difficulty.${recipe.difficulty}`),
              pLevel ? '€'.repeat(pLevel) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <TexteEquilibre style={s.title}>{texts.recipeTitle(id)}</TexteEquilibre>
          {versions.length ? (
            <View style={s.versions} accessibilityLabel={t('recipe.version.label')}>
              {versions.map((x) => (
                <Chip
                  key={x.version}
                  small
                  label={t(`recipe.version.${x.version}`)}
                  on={x.id === id}
                  onPress={() => onVersion(x.id)}
                />
              ))}
            </View>
          ) : null}
          <View style={s.noteRang}>
            <NoteEnTete avis={avis} lang={normalizeLang(lang)} />
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={share}
              style={s.partager}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
            >
              <Ionicons name="share-outline" size={15} color={T.ink} />
              <Text style={s.partagerTxt} numberOfLines={1}>{t('recipe.share')}</Text>
            </TouchableOpacity>
          </View>
          {times > 0 ? (
            <View style={s.cuisineFois}>
              <Ionicons name="checkmark-circle" size={16} color={T.brandDark} />
              <Text style={s.cuisineFoisTxt}>{t('recipe.cookedTimes', { count: times })}</Text>
            </View>
          ) : null}
          {desc ? <TexteEquilibre style={s.desc}>{desc}</TexteEquilibre> : null}

          {/* Bande sombre : temps, kcal, protéines, prix de la part (ronds verrouillés, jamais ovales). */}
          <View style={s.bande} accessibilityRole="summary">
            <View style={s.bandeCase}>
              <View style={[s.bandeRond, s.bandeRondAnneau]}>
                <Text style={[s.bandeVal, { color: MARCHE.accent }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {dureeTexte(t, (tm && (tm.prep || 0) + (tm.cook || 0)) || recipe.timeMin)}
                </Text>
              </View>
              <Text style={s.bandeLab} numberOfLines={1}>{t('parcours.recipe.total')}</Text>
            </View>
            {portion.map((c) => (
              <View key={c.cle} style={s.bandeCase}>
                <View style={[s.bandeRond, c.cle === 'prix' && s.bandeRondPrix]}>
                  <Text
                    style={[s.bandeVal, c.cle === 'prix' && { color: '#14160A' }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.6}
                  >
                    {c.cle === 'kcal'
                      ? String(c.valeur)
                      : c.cle === 'proteines'
                        ? t('gouts.portion.grammes', { n: c.valeur, defaultValue: '{{n}} g' })
                        : isolerPrix(formatEur(c.valeur, lang), lang)}
                  </Text>
                </View>
                <Text style={s.bandeLab} numberOfLines={1}>
                  {c.cle === 'kcal'
                    ? t('kcal')
                    : c.cle === 'proteines'
                      ? t('fiche.nutri.protein')
                      : t('gouts.portion.prix', 'Prix')}
                </Text>
              </View>
            ))}
          </View>

          {achetable ? (
            <FaireOuAcheter
              faireLoading={stepsSt.status === 'loading'}
              onFaire={() => cuisiner({ pasAPas: true })}
              onAcheter={() => setAcheterToutFait(true)}
            />
          ) : null}

          {noteEnHaut ? (
            <NoteRapide
              enAvant
              note={notePrivee.note}
              personnes={personnesFoyer}
              onNote={notePrivee.noter}
              onFermer={fermerNoteEnHaut}
            />
          ) : null}

          {warning ? (
            <View style={[s.warn, warning.found && s.warnFound]}>
              <Ionicons
                name={warning.found ? 'warning' : 'information-circle-outline'}
                size={20}
                color={warning.found ? T.danger : T.muted}
              />
              <TexteEquilibre style={s.warnTxt}>
                {!mine
                  ? t('recipe.unsuitable', { list: conflictList(warning, t) })
                  : warning.found
                    ? t('myRecipes.warnFound', { list: warningList(warning, t) })
                    : t('myRecipes.warnUnknown')}
              </TexteEquilibre>
            </View>
          ) : null}
          {recipeHasAlcohol(recipe) ? (
            <View style={s.warn}>
              <Ionicons name="information-circle-outline" size={20} color={T.muted} />
              <TexteEquilibre style={s.warnTxt}>{t('recipe.alcoholNotice')}</TexteEquilibre>
            </View>
          ) : null}
          <View style={s.tags}>
            {shownTags.map((x) => (
              <View key={x} style={s.tag}>
                <Text style={s.tagTxt} textBreakStrategy="simple">
                  {t(`tags.${x}`)}
                </Text>
              </View>
            ))}
          </View>

          <View style={s.forRow}>
            <Text style={[s.h2, s.h2InRow, { flex: 1 }]}>
              {t('parcours.recipe.ingredientsFor')}
            </Text>
            <Stepper
              value={heads}
              min={1}
              max={24}
              onChange={setHeads}
              label={t('recipe.servings')}
            />
          </View>
          {kidsShown > 0 ? (
            <TexteEquilibre style={s.portionHint}>{t('recipe.servingsKids', { count: kidsShown })}</TexteEquilibre>
          ) : null}
          {costText ? <TexteEquilibre style={s.portionHint}>{costText}</TexteEquilibre> : null}
          {nbChezVous > 0 ? (
            <View style={s.chezVousLegende}>
              <Ionicons name="home" size={12} color={T.brandDark} />
              <Text style={s.chezVousTxt} numberOfLines={1}>
                {t('gouts.chezVous.legende', {
                  count: nbChezVous,
                  defaultValue: nbChezVous === 1 ? '{{count}} ingrédient déjà chez vous' : '{{count}} ingrédients déjà chez vous',
                })}
              </Text>
            </View>
          ) : null}
          {shownLines.length > 0 ? (
            <View style={s.dejaBloc}>
              <View style={s.chezVousLegende}>
                <Ionicons name="home" size={12} color={T.brandDark} />
                <Text style={[s.chezVousTxt, { color: T.brandDark }]} numberOfLines={1}>
                  {t('recipe.dejaSur', {
                    n: shownLines.filter((l) => have[l.key]).length,
                    total: shownLines.length,
                  })}
                </Text>
              </View>
              <View style={s.dejaPiste}>
                <View
                  style={[
                    s.dejaBarre,
                    { width: `${Math.round((100 * shownLines.filter((l) => have[l.key]).length) / shownLines.length)}%` },
                  ]}
                />
              </View>
            </View>
          ) : null}
          {lines.length > 0 ? (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() =>
                setHave(
                  shownLines.every((l) => have[l.key])
                    ? {}
                    : Object.fromEntries(shownLines.map((l) => [l.key, true]))
                )
              }
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              style={{ alignSelf: 'flex-end', marginTop: 8 }}
            >
              <Text style={s.h2Link} numberOfLines={1}>
                {t(shownLines.every((l) => have[l.key]) ? 'recipe.selectNone' : 'recipe.selectAll')}
              </Text>
            </TouchableOpacity>
          ) : null}
          {!mine && shownLines.some(aChoisir) ? (
            <View style={s.subAide}>
              <View style={s.subAideIcone}>
                <Ionicons name="swap-horizontal" size={12} color={T.ink} />
              </View>
              <Text style={s.subAideTxt} numberOfLines={2}>
                {t('recettesPlus.qualites.aide')}
              </Text>
            </View>
          ) : null}
          {shownLines.some((l) => maisonDe(l.key).length > 0) ? (
            <View style={s.subAide}>
              <View style={s.subAideIcone}>
                <Ionicons name="restaurant-outline" size={12} color={T.ink} />
              </View>
              <Text style={s.subAideTxt} numberOfLines={2}>
                {t('faitMaison.aide')}
              </Text>
            </View>
          ) : null}
          <View style={s.bubbles}>
            {shownLines.map((l, i) => {
              const on = !!have[l.key];
              const ing = ingredients ? ingredients[l.key] : null;
              const orig = l.remplace || l.key;
              const peutRemplacer = !mine && aChoisir(l);
              const qualite = mine ? null : qualiteDe(m.qualites, id, l.key);
              const choisi = l.remplace || qualite;
              const chezVous = chezVousDe(l.key);
              const peutFaire = maisonDe(l.key).length > 0;
              const fait = peutFaire ? faitDe(l.key) : null;
              return (
                <View key={`${orig}-${i}`} style={s.bubbleCell}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      // ingrédient coché : petit « plop » (rien en décochant)
                      if (!on) jouerSon('plop');
                      setHave((h) => ({ ...h, [l.key]: !h[l.key] }));
                    }}
                    style={{ alignItems: 'center', alignSelf: 'stretch' }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${nomComplet(l)} ${qtyText(l)}${
                      chezVous ? `, ${t('gouts.chezVous.marque', 'déjà chez vous')}` : ''
                    }${fait ? `, ${t('faitMaison.fait')}` : ''}`}
                  >
                    <View style={[s.bubble, on && { opacity: 0.45 }]}>
                      <Text style={s.bubbleEmoji}>{ing && ing.emoji ? ing.emoji : ''}</Text>
                      <IngredientThumb ingKey={l.key} size={64} style={s.bubbleImg} />
                    </View>
                    {chezVous ? (
                      <View style={s.bubbleChez}>
                        <Ionicons name="home" size={11} color={T.brandDark} />
                      </View>
                    ) : null}
                    {on ? (
                      <View style={s.bubbleCheck}>
                        <Ionicons name="checkmark" size={13} color={MARCHE.surAccent} />
                      </View>
                    ) : null}
                    <Text
                      style={[s.bubbleQty, on && { opacity: 0.45 }]}
                      numberOfLines={2}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {qtyText(l)}
                    </Text>
                    <Text
                      style={[
                        s.bubbleName,
                        on && { opacity: 0.45, textDecorationLine: 'line-through' },
                      ]}
                      numberOfLines={qualite ? 4 : 3}
                    >
                      {nomComplet(l)}
                      {l.optional ? ` (${t('recipe.optional')})` : ''}
                    </Text>
                  </TouchableOpacity>
                  {peutRemplacer ? (
                    // « Remplacer » : même pastille ⇄ posée sur la bulle de chaque ingrédient remplaçable
                    // (pleine une fois remplacé), les cellules gardent toutes la même hauteur
                    <TouchableOpacity
                      onPress={() => setSubFor(orig)}
                      style={[s.subBadge, choisi && s.subBadgeOn]}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel={`${t(
                        optionsPour(l).length ? 'recettesPlus.sub.a11y' : 'recettesPlus.qualites.a11y',
                        { name: texts.ingredientName(orig) }
                      )}${l.remplace ? `, ${t('recettesPlus.sub.replaced')}` : ''}`}
                    >
                      <Ionicons
                        name="swap-horizontal"
                        size={14}
                        color={choisi ? MARCHE.surAccent : T.ink}
                      />
                    </TouchableOpacity>
                  ) : null}
                  {peutFaire ? (
                    // « Je le fais / je l'achète » : pastille en bas à gauche de la bulle (pleine si fait maison)
                    <TouchableOpacity
                      onPress={() => setFaitFor(l.key)}
                      style={[s.subBadge, s.faitBadge, fait && s.subBadgeOn]}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('faitMaison.a11y', { name: texts.ingredientName(l.key) })}${
                        fait ? `, ${t('faitMaison.fait')}` : ''
                      }`}
                    >
                      <Ionicons
                        name={fait ? 'restaurant' : 'restaurant-outline'}
                        size={14}
                        color={fait ? MARCHE.surAccent : T.ink}
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })}
          </View>

          <Text style={s.h2}>{t('recipe.steps')}</Text>
          <StepsPending status={stepsSt.status} retry={stepsSt.retry} t={t} />
          {stepsSt.status === 'ready' && !steps.length ? (
            <TexteEquilibre style={s.portionHint}>{texteSansEtapes}</TexteEquilibre>
          ) : null}
          {rappelSubs && steps.length ? (
            <View style={[s.subAide, { marginTop: 0, marginBottom: 14 }]}>
              <View style={s.subAideIcone}>
                <Ionicons name="swap-horizontal" size={12} color={T.ink} />
              </View>
              <Text style={s.subAideTxt}>{rappelSubs}</Text>
            </View>
          ) : null}
          {steps.map((st, i) => (
            <View key={i} style={s.etape}>
              <View style={s.etapeRond} accessibilityLabel={t('parcours.recipe.step', { n: i + 1 })}>
                <Text style={s.etapeRondTxt}>{i + 1}</Text>
              </View>
              <View style={s.etapeCorps}>
                <Text style={s.etapeTxt}>{isolerUnitesLatines(st, lang)}</Text>
                <PuceMinuteur index={i} sec={dureesMinuteurs[i] || 0} minuteurs={minuteurs} />
              </View>
              {stepKeys[i] ? <IngredientThumb ingKey={subs[stepKeys[i]] || stepKeys[i]} size={44} style={s.etapeImg} /> : null}
            </View>
          ))}

          {!noteEnHaut && !mine ? (
            <NoteRapide
              note={notePrivee.note}
              personnes={personnesFoyer}
              onNote={notePrivee.noter}
            />
          ) : null}

          {fiche ? <FicheInfos fiche={fiche} t={t} name={texts.ingredientName} /> : null}

          {pearlRows.length > 0 ? (
            <Repli titre={t('pearl.recipeTitle')}>
              {pearlRows.map((r) => (
                <TouchableOpacity
                  key={r.key}
                  activeOpacity={0.8}
                  onPress={() => ouvrirBoutique(r.shop)}
                  style={s.pearlRow}
                  accessibilityRole="button"
                >
                  <Text style={s.pearlName} numberOfLines={1}>
                    {texts.ingredientName(r.key)}
                  </Text>
                  <Text style={s.pearlVal} numberOfLines={1}>
                    {isolerPrix(
                      t('pearl.line', { count: r.count, price: formatEur(r.min, lang) }),
                      lang
                    )}
                  </Text>
                </TouchableOpacity>
              ))}
            </Repli>
          ) : null}

          {side ? (
            <Repli titre={t('sides.chosenTitle')} ouvert>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => onOpenRecipe && onOpenRecipe(side.id)}
                style={s.sideRow}
                accessibilityRole="button"
                accessibilityLabel={texts.recipeTitle(side.id)}
              >
                <Ionicons name="leaf-outline" size={18} color={T.brandDark} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={s.sideName} numberOfLines={2}>
                    {texts.recipeTitle(side.id)}
                  </Text>
                  <Text style={s.sideMeta}>{dureeTexte(t, side.timeMin)}</Text>
                </View>
                {onOpenRecipe ? (
                  <Ionicons name="chevron-forward" size={18} color={T.muted} />
                ) : null}
              </TouchableOpacity>
              {m.conflictOf(side) ? <TexteEquilibre style={s.sideWarn}>{t('sides.unsuitable')}</TexteEquilibre> : null}
              <TexteEquilibre style={s.sideHint}>{t('sides.inShopping')}</TexteEquilibre>
              <TouchableOpacity
                onPress={() => setMealSide(meal.key, null)}
                style={s.sideRemove}
                accessibilityRole="button"
              >
                <Text style={s.sideRemoveTxt} numberOfLines={1}>{t('sides.remove')}</Text>
              </TouchableOpacity>
            </Repli>
          ) : null}

          {!side && sideOptions.length > 0 ? (
            <Repli titre={t('sides.title')}>
              <TexteEquilibre style={s.sideHint}>{t(meal ? 'sides.hintWeek' : 'sides.hintList')}</TexteEquilibre>
              {sideOptions.map((o) => (
                <View key={o.id} style={s.sideRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => pickSide(o.id)}
                    disabled={sideBusy}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('sides.add')} ${texts.recipeTitle(o.id)}`}
                  >
                    <Ionicons name="add-circle-outline" size={22} color={T.brandDark} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={s.sideName} numberOfLines={2}>
                        {texts.recipeTitle(o.id)}
                      </Text>
                      <Text style={s.sideMeta}>
                        {dureeTexte(t, o.timeMin)}
                        {Number(o.kcal) > 0 ? ` · ${o.kcal} ${t('kcal')}` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  {onOpenRecipe ? (
                    <TouchableOpacity
                      onPress={() => onOpenRecipe(o.id)}
                      style={s.sideSee}
                      accessibilityRole="button"
                    >
                      <Text style={s.sideSeeTxt} numberOfLines={1}>{t('sides.see')}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </Repli>
          ) : null}

          {nut ? (
            <Repli titre={t('recipe.nutrition')}>
              <View style={{ flexDirection: 'row', marginTop: 12 }}>
                <View style={s.nutriBox}>
                  <Text style={s.nutriVal}>{nut.kcal}</Text>
                  <Text style={s.nutriLab}>{t('kcal')}</Text>
                </View>
                <View style={s.nutriBox}>
                  <Text style={s.nutriVal}>{nut.protein}</Text>
                  <Text style={s.nutriLab}>{t('recipe.protein')}</Text>
                </View>
              </View>
              {side ? (
                <TexteEquilibre style={s.nutriExtra}>
                  {t('sides.withSide', {
                    kcal: withSideNutrition(recipe, side).kcal,
                    protein: Math.round(withSideNutrition(recipe, side).protein),
                  })}
                </TexteEquilibre>
              ) : null}
              {mealNeed ? (
                <TexteEquilibre style={s.nutriExtra}>
                  {t('kcalInfo.mealTarget', { kcal: mealNeed.kcal, protein: mealNeed.protein })}
                </TexteEquilibre>
              ) : null}
              {fiche && fiche.per100 ? (
                <TexteEquilibre style={s.nutriNote}>
                  {t('fiche.per100', {
                    kcal: fiche.per100.kcal,
                    protein: dec(fiche.per100.protein, normalizeLang(lang)),
                    g: fiche.per100.portionG,
                  })}
                </TexteEquilibre>
              ) : null}
              {fiche && fiche.nutrition ? (
                <NutritionTable n={fiche.nutrition} t={t} lang={normalizeLang(lang)} />
              ) : null}
              {side ? null : <TexteEquilibre style={s.nutriNote}>{t('recipe.nutritionNote')}</TexteEquilibre>}
            </Repli>
          ) : null}

          {tip ? (
            <View style={s.tip}>
              <View style={s.tipHead}>
                <Ionicons name="bulb-outline" size={18} color={T.brand} />
                <Text style={s.tipTitle}>{t('parcours.recipe.tip')}</Text>
              </View>
              {noteField}
            </View>
          ) : (
            <Repli titre={t('recipe.note')}>
              <View style={{ marginTop: 12 }}>{noteField}</View>
            </Repli>
          )}

          <AvisSection avis={avis} lang={normalizeLang(lang)} />
        </View>
      </ScrollView>
      {/* Croix, menu et favori hors du défilement : sur la photo, puis dans une barre pleine avec le titre
          dès que le texte arrive dessous (jamais de bouton posé sur le texte). */}
      <View style={[s.topBtns, entetePlein && s.topBtnsPlein]} pointerEvents="box-none">
        <RoundIcon
          name="close"
          onPress={onClose}
          label={t('parcours.recipe.close')}
          bg={MARCHE.card}
        />
        {entetePlein ? (
          <Text style={s.enteteTitre} numberOfLines={1}>
            {texts.recipeTitle(id)}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={{ flexDirection: 'row' }}>
          <RoundIcon
            name="ellipsis-horizontal"
            onPress={() => setMenu(true)}
            label={t('recipe.more', 'Plus d’actions')}
            bg={MARCHE.card}
          />
          <View style={{ width: 10 }} />
          <RoundIcon
            name={fav ? 'heart' : 'heart-outline'}
            onPress={() => m.toggleFav(id)}
            label={t('recipe.favorite')}
            bg={MARCHE.card}
            color={fav ? T.brand : T.ink}
          />
        </View>
      </View>
      {/* Une seule rangée (44 pt + marges) : la photo et les ingrédients restent visibles ; les autres actions
          sont dans le menu ⋯ (au-dessus de la barre d'onglets, qui garde déjà la zone du bas). */}
      <View style={s.bar}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={addToMenu}
          style={s.barCarre}
          accessibilityRole="button"
          accessibilityLabel={t('parcours.recipe.addToMenu')}
        >
          <Ionicons name="calendar-outline" size={22} color="#14211A" />
        </TouchableOpacity>
        <PrimaryButton
          icon="play"
          label={t('recipe.startRecipe')}
          lignes={2}
          loading={stepsSt.status === 'loading'}
          onPress={() => cuisiner()}
          style={s.barBtn}
        />
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={adding ? undefined : openPick}
          style={s.barCarre}
          accessibilityRole="button"
          accessibilityLabel={t('recipe.addToList')}
          accessibilityState={{ busy: !!adding }}
        >
          {adding ? <ActivityIndicator color="#14211A" /> : <Ionicons name="cart" size={22} color="#14211A" />}
        </TouchableOpacity>
      </View>
      {acheterToutFait ? (
        <AcheterToutFaitSheet
          recetteId={id}
          nom={termeAchat(texts.recipeTitle(id))}
          terme={termeAchat(titreFr) || termeAchat(texts.recipeTitle(id))}
          onClose={() => setAcheterToutFait(false)}
        />
      ) : null}
      {menu ? (
        // même feuille d'actions que les autres menus ⋯ : titre (la recette) et « Annuler »
        <FeuilleActions
          titre={texts.recipeTitle(id)}
          actions={actionsMenu.map((x) => ({
            key: x.key,
            icon: x.icon,
            label: x.label,
            danger: x.danger,
            onPress: x.run,
          }))}
          onClose={() => setMenu(false)}
        />
      ) : null}
      {subFor ? (
        <SubstituteSheet
          ingKey={subFor}
          options={optionsSub(subFor)}
          qualites={qualitesDe(subs[subFor] || subFor)}
          qualite={qualiteDe(m.qualites, id, subs[subFor] || subFor)}
          onQualite={(q) => m.updateQualite(id, subs[subFor] || subFor, q)}
          current={subs[subFor] || null}
          onPick={(par) => choisirSub(subFor, par)}
          onReset={() => choisirSub(subFor, null)}
          onClose={() => setSubFor(null)}
        />
      ) : null}
      {faitFor ? (
        <FaitMaisonSheet
          ingKey={faitFor}
          options={maisonDe(faitFor)}
          current={faitDe(faitFor)}
          onPick={(rid) => {
            setFaitFor(null);
            m.updateFaitMaison(faitFor, rid);
          }}
          onOpen={
            onOpenRecipe
              ? (rid) => {
                  setFaitFor(null);
                  onOpenRecipe(rid);
                }
              : undefined
          }
          onClose={() => setFaitFor(null)}
        />
      ) : null}
      {carnetsOpen && fav ? (
        <CarnetsSheet recipeId={id} onClose={() => setCarnetsOpen(false)} />
      ) : null}
      {planPick ? (
        <PlanPickSheet recipe={recipe} onClose={() => setPlanPick(false)} onDone={onClose} />
      ) : null}
      {addWeek ? (
        <AddToWeekSheet recipe={recipe} onClose={() => setAddWeek(false)} onDone={onClose} />
      ) : null}
      {pickLines ? (
        <PickProductsSheet
          lines={pickLines}
          initialOff={have}
          onClose={() => setPickLines(null)}
          onConfirm={addToMyList}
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
      <AvisSheet avis={avis} />
    </View>
  );
}

const s = creerStyles(() => ({
  warn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: T.subtle,
    borderRadius: 16,
    padding: 12,
    marginTop: 12,
  },
  warnFound: { backgroundColor: T.dangerSoft },
  warnTxt: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    lineHeight: 20,
    color: T.ink,
    fontWeight: '600',
  },
  topBtns: {
    position: 'absolute',
    zIndex: 2,
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBtnsPlein: {
    backgroundColor: T.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: T.border,
  },
  enteteTitre: { flex: 1, ...TYPO.corpsGras, color: T.ink, marginHorizontal: 12 },
  portionCarte: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 12,
  },
  portionRangee: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  portionLab: { fontSize: 12, color: T.muted, marginTop: 2, textAlign: 'center' },
  chezVousLegende: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  chezVousTxt: { fontSize: 12, color: T.muted, marginLeft: 6, flexShrink: 1 },
  bubbleChez: {
    position: 'absolute',
    top: 0,
    left: 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    marginTop: -22,
    backgroundColor: T.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 20,
  },
  course: {
    fontSize: 12,
    fontWeight: '600',
    color: T.brandDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    
    fontSize: 24,
    fontWeight: '700',
    color: T.ink,
    lineHeight: 30,
    marginTop: 4,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', marginRight: 16, marginBottom: 4 },
  metaTxt: { fontSize: 14, lineHeight: 18, color: T.muted, fontWeight: '600', marginLeft: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: T.border, marginRight: 3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  tag: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.puce,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginRight: 8,
    marginBottom: 8,
    maxWidth: '100%',
  },
  tagTxt: { fontSize: 12, fontWeight: '700', color: T.ink, flexShrink: 1 },
  portion: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 12,
  },
  portionTitle: { fontSize: 16, fontWeight: '600', color: T.ink },
  portionHint: { fontSize: 12, color: T.muted, marginTop: 4, paddingRight: 8, lineHeight: 17 },
  pearlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  pearlName: { flex: 1, fontSize: 14, color: T.ink, marginRight: 8 },
  pearlVal: { fontSize: 13, fontWeight: '700', color: T.brandDark },
  h2: {
    
    fontSize: 22,
    fontWeight: '700',
    color: T.ink,
    marginTop: 24,
    marginBottom: 12,
  },
  h2Row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 12,
  },
  h2InRow: { marginTop: 0, marginBottom: 0, flexShrink: 1 },
  h2Link: { ...TYPO.boutonPetit, color: T.ink, marginLeft: 12 },
  ing: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: T.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  ingName: { flex: 1, fontSize: 16, fontWeight: '700', color: T.ink },
  ingQty: { fontSize: 15, fontWeight: '600', color: T.ink, marginLeft: 8 },
  nutriBox: {
    flex: 1,
    backgroundColor: T.subtle,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginRight: 12,
  },
  nutriVal: { fontSize: 22, fontWeight: '600', color: T.ink },
  nutriLab: { fontSize: 12, color: T.muted, fontWeight: '700', marginTop: 2 },
  nutriNote: { fontSize: 12, color: T.muted, marginTop: 12, lineHeight: 17 },
  nutriExtra: { fontSize: 13, color: T.ink, marginTop: 12, lineHeight: 18, fontWeight: '600' },
  nutriTable: { marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: T.border },
  nutriTr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: T.border,
  },
  nutriTh: { flex: 1, fontSize: 12, color: T.muted, fontWeight: '700', textAlign: 'right' },
  nutriTd: { flex: 1.4, fontSize: 13, color: T.ink },
  nutriSub: { paddingLeft: 10, color: T.muted },
  nutriNum: { flex: 1, fontSize: 13, color: T.ink, textAlign: 'right' },
  ficheRow: { marginTop: 12 },
  ficheLab: { fontSize: 12, color: T.muted, fontWeight: '700', marginBottom: 2 },
  ficheTxt: { fontSize: 14, color: T.ink, lineHeight: 20 },
  side: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 24,
  },
  sideTitle: { fontSize: 17, fontWeight: '700', color: T.ink },
  repliTete: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginVertical: -8 },
  sideHint: { fontSize: 12, color: T.muted, marginTop: 4, lineHeight: 17 },
  sideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  sideName: { fontSize: 15, fontWeight: '700', color: T.ink },
  sideMeta: { fontSize: 12, color: T.muted, marginTop: 2 },
  sideWarn: { fontSize: 13, color: T.danger, marginTop: 8, fontWeight: '600' },
  sideSee: {
    height: TAILLES.boutonPetit,
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginLeft: 8,
  },
  sideSeeTxt: { ...TYPO.boutonPetit, color: T.brandDark },
  sideRemove: {
    alignSelf: 'flex-start',
    height: TAILLES.boutonPetit,
    justifyContent: 'center',
    marginTop: 4,
  },
  sideRemoveTxt: { ...TYPO.boutonPetit, color: T.brandDark },
  step: { marginBottom: 16 },
  stepNum: {
    width: 30,
    height: 30,
    flexShrink: 0,
    borderRadius: 15,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    marginTop: 1,
  },
  stepNumTxt: { color: MARCHE.surAccent, fontWeight: '600', fontSize: 14 },
  stepTxt: { flex: 1, fontSize: 16, color: T.ink, lineHeight: 24 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: T.border,
    backgroundColor: T.bg,
  },
  // Bouton du milieu « Commencer la recette » : même hauteur (44), il remplit la place entre les deux carrés posés aux bords (demande du user 26/12).
  // Libellé sur 2 lignes au besoin : la hauteur ne grandit qu'avec un texte agrandi.
  barBtn: {
    flex: 1,
    minWidth: 0,
    height: 'auto',
    minHeight: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 20,
    paddingVertical: 4,
  },
  // Ajouter au menu (à gauche) et liste de courses (à droite) : deux carrés blancs de même taille (demande du user 26/12).
  barCarre: {
    width: TAILLES.boutonPetit,
    height: TAILLES.boutonPetit,
    minWidth: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    flexShrink: 0,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBadges: { position: 'absolute', left: TAILLES.marge, bottom: 34, flexDirection: 'row' },
  photoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6,
  },
  photoBadgeSombre: { backgroundColor: '#14211A' },
  photoBadgeTxt: { fontSize: 12, fontWeight: '700', color: '#14160A' },
  versions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  noteRang: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 2 },
  partager: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginLeft: 12 },
  partagerTxt: { fontSize: 13, fontWeight: '600', color: T.ink, marginLeft: 4, textDecorationLine: 'underline' },
  cuisineFois: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  cuisineFoisTxt: { fontSize: 13, color: T.muted, fontWeight: '600', marginLeft: 6 },
  bande: {
    flexDirection: 'row',
    backgroundColor: '#3A4048',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 4,
    marginTop: 16,
  },
  bandeCase: { flex: 1, alignItems: 'center', minWidth: 0 },
  bandeRond: {
    width: 56,
    height: 56,
    minWidth: 56,
    minHeight: 56,
    borderRadius: 28,
    flexShrink: 0,
    backgroundColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  bandeRondAnneau: { backgroundColor: 'transparent', borderWidth: 3, borderColor: MARCHE.accent },
  bandeRondPrix: { backgroundColor: MARCHE.accent },
  bandeVal: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  bandeLab: { fontSize: 11, color: 'rgba(255,255,255,0.75)', marginTop: 6, textAlign: 'center', paddingHorizontal: 2 },
  dejaBloc: { marginTop: 4 },
  dejaPiste: { height: 6, borderRadius: 3, backgroundColor: T.border, marginTop: 6, overflow: 'hidden' },
  dejaBarre: { height: 6, borderRadius: 3, backgroundColor: MARCHE.accent },
  etape: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  etapeRond: {
    width: 32,
    height: 32,
    minWidth: 32,
    borderRadius: 16,
    flexShrink: 0,
    backgroundColor: '#14211A',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  etapeRondTxt: { color: MARCHE.accent, fontWeight: '700', fontSize: 14 },
  etapeCorps: { flex: 1, minWidth: 0 },
  etapeTxt: { fontSize: 16, color: T.ink, lineHeight: 24, marginTop: 4 },
  etapeImg: { marginLeft: 10 },
  center: { textAlign: 'center' },
  trait: {
    alignSelf: 'center',
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: T.brand,
    marginTop: 12,
  },
  desc: { fontSize: 15, color: T.muted, lineHeight: 22, marginTop: 10 },
  infoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 16,
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
    marginBottom: 8,
  },
  euros: { fontSize: 15, fontWeight: '700', color: T.faint, letterSpacing: 1 },
  grade: {
    width: 22,
    height: 22,
    flexShrink: 0,
    borderRadius: 11,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  gradeTxt: { color: MARCHE.surAccent, fontSize: 12, fontWeight: '700' },
  actRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 16 },
  act: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.boutonPetit,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.borderInput,
    backgroundColor: MARCHE.card,
  },
  actTxt: { ...TYPO.boutonPetit, color: T.ink, marginLeft: 8 },
  timeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    paddingVertical: 16,
    marginTop: 16,
  },
  timeCell: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  timeSep: { width: 1, alignSelf: 'stretch', backgroundColor: T.border },
  timeLab: { fontSize: 12, color: T.muted, fontWeight: '600', textAlign: 'center' },
  timeVal: { fontSize: 16, color: T.ink, fontWeight: '700', marginTop: 3, textAlign: 'center' },
  forRow: { flexDirection: 'row', alignItems: 'center', marginTop: 24 },
  bubbles: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, marginHorizontal: -4 },
  bubbleCell: { width: '25%', alignItems: 'center', paddingHorizontal: 4, marginBottom: 16 },
  bubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: T.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bubbleEmoji: { fontSize: 28 },
  bubbleImg: { position: 'absolute', top: 0, left: 0 },
  bubbleCheck: {
    position: 'absolute',
    top: 0,
    right: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleQty: { fontSize: 13, fontWeight: '700', color: T.ink, marginTop: 6, textAlign: 'center' },
  bubbleName: { fontSize: 12, color: T.muted, marginTop: 1, textAlign: 'center', lineHeight: 16 },
  // « Remplacer » : pastille ⇄ en bas à droite de la bulle (comme la coche en haut à droite)
  subBadge: {
    position: 'absolute',
    top: 42,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subBadgeOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  faitBadge: { right: undefined, left: 8 },
  subAide: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  subAideIcone: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  subAideTxt: { flex: 1, fontSize: 13, color: T.muted, lineHeight: 18 },
  stepHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  stepLab: { fontSize: 15, fontWeight: '700', color: T.brandDark },
  tip: {
    backgroundColor: T.brandSoft,
    borderRadius: 16,
    padding: 16,
    marginTop: 24,
  },
  tipHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  tipTitle: { fontSize: 16, fontWeight: '700', color: T.ink, marginLeft: 8 },
}));
