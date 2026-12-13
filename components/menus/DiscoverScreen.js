// Découvrir : recherche, filtres, favoris, de saison, "Dans mon frigo" (anti-gaspi), historique.
import React, {
  memo,
  useMemo,
  useState,
  useDeferredValue,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Platform,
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
  norm,
  formatEur,
  CUISINES,
  PLENTY_VEG,
  genHealthAsync,
  personsFor,
  visibleGroups,
} from '../../lib/menus';
import { T, SERIF, TAILLES } from './theme';
import { Chip, Field, Empty, PrimaryButton, GhostButton } from './ui';
import { listeCarnets, favorisDuCarnet } from '../../lib/menus/carnets';
import { warningList } from './Sheets';
import RECIPE_IMAGES from '../../lib/menus/recipeImages';
import { distinctPhotoRecipes } from '../../lib/menus/photoUrls';
import { remoteRecipePhotoUri } from '../../lib/menus/photoManifest';
import { AddToWeekSheet } from './MonthScreen';
import RecipeVisual from './RecipeVisual';
import { useMenus, conflictList } from './MenusContext';
import useT from './useT';
import { isolerPrix } from './MealCard';
import { isolerUnitesLatines } from '../../lib/texteBidi';
import BarreDemander from './demander/BarreDemander';
import { MARCHE, RAYON } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

const MODES = ['ideas', 'myRecipes', 'favorites', 'season', 'fridge', 'batch', 'history'];
const MODE_ICON = {
  ideas: 'search',
  myRecipes: 'book',
  favorites: 'heart',
  season: 'leaf',
  fridge: 'snow',
  batch: 'layers',
  history: 'time',
};
// Groupes (petit-déjeuner, soupes, desserts, boissons...) : calculés au build, sans groupe vide.
const GROUP_CHIPS = visibleGroups();
const QUICK_TAGS = ['leger', 'economique', 'enfants', 'batch', 'sans-cuisson'];
// Temps maximal (minutes) des puces « Rapide » et « Moins de 30 min » : une seule active à la fois.
const TIME_CHIPS = [
  { max: 20, label: 'discover.quick20' },
  { max: 30, label: 'discover.under30' },
];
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

// Une entrée de liste est un numéro : >= 0 case générée, < 0 recette de result.legacy[-v - 1].
const recipeOf = (res, v, catalog) => (v < 0 ? res.legacy[-v - 1] : catalog.getRow(v));
const idOfRef = (res, v) => (v < 0 ? res.legacy[-v - 1].id : idFromRow(v));

// Objets constants : aucune nouvelle valeur par ligne a chaque rendu.
const HIT = { top: 10, bottom: 10, left: 10, right: 10 };

const SuggestCard = memo(function SuggestCard({ recipe, title, meta, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={() => onPress(recipe.id)}
      style={s.sugCard}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <RecipeVisual recipe={recipe} height={96} radius={RAYON.carte - 8} />
      <Text style={s.sugTitle} numberOfLines={2}>
        {title}
      </Text>
      <Text style={s.sugMeta} numberOfLines={2}>
        {meta}
      </Text>
    </TouchableOpacity>
  );
});

