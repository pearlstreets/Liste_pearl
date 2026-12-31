// Recettes : une barre (recherche par mots-clés ou demande en phrase), 4 vues (Idées, Favoris, Mes recettes,
// Historique), bouton « Filtres (N) » et sa feuille ; « De saison », « Dans mon frigo » (anti-gaspi) et
// « Cuisine en lot » en cartes en tête d'Idées, avec les sélections par groupe.
import React, {
  memo,
  useMemo,
  useState,
  useDeferredValue,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import { useIsFocused } from '@react-navigation/native';
import {
  BackHandler,
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Platform,
  InteractionManager,
  AppState,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  searchRecipes,
  recipesByPantry,
  eligibleRecipes,
  searchCatalog,
  pantryCatalog,
  buildSearchIndex,
  eligibleCatalog,
  catalogActive,
  idFromRow,
  formatEur,
  PLENTY_VEG,
  genHealthAsync,
  personsFor,
  visibleGroups,
} from '../../lib/menus';
import { groupOfRecipe } from '../../lib/menus/groups';
import { getCore } from '../../lib/menus/catalog';
import { selectionsAccueil } from '../../lib/menus/accueil';
import { fetesTriees } from '../../lib/menus/fetes';
import {
  filtresInitiaux,
  pucesActives,
  retirerPuce,
  filtrerHistorique,
  affinerResultats,
  basculer,
} from '../../lib/menus/filtresRecettes';
import { T, TAILLES } from './theme';
import { Chip, Empty, PrimaryButton, GhostButton } from './ui';
import { listeCarnets, favorisDuCarnet } from '../../lib/menus/carnets';
import { warningList } from './Sheets';
import RECIPE_IMAGES from '../../lib/menus/recipeImages';
import { distinctPhotoRecipes } from '../../lib/menus/photoUrls';
import { remoteRecipePhotoUri } from '../../lib/menus/photoManifest';
import FeuilleFiltres, { TEMPS } from './FeuilleFiltres';
import { useRangeeSens } from './muscu/kit';
import { DejaChezVousCarte, DejaChezVousFeuille } from './DejaChezVous';
import { clesChezVous } from '../../lib/menus/dejaChezVous';
import { lireStock } from '../../lib/menus/goutsModele';
import { calculerPrixCatalogue, prixAvecRemplacements, prixCatalogueEnMemoire } from '../../lib/menus/prixCatalogue';
import { eligiblesCuisinees } from '../../lib/menus/eligiblesCuisinees';
import RecipeVisual from './RecipeVisual';
import dernierCalcul from './dernierCalcul';
import { useMenus, conflictList } from './MenusContext';
import useT from './useT';
import { isolerPrix } from './MealCard';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import BarreDemander from './demander/BarreDemander';
import { construireLexique } from '../../lib/menus/demander';
import { rechercheExacte } from '../../lib/menus/ingredientsExacts';
import { listerProches } from '../../lib/menus/demanderRecettes';
import { MARCHE, RAYON, TYPO, rondNav, ICONE_NAV } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { dureeTexte } from '../../lib/menus/duree';
import { connusEnPremier } from '../../lib/menus/paysConnus';
import { paysIci, nomPays, REPAS_PAYS, repasDeLHeure } from '../../lib/menus/paysIci';

// Vues visibles : 4 au plus. « De saison » et « Dans mon frigo » restent des vues, ouvertes par leur carte
// en tête d'Idées (retour par la flèche ou « Idées ») ; « Cuisine en lot » ouvre son écran.
const MODES = ['ideas', 'favorites', 'myRecipes', 'history'];
const SOUS_IDEES = ['season', 'fridge'];
const CARTES_IDEES = ['season', 'fridge', 'batch'];
const MODE_ICON = {
  ideas: 'search',
  myRecipes: 'book',
  favorites: 'heart',
  season: 'leaf',
  fridge: 'snow',
  batch: 'layers',
  fetes: 'gift',
  history: 'time',
};
// Ajout à la semaine : écran du calendrier chargé au premier ajout seulement.
const AddToWeekSheet = (props) => {
  const Feuille = require('./MonthScreen').AddToWeekSheet;
  return <Feuille {...props} />;
};
const PAGE = 30; // recettes ajoutées à chaque fin de liste
const FRIDGE_LIMIT = 60;
const FRIDGE_MAX_MISSING = 5;
// Etat du bouton d'ajout par recette ET par liste de manquants : si le frigo change, le bouton se réarme.
const fridgeKey = (it) => `${it.recipe.id}:${it.missing.join(',')}`;
const DEBOUNCE_MS = 130; // attente apres la derniere frappe avant de relancer la recherche
// Rangées de suggestions d'Idées (sans recherche ni filtre) : quelques recettes tirées par thème.
const SUGGEST_N = 10;
const BUDGET_SCAN = 40; // Petit budget : les moins chères parmi ce nombre de recettes tirées
const SUGGEST_THEMES = ['season', 'quick30', 'budget', 'balanced'];
const hashStr = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
};
// Positions tirées dans [0, total) selon le sel (stable pour la journée), sans doublon, au plus n.
const pickPositions = (total, salt, n) => {
  const out = [];
  if (total <= 0) return out;
  const seen = new Set();
  let h = hashStr(salt);
  for (let k = 0; k < n * 6 && out.length < n && seen.size < total; k++) {
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x9e3779b9;
    h = (h ^ (h >>> 13)) >>> 0;
    const p = h % total;
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  }
  for (let p = 0; out.length < n && p < total; p++)
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  return out;
};

// Ordre sans recherche : les recettes relues d'abord, puis les générées dans un ordre mélangé stable pour la journée.
const feedSeed = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

// Retour sur Recettes : la liste, les suggestions et la cuisine d'ici de la page d'accueil (sans recherche ni
// filtre) sont reprises telles quelles tant que leurs entrées n'ont pas changé.
const garderBase = dernierCalcul();
const garderResultats = dernierCalcul();
const garderSuggestions = dernierCalcul();
const garderLocales = dernierCalcul();
// Repères santé déjà prêts : { core, tl } du catalogue et de la langue préparés.
let santePrete = null;

// Une entrée de liste est un numéro : >= 0 case générée, < 0 recette de result.legacy[-v - 1].
const recipeOf = (res, v, catalog) => (v < 0 ? res.legacy[-v - 1] : catalog.getRow(v));
const idOfRef = (res, v) => (v < 0 ? res.legacy[-v - 1].id : idFromRow(v));

// Objets constants : aucune nouvelle valeur par ligne a chaque rendu.
const HIT = { top: 10, bottom: 10, left: 10, right: 10 };
const HIT_COEUR = { top: 4, bottom: 4, left: 4, right: 4 };
// Grille de recettes : deux colonnes, photo carrée (plafonnée sur tablette).
const COLONNES = 2;
const ESPACE = 12;
const COTE_MAX = 320;

// Pastille sombre de durée (« 45 min », « 60 jours ») posée sur la photo d'une recette (temps réel de la recette, rien si inconnu).
const BadgeMinutes = memo(function BadgeMinutes({ recipe }) {
  const t = useT();
  const n = recipe && recipe.timeMin;
  if (typeof n !== 'number' || !(n > 0)) return null;
  return (
    <View style={s.badgeMin} pointerEvents="none">
      <Text style={s.badgeMinTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {dureeTexte(t, n)}
      </Text>
    </View>
  );
});

const SuggestCard = memo(function SuggestCard({ recipe, title, meta, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={() => onPress(recipe.id)}
      style={s.sugCard}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={s.sugPhoto}>
        <RecipeVisual recipe={recipe} height={96} radius={14} />
        <BadgeMinutes recipe={recipe} />
      </View>
      <Text style={s.sugTitle} numberOfLines={2}>
        {title}
      </Text>
      <Text style={s.sugMeta} numberOfLines={2}>
        {meta}
      </Text>
    </TouchableOpacity>
  );
});

// Carte d'une recette, deux par ligne : grande photo carrée, cœur posé dessus, titre, puis temps et prix.
// Le calendrier et les calories sont sur la fiche. Cœur à côté du bouton de la carte, jamais dedans
// (sur le web cela donnerait <button> dans <button>).
const RecipeCard = memo(function RecipeCard({ recipe, title, ingredients, meta, extra, fav, onPress, onFav }) {
  const { width } = useWindowDimensions();
  const cote = Math.min(COTE_MAX, Math.round((width - 2 * TAILLES.marge - ESPACE) / 2));
  return (
    <View>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => onPress(recipe.id)}
        accessibilityRole="button"
        accessibilityLabel={[title, meta, extra].filter(Boolean).join(', ')}
      >
        <RecipeVisual recipe={recipe} ingredients={ingredients} height={cote} radius={18} />
        <TexteEquilibre style={s.gridTitle} numberOfLines={2}>
          {title}
        </TexteEquilibre>
        <Text style={s.gridMeta} numberOfLines={2}>
          {meta}
        </Text>
        {extra ? (
          <Text style={s.gridExtra} numberOfLines={3}>
            {extra}
          </Text>
        ) : null}
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => onFav(recipe.id)}
        hitSlop={HIT_COEUR}
        style={s.gridCoeur}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ selected: !!fav }}
      >
        <Ionicons name={fav ? 'heart' : 'heart-outline'} size={21} color={fav ? T.brand : T.ink} />
      </TouchableOpacity>
    </View>
  );
});

