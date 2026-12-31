// Courses du menu : par rayon, "je l'ai déjà" (noté dans le garde-manger, « Cette semaine »), choix de la liste
// Pearl, ajout (différence seulement). Même partage que Ma semaine : ce qui est déjà chez vous n'est pas acheté,
// et l'ingrédient remplacé dans une recette (« Remplacer ») est celui qu'on achète.
// Monté dans Acheter > Comparer > Menus. En-tête : résumé et Réglages (liste cible, basiques, tri), enseigne
// favorite, vue Par rayon / Par recette, notes d'estimation en une ligne (détail en feuille), couverture Pearl
// repliée.
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  SectionList,
  TouchableOpacity,
  DeviceEventEmitter,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Modal from '../DeuxEcrans';
import { prefillProducts } from '../../lib/menus/listBridge';
import { Ionicons } from '../ui/IoniconsSens';
import { useIsFocused } from '@react-navigation/native';
import { formatEur, readMyLists, pendingLines } from '../../lib/menus';
import { T, SERIF, TAILLES } from './theme';
import { MARCHE, RAYON, TYPO } from '../ui/marche';
import { PrimaryButton, Empty } from './ui';
import { AddedSheet, FaitMaisonSheet } from './Sheets';
import { recettesMaisonDe, recetteChoisie } from '../../lib/menus/faitMaison';
import { useMenus } from './MenusContext';
import { nomAvecQualite, qualitesDesRecettes } from '../../lib/menus/qualites';
import useT from './useT';
import { lineTexts } from '../../lib/menus/lineText';
import {
  matchLines,
  chooseProducts,
  basketTotals,
  offerId,
  termesPourLignes,
} from '../../lib/menus/pearl';
import { enrichirBoutiques } from '../../lib/shopsCache';
import {
  planRecipes,
  groupByRecipe,
  isBasicLine,
  isSmallQty,
} from '../../lib/menus/shopping';
import {
  testeurFrigo,
  cleBase,
  poserEtat,
  gardeManger,
  ETAT_SEMAINE,
} from '../../lib/menus/dejaChezVous';
import { DejaChezVousFeuille } from './DejaChezVous';
import ToastAnnuler from './courses/ToastAnnuler';
import AttenteEtapes from '../ui/AttenteEtapes';
import ProduitLigne, { PetitBouton } from './courses/ProduitLigne';
import {
  OffresSheet,
  BasiquesSheet,
  EconomieSheet,
  BoutonNoir,
  ReglagesCoursesSheet,
  NotesCoursesSheet,
} from './courses/Feuilles';
import { Segments, BandeauRecette } from './courses/Entetes';
import { getTexts } from '../../lib/menus/recipes';
import { usePearlShops, openShopFromMenus } from './usePearl';
import { IngredientThumb } from './RecipeVisual';
import { allerA, ROUTE_ACHETER, SEGMENT_COMPARER, SOURCE_LISTE } from '../../app/onglets';
import { acheterIngredients, choixRestant, optionsDeChoix } from '../../lib/menus/acheterIngredients';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import {
  useEnseigneFavorite,
  EnseigneFavoriteSheet,
  PastilleEnseigne,
  pastilleDe,
} from './courses/EnseigneFavorite';
import { favoriteActions } from '../../lib/menus/enseigneFavorite';
import { openUrl } from '../../lib/menus/enseignes';

// Icône de chaque rayon (titres de rayon en style Marché).
const AISLE_ICON = {
  'fruits-legumes': 'leaf-outline',
  'viandes-poissons': 'fish-outline',
  cremerie: 'egg-outline',
  epicerie: 'basket-outline',
  surgeles: 'snow-outline',
  boulangerie: 'restaurant-outline',
  boissons: 'wine-outline',
};

const Row = React.memo(function Row({
  line,
  first,
  lastRow,
  name,
  have,
  onToggle,
  qtyText,
  packText,
  priceText,
  usedText,
  haveLabel,
  pearlText,
  alone,
  haveAction,
  searchAction,
  makeAction,
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onToggle(line.key)}
      style={[
        s.row,
        first && s.rowFirst,
        lastRow && s.rowLast,
        !first && s.rowSep,
        alone && s.rowAlone,
      ]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: have }}
      accessibilityLabel={`${name}, ${haveLabel}`}
    >
      <View style={[s.check, have && s.checkOn]}>
        {have ? <Ionicons name="checkmark" size={14} color={MARCHE.blanc} /> : null}
      </View>
      <IngredientThumb
        ingKey={String(line.key).split('|')[0]}
        size={40}
        style={[{ marginRight: 12 }, have && { opacity: 0.5 }]}
      />
      <View style={{ flex: 1, marginRight: 12 }}>
        <Text style={[s.name, have && s.nameHave]} numberOfLines={1}>
          {name}
        </Text>
        {usedText ? (
          <Text style={s.used} numberOfLines={1}>
            {usedText}
          </Text>
        ) : null}
        {pearlText ? (
          <Text style={s.pearl} numberOfLines={1}>
            {pearlText}
          </Text>
        ) : null}
      </View>
      <View style={s.right}>
        <Text style={s.detail} numberOfLines={2}>
          {packText ? `${qtyText} · ${packText}` : qtyText}
        </Text>
        {priceText ? <Text style={[s.price, have && { color: T.faint }]}>{priceText}</Text> : null}
        {haveAction && !have ? (
          <View style={{ marginTop: 8 }}>
            <PetitBouton
              icon="home-outline"
              label={haveAction.label}
              onPress={() => haveAction.onPress(line.key)}
            />
          </View>
        ) : null}
        {searchAction && !have ? (
          <View style={{ marginTop: 8 }}>
            <PetitBouton
              icon="search"
              label={searchAction.label}
              onPress={() => searchAction.onPress(line.key)}
            />
          </View>
        ) : null}
        {makeAction && !have ? (
          <View style={{ marginTop: 8 }}>
            <PetitBouton
              icon="restaurant-outline"
              label={makeAction.label}
              onPress={() => makeAction.onPress(String(line.key).split('|')[0])}
            />
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
});

// Feuilles et attente des courses posées sur TOUT l'écran. Cet écran est rendu DANS la liste du Panier
// (Acheter) : sa hauteur est celle de son contenu, une feuille en position absolue s'y posait tout en bas,
// hors de l'écran (seul le voile gris visible : Réglages et Changer ne s'ouvraient pas). Une seule Modal
// transparente pour toutes (jamais deux présentées à la fois, ex. attente puis économie) : voile sous la
// barre d'état (couleur de celui de la feuille), feuille prolongée sous l'indicateur d'accueil / la barre
// de navigation Android, son contenu au-dessus. Le retour Android ferme ce qui est ouvert.
// Modal de DeuxEcrans (comme les autres fenêtres) : sur un pliable déplié, posée sur la moitié qui
// l'a ouverte, l'autre moitié reste utilisable. Pendant le fondu de fermeture, le dernier contenu reste
// affiché (sinon la Modal se vide d'un coup et clignote), sans réagir aux touchers. L'attente n'est
// jamais gardée : ses minuteurs relanceraient sa fin.
function PleinEcran({ visible, aFeuille, onClose, attente, children }) {
  const insets = useSafeAreaInsets();
  const dernier = useRef({ aFeuille: false, children: null });
  if (visible) dernier.current = { aFeuille, children };
  const vu = visible ? { aFeuille, children } : dernier.current;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={s.pleinEcran} pointerEvents={visible ? 'auto' : 'none'}>
        {vu.aFeuille ? (
          <>
            <View style={[s.pleinVoile, { height: insets.top }]} />
            <View style={s.pleinEcran}>{vu.children}</View>
            {insets.bottom > 0 ? <View style={[s.pleinBas, { height: insets.bottom }]} /> : null}
          </>
        ) : null}
        {visible ? attente : null}
      </View>
    </Modal>
  );
}

