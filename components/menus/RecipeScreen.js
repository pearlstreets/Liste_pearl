// Fiche recette (maquette f1 du 31/12) : très grande photo bord à bord (croix, cœur), panneau blanc arrondi posé
// dessus (titre, « durée · difficulté · personnes », ingrédients en photos sur 4 colonnes) ; puis personnes, infos, étapes, boutiques, accompagnement, nutrition et note perso ;
// en bas « Cuisiner » et « + » (menu de la semaine, liste, achat).
import React, { memo, useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { Chip, Field, Empty, RoundIcon } from './ui';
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
import { cesure } from '../../lib/menus/cesure';

// Ajout à la semaine : écran du calendrier chargé au premier ajout seulement.
const AddToWeekSheet = (props) => {
  const Feuille = require('./MonthScreen').AddToWeekSheet;
  return <Feuille {...props} />;
};

// Ingrédients montrés d'emblée : 3 rangées de 4 au plus ; au-delà, la 12e case devient « + N, Tout voir ».
const COLONNES = 4;
const VIGNETTES_MAX = COLONNES * 3;
const ECART_VIGNETTES = 10;
// Le panneau blanc arrondi recouvre le bas de la photo.
const RECOUVRE = 28;

// Hauteur de la photo : toute la place que laissent le titre et les rangées d'ingrédients, dans des bornes qui
// la gardent grande (beaucoup d'ingrédients) sans qu'elle remplisse l'écran (peu d'ingrédients).
export function hauteurPhoto({ largeur, visible, panneau }) {
  const min = Math.round(Math.min(largeur * 0.62, visible * 0.4));
  const max = Math.round(Math.min(largeur * 1.3, visible * 0.7));
  return Math.max(min, Math.min(max, Math.round(visible - panneau + RECOUVRE)));
}

// Mot un peu trop long pour la case : police à peine réduite.
function tailleNom(nom, place) {
  if (/[\u0E00-\u0E7F\u3000-\u9FFF]/.test(nom)) return 13; // thaï, japonais, chinois : coupés n'importe où
  const long = String(nom)
    .split(/[\s-]+/)
    .reduce((a, x) => Math.max(a, x.length), 1);
  return Math.max(12, Math.min(13, Math.floor((place / (long * 0.57)) * 2) / 2));
}

// Section repliable de la fiche : en-tête touchable (titre + chevron), contenu monté seulement une fois ouvert.
// compte : nombre montré à côté du chevron. nu : sans cadre, grand titre (les étapes gardent toute la largeur).
const Repli = memo(function Repli({ titre, compte, ouvert: ouvertInitial, nu, children }) {
  const [ouvert, setOuvert] = useState(!!ouvertInitial);
  return (
    <View style={nu ? s.repliNu : s.side}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => setOuvert((o) => !o)}
        style={[s.repliTete, nu && s.repliTeteNu]}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        accessibilityLabel={titre}
      >
        <Text style={[s.sideTitle, nu && s.repliTitreNu, { flex: 1 }]} numberOfLines={2}>
          {titre}
        </Text>
        {compte ? <Text style={s.repliCompte}>{compte}</Text> : null}
        <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={18} color={T.muted} />
      </TouchableOpacity>
      {ouvert ? children : null}
    </View>
  );
});

