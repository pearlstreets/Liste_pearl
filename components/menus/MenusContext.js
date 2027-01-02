// Etat partagé de l'onglet Menus : profil, plan, favoris, notes, frigo, courses.
// Toute la logique vient de lib/menus ; ici on ne fait que charger, brancher et enregistrer.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { InteractionManager, DeviceEventEmitter, AppState } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  getRecipes,
  getRecipeIndex,
  preloadMenusData,
  chargerTitresMonde,
  titresMondeEnAttente,
  genHealthAsync,
  getCatalogStatus,
  getIngredients,
  getTexts,
  normalizeProfile,
  defaultProfile,
  generatePlan,
  swapMeal,
  setFree as planSetFree,
  lockMeal,
  lockedFromPlan,
  eligibleRecipes,
  catalogActive,
  eligibleCatalog,
  sampleMains,
  inSeason,
  buildShoppingList,
  estimateRecipeCost,
  loadProfile,
  saveProfile,
  loadPlan,
  savePlan,
  loadHistory,
  pushHistory,
  clearPlan,
  recomputeCooking,
  loadFavorites,
  toggleFavorite,
  loadNotes,
  setNote as storeNote,
  loadCooked,
  markCooked as storeCooked,
  loadFridge,
  saveFridge,
  loadMeta,
  setMeta,
  pendingLines,
  pendingBatchLines,
  envoyerSemaine,
  envoyerRecette,
  retirerInutiles,
  suiviSemaine,
  addToList,
  readMyLists,
  clearAllMenus,
  resetAllMenus,
  personsFor,
  mealsForProfile,
  loadMyRecipes,
  loadReminders,
  saveReminders,
  loadFamilyShare,
  saveFamilyShare,
  loadBatch,
  saveBatch,
  newSession,
  setStepDone,
  sessionLines,
  linkedMealKeys,
  batchLinkedMeals,
  setMealsPrepared,
  cleanReminders,
  defaultReminders,
  saveMyRecipe as storeMyRecipe,
  deleteMyRecipe,
  recipeFromDraft,
  buildNameIndex,
  withMyTexts,
  recipeWarnings,
  replaceMeals,
  MAX_MY_RECIPES,
} from '../../lib/menus';
import { prepareElig, okForSig, recipeConflicts, unsuitableMeals } from '../../lib/menus/pool';
import { isMondeId } from '../../lib/menus/catalog';
import { prefetchPlanSteps, forgetMondeFailures } from '../../lib/menus/mondePacks';

import { mondayISO, weekTarget, isPastWeek, toISO, depuisAujourdhui } from '../../lib/menus/weeks';
import { besoinsDuPlan, portionsAuPlan } from '../../lib/menus/envois';
import {
  sideCandidates,
  setMealSide as planSetSide,
  carrySides,
  planSideIds,
} from '../../lib/menus/sides';
import { setMealGuests as planSetGuests, carryGuests, slotIdeas } from '../../lib/menus/planner';
import { expressProfile, dropDraftMeal, draftMeals } from '../../lib/menus/express';
import { echangerRepas } from '../../lib/menus/ceSoir';
import { arr } from '../../lib/menus/util';
import { prefererFrigo, clesChezVous, datesAOublier, frigoAReconfirmer, testeurFrigo } from '../../lib/menus/dejaChezVous';
import { lireStock, cleanDetailStock } from '../../lib/menus/goutsModele';
import { lirePeremptions, definirPeremption } from './gouts/stockage';
import { indexAvecSubstitutions, planASubstitutions, recetteAvecSubstitutions } from '../../lib/menus/coursesFoyer';
import { choisirSubstitution } from '../../lib/menus/substitutions';
import { choisirQualite } from '../../lib/menus/qualites';
import { choisirFaitMaison } from '../../lib/menus/faitMaison';
import { ajusterRecettes } from '../../lib/menus/accueil';
import { isPantryKey } from '../../lib/menus/shopping';
import { recipeListLines } from '../../lib/menus/recipeList';
import { ingredientQueries } from '../../lib/menus/pearl';
import { cleanFamilyShare, defaultFamilyShare } from '../../lib/menus/sharedWeek';
import { noteMenusVisit, startMenusUsage, trackMenusUsage } from '../../services/menusUsage';
import { onMenusRemoteChange, lireMoiDuCompte } from '../../services/menusSync';
import {
  onMenusLocalWrite,
  noteSuiviModifie,
  empreinteSuivi,
  loadCarnets,
  updateCarnets,
  loadFridgeDetails,
  loadFridgeWeek,
  saveFridgeWeek,
  loadCoursesCochees,
  saveCoursesCochees,
  setFridgeDetail as storeFridgeDetail,
  loadSubstitutions,
  loadQualites,
  updateQualites as storeUpdateQualites,
  updateSubstitutions as storeUpdateSubstitutions,
  loadFaitMaison,
  updateFaitMaison as storeUpdateFaitMaison,
} from '../../lib/menus/storage';
import {
  chargerGouts,
  ecouterGouts,
  oublierGouts,
  lireGouts,
  definirContexteGouts,
  refuserRecette,
  annulerRefus,
  definirRecurrent as goutsDefinirRecurrent,
  effacerRecurrent as goutsEffacerRecurrent,
  recentsDepuisHistorique,
  raisonsRepas,
} from '../../lib/menus/gouts';
import {
  carnetsVides,
  cleanCarnets,
  creerCarnet,
  basculerRecette,
  supprimerCarnet,
} from '../../lib/menus/carnets';
import { noterRetraitsExclus } from '../../lib/menus/registreExclus';
import { creneauxApresFiches } from './compose/logique';
import { dateDe, dateDuRepas, ecouterSuivi, lireSuivi, repasMange } from '../../lib/menus/suivi';
import { clesARecomposer, joursEntre, marquerNonCuisines, reporterMarqueursPlan } from '../../lib/menus/reprise';
import {
  persistPhoto,
  deletePhotoFile,
  deleteAllPhotos,
  flushPendingPhotos,
} from '../../services/recipePhotos';

const Ctx = createContext(null);
export const useMenus = () => useContext(Ctx);
// Contexte lui-même : relayé par MenusPartage aux onglets Menus et Muscu (un seul fournisseur pour les deux).
export const MenusContexte = Ctx;
// Durée maximale d'attente du préchargement des recettes avant d'afficher les Menus (les textes se chargent à la demande).
const DATA_READY_MAX_MS = 1500;

/** Lance fn après les interactions, au plus tard après DATA_READY_MAX_MS : une animation sans fin ne bloque jamais le calcul. */
function apresInteractions(fn) {
  let fait = false;
  let garde = null;
  const lancer = () => {
    if (fait) return;
    fait = true;
    clearTimeout(garde);
    fn();
  };
  garde = setTimeout(lancer, DATA_READY_MAX_MS);
  InteractionManager.runAfterInteractions(lancer);
}

export { mondayISO };

/** Empreinte des paquets à envoyer (change dès qu'une quantité change). */
export const linesFingerprint = (lines) =>
  (Array.isArray(lines) ? lines : [])
    .map((l) => `${l.key}:${l.packs}`)
    .sort()
    .join('|');

const hasRecipes = (p) => !!p && Array.isArray(p.meals) && p.meals.some((m) => m && m.recipeId);

const MOTS_PROPRES = ['porc', 'viande', 'alcool'];
/**
 * Ce qui ne convient pas dans une recette (conflictOf ou warningOf), en une liste lisible : allergènes,
 * régimes non respectés, ingrédients écartés. t = useT().
 */
export function conflictList(w, t) {
  if (!w) return '';
  return [
    ...(w.allergens || []).map((a) =>
      t(MOTS_PROPRES.includes(a) ? `myRecipes.allergen.${a}` : `allergens.${a}`, {
        defaultValue: a,
      })
    ),
    ...(w.diets || []).map((d) => t(`tags.${d}`, { defaultValue: d })),
    ...(w.ingredients || []),
  ].join(', ');
}

