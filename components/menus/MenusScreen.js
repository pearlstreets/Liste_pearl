// Onglet Menus : racine. Navigation interne par calques (pas de navigateur supplémentaire).
import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Animated,
  Text,
  TouchableOpacity,
  BackHandler,
  StyleSheet,
  DeviceEventEmitter,
  InteractionManager,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { T, TAILLES } from './theme';
import { ErrorBox } from './ui';
import { useMenus } from './MenusContext';
import { AvecMenus } from './MenusPartage';
import useT from './useT';
import useOngletsDeplacables from '../ui/useOngletsDeplacables';
import WeekScreen from './WeekScreen';
import useSharedWeeks from './useSharedWeeks';
import { onMenuReminderOpen, takePendingMenuReminder } from '../../services/menuReminders';
import { usePhotoManifestRefresh } from '../../services/photoManifest';
import { muscuResumeAtLaunch, hasMuscuResume } from '../../lib/menus/muscuResume';
import { prendreLien, onLienOuvert } from '../../lib/liensUniversels';
import { prendrePartage, onPartage } from '../../lib/partageEntrant';
import { demanderAvisSiOpportun } from '../../services/avisStore';
import { OUVRIR_SEGMENT } from '../../lib/menus/suivi';
import { prendreFiche, surFicheDemandee } from '../../lib/rechercheGlobale';
import { prendreRecetteAOuvrir, EVENEMENT_RECETTE } from '../../services/pushToucher';
import { MARCHE, RAYON, TYPO } from '../ui/marche';
import SqueletteAccueilMenus from '../ui/squelettes/SqueletteAccueilMenus';
import { creerStyles } from '../ui/apparence';
import {
  ROUTE_MUSCU,
  ROUTE_ACHETER,
  SEGMENT_COMPARER,
  SOURCE_MENUS,
  SEGMENTS_MENUS,
  destinationSegmentMenus,
  allerA,
  ongletDOrigine,
} from '../../app/onglets';
import { useEcran } from '../../services/ecransUsage';

const ECRANS_DESSUS = {
  recipe: 'recette', cook: 'cuisine', batch: 'batch', fetes: 'fetes', express: 'express', recipeEdit: 'recette_modif',
  settings: 'reglages_menus', sharedWeek: 'semaine_partagee', receivedWeek: 'semaine_recue', month: 'mois',
};

// Écrans secondaires chargés à leur premier affichage (wrappers à identité stable, définis ici) :
// MenusScreen n'évalue plus leurs ~200 modules à l'ouverture de l'onglet. Un préchargement au repos
// (voir l'effet plus bas) garde instantanée la première ouverture de Recettes ou d'une recette.
const paresseux = (charger) => {
  let E = null;
  return function Differe(p) {
    if (!E) E = charger();
    return <E {...p} />;
  };
};
const Onboarding = paresseux(() => require('./Onboarding').default);
const DiscoverScreen = paresseux(() => require('./DiscoverScreen').default);
const RecipeScreen = paresseux(() => require('./RecipeScreen').default);
const CookMode = paresseux(() => require('./CookMode').default);
const BatchScreen = paresseux(() => require('./BatchScreen').default);
const FetesScreen = paresseux(() => require('./FetesScreen').default);
const ExpressScreen = paresseux(() => require('./ExpressScreen').default);
const RecipeEditScreen = paresseux(() => require('./RecipeEditScreen').default);
const SettingsScreen = paresseux(() => require('./SettingsScreen').default);
const SharedWeekScreen = paresseux(() => require('./SharedWeekScreen').default);
const SemaineRecueScreen = paresseux(() => require('./SemaineRecueScreen').default);
const MonthScreen = paresseux(() => require('./MonthScreen').default);

// Menus = les recettes seulement : Ma semaine (ouverte directement, sans l'ancien Accueil) et Recettes. Muscu a
// son propre onglet en bas (à droite de Menus), suivi du jour compris ; les Courses du menu vivent dans
// Acheter > Comparer > Menus (ouvertes par goShop, un rappel ou un ancien segment 'shop').
const TABS = SEGMENTS_MENUS;
const SEGMENT_COURSES = 'shop';
// Ancien segment « Aujourd'hui » (suivi du jour) : il vit dans l'onglet Muscu, volet Aujourd'hui.
const SEGMENT_SUIVI = 'today';
// Ancien segment Muscu de Menus : c'est l'onglet Muscu du bas.
const SEGMENT_MUSCU = 'muscu';
// Marge latérale de la barre d'onglets (le contenu garde TAILLES.marge).
const MARGE_BARRE = 10;
const CLE_ORDRE_ONGLETS = 'pearl_list_menus_ordre_onglets';