// Vignette d'un ingrédient : photo de taille fixe, nom, quantité. Toucher = « j'ai déjà » ; pastilles ⇄ (remplacer,
// qualité) et couverts (je le fais / je l'achète). Mémorisée : cocher un ingrédient ne redessine que lui.
const Ingredient = memo(function Ingredient({
  cle,
  orig,
  nom,
  qte,
  emoji,
  lignesNom,
  taille,
  on,
  chezVous,
  remplacable,
  choisi,
  faisable,
  fait,
  a11y,
  a11yRemplacer,
  a11yFaire,
  onCocher,
  onRemplacer,
  onFaire,
}) {
  const cadre = { width: taille, height: taille };
  return (
    <View style={s.bubbleCell}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onCocher(cle, on)}
        style={s.bubbleTouche}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={a11y}
      >
        <View style={cadre}>
          <View style={[s.bubble, cadre, on && s.bubbleOn]}>
            <Text style={s.bubbleEmoji}>{emoji}</Text>
            <IngredientThumb ingKey={cle} size={taille} style={s.bubbleImg} />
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
        </View>
        <Text
          style={[s.bubbleName, { fontSize: tailleNom(nom, taille + 6) }, on && s.bubbleOn, on && s.bubbleBarre]}
          numberOfLines={lignesNom}
          android_hyphenationFrequency="normal"
        >
          {cesure(nom)}
        </Text>
        {qte ? (
          <Text
            style={[s.bubbleQty, on && s.bubbleOn]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {qte}
          </Text>
        ) : null}
      </TouchableOpacity>
      {remplacable ? (
        // « Remplacer » : même pastille ⇄ posée sur la photo de chaque ingrédient remplaçable (pleine une fois remplacé)
        <TouchableOpacity
          onPress={() => onRemplacer(orig)}
          style={[s.subBadge, { top: taille - 20, marginStart: taille / 2 - 20 }, choisi && s.subBadgeOn]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel={a11yRemplacer}
        >
          <Ionicons name="swap-horizontal" size={14} color={choisi ? MARCHE.surAccent : T.ink} />
        </TouchableOpacity>
      ) : null}
      {faisable ? (
        // « Je le fais / je l'achète » : pastille en bas à gauche de la photo (pleine si fait maison)
        <TouchableOpacity
          onPress={() => onFaire(cle)}
          style={[s.subBadge, s.faitBadge, { top: taille - 20, marginEnd: taille / 2 - 20 }, fait && s.subBadgeOn]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel={a11yFaire}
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
    <Repli titre={t('fiche.title')} ouvert>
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
    </Repli>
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
    props.version ||
    (props.mealKey ? props.id : versionPour(props.id, profile && profile.diets, existe))
  );
  // Version choisie notée par l'écran parent : elle revient après le mode cuisine, qui remplace la fiche.
  const choisir = (v) => {
    setId(v);
    if (props.onVersionChoisie) props.onVersionChoisie(v);
  };
  return (
    <FicheRecette
      key={id}
      {...props}
      id={id}
      mealKey={id === props.id ? props.mealKey : undefined}
      versions={versionsDe(id, existe)}
      onVersion={choisir}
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
  // La photo monte sous la barre d'état ; petit écran : boutons du bas moins hauts.
  const insets = useSafeAreaInsets();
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
  // bouton « + » : ajouter au menu, à la liste, acheter
  const [ajout, setAjout] = useState(false);
  const [toutIngredients, setToutIngredients] = useState(false);
  const cocher = useCallback((cle, coche) => {
    // ingrédient coché : petit « plop » (rien en décochant)
    if (!coche) jouerSon('plop');
    setHave((h) => ({ ...h, [cle]: !h[cle] }));
  }, []);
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
    setAjout(false);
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
  // En-tête : croix et cœur sur la photo ; passé la photo, barre pleine avec le titre et ⋯ (jamais sur le texte).
  // Hauteur de la photo : place laissée par la barre d'onglets, « Cuisiner », le titre et les rangées d'ingrédients.
  const largeurUtile = fenetre.width - insets.left - insets.right;
  const vignetteTaille = Math.min(
    112,
    Math.floor((largeurUtile - 2 * TAILLES.marge - (COLONNES - 1) * ECART_VIGNETTES) / COLONNES)
  );
  const hautPhoto = useMemo(() => {
    const zoom = Math.min(fenetre.fontScale || 1, 1.5);
    const titre = recipe ? String(texts.recipeTitle(id) || '') : '';
    const lignesTitre = titre.length * 14.5 * zoom > largeurUtile - 2 * TAILLES.marge ? 2 : 1;
    const rangees = Math.ceil(Math.min(lines.length, VIGNETTES_MAX) / COLONNES);
    const barres = 64 + Math.max(insets.bottom, 8) + (compact ? 72 : 80);
    return hauteurPhoto({
      largeur: largeurUtile,
      visible: fenetre.height - barres,
      panneau: 20 + lignesTitre * 34 * zoom + 42 * zoom + (versions.length ? 46 : 0) + rangees * (vignetteTaille + 60 * zoom),
    });
  }, [fenetre.height, fenetre.fontScale, largeurUtile, insets.bottom, compact, vignetteTaille, lines.length, versions.length, recipe, texts, id]);
  // « 4 personnes » (sous le titre) mène au réglage du nombre, juste sous les ingrédients.
  const defilement = useRef(null);
  const yPersonnes = useRef(0);
  const versPersonnes = useCallback(() => {
    if (!defilement.current) return;
    const y = hautPhoto - RECOUVRE + yPersonnes.current - fenetre.height * 0.4;
    defilement.current.scrollTo({ y: Math.max(0, y), animated: true });
  }, [hautPhoto, fenetre.height]);
  const [entetePlein, setEntetePlein] = useState(false);
  const entetePleinRef = useRef(false);
  const surDefilement = useCallback(
    (e) => {
      const y = e && e.nativeEvent && e.nativeEvent.contentOffset ? e.nativeEvent.contentOffset.y : 0;
      const plein = y > hautPhoto - RECOUVRE - (insets.top + TAILLES.icone + 24);
      if (plein !== entetePleinRef.current) {
        entetePleinRef.current = plein;
        setEntetePlein(plein);
      }
    },
    [hautPhoto, insets.top]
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

  // Ligne sous le titre : durée, difficulté, personnes.
  const minutesTotal = (tm && (tm.prep || 0) + (tm.cook || 0)) || recipe.timeMin;
  const reperes = [
    minutesTotal ? dureeTexte(t, minutesTotal) : null,
    !mine && recipe.difficulty ? t(`recipe.difficulty.${recipe.difficulty}`) : null,
  ].filter(Boolean);
  const nbVues = shownLines.length > VIGNETTES_MAX ? VIGNETTES_MAX - 1 : shownLines.length;
  const nbCaches = shownLines.length - nbVues;
  const vignette = (l, i) => {
    const orig = l.remplace || l.key;
    const ing = ingredients ? ingredients[l.key] : null;
    const qualite = mine ? null : qualiteDe(m.qualites, id, l.key);
    const chezVous = chezVousDe(l.key);
    const faisable = maisonDe(l.key).length > 0;
    const fait = !!(faisable && faitDe(l.key));
    const remplacable = !mine && aChoisir(l);
    const nom = nomComplet(l);
    const qte = qtyText(l);
    return (
      <Ingredient
        key={`${orig}-${i}`}
        cle={l.key}
        orig={orig}
        nom={l.optional ? `${nom} (${t('recipe.optional')})` : nom}
        qte={qte}
        emoji={ing && ing.emoji ? ing.emoji : ''}
        lignesNom={qualite ? 4 : 3}
        taille={vignetteTaille}
        on={!!have[l.key]}
        chezVous={chezVous}
        remplacable={remplacable}
        choisi={!!(l.remplace || qualite)}
        faisable={faisable}
        fait={fait}
        a11y={`${nom} ${qte}${chezVous ? `, ${t('gouts.chezVous.marque', 'déjà chez vous')}` : ''}${
          fait ? `, ${t('faitMaison.fait')}` : ''
        }`}
        a11yRemplacer={
          remplacable
            ? `${t(optionsPour(l).length ? 'recettesPlus.sub.a11y' : 'recettesPlus.qualites.a11y', {
                name: texts.ingredientName(orig),
              })}${l.remplace ? `, ${t('recettesPlus.sub.replaced')}` : ''}`
            : undefined
        }
        a11yFaire={
          faisable
            ? `${t('faitMaison.a11y', { name: texts.ingredientName(l.key) })}${
                fait ? `, ${t('faitMaison.fait')}` : ''
              }`
            : undefined
        }
        onCocher={cocher}
        onRemplacer={setSubFor}
        onFaire={setFaitFor}
      />
    );
  };
  // Bouton « + » du bas : tout ce qui ajoute la recette quelque part.
  const actionsAjout = [
    { key: 'menu', icon: 'calendar-outline', label: t('parcours.recipe.addToMenu'), onPress: addToMenu },
    { key: 'liste', icon: 'cart-outline', label: t('recipe.addToList'), onPress: openPick },
    {
      key: 'buy',
      icon: 'bag-handle-outline',
      label: buying ? t('courses.acheterEnCours') : t('courses.acheterIngredients'),
      onPress: acheter,
    },
  ];

  return (
    <View ref={racine} style={{ flex: 1, backgroundColor: T.bg, marginTop: -insets.top, paddingBottom: leveeClavier }}>
      <ScrollView
        ref={defilement}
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
          <TexteEquilibre style={s.title} lignesMax={2}>{texts.recipeTitle(id)}</TexteEquilibre>
          <Text style={s.reperes}>
            {reperes.map((x) => `${x} · `).join('')}
            <Text style={s.reperesPersonnes} onPress={versPersonnes} suppressHighlighting>
              {t('week.persons', { count: heads })}
            </Text>
          </Text>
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
          <View style={s.bubbles}>
            {shownLines.slice(0, nbVues).map(vignette)}
            {nbCaches > 0 && !toutIngredients ? (
              <View style={s.bubbleCell}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setToutIngredients(true)}
                  style={s.bubbleTouche}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: false }}
                  accessibilityLabel={t('nReglages.frigo.toutVoir', { count: shownLines.length })}
                >
                  <View style={[s.bubble, s.plusN, { width: vignetteTaille, height: vignetteTaille }]}>
                    <Text style={s.plusNTxt} numberOfLines={1}>{`+ ${nbCaches}`}</Text>
                  </View>
                  <Text style={s.bubbleName} numberOfLines={2}>
                    {t('muscu.v2_seeAll')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {toutIngredients ? shownLines.slice(nbVues).map((l, i) => vignette(l, i + nbVues)) : null}
          </View>
          {toutIngredients && nbCaches > 0 ? (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setToutIngredients(false)}
              style={s.voirMoins}
              accessibilityRole="button"
              accessibilityState={{ expanded: true }}
            >
              <Text style={s.voirMoinsTxt} numberOfLines={1}>
                {t('muscu.v2_seeLess')}
              </Text>
              <Ionicons name="chevron-up" size={16} color={T.ink} />
            </TouchableOpacity>
          ) : null}
          <View
            style={s.personnesRang}
            onLayout={(e) => {
              yPersonnes.current = e.nativeEvent.layout.y;
            }}
          >
            <Text style={s.personnesLab} numberOfLines={2}>
              {t('recipe.servings')}
            </Text>
            <View style={s.personnes}>
              <TouchableOpacity
                onPress={() => setHeads((n) => Math.max(1, n - 1))}
                disabled={heads <= 1}
                style={[s.personnesBtn, heads <= 1 && { opacity: 0.4 }]}
                hitSlop={{ left: 8, right: 4 }}
                accessibilityRole="button"
                accessibilityLabel={t('stepper.lessOf', { label: t('recipe.servings') })}
              >
                <Ionicons name="remove" size={20} color={T.ink} />
              </TouchableOpacity>
              <Text
                style={s.personnesVal}
                numberOfLines={1}
                accessibilityLabel={`${t('recipe.servings')} : ${heads}`}
              >
                {heads}
              </Text>
              <TouchableOpacity
                onPress={() => setHeads((n) => Math.min(24, n + 1))}
                disabled={heads >= 24}
                style={[s.personnesBtn, heads >= 24 && { opacity: 0.4 }]}
                hitSlop={{ left: 4, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={t('stepper.moreOf', { label: t('recipe.servings') })}
              >
                <Ionicons name="add" size={20} color={T.ink} />
              </TouchableOpacity>
            </View>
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

          <Text style={[s.course, { marginTop: 24 }]} numberOfLines={1}>
            {[
              t(`course.${recipe.course}`),
              pLevel ? '€'.repeat(pLevel) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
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
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setMenu(true)}
              style={s.partager}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
            >
              <Ionicons name="ellipsis-horizontal" size={15} color={T.ink} />
              <Text style={s.partagerTxt} numberOfLines={1}>{t('recipe.more', 'Plus d’actions')}</Text>
            </TouchableOpacity>
          </View>
          {times > 0 ? (
            <View style={s.cuisineFois}>
              <Ionicons name="checkmark-circle" size={16} color={T.brandDark} />
              <Text style={s.cuisineFoisTxt}>{t('recipe.cookedTimes', { count: times })}</Text>
            </View>
          ) : null}
          {desc ? <TexteEquilibre style={s.desc}>{desc}</TexteEquilibre> : null}

          {/* Bande sombre : kcal, protéines, prix de la part (ronds verrouillés, jamais ovales). */}
          {portion.length ? (
            <View style={s.bande} accessibilityRole="summary">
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
          ) : null}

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

          <Repli titre={t('recipe.steps')} compte={steps.length || null} ouvert nu>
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
          </Repli>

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
      {/* Croix et favori hors du défilement : sur la photo, puis dans une barre pleine avec le titre
          dès que le texte arrive dessous (jamais de bouton posé sur le texte). */}
      <View style={[s.topBtns, { paddingTop: insets.top + 12 }, entetePlein && s.topBtnsPlein]} pointerEvents="box-none">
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
          {entetePlein ? (
            <View style={{ marginEnd: 10 }}>
              <RoundIcon
                name="ellipsis-horizontal"
                onPress={() => setMenu(true)}
                label={t('recipe.more', 'Plus d’actions')}
                bg={MARCHE.card}
              />
            </View>
          ) : null}
          <RoundIcon
            name={fav ? 'heart' : 'heart-outline'}
            onPress={() => m.toggleFav(id)}
            label={t('recipe.favorite')}
            bg={MARCHE.card}
            color={fav ? T.brand : T.ink}
          />
        </View>
      </View>
      {/* « Cuisiner » toujours visible et « + » (au-dessus de la barre d'onglets, qui garde déjà la zone du bas). */}
      <View style={s.bar}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={stepsSt.status === 'loading' ? undefined : () => cuisiner()}
          style={[s.barBtn, compact && s.barBtnCompact]}
          accessibilityRole="button"
          accessibilityLabel={t('accueilSemaine.heros_cuisiner')}
          accessibilityState={{ busy: stepsSt.status === 'loading' }}
        >
          {stepsSt.status === 'loading' ? (
            <ActivityIndicator color={MARCHE.surAccent} />
          ) : (
            <>
              <Ionicons name="play" size={20} color={MARCHE.surAccent} />
              <Text style={s.barBtnTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {t('accueilSemaine.heros_cuisiner')}
              </Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={adding ? undefined : () => setAjout(true)}
          style={[s.barRond, compact && s.barRondCompact]}
          accessibilityRole="button"
          accessibilityLabel={t('parcours.add')}
          accessibilityState={{ busy: !!adding }}
        >
          {adding ? <ActivityIndicator color={T.ink} /> : <Ionicons name="add" size={26} color={T.ink} />}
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
      {ajout ? (
        <FeuilleActions
          titre={texts.recipeTitle(id)}
          actions={actionsAjout}
          onClose={() => setAjout(false)}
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
    top: -6,
    left: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    backgroundColor: T.bg,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 20,
    marginTop: -RECOUVRE,
    borderTopLeftRadius: RECOUVRE,
    borderTopRightRadius: RECOUVRE,
  },
  course: {
    fontSize: 12,
    fontWeight: '600',
    color: T.brandDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: { fontSize: 29, fontWeight: '800', letterSpacing: -0.8, color: T.ink, lineHeight: 34 },
  reperes: { fontSize: 15.5, lineHeight: 21, fontWeight: '600', color: T.muted, marginTop: 5 },
  reperesPersonnes: { fontWeight: '700', color: T.ink },
  // Nombre de personnes : − et + de 44 pt, faciles à toucher.
  personnesRang: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  personnesLab: { flex: 1, fontSize: 16, fontWeight: '700', color: T.ink, marginEnd: 12 },
  personnes: { flexDirection: 'row', alignItems: 'center' },
  personnesBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  personnesVal: { minWidth: 28, fontSize: 20, fontWeight: '800', color: T.ink, textAlign: 'center' },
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
  h2Row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 12,
  },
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
  repliNu: { marginTop: 24 },
  repliCompte: { fontSize: 16, fontWeight: '700', color: T.muted, marginEnd: 8 },
  repliTeteNu: { marginTop: 0, marginBottom: 8 },
  repliTitreNu: { fontSize: 22 },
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
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 10,
    paddingBottom: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: T.border,
    backgroundColor: T.bg,
  },
  // « Cuisiner » (grand, arrondi) et « + » rond : maquette du 31/12. La hauteur grandit avec un texte agrandi.
  barBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: MARCHE.accent,
  },
  barBtnCompact: { minHeight: 52, borderRadius: 26 },
  barBtnTxt: { fontSize: 19, fontWeight: '800', color: MARCHE.surAccent, marginStart: 8, flexShrink: 1 },
  barRond: {
    width: 60,
    height: 60,
    borderRadius: 30,
    flexShrink: 0,
    backgroundColor: MARCHE.second,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barRondCompact: { width: 52, height: 52, borderRadius: 26 },
  photoBadges: { position: 'absolute', left: TAILLES.marge, bottom: RECOUVRE + 12, flexDirection: 'row' },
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
  bubbles: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, marginHorizontal: -ECART_VIGNETTES / 2 },
  bubbleCell: { width: '25%', alignItems: 'center', paddingHorizontal: 1, marginBottom: 12 },
  bubbleTouche: { alignItems: 'center', alignSelf: 'stretch' },
  bubble: {
    borderRadius: 22,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bubbleOn: { opacity: 0.45 },
  bubbleBarre: { textDecorationLine: 'line-through' },
  bubbleEmoji: { fontSize: 32 },
  bubbleImg: { position: 'absolute', top: -1, left: -1, borderRadius: 22 },
  bubbleCheck: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleName: { fontSize: 13, lineHeight: 17, fontWeight: '700', color: T.ink, marginTop: 6, textAlign: 'center' },
  bubbleQty: { fontSize: 12.5, lineHeight: 16, fontWeight: '600', color: T.muted, marginTop: 1, textAlign: 'center' },
  plusN: { backgroundColor: T.brandSoft, borderColor: MARCHE.accent },
  plusNTxt: { fontSize: 21, fontWeight: '800', color: T.brandDark },
  voirMoins: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    paddingHorizontal: 16,
  },
  voirMoinsTxt: { ...TYPO.boutonPetit, color: T.ink, marginEnd: 6 },
  // « Remplacer » : pastille ⇄ en bas à droite de la bulle (comme la coche en haut à droite)
  subBadge: {
    position: 'absolute',
    start: '50%',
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
  faitBadge: { start: undefined, marginStart: 0, end: '50%' },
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