// Carte d'accès en tête d'Idées (De saison, Dans mon frigo, Cuisine en lot).
const CarteIdee = memo(function CarteIdee({ mode, label, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(mode)}
      style={s.carte}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={s.carteIcone}>
        <Ionicons name={MODE_ICON[mode]} size={20} color={T.brandDark} />
      </View>
      <Text style={s.carteTxt} numberOfLines={2}>
        {label}
      </Text>
    </TouchableOpacity>
  );
});

// « Menus par fête » : carte sur toute la largeur, avec les prochaines fêtes.
const CarteFetes = memo(function CarteFetes({ onPress }) {
  const t = useT();
  const prochaines = useMemo(() => fetesTriees().slice(0, 3), []);
  const suite = prochaines.map((x) => t(`fetes.nom.${x}`)).join(' · ');
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress()}
      style={s.carteFetes}
      accessibilityRole="button"
      accessibilityLabel={`${t('fetes.titre')}, ${suite}`}
    >
      <View style={s.carteIcone}>
        <Ionicons name={MODE_ICON.fetes} size={20} color={T.brandDark} />
      </View>
      <View style={s.carteFetesCorps}>
        <Text style={s.carteFetesTitre} numberOfLines={1}>
          {t('fetes.titre')}
        </Text>
        <Text style={s.carteFetesTxt} numberOfLines={1}>
          {suite}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={T.faint} />
    </TouchableOpacity>
  );
});