export default function ShoppingScreen({ navigation, onOpenPlan, vueDemandee }) {
  const t = useT();
  const m = useMenus();
  const { shopping: shoppingMenus, removedSet, toggleHave, texts, lang, pantryOn, setPantryOn } = m;
  // Vue « Par rayon » (l'existant) ou « Par recette » (produits des boutiques proches).
  const [vue, setVue] = useState('rayon');
  const [tri, setTri] = useState('value');
  const [picks, setPicks] = useState({});
  const [offresDe, setOffresDe] = useState(null);
  const [attente, setAttente] = useState(false);
  const [economie, setEconomie] = useState(0);
  const [basiques, setBasiques] = useState(null); // { action: 'cart' | 'list', lines }
  const [retires, setRetires] = useState(() => new Set());
  // « Je le fais / je l'achète » : ingrédient dont la feuille est ouverte.
  const [faitPour, setFaitPour] = useState(null);
  const [ordering, setOrdering] = useState(false);
  const attenteVue = React.useRef(false);
  const [lists, setLists] = useState({ lists: [], activeId: 'default' });
  const [target, setTarget] = useState(null);
  const [state, setState] = useState({ kind: 'new', count: 0 });
  const [added, setAdded] = useState(null);
  const [sending, setSending] = useState(false);
  // Feuille des réglages (liste cible, basiques, tri), détail des notes, couverture Pearl dépliée.
  const [reglages, setReglages] = useState(false);
  const [notesOuvertes, setNotesOuvertes] = useState(false);
  const [pearlOuvert, setPearlOuvert] = useState(false);
  // Enseigne favorite : Pearl (ou rien choisi) garde le comportement d'aujourd'hui.
  const [enseigneFav, chooseEnseigne] = useEnseigneFavorite();
  const [choixEnseigne, setChoixEnseigne] = useState(false);
  const favActions = useMemo(() => favoriteActions(enseigneFav), [enseigneFav]);
  const searchAction = useMemo(() => {
    const url = favActions.searchUrl;
    if (!url) return null;
    return {
      label: t('enseigneFav.search'),
      onPress: (key) => openUrl(url(texts.ingredientName(key))),
    };
  }, [favActions, t, texts]);
  // Ingrédient qui a une recette maison : bouton « Je le fais » sur sa ligne (feuille du choix).
  const makeAction = useMemo(
    () =>
      typeof m.updateFaitMaison === 'function'
        ? { label: t('faitMaison.bouton'), onPress: (key) => setFaitPour(key) }
        : null,
    [m.updateFaitMaison, t]
  );
  const maisonDe = useCallback((key) => recettesMaisonDe(key, m.recipeById), [m.recipeById]);
  const focused = useIsFocused();
  // Courses du menu : MenusContext y applique déjà les ingrédients remplacés (« Remplacer » des recettes),
  // la même liste que « À acheter » de Ma semaine.
  const shopping = shoppingMenus;
  // Déjà chez vous (garde-manger « Cette semaine » et « Toujours ») : même reconnaissance que Ma semaine
  // (pluriels, noms libres) ; un aliment « Toujours » n'est jamais acheté, option « Basiques » ou non.
  const frigo = m.fridge;
  const toujours = m.profile && Array.isArray(m.profile.pantry) ? m.profile.pantry : null;
  const nomIng = useCallback((k) => texts.ingredientName(k), [texts]);
  // m.chezVous : aliments périmés déjà écartés, ils sont rachetés.
  const fridgeTest = useMemo(() => testeurFrigo(m.chezVous, nomIng), [m.chezVous, nomIng]);
  const activeLines = useMemo(
    () =>
      shopping
        ? shopping.lines.filter((l) => !removedSet.has(l.key) && !fridgeTest.has(l.key))
        : [],
    [shopping, removedSet, fridgeTest]
  );
  const nDejaLa = useMemo(
    () => (shopping ? shopping.lines.filter((l) => fridgeTest.has(l.key)).length : 0),
    [shopping, fridgeTest]
  );
  const nGardeManger = useMemo(() => gardeManger(frigo, toujours).length, [frigo, toujours]);
  const [frigoOuvert, setFrigoOuvert] = useState(false);
  // « J'ai déjà » : noté dans le garde-manger (« Cette semaine »), « Annuler » 8 s ; retiré là-bas, la ligne revient.
  const [annulFrigo, setAnnulFrigo] = useState(null);
  const frigoRef = useRef(frigo);
  frigoRef.current = frigo;
  const toujoursRef = useRef(toujours);
  toujoursRef.current = toujours;
  const ecrireFrigo = useCallback(
    (next, opts) => {
      try {
        const p = m.setFridge(next, opts);
        if (p && p.catch) p.catch(() => {});
      } catch {
        /* écriture refusée : la ligne reste telle quelle */
      }
    },
    [m]
  );
  // Frigo d'avant avec ses quantités et dates : « Annuler » remet tout à l'identique.
  const frigoComplet = useCallback(() => {
    const d = m.fridgeDetails || {};
    return (Array.isArray(frigoRef.current) ? frigoRef.current : []).map((k) =>
      d[k] ? { ...d[k], key: k } : k
    );
  }, [m.fridgeDetails]);
  const mettreAuFrigo = useCallback(
    (key) => {
      const k = cleBase(key);
      const avant = frigoComplet();
      ecrireFrigo(poserEtat(frigoRef.current, [], k, ETAT_SEMAINE).frigo, { rajoutes: [k] });
      setAnnulFrigo({
        avant,
        msg: t('nReglages.courses.noteFrigo', {
          nom: nomIng(k),
          defaultValue: '{{nom}} noté dans Mon frigo (cette semaine)',
        }),
        at: Date.now(),
      });
    },
    [ecrireFrigo, frigoComplet, nomIng, t]
  );
  // « Toujours chez vous ? » > Tout retirer : seulement « Cette semaine », avec « Annuler ».
  const viderFrigo = useCallback(() => {
    const avant = frigoComplet();
    ecrireFrigo([]);
    setAnnulFrigo({
      avant,
      msg: t('nReglages.frigo.vide', { count: avant.length, defaultValue: '{{count}} aliments retirés' }),
      at: Date.now(),
    });
  }, [ecrireFrigo, frigoComplet, t]);
  const retirerDuFrigo = useCallback(
    (key) => {
      const avant = Array.isArray(frigoRef.current) ? frigoRef.current : [];
      const reste = avant.filter((k) => !testeurFrigo([k], nomIng).has(key));
      if (reste.length !== avant.length) ecrireFrigo(reste);
      // aliment « Toujours » : retiré des basiques (la ligne revient dans « À acheter »)
      const b = Array.isArray(toujoursRef.current) ? toujoursRef.current : [];
      const resteB = b.filter((k) => !testeurFrigo([k], nomIng).has(key));
      if (resteB.length !== b.length && m.updateProfile) {
        try {
          const p = m.updateProfile({ pantry: resteB });
          if (p && p.catch) p.catch(() => {});
        } catch {
          /* écriture refusée : la ligne reste « déjà chez vous » */
        }
      }
    },
    [ecrireFrigo, nomIng, m]
  );
  const onToggleLigne = useCallback(
    (key) => {
      if (removedSet.has(key)) toggleHave(key);
      else if (fridgeTest.has(key)) retirerDuFrigo(key);
      else mettreAuFrigo(key);
    },
    [removedSet, toggleHave, fridgeTest, retirerDuFrigo, mettreAuFrigo]
  );
  const pearlShopsBase = usePearlShops('product_purchase');
  // Catalogue complet : la liste partagée ne porte que 12 annonces par boutique, chaque ingrédient est
  // donc aussi cherché auprès du serveur (4 requêtes à la fois, résultats affichés au fur et à mesure).
  const [pearlRecherche, setPearlRecherche] = useState(null);
  const motsRecherche = useMemo(() => {
    const fr = getTexts('fr');
    return termesPourLignes(activeLines, (k) => fr.ingredientName(k)).join('|');
  }, [activeLines]);
  useEffect(() => {
    if (!motsRecherche) return undefined;
    let alive = true;
    enrichirBoutiques(pearlShopsBase || [], motsRecherche.split('|'), {
      onProgress: (b) => alive && setPearlRecherche({ base: pearlShopsBase, mots: motsRecherche, boutiques: b }),
    }).then(
      (b) => alive && setPearlRecherche({ base: pearlShopsBase, mots: motsRecherche, boutiques: b }),
      () => {}
    );
    return () => {
      alive = false;
    };
  }, [pearlShopsBase, motsRecherche]);
  const pearlShops =
    pearlRecherche && pearlRecherche.base === pearlShopsBase && pearlRecherche.mots === motsRecherche
      ? pearlRecherche.boutiques
      : pearlShopsBase;
  const pearl = useMemo(() => {
    const fr = getTexts('fr');
    return matchLines(activeLines, pearlShops, (k) => fr.ingredientName(k));
  }, [activeLines, pearlShops]);
  const fiches = useMemo(() => m.ingredients || {}, [m.ingredients]);
  // Produit retenu par ligne (tri choisi, puis choix de l'utilisateur) et total à commander.
  // Tri « Meilleur rapport qualité/prix » : une seule boutique par défaut, une 2e seulement pour les lignes
  // manquantes ; « Le moins cher » garde le produit le moins cher de chaque ligne, toutes boutiques.
  const chosen = useMemo(
    () => chooseProducts(activeLines, pearl.byKey, tri, picks, optionsDeChoix(tri)),
    [activeLines, pearl, tri, picks]
  );
  // Déjà acheté ou au panier : hors du total à commander, le bouton ouvre alors le panier.
  const [restes, setRestes] = useState(() => new Map());
  const [panierVu, setPanierVu] = useState(0);
  const basket = useMemo(() => basketTotals(choixRestant(chosen, restes)), [chosen, restes]);
  const nAuPanier = useMemo(
    () => activeLines.filter((l) => restes.has(l.key) && restes.get(l.key).auPanier).length,
    [activeLines, restes]
  );

  // Les listes peuvent changer pendant que l'on est ailleurs : on relit à chaque retour sur l'onglet.
  useEffect(() => {
    if (!focused) return undefined;
    let alive = true;
    readMyLists().then((r) => {
      if (alive) setLists(r);
    });
    return () => {
      alive = false;
    };
  }, [focused]);
  const listId = target && lists.lists.some((x) => x.id === target) ? target : lists.activeId;
  const listName = useMemo(() => {
    const l = lists.lists.find((x) => x.id === listId);
    return (l && l.name) || t('shop.defaultList');
  }, [lists, listId, t]);

  const { suiviCourses, besoinsCourses, retraitCourses } = m;
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('CART_UPDATED', () => setPanierVu((n) => n + 1));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!activeLines.length || !suiviCourses) return undefined;
    let alive = true;
    suiviCourses(listId)
      .reste(activeLines)
      .then(
        (l) => alive && setRestes(new Map(l.map((r) => [r.key, r]))),
        () => {}
      );
    return () => {
      alive = false;
    };
  }, [activeLines, listId, added, focused, ordering, panierVu, suiviCourses, retraitCourses]);
  useEffect(() => {
    let alive = true;
    (async () => {
      if (activeLines.length === 0) return alive && setState({ kind: 'empty', count: 0 });
      try {
        const diff = await pendingLines(
          listId,
          activeLines,
          (l) => texts.ingredientName(l.key),
          (m.plan && m.plan.weekStart) || null,
          besoinsCourses
        );
        if (diff.length === 0) return alive && setState({ kind: 'already', count: 0 });
        const some = diff.length < activeLines.length;
        alive &&
          setState({
            kind: some ? 'delta' : 'new',
            count: diff.length,
          });
      } catch {
        alive && setState({ kind: 'new', count: activeLines.length });
      }
    })();
    return () => {
      alive = false;
    };
  }, [activeLines, listId, added, focused, texts, m.plan, ordering, panierVu, besoinsCourses, retraitCourses]);

  const doSend = useCallback(
    async (lines) => {
      if (sending) return;
      setSending(true);
      const r = await m.sendToList(listId, Array.isArray(lines) ? lines : activeLines);
      setSending(false);
      setAdded(r);
    },
    [m, listId, activeLines, sending]
  );

  // Repas qui ne conviennent plus aux allergies ou régimes : jamais envoyés à la liste sans accord explicite.
  const nBad = (m.unsuitable || []).length;
  const send = useCallback(
    (lines) => {
      if (sending) return;
      const go = () => doSend(lines);
      // Tout est déjà dans la liste : on ouvre la fiche « déjà ajouté » (voir ou comparer la liste) au lieu d'une impasse.
      if (state.kind === 'already') {
        setAdded({ status: 'already', count: 0 });
        return;
      }
      if (nBad === 0) {
        go();
        return;
      }
      Alert.alert(t('myRecipes.confirmTitle'), t('week.unsuitableConfirm', { count: nBad }), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('week.unsuitableAction', { count: nBad }), onPress: () => m.replaceUnsuitable() },
        { text: t('myRecipes.confirmAdd'), style: 'destructive', onPress: go },
      ]);
    },
    [sending, state.kind, nBad, doSend, m, t]
  );

  // « J'ai déjà » : l'ingrédient part au garde-manger (« Cette semaine »), d'où il se retire.
  const onHave = useCallback(
    (key) => {
      if (!removedSet.has(key) && !fridgeTest.has(key)) mettreAuFrigo(key);
    },
    [removedSet, fridgeTest, mettreAuFrigo]
  );
  const onQty = useCallback(
    (key, qty) =>
      setPicks((p) => {
        const c = chosen[key];
        return { ...p, [key]: { ...(p[key] || {}), id: c ? offerId(c.offer) : undefined, qty } };
      }),
    [chosen]
  );
  const onPick = useCallback(
    (id) => {
      const key = offresDe;
      setOffresDe(null);
      if (key) setPicks((p) => ({ ...p, [key]: { id } }));
    },
    [offresDe]
  );
  const changeVue = useCallback((v) => {
    setVue(v);
    if (v === 'recette' && !attenteVue.current) {
      attenteVue.current = true;
      setAttente(true);
    }
  }, []);
  // Vue demandée depuis Ma semaine (bandeau des promotions) : { vue, n }, un nouvel appui la rouvre.
  useEffect(() => {
    if (vueDemandee && vueDemandee.vue) changeVue(vueDemandee.vue);
  }, [vueDemandee, changeVue]);
  const finAttente = useCallback(() => {
    setAttente(false);
    if (basket.savings > 0) setEconomie(basket.savings);
  }, [basket.savings]);

  const order = useCallback(
    async (out) => {
      if (ordering) return;
      setOrdering(true);
      try {
        const r = await acheterIngredients({
          lines: activeLines,
          chosen,
          out,
          suivi: m.suiviCourses(listId),
          envoyerALaListe: (lignes) => m.sendToList(listId, lignes),
        });
        if (!r.ok) throw new Error('panier');
        allerA(navigation, 'cart');
        if (r.m > 0) {
          Alert.alert(t('courses.orderSplit', { n: r.n, m: r.m, count: r.m }));
        }
      } catch {
        Alert.alert(t('added.err.error'));
      } finally {
        setOrdering(false);
      }
    },
    [ordering, activeLines, chosen, navigation, t, m, listId]
  );
  // Avant l'envoi : « Vous avez peut-être déjà… » quand des basiques sont dans les courses.
  const askBasics = useCallback(
    (action) => {
      const lines = activeLines.filter((l) => isBasicLine(l, fiches[l.key]));
      if (action === 'list' && state.kind === 'already') return send();
      if (!lines.length) return action === 'cart' ? order(new Set()) : send();
      setRetires(new Set());
      setBasiques({ action, lines });
      return undefined;
    },
    [activeLines, fiches, state.kind, send, order]
  );
  const confirmBasics = useCallback(() => {
    const b = basiques;
    const out = new Set(retires);
    setBasiques(null);
    if (!b) return;
    out.forEach((k) => {
      if (!removedSet.has(k)) toggleHave(k);
    });
    if (b.action === 'cart') order(out);
    else send(activeLines.filter((l) => !out.has(l.key)));
  }, [basiques, retires, removedSet, toggleHave, order, send, activeLines]);

  const goList = async (screen) => {
    setAdded(null);
    try {
      if (screen === 'products') {
        // Acheter > Panier > À acheter : les courses viennent d'entrer dans cette liste, donc source Ma liste
        // (rechargée comme avant).
        await prefillProducts(listId);
        try {
          DeviceEventEmitter.emit('PRODUCTS_RESET');
        } catch {}
        allerA(navigation, ROUTE_ACHETER, { segment: SEGMENT_COMPARER, source: SOURCE_LISTE, n: Date.now() });
        return;
      }
      // Liste remplie autre que l'active : Ma Liste l'ouvre (paramètre lu par ListScreen).
      if (screen === 'myList' && listId !== lists.activeId) {
        allerA(navigation, screen, { listId, n: Date.now() });
      } else {
        allerA(navigation, screen);
      }
    } catch {}
  };

  const sections = useMemo(() => {
    if (!shopping) return [];
    if (vue === 'recette') {
      // Recettes maison (« Je le fais ») après celles du plan : leurs ingrédients sous leur nom.
      // Une recette déjà au plan garde sa place et ses couverts (pas d'étiquette « fait maison »).
      const auPlan = planRecipes(m.plan, m.profile, { depuis: m.depuisCourses });
      const ids = new Set(auPlan.map((r) => r.recipeId));
      const maison = Array.isArray(shopping.made)
        ? shopping.made.map((x) => x.recipeId).filter((id) => !ids.has(id))
        : [];
      return groupByRecipe(shopping.lines, [...auPlan, ...maison]).map((g) => ({
        recipeId: g.recipeId,
        persons: g.persons,
        fait: maison.includes(g.recipeId),
        data: g.lines,
      }));
    }
    return shopping.byAisle.map((g) => ({ aisle: g.aisle, total: g.totalEur, data: g.lines }));
  }, [shopping, vue, m.plan, m.profile, m.depuisCourses]);

  const qtyLabels = useMemo(
    () => ({
      g: t('units.g'),
      kg: t('units.kg'),
      ml: t('units.ml'),
      l: t('units.l'),
      u: t('units.u'),
    }),
    [t]
  );
  const produitLabels = useMemo(
    () => ({ qty: t('courses.qty'), have: t('courses.have'), change: t('courses.change') }),
    [t]
  );
  const renderItem = useCallback(
    ({ item, index, section }) => {
      const lt = lineTexts(item, t, { lang, labels: qtyLabels });
      // qualités choisies sur les fiches des recettes qui l'utilisent (« Poulet · Bio »)
      const nom = nomAvecQualite(
        texts.ingredientName(item.key),
        qualitesDesRecettes(m.qualites, item.usedIn, String(item.key).split('|')[0]),
        t
      );
      const parRecette = vue === 'recette';
      const petit = parRecette && isSmallQty(item, fiches[item.key]);
      const c = parRecette && !removedSet.has(item.key) ? chosen[item.key] : null;
      if (c) {
        return (
          <ProduitLigne
            lineKey={item.key}
            name={nom}
            need={lt.packText ? `${lt.qtyText} · ${lt.packText}` : lt.qtyText}
            choice={c}
            lang={lang}
            onQty={onQty}
            onChange={setOffresDe}
            onHave={petit ? onHave : null}
            labels={produitLabels}
          />
        );
      }
      return (
        <Row
          line={item}
          first={parRecette || index === 0}
          lastRow={parRecette || index === section.data.length - 1}
          alone={parRecette}
          haveAction={petit ? { label: t('courses.have'), onPress: onHave } : null}
          searchAction={searchAction}
          makeAction={
            makeAction && maisonDe(String(item.key).split('|')[0]).length ? makeAction : null
          }
          name={nom}
          have={removedSet.has(item.key) || fridgeTest.has(item.key)}
          onToggle={onToggleLigne}
          qtyText={lt.qtyText}
          packText={lt.packText}
          priceText={
            item.free ? '' : `${item.priceKnown ? '' : '~'}${formatEur(item.estimatedEur, lang)}`
          }
          usedText={
            fridgeTest.has(item.key)
              ? t('chezVous.dejaLa', 'Déjà chez vous')
              : Array.isArray(item.usedIn) && item.usedIn.length > 1
                ? t('shop.usedIn', { count: item.usedIn.length })
                : ''
          }
          haveLabel={t('shop.have')}
          pearlText={
            pearl.byKey[item.key]
              ? t('pearl.line', {
                  count: pearl.byKey[item.key].count,
                  price: formatEur(pearl.byKey[item.key].min, lang),
                })
              : ''
          }
        />
      );
    },
    [
      texts,
      removedSet,
      fridgeTest,
      onToggleLigne,
      lang,
      qtyLabels,
      t,
      pearl,
      vue,
      fiches,
      chosen,
      onQty,
      onHave,
      produitLabels,
      searchAction,
      makeAction,
      maisonDe,
      m.qualites,
    ]
  );

  if (!shopping) {
    return (
      <Empty
        icon="cart-outline"
        title={t('shop.emptyTitle')}
        text={t('shop.emptyText')}
        action={
          <PrimaryButton
            soft
            icon="calendar"
            label={t('shop.goPlan')}
            onPress={onOpenPlan}
            style={[s.btnMain, { alignSelf: 'stretch' }]}
          />
        }
      />
    );
  }

  const count = activeLines.length;
  const total = activeLines.reduce((a, l) => a + (l.estimatedEur || 0), 0);
  const label =
    state.kind === 'already'
      ? t('shop.alreadyAdded')
      : state.kind === 'delta'
        ? t('shop.addDelta', { count: state.count })
        : t('recipe.addToList');

  // Notes d'estimation fondues en une ligne : la plus importante d'abord, toutes dans le détail.
  const notes = [
    shopping && shopping.missingRecipes && shopping.missingRecipes.length > 0 ? t('shop.missingRecipes') : '',
    shopping && shopping.unpricedCount > 0 ? t('shop.unpriced', { count: shopping.unpricedCount }) : '',
    t('shop.estimateNote'),
    t('shop.haveHint'),
  ].filter(Boolean);
  const reglagesLabel = String(t('courses.reglages', 'Réglages') || '');
  const triOptions = [
    { value: 'value', label: t('courses.sortValue') },
    { value: 'cheap', label: t('courses.sortCheap') },
  ];

  // Note d'estimation : une ligne courte (la plus importante si une alerte existe), le détail sous (i).
  const noteCourte =
    notes[0] === t('shop.estimateNote')
      ? t('courses.noteCourte', 'Prix estimés (~), à titre indicatif')
      : notes[0];
  const chezNom = favActions.enseigne ? favActions.enseigne.name : t('express.pearlName');

  // Montant et « € » jamais séparés en fin de ligne (espace insécable).
  const totalPearl = formatEur(pearl.totalReal, lang).replace(/ /g, '\u00A0');
  // En-tête compact, une seule carte à la marge des pages : résumé et Réglages,
  // enseigne des courses (Changer), note d'estimation en une ligne avec (i).
  const header = (
    <View style={{ paddingBottom: 8 }}>
      <View style={s.entete}>
        <View style={s.resume}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={s.resumeTxt} numberOfLines={2}>
              {t('shop.summary', { count, total: formatEur(total, lang) })}
            </Text>
            {lists.lists.length > 1 ? (
              <View style={s.listeCible}>
                <Ionicons name="list" size={14} color={T.muted} style={{ marginRight: 4 }} />
                <Text style={s.listeCibleTxt} numberOfLines={1}>
                  {listName}
                </Text>
              </View>
            ) : null}
          </View>
          <TouchableOpacity
            onPress={() => setReglages(true)}
            style={s.reglagesBtn}
            accessibilityRole="button"
            accessibilityLabel={reglagesLabel}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons name="options-outline" size={18} color={T.ink} style={{ marginRight: 6 }} />
            <Text style={s.reglagesTxt} numberOfLines={1}>
              {reglagesLabel}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={s.chez}>
          <PastilleEnseigne {...pastilleDe(favActions.enseigne)} size={22} />
          <Text
            style={s.chezTxt}
            numberOfLines={2}
            accessibilityLabel={t('enseigneFav.chez', { name: chezNom })}
          >
            {chezNom}
          </Text>
          {favActions.siteUrl ? (
            <TouchableOpacity
              onPress={() => openUrl(favActions.siteUrl)}
              accessibilityRole="link"
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              style={s.chezLien}
            >
              <Text style={s.chezLienTxt} numberOfLines={1}>
                {t('enseigneFav.openSite')}
              </Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={() => setChoixEnseigne(true)}
            accessibilityRole="button"
            accessibilityLabel={t('enseigneFav.changeA11y')}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            style={s.chezLien}
          >
            <Text style={s.chezLienTxt} numberOfLines={1}>
              {t('enseigneFav.change')}
            </Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setNotesOuvertes(true)}
          style={s.noteLigne}
          accessibilityRole="button"
          accessibilityLabel={notes.join(' ')}
        >
          <Text style={[s.note, { flex: 1, marginTop: 0 }]} numberOfLines={1}>
            {noteCourte}
          </Text>
          <Ionicons name="information-circle-outline" size={18} color={T.muted} style={{ marginLeft: 8 }} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setFrigoOuvert(true)}
          style={s.noteLigne}
          accessibilityRole="button"
        >
          <Ionicons name="basket-outline" size={18} color={T.ink} style={{ marginRight: 8 }} />
          <Text style={[s.chezTxt, { marginLeft: 0 }]} numberOfLines={1}>
            {nDejaLa > 0
              ? t('nReglages.courses.dejaLa', {
                  count: nDejaLa,
                  defaultValue: '{{count}} déjà chez vous, pas achetés',
                })
              : t('nReglages.courses.monFrigo', {
                  count: nGardeManger,
                  defaultValue: 'Mon frigo et placards ({{count}})',
                })}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={T.muted} style={{ marginLeft: 8 }} />
        </TouchableOpacity>
        {m.frigoAConfirmer ? (
          <View style={s.noteLigne}>
            <Text style={[s.chezTxt, { marginLeft: 0 }]} numberOfLines={2}>
              {t('nReglages.courses.encoreLa', 'Toujours chez vous cette semaine ?')}
            </Text>
            <TouchableOpacity onPress={m.confirmerFrigo} accessibilityRole="button" style={s.chezLien}>
              <Text style={s.chezLienTxt} numberOfLines={1}>
                {t('nReglages.courses.garder', 'Garder')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={viderFrigo} accessibilityRole="button" style={s.chezLien}>
              <Text style={s.chezLienTxt} numberOfLines={1}>
                {t('nReglages.frigo.vider', 'Tout retirer')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {(Array.isArray(shopping.made) ? shopping.made : []).map((x) => (
          // Fait maison (« Je le fais ») : pas acheté, ses ingrédients sont dans la liste ; touché = changer d'avis.
          <TouchableOpacity
            key={`fait-${x.key}`}
            activeOpacity={0.7}
            onPress={() => setFaitPour(x.key)}
            style={s.noteLigne}
            accessibilityRole="button"
          >
            <Ionicons name="restaurant-outline" size={18} color={T.ink} style={{ marginRight: 8 }} />
            <Text style={[s.chezTxt, { marginLeft: 0 }]} numberOfLines={1}>
              {`${texts.ingredientName(x.key)} : ${t('faitMaison.fait')}`}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={T.muted} style={{ marginLeft: 8 }} />
          </TouchableOpacity>
        ))}
      </View>
      <Segments
        value={vue}
        onChange={changeVue}
        options={[
          { value: 'rayon', label: t('courses.byAisle'), icon: 'grid-outline' },
          { value: 'recette', label: t('courses.byRecipe'), icon: 'restaurant-outline' },
        ]}
      />
      {pearl.covered.length > 0 ? (
        <View style={s.pearlBox}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setPearlOuvert((x) => !x)}
            style={s.pearlTete}
            accessibilityRole="button"
            accessibilityState={{ expanded: pearlOuvert }}
          >
            <TexteEquilibre style={[s.pearlTitle, { flex: 1 }]}>
              {t('pearl.trouves', {
                count: pearl.covered.length,
                total: totalPearl,
                defaultValue_one: '{{count}} article trouvé chez Pearl Streets · {{total}}',
                defaultValue_other: '{{count}} articles trouvés chez Pearl Streets · {{total}}',
              })}
            </TexteEquilibre>
            <Ionicons
              name={pearlOuvert ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={T.muted}
              style={{ marginLeft: 8 }}
            />
          </TouchableOpacity>
          {pearlOuvert ? (
            <>
              <TexteEquilibre style={s.pearlNote}>{t('pearl.realNote')}</TexteEquilibre>
              {pearl.best.length > 0 ? (
                <TexteEquilibre style={s.pearlSub}>{t('pearl.coverTitle')}</TexteEquilibre>
              ) : null}
              {pearl.best.map((b) => (
                <TouchableOpacity
                  key={String(b.shop.id)}
                  activeOpacity={0.8}
                  onPress={() => openShopFromMenus(navigation, b.shop)}
                  style={s.pearlShop}
                  accessibilityRole="button"
                  accessibilityLabel={b.shop.name}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.pearlShopName} numberOfLines={1}>
                      {b.shop.name}
                    </Text>
                    <Text style={s.pearlShopSub} numberOfLines={2}>
                      {t('pearl.coverItem', {
                        count: b.count,
                        total: activeLines.length,
                        price: formatEur(b.total, lang),
                      })}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={T.muted} />
                </TouchableOpacity>
              ))}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  // Une feuille ouverte (au plus une à la fois) : la Modal plein écran la porte ; le retour Android la ferme.
  const offresOuvertes = !!(offresDe && chosen[offresDe]);
  const aFeuille = !!(
    offresOuvertes ||
    basiques ||
    reglages ||
    notesOuvertes ||
    economie > 0 ||
    choixEnseigne ||
    added ||
    frigoOuvert ||
    faitPour
  );
  const fermerFeuille = () => {
    if (attente) finAttente();
    else if (faitPour) setFaitPour(null);
    else if (frigoOuvert) setFrigoOuvert(false);
    else if (added) setAdded(null);
    else if (choixEnseigne) setChoixEnseigne(false);
    else if (economie > 0) setEconomie(0);
    else if (notesOuvertes) setNotesOuvertes(false);
    else if (reglages) setReglages(false);
    else if (basiques) setBasiques(null);
    else setOffresDe(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <SectionList
        sections={sections}
        keyExtractor={(i) => i.key}
        renderItem={renderItem}
        renderSectionHeader={({ section }) =>
          vue === 'recette' ? (
            <BandeauRecette
              recipe={section.recipeId ? m.recipeById.get(section.recipeId) : null}
              title={section.recipeId ? texts.recipeTitle(section.recipeId) : t('courses.others')}
              meta={
                section.recipeId
                  ? [
                      t('courses.ingredients', { count: section.data.length }),
                      section.fait ? t('faitMaison.fait') : '',
                      section.persons > 0
                        ? t('share.for', { count: Math.round(section.persons) })
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : t('courses.ingredients', { count: section.data.length })
              }
            />
          ) : (
            <View style={s.sectionHead}>
              <Ionicons
                name={AISLE_ICON[section.aisle] || 'basket-outline'}
                size={17}
                color={T.brand}
                style={{ marginRight: 8 }}
              />
              <Text style={s.sectionTxt} numberOfLines={1}>
                {t(`aisles.${section.aisle}`)}
              </Text>
              <Text style={s.sectionCount}>{section.data.length}</Text>
            </View>
          )
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Empty icon="basket-outline" title={t('shop.noneTitle')} text={t('shop.noneText')} />
        }
        // Liste imbriquée dans celle du Panier : rendue comme une simple vue, son
        // contentContainerStyle est ignoré. La marge des pages passe donc par style.
        style={s.liste}
        contentContainerStyle={{ paddingBottom: 24 }}
        stickySectionHeadersEnabled={false}
        initialNumToRender={14}
        windowSize={7}
        showsVerticalScrollIndicator={false}
      />
      <View style={s.bar}>
        {annulFrigo ? (
          <ToastAnnuler
            key={annulFrigo.at}
            message={annulFrigo.msg}
            actionLabel={t('recettesPlus.undo.action', 'Annuler')}
            onAnnuler={() => ecrireFrigo(annulFrigo.avant)}
            onFin={() => setAnnulFrigo(null)}
            style={s.toastBarre}
          />
        ) : m.retraitCourses ? (
          <ToastAnnuler
            key={m.retraitCourses.at}
            message={t('courses.retires', { count: m.retraitCourses.n })}
            onFin={m.finRetraitCourses}
            style={s.toastBarre}
          />
        ) : null}
        {vue === 'recette' && (basket.count > 0 || nAuPanier > 0) ? (
          <>
            <BoutonNoir
              icon="bag-handle-outline"
              label={
                basket.count > 0
                  ? t('courses.order', { total: formatEur(basket.total, lang) })
                  : t('courses.auPanier', { count: nAuPanier })
              }
              disabled={ordering}
              onPress={() => (basket.count > 0 ? askBasics('cart') : allerA(navigation, 'cart'))}
            />
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => askBasics('list')}
              disabled={state.kind === 'empty' || sending}
              accessibilityRole="button"
              style={s.listLink}
            >
              <Text style={s.listLinkTxt} numberOfLines={1}>
                {label}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <PrimaryButton
            icon={state.kind === 'already' ? 'checkmark-done' : 'add-circle'}
            label={label}
            soft={state.kind === 'already'}
            disabled={state.kind === 'empty'}
            loading={sending}
            onPress={() => askBasics('list')}
            style={[s.btnMain, state.kind !== 'already' && s.btnNoir]}
          />
        )}
      </View>
      <PleinEcran
        visible={aFeuille || attente}
        aFeuille={aFeuille}
        onClose={fermerFeuille}
        attente={
          attente ? (
            <AttenteEtapes
              titre={t('courses.waitTitle')}
              etapes={[t('courses.wait1'), t('courses.wait2'), t('courses.wait3')]}
              pret={pearlShops != null}
              onFini={finAttente}
              labelPasser={t('courses.skip')}
            />
          ) : null
        }
      >
        {offresDe && chosen[offresDe] ? (
          <OffresSheet
            name={texts.ingredientName(offresDe)}
            sorted={chosen[offresDe].sorted}
            currentId={offerId(chosen[offresDe].offer)}
            lang={lang}
            t={t}
            onPick={onPick}
            onClose={() => setOffresDe(null)}
          />
        ) : null}
        {basiques ? (
          <BasiquesSheet
            lines={basiques.lines}
            nameOf={(k) => texts.ingredientName(k)}
            retires={retires}
            onToggle={(k) =>
              setRetires((r) => {
                const n = new Set(r);
                if (n.has(k)) n.delete(k);
                else n.add(k);
                return n;
              })
            }
            onAll={() => setRetires(new Set(basiques.lines.map((l) => l.key)))}
            onConfirm={confirmBasics}
            onClose={() => setBasiques(null)}
            t={t}
          />
        ) : null}
        {reglages ? (
          <ReglagesCoursesSheet
            t={t}
            lists={lists.lists}
            listId={listId}
            onPickList={setTarget}
            pantryOn={pantryOn}
            onTogglePantry={() => setPantryOn(!pantryOn)}
            tri={tri}
            triOptions={triOptions}
            onTri={setTri}
            onClose={() => setReglages(false)}
          />
        ) : null}
        {notesOuvertes ? (
          <NotesCoursesSheet notes={notes} t={t} onClose={() => setNotesOuvertes(false)} />
        ) : null}
        {economie > 0 ? (
          <EconomieSheet amount={economie} lang={lang} t={t} onClose={() => setEconomie(0)} />
        ) : null}
        {choixEnseigne ? (
          <EnseigneFavoriteSheet
            value={enseigneFav}
            t={t}
            onPick={(id, mode) => {
              setChoixEnseigne(false);
              chooseEnseigne(id, mode);
            }}
            onClose={() => setChoixEnseigne(false)}
          />
        ) : null}
        {frigoOuvert ? (
          <DejaChezVousFeuille
            vueDepart="gerer"
            menuKeys={shopping ? shopping.lines.map((l) => l.key) : []}
            onClose={() => setFrigoOuvert(false)}
          />
        ) : null}
        {faitPour ? (
          <FaitMaisonSheet
            ingKey={faitPour}
            options={maisonDe(faitPour)}
            current={recetteChoisie(m.faitMaison, faitPour, m.recipeById)}
            onPick={(rid) => {
              setFaitPour(null);
              m.updateFaitMaison(faitPour, rid);
            }}
            onClose={() => setFaitPour(null)}
          />
        ) : null}
        {added ? (
          <AddedSheet
            result={added}
            listName={listName}
            onClose={() => setAdded(null)}
            onSeeList={() => goList('myList')}
            onBuy={() => goList('products')}
          />
        ) : null}
      </PleinEcran>
    </View>
  );
}

const s = creerStyles(() => ({
  // Carte d'en-tête : résumé, enseigne et note, séparés par un trait fin.
  entete: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    paddingHorizontal: 16,
    paddingTop: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  resume: { flexDirection: 'row', alignItems: 'center', paddingBottom: 8 },
  resumeTxt: { fontSize: 15, fontWeight: '600', color: T.ink },
  listeCible: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  listeCibleTxt: { fontSize: 13, color: T.muted, flexShrink: 1 },
  reglagesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: 12,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: T.borderInput,
    backgroundColor: T.card,
    maxWidth: '50%',
  },
  reglagesTxt: { ...TYPO.boutonPetit, color: T.ink, flexShrink: 1 },
  liste: { paddingHorizontal: TAILLES.marge },
  noteLigne: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderTopWidth: 1, borderTopColor: T.border },
  pearlTete: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  big: {
    fontSize: 26,
    fontWeight: '700',
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  sub: { fontSize: 12, color: T.muted, fontWeight: '600', marginTop: 8, letterSpacing: 0.3 },
  note: { fontSize: 12, color: T.muted, marginTop: 4, lineHeight: 17 },
  label: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 16, marginBottom: 12 },
  hint: { fontSize: 12, color: T.muted, marginTop: 8 },
  chez: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: 1, borderTopColor: T.border },
  chezTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink, marginLeft: 8 },
  chezLien: { marginLeft: 12, minHeight: 44, justifyContent: 'center' },
  chezLienTxt: { ...TYPO.boutonPetit, color: T.ink, textDecorationLine: 'underline' },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  sectionTxt: { flex: 1, fontSize: 15, fontWeight: '700', color: T.ink },
  sectionCount: {
    fontSize: 13,
    fontWeight: '600',
    color: T.brandDark,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 999,
    minWidth: 28,
    textAlign: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  // Articles d'un même rayon : une seule carte blanche, lignes séparées par un trait fin.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: T.border,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: RAYON.carte,
    borderTopRightRadius: RAYON.carte,
  },
  rowLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: RAYON.carte,
    borderBottomRightRadius: RAYON.carte,
  },
  rowSep: { borderTopWidth: 1, borderTopColor: T.border },
  name: { fontSize: 16, fontWeight: '600', color: T.ink },
  nameHave: { color: T.faint, textDecorationLine: 'line-through' },
  right: { alignItems: 'flex-end', justifyContent: 'center', maxWidth: '38%' },
  detail: { fontSize: 13, color: T.muted, textAlign: 'right' },
  used: { fontSize: 12, color: T.muted, marginTop: 2 },
  pearl: { fontSize: 12, color: T.brandDark, fontWeight: '700', marginTop: 2 },
  pearlBox: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 16,
    marginTop: 12,
  },
  pearlTitle: { fontSize: 14, fontWeight: '600', color: T.ink },
  pearlNote: { fontSize: 12, color: T.muted, marginTop: 2 },
  pearlSub: { fontSize: 13, fontWeight: '600', color: T.ink, marginTop: 12, marginBottom: 4 },
  pearlShop: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.card,
    borderRadius: 10,
    paddingVertical: 8,
    marginTop: 8,
  },
  pearlShopName: { fontSize: 14, fontWeight: '600', color: T.ink },
  pearlShopSub: { fontSize: 12, color: T.muted, marginTop: 1 },
  price: { fontSize: 14, fontWeight: '600', color: T.ink, marginTop: 2 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: T.borderInput,
    backgroundColor: T.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  btnMain: {
    height: TAILLES.bouton,
    minHeight: TAILLES.bouton,
    borderRadius: RAYON.bouton,
  },
  btnNoir: { backgroundColor: MARCHE.noir },
  // Vue par recette : chaque ligne sans produit est une petite carte à part.
  rowAlone: { marginBottom: 12 },
  listLink: { height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  listLinkTxt: { ...TYPO.boutonPetit, color: T.ink, textDecorationLine: 'underline' },
  pleinEcran: { flex: 1 },
  pleinVoile: { backgroundColor: MARCHE.voile },
  // Prolonge la feuille sous l'indicateur d'accueil (recouvre son trait du bas).
  pleinBas: { backgroundColor: MARCHE.card, marginTop: -1 },
  toastBarre: { position: 'relative', left: 0, right: 0, bottom: 0, marginBottom: 10 },
  bar: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: T.card,
    borderTopWidth: 1,
    borderTopColor: T.border,
  },
}));