const RecipeRow = memo(function RecipeRow({
  recipe,
  title,
  ingredients,
  meta,
  extra,
  fav,
  onPress,
  onFav,
  onAddWeek,
  addLabel,
}) {
  // Zone de la ligne et boutons calendrier / favori côte à côte (jamais un bouton dans un bouton :
  // sur le web cela donnerait <button> dans <button>).
  return (
    <View style={s.row}>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => onPress(recipe.id)}
        style={s.rowMain}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <RecipeVisual recipe={recipe} ingredients={ingredients} height={76} round />
        <View style={s.rowBody}>
          <Text style={s.rowTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={s.rowMeta} numberOfLines={2}>
            {meta}
          </Text>
          {extra ? (
            <Text style={s.rowExtra} numberOfLines={2}>
              {extra}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
      {onAddWeek ? (
        <TouchableOpacity
          onPress={() => onAddWeek(recipe)}
          hitSlop={HIT}
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          style={{ marginRight: 12 }}
        >
          <Ionicons name="calendar-outline" size={24} color={T.faint} />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity onPress={() => onFav(recipe.id)} hitSlop={HIT} accessibilityRole="button">
        <Ionicons
          name={fav ? 'heart' : 'heart-outline'}
          size={24}
          color={fav ? T.brand : T.faint}
        />
      </TouchableOpacity>
    </View>
  );
});

export default function DiscoverScreen({
  onOpenRecipe,
  onOpenWeek,
  onAddRecipe,
  onOpenBatch,
  initialGroup,
}) {
  const t = useT();
  const m = useMenus();
  const { recipes, myRecipes, texts, ingredients, favorites, profile, fridge, history, lang } = m;
  const catalog = m.recipeById;
  const useCat = catalogActive(catalog);
  const [mode, setMode] = useState('ideas');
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
  const qDiff = useDeferredValue(qStable);
  const dq = q ? qDiff : '';
  // Sélection ouverte depuis l'accueil : liste déjà filtrée sur ce groupe.
  const [group, setGroup] = useState(initialGroup || null);
  const [tags, setTags] = useState([]);
  // Repères santé, tous éteints par défaut : équilibré, temps maximal, plein de légumes, une cuisine du monde.
  const [balanced, setBalanced] = useState(false);
  const [maxTime, setMaxTime] = useState(null);
  // Puce « Facile » : recettes de difficulté 1 seulement (searchIndex.js, maxDifficulty).
  const [easy, setEasy] = useState(false);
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
  const [plentyVeg, setPlentyVeg] = useState(false);
  const [cuisine, setCuisine] = useState(null);
  // Repères santé du catalogue prêts : la rangée « Équilibré » attend ce calcul (jamais fait d'un bloc au rendu).
  const [healthReady, setHealthReady] = useState(false);
  // Recherche ou filtre changé : la liste repart tout en haut, sur les premiers résultats.
  // Deja en haut : pas de defilement force (un defilement a chaque recherche, espace de plus d'une demi-seconde,
  // fait croire a la liste qu'elle est lente a se mettre a jour).
  const listRef = useRef(null);
  const offsetRef = useRef(0);
  useEffect(() => {
    if (listRef.current && offsetRef.current > 0) {
      listRef.current.scrollToOffset({ offset: 0, animated: false });
      offsetRef.current = 0;
    }
  }, [mode, dq, group, tags, balanced, maxTime, easy, plentyVeg, cuisine]);
  const onScrollEnd = useCallback((e) => {
    offsetRef.current = e.nativeEvent.contentOffset.y;
  }, []);
  const [mine, setMine] = useState(true);
  const [fq, setFq] = useState('');
  const [useUp, setUseUp] = useState([]);

  // Ses propres recettes restent toujours visibles : leurs tags sont inconnus, l'écran avertit.
  // Catalogue complet : la partie écrite à la main (objets) et les cases admises (masque), jamais 12 000 objets.
  const base = useMemo(() => {
    if (mode === 'myRecipes') return { legacy: myRecipes, allowed: null };
    if (useCat) {
      if (!mine) return { legacy: undefined, allowed: null };
      const el = eligibleCatalog(catalog, ingredients, profile);
      return {
        legacy: [...el.legacyAll, ...myRecipes.filter((r) => !el.legacyAllIds.has(r.id))],
        allowed: el.gen.all,
      };
    }
    if (!mine) return { legacy: recipes, allowed: null };
    const all = eligibleRecipes({ recipes, ingredients, profile }).all;
    const vus = new Set(all.map((r) => r.id));
    return { legacy: [...all, ...myRecipes.filter((r) => !vus.has(r.id))], allowed: null };
  }, [mode, mine, useCat, catalog, recipes, myRecipes, ingredients, profile]);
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
        if (!off) setHealthReady(true);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [useCat, tl]);

  const results = useMemo(() => {
    if (mode === 'fridge' || mode === 'history') return null;
    const opts = {
      query: dq,
      filters: {
        group: group || undefined,
        tags,
        favoritesOnly: mode === 'favorites',
        favorites: favFiltre,
        month: mode === 'season' ? month : undefined,
        maxTimeMin: maxTime || undefined,
        maxDifficulty: easy ? 1 : undefined,
        balanced: balanced || undefined,
        minVeg: plentyVeg ? PLENTY_VEG : undefined,
        cuisine: cuisine || undefined,
      },
      titleOf: (r) => texts.recipeTitle(r.id),
      ingredientNameOf: (k) => texts.ingredientName(k),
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
        return { total: r.total, refs: Array.from(r.refs), legacy: r.legacy };
      } catch {
        /* repli : recettes écrites à la main seules */
      }
    }
    const list = searchRecipes(base.legacy || recipes, opts);
    return { total: list.length, refs: list.map((_, i) => -(i + 1)), legacy: list };
  }, [
    mode,
    base,
    dq,
    group,
    tags,
    balanced,
    maxTime,
    easy,
    plentyVeg,
    cuisine,
    favFiltre,
    month,
    texts,
    useCat,
    catalog,
    tl,
    seed,
    recipes,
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
      tags,
      balanced,
      maxTime,
      easy,
      plentyVeg,
      cuisine,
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
      maxTimeMin: pf && pf.quick > 0 ? pf.quick : undefined,
      balanced: pf && pf.balanced === true ? true : undefined,
    };
    const common = {
      ingredients,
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
  }, [mode, base, fridge, ingredients, useUp, useCat, catalog, recipes, profile]);

  // Ajout des seuls ingrédients manquants à la liste (portions du foyer, sans doublon).
  const [fridgeAdded, setFridgeAdded] = useState({});
  const addMissing = useCallback(
    async (item) => {
      const id = fridgeKey(item);
      setFridgeAdded((a) => (a[id] === 'busy' ? a : { ...a, [id]: 'busy' }));
      let st = 'error';
      try {
        const r = await m.sendRecipeToList(item.recipe.id, personsFor(profile, null, null), item.missing);
        st = r && (r.status === 'ok' || r.status === 'already' || r.status === 'empty') ? 'ok' : 'error';
      } catch {
        st = 'error';
      }
      setFridgeAdded((a) => ({ ...a, [id]: st }));
    },
    [m, profile]
  );

  const pickable = useMemo(() => {
    if (mode !== 'fridge') return [];
    const n = norm(fq);
    const out = [];
    for (const key of Object.keys(ingredients)) {
      const ing = ingredients[key];
      if (ing.pantry || fridge.includes(key)) continue;
      const name = texts.ingredientName(key);
      if (n && !norm(name).includes(n)) continue;
      out.push({ key, name, emoji: ing.emoji });
      if (out.length >= 40) break;
    }
    return out;
  }, [mode, fq, ingredients, texts, fridge]);

  const toggleTag = useCallback(
    (x) => setTags((cur) => (cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x])),
    []
  );
  const toggleFridge = useCallback(
    (key) => m.setFridge(fridge.includes(key) ? fridge.filter((k) => k !== key) : [...fridge, key]),
    [m, fridge]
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
      if (r.custom) v = t('recipe.minutes', { n: r.timeMin });
      else {
        // portions du foyer (personnes renseignées comprises), comme la semaine
        const c = costOf(r, personsFor(profile, null, null));
        v = `${t('recipe.minutes', { n: r.timeMin })} · ${r.kcal} ${t('kcal')} · ${t('week.perPerson', { price: formatEur(c.perPerson, lang) })}`;
        v = isolerPrix(isolerUnitesLatines(v, lang), lang);
      }
      cache.set(r.id, { r, v });
      return v;
    };
  }, [costOf, profile, t, lang]);
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  // Rangées de suggestions d'Idées : seulement sans recherche ni filtre. Chaque thème tire quelques positions
  // dans ses résultats (mélange stable de la journée), une recette n'apparaît que dans une rangée,
  // et seules ces quelques dizaines de recettes deviennent des objets.
  const noFilter =
    mode === 'ideas' &&
    !dq &&
    !group &&
    tags.length === 0 &&
    !balanced &&
    !maxTime &&
    !easy &&
    !plentyVeg &&
    !cuisine;
  const healthOk = !useCat || healthReady;
  const suggestions = useMemo(() => {
    if (!noFilter) return [];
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
        filters: filtersOf[key],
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
  }, [noFilter, healthOk, month, profile, texts, useCat, catalog, tl, base, seed, recipes, costOf]);

  // Ligne courte d'une carte de suggestion : temps · prix par personne.
  const sugMetaOf = useCallback(
    (r) => {
      if (r.custom) return t('recipe.minutes', { n: r.timeMin });
      const c = costOf(r, personsFor(profile, null, null));
      const v = `${t('recipe.minutes', { n: r.timeMin })} · ${t('week.perPerson', { price: formatEur(c.perPerson, lang) })}`;
      return isolerPrix(isolerUnitesLatines(v, lang), lang);
    },
    [costOf, profile, t, lang]
  );

  const suggestRows = suggestions.length ? (
    <View>
      {suggestions.map((row) => (
        <View key={row.key}>
          <Text style={s.label}>{t(`discover.suggest.${row.key}`)}</Text>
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
        <RecipeRow
          recipe={r}
          title={texts.recipeTitle(r.id)}
          ingredients={ingredients}
          meta={
            item && item.recipe
              ? t('fridge.have', { have: item.have.length, total: item.have.length + item.missing.length }) +
                ' · ' +
                t('recipe.minutes', { n: r.timeMin })
              : metaOf(r)
          }
          extra={extra}
          fav={favSet.has(r.id)}
          onPress={onOpenRecipe}
          onFav={toggleFav}
          onAddWeek={setAddRecipe}
          addLabel={t('month.addTitle')}
        />
      );
      if (!item || !item.recipe || item.missing.length === 0) return row;
      const st = fridgeAdded[fridgeKey(item)];
      return (
        <View>
          {row}
          <View style={{ alignItems: 'flex-start', marginBottom: 8 }}>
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

  const modeBar = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.modesBar}
      contentContainerStyle={s.modes}
    >
      {MODES.map((x) => (
        <Chip
          key={x}
          icon={MODE_ICON[x]}
          label={t(`discover.modes.${x}`)}
          on={mode === x}
          onPress={() => (x === 'batch' ? onOpenBatch() : setMode(x))}
        />
      ))}
    </ScrollView>
  );

  const filters = (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.filtersBar}
        contentContainerStyle={s.filters}
      >
        {GROUP_CHIPS.map((g) => (
          <Chip
            small
            key={g}
            label={t(`group.${g}`)}
            on={group === g}
            onPress={() => setGroup(group === g ? null : g)}
          />
        ))}
        <Chip
          small
          label={t('discover.balanced')}
          on={balanced}
          onPress={() => setBalanced(!balanced)}
        />
        {TIME_CHIPS.map((x) => (
          <Chip
            small
            key={x.max}
            label={t(x.label)}
            on={maxTime === x.max}
            onPress={() => setMaxTime(maxTime === x.max ? null : x.max)}
          />
        ))}
        <Chip
          small
          label={t('recettesPlus.discover.easy')}
          on={easy}
          onPress={() => setEasy(!easy)}
        />
        <Chip
          small
          label={t('discover.plentyVeg')}
          on={plentyVeg}
          onPress={() => setPlentyVeg(!plentyVeg)}
        />
        {QUICK_TAGS.map((x) => (
          <Chip
            small
            key={x}
            label={t(`tags.${x}`)}
            on={tags.includes(x)}
            onPress={() => toggleTag(x)}
          />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.filtersBar}
        contentContainerStyle={s.filters}
      >
        <Text style={[s.tip, { alignSelf: 'center', marginRight: 8, marginBottom: 8 }]}>
          {t('discover.cuisinesTitle')}
        </Text>
        {CUISINES.map((x) => (
          <Chip
            small
            key={x}
            label={t(`discover.cuisines.${x}`)}
            on={cuisine === x}
            onPress={() => setCuisine(cuisine === x ? null : x)}
          />
        ))}
      </ScrollView>
      <View style={s.mineRow}>
        <Chip
          small
          icon={mine ? 'checkmark' : 'options-outline'}
          label={t('discover.mine')}
          on={mine}
          onPress={() => setMine(!mine)}
        />
      </View>
    </View>
  );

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
        {filters}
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
        />
      );
  } else if (mode === 'fridge') {
    data = fridgeResults;
    header = (
      <View>
        <TexteEquilibre style={s.modeNote}>{t('fridge.intro')}</TexteEquilibre>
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
            <GhostButton
              icon="close-circle-outline"
              label={t('fridge.clear')}
              onPress={() => {
                m.setFridge([]);
                setUseUp([]);
              }}
            />
          </View>
        ) : null}
        <Text style={s.label}>{t('fridge.add')}</Text>
        <Field
          value={fq}
          onChangeText={setFq}
          placeholder={t('fridge.search')}
          autoCorrect={false}
        />
        <View style={[s.wrap, { marginTop: 12 }]}>
          {pickable.map((x) => (
            <Chip
              key={x.key}
              label={x.name}
              on={false}
              onPress={() => toggleFridge(x.key)}
            />
          ))}
        </View>
        {fridge.length ? (
          <Text style={[s.label, { marginTop: 8 }]}>{t('fridge.results')}</Text>
        ) : null}
      </View>
    );
    empty = fridge.length ? (
      <Empty icon="snow-outline" title={t('fridge.noneTitle')} text={t('fridge.noneText')} />
    ) : null;
  }

  if (mode === 'history') {
    const list = [...history].reverse();
    return (
      <View style={{ flex: 1 }}>
        <View style={s.head}>
          <TexteEquilibre style={s.big}>{t('discover.title')}</TexteEquilibre>
        </View>
        {modeBar}
        <FlatList
          data={list}
          keyExtractor={(p, i) => `${p.weekStart || ''}-${p.fingerprint || ''}-${i}`}
          contentContainerStyle={s.listContent}
          ListHeaderComponent={<TexteEquilibre style={s.modeNote}>{t('history.intro')}</TexteEquilibre>}
          ListEmptyComponent={
            <Empty
              icon="calendar-outline"
              title={t('history.emptyTitle')}
              text={t('history.emptyText')}
            />
          }
          renderItem={({ item }) => {
            const rs = (item.meals || []).filter((x) => x.recipeId);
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
              rs.map((x) => m.recipeById.get(x.recipeId)),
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
                    await m.refaire(item);
                    onOpenWeek();
                  }}
                />
              </View>
            );
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={s.head}>
        <View style={s.titleRow}>
          <Text style={s.big}>{t('discover.title')}</Text>
          <View style={s.countBadge}>
            <Ionicons name="sparkles" size={13} color={T.brand} style={{ marginRight: 5 }} />
            <Text style={s.countBadgeText}>{t('discover.countBadge')}</Text>
          </View>
        </View>
        <BarreDemander domaine="recettes" onOpenRecipe={onOpenRecipe} style={{ marginTop: 12, marginBottom: 12 }} />
        {mode !== 'fridge' ? (
          <View style={s.search}>
            <Ionicons name="search" size={18} color={T.faint} style={{ marginRight: 8 }} />
            <Field
              value={q}
              onChangeText={setQ}
              placeholder={t('discover.searchPlaceholder')}
              autoCorrect={false}
              returnKeyType="search"
              style={s.searchInput}
            />
            {q ? (
              <TouchableOpacity
                onPress={() => setQ('')}
                accessibilityLabel={t('common.clear')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close-circle" size={18} color={T.faint} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>
      {modeBar}
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={keyOf}
        renderItem={renderRecipe}
        onEndReached={mode === 'fridge' ? undefined : onEnd}
        onEndReachedThreshold={0.6}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.listContent}
        onScrollEndDrag={onScrollEnd}
        onMomentumScrollEnd={onScrollEnd}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={40}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        showsVerticalScrollIndicator={false}
      />
      {addRecipe ? (
        <AddToWeekSheet recipe={addRecipe} onClose={() => setAddRecipe(null)} />
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  head: { paddingHorizontal: TAILLES.marge, paddingTop: 8 },
  big: { fontSize: 34, fontWeight: '800', color: T.ink, letterSpacing: -0.68, lineHeight: 40 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.brandSoft,
    borderRadius: RAYON.puce,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginLeft: 12,
  },
  countBadgeText: { fontSize: 13, fontWeight: '700', color: T.brandDark, letterSpacing: 0.1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.champ,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: RAYON.champ,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  // Le champ remplit la barre : hauteur fixe, texte centré verticalement.
  searchInput: {
    flex: 1,
    height: TAILLES.champ - 2,
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  modesBar: { flexGrow: 0, flexShrink: 0 },
  modes: { paddingHorizontal: TAILLES.marge, paddingTop: 12, paddingBottom: 4 },
  listContent: { paddingHorizontal: TAILLES.marge, paddingBottom: 32, flexGrow: 1 },
  addBtn: {
    height: TAILLES.bouton,
    minHeight: TAILLES.bouton,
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
  mineRow: { flexDirection: 'row', marginBottom: 4 },
  modeNote: { fontSize: 14, color: T.muted, lineHeight: 20, marginVertical: 8 },
  label: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 12, marginBottom: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  tip: { fontSize: 12, color: T.faint },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    padding: 16,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: T.border,
    ...T.shadowSm,
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  rowBody: { flex: 1, marginHorizontal: 12 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: T.ink, lineHeight: 21 },
  rowMeta: { fontSize: 13, color: T.muted, marginTop: 3, fontWeight: '600' },
  rowExtra: { fontSize: 12, color: T.brandDark, marginTop: 3, fontWeight: '700' },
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
  sugMeta: { fontSize: 12, color: T.muted, marginTop: 3, fontWeight: '600' },
  hist: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    padding: 16,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: T.border,
    ...T.shadowSm,
  },
}));