// Bannière « Sélection » d'un groupe (reprise de l'accueil de Menus) : ouvre Idées filtré sur ce groupe.
const BanniereSelection = memo(function BanniereSelection({ recipe, group, kicker, title, cta, onPress }) {
  return (
    <View style={s.selection}>
      <RecipeVisual recipe={recipe} height={120} radius={0} />
      <View style={s.selectionBody}>
        <Text style={s.kicker} numberOfLines={1}>
          {kicker}
        </Text>
        <Text style={s.selectionTitle} numberOfLines={1}>
          {title}
        </Text>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => onPress(group)}
          style={s.smallBtn}
          accessibilityRole="button"
          accessibilityLabel={`${cta} ${title}`}
        >
          <Text style={s.smallBtnTxt} numberOfLines={1}>
            {cta}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

export default function DiscoverScreen({
  onOpenRecipe,
  onOpenWeek,
  onAddRecipe,
  onOpenBatch,
  onOpenFetes,
  initialGroup,
  // Barre Semaine / Recettes : elle défile avec la page.
  entete = null,
  // Faux pendant qu'un onglet est déplacé au doigt.
  defilable = true,
}) {
  const t = useT();
  const m = useMenus();
  const rangee = useRangeeSens();
  const { recipes, myRecipes, texts, ingredients, favorites, profile, fridge, history, lang } = m;
  const catalog = m.recipeById;
  const diets = profile && profile.diets; // version des grands classiques à montrer
  const useCat = catalogActive(catalog);
  const [modeChoisi, setMode] = useState('ideas');
  const [addRecipe, setAddRecipe] = useState(null);
  const [q, setQ] = useState('');
  // Recherche relancee 130 ms apres la derniere frappe (pas a chaque lettre), puis calcul differe ;
  // champ vide : liste complete tout de suite, sans attendre.
  const [qStable, setQStable] = useState('');
  useEffect(() => {
    if (!q) {
      setQStable('');
      return undefined;
    }
    const id = setTimeout(() => setQStable(q), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [q]);
  // Filtres réunis (feuille « Filtres ») : groupe, envies, repères santé (tous éteints par défaut : équilibré,
  // temps maximal, plein de légumes), une cuisine du monde. Sélection ouverte depuis l'accueil : liste déjà
  // filtrée sur ce groupe.
  const [filtresChoisis, setFiltres] = useState(() => filtresInitiaux(initialGroup));
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const pucesChoisies = useMemo(() => pucesActives(filtresChoisis), [filtresChoisis]);
  // Puce « Facile » : recettes de difficulté 1 seulement (searchIndex.js, maxDifficulty), à côté du bouton Filtres.
  const [easyChoisi, setEasy] = useState(false);
  const [mineChoisi, setMine] = useState(true);
  // Le toucher allume la puce ou l'onglet tout de suite (valeurs « choisies ») ; la liste suit dans un rendu différé,
  // où le mode, les filtres et la recherche changent ensemble.
  const qChoisi = q ? qStable : '';
  const choix = useMemo(
    () => ({ mode: modeChoisi, filtres: filtresChoisis, easy: easyChoisi, mine: mineChoisi, dq: qChoisi }),
    [modeChoisi, filtresChoisis, easyChoisi, mineChoisi, qChoisi]
  );
  const { mode, filtres, easy, mine, dq } = useDeferredValue(choix);
  const { group, tags, balanced, maxTime, plentyVeg, cuisine, maxCost, maxKcal, minProtein, tri } = filtres;
  const puces = useMemo(() => pucesActives(filtres), [filtres]);
  // Rond « Muscu » : recettes simples (faciles, 30 min au plus) et riches en protéines (30 g au moins).
  const muscuFacile = easyChoisi && filtresChoisis.minProtein === 30 && filtresChoisis.maxTime === 30;
  const effacerFiltres = useCallback(() => {
    setFiltres(filtresInitiaux(null));
    setEasy(false);
  }, []);
  // Le tri choisi reste tant que l'on est sur Recettes (sélection, onglet) : seul « Effacer les filtres »
  // ou la croix de sa puce le remet à « Pertinence ».
  const ouvrirGroupe = useCallback(
    (g) => {
      setFiltres((f) => ({ ...filtresInitiaux(null), group: g, tri: f.tri }));
      setEasy(false);
      setMode('ideas');
    },
    []
  );
  // « Voir tout » d'une ligne de l'accueil Recettes : De saison = son onglet ; sinon la liste des idées filtrée
  // (30 min au plus, équilibré, ou triée du moins cher au plus cher), recherche vide.
  const voirTout = useCallback((key) => {
    setQ('');
    setEasy(false);
    if (key === 'season') {
      setFiltres((f) => ({ ...filtresInitiaux(null), tri: f.tri }));
      setMode('season');
      return;
    }
    const base = filtresInitiaux(null);
    if (key === 'quick30') base.maxTime = 30;
    if (key === 'balanced') base.balanced = true;
    if (key === 'budget') base.tri = 'prix';
    setFiltres(base);
    setMode('ideas');
  }, []);
  // Changement d'onglet (Idées, Favoris, Mes recettes, Historique) : filtres et recherche repartent de zéro,
  // pour que chaque onglet montre tout (Favoris : tous les favoris).
  const changerMode = useCallback(
    (x) => {
      if (x !== modeChoisi) {
        setFiltres((f) => ({ ...filtresInitiaux(null), tri: f.tri }));
        setEasy(false);
        setQ('');
      }
      setMode(x);
    },
    [modeChoisi]
  );
  // « Dans mon frigo » : même feuille que « Ce que j'ai déjà » (garde-manger réuni), puis ses recettes.
  const [frigoOuvert, setFrigoOuvert] = useState(false);
  // Autre onglet du bas touché : les feuilles se ferment (pas de feuille oubliée au retour).
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) return;
    setAddRecipe(null);
    setFiltresOuverts(false);
    setFrigoOuvert(false);
  }, [focused]);
  // Retour Android : ferme d'abord la feuille ouverte (le reste est géré par l'onglet Menus).
  const feuilleOuverte = !!(addRecipe || filtresOuverts || frigoOuvert);
  useEffect(() => {
    if (!focused || !feuilleOuverte || !BackHandler || !BackHandler.addEventListener) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setAddRecipe(null);
      setFiltresOuverts(false);
      setFrigoOuvert(false);
      return true;
    });
    return () => sub && sub.remove && sub.remove();
  }, [focused, feuilleOuverte]);
  const activeLinesMenus = m.activeLines;
  // Carte du garde-manger : tout ce qui est chez vous (« Cette semaine » et « Toujours »), sans les aliments
  // « Cette semaine » dont la date est passée (même règle que m.chezVous).
  const pantryProfil = profile && Array.isArray(profile.pantry) ? profile.pantry : null;
  const toutChezVous = useMemo(
    () => clesChezVous(lireStock(fridge, m.fridgeDetails).cles, pantryProfil),
    [fridge, m.fridgeDetails, pantryProfil]
  );
  const menuKeysFrigo = useMemo(
    () => (Array.isArray(activeLinesMenus) ? activeLinesMenus.map((l) => l.key) : []),
    [activeLinesMenus]
  );
  // Vue d'Idées (De saison) ou Cuisine en lot (son écran).
  const ouvrirCarte = useCallback(
    (x) => {
      if (x === 'batch') {
        if (onOpenBatch) onOpenBatch();
      } else if (x === 'fridge') setFrigoOuvert(true);
      else setMode(x);
    },
    [onOpenBatch]
  );
  // Carnet choisi en mode favoris (null = tous les favoris).
  const [carnet, setCarnet] = useState(null);
  const carnetsListe = useMemo(() => listeCarnets(m.carnets, lang), [m.carnets, lang]);
  const carnetOk = carnet && carnetsListe.some((c) => c.id === carnet) ? carnet : null;
  const favFiltre = useMemo(
    () =>
      mode === 'favorites' && carnetOk
        ? favorisDuCarnet(m.carnets, carnetOk, favorites)
        : favorites,
    [mode, carnetOk, m.carnets, favorites]
  );
  // Repères santé du catalogue prêts : la rangée « Équilibré » attend ce calcul (jamais fait d'un bloc au rendu).
  const [healthReady, setHealthReady] = useState(
    () => !!santePrete && santePrete.tl === (texts.lang || lang) && santePrete.core === getCore()
  );
  // Recherche ou filtre changé : la liste repart sur les premiers résultats.
  // Deja en haut : pas de defilement force (un defilement a chaque recherche, espace de plus d'une demi-seconde,
  // fait croire a la liste qu'elle est lente a se mettre a jour).
  const listRef = useRef(null);
  const offsetRef = useRef(0);
  const hautRef = useRef(0); // hauteur du haut de page, qui défile avec la liste
  useEffect(() => {
    // Seulement au-delà du haut (onglets, recherche, modes) : les filtres touchés restent sous le doigt.
    if (listRef.current && offsetRef.current > hautRef.current) {
      listRef.current.scrollToOffset({ offset: hautRef.current, animated: false });
      offsetRef.current = hautRef.current;
    }
  }, [mode, dq, group, filtres.pays, filtres.repas, tags, balanced, maxTime, easy, plentyVeg, cuisine, maxCost, maxKcal, minProtein, tri]);
  const onScrollEnd = useCallback((e) => {
    offsetRef.current = e.nativeEvent.contentOffset.y;
  }, []);
  const [useUp, setUseUp] = useState([]);

  // Ses propres recettes restent toujours visibles : leurs tags sont inconnus, l'écran avertit.
  // Catalogue complet : la partie écrite à la main (objets) et les cases admises (masque), jamais 12 000 objets.
  const remplacements = m.substitutions; // ingrédients remplacés, par recette
  const base = useMemo(() => {
    // « Adapté à mon profil » juge la recette telle qu'elle sera cuisinée
    const cuisinees = (b) =>
      eligiblesCuisinees(b, {
        substitutions: remplacements,
        recipeById: (id) => catalog.get(id),
        ingredients,
        profile,
      });
    if (mode === 'myRecipes') return { legacy: myRecipes, allowed: null };
    // Favoris : tous, même ceux hors du profil actuel (un favori n'est jamais caché).
    const tout = !mine || mode === 'favorites';
    if (useCat) {
      if (tout) return { legacy: undefined, allowed: null };
      return garderBase([getCore(), catalog, myRecipes, ingredients, profile, remplacements], () => {
        const el = eligibleCatalog(catalog, ingredients, profile);
        return cuisinees({
          legacy: [...el.legacyAll, ...myRecipes.filter((r) => !el.legacyAllIds.has(r.id))],
          allowed: el.gen.all,
        });
      });
    }
    if (tout) return { legacy: recipes, allowed: null };
    const all = eligibleRecipes({ recipes, ingredients, profile }).all;
    const vus = new Set(all.map((r) => r.id));
    return cuisinees({ legacy: [...all, ...myRecipes.filter((r) => !vus.has(r.id))], allowed: null });
  }, [mode, mine, useCat, catalog, recipes, myRecipes, ingredients, profile, remplacements]);
  const month = new Date().getMonth();
  const seed = useMemo(feedSeed, []);
  const tl = texts.lang || lang;

  // Index de titres de la langue : construit par tranches à l'ouverture, pour que la première frappe soit rapide.
  useEffect(() => {
    if (!useCat) return undefined;
    let off = false;
    buildSearchIndex(tl, {
      yieldFn: () => new Promise((r) => setTimeout(r, 0)),
      cancelled: () => off,
    })
      // puis les repères santé du catalogue (légumes, cuisine), pour que la première puce réponde tout de suite
      .then(() =>
        off
          ? null
          : genHealthAsync(undefined, {
              yieldFn: () => new Promise((r) => setTimeout(r, 0)),
              cancelled: () => off,
            })
      )
      .then(() => {
        if (off) return;
        santePrete = { core: getCore(), tl };
        setHealthReady(true);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [useCat, tl]);

  // Prix par portion, temps et protéines de chaque case du catalogue (colonnes déjà en mémoire) : filtre
  // « Budget par portion » et tris. Recettes écrites à la main : coût estimé pour une personne.
  // Tri par prix et budget par portion : le prix exact affiché sur les cartes (convives du foyer, placard
  // exclu), calculé par tranches en arrière-plan puis gardé ; en attendant, l'arrondi au dixième de la colonne.
  const persFoyer = useMemo(() => personsFor(profile, null, null), [profile]);
  const prixVoulu = useCat && (tri === 'prix' || maxCost > 0);
  const [prixCalc, setPrixCalc] = useState(null);
  const prixExacts = prixVoulu
    ? prixCatalogueEnMemoire(ingredients, persFoyer, pantryProfil) ||
      (prixCalc && prixCalc.ingredients === ingredients && prixCalc.pers === persFoyer && prixCalc.pantry === pantryProfil
        ? prixCalc.prix
        : null)
    : null;
  const prixManquent = prixVoulu && !prixExacts;
  // Pendant un recalcul (foyer ou placard changé), les derniers prix exacts restent utilisés : l'ordre ne
  // repasse pas par l'arrondi au dixième puis ne saute pas une seconde fois.
  const prixAffiches =
    prixExacts || (prixVoulu && prixCalc && prixCalc.ingredients === ingredients ? prixCalc.prix : null);
  // Tri « Prix » choisi avant le premier calcul : l'ordre précédent reste affiché jusqu'aux prix exacts,
  // puis la liste passe une seule fois à l'ordre par prix (jamais d'ordre provisoire sur l'arrondi).
  const [triAvant, setTriAvant] = useState(tri);
  const triEffectif = tri === 'prix' && prixVoulu && !prixAffiches ? triAvant : tri;
  useEffect(() => {
    if (triEffectif !== triAvant) setTriAvant(triEffectif);
  }, [triEffectif, triAvant]);
  useEffect(() => {
    if (!prixManquent) return undefined;
    let off = false;
    let tache = null;
    calculerPrixCatalogue({
      ingredients,
      persons: persFoyer,
      pantry: pantryProfil,
      // chaque tranche attend la fin des gestes et animations en cours, puis laisse passer une image
      yieldFn: () =>
        new Promise((r) => {
          tache = InteractionManager.runAfterInteractions(() => setTimeout(r, 0));
        }),
      cancelled: () => off,
    })
      .then((prix) => {
        if (!off && prix) setPrixCalc({ prix, ingredients, pers: persFoyer, pantry: pantryProfil });
      })
      .catch(() => {});
    return () => {
      off = true;
      if (tache && typeof tache.cancel === 'function') tache.cancel();
    };
  }, [prixManquent, ingredients, persFoyer, pantryProfil]);
  // recettes avec un ingrédient remplacé : triées et filtrées au prix affiché sur leur carte
  const prixCuisines = useMemo(
    () =>
      prixAvecRemplacements(prixAffiches, {
        substitutions: remplacements,
        ingredients,
        persons: persFoyer,
        pantry: pantryProfil,
      }),
    [prixAffiches, remplacements, ingredients, persFoyer, pantryProfil]
  );
  const cols = useMemo(() => {
    if (!useCat || !catalog || typeof catalog.column !== 'function') return null;
    try {
      return {
        cost: catalog.column('cost'),
        time: catalog.column('time'),
        prot: catalog.column('prot'),
        prix: prixCuisines,
      };
    } catch {
      return null;
    }
  }, [useCat, catalog, prixCuisines]);
  const coutRecette = m.costOf;
  const infoLegacy = useCallback(
    (r) => {
      let cout = 0;
      try {
        // même prix que la carte : par personne, pour les convives du foyer
        const c = coutRecette ? coutRecette(r, persFoyer) : null;
        cout = c && c.perPerson > 0 ? c.perPerson : 0;
      } catch {
        cout = 0;
      }
      return {
        cout,
        temps: Number(r.timeMin) || 0,
        prot: Number(r.protein) || 0,
        kcal: Number(r.kcal) || 0,
      };
    },
    [coutRecette, persFoyer]
  );

  // « pâtes steak haché » tapé dans la recherche : recettes qui contiennent exactement ces ingrédients.
  const chercheTexte = !!dq.trim();
  const reperes = useMemo(() => {
    if (!chercheTexte) return null;
    const noms = Object.keys(ingredients || {}).map((key) => ({ key, name: texts.ingredientName(key) }));
    return { lexique: construireLexique(t), noms, ingredients };
  }, [chercheTexte, ingredients, texts, t]);
  // Mes recettes : ingrédients écrits librement, recherche habituelle.
  const exact = useMemo(
    () => (reperes && mode !== 'myRecipes' ? rechercheExacte(dq, reperes) : null),
    [dq, reperes, mode]
  );

  // Accueil de Recettes : ni recherche, ni filtre, ni tri (une puce).
  const noFilter =
    mode === 'ideas' &&
    !dq &&
    puces.length === 0 &&
    !group &&
    tags.length === 0 &&
    !balanced &&
    !maxTime &&
    !easy &&
    !plentyVeg &&
    !cuisine;
  const results = useMemo(() => {
    if (mode === 'fridge' || mode === 'history') return null;
    const calculer = (nePasGarder) => {
      const opts = {
        query: exact ? exact.query : dq,
        diets,
        filters: {
          ...(exact ? exact.filters : null),
          group: group || undefined,
          pays: filtres.pays || undefined,
          groups: REPAS_PAYS[filtres.repas],
          // une boisson n'est pas une idée de repas : elle reste dans le groupe Boissons, la recherche et les favoris
          sansBoissons: (mode === 'ideas' || mode === 'season') && !group && !dq.trim(),
          tags,
          favoritesOnly: mode === 'favorites',
          favorites: favFiltre,
          month: mode === 'season' ? month : undefined,
          maxTimeMin: maxTime || undefined,
          maxDifficulty: easy ? 1 : undefined,
          balanced: balanced || undefined,
          minVeg: plentyVeg ? PLENTY_VEG : undefined,
          cuisine: cuisine || undefined,
          maxKcal: maxKcal || undefined,
          minProtein: minProtein || undefined,
        },
        titleOf: (r) => texts.recipeTitle(r.id),
        ingredientNameOf: (k) => texts.ingredientName(k),
      };
      const affiner = { maxCost, maxKcal, minProtein, tri: triEffectif };
      // Après les recettes exactes : les recettes personnelles trouvées par leur titre, puis celles qui utilisent un
      // seul des ingrédients tapés (burgers, autres plats de pâtes...).
      const avecProches = (refs, legacy) => {
        if (!exact) return { total: refs.length, refs: Array.from(refs), legacy };
        const vus = new Set(legacy.map((r) => r.id));
        const perso = searchRecipes(
          (base.legacy || recipes || []).filter((r) => r && r.custom && !vus.has(r.id)),
          {
            ...opts,
            query: dq,
            filters: { ...opts.filters, requiredIngredients: undefined, excludedIngredients: undefined },
          }
        );
        const proches = listerProches(
          { catalog: useCat ? catalog : null, recipes, base, ingredients, profile, lang: tl, texts },
          {
            filtres: { ...opts.filters, requiredIngredients: undefined },
            have: exact.groupes.flat(),
            groupes: exact.groupes,
            limite: 40,
            placard: true,
          }
        ).map((x) => x.recipe);
        const plus = [...perso, ...proches.filter((r) => !vus.has(r.id) && !perso.includes(r))];
        const n = legacy.length;
        const tout = [...legacy, ...plus];
        const suite = affinerResultats(
          plus.map((_, i) => -(n + i + 1)),
          tout,
          affiner,
          null,
          infoLegacy
        );
        const ordre = [...refs, ...suite];
        return { total: ordre.length, refs: ordre, legacy: tout };
      };
      if (useCat && mode !== 'myRecipes') {
        try {
          const r = searchCatalog({
            ...opts,
            catalog,
            lang: tl,
            legacyList: base.legacy,
            allowedRows: base.allowed,
            shuffleSeed: seed,
            diversify: true,
          });
          const refs = affinerResultats(
            filtres.pays && !dq ? connusEnPremier(r.refs, r.legacy, filtres.pays, idFromRow) : r.refs,
            r.legacy,
            { maxCost, maxKcal, minProtein, tri: triEffectif },
            cols,
            infoLegacy
          );
          return avecProches(refs, r.legacy);
        } catch {
          /* repli : recettes écrites à la main seules */
          nePasGarder();
        }
      }
      const list = searchRecipes(base.legacy || recipes, opts);
      const refs = affinerResultats(
        list.map((_, i) => -(i + 1)),
        list,
        { maxCost, maxKcal, minProtein, tri: triEffectif },
        null,
        infoLegacy
      );
      return avecProches(refs, list);
    };
    // Sans filtre ni tri, le prix (cols, infoLegacy) n'entre pas dans le calcul.
    return noFilter && mine && useCat
      ? garderResultats([getCore(), base, catalog, recipes, ingredients, profile, texts, tl, seed, diets], calculer)
      : calculer(() => {});
  }, [
    mode,
    base,
    dq,
    exact,
    group,
    filtres.pays,
    filtres.repas,
    tags,
    balanced,
    maxTime,
    easy,
    plentyVeg,
    cuisine,
    maxCost,
    maxKcal,
    minProtein,
    triEffectif,
    cols,
    infoLegacy,
    favFiltre,
    month,
    texts,
    useCat,
    catalog,
    tl,
    seed,
    recipes,
    ingredients,
    profile,
    diets,
    noFilter,
    mine,
  ]);

  // Pagination : 30 recettes d'abord, 30 de plus à chaque fin de liste ; repart à 30 quand les résultats changent.
  // La clé de pagination ignore les favoris hors du mode favoris : cocher un cœur ne ramène pas la liste à 30.
  const favDep = mode === 'favorites' ? favFiltre : null;
  const pageKey = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      mode,
      base,
      dq,
      group,
      filtres.pays,
      filtres.repas,
      tags,
      balanced,
      maxTime,
      easy,
      plentyVeg,
      cuisine,
      maxCost,
      maxKcal,
      minProtein,
      tri,
      month,
      texts,
      useCat,
      catalog,
      tl,
      seed,
      recipes,
      favDep,
    ]
  );
  const [page, setPage] = useState({ res: null, n: PAGE });
  const shown = results && page.res === pageKey ? page.n : PAGE;
  const onEnd = useCallback(() => {
    if (results && shown < results.total) setPage({ res: pageKey, n: shown + PAGE });
  }, [results, shown, pageKey]);
  const pageData = useMemo(() => (results ? results.refs.slice(0, shown) : []), [results, shown]);

  // Avec ce que j'ai : placard du foyer compté comme présent, préférences rapide et équilibré respectées,
  // classement par nombre d'ingrédients manquants (aucun d'abord, puis 1, 2...).
  const fridgeResults = useMemo(() => {
    if (mode !== 'fridge' || fridge.length === 0) return [];
    const toUseUp = useUp.filter((k) => fridge.includes(k));
    const pf = profile && profile.prefs;
    const filters = {
      sansBoissons: true,
      maxTimeMin: pf && pf.quick > 0 ? pf.quick : undefined,
      balanced: pf && pf.balanced === true ? true : undefined,
    };
    const common = {
      ingredients,
      diets,
      toUseUp,
      filters,
      basics: profile && Array.isArray(profile.pantry) ? profile.pantry : [],
      byMissing: true,
      maxMissing: FRIDGE_MAX_MISSING,
      limit: FRIDGE_LIMIT,
    };
    if (useCat) {
      try {
        return pantryCatalog({
          ...common,
          catalog,
          legacyList: base.legacy,
          allowedRows: base.allowed,
          have: fridge,
        }).items;
      } catch {
        /* repli ci-dessous */
      }
    }
    return recipesByPantry(base.legacy || recipes, fridge, common);
  }, [mode, base, fridge, ingredients, useUp, useCat, catalog, recipes, profile, diets]);

  // Ajout des seuls ingrédients manquants à la liste (portions du foyer, sans doublon).
  const [fridgeAdded, setFridgeAdded] = useState({});
  const addMissing = useCallback(
    async (item) => {
      const id = fridgeKey(item);
      setFridgeAdded((a) => (a[id] === 'busy' ? a : { ...a, [id]: 'busy' }));
      let st = 'error';
      try {
        // ingrédient remplacé sur la fiche : la liste porte la clé du remplaçant
        const choix = (m.substitutions && m.substitutions[item.recipe.id]) || {};
        const r = await m.sendRecipeToList(
          item.recipe.id,
          personsFor(profile, null, null),
          item.missing.map((k) => choix[k] || k)
        );
        st = r && (r.status === 'ok' || r.status === 'already' || r.status === 'empty') ? 'ok' : 'error';
      } catch {
        st = 'error';
      }
      setFridgeAdded((a) => ({ ...a, [id]: st }));
    },
    [m, profile]
  );

  // Ligne d'infos d'une recette, calculee une fois par recette tant que foyer, langue et prix ne changent pas
  // (le defilement et un coeur coche ne refont pas le calcul du cout de chaque ligne visible).
  const { costOf, warningOf, conflictOf, toggleFav } = m;
  const metaOf = useMemo(() => {
    const cache = new Map();
    return (r) => {
      const hit = cache.get(r.id);
      if (hit !== undefined && hit.r === r) return hit.v;
      let v;
      if (r.custom) v = dureeTexte(t, r.timeMin);
      else {
        // portions du foyer (personnes renseignées comprises), comme la semaine
        const c = costOf(r, personsFor(profile, null, null));
        v = `${dureeTexte(t, r.timeMin)} · ${t('week.perPersonShort', { price: formatEur(c.perPerson, lang), defaultValue: '{{price}} par pers.' })}`;
        v = isolerPrix(isolerUnitesLatines(v, lang), lang);
      }
      cache.set(r.id, { r, v });
      return v;
    };
  }, [costOf, profile, t, lang]);
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  // Rangées de suggestions d'Idées : seulement sans recherche ni filtre. Chaque thème tire quelques positions
  // dans ses résultats (mélange stable de la journée), une recette n'apparaît que dans une rangée,
  // et seules ces quelques dizaines de recettes deviennent des objets. Un filtre de la feuille (prix, protéines,
  // kcal, tri…) compte aussi : les résultats filtrés passent alors en premier, sans les sélections.
  const healthOk = !useCat || healthReady;
  const suggestions = useMemo(() => {
    if (!noFilter) return [];
    const calculer = (nePasGarder) => {
      const used = new Set();
      const persons = personsFor(profile, null, null);
      const filtersOf = {
        season: { month },
        quick30: { maxTimeMin: 30 },
        budget: {},
        balanced: { balanced: true },
      };
      const rows = [];
      for (const key of SUGGEST_THEMES) {
        if (key === 'balanced' && !healthOk) continue;
        const opts = {
          query: '',
          diets,
          filters: { ...filtersOf[key], sansBoissons: true },
          titleOf: (r) => texts.recipeTitle(r.id),
          ingredientNameOf: (k) => texts.ingredientName(k),
        };
        let total = 0;
        let at = () => null;
        let done = false;
        if (useCat) {
          try {
            const r = searchCatalog({
              ...opts,
              catalog,
              lang: tl,
              legacyList: base.legacy,
              allowedRows: base.allowed,
              shuffleSeed: seed,
            });
            total = r.total;
            at = (p) => recipeOf(r, r.refs[p], catalog);
            done = true;
          } catch {
            /* repli : recettes écrites à la main seules */
            nePasGarder();
          }
        }
        if (!done) {
          const list = searchRecipes(base.legacy || recipes, opts);
          total = list.length;
          at = (p) => list[p];
        }
        const want = key === 'budget' ? BUDGET_SCAN : SUGGEST_N;
        let picked = [];
        for (const p of pickPositions(total, `${seed}-${key}`, want + SUGGEST_N)) {
          const r = at(p);
          if (!r || used.has(r.id) || (key === 'budget' && r.custom)) continue;
          picked.push(r);
          if (picked.length >= want) break;
        }
        if (key === 'budget') {
          picked = picked
            .map((r) => ({ r, c: costOf(r, persons).perPerson }))
            .filter((x) => x.c > 0)
            .sort((a, b) => a.c - b.c)
            .slice(0, SUGGEST_N)
            .map((x) => x.r);
        }
        if (!picked.length) continue;
        for (const r of picked) used.add(r.id);
        rows.push({ key, recipes: picked });
      }
      return rows;
    };
    return mine && useCat
      ? garderSuggestions(
          [getCore(), healthOk, month, profile, texts, catalog, tl, base, seed, recipes, costOf, diets],
          calculer
        )
      : calculer(() => {});
  }, [noFilter, healthOk, month, profile, texts, useCat, catalog, tl, base, seed, recipes, costOf, diets, mine]);

  // Ligne courte d'une carte de suggestion : temps · prix par personne.
  const sugMetaOf = useCallback(
    (r) => {
      if (r.custom) return dureeTexte(t, r.timeMin);
      const c = costOf(r, personsFor(profile, null, null));
      const v = `${dureeTexte(t, r.timeMin)} · ${t('week.perPerson', { price: formatEur(c.perPerson, lang) })}`;
      return isolerPrix(isolerUnitesLatines(v, lang), lang);
    },
    [costOf, profile, t, lang]
  );

  // Cuisine du pays où se trouve la personne, en premier : petit-déjeuner, midi et soir ou dessert selon l'heure.
  const pays = useMemo(() => (focused ? paysIci(lang) : null), [focused, lang]);
  const paysGarde = useRef(pays);
  if (pays) paysGarde.current = pays;
  const [repasIci, setRepasIci] = useState(() => repasDeLHeure(new Date().getHours()));
  // Retour sur l'écran à un autre moment de la journée : le repas suit l'heure (sinon le choix touché reste).
  const momentVu = useRef(repasDeLHeure(new Date().getHours()));
  useEffect(() => {
    const suivre = () => {
      const x = repasDeLHeure(new Date().getHours());
      if (x === momentVu.current) return;
      momentVu.current = x;
      setRepasIci(x);
    };
    if (!focused) return undefined;
    suivre();
    const abo = AppState.addEventListener('change', (e) => e === 'active' && suivre());
    return () => abo.remove();
  }, [focused]);
  const labelRepas = (x) =>
    t(x === 'matin' ? 'meals.breakfast' : x === 'dessert' ? 'course.dessert' : 'ici.midiSoir');
  const codePays = paysGarde.current;
  const locales = useMemo(() => {
    if (!noFilter || !useCat || !codePays) return {};
    const calculer = (nePasGarder) => {
      const out = {};
      for (const cle of Object.keys(REPAS_PAYS)) {
        try {
          const r = searchCatalog({
            query: '',
            diets,
            filters: { pays: codePays, groups: REPAS_PAYS[cle] },
            titleOf: (x) => texts.recipeTitle(x.id),
            ingredientNameOf: (k) => texts.ingredientName(k),
            catalog,
            lang: tl,
            legacyList: base.legacy,
            allowedRows: base.allowed,
            shuffleSeed: seed,
          });
          const refs = connusEnPremier(r.refs, r.legacy, codePays, idFromRow);
          const l = [];
          for (let p = 0; p < refs.length && l.length < SUGGEST_N; p++) {
            const x = recipeOf(r, refs[p], catalog);
            if (x) l.push(x);
          }
          if (l.length) out[cle] = l;
        } catch {
          /* catalogue pas prêt : la rangée attend */
          nePasGarder();
        }
      }
      return out;
    };
    return mine
      ? garderLocales([getCore(), codePays, texts, catalog, tl, base, seed, diets], calculer)
      : calculer(() => {});
  }, [noFilter, useCat, codePays, texts, catalog, tl, base, seed, diets, mine]);
  const repasOuverts = Object.keys(locales);
  const repasVu = locales[repasIci] ? repasIci : repasOuverts.includes('plat') ? 'plat' : repasOuverts[0];
  const titreIci = codePays ? t('ici.titre', { pays: nomPays(codePays, lang) }) : '';
  const rangeeIci = repasVu ? (
    <View>
      <View style={s.ligneTete}>
        <Text style={[s.sectionTitre, s.ligneTitre]} numberOfLines={1} accessibilityRole="header">
          {titreIci}
        </Text>
        <TouchableOpacity
          onPress={() => {
            setQ('');
            setEasy(false);
            setFiltres({ ...filtresInitiaux(null), pays: codePays, repas: repasVu });
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`${t('discover.voirTout')}, ${titreIci}, ${labelRepas(repasVu)}`}
          style={s.voirTout}
        >
          <Text style={s.voirToutTxt}>{t('discover.voirTout')}</Text>
          <Ionicons name="chevron-forward" size={15} color={T.ink} />
        </TouchableOpacity>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.filtersBar}
        contentContainerStyle={s.filters}
      >
        {repasOuverts.map((x) => (
          <Chip small key={x} label={labelRepas(x)} on={x === repasVu} onPress={() => setRepasIci(x)} />
        ))}
      </ScrollView>
      <FlatList
        key={repasVu}
        horizontal
        data={locales[repasVu]}
        keyExtractor={(r) => r.id}
        showsHorizontalScrollIndicator={false}
        style={s.filtersBar}
        contentContainerStyle={s.sugList}
        initialNumToRender={4}
        renderItem={({ item: r }) => (
          <SuggestCard recipe={r} title={texts.recipeTitle(r.id)} meta={sugMetaOf(r)} onPress={onOpenRecipe} />
        )}
      />
    </View>
  ) : null;

  const suggestRows = suggestions.length ? (
    <View>
      {suggestions.map((row) => (
        <View key={row.key}>
          {/* Titre de la ligne + « Voir tout » : la liste complète du thème, déjà filtrée, avec la recherche. */}
          <View style={s.ligneTete}>
            <Text style={[s.sectionTitre, s.ligneTitre]} numberOfLines={1} accessibilityRole="header">
              {t(`discover.suggest.${row.key}`)}
            </Text>
            <TouchableOpacity
              onPress={() => voirTout(row.key)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`${t('discover.voirTout')}, ${t(`discover.suggest.${row.key}`)}`}
              style={s.voirTout}
            >
              <Text style={s.voirToutTxt}>{t('discover.voirTout')}</Text>
              <Ionicons name="chevron-forward" size={15} color={T.ink} />
            </TouchableOpacity>
          </View>
          <FlatList
            horizontal
            data={row.recipes}
            keyExtractor={(r) => r.id}
            showsHorizontalScrollIndicator={false}
            style={s.filtersBar}
            contentContainerStyle={s.sugList}
            initialNumToRender={4}
            renderItem={({ item: r }) => (
              <SuggestCard
                recipe={r}
                title={texts.recipeTitle(r.id)}
                meta={sugMetaOf(r)}
                onPress={onOpenRecipe}
              />
            )}
          />
        </View>
      ))}
    </View>
  ) : null;

  const renderRecipe = useCallback(
    ({ item: entry }) => {
      const item = typeof entry === 'number' ? null : entry;
      const r = item ? item.recipe || item : results && recipeOf(results, entry, catalog);
      if (!r) return null;
      let extra = '';
      if (item && item.recipe) {
        const miss = item.missing.slice(0, 3).map((k) => texts.ingredientName(k));
        extra =
          item.missing.length === 0
            ? t('fridge.allThere')
            : t('fridge.missing', { list: miss.join(', ') + (item.missing.length > 3 ? '…' : '') });
        if (item.uses.length)
          extra = `${t('fridge.usesUp', { count: item.uses.length })}  ${extra}`;
      }
      // allergie, régime ou ingrédient écarté : signalé aussi sur les recettes du catalogue
      const w = r.custom ? warningOf(r) : conflictOf(r);
      if (w && w.found)
        extra = t('myRecipes.rowWarning', { list: r.custom ? warningList(w, t) : conflictList(w, t) });
      const row = (
        <RecipeCard
          recipe={r}
          title={texts.recipeTitle(r.id)}
          ingredients={ingredients}
          meta={
            item && item.recipe
              ? t('fridge.have', { have: item.have.length, total: item.have.length + item.missing.length }) +
                ' · ' +
                dureeTexte(t, r.timeMin)
              : metaOf(r)
          }
          extra={extra}
          fav={favSet.has(r.id)}
          onPress={onOpenRecipe}
          onFav={toggleFav}
        />
      );
      if (!item || !item.recipe || item.missing.length === 0) return <View style={s.gridCase}>{row}</View>;
      const st = fridgeAdded[fridgeKey(item)];
      return (
        <View style={s.gridCase}>
          {row}
          <View style={{ alignItems: 'flex-start', marginTop: 8 }}>
            <GhostButton
              icon={st === 'ok' ? 'checkmark-circle-outline' : 'cart-outline'}
              label={st === 'ok' ? t('fridge.addedMissing') : t('recipe.addToList')}
              onPress={st === 'ok' || st === 'busy' ? undefined : () => addMissing(item)}
            />
          </View>
        </View>
      );
    },
    [texts, ingredients, favSet, onOpenRecipe, warningOf, conflictOf, toggleFav, metaOf, t, results, catalog, fridgeAdded, addMissing]
  );

  // Cle stable : l'id de la recette (jamais la position), meme fonction tant que les resultats ne changent pas.
  const keyOf = useCallback(
    (i) => {
      if (typeof i === 'number') return results ? idOfRef(results, i) : String(i);
      return i.recipe ? i.recipe.id : i.id;
    },
    [results]
  );

  // Historique : semaines les plus récentes d'abord, filtrées par la recherche (titres des plats).
  const historyAll = Array.isArray(history) ? history : [];
  const historyList = useMemo(
    () =>
      mode === 'history'
        ? filtrerHistorique([...historyAll].reverse(), dq, (rid) => texts.recipeTitle(rid))
        : [],
    [mode, historyAll, dq, texts]
  );
  const { refaire } = m;
  const renderHistory = useCallback(
    ({ item }) => {
      const rs = (Array.isArray(item && item.meals) ? item.meals : []).filter((x) => x && x.recipeId);
      let label = t('history.week');
      try {
        if (item.weekStart) {
          const [y, mo, d] = item.weekStart.split('-').map(Number);
          label = t('week.weekOf', {
            date: new Date(y, mo - 1, d).toLocaleDateString(lang || undefined, {
              day: 'numeric',
              month: 'long',
            }),
          });
        }
      } catch {}
      // Vignettes des plats de la semaine : ceux qui ont une photo, jamais deux fois la même.
      const thumbs = distinctPhotoRecipes(
        rs.map((x) => catalog.get(x.recipeId)),
        RECIPE_IMAGES,
        5,
        remoteRecipePhotoUri
      );
      return (
        <View style={s.hist}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>{label}</Text>
            <Text style={s.rowMeta}>
              {t('history.meals', { count: rs.length })}
              {item.budget && item.budget.estimated
                ? ` · ${isolerPrix(formatEur(item.budget.estimated, lang), lang)}`
                : ''}
            </Text>
            {thumbs.length ? (
              <View style={{ flexDirection: 'row', marginTop: 8 }}>
                {thumbs.map((r) => (
                  <View key={r.id} style={{ marginRight: 8 }}>
                    <RecipeVisual recipe={r} height={30} round />
                  </View>
                ))}
              </View>
            ) : null}
          </View>
          <PrimaryButton
            soft
            icon="repeat"
            label={t('history.redo')}
            style={s.redoBtn}
            onPress={async () => {
              try {
                await refaire(item);
                onOpenWeek();
              } catch {
                /* semaine illisible : l'historique reste affiché */
              }
            }}
          />
        </View>
      );
    },
    [t, lang, catalog, refaire, onOpenWeek]
  );

  // Sélections par groupe en tête d'Idées : groupes du catalogue qui ont une recette avec photo (photo du jour).
  const selections = useMemo(() => {
    if (!catalog || typeof catalog.has !== 'function') return [];
    try {
      return selectionsAccueil({
        visibles: visibleGroups(),
        photoIds: Object.keys(RECIPE_IMAGES || {}).filter((id) => catalog.has(id)),
        groupeDe: (id) => groupOfRecipe(catalog.get(id)),
        jour: Math.floor(Date.now() / 86400000),
      });
    } catch {
      return [];
    }
  }, [catalog]);

  const sousIdees = SOUS_IDEES.includes(mode);
  const sousIdeesChoisi = SOUS_IDEES.includes(modeChoisi);
  const modeBar = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.modesBar}
      contentContainerStyle={s.modes}
      keyboardShouldPersistTaps="handled"
    >
      {MODES.map((x) => (
        <Chip
          key={x}
          icon={MODE_ICON[x]}
          label={t(`discover.modes.${x}`)}
          on={modeChoisi === x || (x === 'ideas' && sousIdeesChoisi)}
          onPress={() => changerMode(x)}
        />
      ))}
    </ScrollView>
  );

  // Libellé d'une puce de filtre actif.
  const labelPuce = (p) => {
    if (p.kind === 'group') return t(`group.${p.value}`);
    if (p.kind === 'pays') return nomPays(p.value, lang);
    if (p.kind === 'repas') return labelRepas(p.value);
    if (p.kind === 'balanced') return t('discover.balanced');
    if (p.kind === 'maxTime') {
      const x = TEMPS.find((y) => y.max === p.value);
      return x ? t(x.label) : dureeTexte(t, p.value);
    }
    if (p.kind === 'plentyVeg') return t('discover.plentyVeg');
    if (p.kind === 'tag') return t(`tags.${p.value}`);
    if (p.kind === 'maxCost')
      return t('nReglages.filtres.coutMax', { montant: formatEur(p.value, lang), defaultValue: '≤ {{montant}} / portion' });
    if (p.kind === 'maxKcal')
      return t('nReglages.filtres.kcalMax', { n: p.value, defaultValue: '≤ {{n}} kcal' });
    if (p.kind === 'minProtein')
      return t('nReglages.filtres.protMin', { n: p.value, defaultValue: '≥ {{n}} g protéines' });
    if (p.kind === 'tri') return t(`nReglages.filtres.tri.${p.value}`, p.value);
    return t(`discover.cuisines.${p.value}`);
  };
  const nFiltres = pucesChoisies.length + (easyChoisi ? 1 : 0);
  const libelleFiltres = nFiltres
    ? t('discover.filters.button', { n: nFiltres, defaultValue: 'Filtres ({{n}})' })
    : t('discover.filters.title', 'Filtres');
  // Filtres actifs en puces, une croix pour retirer chacun (rien sans filtre) ; le bouton est dans le bloc sombre.
  const filters = pucesChoisies.length ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.filtersBar}
      contentContainerStyle={s.filters}
      keyboardShouldPersistTaps="handled"
    >
      {pucesChoisies.map((p) => (
        <Chip
          small
          key={p.id}
          icon="close"
          label={labelPuce(p)}
          on={false}
          onPress={() => setFiltres((f) => retirerPuce(f, p))}
        />
      ))}
    </ScrollView>
  ) : null;

  // Modes rapides en pastilles : « Adapté à mon profil », « Rapide » (20 min max), « Équilibré », « Facile », « Muscu ».
  const modesRapides = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.filtersBar}
      contentContainerStyle={s.filters}
      keyboardShouldPersistTaps="handled"
    >
      <Chip label={t('discover.mine')} on={mineChoisi} onPress={() => setMine(!mineChoisi)} />
      <Chip
        label={t('tags.rapide')}
        on={filtresChoisis.maxTime === 20}
        onPress={() => setFiltres((f) => basculer(f, 'maxTime', 20))}
      />
      <Chip
        label={t('discover.balanced')}
        on={!!filtresChoisis.balanced}
        onPress={() => setFiltres((f) => basculer(f, 'balanced'))}
      />
      <Chip
        label={t('recettesPlus.discover.easy', 'Facile')}
        on={easyChoisi}
        onPress={() => setEasy(!easyChoisi)}
      />
      <Chip
        label={t('muscu.ac_muscu')}
        on={muscuFacile}
        onPress={() => {
          setFiltres((f) => ({ ...f, minProtein: muscuFacile ? null : 30, maxTime: muscuFacile ? null : 30 }));
          setEasy(!muscuFacile);
        }}
      />
    </ScrollView>
  );

  // En-tête d'une vue d'Idées : flèche de retour et nom de la vue.
  const enteteSousIdees = sousIdees ? (
    <TouchableOpacity
      onPress={() => setMode('ideas')}
      style={s.retour}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      hitSlop={HIT}
    >
      <View style={rondNav()}>
        <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
      </View>
      <Text style={s.retourTxt} numberOfLines={1}>
        {t(`discover.modes.${mode}`)}
      </Text>
    </TouchableOpacity>
  ) : null;

  const cartesIdees = (
    <View>
      <View style={[s.cartes, onOpenFetes && { marginBottom: 8 }]}>
        {CARTES_IDEES.map((x) => (
          <CarteIdee key={x} mode={x} label={t(`discover.modes.${x}`)} onPress={ouvrirCarte} />
        ))}
      </View>
      {onOpenFetes ? <CarteFetes onPress={onOpenFetes} /> : null}
    </View>
  );

  const bannieres = selections.length ? (
    <FlatList
      horizontal
      data={selections}
      keyExtractor={(x) => x.group}
      showsHorizontalScrollIndicator={false}
      style={s.filtersBar}
      contentContainerStyle={s.sugList}
      renderItem={({ item: x }) => (
        <BanniereSelection
          recipe={catalog.get(x.recipeId)}
          group={x.group}
          kicker={t('accueil.selection')}
          title={t(`group.${x.group}`)}
          cta={t('accueil.seeSelection')}
          onPress={ouvrirGroupe}
        />
      )}
    />
  ) : null;

  // État vide avec filtres actifs : un geste pour tout effacer.
  const actionEffacer = nFiltres ? (
    <View style={{ marginTop: 16 }}>
      <PrimaryButton
        soft
        icon="close-circle-outline"
        label={t('discover.clearFilters', 'Effacer les filtres')}
        onPress={effacerFiltres}
      />
    </View>
  ) : null;

  let header;
  let data = pageData;
  let empty = null;
  if (mode === 'myRecipes') {
    header = (
      <PrimaryButton
        soft
        icon="add"
        label={t('myRecipes.add')}
        onPress={() => onAddRecipe()}
        style={s.addBtn}
      />
    );
    empty = (
      <Empty
        icon="book-outline"
        title={t(myRecipes.length ? 'discover.noResultsTitle' : 'myRecipes.emptyTitle')}
        text={t(myRecipes.length ? 'discover.noResultsText' : 'myRecipes.emptyText')}
      />
    );
  } else if (mode === 'ideas' || mode === 'favorites' || mode === 'season') {
    header = (
      <View>
        {enteteSousIdees}
        {mode === 'season' ? <TexteEquilibre style={s.modeNote}>{t('discover.seasonNote')}</TexteEquilibre> : null}
        {mode === 'favorites' && carnetsListe.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.filtersBar}
            contentContainerStyle={s.filters}
          >
            <Text style={[s.tip, { alignSelf: 'center', marginRight: 8, marginBottom: 8 }]}>
              {t('recettesPlus.carnets.title')}
            </Text>
            <Chip
              small
              label={t('recettesPlus.carnets.all')}
              on={!carnetOk}
              onPress={() => setCarnet(null)}
            />
            {carnetsListe.map((c) => (
              <Chip
                small
                key={c.id}
                label={c.name}
                on={carnetOk === c.id}
                onPress={() => setCarnet(carnetOk === c.id ? null : c.id)}
              />
            ))}
          </ScrollView>
        ) : null}
        {modesRapides}
        {filters}
        {noFilter ? rangeeIci : null}
        {noFilter ? cartesIdees : null}
        {noFilter ? bannieres : null}
        {mode === 'ideas' ? suggestRows : null}
      </View>
    );
    empty =
      mode === 'favorites' && favorites.length === 0 ? (
        <Empty
          icon="heart-outline"
          title={t('discover.favEmptyTitle')}
          text={t('discover.favEmptyText')}
        />
      ) : (
        <Empty
          icon="search-outline"
          title={t('discover.noResultsTitle')}
          text={t('discover.noResultsText')}
          action={actionEffacer}
        />
      );
  } else if (mode === 'fridge') {
    data = fridgeResults;
    header = (
      <View>
        {enteteSousIdees}
        <TexteEquilibre style={s.modeNote}>{t('fridge.intro')}</TexteEquilibre>
        <DejaChezVousCarte fridge={toutChezVous} texts={texts} onOpen={() => setFrigoOuvert(true)} />
        {fridge.length ? (
          <View style={{ marginTop: 8 }}>
            <Text style={s.label}>{t('fridge.mine')}</Text>
            <View style={s.wrap}>
              {fridge.map((k) => (
                <Chip
                  key={k}
                  icon={useUp.includes(k) ? 'star' : 'star-outline'}
                  label={texts.ingredientName(k)}
                  on={useUp.includes(k)}
                  onPress={() =>
                    setUseUp((u) => (u.includes(k) ? u.filter((x) => x !== k) : [...u, k]))
                  }
                />
              ))}
            </View>
            <TexteEquilibre style={s.tip}>{t('fridge.starTip')}</TexteEquilibre>
          </View>
        ) : null}
        {fridge.length ? (
          <Text style={[s.label, { marginTop: 8 }]}>{t('fridge.results')}</Text>
        ) : null}
      </View>
    );
    empty = fridge.length ? (
      <Empty icon="snow-outline" title={t('fridge.noneTitle')} text={t('fridge.noneText')} />
    ) : null;
  }

  // Barre unique : la saisie filtre la liste (130 ms après la dernière frappe), la flèche pose la question.
  // Ses suggestions (« Recettes avec ce que j'ai »…) restent toujours affichées, filtre ou onglet choisi compris.
  const filtrable = modeChoisi === 'ideas' || modeChoisi === 'favorites' || modeChoisi === 'season';
  const barre = (
    <View style={s.head}>
      {/* Carte héros sombre : surtitre, titre, puis la barre dans une pilule semi-transparente. */}
      <View style={s.hero}>
        <View style={[s.heroHaut, rangee]}>
          <View style={s.heroTextes}>
            <Text style={s.heroSur} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {t('discover.countBadge')}
            </Text>
            <Text
              style={s.heroTitre}
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {t('discover.title')}
            </Text>
          </View>
          {/* Filtres : l'icône seule, avec le nombre de filtres actifs. */}
          {filtrable ? (
            <TouchableOpacity
              onPress={() => setFiltresOuverts(true)}
              style={[s.heroFiltres, nFiltres > 0 && s.heroFiltresOn]}
              accessibilityRole="button"
              accessibilityLabel={libelleFiltres}
            >
              <Ionicons name="options-outline" size={22} color={nFiltres ? '#14181D' : '#FFFFFF'} />
              {nFiltres ? (
                <View style={s.heroFiltresN}>
                  <Text style={s.heroFiltresNTxt} maxFontSizeMultiplier={1.2}>
                    {nFiltres}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={[s.heroChamp, { paddingBottom: 10 }]}>
          <BarreDemander
            domaine="recettes"
            onOpenRecipe={onOpenRecipe}
            valeur={q}
            onChangeValeur={setQ}
            icone="search"
            // court : jamais coupé par l'icône photo, sans chiffre qui contredirait le total des filtres
            placeholder={t('fix3.rechercherRecette', 'Rechercher une recette')}
          />
        </View>
      </View>
    </View>
  );

  // Tout le haut (onglets, recherche, modes) est en tête de liste : la page entière défile.
  const haut = (
    <View style={s.haut} onLayout={(e) => { hautRef.current = e.nativeEvent.layout.height; }}>
      {entete}
      {barre}
      {modeBar}
    </View>
  );

  if (mode === 'history') {
    return (
      <View style={{ flex: 1 }}>
        <FlatList
          data={historyList}
          keyExtractor={(p, i) => `${p.weekStart || ''}-${p.fingerprint || ''}-${i}`}
          contentContainerStyle={s.listContent}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={defilable}
          ListHeaderComponent={
            <View>
              {haut}
              <TexteEquilibre style={s.modeNote}>{t('history.intro')}</TexteEquilibre>
            </View>
          }
          ListEmptyComponent={
            historyAll.length && dq ? (
              <Empty
                icon="search-outline"
                title={t('discover.noResultsTitle')}
                text={t('discover.noResultsText')}
              />
            ) : (
              <Empty
                icon="calendar-outline"
                title={t('history.emptyTitle')}
                text={t('history.emptyText')}
              />
            )
          }
          renderItem={renderHistory}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={keyOf}
        renderItem={renderRecipe}
        numColumns={COLONNES}
        columnWrapperStyle={s.gridRang}
        onEndReached={mode === 'fridge' ? undefined : onEnd}
        onEndReachedThreshold={0.6}
        scrollEnabled={defilable}
        ListHeaderComponent={
          <View>
            {haut}
            {header}
          </View>
        }
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.listContent}
        onScrollEndDrag={onScrollEnd}
        onMomentumScrollEnd={onScrollEnd}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        updateCellsBatchingPeriod={40}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        showsVerticalScrollIndicator={false}
      />
      {addRecipe ? (
        <AddToWeekSheet recipe={addRecipe} onClose={() => setAddRecipe(null)} />
      ) : null}
      {frigoOuvert ? (
        <DejaChezVousFeuille
          menuKeys={menuKeysFrigo}
          onClose={() => setFrigoOuvert(false)}
          onVoirRecettes={mode === 'fridge' ? undefined : () => setMode('fridge')}
        />
      ) : null}
      {filtresOuverts ? (
        <FeuilleFiltres
          filtres={filtresChoisis}
          onChange={setFiltres}
          mine={mineChoisi}
          onMine={setMine}
          total={results ? results.total : null}
          lang={lang}
          onClear={effacerFiltres}
          onClose={() => setFiltresOuverts(false)}
        />
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  // La marge de la liste est annulée : le haut garde sa largeur.
  haut: { marginHorizontal: -TAILLES.marge },
  head: { paddingHorizontal: TAILLES.marge, paddingTop: 8 },
  // Carte héros sombre (style Muscu) : couleurs fixes, lisibles en thème clair comme sombre.
  hero: { backgroundColor: '#3A4048', borderRadius: 20, padding: 16 },
  heroSur: {
    fontSize: 12,
    fontWeight: '800',
    color: MARCHE.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  heroTitre: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', marginTop: 4, marginBottom: 12 },
  heroHaut: { flexDirection: 'row', alignItems: 'flex-start', columnGap: 12 },
  heroTextes: { flex: 1 },
  heroFiltres: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  heroFiltresOn: { backgroundColor: MARCHE.accent },
  heroFiltresN: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  heroFiltresNTxt: { fontSize: 12, fontWeight: '800', color: '#14181D' },
  heroChamp: { backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 999, padding: 5 },
  // Photo de recette arrondie 14 et sa pastille « N min ».
  sugPhoto: { borderRadius: 14, overflow: 'hidden' },
  badgeMin: {
    position: 'absolute',
    left: 5,
    bottom: 5,
    maxWidth: 66,
    backgroundColor: 'rgba(20,33,26,0.88)',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeMinTxt: { fontSize: 11, fontWeight: '800', color: MARCHE.accent },
  modesBar: { flexGrow: 0, flexShrink: 0 },
  modes: { paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 4 },
  listContent: { paddingHorizontal: TAILLES.marge, paddingBottom: 24, flexGrow: 1 },
  // Bouton dans la liste (pas en barre basse) : 48.
  addBtn: {
    height: 48,
    minHeight: 48,
    borderRadius: RAYON.bouton,
    marginBottom: 12,
  },
  redoBtn: {
    height: TAILLES.boutonPetit,
    minHeight: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    marginLeft: 12,
  },
  // Rangées de filtres pleine largeur (comme la rangée des modes) : défilent jusqu'au bord de l'écran.
  filtersBar: { marginHorizontal: -TAILLES.marge },
  filters: { paddingHorizontal: TAILLES.marge, paddingTop: 8, paddingBottom: 0, alignItems: 'center' },
  // Cartes d'accès en tête d'Idées : trois cases égales.
  cartes: { flexDirection: 'row', marginTop: 12, marginBottom: 12, marginHorizontal: -4 },
  carte: {
    flex: 1,
    minHeight: 84,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    padding: 12,
    marginHorizontal: 4,
    // Icône et libellé centrés ensemble dans la tuile.
    alignItems: 'center',
    justifyContent: 'center',
  },
  carteFetes: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  carteFetesCorps: { flex: 1, marginHorizontal: 12 },
  carteFetesTitre: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: T.ink },
  carteFetesTxt: { fontSize: 13, lineHeight: 18, color: T.muted, fontWeight: '600', marginTop: 2 },
  carteIcone: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Place de 2 lignes réservée : les icônes restent alignées d'une tuile à l'autre.
  carteTxt: { fontSize: 14, fontWeight: '700', color: T.ink, lineHeight: 18, minHeight: 36, marginTop: 8, textAlign: 'center' },
  // Bannières « Sélection » (mêmes styles que l'accueil de Menus), en rangée défilante.
  selection: {
    width: 240,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    overflow: 'hidden',
    marginRight: 12,
  },
  selectionBody: { padding: 12 },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    color: T.brandDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  selectionTitle: { fontSize: 18, fontWeight: '700', color: T.ink, marginTop: 4, marginBottom: 12 },
  smallBtn: {
    alignSelf: 'flex-start',
    backgroundColor: MARCHE.accent,
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnTxt: { color: MARCHE.surAccent, ...TYPO.boutonPetit },
  retour: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 44 },
  retourTxt: { fontSize: 17, fontWeight: '700', color: T.ink, marginLeft: 4 },
  modeNote: { fontSize: 14, color: T.muted, lineHeight: 20, marginTop: 4, marginBottom: 8 },
  label: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 16, marginBottom: 8 },
  // Titre d'une rangée de suggestions : plus marqué que les libellés, pour lire la page par sections.
  ligneTete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ligneTitre: { flex: 1, marginRight: 8 },
  voirTout: { flexDirection: 'row', alignItems: 'center', marginTop: 16, marginBottom: 8, gap: 2 },
  voirToutTxt: { fontSize: 15, fontWeight: '600', color: T.ink },
  sectionTitre: { fontSize: 17, fontWeight: '700', color: T.ink, marginTop: 16, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  tip: { fontSize: 12, color: T.muted },
  // Grille : chaque case porte une demi-gouttière de chaque côté, une recette seule garde sa largeur.
  gridRang: { marginHorizontal: -ESPACE / 2, marginBottom: 20 },
  gridCase: { width: '50%', paddingHorizontal: ESPACE / 2 },
  gridTitle: { fontSize: 15, fontWeight: '700', color: T.ink, lineHeight: 20, marginTop: 8 },
  gridMeta: { fontSize: 13, color: T.muted, marginTop: 4, fontWeight: '500' },
  gridExtra: { fontSize: 12, color: T.brandDark, marginTop: 4, fontWeight: '700' },
  gridCoeur: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.card,
  },
  sugList: { paddingHorizontal: TAILLES.marge, paddingTop: 2, paddingBottom: 8 },
  sugCard: {
    width: 140,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    padding: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: T.border,
    ...T.shadowSm,
  },
  sugTitle: {
    
    fontSize: 14,
    fontWeight: '700',
    color: T.ink,
    lineHeight: 18,
    height: 36,
    marginTop: 8,
  },
  sugMeta: { fontSize: 12, color: T.muted, marginTop: 4, fontWeight: '600' },
  hist: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.border,
    ...T.shadowSm,
  },
}));