export function MenusProvider({ children }) {
  const { i18n } = useTranslation();
  const lang = i18n && i18n.language;
  const [myRecipes, setMyRecipes] = useState([]);
  // titresMonde change quand les titres du monde arrivent après le premier affichage : les textes sont alors relus.
  const [titresMonde, setTitresMonde] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const baseTexts = useMemo(() => getTexts(lang), [lang, titresMonde]);
  const texts = useMemo(() => withMyTexts(baseTexts, myRecipes), [baseTexts, myRecipes]);
  const catalog = useMemo(() => getRecipes(), []);
  // Liste fermée (écrites à la main + personnelles) pour les écrans qui parcourent ; les recettes générées
  // se lisent par identifiant (recipeById) et par pages.
  const recipes = useMemo(() => [...catalog, ...myRecipes], [catalog, myRecipes]);
  const ingredients = useMemo(() => getIngredients(), []);
  // Facade de toutes les recettes (get, has, size) : écrites à la main, générées et personnelles.
  const recipeIndex = useMemo(() => getRecipeIndex({ extra: myRecipes }), [myRecipes]);
  const recipeById = recipeIndex;

  const [ready, setReady] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [catalogStatus, setCatalogStatus] = useState(getCatalogStatus());
  const [loadError, setLoadError] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [profile, setProfile] = useState(defaultProfile());
  const [plan, setPlan] = useState(null);
  const [history, setHistory] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [carnets, setCarnets] = useState(carnetsVides());
  const [notes, setNotes] = useState({});
  const [cooked, setCooked] = useState({});
  const [fridge, setFridgeState] = useState([]);
  // Quantités et dates des aliments du frigo { <clé>: { qty?, unit?, expires? } } (MENUS_FRIDGE_DETAILS).
  const [fridgeDetails, setFridgeDetailsState] = useState({});
  // Lundi de la dernière confirmation du frigo « Cette semaine » (MENUS_FRIDGE_SEMAINE).
  const [fridgeWeek, setFridgeWeek] = useState(null);
  // Ingrédients remplacés par recette (« Remplacer » de la fiche) : appliqués aux courses de la semaine.
  const [substitutions, setSubstitutions] = useState({});
  const [qualites, setQualites] = useState({});
  // Recettes telles que le foyer les cuisine : le menu automatique, les échanges et les idées choisissent d'après elles.
  const indexCuisine = useMemo(
    () => indexAvecSubstitutions(recipeIndex, substitutions),
    [recipeIndex, substitutions]
  );
  // « Je le fais » : { <clé d'ingrédient>: <recette maison> } (lib/menus/faitMaison.js), sur l'appareil.
  const [faitMaison, setFaitMaison] = useState({});
  // Goûts du foyer (lib/menus/gouts.js) : notes, refus, préférences, semaine type. Lus par le générateur.
  const [gouts, setGouts] = useState(() => lireGouts());
  const [busy, setBusy] = useState(false);
  const [genError, setGenError] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [removed, setRemoved] = useState([]);
  const [pantryOn, setPantryOn] = useState(false);
  const [reminders, setReminders] = useState(defaultReminders());
  const remindersRef = useRef(reminders);
  const [familyShare, setFamilyShare] = useState(defaultFamilyShare());
  const langRef = useRef(lang);
  langRef.current = lang;
  const [batch, setBatch] = useState(null);
  const batchRef = useRef(null);

  const planRef = useRef(null);
  const genBusy = useRef(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );
  const profileRef = useRef(profile);
  const fridgeRef = useRef(fridge);
  const fridgeDetailsRef = useRef(fridgeDetails);
  const goutsRef = useRef(gouts);
  const favoritesRef = useRef(favorites);
  const cookedRef = useRef(cooked);
  const historyRef = useRef(history);
  planRef.current = plan;
  profileRef.current = profile;
  fridgeRef.current = fridge;
  fridgeDetailsRef.current = fridgeDetails;
  // dernier refus posé par « Changer » (id du plat, refus d'avant) : annulable une fois
  const dernierRefusRef = useRef(null);
  goutsRef.current = gouts;
  favoritesRef.current = favorites;
  cookedRef.current = cooked;
  historyRef.current = history;

  // Goûts : chargés une fois, puis suivis (les écrans les modifient par lib/menus/gouts.js).
  useEffect(() => {
    const off = ecouterGouts((g) => {
      goutsRef.current = g;
      if (mounted.current) setGouts(g);
    });
    chargerGouts().catch(() => null);
    return off;
  }, []);

  // Fusion distante : une modification faite pendant la relecture la rend périmée, on recommence.
  const editSeq = useRef(0);
  const holdOnboarding = useRef(false); // présentation commencée : un retour du compte ne la coupe pas
  const noteEdit = () => {
    editSeq.current += 1;
  };

  const load = useCallback(async (opts = {}) => {
    const seq = editSeq.current;
    setLoadError(false);
    // goûts relus aussi (compte changé, retour d'arrière-plan) : jamais bloquant
    chargerGouts({ force: true }).catch(() => null);
    try {
      const [pr, pl, hi, fa, no, co, fr, me, my, rm, ba, fs, ca, fd, su, qu, fm, fw, cc] = await Promise.all([
        // Fiche « Moi » : sexe et âge encore vides préremplis depuis le compte.
        lireMoiDuCompte().then((compte) => loadProfile({ compte })),
        loadPlan(),
        loadHistory(),
        loadFavorites(),
        loadNotes(),
        loadCooked(),
        loadFridge(),
        loadMeta(),
        loadMyRecipes(),
        loadReminders(),
        loadBatch(),
        loadFamilyShare(),
        // lues avec le reste (un seul rendu), mais une lecture qui échoue ne bloque pas les autres
        loadCarnets().catch(() => null),
        loadFridgeDetails().catch(() => null),
        loadSubstitutions().catch(() => null),
        loadQualites().catch(() => null),
        loadFaitMaison().catch(() => null),
        loadFridgeWeek().catch(() => null),
        loadCoursesCochees().catch(() => null),
      ]);
      if (opts.remote && seq !== editSeq.current) return false;
      let plan0 = pl || null;
      let hist = hi;
      // Semaine terminée : archivée dans l'historique sans perte, puis retirée de l'écran.
      if (plan0 && isPastWeek(plan0.weekStart)) {
        if (await pushHistory(plan0)) {
          await clearPlan();
          hist = await loadHistory();
          plan0 = null;
          // Semaine préparée à l'avance pour ce lundi (gardée dans l'historique) : reprise.
          const lundi = mondayISO();
          let prete = null;
          for (const h of arr(hist)) if (h && h.weekStart === lundi && hasRecipes(h)) prete = h;
          if (prete) {
            const next = { ...prete, meals: recomputeCooking(mealsForProfile(prete.meals, pr)) };
            delete next.savedAt;
            if (await savePlan(next)) plan0 = next;
          }
        }
      } else if (plan0 && Array.isArray(plan0.meals)) {
        // Portions du foyer actuel (mode, personnes) : Courses, budget et cartes suivent le profil enregistré.
        plan0 = { ...plan0, meals: recomputeCooking(mealsForProfile(plan0.meals, pr)) };
      }
      setProfile(normalizeProfile(pr));
      setPlan(plan0);
      setHistory(Array.isArray(hist) ? hist : []);
      setFavorites(Array.isArray(fa) ? fa : []);
      if (ca) setCarnets(cleanCarnets(ca));
      setNotes(no || {});
      setCooked(co || {});
      setFridgeState(Array.isArray(fr) ? fr : []);
      if (fd) setFridgeDetailsState(fd);
      setFridgeWeek(fw || null);
      if (su && typeof su === 'object') setSubstitutions(su);
      if (qu && typeof qu === 'object') setQualites(qu);
      if (fm && typeof fm === 'object') setFaitMaison(fm);
      // « Vous avez déjà ? » : autre semaine que celle en mémoire (ou première lecture), ses réponses gardées
      // ou rien. Même semaine : l'écran fait foi (une réponse en cours d'écriture n'est pas défaite).
      const semaine = plan0 ? plan0.weekStart : null;
      if (!planRef.current || planRef.current.weekStart !== semaine) {
        const gardees = cc && cc.weekStart === semaine ? cc : null;
        setRemoved(gardees ? gardees.removed : []);
        setPantryOn(!!gardees && gardees.pantryOn);
      }
      setMyRecipes(Array.isArray(my) ? my : []);
      remindersRef.current = cleanReminders(rm);
      setReminders(remindersRef.current);
      setFamilyShare(cleanFamilyShare(fs));
      batchRef.current = ba || null;
      setBatch(batchRef.current);
      if (!holdOnboarding.current) setOnboarded(!!(me && me.onboarded) || !!pl);
    } catch {
      setLoadError(true);
    }
    setReady(true);
    return true;
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // Données des recettes (catalogue généré, titres de la langue) : préparées en tranches courtes une fois les
  // interactions finies. Jamais bloquant : sans elles, les textes se chargent à la demande, et un échec
  // laisse seules les recettes écrites à la main (catalogStatus 'degraded').
  // Ordre : plan et profil d'abord (lecture locale, `ready`), catalogue ensuite ; le squelette couvre l'attente.
  useEffect(() => {
    if (!ready) return undefined;
    let off = false;
    const task = InteractionManager.runAfterInteractions(() => {
      preloadMenusData(lang)
        .then((r) => {
          if (off || !mounted.current) return;
          setCatalogStatus(r.status);
          setDataReady(true);
          // repères santé du catalogue préparés en tranches, pour que la première semaine ne les construise pas d'un bloc
          return genHealthAsync(undefined, {
            yieldFn: () => new Promise((res) => setTimeout(res, 0)),
            cancelled: () => off,
          }).catch(() => null);
        })
        .catch(() => {
          if (off || !mounted.current) return;
          setCatalogStatus('degraded');
          setDataReady(true);
        });
    });
    // Garde-fou : une interaction jamais terminee ne doit pas laisser le squelette sans fin.
    const guard = setTimeout(() => {
      if (!off && mounted.current) setDataReady(true);
    }, DATA_READY_MAX_MS);
    return () => {
      off = true;
      clearTimeout(guard);
      if (task && typeof task.cancel === 'function') task.cancel();
    };
  }, [lang, ready]);

  // Titres du monde pas encore arrivés (premier lancement, réseau lent ou absent) : chargés ici, puis les écrans
  // passent de l'anglais à la langue. Quelques nouveaux essais, et un à chaque retour dans l'app.
  useEffect(() => {
    if (!dataReady || !titresMondeEnAttente(lang)) return undefined;
    let off = false;
    let fini = false;
    let enCours = false;
    let timer = null;
    const delais = [5000, 35000, 60000];
    let rang = 0; // seuls les essais programmés avancent dans la liste, pas les retours dans l'app
    const essayer = async () => {
      if (off || fini || enCours) return;
      enCours = true;
      clearTimeout(timer);
      const ok = await chargerTitresMonde(lang);
      enCours = false;
      if (off) return;
      if (ok) {
        fini = true;
        setTitresMonde((n) => n + 1);
      } else if (rang < delais.length)
        timer = setTimeout(() => {
          rang += 1;
          reessayer();
        }, delais[rang]);
    };
    const reessayer = () => {
      forgetMondeFailures(); // sinon l'échec récent empêcherait toute requête pendant 30 s
      essayer();
    };
    essayer();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && !fini) reessayer();
    });
    return () => {
      off = true;
      clearTimeout(timer);
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [dataReady, lang]);

  // Mesure d'usage anonyme : jamais bloquante, désactivable dans les réglages.
  useEffect(() => {
    if (!ready || !onboarded) return;
    startMenusUsage(AppState);
    noteMenusVisit(langRef.current);
  }, [ready, onboarded]);

  // Photos restées sur le téléphone (hors ligne à l'enregistrement) : reprise à l'ouverture et au
  // retour dans l'application.
  const flushPhotos = useCallback(async () => {
    const list = await flushPendingPhotos();
    if (list && mounted.current) setMyRecipes(list);
  }, []);
  useEffect(() => {
    if (!ready) return undefined;
    flushPhotos();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') flushPhotos();
    });
    return () => sub.remove();
  }, [ready, flushPhotos]);

  // Portions du plan courant (persons, cookPersons) recalculées pour ce profil ; écrit seulement si elles changent.
  const recalculerPortions = useCallback(async (prof) => {
    const cur = planRef.current;
    if (!cur || !Array.isArray(cur.meals)) return;
    const meals = recomputeCooking(mealsForProfile(cur.meals, prof));
    const changed = meals.some(
      (m, i) =>
        m &&
        cur.meals[i] &&
        (m.persons !== cur.meals[i].persons || m.cookPersons !== cur.meals[i].cookPersons)
    );
    if (!changed) return;
    const next = { ...cur, meals };
    planRef.current = next;
    setPlan(next);
    await savePlan(next);
  }, []);

  // Fiche Muscu ou programme modifiés (pesée, objectif, jours d'entraînement) : la fiche « Moi » et les
  // besoins sportifs du profil sont relus, et les portions du plan courant suivent. Les écritures des menus
  // eux-mêmes (source 'profile') sont ignorées : le profil en mémoire est déjà à jour.
  useEffect(() => {
    let seq = 0;
    const off = onMenusLocalWrite((names, info) => {
      if (info && info.source === 'profile') return;
      // Fiche d'une autre personne suivie (MENUS_PERSONNES, source 'personneMuscu') : ses besoins aussi.
      const autre = names.includes('personnes') && info && info.source === 'personneMuscu';
      if (!names.includes('muscu') && !names.includes('muscuProgram') && !autre) return;
      const mien = ++seq;
      const edit = editSeq.current;
      loadProfile()
        .then((pr) => {
          if (!mounted.current || mien !== seq || edit !== editSeq.current) return;
          profileRef.current = normalizeProfile(pr);
          setProfile(profileRef.current);
          // composition en cours : portions revues une fois le nouveau plan posé
          const revoir = () => {
            if (!mounted.current || mien !== seq) return undefined;
            if (genBusy.current) {
              setTimeout(revoir, 300);
              return undefined;
            }
            noteEdit();
            return recalculerPortions(profileRef.current);
          };
          return revoir();
        })
        .catch(() => {});
    });
    return off;
  }, []);

  // Suivi (journées, mesures) : écrit par son propre module, il part sur le compte dès qu'il change ;
  // reçu d'un autre appareil, il est relu pour les écrans de suivi.
  useEffect(() => {
    let vu = null;
    const off = ecouterSuivi((v) => {
      try {
        const sig = empreinteSuivi(v);
        if (sig !== vu) noteSuiviModifie();
        vu = sig;
      } catch {}
    });
    const offRemote = onMenusRemoteChange(({ keys }) => {
      if (keys.includes('suivi')) lireSuivi().catch(() => {});
    });
    return () => {
      off();
      offRemote();
    };
  }, []);

  // Données du compte fusionnées : on relit le stockage, sans écraser ce qui vient d'être saisi.
  useEffect(() => {
    let timer = null;
    const reload = async (dejaFait) => {
      if (!mounted.current) return;
      const fait = await load({ remote: true });
      if (!fait) timer = setTimeout(() => reload(dejaFait), 250);
      else if (dejaFait && !holdOnboarding.current && mounted.current) {
        await setMeta({ onboarded: true });
        setOnboarded(true);
      }
    };
    const off = onMenusRemoteChange(({ filled }) => {
      if (timer) clearTimeout(timer);
      reload(filled.includes('profile') || filled.includes('plan'));
      // Connexion en cours d'usage : les photos en attente partent sans attendre un retour.
      flushPhotos();
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [load, flushPhotos]);

  const planProfile = useCallback(
    // frigo : les plats qui utilisent ce qui est déjà là passent devant (planner.js, fridgeScore)
    // Menu express confirmé : ses créneaux et sa demande restent ceux de la semaine (échanges, recomposition),
    // sauf nouvelle semaine ou composition à neuf.
    (opts) => {
      const cur = planRef.current;
      const o = opts || {};
      // Goûts du foyer pour le générateur : notes, refus, favoris, plats cuisinés, semaines passées.
      let recents = {};
      try {
        recents = recentsDepuisHistorique(
          historyRef.current,
          o.weekStart || (cur && cur.weekStart) || null
        );
      } catch {
        recents = {};
      }
      const base = {
        ...profileRef.current,
        month: new Date().getMonth(),
        fridge: fridgeRef.current,
        fridgeDetails: fridgeDetailsRef.current,
        perso: {
          gouts: goutsRef.current,
          favorites: favoritesRef.current,
          cooked: cookedRef.current,
          recents,
          now: Date.now(),
        },
      };
      if (o.base || o.fresh || !cur || !cur.express) return base;
      if (o.weekStart && o.weekStart !== cur.weekStart) return base;
      return expressProfile(base, cur.express.req);
    },
    []
  );

  const persist = useCallback(async (input) => {
    if (!input || input === planRef.current) return;
    const prev = planRef.current;
    // le planificateur ne connaît ni `express`, ni `repriseDu`, ni `nonCuisines` : gardés d'un plan à
    // l'autre de la même semaine (lib/menus/reprise.js)
    const next = marquerNonCuisines(prev, reporterMarqueursPlan(prev, input));
    noteEdit();
    planRef.current = next;
    setPlan(next);
    await savePlan(next);
  }, []);

  // Demande de composition arrivée pendant une autre : la dernière seulement est gardée, lancée à la fin.
  const genNext = useRef(null);
  const generateRef = useRef(null);

  /** Compose (ou recompose) la semaine. Les repas verrouillés sont gardés. Calcul différé après les interactions. */
  const generate = useCallback(
    (opts = {}) =>
      new Promise((resolve) => {
        if (genBusy.current) {
          // demande précédente en attente remplacée : elle rend null, la nouvelle partira à la fin
          if (genNext.current) genNext.current.resolve(null);
          genNext.current = { opts, resolve };
          return undefined;
        }
        genBusy.current = true;
        setBusy(true);
        setGenError(false);
        apresInteractions(() => {
          setTimeout(async () => {
            try {
              const cur = planRef.current;
              const weekStart =
                opts.weekStart ||
                (cur && cur.weekStart && !opts.fresh ? cur.weekStart : weekTarget().start);
              // Changement de semaine : l'ancien plan est gardé dans l'historique.
              if (cur && cur.weekStart && cur.weekStart !== weekStart) {
                // Plan en cours jamais remplacé s'il n'a pas pu être gardé dans l'historique.
                if (await pushHistory(cur)) {
                  // relu tout de suite : la semaine finie compte dans les plats récents de la suivante
                  const h = await loadHistory();
                  historyRef.current = Array.isArray(h) ? h : historyRef.current;
                  setHistory(h);
                } else if (hasRecipes(cur)) throw new Error('historique');
              }
              // Semaine type (gouts.semaine) : convives et repas gardés de chaque semaine, posés sur une
              // nouvelle semaine (la même semaine garde les siens).
              const sem = (goutsRef.current && goutsRef.current.semaine) || {};
              const nouvelle = !cur || cur.weekStart !== weekStart;
              const recLocks =
                nouvelle && !opts.locked && sem.verrous && Object.keys(sem.verrous).length
                  ? sem.verrous
                  : undefined;
              const recGuests =
                nouvelle && sem.convives && Object.keys(sem.convives).length
                  ? sem.convives
                  : undefined;
              const locked =
                opts.locked ||
                (!opts.fresh && cur && cur.weekStart === weekStart
                  ? lockedFromPlan(cur)
                  : recLocks);
              const brut = generatePlan({
                recipes: indexCuisine,
                ingredients,
                profile: planProfile({ fresh: opts.fresh, base: opts.garder, weekStart }),
                seed: opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9),
                locked,
                weekStart,
                eaters: cur && cur.weekStart === weekStart ? cur : recGuests,
              });
              // Repas gardés pour cette fois (repas de la journée changés) : chacun reprend son vrai cadenas.
              const cadenas =
                opts.garder && cur && Array.isArray(cur.meals)
                  ? new Set(cur.meals.filter((x) => x && x.locked).map((x) => x.key))
                  : null;
              const gen =
                cadenas && brut && Array.isArray(brut.meals)
                  ? {
                      ...brut,
                      meals: brut.meals.map((x) =>
                        x && x.locked && !cadenas.has(x.key) ? { ...x, locked: false } : x
                      ),
                    }
                  : brut;
              // accompagnements gardés sur les repas qui restent les mêmes (même semaine)
              const same = cur && cur.weekStart === weekStart;
              const carried = same
                ? carryGuests(
                    cur,
                    carrySides(cur, gen),
                    planProfile({ fresh: opts.fresh, base: opts.garder, weekStart })
                  )
                : gen;
              // Accueil : nombre de recettes choisi (mêmes gestes que le stepper « N recettes »).
              const compte =
                typeof opts.count === 'number'
                  ? ajusterRecettes(carried, opts.count, (p, mealKey, free) =>
                      planSetFree({
                        plan: p,
                        mealKey,
                        free,
                        recipes: indexCuisine,
                        ingredients,
                        profile: planProfile({ fresh: opts.fresh, base: opts.garder, weekStart }),
                      })
                    )
                  : carried;
              // (repas de la journée changés : la semaine suit les réglages, elle n'est plus celle de la phrase)
              // menu express : gardé quand la même semaine est recomposée sans repartir de zéro
              const avecExpress =
                same && !opts.fresh && !opts.garder && cur.express ? { ...compte, express: cur.express } : compte;
              // reprise après une absence : les jours d'avant restent hors de l'anneau si la semaine est recomposée
              const compose =
                same && cur.repriseDu && !avecExpress.repriseDu
                  ? { ...avecExpress, repriseDu: cur.repriseDu }
                  : avecExpress;
              const next = marquerNonCuisines(cur, compose);
              // Calcul en échec (plan invalide, erreur interne) ou plan vide alors que le menu actuel a des
              // recettes : rien n'est enregistré, le menu existant est gardé et le message d'erreur s'affiche.
              const echec =
                !gen ||
                !Array.isArray(gen.meals) ||
                !next ||
                !Array.isArray(next.meals) ||
                (Array.isArray(gen.warnings) && gen.warnings.some((w) => w && w.code === 'error'));
              if (echec || (hasRecipes(cur) && !hasRecipes(next))) throw new Error('plan');
              noteEdit();
              await savePlan(next);
              planRef.current = next;
              setPlan(next);
              setRemoved([]);
              setDirty(false);
              trackMenusUsage('plan_genere', langRef.current);
              resolve(next);
            } catch {
              setGenError(true);
              resolve(null);
            } finally {
              genBusy.current = false;
              const suite = genNext.current;
              genNext.current = null;
              if (suite && mounted.current && generateRef.current)
                generateRef.current(suite.opts).then(suite.resolve);
              else {
                if (suite) suite.resolve(null);
                if (mounted.current) setBusy(false);
              }
            }
          }, 40);
        });
      }),
    [indexCuisine, ingredients, planProfile]
  );
  generateRef.current = generate;

  /** Rétablit exactement un plan précédent de la même semaine (« Annuler » après une recomposition). */
  const restorePlan = useCallback(
    async (prev) => {
      const cur = planRef.current;
      if (!prev || !Array.isArray(prev.meals) || genBusy.current) return false;
      if (cur && cur.weekStart !== prev.weekStart) return false;
      await persist(prev);
      setDirty(true);
      return true;
    },
    [persist]
  );

  const finishOnboarding = useCallback(
    async (patch, opts) => {
      noteEdit();
      if (patch) {
        const saved = await saveProfile(patch);
        setProfile(normalizeProfile(saved));
        profileRef.current = normalizeProfile(saved);
      }
      await setMeta({ onboarded: true });
      setOnboarded(true);
      if (!opts || opts.generate !== false) generate({ fresh: true });
    },
    [generate]
  );

  const startOnboarding = useCallback(() => {
    holdOnboarding.current = true;
  }, []);

  const creneauxEteints = useRef(new Set()); // créneaux éteints par un repas retiré : remis s'il revient
  const updateProfile = useCallback(async (patch0) => {
    noteEdit();
    // Exclusion retirée volontairement : notée (date) pour qu'un autre appareil ne la ramène pas (sync.js).
    const patch =
      patch0 && Array.isArray(patch0.excludedIngredients)
        ? {
            ...patch0,
            excludedRemoved: noterRetraitsExclus(
              profileRef.current.excludedIngredients,
              patch0.excludedIngredients,
              profileRef.current.excludedRemoved
            ),
          }
        : { ...patch0 };
    // Repas pris changés sur une fiche : les créneaux suivent (sauf quand l'écran les donne lui-même).
    if ((patch.members || patch.mode) && !patch.slots) {
      const r = creneauxApresFiches(
        profileRef.current,
        normalizeProfile({ ...profileRef.current, ...patch }),
        creneauxEteints.current
      );
      if (r) {
        patch.slots = r.slots;
        creneauxEteints.current = r.eteints;
      }
    }
    const merged = normalizeProfile({ ...profileRef.current, ...patch });
    profileRef.current = merged;
    setProfile(merged);
    const saved = await saveProfile(patch);
    // un changement plus récent pendant l'écriture garde la main (sinon le chiffre revient en arrière)
    if (saved && profileRef.current === merged) {
      profileRef.current = normalizeProfile(saved);
      setProfile(profileRef.current);
    }
    // Mode (simple, personnalisé) ou foyer changé : portions du plan recalculées, convives choisis gardés sur
    // chaque repas (repris au retour en personnalisé). Courses, budget et cartes suivent le foyer actuel.
    await recalculerPortions(profileRef.current);
    if (planRef.current) setDirty(true);
  }, []);

  /** Réglage d'un rappel ('plan', 'shop' ou 'prep') : la reprogrammation suit l'écriture. */
  const updateReminders = useCallback(async (key, patch) => {
    noteEdit();
    const cur = remindersRef.current;
    const next = cleanReminders({ ...cur, [key]: { ...cur[key], ...patch } });
    remindersRef.current = next;
    setReminders(next);
    await saveReminders(next);
  }, []);

  /** Partage de ma semaine : suit l'écriture, donc la synchronisation. */
  const updateFamilyShare = useCallback(async (enabled) => {
    noteEdit();
    const next = cleanFamilyShare({ enabled });
    setFamilyShare(next);
    await saveFamilyShare(next);
  }, []);

  // Recettes telles qu'elles seront cuisinées (ingrédients remplacés) : l'alerte suit le remplaçant.

  const swap = useCallback(
    async (mealKey, recipeId, opts = {}) => {
      const cur = planRef.current;
      if (!cur) return;
      // Plat remplacé par « Changer » : refus doux dans ce créneau (il ne revient pas à la prochaine
      // composition ; la pénalité s'efface en quelques semaines). Une recette posée à la main depuis sa fiche
      // (manual) n'est pas un refus du plat d'avant. Jamais bloquant.
      // Échange de pure organisation : opts.refus === false. Le refus posé est gardé pour « Annuler »
      // (annulerMiseDeCote) ; swap rend { misDeCote: id du plat remplacé | null }.
      let misDeCote = null;
      try {
        const old = cur.meals.find((x) => x && x.key === mealKey);
        const refus = opts.refus !== undefined ? opts.refus !== false : !opts.manual;
        if (old && old.recipeId && !old.free && old.recipeId !== recipeId && refus) {
          const g0 = lireGouts();
          const avant = g0 && g0.refus && g0.refus[old.recipeId] ? g0.refus[old.recipeId] : null;
          dernierRefusRef.current = { id: old.recipeId, avant };
          misDeCote = old.recipeId;
          refuserRecette(old.recipeId, { slot: old.slot }).catch(() => null);
        }
      } catch {
        /* rien à retenir */
      }
      const next = swapMeal({
        plan: cur,
        mealKey,
        recipeId,
        manual: !!opts.manual,
        recipes: indexCuisine,
        ingredients,
        profile: planProfile(),
        seed: Math.floor(Math.random() * 1e9),
        // recette personnelle confirmée pour ces restrictions : pas signalée tant qu'elles ne changent pas
        ...(opts.manual
          ? { okFor: okForSig(profileRef.current, indexCuisine.get(recipeId), ingredients) }
          : {}),
      });
      await persist(carryGuests(cur, carrySides(cur, next), planProfile()));
      return { misDeCote };
    },
    [indexCuisine, ingredients, planProfile, persist]
  );

  /** « Annuler » après un « Changer » : le plat remplacé retrouve son état d'avant (aucun refus de plus). */
  const annulerMiseDeCote = useCallback((id = null) => {
    const d = dernierRefusRef.current;
    if (!d || (id && id !== d.id)) return Promise.resolve(false);
    dernierRefusRef.current = null;
    return annulerRefus(d.id, d.avant)
      .then(() => true)
      .catch(() => false);
  }, []);

  /**
   * Repas de la semaine qui ne conviennent plus aux allergies, régimes ou exclusions du profil
   * (profil modifié après la composition) : [{ key, recipeId, reason }].
   */
  // Après le préchargement seulement : avant, lire une recette générée construit le catalogue d'un bloc
  // (écran figé au premier affichage). Recalculé dès que dataReady passe à vrai.
  const unsuitable = useMemo(
    () =>
      plan && dataReady
        ? unsuitableMeals(plan, { recipes: indexCuisine, ingredients, profile, texts })
        : [],
    [plan, dataReady, indexCuisine, ingredients, profile, texts]
  );

  // Recettes du monde du plan : etapes de la langue prechargees en tache de fond (CDN puis cache disque), pour
  // qu'elles s'affichent ensuite sans reseau. Un echec est sans effet : l'ecran de la recette propose de reessayer.
  const mondePlanKey = useMemo(
    () =>
      plan && Array.isArray(plan.meals)
        ? plan.meals
            .map((x) => x && x.recipeId)
            .filter(isMondeId)
            .join(',')
        : '',
    [plan]
  );
  useEffect(() => {
    if (!dataReady || !mondePlanKey) return;
    prefetchPlanSteps(mondePlanKey.split(','), lang).catch(() => null);
  }, [dataReady, mondePlanKey, lang]);

  // Recettes du monde mises en favori : leurs étapes aussi préchargées en tâche de fond (après les interactions),
  // pour qu'elles s'ouvrent hors ligne. Même mécanisme que celles du plan ; un échec est sans effet.
  const mondeFavKey = useMemo(() => favorites.filter(isMondeId).sort().join(','), [favorites]);
  useEffect(() => {
    if (!dataReady || !mondeFavKey) return undefined;
    let off = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (!off) prefetchPlanSteps(mondeFavKey.split(','), lang).catch(() => null);
    });
    return () => {
      off = true;
      if (task && task.cancel) task.cancel();
    };
  }, [dataReady, mondeFavKey, lang]);

  /** Remplace seulement les repas qui ne conviennent plus ; les autres repas restent. */
  const replaceUnsuitable = useCallback(async () => {
    const cur = planRef.current;
    if (!cur) return 0;
    const bad = unsuitableMeals(cur, {
      recipes: indexCuisine,
      ingredients,
      profile: profileRef.current,
      texts,
    });
    if (bad.length === 0) return 0;
    const next = replaceMeals({
      plan: cur,
      keys: bad.map((b) => b.key),
      recipes: indexCuisine,
      ingredients,
      profile: planProfile(),
      seed: Math.floor(Math.random() * 1e9),
    });
    await persist(carryGuests(cur, carrySides(cur, next), planProfile()));
    return bad.length;
  }, [indexCuisine, ingredients, texts, planProfile, persist]);

  /**
   * Reprise après une absence (« Reprendre à partir d'aujourd'hui ») : seuls les jours qui restent sont
   * recomposés (repas d'aujourd'hui et après, ni gardés, ni libres, ni déjà cochés), avec les mêmes goûts,
   * budget et recettes aimées (replaceMeals). Sans plan de la semaine : composition neuve. plan.repriseDu :
   * les jours d'avant non cochés ne comptent pas comme ratés (lib/menus/menusElan.js). Rend le nombre de
   * repas recomposés (null en cas d'échec).
   */
  const reprendreAujourdhui = useCallback(
    async (opts = {}) => {
      const today = dateDe();
      const cur = planRef.current;
      const ecart = cur ? joursEntre(cur.weekStart, today) : null;
      if (!cur || ecart === null || ecart > 6) {
        const next = await generate({ fresh: true, ...opts });
        if (!next) return null;
        await persist({ ...next, repriseDu: today });
        return next.meals.filter((x) => x && x.recipeId).length;
      }
      let suivi = null;
      try {
        suivi = await lireSuivi();
      } catch {
        suivi = null;
      }
      const keys = clesARecomposer(
        cur,
        today,
        (meal) =>
          !!suivi &&
          repasMange(suivi, dateDuRepas(cur.weekStart, meal.day), `menu:${meal.key}`, meal.recipeId)
      );
      let next = cur;
      if (keys.length) {
        const rep = replaceMeals({
          plan: cur,
          keys,
          recipes: indexCuisine,
          ingredients,
          profile: planProfile(),
          seed: Math.floor(Math.random() * 1e9),
        });
        next = carryGuests(cur, carrySides(cur, rep), planProfile());
      }
      await persist({ ...next, ...(cur.express ? { express: cur.express } : {}), repriseDu: today });
      return keys.length;
    },
    [generate, persist, indexCuisine, ingredients, planProfile]
  );

  /**
   * Garde (ou libère) un repas. opts.recurrent : true = aussi chaque semaine (semaine type), false = plus
   * chaque semaine ; sans option, une semaine type déjà posée pour ce moment suit le changement.
   */
  const toggleLock = useCallback(
    async (mealKey, opts = {}) => {
      const cur = planRef.current;
      if (!cur) return;
      const m = cur.meals.find((x) => x.key === mealKey);
      const want = !(m && m.locked);
      await persist(lockMeal(cur, mealKey, want));
      try {
        const sem = (goutsRef.current && goutsRef.current.semaine) || {};
        const deja = !!(sem.verrous && sem.verrous[mealKey]);
        const o = opts || {};
        if (o.recurrent === false || (!want && deja && o.recurrent !== true))
          await goutsDefinirRecurrent(mealKey, { verrou: null });
        else if (want && m && (o.recurrent === true || deja))
          await goutsDefinirRecurrent(mealKey, {
            verrou: m.free
              ? { free: true }
              : {
                  recipeId: m.recipeId,
                  ...(m.manual ? { manual: true, okFor: m.okFor } : {}),
                },
          });
      } catch {
        /* semaine type inchangée */
      }
    },
    [persist]
  );

  const setFree = useCallback(
    async (mealKey, free) => {
      const cur = planRef.current;
      if (!cur) return;
      const next = planSetFree({
        plan: cur,
        mealKey,
        free,
        recipes: indexCuisine,
        ingredients,
        profile: planProfile(),
      });
      await persist(carryGuests(cur, carrySides(cur, next), planProfile()));
    },
    [indexCuisine, ingredients, planProfile, persist]
  );

  /** Qui mange ce repas : ids de personnes (profile.members) ou, sans personnes, un nombre. Persisté et synchronisé. */
  // opts.recurrent : true = aussi chaque semaine (« mardi soir : 4 personnes »), false = plus chaque semaine ;
  // sans option, une semaine type déjà posée pour ce moment suit le changement.
  const setGuests = useCallback(
    async (mealKey, guests, opts = {}) => {
      const cur = planRef.current;
      if (!cur) return;
      const g = guests || {};
      const next = planSetGuests({
        plan: cur,
        profile: planProfile(),
        mealKey,
        eaters: g.eaters,
        heads: g.heads,
        recipes: indexCuisine,
        ingredients,
      });
      await persist(next);
      try {
        const o = opts || {};
        const sem = (goutsRef.current && goutsRef.current.semaine) || {};
        const deja = !!(sem.convives && sem.convives[mealKey]);
        if (o.recurrent === false) await goutsDefinirRecurrent(mealKey, { convives: null });
        else if (o.recurrent === true || deja) {
          const m =
            next && Array.isArray(next.meals)
              ? next.meals.find((x) => x && x.key === mealKey)
              : null;
          const spec =
            m && Array.isArray(m.eaters)
              ? { eaters: m.eaters }
              : m && m.heads
                ? { heads: m.heads }
                : null; // tout le foyer : rien à garder
          await goutsDefinirRecurrent(mealKey, { convives: spec });
        }
      } catch {
        /* semaine type inchangée */
      }
    },
    [planProfile, persist, indexCuisine, ingredients]
  );

  /** Semaine type : pose ou efface (null) les convives et/ou le repas gardé d'un moment (« 1-soir »). */
  const definirRecurrent = useCallback(
    (key, patch) => goutsDefinirRecurrent(key, patch || {}).catch(() => null),
    []
  );
  /** Efface la semaine type d'un moment, ou toute (key absente). type : 'convives' | 'verrous' | null. */
  const effacerRecurrent = useCallback(
    (key = null, type = null) => goutsEffacerRecurrent(key, type).catch(() => null),
    []
  );

  /** « Ce soir » : échange les plats de deux repas de la semaine (lib/menus/ceSoir.js). Persisté et synchronisé. */
  const exchangeMeals = useCallback(
    async (keyA, keyB) => {
      const cur = planRef.current;
      if (!cur) return false;
      const next = echangerRepas(cur, keyA, keyB);
      if (next === cur) return false;
      await persist(next);
      return true;
    },
    [persist]
  );

  /** Accompagnement d'un repas de la semaine : pose (identifiant) ou retire (null). Persisté et synchronisé. */
  const setMealSide = useCallback(
    async (mealKey, sideId) => {
      const cur = planRef.current;
      if (!cur) return;
      await persist(planSetSide(cur, mealKey, sideId));
    },
    [persist]
  );

  /**
   * Accompagnements de légumes proposés pour un plat (2 ou 3), compatibles avec le profil, de saison d'abord.
   * Ceux déjà choisis ailleurs dans la semaine passent après. Rien avant le préchargement.
   */
  const sidesFor = useCallback(
    (recipe, n = 3) => {
      if (!dataReady || !recipe) return [];
      const used = planSideIds(planRef.current);
      const prof = planProfile();
      let out = sideCandidates(indexCuisine, ingredients, prof, {
        forId: recipe.id,
        exclude: used,
        n,
      });
      if (out.length < 2)
        out = sideCandidates(indexCuisine, ingredients, prof, { forId: recipe.id, n });
      return out;
    },
    [dataReady, indexCuisine, ingredients, planProfile]
  );

  /**
   * 3 idées pour un repas : recettes admises par le foyer, hors celles déjà au menu. Avec le repas (mealKey) :
   * mêmes règles que la génération pour ce créneau, vu le reste de la semaine (slotIdeas).
   */
  const suggest = useCallback(
    (n = 3, mealKey) => {
      const cur = planRef.current;
      const prof = planProfile();
      if (
        mealKey &&
        cur &&
        Array.isArray(cur.meals) &&
        cur.meals.some((m) => m && m.key === mealKey)
      ) {
        const ideas = slotIdeas({
          plan: cur,
          mealKey,
          recipes: indexCuisine,
          ingredients,
          profile: prof,
          n,
        });
        // aucune idée (erreur, données anciennes) : tirage libre ci-dessous plutôt qu'une liste vide
        if (ideas.length) return ideas;
      }
      const used = new Set(((cur && cur.meals) || []).map((m) => m.recipeId).filter(Boolean));
      // Catalogue généré : tirage par réservoir sur les colonnes, aucune copie du catalogue.
      if (catalogActive(indexCuisine))
        return prefererFrigo(
          sampleMains(eligibleCatalog(indexCuisine, ingredients, prof), {
            // tirage plus large avec un frigo : ceux qui l'utilisent passent devant
            n: arr(fridgeRef.current).length ? n * 4 : n,
            exclude: used,
            month: prof.month,
          }),
          fridgeRef.current,
          n
        );
      const { mains } = eligibleRecipes({ recipes: indexCuisine, ingredients, profile: prof });
      let pool = mains.filter((r) => !used.has(r.id));
      const seasonal = pool.filter((r) => inSeason(r, prof.month));
      if (seasonal.length >= n) pool = seasonal;
      const a = pool.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return prefererFrigo(a, fridgeRef.current, n);
    },
    [indexCuisine, ingredients, planProfile]
  );

  const refaire = useCallback(
    async (old) => {
      if (!old || !Array.isArray(old.meals)) return null;
      const locked = lockedFromPlan({ meals: old.meals.map((m) => ({ ...m, locked: true })) });
      // le plan en cours est gardé dans l'historique avant d'être remplacé (même semaine comprise)
      const cur = planRef.current;
      if (cur && cur.weekStart && hasRecipes(cur) && (await pushHistory(cur))) {
        setHistory(await loadHistory());
      }
      return generate({ locked, fresh: true });
    },
    [generate]
  );

  /**
   * Calendrier : reprend une semaine gardée dans l'historique comme semaine en cours. Le plan en cours reste
   * dans l'historique (rien n'est perdu) ; sans entrée pour cette semaine ou si la sauvegarde échoue, rien ne change.
   */
  const openWeek = useCallback(async (weekStart) => {
    if (genBusy.current || typeof weekStart !== 'string') return null;
    const cur = planRef.current;
    if (cur && cur.weekStart === weekStart) return cur;
    const hist = await loadHistory();
    let entry = null;
    for (const h of hist) if (h && h.weekStart === weekStart && hasRecipes(h)) entry = h;
    if (!entry) return null;
    if (cur && cur.weekStart && hasRecipes(cur) && !(await pushHistory(cur))) return null;
    // Foyer ou allergies changés depuis : mêmes règles que le plan du jour.
    const next = {
      ...entry,
      meals: recomputeCooking(mealsForProfile(entry.meals, profileRef.current)),
    };
    delete next.savedAt;
    noteEdit();
    await savePlan(next);
    planRef.current = next;
    setPlan(next);
    setHistory(await loadHistory());
    setRemoved([]);
    setDirty(false);
    return next;
  }, []);

  const toggleFav = useCallback(async (id) => {
    noteEdit();
    setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
    const now = await toggleFavorite(id);
    if (now === null) setFavorites(await loadFavorites());
  }, []);
  /** Carnets de favoris : création (rend l'identifiant), ajout ou retrait d'une recette, suppression. */
  const changerCarnets = useCallback(async (fn) => {
    noteEdit();
    setCarnets((c) => fn(c));
    const r = await updateCarnets((cur) => fn(cur));
    if (r && r.ok && r.value && mounted.current) setCarnets(r.value);
    return !!(r && r.ok);
  }, []);
  const addCarnet = useCallback(
    async (name) => {
      const id = `c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
      const now = Date.now();
      const ok = await changerCarnets((c) => creerCarnet(c, name, id, now));
      return ok ? id : null;
    },
    [changerCarnets]
  );
  const toggleInCarnet = useCallback(
    (carnetId, recipeId, on) => {
      const now = Date.now();
      return changerCarnets((c) => basculerRecette(c, carnetId, recipeId, on, now));
    },
    [changerCarnets]
  );
  const removeCarnet = useCallback(
    (carnetId) => {
      const now = Date.now();
      return changerCarnets((c) => supprimerCarnet(c, carnetId, now));
    },
    [changerCarnets]
  );
  const setNote = useCallback(async (id, text) => {
    noteEdit();
    setNotes((n) => {
      const c = { ...n };
      if (text && text.trim()) c[id] = text;
      else delete c[id];
      return c;
    });
    await storeNote(id, text);
  }, []);
  const markCooked = useCallback(async (id) => {
    noteEdit();
    await storeCooked(id);
    setCooked(await loadCooked());
  }, []);
  // Frigo : liste de clés, ou d'objets { key, qty?, unit?, expires? } (quantité et date gardées à part).
  // opts.rajoutes : clés que l'utilisateur vient de déclarer chez lui ; une ancienne date dépassée est oubliée
  // (sinon l'aliment resterait compté comme périmé, impossible à cocher).
  const setFridge = useCallback(async (keys, opts) => {
    noteEdit();
    const rajoutes = arr(opts && opts.rajoutes);
    const perime = (k, table) => !lireStock([k], table).cles.length;
    const liste = arr(keys).map((x) =>
      rajoutes.includes(x) && perime(x, fridgeDetailsRef.current) ? { key: x } : x
    );
    const cle = (x) => (typeof x === 'string' ? x : x && typeof x.key === 'string' ? x.key : null);
    const cles = liste.map(cle).filter((k, i, a) => k && a.indexOf(k) === i);
    // Aliment retiré, ou rajouté en simple clé : sa date de l'ancien stockage anti-gaspi est oubliée, sinon
    // Ma semaine la recopierait dans les détails au lancement suivant.
    for (const k of datesAOublier(fridgeRef.current, keys)) definirPeremption(k, null).catch(() => {});
    fridgeRef.current = cles;
    setFridgeState(cles);
    const objets = liste.filter((x) => x && typeof x === 'object' && cle(x));
    if (objets.length)
      setFridgeDetailsState((cur) => {
        const n = { ...cur };
        for (const x of objets) {
          const d = cleanDetailStock(x);
          if (d) n[cle(x)] = d;
          else delete n[cle(x)];
        }
        return n;
      });
    await saveFridge(liste);
    // Même date dépassée dans l'ancien stockage anti-gaspi : Ma semaine la recopierait dans les détails.
    if (rajoutes.length)
      lirePeremptions()
        .then((p) => {
          for (const k of rajoutes)
            if (p[k] && perime(k, { [k]: { expires: p[k] } })) definirPeremption(k, null).catch(() => {});
        })
        .catch(() => {});
    try {
      const d = await loadFridgeDetails();
      if (mounted.current && d) setFridgeDetailsState(d);
    } catch {
      /* détails gardés */
    }
  }, []);
  /** Quantité et date d'un aliment du frigo : detail { qty?, unit?, expires? } ou null pour les retirer. */
  const setFridgeDetail = useCallback(async (key, detail) => {
    noteEdit();
    setFridgeDetailsState((cur) => {
      const n = { ...cur };
      if (detail) n[key] = detail;
      else delete n[key];
      return n;
    });
    const v = await storeFridgeDetail(key, detail);
    if (v && mounted.current) setFridgeDetailsState(v);
    return !!v;
  }, []);

  // Oublie tout ce qui est en mémoire, sans rien écrire.
  /* ------------------------------ recettes personnelles ------------------------------ */

  /** -> { ok, id, photoLost } | { ok:false, reason:'invalid'|'full'|'storage' } */
  const saveMyRecipe = useCallback(
    async (draft) => {
      let d = draft;
      let photoLost = false;
      let copied = null;
      const before = myRecipes.find((r) => r.id === draft.id);
      if (!before && myRecipes.length >= MAX_MY_RECIPES) return { ok: false, reason: 'full' };
      if (d.photoTemp) {
        const file = await persistPhoto(d.photoTemp);
        photoLost = !file;
        copied = file || null;
        d = file
          ? { ...d, photoFile: file, photoUrl: null, photoTemp: null }
          : { ...d, photoTemp: null };
      }
      const nameIndex = buildNameIndex(ingredients, [baseTexts, getTexts('fr')]);
      // échec après la copie de la photo : la copie est supprimée, sinon elle reste orpheline
      const lacher = () => {
        if (copied && !(before && before.photoFile === copied)) deletePhotoFile(copied);
      };
      const recipe = recipeFromDraft(d, { nameIndex });
      if (!recipe) {
        lacher();
        return { ok: false, reason: 'invalid' };
      }
      noteEdit();
      let r;
      try {
        r = await storeMyRecipe(recipe);
      } catch (e) {
        lacher();
        throw e;
      }
      if (!r.ok) {
        lacher();
        return { ok: false, reason: 'storage' };
      }
      setMyRecipes(r.list);
      if (before && before.photoFile && before.photoFile !== recipe.photoFile)
        deletePhotoFile(before.photoFile);
      flushPhotos();
      return { ok: true, id: recipe.id, photoLost };
    },
    [myRecipes, ingredients, baseTexts, flushPhotos]
  );

  /** Les plans qui la contiennent gardent leur repas, affiché comme indisponible et remplaçable. */
  const removeMyRecipe = useCallback(
    async (id) => {
      const before = myRecipes.find((r) => r.id === id);
      noteEdit();
      const r = await deleteMyRecipe(id);
      if (!r.ok) return false;
      setMyRecipes(r.list);
      if (favorites.includes(id)) {
        setFavorites((f) => f.filter((x) => x !== id));
        await toggleFavorite(id);
      }
      setNotes((n) => {
        const c = { ...n };
        delete c[id];
        return c;
      });
      await storeNote(id, '');
      if (before && before.photoFile) deletePhotoFile(before.photoFile);
      return true;
    },
    [myRecipes, favorites]
  );

  /** Avertissement alimentaire d'une recette personnelle pour ce profil, sinon null. */
  const warningOf = useCallback(
    (recipe) =>
      recipeWarnings({
        recipe: recetteAvecSubstitutions(recipe, substitutions),
        profile,
        ingredients,
        texts,
      }),
    [profile, ingredients, texts, substitutions]
  );

  /**
   * Ce qui ne convient pas au profil dans une recette, quelle qu'elle soit : recette du catalogue (même verdict
   * que l'éligibilité des plans) ou recette personnelle (mots repérés). null si rien n'est à signaler.
   * -> { allergens, diets, ingredients (noms), found }
   */
  const prepared = useMemo(() => prepareElig(profile), [profile]);
  const conflictOf = useCallback(
    (origine) => {
      if (!origine) return null;
      const recipe = recetteAvecSubstitutions(origine, substitutions);
      if (recipe.custom) return recipeWarnings({ recipe, profile, ingredients, texts });
      const c = recipeConflicts(recipe, ingredients, prepared);
      if (!c) return null;
      return {
        ...c,
        ingredients: c.ingredients.map((k) => {
          try {
            return texts.ingredientName(k) || k;
          } catch {
            return k;
          }
        }),
      };
    },
    [profile, prepared, ingredients, texts, substitutions]
  );

  // Contexte courant des goûts (raisons d'un repas, duels) : les écrans appellent lib/menus/gouts.js sans
  // tout repasser. Simple affectation, rien n'est calculé ici.
  useEffect(() => {
    definirContexteGouts({
      profile,
      fridge,
      fridgeDetails,
      favorites,
      cooked,
      history,
      ingredients,
      recipes: catalog,
      recipeIndex,
      plan,
    });
  }, [
    profile,
    fridge,
    fridgeDetails,
    favorites,
    cooked,
    history,
    ingredients,
    catalog,
    recipeIndex,
    plan,
  ]);

  /** Pourquoi ce repas a été choisi : 1 ou 2 raisons [{ type, key, label, count? }] (lib/menus/gouts.js). */
  const raisonsDe = useCallback(
    (meal) => {
      try {
        if (!meal || !meal.recipeId) return [];
        const r = indexCuisine.get(meal.recipeId);
        return r ? raisonsRepas(r, { meal, plan: planRef.current, gouts: goutsRef.current }) : [];
      } catch {
        return [];
      }
    },
    [indexCuisine]
  );

  const forget = useCallback(() => {
    noteEdit();
    holdOnboarding.current = false;
    planRef.current = null;
    setPlan(null);
    setHistory([]);
    setFavorites([]);
    setCarnets(carnetsVides());
    setNotes({});
    setCooked({});
    setFridgeState([]);
    setFridgeDetailsState({});
    setFridgeWeek(null);
    setSubstitutions({});
    setQualites({});
    setFaitMaison({});
    oublierGouts();
    setMyRecipes([]);
    setProfile(defaultProfile());
    profileRef.current = defaultProfile();
    remindersRef.current = defaultReminders();
    setReminders(remindersRef.current);
    setFamilyShare(defaultFamilyShare());
    batchRef.current = null;
    setBatch(null);
    setOnboarded(false);
    setRemoved([]);
    setPantryOn(false);
    setDirty(false);
  }, []);

  /** Réinitialisation demandée : sur un compte, l'effacement part aussi sur le compte. */
  const resetAll = useCallback(async () => {
    await resetAllMenus();
    await deleteAllPhotos();
    forget();
  }, [forget]);

  // Déconnexion / suppression du compte : on oublie tout ce qui est en mémoire (aucune fuite vers le compte suivant).
  // Surtout pas resetAll : l'effacement local ne doit jamais partir sur un compte.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('USER_DATA_CLEARED', async () => {
      await clearAllMenus();
      await deleteAllPhotos();
      forget();
    });
    return () => sub.remove();
  }, [forget]);

  /* ----------------------------- menu express ----------------------------- */
  // Une phrase (lib/menus/express.js) devient un brouillon de menu : rien n'est enregistré avant « Confirmer ».

  const expressProfileOf = useCallback(
    (req) => expressProfile(planProfile({ base: true }), req),
    [planProfile]
  );

  /** Brouillon de la semaine qui vient (ou en cours) pour la demande. Calcul différé après les interactions. */
  const expressDraft = useCallback(
    (req) =>
      new Promise((resolve) => {
        apresInteractions(() => {
          setTimeout(() => {
            try {
              const plan = generatePlan({
                recipes: indexCuisine,
                ingredients,
                profile: expressProfileOf(req),
                seed: Math.floor(Math.random() * 1e9),
                weekStart: weekTarget().start,
              });
              resolve(draftMeals(plan).length ? plan : null);
            } catch {
              resolve(null);
            }
          }, 40);
        });
      }),
    [indexCuisine, ingredients, expressProfileOf]
  );

  /** « Remplacer » : une autre recette pour ce repas du brouillon, portions gardées. */
  const expressSwap = useCallback(
    (draft, mealKey, req) => {
      try {
        const prof = expressProfileOf(req);
        const next = swapMeal({
          plan: draft,
          mealKey,
          recipes: indexCuisine,
          ingredients,
          profile: prof,
          seed: Math.floor(Math.random() * 1e9),
        });
        return carryGuests(draft, next, prof);
      } catch {
        return draft;
      }
    },
    [indexCuisine, ingredients, expressProfileOf]
  );

  /** Portions d'un repas du brouillon (sans personnes détaillées dans le profil). */
  const expressPortions = useCallback(
    (draft, mealKey, heads, req) =>
      planSetGuests({
        plan: draft,
        profile: expressProfileOf(req),
        mealKey,
        heads,
        recipes: indexCuisine,
        ingredients,
      }),
    [expressProfileOf, indexCuisine, ingredients]
  );

  const expressDrop = useCallback((draft, mealKey) => dropDraftMeal(draft, mealKey), []);

  /**
   * Courses du brouillon, placard compris : chaque ligne porte `maybeHave` (placard ou frigo), ce que
   * « Vous avez peut-être déjà… » propose de retirer.
   */
  const expressLines = useCallback(
    (draft) => {
      try {
        const sh = buildShoppingList({
          plan: draft,
          recipes: indexCuisine,
          ingredients,
          profile: profileRef.current,
          includePantry: true,
          fitNeeds: true,
          faitMaison,
        });
        const inFridge = new Set(arr(fridgeRef.current).filter((k) => typeof k === 'string'));
        return sh.lines.map((l) => ({
          ...l,
          maybeHave:
            inFridge.has(l.key) ||
            isPantryKey(l.key, ingredients && ingredients[l.key], profileRef.current, false),
        }));
      } catch {
        return [];
      }
    },
    [indexCuisine, ingredients, faitMaison]
  );

  /**
   * « Confirmer » : le brouillon devient le menu de la semaine (l'ancien part dans l'historique), avec les
   * articles retirés à l'étape « Vous avez déjà… ». Le placard est compté : il a été passé en revue.
   */
  const expressConfirm = useCallback(async (draft, req, removedKeys) => {
    if (!draft || !draftMeals(draft).length) return null;
    try {
      const cur = planRef.current;
      if (cur && hasRecipes(cur)) {
        if (await pushHistory(cur)) setHistory(await loadHistory());
        else if (cur.weekStart !== draft.weekStart) return null; // jamais perdre la semaine en cours
      }
      const keys = draftMeals(draft).map((m) => m.key);
      const next = marquerNonCuisines(cur, {
        ...draft,
        express: { req: { ...req, understood: undefined, keys }, at: Date.now() },
      });
      noteEdit();
      if (!(await savePlan(next))) return null;
      planRef.current = next;
      setPlan(next);
      setRemoved(arr(removedKeys).filter((k) => typeof k === 'string'));
      setPantryOn(true);
      setDirty(false);
      trackMenusUsage('plan_genere', langRef.current);
      return next;
    } catch {
      return null;
    }
  }, []);

  /* ------------------------------- courses ------------------------------- */

  // Comme unsuitable : rien avant le préchargement (null = pas encore de liste), puis recalculé.
  // Ingrédients remplacés dans les recettes du plan : achetés à la place de l'ingrédient d'origine (Ma semaine
  // « À acheter », budget et Courses lisent tous cette même liste).
  // D'aujourd'hui à la fin de la semaine : les repas des jours passés ne s'achètent plus.
  const [jour, setJour] = useState(() => toISO(new Date()));
  useEffect(() => {
    const relire = () => setJour(toISO(new Date()));
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') relire();
    });
    const n = new Date();
    const minuit = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 5);
    const id = setTimeout(relire, minuit.getTime() - n.getTime());
    return () => {
      sub.remove();
      clearTimeout(id);
    };
  }, [jour]);
  // App restée en mémoire d'une semaine à l'autre : l'ancienne est archivée comme à l'ouverture.
  useEffect(() => {
    const p = planRef.current;
    if (p && isPastWeek(p.weekStart)) load({ remote: true });
  }, [jour, load]);
  const planWeek = (plan && plan.weekStart) || null;
  const depuisCourses = useMemo(
    () => (planWeek && jour ? depuisAujourdhui(planWeek) : 0),
    [planWeek, jour]
  );
  const shopping = useMemo(() => {
    if (!dataReady || !hasRecipes(plan)) return null;
    try {
      return buildShoppingList({
        plan,
        recipes: planASubstitutions(plan, substitutions)
          ? indexAvecSubstitutions(recipeIndex, substitutions)
          : recipeIndex,
        ingredients,
        profile,
        includePantry: pantryOn,
        fitNeeds: true,
        faitMaison,
        depuis: depuisCourses,
      });
    } catch {
      return null;
    }
  }, [plan, dataReady, recipeIndex, ingredients, profile, pantryOn, substitutions, faitMaison, depuisCourses]);

  // Quantités que le menu demande (lib/menus/envois.js) : comparées à ce qui est déjà parti.
  const besoinsCourses = useCallback(
    (garder, facteurs) => {
      const p = planRef.current;
      return besoinsDuPlan({
        plan: p,
        recipes: planASubstitutions(p, substitutions)
          ? indexAvecSubstitutions(recipeIndex, substitutions)
          : recipeIndex,
        ingredients,
        profile: profileRef.current,
        fitNeeds: true,
        faitMaison,
        depuis: p && p.weekStart ? depuisAujourdhui(p.weekStart) : 0,
        garder,
        facteurs,
      });
    },
    [recipeIndex, ingredients, substitutions, faitMaison]
  );

  /**
   * Je le fais (`recetteId` : recette maison) ou je l'achète (`recetteId` vide) pour un ingrédient : enregistré,
   * puis relu pour que les courses suivent tout de suite. Rend les choix enregistrés.
   */
  const updateFaitMaison = useCallback(async (key, recetteId) => {
    try {
      const r = await storeUpdateFaitMaison((cur) => choisirFaitMaison(cur, key, recetteId));
      const v = r && r.ok && r.value ? r.value : await loadFaitMaison();
      if (mounted.current && v && typeof v === 'object') setFaitMaison(v);
      return v;
    } catch {
      return null;
    }
  }, []);

  /**
   * Remplace (par) ou remet (par = null) un ingrédient d'une recette : enregistré, puis relu pour que les courses
   * suivent tout de suite. Rend les remplacements enregistrés (ceux d'avant si l'écriture échoue).
   */
  const updateSubstitution = useCallback(async (recipeId, de, par) => {
    try {
      const r = await storeUpdateSubstitutions((cur) => choisirSubstitution(cur, recipeId, de, par));
      const v = r && r.ok && r.value ? r.value : await loadSubstitutions();
      if (mounted.current && v && typeof v === 'object') setSubstitutions(v);
      return v;
    } catch {
      return null;
    }
  }, []);

  /** Choisit (ou retire, `qualite` = null) la qualité d'un ingrédient d'une recette : enregistrée, puis relue. */
  const updateQualite = useCallback(async (recipeId, key, qualite) => {
    try {
      const r = await storeUpdateQualites((cur) => choisirQualite(cur, recipeId, key, qualite));
      const v = r && r.ok && r.value ? r.value : await loadQualites();
      if (mounted.current && v && typeof v === 'object') setQualites(v);
      return v;
    } catch {
      return null;
    }
  }, []);

  // Tout ce qui est déjà chez vous (« Cette semaine » du frigo et « Toujours » du foyer) : une seule source
  // pour Ma semaine, Courses, la fiche recette et le budget.
  const pantryList = profile && profile.pantry;
  // Un aliment « Cette semaine » dont la date est passée ne compte plus (même règle que le générateur) : il est
  // racheté. « Toujours » n'est jamais écarté. `jourCourant` : recalcul quand le jour change.
  const jourCourant = new Date().toDateString();
  const chezVous = useMemo(
    () => clesChezVous(lireStock(fridge, fridgeDetails).cles, pantryList),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fridge, fridgeDetails, pantryList, jourCourant]
  );

  // « Toujours chez vous ? » à la nouvelle semaine : une question, jamais de retrait automatique.
  const lundiCourant = mondayISO();
  const frigoAConfirmer = ready && frigoAReconfirmer(fridge, pantryList, fridgeWeek, lundiCourant);
  const confirmerFrigo = useCallback(() => {
    const lundi = mondayISO();
    setFridgeWeek(lundi);
    saveFridgeWeek(lundi).catch(() => null);
  }, []);
  // Première fois, ou rien à confirmer : la semaine en cours devient le point de départ.
  useEffect(() => {
    if (ready && fridgeWeek !== lundiCourant && !frigoAConfirmer) confirmerFrigo();
  }, [ready, fridgeWeek, lundiCourant, frigoAConfirmer, confirmerFrigo]);

  const removedSet = useMemo(() => new Set(removed), [removed]);
  const toggleHave = useCallback(
    (key) => setRemoved((r) => (r.includes(key) ? r.filter((k) => k !== key) : [...r, key])),
    []
  );

  // Réponses « déjà chez vous » gardées avec leur semaine : relues si l'app est fermée avant les courses.
  useEffect(() => {
    if (ready && planWeek)
      saveCoursesCochees({ weekStart: planWeek, removed, pantryOn }).catch(() => null);
  }, [ready, planWeek, removed, pantryOn]);

  const activeLines = useMemo(
    () => (shopping ? shopping.lines.filter((l) => !removedSet.has(l.key)) : []),
    [shopping, removedSet]
  );

  // Plat remplacé, retiré ou prévu pour moins de portions après l'envoi : ses ingrédients venus des menus quittent
  // la liste. Fait une fois
  // passé le délai d'« Annuler » de Ma semaine (8 s), ou juste avant un nouvel envoi.
  const [retraitCourses, setRetraitCourses] = useState(null);
  const retirerDeLaListe = useCallback(async () => {
    const week = planRef.current && planRef.current.weekStart;
    if (!week) return;
    const { n } = await retirerInutiles(week, besoinsCourses);
    if (!n) return;
    try {
      DeviceEventEmitter.emit('LISTS_UPDATED');
    } catch {}
    if (mounted.current) setRetraitCourses({ n, at: Date.now() });
  }, [besoinsCourses]);
  const finRetraitCourses = useCallback(() => setRetraitCourses(null), []);
  // Refait au retour dans l'app : la liste peut arriver du compte après le menu et le registre.
  const [retours, setRetours] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') setRetours((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!dataReady || !plan) return undefined;
    const id = setTimeout(() => retirerDeLaListe().catch(() => {}), 9000);
    return () => clearTimeout(id);
  }, [plan, profile, dataReady, retirerDeLaListe, retours]);

  /** Suivi du panier pour « Commander » (acheterIngredients) : ce qui est déjà acheté ou au panier n'est pas repris. */
  const suiviCourses = useCallback(
    (listId) =>
      suiviSemaine(listId, {
        nameOf: (l) => texts.ingredientName(l.key),
        week: (planRef.current && planRef.current.weekStart) || null,
        besoins: besoinsCourses,
      }),
    [texts, besoinsCourses]
  );

  /** Ajoute à une liste Pearl (null = liste active) ; ne renvoie que la différence avec ce qui est déjà parti. */
  const sendToList = useCallback(
    async (listId, lines) => {
      const all = Array.isArray(lines) ? lines : [];
      if (all.length === 0) return { status: 'empty', count: 0 };
      try {
        let id = listId;
        if (id == null) id = (await readMyLists()).activeId;
        const fp = linesFingerprint(all);
        const nameOf = (l) => texts.ingredientName(l.key);
        const matchOf = (l) => ingredientQueries(l.key, getTexts('fr').ingredientName(l.key));
        const week = (planRef.current && planRef.current.weekStart) || null;
        await retirerDeLaListe();
        const r = await envoyerSemaine(id, all, {
          nameOf,
          matchOf,
          week,
          besoins: besoinsCourses,
          made: shopping && shopping.made,
          fingerprint: fp,
        });
        if (r.status === 'already') return { status: 'already', count: 0, listId: id };
        if (r.status === 'ok') {
          try {
            DeviceEventEmitter.emit('LISTS_UPDATED'); // ListScreen recharge la liste active
          } catch {}
          trackMenusUsage('courses_envoyees', langRef.current);
          if (hasRecipes(planRef.current)) {
            try {
              await pushHistory(planRef.current);
              setHistory(await loadHistory());
            } catch {}
          }
        }
        return { ...r, count: (r.added || 0) + (r.merged || 0), delta: !!r.delta };
      } catch {
        return { status: 'error', count: 0 };
      }
    },
    [texts, shopping, besoinsCourses, retirerDeLaListe]
  );

  /** Produits qu'une recette enverrait dans la liste, aux portions choisies. */
  const recipeLinesFor = useCallback(
    (recipeId, persons) =>
      recipeListLines({
        recipe: recipeById.get(recipeId),
        persons,
        // ingrédient remplacé sur la fiche : c'est lui qu'on achète, comme dans les courses de la semaine
        recipes: indexAvecSubstitutions(recipeIndex, substitutions),
        ingredients,
        profile: profileRef.current,
        faitMaison,
      }).lines,
    [recipeById, recipeIndex, ingredients, faitMaison, substitutions]
  );

  // Lignes que le menu prévoit pour une recette, d'aujourd'hui à la fin de la semaine (null : pas au menu).
  const lignesPrevues = useCallback(
    (recipeId) => {
      const p = planRef.current;
      const n = portionsAuPlan(
        p,
        profileRef.current,
        recipeById.get(recipeId),
        p && p.weekStart ? depuisAujourdhui(p.weekStart) : 0
      );
      return n > 0 ? recipeLinesFor(recipeId, n) : null;
    },
    [recipeById, recipeLinesFor]
  );

  /** Suivi du panier pour une recette du menu ; null hors du menu. */
  const suiviRecette = useCallback(
    async (recipeId) => {
      const prevu = lignesPrevues(recipeId);
      if (!prevu) return null;
      return suiviSemaine((await readMyLists()).activeId, {
        nameOf: (l) => texts.ingredientName(l.key),
        week: planRef.current.weekStart,
        besoins: besoinsCourses,
        prevu,
      });
    },
    [lignesPrevues, texts, besoinsCourses]
  );

  // Lignes sans ce qui est déjà chez vous, comme l'écran Courses.
  const sansChezVous = useCallback(
    (lines) => {
      const frigo = testeurFrigo(chezVous, (k) => texts.ingredientName(k));
      return lines.filter((l) => !frigo.has(l.key));
    },
    [chezVous, texts]
  );

  /**
   * Ajoute UNE recette, aux portions choisies, à la liste active (fusion sans doublon). `keys` : seulement ces produits.
   * `sansFrigo` : ce qui est déjà chez vous n'est pas ajouté (statut 'chezVous' si rien ne manque).
   */
  const sendRecipeToList = useCallback(
    async (recipeId, persons, keys, { sansFrigo = false } = {}) => {
      try {
        const recipe = recipeById.get(recipeId);
        const { lines: toutes, fingerprint } = recipeListLines({
          recipe,
          persons,
          recipes: indexAvecSubstitutions(recipeIndex, substitutions),
          ingredients,
          profile: profileRef.current,
          keys,
          faitMaison,
        });
        // Que des produits « Toujours » du foyer : déjà chez vous aussi.
        if (toutes.length === 0)
          return { status: sansFrigo && arr(recipe && recipe.ingredients).length ? 'chezVous' : 'empty', count: 0 };
        const lines = sansFrigo ? sansChezVous(toutes) : toutes;
        if (lines.length === 0) return { status: 'chezVous', count: 0 };
        const r = await envoyerRecette((await readMyLists()).activeId, lines, {
          nameOf: (l) => texts.ingredientName(l.key),
          matchOf: (l) => ingredientQueries(l.key, getTexts('fr').ingredientName(l.key)),
          fingerprint,
          week: (planRef.current && planRef.current.weekStart) || weekTarget().start,
          besoins: besoinsCourses,
          prevu: lignesPrevues(recipeId),
        });
        if (r.status === 'ok') {
          try {
            DeviceEventEmitter.emit('LISTS_UPDATED');
          } catch {}
        }
        return { ...r, count: (r.added || 0) + (r.merged || 0) };
      } catch {
        return { status: 'error', count: 0 };
      }
    },
    [recipeById, recipeIndex, substitutions, ingredients, texts, faitMaison, besoinsCourses, lignesPrevues, sansChezVous]
  );

  const writeBatch = useCallback(async (next) => {
    noteEdit();
    batchRef.current = next;
    setBatch(next);
    await saveBatch(next);
  }, []);

  /** Crée la session de cuisine en lot. Rend false si le choix ne tient pas en 2 à 5 recettes. */
  const startBatch = useCallback(
    async (items) => {
      const cur = planRef.current;
      const session = newSession({
        items,
        today: toISO(new Date()),
        weekStart: cur ? cur.weekStart : null,
        id: `batch-${Date.now()}`,
      });
      if (!session) return false;
      await writeBatch(session);
      return true;
    },
    [writeBatch]
  );

  /** Coche une étape : enregistré aussitôt, la session se reprend après fermeture de l'app. */
  const setBatchStep = useCallback(
    async (stepId, value) => {
      const cur = batchRef.current;
      if (cur) await writeBatch(setStepDone(cur, stepId, value, toISO(new Date())));
    },
    [writeBatch]
  );

  const clearBatch = useCallback(() => writeBatch(null), [writeBatch]);

  /** Repas de la semaine liés à la session : déjà préparés, ils sortent des courses de la semaine. */
  const setBatchPrepared = useCallback(
    async (value) => {
      const cur = batchRef.current;
      if (cur) await persist(setMealsPrepared(planRef.current, cur, value));
    },
    [persist]
  );

  /**
   * Courses de la session vers la liste active. Si la liste de la semaine est déjà partie avec ces
   * repas, seule la différence s'ajoute ; les repas liés sont ensuite marqués, pour ne rien racheter.
   */
  const sendBatchToList = useCallback(async () => {
    try {
      const cur = batchRef.current;
      if (!cur) return { status: 'empty', count: 0 };
      const toutes = sessionLines({
        session: cur,
        recipes: indexAvecSubstitutions(recipeIndex, substitutions),
        ingredients,
        profile: profileRef.current,
        faitMaison,
      });
      if (toutes.length === 0 && !cur.items.some((x) => recipeById.get(x.recipeId)))
        return { status: 'empty', count: 0 };
      // Ce qui est déjà chez vous n'est pas racheté.
      const all = sansChezVous(toutes);
      if (all.length === 0) {
        await setBatchPrepared(true);
        return { status: 'chezVous', count: 0 };
      }
      const id = (await readMyLists()).activeId;
      const nameOf = (l) => texts.ingredientName(l.key);
      const matchOf = (l) => ingredientQueries(l.key, getTexts('fr').ingredientName(l.key));
      const linked = linkedMealKeys(planRef.current, cur).length > 0;
      const week = (planRef.current && planRef.current.weekStart) || null;
      const recettes = indexAvecSubstitutions(recipeIndex, substitutions);
      // Seule la part déjà partie pour les repas liés est déduite : les autres plats de la semaine ne la couvrent pas.
      const lines = linked
        ? await pendingBatchLines(
            id,
            all,
            buildShoppingList({
              plan: { meals: batchLinkedMeals(planRef.current, cur) },
              recipes: recettes,
              ingredients,
              profile: profileRef.current,
              faitMaison,
              fitNeeds: true,
            }).lines,
            nameOf,
            week
          )
        : all;
      if (lines.length === 0) {
        await setBatchPrepared(true);
        return { status: 'already', count: 0, listId: id };
      }
      const r = await addToList(id, lines, {
        nameOf,
        matchOf,
        // Session entière : un frigo modifié entre deux appuis ne fait pas tout racheter.
        fingerprint: `batch:${cur.id}:${linesFingerprint(toutes)}`,
      });
      if (r.status === 'ok') {
        try {
          DeviceEventEmitter.emit('LISTS_UPDATED');
        } catch {}
        await setBatchPrepared(true);
        trackMenusUsage('courses_envoyees', langRef.current);
      }
      return { ...r, count: (r.added || 0) + (r.merged || 0) };
    } catch {
      return { status: 'error', count: 0 };
    }
  }, [recipeById, recipeIndex, substitutions, ingredients, texts, setBatchPrepared, faitMaison, sansChezVous]);

  const costOf = useCallback(
    (recipe, persons) => {
      try {
        return estimateRecipeCost(
          recetteAvecSubstitutions(recipe, substitutions),
          ingredients,
          persons,
          { pantry: profileRef.current.pantry }
        );
      } catch {
        return { total: 0, perPerson: 0, unknown: 0, unpriced: 0 };
      }
    },
    [ingredients, substitutions]
  );

  const value = useMemo(
    () => ({
      ready: ready && dataReady,
      // Lecture locale (stockage) finie, catalogue peut-être encore en préparation : choisit le squelette.
      localReady: ready,
      catalogStatus,
      loadError,
      reload: load,
      onboarded,
      finishOnboarding,
      startOnboarding,
      lang,
      texts,
      recipes,
      ingredients,
      recipeById,
      recettesCuisinees: indexCuisine,
      myRecipes,
      saveMyRecipe,
      removeMyRecipe,
      warningOf,
      conflictOf,
      unsuitable,
      replaceUnsuitable,
      reprendreAujourdhui,
      profile,
      updateProfile,
      reminders,
      updateReminders,
      familyShare,
      updateFamilyShare,
      plan,
      busy,
      genError,
      dirty,
      generate,
      restorePlan,
      swap,
      toggleLock,
      setFree,
      exchangeMeals,
      setMealSide,
      setGuests,
      sidesFor,
      suggest,
      refaire,
      openWeek,
      history,
      favorites,
      toggleFav,
      carnets,
      addCarnet,
      toggleInCarnet,
      removeCarnet,
      notes,
      setNote,
      cooked,
      markCooked,
      fridge,
      setFridge,
      fridgeDetails,
      setFridgeDetail,
      gouts,
      recurrents: (gouts && gouts.semaine) || { convives: {}, verrous: {} },
      definirRecurrent,
      effacerRecurrent,
      annulerMiseDeCote,
      raisonsDe,
      substitutions,
      updateSubstitution,
      qualites,
      updateQualite,
      faitMaison,
      updateFaitMaison,
      chezVous,
      frigoAConfirmer,
      confirmerFrigo,
      shopping,
      activeLines,
      removedSet,
      toggleHave,
      pantryOn,
      setPantryOn,
      sendToList,
      sendRecipeToList,
      depuisCourses,
      besoinsCourses,
      suiviCourses,
      suiviRecette,
      retraitCourses,
      finRetraitCourses,
      recipeLinesFor,
      batch,
      startBatch,
      setBatchStep,
      clearBatch,
      setBatchPrepared,
      sendBatchToList,
      costOf,
      resetAll,
      expressDraft,
      expressSwap,
      expressPortions,
      expressDrop,
      expressLines,
      expressConfirm,
      persons: (d, s) => personsFor(profile, d, s),
    }),
    [
      ready,
      dataReady,
      catalogStatus,
      loadError,
      load,
      onboarded,
      finishOnboarding,
      startOnboarding,
      lang,
      texts,
      recipes,
      ingredients,
      recipeById,
      indexCuisine,
      myRecipes,
      saveMyRecipe,
      removeMyRecipe,
      warningOf,
      conflictOf,
      unsuitable,
      replaceUnsuitable,
      reprendreAujourdhui,
      profile,
      updateProfile,
      reminders,
      updateReminders,
      familyShare,
      updateFamilyShare,
      plan,
      busy,
      genError,
      dirty,
      generate,
      restorePlan,
      swap,
      toggleLock,
      setFree,
      exchangeMeals,
      setMealSide,
      setGuests,
      sidesFor,
      suggest,
      refaire,
      openWeek,
      history,
      favorites,
      toggleFav,
      carnets,
      addCarnet,
      toggleInCarnet,
      removeCarnet,
      notes,
      setNote,
      cooked,
      markCooked,
      fridge,
      setFridge,
      fridgeDetails,
      setFridgeDetail,
      gouts,
      definirRecurrent,
      effacerRecurrent,
      annulerMiseDeCote,
      raisonsDe,
      substitutions,
      updateSubstitution,
      qualites,
      updateQualite,
      faitMaison,
      updateFaitMaison,
      chezVous,
      frigoAConfirmer,
      confirmerFrigo,
      shopping,
      activeLines,
      removedSet,
      toggleHave,
      pantryOn,
      sendToList,
      sendRecipeToList,
      depuisCourses,
      besoinsCourses,
      suiviCourses,
      suiviRecette,
      retraitCourses,
      finRetraitCourses,
      recipeLinesFor,
      batch,
      startBatch,
      setBatchStep,
      clearBatch,
      setBatchPrepared,
      sendBatchToList,
      costOf,
      resetAll,
      expressDraft,
      expressSwap,
      expressPortions,
      expressDrop,
      expressLines,
      expressConfirm,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