function Inner({ navigation, route }) {
  const t = useT();
  const m = useMenus();
  const focused = useIsFocused();
  const [tab, setTab] = useState('week');
  // Groupe demandé (bannière « Sélection » de Recettes) : Recettes s'ouvre filtré sur ce groupe.
  const [discoverGroup, setDiscoverGroup] = useState(null);
  const [stack, setStack] = useState([]); // {type:'recipe',id,mealKey} | {type:'cook',id,persons} | {type:'settings'}
  // Onglets rangés au doigt (appui long puis glisser) ; l'écran s'ouvre toujours sur Ma semaine.
  const rangement = useOngletsDeplacables(CLE_ORDRE_ONGLETS, TABS);
  const home = 'week';
  // Focus lu par l'écouteur d'événement (un ancien segment 'today' ne bascule vers Muscu que si Menus est affiché).
  const focusedRef = useRef(focused);
  focusedRef.current = focused;
  // Segment affiché, lu au moment où une recette est demandée d'un autre onglet (rendu à sa fermeture).
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const push = useCallback((x) => setStack((s) => [...s, x]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  // Fiche ouverte depuis un autre onglet (recherche, lien, notification) : la fermer ramène à cet onglet,
  // Menus retrouvant le segment qu'il affichait avant.
  const fermerVersOrigine = useCallback(
    (fiche) => {
      setStack((s) => s.slice(0, -1));
      if (fiche.segment) setTab(fiche.segment);
      allerA(navigation, fiche.origine);
    },
    [navigation]
  );

  const openRecipe = useCallback((id, mealKey) => push({ type: 'recipe', id, mealKey }), [push]);
  const openCook = useCallback(
    (id, persons, opts) =>
      push({
        type: 'cook',
        id,
        persons,
        pasAPas: !!(opts && opts.pasAPas),
        mealKey: (opts && opts.mealKey) || null,
      }),
    [push]
  );
  const openEdit = useCallback((id) => push({ type: 'recipeEdit', id: id || null }), [push]);
  const openBatch = useCallback(() => push({ type: 'batch' }), [push]);
  const openFetes = useCallback((fete) => push({ type: 'fetes', fete: fete || null }), [push]);
  const openExpress = useCallback(() => push({ type: 'express' }), [push]);
  const goWeek = useCallback(() => {
    setStack([]);
    setTab('week');
  }, []);
  // Courses du menu : onglet Acheter, segment Comparer, source Menus (vue Par recette pour le bandeau des
  // promotions de Ma semaine).
  const goShop = useCallback(
    (vue) =>
      allerA(navigation, ROUTE_ACHETER, {
        segment: SEGMENT_COMPARER,
        source: SOURCE_MENUS,
        ...(typeof vue === 'string' ? { vue } : {}),
        n: Date.now(),
      }),
    [navigation]
  );
  const goShopRecipes = useCallback(() => goShop('recette'), [goShop]);
  const pickTab = useCallback((x) => {
    setDiscoverGroup(null);
    setTab(x);
  }, []);
  const openShared = useCallback(() => push({ type: 'sharedWeek' }), [push]);
  const openMonth = useCallback(
    () => setStack((s) => (s.some((x) => x.type === 'month') ? s : [...s, { type: 'month' }])),
    []
  );

  // Saisie d'une recette ouverte (« Ma recette ») : rappel, fiche, lien ou partage reçu attendent sa fermeture,
  // la pile n'est jamais remplacée sous elle (le brouillon serait perdu sans confirmation).
  const saisieOuverte = stack.length > 0 && stack[stack.length - 1].type === 'recipeEdit';
  const saisieRef = useRef(false); // lue par ouvrirSegment, sans le recréer (sa demande serait rejouée)
  saisieRef.current = saisieOuverte;

  // Notification de rappel touchée : on arrive sur le bon écran, sans calque par-dessus.
  const { ready, onboarded, recipeById } = m;
  // Compteurs anonymes : segment affiché, puis page ouverte par-dessus.
  const dessusUsage = stack.length ? ECRANS_DESSUS[stack[stack.length - 1].type] : null;
  useEcran('menus_presentation', !!m.localReady && !onboarded, 'menus');
  useEcran(tab === 'week' ? 'semaine' : 'decouvrir', !!ready && !!onboarded, 'menus');
  useEcran(dessusUsage, !!ready && !!onboarded && !!dessusUsage, 'menus');
  const sharedWeeks = useSharedWeeks(focused && ready && onboarded);
  // Préchargement au repos des écrans les plus ouverts (Recettes, fiche, mode cuisine) : leur premier
  // affichage reste instantané bien qu'ils ne soient plus évalués avec l'onglet.
  useEffect(() => {
    if (!ready) return undefined;
    let t = null;
    const task = InteractionManager.runAfterInteractions(() => {
      t = setTimeout(() => {
        try {
          require('./DiscoverScreen');
          require('./RecipeScreen');
          require('./CookMode');
        } catch {}
      }, 1500);
    });
    return () => {
      if (task && typeof task.cancel === 'function') task.cancel();
      clearTimeout(t);
    };
  }, [ready]);
  usePhotoManifestRefresh(focused); // photos en ligne : manifeste au démarrage, puis toutes les 30 min
  useEffect(() => {
    if (!ready || !onboarded || saisieOuverte) return undefined;
    const ouvrir = () => {
      const c = takePendingMenuReminder();
      if (!c) return;
      // Rappel des courses : les courses du menu, dans Acheter.
      if (c.target === SEGMENT_COURSES) {
        goShop();
        return;
      }
      setTab(TABS.includes(c.target) ? c.target : 'week');
      setStack(
        c.recipeId && recipeById.has(c.recipeId)
          ? [{ type: 'recipe', id: c.recipeId, mealKey: c.mealKey || undefined }]
          : []
      );
    };
    ouvrir();
    return onMenuReminderOpen(ouvrir);
  }, [ready, onboarded, recipeById, goShop, saisieOuverte]);

  // Fiche demandée par la recherche globale (recette ou exercice) ou par un lien pearl-list://recette/<id>.
  // Recette : Recettes, fiche ouverte par-dessus. Exercice : onglet Muscu du bas (Muscu a son propre onglet),
  // fiche de l'exercice demandée par les paramètres de sa route ({ exo, n }).
  const ficheGardee = useRef(0);
  // Fiche demandée pendant le questionnaire de départ : gardée, ouverte une fois celui-ci fini (elle
  // expirerait avant : DUREE_FICHE_MS).
  const ficheApresAccueil = useRef(null);
  useEffect(() => {
    if (!ready || onboarded) return undefined;
    const garder = () => {
      ficheApresAccueil.current = prendreFiche() || ficheApresAccueil.current;
    };
    garder();
    return surFicheDemandee(garder);
  }, [ready, onboarded]);
  const ici = (route && route.name) || 'menus';
  const apresSaisie = useRef(false);
  useEffect(() => {
    if (!ready || !onboarded) return undefined;
    if (saisieOuverte) {
      apresSaisie.current = true;
      return undefined;
    }
    const idRecette = (id) => {
      if (id === undefined || id === null) return null;
      if (recipeById.has(id)) return id;
      const n = Number(id);
      if (Number.isFinite(n) && recipeById.has(n)) return n;
      const str = String(id);
      return recipeById.has(str) ? str : null;
    };
    // depuisEvenement : demande reçue Menus déjà monté ; s'il était affiché, la fiche s'ouvre sur place
    // (focusedRef n'a pas encore vu le navigate de la demande, toujours synchrone avant l'événement).
    const ouvrir = (depuisEvenement) => {
      const f = prendreFiche() || ficheApresAccueil.current;
      ficheApresAccueil.current = null;
      if (f && f.type === 'exercice') {
        ficheGardee.current = Date.now() + 1500;
        // Après le navigate('menus') de la recherche, qui suit sa demande de fiche.
        setTimeout(() => {
          try {
            navigation.navigate(ROUTE_MUSCU, { exo: f.id, n: Date.now() });
          } catch {}
        }, 0);
        return;
      }
      const id = idRecette(f ? f.id : prendreRecetteAOuvrir());
      if (id === null) return;
      ficheGardee.current = Date.now() + 1500;
      let origine = null;
      if (!(depuisEvenement && focusedRef.current)) {
        try {
          origine = ongletDOrigine(navigation.getState(), ici);
        } catch {
          origine = null;
        }
      }
      const segment = tabRef.current;
      setDiscoverGroup(null);
      setTab('discover');
      setStack([origine ? { type: 'recipe', id, origine, segment } : { type: 'recipe', id }]);
    };
    // Demande gardée pendant une saisie : Menus est déjà affiché, la fiche s'ouvre sur place.
    ouvrir(apresSaisie.current);
    apresSaisie.current = false;
    const fin = surFicheDemandee(() => ouvrir(true));
    const sub = DeviceEventEmitter.addListener(EVENEMENT_RECETTE, () => ouvrir(true));
    return () => {
      fin();
      sub.remove();
    };
  }, [ready, onboarded, recipeById, navigation, ici, saisieOuverte]);

  // Lien universel (https://pearlstreets.com/list/...) : la recette s'ouvre ; une semaine reçue s'ouvre en
  // lecture ; une invitation ouvre la semaine partagée en famille.
  useEffect(() => {
    if (!ready || !onboarded || saisieOuverte) return undefined;
    const ouvrir = () => {
      const d = prendreLien();
      if (!d) return;
      if (d.type === 'recette') {
        setTab('week');
        setStack(recipeById.has(d.id) ? [{ type: 'recipe', id: d.id }] : []);
      } else if (d.type === 'semaine') {
        setStack([{ type: 'receivedWeek', code: d.id }]);
      } else {
        setStack([{ type: 'sharedWeek' }]);
      }
    };
    ouvrir();
    return onLienOuvert(ouvrir);
  }, [ready, onboarded, recipeById, saisieOuverte]);

  // Page web partagée vers Pearl List (feuille de partage du téléphone) : « Ma recette » s'ouvre avec le
  // lien pré-rempli et l'import lancé (lib/partageEntrant.js, posé par app/Racine.js).
  useEffect(() => {
    if (!ready || !onboarded || saisieOuverte) return undefined;
    const ouvrir = () => {
      const d = prendrePartage('recette');
      if (!d || !d.url) return;
      setStack([{ type: 'recipeEdit', id: null, url: d.url, at: d.at }]);
    };
    ouvrir();
    return onPartage((d) => {
      if (d && d.type === 'recette') ouvrir();
    });
  }, [ready, onboarded, saisieOuverte]);

  // Avis sur le store : la règle (3 semaines composées ou 5 séances, 120 jours entre deux demandes, jamais au
  // premier lancement) est dans lib/menus/avisStoreRegle.js ; la demande attend que l'écran soit posé.
  useEffect(() => {
    if (!focused || !ready || !onboarded) return undefined;
    const id = setTimeout(() => demanderAvisSiOpportun().catch(() => {}), 4000);
    return () => clearTimeout(id);
  }, [focused, ready, onboarded]);

  // Séance de muscu en cours au lancement : l'onglet Muscu du bas s'ouvre (Muscu rouvre la séance).
  useEffect(() => {
    if (!ready || !onboarded) return undefined;
    let vivant = true;
    muscuResumeAtLaunch().then((ok) => {
      if (vivant && ok && hasMuscuResume()) {
        try {
          navigation.navigate(ROUTE_MUSCU);
        } catch {}
      }
    });
    return () => {
      vivant = false;
    };
  }, [ready, onboarded, navigation]);

  // Écran enfant (Nutrition de Muscu) : ouvre un segment, par exemple Ma semaine après « Composer ».
  const ouvrirSegment = useCallback((x) => {
    // Ancien segment 'muscu' (recherche globale, lien pearl-list://seance) : l'onglet Muscu du bas, sans
    // paramètres (une fiche d'exercice demandée juste avant reste dans les siens).
    if (x === SEGMENT_MUSCU) {
      try {
        navigation.navigate(ROUTE_MUSCU);
      } catch {}
      return;
    }
    const d = destinationSegmentMenus(x);
    if (!d) return;
    if (x === SEGMENT_COURSES) {
      goShop();
      return;
    }
    // Ancien segment « Aujourd'hui » (rappel, lien, événement) : suivi du jour dans l'onglet Muscu.
    if (d.name) {
      allerA(navigation, d.name, { ...d.params, n: Date.now() });
      return;
    }
    if (saisieRef.current) return; // la recette en cours de saisie reste ouverte
    setStack([]);
    setDiscoverGroup(null);
    setTab(d.menus);
  }, [goShop, navigation]);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(OUVRIR_SEGMENT, (e) => {
      const x = e && e.tab;
      // 'today' émis ailleurs (Muscu affiché) : Muscu le traite lui-même, Menus ne l'y renvoie pas.
      if (x === SEGMENT_SUIVI && !focusedRef.current) return;
      // Une recette vient d'être ouverte par la recherche ou un lien : ne pas la refermer.
      if (x !== SEGMENT_MUSCU && Date.now() < ficheGardee.current) return;
      ouvrirSegment(x);
    });
    return () => sub.remove();
  }, [ouvrirSegment]);
  // Même demande venue de l'onglet Muscu (navigate('menus', { segment, n })) : Menus pas encore monté compris.
  const segmentDemande = route && route.params ? route.params.segment : undefined;
  const segmentNonce = route && route.params ? route.params.n : undefined;
  useEffect(() => {
    if (segmentDemande) ouvrirSegment(segmentDemande);
  }, [segmentDemande, segmentNonce, ouvrirSegment]);

  useEffect(() => {
    if (!focused) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) {
        const dessus = stack[stack.length - 1];
        // Édition d'une recette : l'écran gère lui-même le retour (même fermeture que son bouton,
        // confirmation seulement si le brouillon a changé). Laissé passer ici, sans double alerte.
        if (dessus && dessus.type === 'recipeEdit') return false;
        if (dessus && dessus.origine) fermerVersOrigine(dessus);
        else pop();
        return true;
      }
      if (tab !== home) {
        setTab(home);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [focused, stack, tab, pop, home, fermerVersOrigine]);

  // En-tête : les deux onglets (Recettes à gauche, Ma semaine à droite) sur toute la largeur. Les réglages sont dans le menu « ⋯ » de Ma semaine.
  // Ne dépend pas des données, affiché tel quel au-dessus du squelette.
  const entete = (
    <View style={s.header}>
      <View style={s.seg} {...rangement.barre}>
        {/* Sans défilement : chaque onglet selon son libellé, 8 pt de chaque côté du texte (pastille active
            aérée, 16 pt entre deux libellés) ; le texte rétrécit un peu si besoin, jamais sous 12 pt. */}
        {rangement.ordre.map((x) => (
          <Animated.View
            key={x}
            onLayout={rangement.place(x).onLayout}
            style={[s.segPlace, rangement.place(x).style]}
          >
            <TouchableOpacity
              {...rangement.bouton(x)}
              onPress={() => pickTab(x)}
              style={[s.segBtn, rangement.tenu === x && s.segTenu, tab === x && s.segOn]}
              accessibilityRole="button"
              accessibilityLabel={t(`nav.${x}`)}
              accessibilityState={{ selected: tab === x }}
            >
              <Text
                style={[s.segTxt, tab === x && s.segTxtOn]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.86}
              >
                {t(`navCourt.${x}`)}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        ))}
      </View>
    </View>
  );

  if (m.loadError)
    return (
      <View style={s.fill}>
        <ErrorBox text={t('week.error')} onRetry={m.reload} />
      </View>
    );
  if (!m.ready) {
    // Lecture locale finie et présentation à faire : l'écran suivant est la présentation, pas l'accueil.
    if (m.localReady && !m.onboarded)
      return (
        <View style={s.fill}>
          <SqueletteAccueilMenus variante="diapos" />
        </View>
      );
    // Sinon : forme de l'écran qui va s'ouvrir (en-tête réel, inactif, puis accueil de Ma semaine en gris).
    return (
      <View style={s.fill}>
        <View pointerEvents="none">{entete}</View>
        <SqueletteAccueilMenus label={t('week.composing')} />
      </View>
    );
  }
  if (!m.onboarded) return <Onboarding />;

  const top = stack[stack.length - 1];
  // Le calendrier reste monté sous une recette ouverte depuis lui : jour et mois choisis sont gardés au retour.
  const monthOpen = stack.some((x) => x.type === 'month');

  return (
    <View style={s.fill}>
      <View style={s.fill}>
        <View style={[s.fill, tab !== 'week' && s.hidden]}>
          <WeekScreen
            navigation={navigation}
            directe
            onOpenRecipe={openRecipe}
            onOpenShop={() => goShop()}
            onOpenShopRecipes={goShopRecipes}
            onOpenBatch={openBatch}
            onOpenExpress={openExpress}
            onOpenShared={sharedWeeks.length ? openShared : null}
            onOpenMonth={openMonth}
            onOpenSettings={() => push({ type: 'settings' })}
            onCook={openCook}
            recouvert={!!top || tab !== 'week'}
            entete={tab === 'week' ? entete : null}
            defilable={!rangement.tenu}
          />
        </View>
        {tab === 'discover' ? (
          <DiscoverScreen
            initialGroup={discoverGroup}
            onOpenRecipe={openRecipe}
            onOpenWeek={goWeek}
            onAddRecipe={openEdit}
            onOpenBatch={openBatch}
            onOpenFetes={openFetes}
            entete={entete}
            defilable={!rangement.tenu}
          />
        ) : null}
      </View>

      {monthOpen ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: T.bg },
            top.type !== 'month' && s.hidden,
          ]}
        >
          <MonthScreen onClose={pop} onOpenRecipe={openRecipe} onOpenWeek={goWeek} />
        </View>
      ) : null}

      {top && top.type !== 'month' ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: T.bg }]}>
          {top.type === 'recipe' ? (
            <RecipeScreen
              key={`${top.id}|${top.mealKey || ''}`}
              id={top.id}
              mealKey={top.mealKey}
              version={top.version}
              onVersionChoisie={(version) =>
                setStack((p) => [...p.slice(0, -1), { ...p[p.length - 1], version }])
              }
              onClose={top.origine ? () => fermerVersOrigine(top) : pop}
              onCook={openCook}
              onEdit={openEdit}
              onOpenRecipe={(rid) => openRecipe(rid)}
              navigation={navigation}
            />
          ) : null}
          {top.type === 'cook' ? (
            <CookMode
              id={top.id}
              persons={top.persons}
              pasAPas={top.pasAPas}
              mealKey={top.mealKey}
              onClose={pop}
            />
          ) : null}
          {top.type === 'batch' ? <BatchScreen onClose={pop} onOpenRecipe={openRecipe} /> : null}
          {top.type === 'fetes' ? (
            <FetesScreen
              key={top.fete || 'liste'}
              fete={top.fete}
              onOpenFete={openFetes}
              onOpenRecipe={openRecipe}
              onClose={pop}
            />
          ) : null}
          {top.type === 'express' ? (
            <ExpressScreen onClose={pop} onDone={goWeek} navigation={navigation} />
          ) : null}
          {top.type === 'recipeEdit' ? <RecipeEditScreen key={top.url ? `${top.url}-${top.at}` : 'edit'} id={top.id} urlInitiale={top.url} onClose={pop} /> : null}
          {top.type === 'settings' ? <SettingsScreen onClose={pop} /> : null}
          {top.type === 'sharedWeek' ? (
            <SharedWeekScreen weeks={sharedWeeks} onClose={pop} />
          ) : null}
          {top.type === 'receivedWeek' ? (
            <SemaineRecueScreen key={top.code} code={top.code} onClose={pop} onComposer={goWeek} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default function MenusScreen({ navigation, route }) {
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <AvecMenus>
        <Inner navigation={navigation} route={route} />
      </AvecMenus>
    </SafeAreaView>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: T.bg },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  // Barre d'onglets un peu plus large que le contenu (10 pt du bord au lieu de 20) : les libellés tiennent
  // à 375 pt dans les 13 langues avec 8 pt de chaque côté.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: MARGE_BARRE,
    paddingTop: 4,
  },
  seg: {
    flex: 1,
    flexDirection: 'row',
    height: TAILLES.champ,
    marginTop: 4,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.segment,
    padding: 3,
    overflow: 'hidden',
  },
  // Largeur selon le libellé.
  segPlace: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0 },
  segBtn: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.segmentInterieur,
    paddingHorizontal: 8,
    // Web : adjustsFontSizeToFit n'existe pas, le libellé serait coupé ; 4 pt de chaque côté à la place de 8.
    ...Platform.select({ web: { paddingHorizontal: 4 }, default: {} }),
  },
  segTenu: { backgroundColor: T.subtle },
  // Mêmes arrondis que la barre de Muscu ; actif plein vert fluo, texte encre.
  segOn: { backgroundColor: MARCHE.accent },
  segTxtOn: { color: '#14160A', fontWeight: '800' },
  segTxt: {
    ...TYPO.boutonPetit,
    color: T.muted,
    // Web : taille minimale que le natif atteint avec minimumFontScale (12 pt), libellé jamais tronqué.
    ...Platform.select({
      web: { fontSize: Math.round(TYPO.boutonPetit.fontSize * 0.86) },
      default: {},
    }),
  },
}));
