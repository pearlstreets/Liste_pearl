import React, { useEffect, useMemo, useState } from "react";
import { getSharedWithMe, syncMyList, getMyList, sendShareRequest, revokeShare, searchUsers, getGrantedShares, getPublicProfile, editSharedList, partagerListeNommee, quitterListe } from "../../services/sharedLists";
import { getTokens } from "../../services/api";
import { useTranslation } from 'react-i18next';
import { DeviceEventEmitter, AppState, InteractionManager } from 'react-native';
import { leger, selection } from "../../lib/natif/haptique";
import { jouerCoche } from "../../lib/natif/sonsListe";
import { jouerSon } from "../../lib/natif/sons";
// Coche d'un article : tapotement léger ; décoche : retour de sélection.
// Dernier article : la vibration de réussite (jouerCoche) remplace le tapotement.
const vibrerCoche = (dejaBarre, son) => {
  if (dejaBarre) selection();
  else if (son !== 'liste_terminee') leger();
};
import { View, Text, TouchableOpacity, Keyboard, Pressable, Alert, ActivityIndicator, Platform, KeyboardAvoidingView, StyleSheet, Animated } from "react-native";
import { useGlisserPourFermer, ZoneFermer } from "../../components/ui/GlisserPourFermer";
import Modal from '../../components/DeuxEcrans';
import { useClavierOuvert, VueClavier } from "../../utils/suivreClavier";
import { useFenetreLibre } from '../../lib/useFenetreLibre';
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import ReorderableList from "react-native-reorderable-list";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useFocusEffect, useRoute } from "@react-navigation/native";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { loadListItems, loadSyncBase, saveSyncBase, fusionnerMaListeHorsEcran, creerPersistanceDifferee, persistActiveItems, loadHistorique, saveHistorique } from "../../lib/listStore";
import { openCamera } from "../../utils/openCamera";
import { MARCHE, TAILLES, RAYON, TYPO } from "../../components/ui/marche";
import { articlesEssentiels } from "../../lib/menus/acheterIngredients";
import { parseMulti } from "../../lib/parseMulti";
import { fusionnerArticles, fusionnerSynchro, memeContenuListe, majusculeInitiale, precisionPropre } from "../../lib/fusionListe";
import { reconcilierListes, restaurerListe } from "../../lib/listesCompte";
import { onMenusRemoteChange } from "../../services/menusRemoteRegistre";
import { flushMenusSync } from "../../services/menusSync";
import { scanListPhoto, SCAN_TAILLE_MAX } from "../../services/listScan";
import { choisirPhoto } from "../../services/photoIA";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { DragWrap } from "../../components/commun/DragWrap";
import { KEY_ITEMS, KEY_LISTS, KEY_ACTIVE_LIST, DEFAULT_LIST_ID, listItemsKey, KEY_SELECTED } from "../../lib/constants";
import { EVENEMENT_PARTAGE, EVENEMENT_LISTE_CONFIEE, prendrePartageAOuvrir, listeConfieeAOuvrir, listeNommeeAOuvrir, oublierListeConfiee, prendrePartageAccepte } from "../../services/pushToucher";
import { useDemandesPartage } from "./DemandesPartage";
import { allerA, ROUTE_ACHETER, SEGMENT_COMPARER } from '../../app/onglets';
import SqueletteListe from "../../components/ui/squelettes/SqueletteListe";
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import EnteteListe from "./EnteteListe";
import LigneArticle from "./LigneArticle";
import { nomAffiche, nomEssentiel, reprendreNoms } from "../../lib/nomArticle";
import { messageServeur } from '../../lib/messageServeur';
import FeuilleListes from "./FeuilleListes";
import FeuillePartage from "./FeuillePartage";
import FeuilleEdition from "./FeuilleEdition";
import { FeuilleConfier } from "./Personnes";
import { useListeDirecte } from "./useListeDirecte";
import FeuilleScan from "./FeuilleScan";
import FeuilleChoixScan from "./FeuilleChoixScan";
import MenuListe from "./MenuListe";
import { creerStyles } from '../../components/ui/apparence';
import { useCurrency } from '../../components/commun/devise';
import { useProduitsBoutiques, useFavorisProduits, useProduitsHabituels } from '../shop/rayons/useRayons';
import LigneGlissable from './LigneGlissable';
import { Celebration, useMouvementReduit } from '../../components/ui/anim';
import Toast from '../../components/ui/Toast';
import LigneAjoutee from './LigneAjoutee';
import CarteCoursesFinies from './CarteCoursesFinies';
import PresenceCourses from './PresenceCourses';
import CartePrevenirListe from './CartePrevenirListe';
import CarteAchatsPearl from './CarteAchatsPearl';
import { activerRappel } from '../../services/rappelPropose';
import { MA_LISTE } from '../../services/presenceCourses';
import useSerie from './useSerie';
import { loadPlan, loadFamilyShare } from '../../lib/menus/storage';
import { lireSuivi, dateDe } from '../../lib/menus/suivi';
import { repasDuSoirAVenir } from '../../lib/menus/menusElan';
import { noterFete } from '../../services/avisStore';
import { ecouterReseau } from '../../lib/natif/reseau';
import { lireFile, mettreOpsEnAttente, marquerSynchroMaListe, rejouerFile } from '../../lib/fileEnvois';
import { lireListesRecues, garderListesRecues, effacerListesRecues } from '../../lib/listesRecuesCache';
import ScannerCodeBarres from '../../components/natif/ScannerCodeBarres';
import { cameraDisponible } from '../../lib/natif/camera';
import { dicteeDisponible } from '../../lib/natif/dictee';
import { produitDepuisCode } from '../../lib/codeBarres';
import { articlesDictes } from '../../lib/dicteeTexte';
import { peekShops, hydrateShops } from '../../lib/shopsCache';
import { prendrePartage, onPartage, partageEnAttente } from '../../lib/partageEntrant';
import { EVENEMENT_CHANGEMENT_COMPTE } from '../../lib/changementCompte';
import { alerteApresFenetre } from '../../lib/natif/alerteApresFenetre';
import { noterAchetes } from '../../lib/menus/listBridge';
import { creerAchetesEffaces, sansAchetes } from './achetesEffaces';
import {
  articlesSelectionnes, articlesAEnvoyer, basculerDansSelection, retirerArticles, restaurerArticles, quantiteApres,
  nomNormalise, decouperSaisie, suggestionsSaisie, pucesHabituels, ajouterAHistorique, rayonsAAcheter,
  estimerPrixListe, fusionConflit, lireVersion, estConflitVersion, appliquerOps, annulerEdition, confier, personnesListe, nomPersonne, partageModifiable, MAX_OPS,
  creerRayonSecours, RAYON_ESSENTIELS, indexArticle, renommerArticle, achetesVisibles, texteListe,
  cleAjout, lotAjouts, listesRecues, origineListeRecue, articlesAComparer,
  opsAjout, reappliquerFile,
  preciser, partagePrecisable, opsArticleRecu,
} from "./logiqueListe";
import { noterArticleListe } from '../../services/ecransUsage';

// Préférence « Ranger par rayon » de Ma Liste.
const KEY_PAR_RAYON = 'SG_LIST_PAR_RAYON';
// Rafraîchissement en direct des listes partagées et de « Ma liste » (écran affiché).
const RAFRAICHISSEMENT_MS = 15000;
// Relecture d'une liste reçue avant de comparer : au-delà, la copie affichée est envoyée.
const RELECTURE_MAX_MS = 4000;
// Envoi de mes listes sur le compte avant d'en partager une.
const ENVOI_LISTES_MAX_MS = 8000;
// Section « Achetés » : au-delà, seuls les plus récents sont montrés (« Voir tout »).
const MAX_ACHETES_VISIBLES = 15;
// Confettis dans la palette : citron vert, ardoise, blanc.
const CONFETTIS = [MARCHE.accent, '#3A4048', '#FFFFFF'];
// Bandeau « Liste terminée » : retiré après son fondu.
const BANDEAU_MS = 1800;
// Clé stable d'une ligne (article sans id venu du serveur : son nom).
const cleArticle = (it) => String(it && it.id != null ? it.id : 'n:' + nomNormalise(it && it.name));

// Zone « toucher / glisser pour fermer » posée sur la marge haute (24 px) des boîtes centrées,
// en retrait des bords pour laisser la croix libre (aucune couleur : rien à lire au thème).
const ZONE_FERMER_BOITE = { position: 'absolute', top: 1, left: 64, right: 64, height: 23, minHeight: 23, paddingVertical: 0 };

export default function ListScreen() {
  const { t, i18n: i18nListe } = useTranslation();
  // Conditionnement des articles venus de Menus (« 1 tête », « 1 kg »), dans la langue de l'application.
  const langueListe = i18nListe.language;
  const optsPaquet = useMemo(() => ({
    lang: langueListe,
    labels: { g: t('menus.units.g'), kg: t('menus.units.kg'), ml: t('menus.units.ml'), l: t('menus.units.l'), u: t('menus.units.u') },
  }), [t, langueListe]);
  const tMenus = React.useCallback((k, o) => t('menus.' + k, o), [t]);
  const navigation = useNavigation();
  // Feuilles de Ma Liste (Modal bord à bord) : jamais sous la barre d'état ni sous les boutons du bas.
  const insetsListe = useSafeAreaInsets();
  // Liste demandée par l'onglet Menus (navigate('myList', { listId, n })) : ouverte
  // une seule fois par demande (n), au chargement ou au retour sur l'onglet.
  const route = useRoute();
  const listeDemandee = route && route.params ? route.params.listId : undefined;
  const listeDemandeeN = route && route.params ? route.params.n : undefined;
  const demandeListeRef = React.useRef(null);
  demandeListeRef.current = listeDemandee != null && listeDemandeeN != null ? { id: String(listeDemandee), n: listeDemandeeN } : null;
  const demandeListeTraiteeRef = React.useRef(null);

  const [items, setItems] = useState([]);
  // Faux tant que la liste active n'a pas été lue : squelette au lieu de l'état vide.
  const [listeLue, setListeLue] = useState(false);
  const [hideCrossed, setHideCrossed] = useState(false);
  const [toutVoirAchetes, setToutVoirAchetes] = useState(false);

  // Une seule fenêtre à la fois (iOS n'empile pas deux Modal) : 'listes' |
  // 'creerListe' | 'renommerListe' | 'partage' | 'profilInvite' | 'edition' |
  // 'scan' | 'menu' ; null = aucune. Passer d'une feuille à l'autre change le
  // contenu de la même fenêtre : plus aucun délai d'enchaînement.
  const [feuilleActive, setFeuilleActive] = useState(null);
  const derniereFeuilleRef = React.useRef(null);
  if (feuilleActive) derniereFeuilleRef.current = feuilleActive;
  const fermerFeuille = React.useCallback(() => setFeuilleActive(null), []);
  // Série de jours et bilan de la semaine : articles cochés notés ici, résumé lu après le premier affichage.
  const { serie, noter: noterSerie, recommencer: recommencerSerie } = useSerie();
  // Action lancée une fois la fenêtre refermée (caméra, connexion, focus) :
  // sur iOS à onDismiss, ailleurs dès la fermeture.
  const apresFermetureRef = React.useRef(null);
  const lancerApresFermeture = React.useCallback(() => {
    const fn = apresFermetureRef.current;
    apresFermetureRef.current = null;
    if (fn) { try { fn(); } catch {} }
  }, []);
  const feuilleActiveRef = React.useRef(feuilleActive);
  feuilleActiveRef.current = feuilleActive;
  const fermerPuis = (fn) => {
    if (!feuilleActiveRef.current) { try { fn(); } catch {} return; }
    apresFermetureRef.current = fn;
    setFeuilleActive(null);
  };
  useEffect(() => {
    if (feuilleActive === null && Platform.OS !== 'ios') lancerApresFermeture();
  }, [feuilleActive, lancerApresFermeture]);
  // Mode sélection : ouvert SEULEMENT par « Sélectionner » du menu ⋯ (null =
  // fermé, sinon Set des ids choisis, en mémoire). Le drapeau `selected` stocké
  // (true pour tout article ajouté) n'y entre plus : avant, il ouvrait le mode
  // avec tout coché dès « Ajouter les essentiels ».
  const [selection, setSelection] = useState(null);
  // Suppression d'articles : immédiate, « Annuler » pendant 5 s.
  const [annulation, setAnnulation] = useState(null); // { retires, listId, n }
  const [achetesEffaces] = useState(() => creerAchetesEffaces(noterAchetes));
  // État de la synchro de « Ma liste » avec le compte : null | 'envoi' | 'ok' | 'erreur'.
  const [etatSynchro, setEtatSynchro] = useState(null);
  const enteteInputRef = React.useRef(null);
  // Liste (FlatList) et dernier article ajouté à montrer : { nom normalisé, n essais }.
  const listeRef = React.useRef(null);
  const aMontrerRef = React.useRef(null);
  // Clavier ouvert : le bouton flottant « Comparer ma liste » est masqué pendant la saisie.
  const clavierOuvert = useClavierOuvert();

  const [editId, setEditId] = useState(null);
  const [editFocusQte, setEditFocusQte] = useState(false);
  const [editText, setEditText] = useState("");
  // Quantité et unité à l'ouverture : « Annuler » les remet (elles changent en direct).
  const editOrigRef = React.useRef(null);
  // Précision en cours de saisie (feuille d'un article, ma liste ou liste reçue) : écrite par Enregistrer.
  const editPrecisionRef = React.useRef('');

  // Scan : lecture de la photo en cours, puis articles trouvés (null = feuille fermée).
  const [scanBusy, setScanBusy] = useState(false);
  const [scanArticles, setScanArticles] = useState(null); // null = feuille fermée

  // --- Partage de listes (compte marketplace unifié) ---
  const [sharedLists, setSharedLists] = useState([]);          // listes partagées AVEC moi (lecture seule)
  const [viewingShareId, setViewingShareId] = useState(null);  // null = MA liste
  const [shareInput, setShareInput] = useState("");
  const [shareBusy, setShareBusy] = useState(false);
  const [shareSuggestions, setShareSuggestions] = useState([]);
  const [shareInputKey, setShareInputKey] = useState(0); // remonte l'input non contrôlé après un choix
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [granted, setGranted] = useState({ accepted: [], pending: [], count: 0 }); // qui a accès à MA liste
  // Mes listes nommées visibles par ces personnes : ids lus sur le compte (null = pas encore lus).
  const [listesPartagees, setListesPartagees] = useState(null);
  const [partageListeOccupe, setPartageListeOccupe] = useState(false);
  // Personnes de « Ma liste » (moi d'abord), à qui un article peut être confié ; vide sur un ancien serveur.
  const [membres, setMembres] = useState([]);
  const noterMembres = React.useCallback((rep) => {
    const l = personnesListe(rep && rep.data && rep.data.members);
    setMembres(prev => (JSON.stringify(prev) === JSON.stringify(l) ? prev : l));
  }, []);
  const [repasPartages, setRepasPartages] = useState(false); // semaine partagée avec elles (réglage des Menus)
  const chargerListesPartagees = async () => {
    loadFamilyShare().then((f) => setRepasPartages(!!(f && f.enabled))).catch(() => {});
    try {
      const r = await getMyList();
      if (!r || !r.status || !r.data) throw new Error('illisible');
      setListesPartagees((Array.isArray(r.data.shared_lists) ? r.data.shared_lists : []).map(String));
    } catch { setListesPartagees((v) => v || []); } // non lu : l'état connu reste affiché
  };
  // Pop-up « profil Pearl Streets » d'une personne de « Qui a accès à ma liste ».
  const [profilPartage, setProfilPartage] = useState(null); // { username, user?, loading }
  // Feuille unique « Partage de listes » : Inviter, Ont accès, Demandes reçues
  // et Bloqués. `focusInvite` : champ d'invitation pris au clavier.
  const [focusInvite, setFocusInvite] = useState(false);
  const ouvrirPartage = (focus = false) => {
    setShareInput(''); setShareInputKey((k) => k + 1);
    setFocusInvite(!!focus);
    loadShareData();
    // Demande arrivée par notification, recherche ou scanner ouverts : ils laissent la place à la feuille.
    setRechercheOuverte(false); setScanCodeOuvert(false);
    setFeuilleActive('partage');
    // Connecté : liste des utilisateurs affichée d'emblée (cache -> instantané).
    // Sans compte : aucune suggestion d'autres utilisateurs (vie privée).
    setShareSuggestions(isLoggedIn ? (shareCache.current.get('') || []) : []);
    getTokens().then((tok) => {
      setIsLoggedIn(!!tok);
      if (tok) { fetchShareUsers(''); chargerListesPartagees(); }
      else { shareReqId.current++; shareCache.current.clear(); setShareSuggestions([]); }
    }).catch(() => {});
  };
  const ouvrirProfilPartage = async (u) => {
    const username = u?.username;
    if (!username) return;
    setProfilPartage({ username, user: { ...u }, loading: true });
    setFeuilleActive('profilInvite');
    try {
      const r = await getPublicProfile(username);
      const pu = r && (r.user || r.data?.user);
      setProfilPartage((p) => (p && p.username === username ? { username, user: { ...u, ...(pu || {}) }, loading: false } : p));
    } catch {
      setProfilPartage((p) => (p && p.username === username ? { ...p, loading: false } : p));
    }
  };
  // Demandes de partage reçues + utilisateurs bloqués (fenêtre « Partage de listes »).
  // Le rechargement se fait au focus de l'onglet (useFocusEffect plus bas) : pas de doublon au montage.
  const partage = useDemandesPartage(t, { chargerAuMontage: false });
  const { shareRequests, setShareRequestsVisible, loadShareData } = partage;
  // Demande de partage (push ou lien pearl-list://partage, services/pushToucher.js) :
  // feuille « Partage de listes », rechargée. Une autre feuille ouverte est
  // remplacée dans la même fenêtre (plus de fermeture puis délai).
  const ouvrirPartageRef = React.useRef(ouvrirPartage);
  ouvrirPartageRef.current = ouvrirPartage;
  // « Inviter par un lien » sans compte : la feuille de partage revient après la connexion.
  const repriseInvitationRef = React.useRef(0);
  const connexionPourInviter = () => {
    repriseInvitationRef.current = Date.now();
    fermerPuis(() => DeviceEventEmitter.emit('OPEN_AUTH'));
  };
  useEffect(() => {
    let minuteur = null;
    const sub = DeviceEventEmitter.addListener('AUTH_OK', () => {
      const demande = repriseInvitationRef.current;
      repriseInvitationRef.current = 0;
      if (!demande || Date.now() - demande > 15 * 60 * 1000) return;
      // iOS : après la fermeture de la fenêtre de connexion.
      minuteur = setTimeout(() => ouvrirPartageRef.current(false), 600);
    });
    return () => { sub.remove(); if (minuteur) clearTimeout(minuteur); };
  }, []);
  const ouvrirPartageDepuisPush = React.useCallback(() => {
    if (!prendrePartageAOuvrir()) return;
    ouvrirPartageRef.current(false);
  }, []);
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener(EVENEMENT_PARTAGE, () => { ouvrirPartageDepuisPush(); });
    return () => sub.remove();
  }, [ouvrirPartageDepuisPush]);
  // Ligne « Demandes de partage » du Profil (EVT_OUVRIR_DEMANDES_PARTAGE).
  // Ouverte depuis le Profil : sa fermeture ramène au Profil.
  const depuisProfilRef = React.useRef(false);
  React.useEffect(() => {
    const sub = DeviceEventEmitter.addListener('OUVRIR_DEMANDES_PARTAGE', () => {
      depuisProfilRef.current = true;
      ouvrirPartageRef.current(false);
    });
    return () => sub.remove();
  }, []);
  // navigate('myList', { ouvrir: 'partage', n, depuis? }) : même feuille, une fois par demande (n).
  const ouvrirDemande = route && route.params ? route.params.ouvrir : undefined;
  const ouvrirDepuis = route && route.params ? route.params.depuis : undefined;
  const ouvrirTraiteRef = React.useRef(null);
  React.useEffect(() => {
    if (ouvrirDemande !== 'partage') return;
    const cle = listeDemandeeN == null ? 'sans-n' : String(listeDemandeeN);
    if (ouvrirTraiteRef.current === cle) return;
    ouvrirTraiteRef.current = cle;
    if (ouvrirDepuis === 'profile') depuisProfilRef.current = true;
    ouvrirPartageRef.current(false);
  }, [ouvrirDemande, ouvrirDepuis, listeDemandeeN]);
  // La feuille de partage tient lieu de fenêtre « Partage de listes » : son
  // ouverture est reflétée dans shareRequestsVisible (rechargements à la fermeture).
  const partageOuvert = feuilleActive === 'partage' || feuilleActive === 'profilInvite';
  React.useEffect(() => { setShareRequestsVisible(partageOuvert); }, [partageOuvert, setShareRequestsVisible]);
  // L'onglet peut ne pas être monté quand l'évènement part : la demande est
  // aussi prise au focus, avec le compteur des demandes rechargé.
  useFocusEffect(React.useCallback(() => {
    loadShareData();
    ouvrirPartageDepuisPush();
  }, [loadShareData, ouvrirPartageDepuisPush]));
  const shareDebounce = React.useRef(null);
  const shareCache = React.useRef(new Map()); // requête -> résultats (affichage instantané)
  const shareReqId = React.useRef(0);         // ignore les réponses réseau périmées
  useEffect(() => () => { if (shareDebounce.current) clearTimeout(shareDebounce.current); }, []);

  // --- Multi-listes (MES listes) ---
  const [myLists, setMyLists] = useState([{ id: DEFAULT_LIST_ID, name: '' }]);
  const [activeListId, setActiveListId] = useState(DEFAULT_LIST_ID);
  const activeListIdRef = React.useRef(activeListId);
  activeListIdRef.current = activeListId;
  const viewingShareIdRef = React.useRef(viewingShareId);
  viewingShareIdRef.current = viewingShareId;
  const myListsRef = React.useRef(myLists);
  myListsRef.current = myLists;
  const [newListName, setNewListName] = useState('');
  const [renameId, setRenameId] = useState(null);
  const [renameName, setRenameName] = useState('');
  // Refs pour focus fiable des inputs en modale (New Arch : autoFocus peu fiable).
  const createInputRef = React.useRef(null);
  const renameInputRef = React.useRef(null);
  const shareInputRef = React.useRef(null);
  const editInputRef = React.useRef(null);
  const activeListName = (myLists.find(l => l.id === activeListId)?.name) || t('tabs.myList');
  // Listes reçues et, pour chaque personne, ses listes nommées (lecture seule).
  const toutesRecues = useMemo(() => listesRecues(sharedLists), [sharedLists]);
  const activeShared = viewingShareId != null
    ? toutesRecues.find(l => String(l.share_id) === String(viewingShareId))
    : null;
  // Liste reçue retirée par son propriétaire pendant qu'on la regarde : retour à Ma liste.
  React.useEffect(() => {
    if (viewingShareId != null && !activeShared) setViewingShareId(null);
  }, [viewingShareId, activeShared]);
  const readOnly = !!activeShared;
  // Liste reçue modifiable (serveur récent, partage accepté) : cocher, ajouter, supprimer, quantité.
  const partageEditable = readOnly && partageModifiable(activeShared);
  const sourceItems = readOnly ? (Array.isArray(activeShared.items) ? activeShared.items : []) : items;
  // Articles affichés, lus au moment de cocher (son de l'article coché ou de la liste terminée).
  const sourceRef = React.useRef(sourceItems);
  sourceRef.current = sourceItems;

  // Dernières listes reçues du serveur, sans les opérations en file (null : rien reçu depuis l'ouverture).
  // Gardées sur l'appareil : les listes des proches restent là hors connexion, app relancée.
  const recuesRef = React.useRef(null);
  const garderRecues = React.useCallback((lists) => {
    recuesRef.current = lists;
    garderListesRecues(lists);
  }, []);
  // Copie de l'appareil affichée avant la réponse du serveur, avec les opérations pas encore parties.
  const reprendreRecues = React.useCallback(async () => {
    const gardees = await lireListesRecues();
    if (!gardees || recuesRef.current !== null) return;
    const { lots } = await lireFile();
    if (recuesRef.current !== null) return; // le serveur a répondu entre-temps
    recuesRef.current = gardees;
    opsEnAttenteRef.current = lots.length > 0;
    setSharedLists(reappliquerFile(gardees, lots));
  }, []);

  // Charge les listes partagées avec moi (si connecté), au focus de l'écran et après une connexion faite par-dessus.
  const chargerCompte = React.useCallback(() => {
    let alive = true;
    (async () => {
      try {
        const tok = await getTokens();
        if (alive) setIsLoggedIn(!!tok);
        if (!tok) { recuesRef.current = null; effacerListesRecues(); maVersionRef.current = null; if (alive) { setSharedLists([]); setViewingShareId(null); setMembres([]); setGranted({ accepted: [], pending: [], count: 0 }); } return; }
        // Connexion faite depuis un autre écran : « Ma liste » du serveur est lue
        // avant tout envoi (reprendreMaListe).
        if (alive && hydrated.current && !serveurLuRef.current) reprendreMaListe();
        if (recuesRef.current === null) await reprendreRecues();
        // Lues ensemble, chacune affichée à son arrivée ; l'échec de l'une ne bloque pas l'autre.
        getSharedWithMe().then((res) => {
          if (alive && res && res.status) { garderRecues(res.data?.lists || []); setSharedLists(res.data?.lists || []); }
        }).catch(() => {});
        getGrantedShares().then((g) => {
          if (alive && g && g.status && g.data) {
            setGranted({ accepted: g.data.accepted || [], pending: g.data.pending || [], count: g.data.count || 0 });
          }
        }).catch(() => {});
      } catch {}
    })();
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(chargerCompte);
  useEffect(() => {
    let fin = null;
    const sub = DeviceEventEmitter.addListener('AUTH_OK', () => { if (fin) fin(); fin = chargerCompte(); });
    return () => { sub.remove(); if (fin) fin(); };
  }, [chargerCompte]);

  // Rafraîchissement en direct : toutes les 15 s, écran affiché ET app au premier plan, la liste
  // reçue (modifications de son propriétaire et des autres invités) et « Ma liste » (celles de
  // mes invités). Pas pendant l'envoi d'une modification d'une liste reçue (affichage immédiat gardé).
  const [ecranVisible, setEcranVisible] = useState(false);
  useFocusEffect(React.useCallback(() => {
    setEcranVisible(true);
    return () => setEcranVisible(false);
  }, []));
  const opsPartageEnCoursRef = React.useRef(0);
  // Opérations de listes reçues gardées hors connexion (lib/fileEnvois.js) : tant qu'il en reste, les
  // nouvelles passent derrière elles (ordre gardé) et l'affichage immédiat n'est pas écrasé.
  const opsEnAttenteRef = React.useRef(false);
  // Numéro de la dernière modification faite ici : une lecture partie avant elle est ignorée.
  const numeroOpsRef = React.useRef(0);
  // false : réponse ignorée ou illisible, à relire.
  const rafraichirPartages = React.useCallback(async () => {
    try {
      const numero = numeroOpsRef.current;
      const res = await getSharedWithMe();
      if (opsPartageEnCoursRef.current > 0 || opsEnAttenteRef.current || numero !== numeroOpsRef.current) return false;
      if (res && res.status) {
        const lists = res.data?.lists || [];
        garderRecues(lists);
        setSharedLists(prev => (JSON.stringify(prev) === JSON.stringify(lists) ? prev : lists));
        return true;
      }
    } catch {}
    return false;
  }, [garderRecues]);
  useEffect(() => {
    if (!ecranVisible || !isLoggedIn) return undefined;
    let etat = AppState.currentState;
    let tic = 0;
    const iv = setInterval(() => {
      if (etat !== 'active') return;
      // Échecs de synchro à la suite : 15 s, puis 30 s, puis 60 s entre deux essais (le retour du
      // réseau et le retour sur l'écran relancent tout de suite).
      tic += 1;
      const pas = Math.min(4, 2 ** Math.min(2, echecsSynchroRef.current));
      if (tic % pas !== 0) return;
      // Modification gardée après une erreur passagère du serveur (réseau resté actif) : renvoyée ici.
      if (opsEnAttenteRef.current) rejouerEnvoisRef.current(false);
      // Aucune liste reçue : relues une fois sur quatre (60 s).
      if (recuesRef.current?.length !== 0 || tic % 4 === 0) rafraichirPartages();
      // « Ma liste » du serveur pas encore lue (reprise refusée) : la reprise est retentée.
      if (serveurLuRef.current) synchroRef.current();
      else if (hydrated.current) reprendreMaListe();
    }, RAFRAICHISSEMENT_MS);
    const sub = AppState.addEventListener('change', (e) => { etat = e; });
    return () => { clearInterval(iv); sub.remove(); };
  }, [ecranVisible, isLoggedIn, rafraichirPartages]); // eslint-disable-line react-hooks/exhaustive-deps

  // Liste en direct : ce que les autres cochent, ajoutent ou se confient apparaît en 3 s environ.
  // Dernière version de « Ma liste » lue ou écrite ici (null = pas encore lue).
  const maVersionRef = React.useRef(null);
  const noterMaVersion = (rep) => { const v = lireVersion(rep); if (v !== undefined) maVersionRef.current = v; };
  useListeDirecte(ecranVisible && isLoggedIn && (sharedLists.length > 0 || granted.accepted.length > 0 || membres.length > 0), {
    occupe: () => opsPartageEnCoursRef.current > 0 || opsEnAttenteRef.current,
    lireConnu: () => ({ mine: serveurLuRef.current && activeListIdRef.current === DEFAULT_LIST_ID ? maVersionRef.current : null, listes: recuesRef.current || [] }),
    onMaListe: () => synchroRef.current(),
    onRecues: rafraichirPartages,
    onAcces: () => { rechargerAcces(); synchroRef.current(); },
  });

  // Notification « un article vous est confié » touchée : la liste de cette personne s'ouvre dès qu'elle est lue.
  const monId = membres.length > 0 ? membres[0].id : sharedLists[0]?.me;
  const ouvrirListeConfiee = React.useCallback(() => {
    const owner = listeConfieeAOuvrir();
    if (owner == null) return;
    // Article confié par un invité dans ma propre liste : « Ma liste » s'affiche.
    if (monId != null && String(monId) === owner) {
      oublierListeConfiee();
      switchOwnListRef.current(DEFAULT_LIST_ID);
      return;
    }
    const recue = (recuesRef.current || []).find(x => x && x.owner && String(x.owner.id) === owner);
    if (!recue) return;
    // Article ajouté dans une liste nommée : celle-là s'ouvre, sinon la « Ma liste » de la personne.
    const nommee = listeNommeeAOuvrir();
    const l = (nommee && listesRecues([recue]).find(x => x.share_id === `${recue.share_id}:${nommee}`)) || recue;
    oublierListeConfiee();
    // Feuille d'un article de la liste quittée : fermée, elle agirait sur la mauvaise liste.
    if (String(viewingShareIdRef.current) !== String(l.share_id) && ['edition', 'confier'].includes(feuilleActiveRef.current)) fermerFeuille();
    setViewingShareId(l.share_id);
  }, [monId]);
  useEffect(() => { if (ecranVisible) ouvrirListeConfiee(); }, [ecranVisible, sharedLists, ouvrirListeConfiee]);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(EVENEMENT_LISTE_CONFIEE, () => {
      ouvrirListeConfiee();
      // Liste rejointe à l'instant, pas encore connue ici : relue tout de suite.
      if (listeConfieeAOuvrir() != null) {
        rafraichirPartages();
        // Première personne qui accepte : je ne sais pas encore que cette liste est la mienne.
        if (monId == null) getMyList().then(noterMembres).catch(() => {});
      }
    });
    return () => sub.remove();
  }, [ouvrirListeConfiee, rafraichirPartages, monId, noterMembres]);

  // Liste rejointe par un lien d'invitation : « Me prévenir » est proposé ici, une fois la fenêtre d'invitation partie.
  const [partagesAcceptes, setPartagesAcceptes] = useState(0);
  useEffect(() => {
    if (!ecranVisible || !isLoggedIn) return undefined;
    const voir = () => { if (prendrePartageAccepte()) setPartagesAcceptes((n) => n + 1); };
    voir();
    const sub = DeviceEventEmitter.addListener(EVENEMENT_LISTE_CONFIEE, voir);
    return () => sub.remove();
  }, [ecranVisible, isLoggedIn]);

  // Fenêtre « Partage de listes » refermée : une liste acceptée apparaît tout de suite.
  const demandesOuvertes = partage.shareRequestsVisible;
  const demandesOuvertesAvant = React.useRef(demandesOuvertes);
  useEffect(() => {
    const etaitOuverte = demandesOuvertesAvant.current;
    demandesOuvertesAvant.current = demandesOuvertes;
    if (!etaitOuverte || demandesOuvertes || !isLoggedIn) return;
    let alive = true;
    (async () => {
      try {
        const res = await getSharedWithMe();
        if (alive && res && res.status) { garderRecues(res.data?.lists || []); setSharedLists(res.data?.lists || []); }
      } catch {}
    })();
    return () => { alive = false; };
  }, [demandesOuvertes, isLoggedIn]);
  const demandesOuvertesPourProfil = React.useRef(demandesOuvertes);
  useEffect(() => {
    const etaitOuverte = demandesOuvertesPourProfil.current;
    demandesOuvertesPourProfil.current = demandesOuvertes;
    if (!etaitOuverte || demandesOuvertes || !depuisProfilRef.current) return;
    depuisProfilRef.current = false;
    allerA(navigation, 'profile');
  }, [demandesOuvertes, navigation]);

  // Synchronise « Ma liste » (la liste par défaut) vers le serveur pour le partage.
  // IMPORTANT : seule la liste par défaut est partagée. Les listes nommées
  // supplémentaires restent privées/locales — on ne pousse JAMAIS leur contenu
  // vers le slot serveur unique, sinon basculer/créer une liste écraserait ou
  // viderait ce que voient les personnes avec qui « Ma liste » est partagée.
  useEffect(() => {
    if (!hydrated.current) return;
    if (activeListId !== DEFAULT_LIST_ID) return;
    // Jamais d'envoi avant d'avoir lu la liste du serveur : un téléphone neuf
    // (liste locale vide) écraserait celle du compte.
    if (!serveurLuRef.current) return;
    const tm = setTimeout(() => { synchroRef.current(); }, 1500);
    return () => clearTimeout(tm);
  }, [items, activeListId]);

  const hydrated = React.useRef(false);
  const externalReload = React.useRef(false); // un rechargement (ajout depuis Menus) a déjà eu lieu
  // « Ma liste » du serveur lue (connecté) : l'envoi vers le serveur est permis.
  const serveurLuRef = React.useRef(false);
  // Articles en mémoire (lus par la synchro, qui tourne après un délai).
  const itemsRef = React.useRef(items);
  itemsRef.current = items;
  // Résultat d'une fusion avec le serveur appliqué à « Ma liste » en mémoire. Si la liste a
  // bougé entre-temps, les changements faits depuis `depart` sont rejoués sur la fusion.
  const appliquerFusion = React.useCallback((depart, fusion) => {
    if (activeListIdRef.current !== DEFAULT_LIST_ID) return;
    setItems(prev => {
      const next = prev === depart ? fusion : fusionnerSynchro(prev, fusion, depart);
      return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
    });
  }, []);
  // Synchro de « Ma liste » avec le serveur (après une modification, et toutes les 15 s écran
  // ouvert pour voir les modifications des invités). Deux appareils ou un invité : la liste du
  // serveur est relue et fusionnée article par article avant l'envoi. Serveur récent : l'envoi
  // porte la version lue (base_version) ; refus 409 = quelqu'un a écrit entre-temps, on
  // fusionne (union par nom, l'état barré le plus récent gagne) et on renvoie.
  // État affiché sous le nom de la liste : « Synchronisation… » seulement pendant un envoi
  // (pas à chaque relecture des 15 s), « Hors ligne » si le serveur ne répond pas.
  const synchroEnCoursRef = React.useRef(false);
  const synchroARefaireRef = React.useRef(false);
  // Envoi de « Ma liste » impossible (hors connexion) : noté, puis relancé au retour du réseau.
  const synchroEnAttenteRef = React.useRef(false);
  // Échecs de synchro à la suite (espacement du rafraîchissement des 15 s).
  const echecsSynchroRef = React.useRef(0);
  // Toujours réécrit : le rejeu de la file efface le drapeau avant sa synchro, un échec doit le reposer.
  const noterSynchroEnAttente = () => {
    synchroEnAttenteRef.current = true;
    echecsSynchroRef.current += 1;
    marquerSynchroMaListe(true).catch(() => {});
  };
  const effacerSynchroEnAttente = () => {
    echecsSynchroRef.current = 0;
    if (!synchroEnAttenteRef.current) return;
    synchroEnAttenteRef.current = false;
    marquerSynchroMaListe(false).catch(() => {});
  };
  const synchroniserMaListe = React.useCallback(async () => {
    if (!hydrated.current || activeListIdRef.current !== DEFAULT_LIST_ID || !serveurLuRef.current) return;
    if (synchroEnCoursRef.current) { synchroARefaireRef.current = true; return; }
    synchroEnCoursRef.current = true;
    synchroARefaireRef.current = false;
    try {
      const tok = await getTokens();
      if (!tok) return;
      const instantane = itemsRef.current;
      const r = await getMyList();
      const srv = (r && r.status !== false && r.data && Array.isArray(r.data.items)) ? r.data.items : null;
      if (!srv) { setEtatSynchro('erreur'); noterSynchroEnAttente(); return; } // serveur illisible ou injoignable : rien n'est envoyé, refait au retour du réseau
      // Liste modifiée ou changée pendant la lecture : refaite juste après.
      if (activeListIdRef.current !== DEFAULT_LIST_ID) return;
      if (itemsRef.current !== instantane) { synchroARefaireRef.current = true; return; }
      noterMembres(r);
      noterMaVersion(r);
      const base = await loadSyncBase();
      let fusion = fusionnerSynchro(instantane, srv, base);
      let vueServeur = srv;
      if (!memeContenuListe(fusion, srv)) {
        setEtatSynchro('envoi');
        let env = await syncMyList(fusion, '', lireVersion(r));
        for (let essai = 0; essai < 2 && estConflitVersion(env); essai += 1) {
          fusion = fusionConflit(fusion, env.data.items, vueServeur);
          vueServeur = env.data.items;
          env = await syncMyList(fusion, '', lireVersion(env));
        }
        // Encore en conflit (liste modifiée en même temps ailleurs) : en attente, nouvel essai dans 5 s.
        if (estConflitVersion(env)) {
          setEtatSynchro('attente');
          noterSynchroEnAttente();
          setTimeout(() => { synchroRef.current(); }, 5000);
          return;
        }
        // Envoi refusé : noté en attente, refait au retour du réseau ou au prochain rafraîchissement.
        if (!env || env.status === false) { setEtatSynchro('erreur'); noterSynchroEnAttente(); return; }
        noterMaVersion(env);
      }
      // Autre liste ouverte pendant l'envoi : le résultat va dans la copie de « Ma liste », AVANT la
      // base (sinon la synchro suivante supprimerait du serveur les ajouts d'un proche).
      const ecrireHorsEcran = async () => {
        if (persistanceRef.current.enAttente() === DEFAULT_LIST_ID) await persistanceRef.current.vider();
        return fusionnerMaListeHorsEcran(instantane, fusion);
      };
      const horsEcran = activeListIdRef.current !== DEFAULT_LIST_ID;
      if (horsEcran && !(await ecrireHorsEcran())) return;
      await saveSyncBase(fusion, base);
      // Liste changée pendant l'écriture de la base.
      if (!horsEcran && activeListIdRef.current !== DEFAULT_LIST_ID) await ecrireHorsEcran();
      setEtatSynchro('ok');
      effacerSynchroEnAttente();
      appliquerFusion(instantane, fusion);
    } catch { setEtatSynchro('erreur'); noterSynchroEnAttente(); } finally {
      synchroEnCoursRef.current = false;
      if (synchroARefaireRef.current) {
        synchroARefaireRef.current = false;
        setTimeout(() => { synchroRef.current(); }, 300);
      }
    }
  }, [appliquerFusion]); // eslint-disable-line react-hooks/exhaustive-deps
  const synchroRef = React.useRef(synchroniserMaListe);
  synchroRef.current = synchroniserMaListe;
  // Connecté : première lecture de « Ma liste » du serveur. La liste de l'appareil et celle
  // du compte sont FUSIONNÉES (union par nom et unité, quantité max ; article par article
  // si une synchro a déjà eu lieu), puis le résultat est envoyé. Une liste locale non vide
  // n'écrase donc plus celle du compte. L'envoi n'est permis qu'après cette lecture.
  const reprendreMaListe = React.useCallback(async () => {
    try {
      const tok = await getTokens();
      if (!tok) return;
      const act = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
      const locale = await loadListItems(DEFAULT_LIST_ID, act);
      if (!locale.ok) return; // illisible : ni reprise ni envoi
      const r = await getMyList();
      const srv = (r && r.status !== false && r.data && Array.isArray(r.data.items))
        ? r.data.items.filter(it => it && typeof it === 'object' && !Array.isArray(it)) : null;
      if (!srv) { setEtatSynchro('erreur'); noterSynchroEnAttente(); return; } // serveur injoignable : pas d'envoi (la liste du compte est gardée), refait au retour du réseau
      // Relue après la réponse : un ajout fait pendant la lecture est pris en compte.
      const encore = await loadListItems(DEFAULT_LIST_ID, act);
      if (!encore.ok) return;
      const base = await loadSyncBase();
      let fusion = fusionnerSynchro(encore.items, srv, base);
      let vueServeur = srv;
      noterMembres(r);
      noterMaVersion(r);
      // Résultat écrit sur l'appareil et à l'écran ; `avant` : la version dont il part.
      const poser = async (avant) => {
        const payload = JSON.stringify(fusion);
        if (payload === JSON.stringify(avant)) return;
        await AsyncStorage.setItem(listItemsKey(DEFAULT_LIST_ID), payload);
        const actNow = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
        if (actNow === DEFAULT_LIST_ID) {
          await AsyncStorage.setItem(KEY_ITEMS, payload);
          if (activeListIdRef.current === DEFAULT_LIST_ID) {
            const depart = itemsRef.current;
            const cible = fusion;
            setItems(prev => {
              if (prev === depart && JSON.stringify(prev) === JSON.stringify(avant)) return cible;
              return fusionnerSynchro(prev, cible, avant);
            });
          }
        }
      };
      await poser(encore.items);
      if (!memeContenuListe(fusion, srv)) {
        const envoyee = fusion;
        let env = await syncMyList(fusion, '', lireVersion(r));
        for (let essai = 0; essai < 2 && estConflitVersion(env); essai += 1) {
          fusion = fusionConflit(fusion, env.data.items, vueServeur);
          vueServeur = env.data.items;
          env = await syncMyList(fusion, '', lireVersion(env));
        }
        // Modifiée ailleurs en même temps : en attente, la reprise est refaite.
        if (estConflitVersion(env)) { setEtatSynchro('attente'); noterSynchroEnAttente(); return; }
        // Envoi refusé : noté en attente, la reprise est refaite (retour du réseau, rafraîchissement, focus).
        if (!env || env.status === false) { setEtatSynchro('erreur'); noterSynchroEnAttente(); return; }
        noterMaVersion(env);
        await poser(envoyee); // ajouts venus du compte pendant un conflit
      }
      await saveSyncBase(fusion);
      serveurLuRef.current = true;
      setEtatSynchro('ok');
      effacerSynchroEnAttente();
    } catch { setEtatSynchro('erreur'); noterSynchroEnAttente(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Une écriture venue d'ailleurs (onglet Menus) recharge la liste active depuis le stockage.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('LISTS_UPDATED', async () => {
      try {
        const act = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
        const r = await loadListItems(act, act);
        if (!r.ok) return;
        if (!hydrated.current) externalReload.current = true;
        // Listes nommées reçues du compte : registre relu (nouvelles listes, noms, suppressions).
        try {
          const reg = JSON.parse((await AsyncStorage.getItem(KEY_LISTS)) || 'null');
          if (Array.isArray(reg) && reg.length > 0) setMyLists(prev => (JSON.stringify(prev) === JSON.stringify(reg) ? prev : reg));
        } catch {}
        if (activeListIdRef.current !== act) setActiveListId(act);
        // Écriture différée de cette liste encore en attente : le stockage n'a pas les dernières
        // saisies. Elles sont gardées, fusionnées avec ce qui vient d'être écrit ailleurs (base :
        // la dernière version écrite par cet écran).
        const attente = persistanceRef.current ? persistanceRef.current.enAttente() : null;
        if (hydrated.current && attente !== null && attente === act && activeListIdRef.current === act) {
          const ecrit = dernierStockeRef.current;
          const base = ecrit && ecrit.id === act ? ecrit.items : null;
          setItems(prev => fusionnerSynchro(prev, r.items, base));
        } else {
          setItems(r.items);
        }
        setListeLue(true);
      } catch {}
    });
    return () => sub.remove();
  }, []);
  // Listes nommées sur le compte : fusion avec celles du compte après chaque changement de listes
  // ou d'articles (envoi différé), à la reprise et quand le compte en reçoit de nouvelles.
  const listesCompteRef = React.useRef(null);
  const reconcilierTache = React.useRef(null);
  const fusionnerListesCompte = React.useCallback(async () => {
    const r = await reconcilierListes();
    if (r && r.changed) DeviceEventEmitter.emit('LISTS_UPDATED');
  }, []);
  useEffect(() => {
    if (!hydrated.current || viewingShareId != null) return;
    if (listesCompteRef.current) clearTimeout(listesCompteRef.current);
    listesCompteRef.current = setTimeout(() => { listesCompteRef.current = null; fusionnerListesCompte(); }, 2000);
    return () => { if (listesCompteRef.current) { clearTimeout(listesCompteRef.current); listesCompteRef.current = null; } };
  }, [items, myLists, activeListId, viewingShareId, fusionnerListesCompte]);
  useEffect(() => onMenusRemoteChange(({ keys }) => {
    if (Array.isArray(keys) && keys.includes('listes') && hydrated.current) fusionnerListesCompte();
  }), [fusionnerListesCompte]);
  useEffect(() => { (async () => {
    let lisible = true;
    try {
      // Registre de MES listes (migration : crée 'default' si absent). Registre
      // illisible : repli sur la liste par défaut, sans écrire par-dessus.
      let lists = null;
      let registreLisible = true;
      // Registre et liste active lus en parallèle (lectures indépendantes).
      const [brutListes, brutActive] = await Promise.all([
        AsyncStorage.getItem(KEY_LISTS).catch(e => ({ erreur: e })),
        AsyncStorage.getItem(KEY_ACTIVE_LIST).catch(e => ({ erreur: e })),
      ]);
      try {
        if (brutListes && brutListes.erreur) throw brutListes.erreur;
        lists = JSON.parse(brutListes || 'null');
      }
      catch { lists = null; registreLisible = false; }
      if (!Array.isArray(lists) || lists.length === 0) {
        lists = [{ id: DEFAULT_LIST_ID, name: '' }];
        if (registreLisible) await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(lists));
      }
      setMyLists(lists);
      if (brutActive && brutActive.erreur) throw brutActive.erreur;
      let active = brutActive || DEFAULT_LIST_ID;
      if (!lists.some(l => l.id === active)) active = DEFAULT_LIST_ID;
      const dem = demandeListeRef.current;
      let bascule = false;
      if (dem && dem.n !== demandeListeTraiteeRef.current) {
        demandeListeTraiteeRef.current = dem.n;
        if (dem.id !== active && lists.some(l => l.id === dem.id)) {
          // L'ancienne active est d'abord lue (migration de SG_ITEMS vers sa clé)
          // avant que le miroir ne prenne la liste demandée.
          const ancienne = await loadListItems(active, active);
          if (ancienne.ok) {
            active = dem.id;
            bascule = true;
            await AsyncStorage.setItem(KEY_ACTIVE_LIST, active);
          }
        }
      }
      setActiveListId(active);
      // Articles de la liste active — KEY_ITEMS reste le miroir de l'active (compat panier)
      const { ok, items: parsed } = await loadListItems(active, active);
      // Liste illisible : rien n'est affiché ni écrit par-dessus (hydrated reste faux).
      lisible = ok;
      if (ok && (bascule || !externalReload.current)) setItems(parsed);
      // Avec les articles, pas après : un ajout fait juste après l'affichage est enregistré.
      if (ok) hydrated.current = true;
      setListeLue(true);
      if (ok && (bascule || !externalReload.current)) await AsyncStorage.setItem(KEY_ITEMS, JSON.stringify(parsed));
    } catch {}
    setListeLue(true);
    if (!lisible) return;
    hydrated.current = true;
    reprendreMaListe();
    // Fusion avec les listes du compte : après l'affichage (charge le stockage des menus), annulée au démontage.
    reconcilierTache.current = InteractionManager.runAfterInteractions(() => {
      reconcilierTache.current = null;
      reconcilierListes().then(r => { if (r && r.changed) DeviceEventEmitter.emit('LISTS_UPDATED'); }).catch(() => {});
    });
  })(); return () => { if (reconcilierTache.current) { reconcilierTache.current.cancel(); reconcilierTache.current = null; } }; }, []);
  // Déconnexion ou suppression du compte : les listes ont été effacées de
  // l'appareil, on vide aussi celles affichées en mémoire.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('USER_DATA_CLEARED', () => {
      recommencerSerie();
      serveurLuRef.current = false;
      persistanceRef.current.annuler();
      setHistorique([]);
      setEtatSynchro(null);
      setMyLists([{ id: DEFAULT_LIST_ID, name: '' }]);
      setActiveListId(DEFAULT_LIST_ID);
      setItems([]);
      setSharedLists([]);
      setListesPartagees(null);
      setViewingShareId(null);
      setGranted({ accepted: [], pending: [], count: 0 });
      setMembres([]);
      maVersionRef.current = null;
      setIsLoggedIn(false);
      shareCache.current.clear();
    });
    return () => sub.remove();
  }, []);
  // Un autre compte s'est connecté après une session expirée : ses listes remplacent celles du précédent,
  // déjà mises de côté sur l'appareil (lib/changementCompte.js).
  useEffect(() => {
    let minuteur = null;
    const sub = DeviceEventEmitter.addListener(EVENEMENT_CHANGEMENT_COMPTE, async () => {
      recommencerSerie();
      serveurLuRef.current = false;
      hydrated.current = false;
      persistanceRef.current.annuler();
      shareCache.current.clear();
      recuesRef.current = null;
      maVersionRef.current = null;
      setMembres([]);
      oublierListeConfiee();
      let lists = null;
      let active = DEFAULT_LIST_ID;
      let lus = { ok: true, items: [] };
      try {
        lists = JSON.parse((await AsyncStorage.getItem(KEY_LISTS)) || 'null');
        active = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
        lus = await loadListItems(active, active);
      } catch {}
      if (!Array.isArray(lists) || !lists.some(l => l && l.id === active)) {
        lists = [{ id: DEFAULT_LIST_ID, name: '' }];
        active = DEFAULT_LIST_ID;
        lus = { ok: true, items: [] };
      }
      setHistorique(await loadHistorique());
      setEtatSynchro(null);
      setSharedLists([]);
      setListesPartagees(null);
      setViewingShareId(null);
      setGranted({ accepted: [], pending: [], count: 0 });
      setMyLists(lists);
      setActiveListId(active);
      setItems(lus.items || []);
      if (!lus.ok) return;
      hydrated.current = true;
      // Événement émis avant l'enregistrement des jetons : le compte est lu une fois la connexion finie.
      minuteur = setTimeout(() => { if (!serveurLuRef.current) reprendreMaListe(); }, 1500);
    });
    return () => { sub.remove(); if (minuteur) clearTimeout(minuteur); };
  }, [reprendreMaListe]);
  // Recharge la liste active depuis le stockage SEULEMENT si sa valeur diffère de celle
  // écrite en dernier par cet écran (et de l'état en mémoire).
  const dernierEcritRef = React.useRef(null);
  const rechargerSiChange = async () => {
    if (!hydrated.current || viewingShareIdRef.current != null) return;
    // Écriture différée en attente : le stockage n'est pas encore à jour, rien à relire.
    if (persistanceRef.current && persistanceRef.current.enAttente() !== null) return;
    try {
      const s = await AsyncStorage.getItem(KEY_ITEMS);
      if (!s || s === dernierEcritRef.current || s === JSON.stringify(itemsRef.current)) return;
      const act = activeListIdRef.current;
      const r = await loadListItems(act, act);
      if (!r.ok || activeListIdRef.current !== act) return;
      setItems(prev => (JSON.stringify(prev) === JSON.stringify(r.items) ? prev : r.items));
    } catch {}
  };
  const rechargerSiChangeRef = React.useRef(rechargerSiChange);
  rechargerSiChangeRef.current = rechargerSiChange;
  // Persist only after the initial load — otherwise the empty initial state
  // overwrites the saved list on every cold start.
  // Écriture différée de 300 ms (une rafale de modifications = une écriture), écrite tout de
  // suite quand l'app passe en arrière-plan, quand l'écran est quitté et avant une bascule.
  const persistanceRef = React.useRef(null);
  // Dernière version écrite par cet écran ({ id, items }) : base de fusion d'un rechargement externe.
  const dernierStockeRef = React.useRef(null);
  // Échec d'écriture (disque plein) : signalé une fois, jusqu'à la prochaine écriture réussie.
  const echecEcritureSignaleRef = React.useRef(false);
  const surEchecEcritureRef = React.useRef(() => {});
  surEchecEcritureRef.current = () => {
    if (echecEcritureSignaleRef.current) return;
    echecEcritureSignaleRef.current = true;
    Alert.alert(t('listScreen.nonEnregistre'));
  };
  if (!persistanceRef.current) {
    persistanceRef.current = creerPersistanceDifferee(
      300,
      async (id, its) => {
        await persistActiveItems(id, its);
        dernierStockeRef.current = { id, items: its };
        echecEcritureSignaleRef.current = false;
      },
      () => surEchecEcritureRef.current(),
    );
  }
  useEffect(() => {
    if (!hydrated.current) return;
    dernierEcritRef.current = JSON.stringify(Array.isArray(items) ? items : []);
    persistanceRef.current.planifier(activeListId, items); // canonique de l'active + miroir (compat panier)
  }, [items, activeListId]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') persistanceRef.current.vider();
      // App quittée : « Annuler » se ferme, les achats effacés sont notés tout de suite.
      if (etat === 'background') { achetesEffaces.confirmer(); setAnnulation(sansAchetes); }
    });
    return () => { sub.remove(); persistanceRef.current.vider(); };
  }, []);

  const viderSaisie = React.useCallback(() => persistanceRef.current.vider(), []);

  // Reload items when returning to this tab (e.g. after adding to cart crosses them off)
  useFocusEffect(React.useCallback(() => {
    const dem = demandeListeRef.current;
    if (dem && dem.n !== demandeListeTraiteeRef.current) {
      // Premier chargement en cours : il ouvre lui-même la liste demandée.
      if (!hydrated.current) return;
      demandeListeTraiteeRef.current = dem.n;
      const autre = dem.id !== activeListIdRef.current || viewingShareIdRef.current != null;
      if (autre && myListsRef.current.some(l => l.id === dem.id)) {
        switchOwnListRef.current(dem.id);
        return;
      }
    }
    // Plus de relecture systématique : la liste en mémoire n'est remplacée que si la
    // valeur stockée a changé ailleurs (ajout au panier qui raye, onglet Menus).
    rechargerSiChangeRef.current();
    // Écran quitté : l'écriture en attente part tout de suite (panier, Menus la relisent).
    // « Annuler » se ferme aussi : Menus doit voir les achats effacés.
    return () => { persistanceRef.current.vider(); achetesEffaces.confirmer(); setAnnulation(sansAchetes); };
  }, [achetesEffaces]));
  // Ajout au panier (articles rayés) ou écriture venue d'ailleurs : recharge explicite.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('CART_UPDATED', () => { rechargerSiChangeRef.current(); });
    return () => sub.remove();
  }, []);

  // Ajout depuis le champ de l'en-tête : vrai si quelque chose a été ajouté.
  const addFromInput = (texte, garderClavier) => {
    const parsed = parseMulti(texte, langueListe);
    if (parsed.length === 0) return false;
    ajouterArticles(parsed);
    if (!garderClavier) Keyboard.dismiss();
    return true;
  };
  // Ajout d'articles { name, qty, unit } : dans ma liste, ou dans la liste reçue modifiable.
  // `fete` : ligne éclairée, un son et une vibration (coupés pour un texte partagé depuis une autre app).
  const ajouterArticles = (recus, fete = true) => {
    if (!recus || recus.length === 0) return;
    const listeVide = !partageEditable && itemsRef.current.length === 0;
    const ajouts = reprendreNoms(recus, partageEditable ? sourceRef.current : itemsRef.current, langueListe);
    if (partageEditable) {
      const ops = opsAjout(sourceRef.current, ajouts);
      ops.forEach(o => oublierQtePartage(activeShared.share_id, o.item.name));
      envoyerOpsPartage(ops);
    } else if (!readOnly) {
      setItems(prev => fusionnerArticles(prev, ajouts));
    } else return;
    // Dernier article ajouté : montré à l'écran (jamais caché sous le bouton du bas).
    const dernier = ajouts[ajouts.length - 1];
    if (dernier && dernier.name) aMontrerRef.current = { nom: nomNormalise(dernier.name), n: 0 };
    const jamaisAjoute = listeVide && historiqueRef.current.length === 0;
    noterHistorique(ajouts.map(a => a.name));
    noterArticleListe(jamaisAjoute);
    if (fete) feterAjout(ajouts);
  };
  // Ajout fait par la personne : un seul « plop » et une seule vibration, même pour plusieurs articles.
  // Jamais appelé pour un article reçu par partage ou par synchro.
  const [ajoutsRecents, setAjoutsRecents] = useState(null);
  const mouvementReduit = useMouvementReduit();
  const feterAjout = (ajouts) => {
    const lot = lotAjouts(ajouts);
    if (!lot) return;
    setAjoutsRecents(lot);
    leger();
    jouerSon('plop');
  };

  // --- Code-barres (expo-camera), dictée (expo-speech-recognition), texte partagé vers l'app ---
  // Modules natifs par lib/natif : sur un binaire qui ne les a pas, boutons cachés et rien ne se passe.
  // La dictée elle-même (micro, texte entendu dans le champ) vit dans EnteteListe.
  // Disponibilité lue une fois (elle ne change pas pendant la vie de l'écran).
  const scanCodePossible = useMemo(() => cameraDisponible(), []);
  const dicteePossible = useMemo(() => dicteeDisponible(), []);
  const [scanCodeOuvert, setScanCodeOuvert] = useState(false);
  // Scanner monté à la première ouverture seulement (il reste ensuite monté pour sa fermeture animée).
  const [scanDejaOuvert, setScanDejaOuvert] = useState(false);
  useEffect(() => { if (scanCodeOuvert) setScanDejaOuvert(true); }, [scanCodeOuvert]);
  const ajouterArticlesRef = React.useRef(ajouterArticles);
  ajouterArticlesRef.current = ajouterArticles;
  // Recherche globale (loupe de l'en-tête) : chargée à la première ouverture seulement (elle tire les recettes
  // et les exercices), puis gardée pour sa fermeture animée.
  const [rechercheOuverte, setRechercheOuverte] = useState(false);
  const rechercheRef = React.useRef(null);
  if (rechercheOuverte && !rechercheRef.current) rechercheRef.current = require('../../components/RechercheGlobale').default;
  const RechercheGlobale = rechercheRef.current;
  // Les feuilles attendent que la recherche ou le scanner soient refermés (ex. photo lue pendant une recherche).
  const feuillePossible = useFenetreLibre(rechercheOuverte || scanCodeOuvert);
  // Onglet quitté (notification, lien) : la recherche ne reste pas par-dessus l'écran demandé.
  useFocusEffect(React.useCallback(() => () => setRechercheOuverte(false), []));
  // Article touché dans la recherche : ajouté à la liste affichée (jamais par le stockage, qu'une écriture
  // différée ou la synchro de cet écran pourrait recouvrir).
  const ajouterDepuisRecherche = (nom) => {
    if (!peutAjouter) return 'partagee';
    if (!hydrated.current) return 'illisible';
    ajouterArticles([{ name: nom, qty: 1, unit: 'u' }]);
    return 'ok';
  };
  // Produit reconnu : catalogue des boutiques en cache, sinon Open Food Facts, sinon saisie du nom.
  const surCodeBarres = async (code) => {
    let boutiques = peekShops('product_purchase');
    if (!boutiques) boutiques = await hydrateShops('product_purchase');
    const r = await produitDepuisCode(code, { boutiques, lang: langueListe });
    setScanCodeOuvert(false);
    if (r && r.nom) {
      ajouterArticlesRef.current([{ name: r.nom, qty: 1, unit: 'u' }]);
      return;
    }
    alerteApresFenetre(t('natif.scannerInconnuTitre'), t('natif.scannerInconnuMsg'), [
      { text: t('natif.annuler'), style: 'cancel' },
      { text: t('natif.scannerSaisir'), onPress: () => { try { enteteInputRef.current?.focus(); } catch {} } },
    ]);
  };
  // Fin de dictée : le texte entendu devient des articles (parseMulti).
  const surDicteeFinie = React.useCallback((dit) => {
    if (!dit || !dit.trim()) return;
    const ajouts = articlesDictes(dit, langueListe);
    if (ajouts.length > 0) ajouterArticlesRef.current(ajouts);
    else Alert.alert(t('natif.dicter'), t('natif.dicteeRien'));
  }, [langueListe, t]);
  // Texte partagé vers Pearl List depuis une autre app : ajouté à la liste, une fois la liste lue.
  // Liste reçue en lecture seule à l'écran : le texte reste en attente et Ma liste s'affiche, qui le reçoit.
  const peutAjouterPartage = !readOnly || partageEditable;
  useEffect(() => {
    if (!listeLue) return undefined;
    const prendre = () => {
      if (!peutAjouterPartage) {
        if (partageEnAttente('liste')) setViewingShareId(null);
        return;
      }
      if (!hydrated.current) return; // liste illisible : le texte reste en attente
      const d = prendrePartage('liste');
      if (!d || !d.texte) return;
      const ajouts = parseMulti(d.texte, langueListe);
      if (ajouts.length > 0) ajouterArticlesRef.current(ajouts, false);
    };
    prendre();
    return onPartage((d) => { if (d && d.type === 'liste') prendre(); });
  }, [listeLue, peutAjouterPartage, langueListe]);
  // Puce de suggestion : ajoutée avec la quantité tapée devant (« 3 poi » -> 3 × la puce),
  // les articles déjà tapés avant la virgule restent dans le champ (texte rendu à l'en-tête).
  const choisirPuce = (p, texte) => {
    const { avant, qty } = decouperSaisie(texte);
    ajouterArticles([{ name: p.name, qty: String(texte || '').trim() ? qty : 1, unit: 'u' }]);
    return avant ? avant + ', ' : '';
  };

  // --- Scan : photo lue par le serveur, articles proposés dans une feuille ---
  const ouvrirScan = () => { if (!readOnly && !scanBusy) setFeuilleActive('choixScan'); };
  const photoDeGalerie = async () => {
    const r = await choisirPhoto('galerie', SCAN_TAILLE_MAX);
    if (r.statut === 'ok') return r.uri;
    if (r.statut === 'refuse') Alert.alert(t('listScreen.scan'), t('photo.permission'));
    else if (r.statut !== 'annule') Alert.alert(t('listScreen.scan'), t('listScreen.scanImage'));
    return null;
  };
  const demanderConnexionScan = () => Alert.alert(t('listScreen.scanLoginTitle'), t('listScreen.scanLoginMsg'), [
    { text: t('listScreen.cancel'), style: 'cancel' },
    { text: t('auth.loginBtn'), onPress: () => DeviceEventEmitter.emit('OPEN_AUTH') },
  ]);
  const lancerScan = async (source) => {
    if (readOnly || scanBusy) return;
    // La lecture demande un compte : dit avant la photo, pas après.
    const tok = await getTokens();
    if (!tok?.access) { demanderConnexionScan(); return; }
    const uri = source === 'galerie' ? await photoDeGalerie() : await openCamera();
    if (!uri) return;
    setScanBusy(true);
    const res = await scanListPhoto(uri, langueListe);
    setScanBusy(false);
    if (res.error === 'login') { demanderConnexionScan(); return; }
    if (res.error) {
      const cle = { limit: 'scanLimit', image: 'scanImage', unavailable: 'scanUnavailable' }[res.error] || 'scanNetwork';
      Alert.alert(t('listScreen.scan'), t('listScreen.' + cle));
      return;
    }
    if (!res.items || res.items.length === 0) {
      Alert.alert(t('listScreen.scan'), t('listScreen.scanNothing'));
      return;
    }
    setScanArticles(res.items.map((a, i) => ({ ...a, key: String(i), on: true })));
    setFeuilleActive('scan');
  };
  // Ma Liste vide : les essentiels en un geste (noms dans la langue de l'app).
  const ajouterEssentiels = () => {
    if (readOnly) return;
    const ajouts = articlesEssentiels(t);
    if (ajouts.length === 0) return;
    setItems(prev => fusionnerArticles(prev, ajouts));
    feterAjout(ajouts);
  };
  const scanCoches = (scanArticles || []).filter(a => a.on);
  const ajouterScan = () => {
    const ajouts = scanCoches.map(({ name, qty, unit }) => ({ name, qty, unit }));
    if (ajouts.length > 0) {
      setItems(prev => fusionnerArticles(prev, ajouts));
      feterAjout(ajouts);
    }
    setScanArticles(null);
    fermerFeuille();
  };

  // Fonctions stables (mises à jour fonctionnelles) : la ligne mémoïsée ne se
  // redessine que si son article change.
  const onMinus = React.useCallback(id => setItems(prev => prev.map(it => it && it.id === id ? { ...it, qty: Math.max(1, (it.qty || 1) - 1) } : it)), []);
  const onPlus  = React.useCallback(id => setItems(prev => prev.map(it => it && it.id === id ? { ...it, qty: (it.qty || 1) + 1 } : it)), []);
  const setQty  = React.useCallback((id, q) => setItems(prev => prev.map(it => it && it.id === id ? { ...it, qty: q } : it)), []);
  const setUnit = React.useCallback((id, u) => setItems(prev => prev.map(it => it && it.id === id ? { ...it, unit: u } : it)), []);
  // Mini « − / + » de la ligne : un pas selon l'unité (1 pièce, 10 ou 100 g, 0,5 kg), jamais sous 1.
  const changerQteLigne = React.useCallback((item, sens) => {
    const id = item && item.id;
    setItems(prev => prev.map(it => {
      if (!it || it.id !== id) return it;
      const q = quantiteApres(it, sens);
      return q === it.qty ? it : { ...it, qty: q };
    }));
  }, []);
  const toggleSelected = React.useCallback(id => setSelection(prev => (prev ? basculerDansSelection(prev, id) : prev)), []);
  // Décoché : l'article redevient « à acheter » (selected: true, lu par Menus
  // pour préparer l'onglet Produits).
  // `crossedAt` : l'état barré le plus récent gagne lors d'une fusion de conflit (409).
  // Heure du geste qui a coché le DERNIER article (fête « liste terminée » seulement après ce geste, jamais au
  // chargement, à la synchro ni en annulant une suppression).
  const dernierGesteRef = React.useRef(0);
  const noterCoche = React.useCallback((estCible) => {
    const cible = (sourceRef.current || []).filter(Boolean).find(estCible);
    if (cible) noterSerie([cible.crossed ? { n: -1, quand: cible.crossedAt } : { n: 1 }]);
    const son = jouerCoche(sourceRef.current, estCible);
    dernierGesteRef.current = son === 'liste_terminee' ? Date.now() : 0;
    return son;
  }, [noterSerie]);
  const toggleCrossed  = React.useCallback(id => { setItems(prev => prev.map(it => it && it.id === id ? { ...it, crossed: !it.crossed, crossedAt: Date.now(), ...(it.crossed ? { selected: true } : {}) } : it)); }, []);
  // Bouton de coche d'une ligne : vibration (natif 1.0.18) puis bascule.
  const cocherLigne = React.useCallback((id, it) => { vibrerCoche(!!(it && it.crossed), noterCoche((x) => x.id === id)); toggleCrossed(id); }, [toggleCrossed, noterCoche]);

  const toggleSelectAll = () => {
    setSelection(toutCoche ? new Set() : new Set(activeItems.map(it => it.id)));
  };
  const toggleStrikeAll = () => {
    const v = !toutBarre;
    const quand = Date.now();
    // États d'avant, rendus par « Annuler » (5 s).
    const avant = new Map();
    (itemsRef.current || []).forEach(it => {
      if (it && it.id != null && !!it.crossed !== v) avant.set(it.id, { crossed: !!it.crossed, crossedAt: it.crossedAt, selected: it.selected });
    });
    setItems(prev => prev.map(it => it ? ({ ...it, crossed: v, crossedAt: it.crossed === v ? it.crossedAt : quand, ...(v ? {} : { selected: true }) }) : it));
    if (avant.size === 0) return;
    // Série : tout cocher compte aujourd'hui ; tout décocher retire chaque article de son jour. « Annuler » fait l'inverse.
    const coches = v ? [{ n: avant.size, quand }] : [...avant.values()].map((a) => ({ n: -1, quand: a.crossedAt }));
    noterSerie(coches);
    const listId = activeListIdRef.current;
    setAnnulation({
      message: t(v ? 'listScreen.toutCocheFait' : 'listScreen.toutDecocheFait', { count: avant.size }),
      n: Date.now(),
      restaurer: () => {
        if (listId !== activeListIdRef.current || viewingShareIdRef.current != null) return;
        noterSerie(coches.map((c) => ({ ...c, n: -c.n })));
        setItems(prev => prev.map(it => (it && it.id != null && avant.has(it.id) ? { ...it, ...avant.get(it.id) } : it)));
      },
    });
  };

  // Suppression immédiate d'articles avec « Annuler » (5 s, ordre d'origine rendu).
  const supprimerAvecAnnulation = (doitRetirer) => {
    if (readOnly) return;
    const { items: gardes, retires } = retirerArticles(itemsRef.current, doitRetirer);
    if (retires.length === 0) return;
    // Achetés venus des menus : les courses de la semaine ne les redemandent pas (noté une fois « Annuler » passé).
    achetesEffaces.effacer(activeListIdRef.current, retires.map((r) => r.item));
    setItems(gardes);
    setAnnulation({ retires, listId: activeListIdRef.current, n: Date.now() });
  };
  useEffect(() => {
    // « Annuler » n'est plus proposé pour une suppression : les achats effacés sont notés.
    if (!annulation || !annulation.retires) achetesEffaces.confirmer();
    if (!annulation) return undefined;
    const tm = setTimeout(() => setAnnulation(null), 5000);
    return () => clearTimeout(tm);
  }, [annulation, achetesEffaces]);
  useEffect(() => () => achetesEffaces.confirmer(), [achetesEffaces]);
  const annulerSuppression = () => {
    const a = annulation;
    setAnnulation(null);
    if (!a) return;
    // Liste partagée modifiable : l'annulation renvoie l'article au serveur.
    if (a.restaurer) { a.restaurer(); return; }
    if (a.listId !== activeListIdRef.current || viewingShareIdRef.current != null) return;
    achetesEffaces.annuler();
    setItems(prev => restaurerArticles(prev, a.retires));
  };
  // Autre liste affichée : plus d'annulation possible ni de mode sélection.
  useEffect(() => { setAnnulation(null); setSelection(null); setToutVoirAchetes(false); }, [activeListId, viewingShareId]);
  const supprimerSelection = () => {
    const sel = selection;
    if (sel) supprimerAvecAnnulation(it => sel.has(it.id) && !it.crossed);
    setSelection(null);
  };
  const finSelection = () => setSelection(null);

  // --- Liste reçue modifiable : opérations envoyées au serveur, affichées tout de suite ---
  const envoyerOpsPartage = async (ops, liste = activeShared) => {
    if (!partageModifiable(liste) || !liste.owner || liste.owner.id == null || !ops || ops.length === 0) return;
    // Le serveur prend MAX_OPS opérations à la fois : le reste part à la suite, dans l'ordre.
    if (ops.length > MAX_OPS) {
      for (let i = 0; i < ops.length; i += MAX_OPS) await envoyerOpsPartage(ops.slice(i, i + MAX_OPS), liste);
      return;
    }
    const shareId = String(liste.share_id);
    const lot = ops;
    numeroOpsRef.current += 1;
    const majListe = (fn) => setSharedLists(prev => prev.map(x => (String(x.share_id) === shareId ? fn(x) : x)));
    majListe(x => ({ ...x, items: appliquerOps(x.items, lot) }));
    // Des opérations attendent déjà le réseau : celle-ci passe derrière elles, dans l'ordre.
    if (opsEnAttenteRef.current) {
      await mettreOpsEnAttente(liste.owner.id, lot);
      rejouerEnvois(false);
      return;
    }
    opsPartageEnCoursRef.current += 1;
    let ok = false;
    let refus = false;
    let horsLigne = false;
    try {
      const r = await editSharedList(liste.owner.id, lot);
      const d = r && r.data && r.data.data;
      if (r && r.ok && d && Array.isArray(d.items)) {
        ok = true;
        const aJour = (x) => ({ ...x, items: d.items, version: typeof d.version === 'number' ? d.version : x.version });
        majListe(aJour);
        if (recuesRef.current) garderRecues(recuesRef.current.map(x => (String(x.share_id) === shareId ? aJour(x) : x)));
      } else if (r && r.status === 403) refus = true;
      // Erreur passagère (serveur occupé, session à renouveler) : gardée et renvoyée, jamais perdue.
      else if (r && !r.ok && (!r.status || [401, 408, 429].includes(r.status) || r.status >= 500)) throw new Error('passager');
    } catch {
      // Pas de réponse (hors connexion) ou erreur passagère : l'opération est gardée et renvoyée au retour du réseau.
      horsLigne = true;
      opsEnAttenteRef.current = true;
      await mettreOpsEnAttente(liste.owner.id, lot);
    }
    opsPartageEnCoursRef.current -= 1;
    if (refus) Alert.alert(t('listeAvancee.partageRefuse'));
    if (!ok && !horsLigne) rafraichirPartages();
  };
  // Rejoue la file d'envois (opérations de listes reçues, puis synchro de « Ma liste » si elle attend).
  const rejouerEnvois = React.useCallback((avecSynchro = true) => {
    rejouerFile({
      envoyerOps: editSharedList,
      synchroniser: avecSynchro ? () => (serveurLuRef.current && activeListIdRef.current === DEFAULT_LIST_ID ? synchroRef.current() : reprendreMaListe()) : undefined,
    }).then((r) => {
      opsEnAttenteRef.current = r.restants > 0;
      if (r.envoyes > 0 || r.abandonnes > 0) rafraichirPartages();
    }).catch(() => {});
  }, [rafraichirPartages, reprendreMaListe]);
  const rejouerEnvoisRef = React.useRef(rejouerEnvois);
  rejouerEnvoisRef.current = rejouerEnvois;
  // Retour du réseau : la file est rejouée. Au montage aussi (envois restés d'une session hors ligne).
  useEffect(() => {
    lireFile().then((f) => {
      opsEnAttenteRef.current = f.lots.length > 0;
      synchroEnAttenteRef.current = f.maListe;
      // « Ma liste » est relue et envoyée par le chargement de l'écran (reprendreMaListe) : ici, les opérations seulement.
      if (f.lots.length > 0) rejouerEnvoisRef.current(false);
    }).catch(() => {});
    return ecouterReseau((connecte) => { if (connecte) rejouerEnvoisRef.current(); });
  }, []);
  // Quantité d'une liste reçue : affichée tout de suite, envoyée 400 ms après le dernier appui.
  const qtePartageRef = React.useRef(new Map());
  // Ajout du même article : son envoi de quantité en attente est abandonné, il écraserait le nouveau total.
  const oublierQtePartage = (shareId, nom) => {
    const cle = String(shareId) + '|' + nomNormalise(nom);
    const enCours = qtePartageRef.current.get(cle);
    if (!enCours) return;
    clearTimeout(enCours);
    qtePartageRef.current.delete(cle);
    opsPartageEnCoursRef.current -= 1;
  };
  const changerQtePartage = (item, qty) => {
    const liste = activeShared;
    if (!partageModifiable(liste)) return;
    const q = Math.max(1, Number(qty) || 1);
    const shareId = String(liste.share_id);
    const op = { op: 'qty', name: item.name, qty: q };
    numeroOpsRef.current += 1;
    setSharedLists(prev => prev.map(x => (String(x.share_id) === shareId ? { ...x, items: appliquerOps(x.items, [op]) } : x)));
    const cle = shareId + '|' + nomNormalise(item.name);
    const enCours = qtePartageRef.current.get(cle);
    if (enCours) clearTimeout(enCours);
    else opsPartageEnCoursRef.current += 1;
    qtePartageRef.current.set(cle, setTimeout(() => {
      qtePartageRef.current.delete(cle);
      opsPartageEnCoursRef.current -= 1;
      envoyerOpsPartage([op], liste);
    }, 400));
  };
  const basculerPartage = (item) => { const son = noterCoche((x) => x.name === item.name); envoyerOpsPartage([{ op: 'toggle', name: item.name, crossed: !item.crossed }]); return son; };
  const supprimerPartage = (item) => {
    const liste = activeShared;
    const shareId = String(liste.share_id);
    envoyerOpsPartage([{ op: 'remove', name: item.name }], liste);
    setAnnulation({
      message: t('listeAvancee.articleSupprime', { nom: nomAffiche(item, langueListe) }),
      n: Date.now(),
      restaurer: () => {
        if (String(viewingShareIdRef.current) !== shareId) return;
        envoyerOpsPartage([
          { op: 'add', item: { name: item.name, qty: Number(item.qty) || 1, unit: item.unit || 'u', ...(item.precision && partagePrecisable(liste) ? { precision: precisionPropre(item.precision) } : {}) } },
          ...(item.crossed ? [{ op: 'toggle', name: item.name, crossed: true }] : []),
          ...(item.assigne != null && liste.members ? [{ op: 'assign', name: item.name, unit: item.unit || 'u', to: item.assigne }] : []),
        ], liste);
      },
    });
  };

  // Personnes de la liste affichée : « Ma liste » partagée, ou liste reçue modifiable. Vide ailleurs.
  const personnes = useMemo(() => {
    if (partageEditable) return personnesListe(activeShared.members);
    return !readOnly && isLoggedIn && activeListId === DEFAULT_LIST_ID ? membres : [];
  }, [partageEditable, activeShared, readOnly, isLoggedIn, activeListId, membres]);
  const moi = personnes.length === 0 ? null : partageEditable ? activeShared.me : personnes[0].id;
  const personneDe = (item) => (item.assigne == null ? undefined : personnes.find(m => m.id === item.assigne));
  const libelleConfie = (m) => (m ? (m.id === moi ? t('listeDirect.confieAMoi') : t('listeDirect.confieA', { nom: nomPersonne(m) })) : undefined);
  const confierArticle = (id, qui) => setItems(prev => prev.map(it => (it && it.id === id && (it.assigne ?? null) !== qui ? confier(it, qui) : it)));
  // Liste reçue : l'appui sur le nom d'un article ouvre « Qui s'en occupe ? », avec la précision si le serveur la connaît.
  const precisable = partageEditable && partagePrecisable(activeShared);
  const [aConfier, setAConfier] = useState(null);
  const ouvrirConfier = React.useCallback((it) => { if (it) { editPrecisionRef.current = precisionPropre(it.precision); setAConfier(it); setFeuilleActive('confier'); } }, []);
  // Liste retirée ou quittée pendant le choix : feuille fermée.
  useEffect(() => {
    if (feuilleActive === 'confier' && (!partageEditable || (personnes.length === 0 && !precisable))) setFeuilleActive(null);
  }, [feuilleActive, partageEditable, personnes, precisable]);

  // Les articles barrés descendent TOUJOURS en bas de liste, sans perdre leur
  // ordre relatif (tri stable) ni celui des articles restants. L'ordre manuel
  // (flèches) porte donc sur les articles actifs, ce qui est ce qu'on veut.
  // Deux listes séparées : la liste DÉPLAÇABLE ne contient que les articles
  // actifs, les barrés sont rendus dans un pied de liste fixe. Ils sont donc
  // toujours en bas par construction, et aucun glisser-déposer ne peut les
  // atteindre — c'est ce qui garantit que l'affichage ne peut pas se
  // désynchroniser des données.
  const activeItems = useMemo(() => sourceItems.filter(i => i && !i.crossed), [sourceItems]);
  const tousAchetes = useMemo(() => sourceItems.filter(i => i && i.crossed), [sourceItems]);
  const nbAchetes = tousAchetes.length;
  const crossedItems = hideCrossed ? [] : tousAchetes;
  // Section Achetés : les plus récents d'abord limités, « Voir tout » pour le reste.
  const { visibles: achetesAffiches, caches: achetesCaches } = useMemo(
    () => achetesVisibles(crossedItems, MAX_ACHETES_VISIBLES, toutVoirAchetes),
    [crossedItems, toutVoirAchetes]
  );
  // États des pastilles calculés sur les articles (et non un état local).
  const toutCoche = !!selection && activeItems.length > 0 && activeItems.every(i => selection.has(i.id));
  const toutBarre = sourceItems.length > 0 && sourceItems.every(i => i && i.crossed);
  // Dernier article coché à la main : confettis et bandeau une fois, puis la carte « Courses terminées » reste
  // tant que tout est coché. Son et vibration de réussite : jouerCoche, au moment du geste.
  const [listeFinie, setListeFinie] = useState(false);
  const toutBarreAvant = React.useRef(toutBarre);
  useEffect(() => {
    if (toutBarre && !toutBarreAvant.current && Date.now() - dernierGesteRef.current < 3000) {
      // Geste fêté une seule fois : « Annuler » après « Retirer les achetés » ne rejoue rien.
      dernierGesteRef.current = 0;
      setListeFinie(true);
      setBandeauFini(true);
      noterFete();
    } else if (!toutBarre) setListeFinie(false);
    toutBarreAvant.current = toutBarre;
  }, [toutBarre]);
  const [bandeauFini, setBandeauFini] = useState(false);
  useEffect(() => {
    if (!bandeauFini) return undefined;
    const tm = setTimeout(() => setBandeauFini(false), BANDEAU_MS);
    return () => clearTimeout(tm);
  }, [bandeauFini]);
  // Autre liste affichée : ni carte ni bandeau de la liste d'avant.
  useEffect(() => { setListeFinie(false); setBandeauFini(false); setAjoutsRecents(null); dernierGesteRef.current = 0; }, [activeListId, viewingShareId]);
  // Repas de ce soir (plan des menus, pas encore mangé) : lu seulement quand les courses se terminent.
  const [ceSoir, setCeSoir] = useState(false);
  // Liste reçue modifiable : la carte seule, sans repas du soir ni lien pour vider.
  const carteFinie = listeFinie && (!readOnly || partageEditable);
  useEffect(() => {
    if (!carteFinie || readOnly) { setCeSoir(false); return undefined; }
    let vivant = true;
    Promise.all([loadPlan(), lireSuivi()])
      .then(([plan, suivi]) => { if (vivant) setCeSoir(!!repasDuSoirAVenir(plan, suivi, dateDe())); })
      .catch(() => {});
    return () => { vivant = false; };
  }, [carteFinie, readOnly]);
  // Courses terminées (bandeau parti) : rappel du jour des courses proposé une fois. Carte chargée à ce moment-là.
  const [rappelCourses, setRappelCourses] = useState(false);
  useEffect(() => {
    if (!carteFinie || readOnly) { setRappelCourses(false); return undefined; }
    if (bandeauFini) return undefined;
    // Court délai : le bandeau s'affiche juste après le dernier article coché.
    const tm = setTimeout(() => setRappelCourses(true), 600);
    return () => clearTimeout(tm);
  }, [carteFinie, bandeauFini, readOnly]);
  const CarteProposition = rappelCourses ? require('../../components/menus/CarteProposition').default : null;
  const viderAchetes = () => supprimerAvecAnnulation(it => !!(it && it.crossed));

  // --- Suggestions : habituels (commandes et favoris), historique des listes, catalogue ---
  // Lecture du catalogue et des commandes différée après les interactions du démarrage :
  // suggestions, rayons et prix estimé arrivent un peu plus tard, sans re-rendus pendant l'ouverture.
  const [donneesProduitsPretes, setDonneesProduitsPretes] = useState(false);
  useEffect(() => {
    let minuteur = null;
    const tache = InteractionManager.runAfterInteractions(() => {
      minuteur = setTimeout(() => setDonneesProduitsPretes(true), 1200);
    });
    return () => { tache.cancel(); if (minuteur) clearTimeout(minuteur); };
  }, []);
  const { produits } = useProduitsBoutiques(donneesProduitsPretes);
  const { favoris } = useFavorisProduits(donneesProduitsPretes);
  const { habituels } = useProduitsHabituels(produits, favoris, donneesProduitsPretes);
  const { fmtPrice } = useCurrency();
  const [historique, setHistorique] = useState([]);
  const historiqueRef = React.useRef(historique);
  historiqueRef.current = historique;
  useEffect(() => {
    let vivant = true;
    (async () => {
      const deja = await loadHistorique();
      // Noms des articles de toutes MES listes (lecture brute, sans migration ni écriture).
      const noms = [];
      try {
        const reg = JSON.parse((await AsyncStorage.getItem(KEY_LISTS)) || 'null');
        const ids = Array.isArray(reg) && reg.length ? reg.map(l => l && l.id).filter(Boolean) : [DEFAULT_LIST_ID];
        for (const id of ids) {
          try {
            const v = JSON.parse((await AsyncStorage.getItem(listItemsKey(id))) || '[]');
            if (Array.isArray(v)) v.forEach(it => { if (it && typeof it === 'object' && it.name) noms.push(it.name); });
          } catch {}
        }
      } catch {}
      if (vivant) setHistorique(prev => ajouterAHistorique(ajouterAHistorique(noms, deja), prev));
    })();
    return () => { vivant = false; };
  }, []);
  const noterHistorique = (noms) => {
    const next = ajouterAHistorique(historiqueRef.current, noms);
    historiqueRef.current = next;
    setHistorique(next);
    saveHistorique(next);
  };
  const peutAjouter = !readOnly || partageEditable;
  const nomsHabituels = useMemo(() => habituels.map(p => p.name), [habituels]);
  // Noms montrés dans la langue de l'app (historique et articles présents).
  // Un nom porté par un article de la liste (ingrédient de Menus, essentiel) suit l'affichage de cet article.
  const historiqueLangue = useMemo(() => {
    const parNom = new Map((sourceItems || []).filter(it => it && it.name).map(it => [it.name, nomAffiche(it, langueListe)]));
    return historique.map(n => parNom.get(n) || nomEssentiel(n, langueListe));
  }, [historique, sourceItems, langueListe]);
  const dejaLangue = useMemo(() => activeItems.map(it => ({ ...it, name: nomAffiche(it, langueListe) })), [activeItems, langueListe]);
  // Puces calculées par l'en-tête à partir de son texte local (la saisie ne re-rend pas la liste).
  const listeVide = sourceItems.length === 0;
  const suggestionsPour = React.useCallback((texte) => {
    if (!peutAjouter) return [];
    if (String(texte || '').trim()) return suggestionsSaisie({ texte, habituels: nomsHabituels, historique: historiqueLangue, catalogue: produits, dejaDansListe: dejaLangue });
    if (listeVide) return [];
    return pucesHabituels({ habituels: nomsHabituels, historique: historiqueLangue, dejaDansListe: dejaLangue });
  }, [peutAjouter, nomsHabituels, historiqueLangue, produits, dejaLangue, listeVide]);

  // --- Ranger par rayon (préférence mémorisée, menu ⋯) : en-têtes de rayon, glisser-déposer coupé ---
  const [parRayon, setParRayon] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY_PAR_RAYON).then(v => setParRayon(v === '1')).catch(() => {});
  }, []);
  const choisirParRayon = (v) => {
    setParRayon(!!v);
    AsyncStorage.setItem(KEY_PAR_RAYON, v ? '1' : '0').catch(() => {});
  };
  // Articles courants (lait, pain, riz…) non trouvés au catalogue : rayon d'après leur nom
  // dans la langue de l'app, pour que « Par rayon » range aussi une liste sans boutique.
  const rayonSecours = useMemo(() => {
    const parRayonCle = new Map();
    Object.keys(RAYON_ESSENTIELS).forEach((k) => {
      const cle = RAYON_ESSENTIELS[k];
      if (!parRayonCle.has(cle)) parRayonCle.set(cle, { cle, nom: t('menus.aisles.' + cle), noms: [] });
      parRayonCle.get(cle).noms.push(t('listScreen.essentiels.' + k), k);
    });
    return creerRayonSecours([...parRayonCle.values()]);
  }, [t]);
  const cacheRayonRef = React.useRef({ produits: null, secours: null, cache: new Map() });
  const donneesListe = useMemo(() => {
    if (!parRayon) return activeItems;
    const c = cacheRayonRef.current;
    if (c.produits !== produits || c.secours !== rayonSecours) cacheRayonRef.current = { produits, secours: rayonSecours, cache: new Map() };
    const groupes = rayonsAAcheter(sourceItems, produits, cacheRayonRef.current.cache, rayonSecours);
    // Un seul groupe sans rayon reconnu (catalogue absent) : pas d'en-tête.
    if (groupes.length === 1 && groupes[0].cle === '_') return activeItems;
    const out = [];
    groupes.forEach(g => {
      out.push({ __rayon: true, id: 'rayon:' + g.cle, nom: g.nom });
      g.items.forEach(it => out.push(it));
    });
    return out;
  }, [parRayon, activeItems, sourceItems, produits, rayonSecours]);

  // Après un ajout : l'article est centré à l'écran (jamais sous le bouton du bas ni le clavier),
  // une fois le clavier refermé. Liste partagée modifiable : il arrive au retour du serveur.
  const donneesListeRef = React.useRef(donneesListe);
  donneesListeRef.current = donneesListe;
  const minuterieDefilementRef = React.useRef(null);
  const reessaiDefilementRef = React.useRef(false);
  const defilerVers = React.useCallback((nom) => {
    const i = indexArticle(donneesListeRef.current, nom);
    if (i < 0 || !listeRef.current) return;
    reessaiDefilementRef.current = true;
    try { listeRef.current.scrollToIndex({ index: i, viewPosition: 0.5, animated: true }); } catch {}
  }, []);
  useEffect(() => {
    const m = aMontrerRef.current;
    if (!m) return;
    if (indexArticle(donneesListe, m.nom) < 0) {
      m.n += 1;
      if (m.n > 5) aMontrerRef.current = null;
      return;
    }
    aMontrerRef.current = null;
    clearTimeout(minuterieDefilementRef.current);
    minuterieDefilementRef.current = setTimeout(() => defilerVers(m.nom), 300);
  }, [donneesListe, defilerVers]);
  useEffect(() => () => clearTimeout(minuterieDefilementRef.current), []);
  // Ligne pas encore mesurée : défilement approximatif, puis un second essai précis.
  const surEchecDefilement = React.useCallback((info) => {
    const l = listeRef.current;
    if (!l || !info) return;
    try { l.scrollToOffset({ offset: Math.max(0, (info.averageItemLength || 0) * info.index), animated: true }); } catch {}
    // Un seul second essai : jamais de boucle d'échecs.
    if (!reessaiDefilementRef.current) return;
    reessaiDefilementRef.current = false;
    clearTimeout(minuterieDefilementRef.current);
    minuterieDefilementRef.current = setTimeout(() => {
      try { listeRef.current && listeRef.current.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: true }); } catch {}
    }, 150);
  }, []);

  // --- Prix estimé de ma liste (boutique la moins chère couvrant le plus d'articles) ---
  const [prixEstime, setPrixEstime] = useState(null);
  // Envoi vers Acheter en cours (liste reçue relue d'abord) : un seul à la fois.
  const comparaisonEnCoursRef = React.useRef(false);
  const [comparaisonEnCours, setComparaisonEnCours] = useState(false);
  const cleEstimation = useMemo(() => JSON.stringify(items.filter(it => it && !it.crossed)
    .map(it => [it.name, it.qty, it.unit, it.matchFor === it.name ? it.matchNames : null])), [items]);
  useEffect(() => {
    if (readOnly) return undefined;
    let vivant = true;
    const tm = setTimeout(() => {
      try {
        const r = estimerPrixListe(itemsRef.current, produits);
        if (vivant) setPrixEstime(r && r.couverts >= 1 ? r : null);
      } catch {}
    }, 600);
    return () => { vivant = false; clearTimeout(tm); };
  }, [cleEstimation, produits, readOnly]);

  // Champs changés dans « Modifier l'article » : seuls ceux-là sont remis par « Annuler ».
  // Même valeur choisie de nouveau : rien n'est noté, la valeur vient peut-être d'une autre personne.
  const editTouchesRef = React.useRef(new Set());
  const noterTouche = (champ, f, change) => (...a) => { if (editItem && change(editItem, ...a)) editTouchesRef.current.add(champ); return f(...a); };
  const openEdit = React.useCallback((it, focusQte) => {
    if (!it) return;
    editTouchesRef.current = new Set();
    editOrigRef.current = { id: it.id, qty: it.qty, unit: it.unit, assigne: it.assigne ?? null, precision: precisionPropre(it.precision) };
    editPrecisionRef.current = precisionPropre(it.precision);
    setEditId(it.id); setEditText(nomAffiche(it, langueListe)); setEditFocusQte(!!focusQte); setFeuilleActive('edition');
  }, [langueListe]);
  const closeEdit = () => { setFeuilleActive(null); setEditText(""); };
  const editItem = editId != null ? items.find(it => it && it.id === editId) : null;
  // Article disparu pendant l'édition (synchro, autre appareil) : feuille fermée.
  useEffect(() => {
    if (feuilleActive === 'edition' && !editItem) setFeuilleActive(null);
  }, [feuilleActive, editItem]);
  const annulerEdit = () => {
    const o = editOrigRef.current;
    const touches = editTouchesRef.current;
    if (o && touches.size > 0) setItems(prev => annulerEdition(prev, o, touches));
    closeEdit();
  };
  const saveEdit = () => {
    // Précision changée dans la feuille seulement : celle écrite entre-temps par une autre personne est gardée.
    const precision = precisionPropre(editPrecisionRef.current);
    if (editOrigRef.current && precision !== editOrigRef.current.precision)
      setItems(prev => prev.map(it => (it && it.id === editId ? preciser(it, precision) : it)));
    if (!editText.trim()) { closeEdit(); return; }
    // Nom laissé tel qu'affiché : le nom enregistré (peut-être dans une autre langue) est gardé.
    const inchange = editItem && editText.trim() === nomAffiche(editItem, langueListe);
    const nom = inchange ? editItem.name : editText;
    // Comme la saisie rapide : majuscule initiale, et un doublon (même nom, même unité) est fusionné.
    setItems(prev => renommerArticle(prev, editId, nom));
    closeEdit();
  };
  // « Supprimer cet article » depuis « Modifier l'article » : immédiat, avec Annuler.
  const deleteEditedItem = () => {
    const id = editId;
    if (id == null) return;
    supprimerAvecAnnulation(it => it.id === id);
    closeEdit();
  };

  // --- Multi-listes : bascule / création / suppression ---
  const switchOwnList = async (id) => {
    if (id === activeListId && viewingShareId == null) { fermerFeuille(); return; }
    try {
      // La liste SORTANTE : son écriture différée en attente part d'abord. On ne
      // ré-écrit PAS la liste courante ici : cela ressusciterait une clé qu'on vient
      // de supprimer (deleteList, qui annule son écriture en attente).
      await persistanceRef.current.vider();
      const lu = await loadListItems(id, activeListId);
      if (!lu.ok) {
        // Liste illisible : pas de bascule (rien ne serait écrit par-dessus) ; la donnée
        // brute est copiée dans une clé de secours <clé>_BAK.
        try {
          const cle = listItemsKey(id);
          let brute = await AsyncStorage.getItem(cle);
          let cleSource = cle;
          if ((brute === null || brute === undefined) && id === DEFAULT_LIST_ID) {
            brute = await AsyncStorage.getItem(KEY_ITEMS);
            cleSource = KEY_ITEMS;
          }
          if (brute !== null && brute !== undefined) await AsyncStorage.setItem(`${cleSource}_BAK`, brute);
        } catch {}
        fermerFeuille();
        Alert.alert(t('listScreen.listUnreadable'));
        return;
      }
      const parsed = lu.items;
      setActiveListId(id);
      setItems(parsed);
      setViewingShareId(null);
      await AsyncStorage.setItem(KEY_ITEMS, JSON.stringify(parsed)); // miroir immédiat (panier)
      await AsyncStorage.setItem(KEY_ACTIVE_LIST, id);
    } catch {}
    fermerFeuille();
  };

  const switchOwnListRef = React.useRef(switchOwnList);
  switchOwnListRef.current = switchOwnList;

  // Liste reçue quittée (confirmé dans la feuille) : retirée ici seulement quand le serveur l'a fait.
  const quitterRecue = async (l) => {
    const shareId = String(l.share_id);
    let r = null;
    try { r = await quitterListe(l.owner.id); } catch {}
    if (!r || !r.ok || (r.data && r.data.status === false)) {
      Alert.alert(t('listScreen.shareFailedTitle'), t('listScreen.shareActionFailed'));
      return;
    }
    numeroOpsRef.current += 1; // une lecture partie avant ne la fait pas revenir
    const sans = (lists) => lists.filter(x => String(x.share_id) !== shareId);
    garderRecues(sans(recuesRef.current || []));
    const vue = viewingShareIdRef.current;
    // Ouverte (elle ou une de ses listes nommées) : retour à « Ma liste ».
    if (vue != null && (String(vue) === shareId || String(vue).startsWith(`${shareId}:`))) switchOwnListRef.current(DEFAULT_LIST_ID);
    setSharedLists(sans);
  };

  // Création via modale custom (cross-platform iOS + Android — Alert.prompt est iOS-only).
  const createList = () => {
    setNewListName('');
    setFeuilleActive('creerListe');
  };
  const confirmCreateList = async () => {
    const nm = (newListName || '').trim();
    if (!nm) { fermerFeuille(); return; }
    const id = 'l_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const next = [...myLists, { id, name: nm }];
    setMyLists(next);
    try {
      await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(next));
      await AsyncStorage.setItem(listItemsKey(id), JSON.stringify([]));
    } catch {}
    // Nouvelle liste vide : le champ « Ajouter un article » prend le clavier.
    apresFermetureRef.current = () => { try { enteteInputRef.current?.focus(); } catch {} };
    fermerFeuille();
    await switchOwnList(id);
  };

  // Articles d'une de mes listes (la liste affichée : ceux en mémoire, les plus récents).
  const lireArticlesListe = async (id) => {
    if (id === activeListIdRef.current) return Array.isArray(itemsRef.current) ? itemsRef.current.filter(Boolean) : [];
    const lu = await loadListItems(id, activeListIdRef.current);
    return lu.ok ? lu.items : null;
  };
  const deleteList = async (id) => {
    if (id === DEFAULT_LIST_ID) return;
    let nb = null;
    try { const a = await lireArticlesListe(id); nb = a ? a.length : null; } catch {}
    Alert.alert(
      t('listScreen.deleteListTitle', 'Supprimer la liste'),
      nb ? t('listScreen.deleteListConfirmCount', { count: nb }) : t('listScreen.deleteListConfirm', 'Cette liste et son contenu seront supprimés.'),
      [
        { text: t('listScreen.cancel'), style: 'cancel' },
        { text: t('listScreen.delete'), style: 'destructive', onPress: async () => {
          // Copie gardée en mémoire pour « Annuler » (5 s) : registre et articles réécrits.
          const position = myLists.findIndex(l => l.id === id);
          const entree = position >= 0 ? myLists[position] : null;
          const etaitActive = activeListId === id;
          let articles = null;
          try { articles = await lireArticlesListe(id); } catch {}
          try {
            const next = myLists.filter(l => l.id !== id);
            setMyLists(next);
            persistanceRef.current.annuler(id);
            await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(next));
            await AsyncStorage.removeItem(listItemsKey(id));
            if (activeListId === id) await switchOwnList(DEFAULT_LIST_ID);
          } catch {
            Alert.alert(t('listScreen.erreurEnregistrement'));
            return;
          }
          if (!entree || !articles) return;
          setAnnulation({
            message: t('listScreen.listeSupprimee', { nom: entree.name || '' }),
            n: Date.now(),
            restaurer: async () => {
              try {
                const r = await restaurerListe({ entree, articles, position, registre: myListsRef.current });
                setMyLists(r.registre);
                if (etaitActive) await switchOwnListRef.current(r.id);
              } catch {
                Alert.alert(t('listScreen.erreurEnregistrement'));
              }
            },
          });
        }},
      ]
    );
  };

  // Renommage d'une liste (modale custom cross-platform).
  const renameList = (l) => {
    setRenameId(l.id);
    setRenameName(l.name || (l.id === DEFAULT_LIST_ID ? t('tabs.myList') : ''));
    setFeuilleActive('renommerListe');
  };
  const confirmRenameList = async () => {
    const nm = (renameName || '').trim();
    if (!nm || !renameId) { fermerFeuille(); return; }
    const next = myLists.map(l => l.id === renameId ? { ...l, name: nm } : l);
    setMyLists(next);
    try { await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(next)); } catch {}
    fermerFeuille();
    setRenameId(null);
  };

  // Suggestions de pseudo pendant la saisie (recherche par @pseudo / display_name).
  // Un email n'est pas cherché : le backend le résout directement à l'envoi.
  // Récupère + met en cache une requête (vide = liste de tous les utilisateurs).
  const fetchShareUsers = async (q) => {
    const reqId = ++shareReqId.current;
    try {
      const res = await searchUsers(q);
      if (reqId !== shareReqId.current) return; // réponse périmée : on ignore
      const users = (res && Array.isArray(res.data) ? res.data : []).slice(0, 6);
      shareCache.current.set(q, users);
      setShareSuggestions(users);
    } catch { /* on garde l'affichage local déjà présent */ }
  };

  // Affichage INSTANTANÉ (façon Instagram) : on montre immédiatement le cache
  // exact ou un filtrage local d'un préfixe déjà chargé, puis on rafraîchit
  // via le réseau avec un debounce très court.
  const onShareInputChange = (text) => {
    setShareInput(text);
    if (shareDebounce.current) clearTimeout(shareDebounce.current);
    if (!isLoggedIn) { setShareSuggestions([]); return; } // sans compte : aucune suggestion
    const raw = (text || '').trim();
    const q = (raw.startsWith('@') ? raw.slice(1) : raw).toLowerCase();
    if (q.includes('@')) { setShareSuggestions([]); return; } // email : pas de suggestion

    const cached = shareCache.current.get(q);
    if (cached) {
      setShareSuggestions(cached);
    } else {
      // Filtre localement le résultat d'un préfixe déjà connu -> zéro latence.
      for (let i = q.length - 1; i >= 0; i--) {
        const prev = shareCache.current.get(q.slice(0, i));
        if (prev) {
          setShareSuggestions(prev.filter(u =>
            (u.username || '').toLowerCase().includes(q) ||
            (u.display_name || u.firstName || '').toLowerCase().includes(q)
          ));
          break;
        }
      }
    }
    shareDebounce.current = setTimeout(() => fetchShareUsers(q), 120);
  };
  const pickShareUser = (u) => {
    if (shareDebounce.current) clearTimeout(shareDebounce.current);
    setShareInput(u.username || '');
    setShareInputKey((k) => k + 1); // remonte l'input non contrôlé pour afficher le pseudo choisi
    setShareSuggestions([]);
  };

  // « Qui a accès à ma liste » relu (après une invitation ou un retrait).
  const rechargerAcces = async () => {
    try {
      const r = await getGrantedShares();
      if (r && r.status && r.data) setGranted({ accepted: r.data.accepted || [], pending: r.data.pending || [], count: r.data.count || 0 });
    } catch {}
  };
  const retirerAcces = async (username) => {
    try {
      const r = await revokeShare(username);
      if (!r || r.status === false) Alert.alert(t('listScreen.shareFailedTitle'), messageServeur(r && r.message, langueListe, t, t('listScreen.shareActionFailed')));
    } catch {
      Alert.alert(t('listScreen.shareFailedTitle'), t('auth.errorNetwork'));
    }
    rechargerAcces();
    // Dernière personne retirée : le compte ne partage plus aucune liste.
    chargerListesPartagees();
  };

  // Partager ou non la liste nommée ouverte. Le serveur la lit sur le compte : elle y est envoyée d'abord,
  // puis « Ma liste ».
  const changerPartageListe = async (partager) => {
    if (partageListeOccupe) return;
    const id = activeListId;
    setPartageListeOccupe(true);
    try {
      if (partager) {
        await persistanceRef.current.vider();
        await reconcilierListes();
        await flushMenusSync(ENVOI_LISTES_MAX_MS);
        await reprendreMaListe();
      }
      const r = await partagerListeNommee(id, partager);
      if (!r || r.status === false || !r.data || !Array.isArray(r.data.shared_lists)) throw new Error('partage refusé');
      setListesPartagees(r.data.shared_lists.map(String));
    } catch {
      Alert.alert(t('listScreen.shareFailedTitle', 'Échec'), t('listScreen.shareNamedFailed', 'Le partage n\'a pas été changé. Réessayez dans un instant.'));
    }
    setPartageListeOccupe(false);
  };

  // Demandes de partage envoyées : la feuille propose « Me prévenir » après la première.
  const [demandesEnvoyees, setDemandesEnvoyees] = useState(0);
  // Envoi d'une demande de partage — réutilisé par le bouton ET la touche Entrée du clavier.
  const submitShareRequest = async () => {
    const id = (shareInput || '').trim();
    if (!id || shareBusy) return;
    setShareBusy(true);
    try {
      const res = await sendShareRequest(id);
      const ok = !!(res && res.status);
      if (ok) {
        // La feuille reste ouverte : la personne invitée apparaît « En attente ».
        setShareInput(''); setShareInputKey((k) => k + 1); setShareSuggestions([]);
        rechargerAcces();
        setDemandesEnvoyees((n) => n + 1);
      }
      Alert.alert(
        ok ? t('listScreen.shareSentTitle', 'Demande envoyée') : t('listScreen.shareFailedTitle', 'Échec'),
        ok
          ? t('listScreen.shareSentMsg', 'La personne recevra votre demande de partage à accepter.')
          : messageServeur(res && res.message, langueListe, t, t('listScreen.shareFailedMsg', "Impossible d'envoyer la demande."))
      );
    } catch (e) {
      Alert.alert(t('listScreen.shareFailedTitle', 'Échec'), t('auth.errorNetwork', 'Connexion au serveur impossible.'));
    }
    setShareBusy(false);
  };

  // Rendu d'une ligne. `drag` n'est fourni que pour les articles actifs de la
  // liste déplaçable ; les barrés sont rendus sans lui (pied de liste fixe).
  const modeSelection = !readOnly && selection !== null;
  const nbCoches = modeSelection ? articlesSelectionnes(items, selection).length : 0;
  // Glisser la ligne : vers la droite = acheté / à acheter, vers la gauche = supprimer (avec
  // « Annuler »). Coupé en mode sélection et en lecture seule.
  const libellesGlisser = {
    libelleCocher: t('listeAvancee.cocher'),
    libelleDecocher: t('listeAvancee.decocher'),
    libelleSupprimer: t('listeAvancee.supprimer'),
  };
  const supprimerLigne = (id) => supprimerAvecAnnulation(it => it.id === id);
  const renderRow = (item, drag) => (
    <LigneAjoutee lot={ajoutsRecents} cle={cleAjout(item)} reduit={mouvementReduit}>{ligneArticle(item, drag)}</LigneAjoutee>
  );
  const ligneArticle = (item, drag) => {
    const confie = personneDe(item);
    if (partageEditable) {
      // Liste reçue modifiable : cocher, quantité −/+, glisser pour cocher ou supprimer.
      return (
        <LigneGlissable barre={!!item.crossed} onCocher={() => basculerPartage(item)} onSupprimer={() => supprimerPartage(item)} {...libellesGlisser}>
          <LigneArticle item={item} confie={confie} libelleConfie={libelleConfie(confie)}
            onOpenEdit={personnes.length > 0 || precisable ? ouvrirConfier : undefined} libelleNom={precisable ? undefined : t('listeDirect.qui')} readOnly={false} modeSelection={false} selectionne={false}
            t={t} langue={langueListe} tMenus={tMenus} optsPaquet={optsPaquet}
            onToggleCrossed={(id, it) => { vibrerCoche(!!it.crossed, basculerPartage(it)); }} onQte={(it, sens) => changerQtePartage(it, quantiteApres(it, sens))} />
        </LigneGlissable>
      );
    }
    return (
      <LigneGlissable enabled={!readOnly && !modeSelection} barre={!!item.crossed}
        onCocher={() => { const son = noterCoche((x) => x.id === item.id); toggleCrossed(item.id); return son; }} onSupprimer={() => supprimerLigne(item.id)} {...libellesGlisser}>
        <LigneArticle item={item} confie={confie} libelleConfie={libelleConfie(confie)} drag={drag} readOnly={readOnly} modeSelection={modeSelection} selectionne={modeSelection && selection.has(item.id)}
          t={t} langue={langueListe} tMenus={tMenus} optsPaquet={optsPaquet}
          onToggleSelected={toggleSelected} onOpenEdit={openEdit} onToggleCrossed={cocherLigne} onQte={changerQteLigne} />
      </LigneGlissable>
    );
  };

  // Ligne de la liste DÉPLAÇABLE : uniquement des articles actifs, donc tout
  // couple (from, to) y est valide — plus aucun cas où l'on refuserait le
  // déplacement, ce qui désynchronisait l'affichage des données.
  // « Ranger par rayon » : lignes d'en-tête de rayon, glisser-déposer coupé.
  const renderItem = ({ item }) => {
    if (item && item.__rayon) {
      return (
        <Text style={rayonStyles.titre} numberOfLines={1} accessibilityRole="header">
          {item.nom || t('listeAvancee.rayonAutres')}
        </Text>
      );
    }
    return (
      <DragWrap enabled={!parRayon && !readOnly && activeItems.length > 1}>
        {(drag) => renderRow(item, drag)}
      </DragWrap>
    );
  };

  // Réordonnancement parmi les actifs : on réécrit uniquement les positions
  // actives du tableau source, les barrés ne bougent jamais de leurs cases.
  const onReorder = ({ from, to }) => {
    if (from === to || parRayon || readOnly) return;
    setItems(prev => {
      const slots = prev.map((it, i) => (it && !it.crossed ? i : -1)).filter(i => i >= 0);
      if (from < 0 || to < 0 || from >= slots.length || to >= slots.length) return prev;
      const seq = slots.map(i => prev[i]);
      const [moved] = seq.splice(from, 1);
      seq.splice(to, 0, moved);
      const next = prev.slice();
      slots.forEach((pos, k) => { next[pos] = seq[k]; });
      return next;
    });
  };

  // Articles envoyés vers « Comparer ma liste » : JAMAIS les articles barrés.
  // En mode sélection, seuls les choisis partent ; sinon tous les non barrés.
  // Le nombre est visible dans le libellé du bouton.
  // Liste reçue : ses articles à elle, jamais les miens.
  const itemsToSend = readOnly ? articlesAEnvoyer(sourceItems, null) : articlesAEnvoyer(items, modeSelection ? selection : null);
  // Prix estimé calculé sur ma liste : rien sous une liste reçue.
  const prixAffiche = readOnly ? null : prixEstime;
  // Articles à comparer, avec leur liste d'origine : une fois payés, ils sont cochés dans CETTE liste.
  // Liste reçue : relue avant, pour écarter ce qui vient d'être acheté ; hors ligne, la copie affichée.
  const choisirPourComparer = async () => {
    if (!readOnly) return articlesAComparer(itemsToSend, { listId: activeListId });
    let liste = activeShared;
    if (opsPartageEnCoursRef.current === 0 && !opsEnAttenteRef.current) {
      const res = await Promise.race([
        getSharedWithMe().catch(() => null),
        new Promise((r) => { setTimeout(() => r(null), RELECTURE_MAX_MS); }),
      ]);
      if (res && res.status) {
        const lists = res.data?.lists || [];
        setSharedLists(lists);
        liste = listesRecues(lists).find((l) => String(l.share_id) === String(activeShared.share_id));
        // Plus partagée : rien n'est envoyé, retour à ma liste.
        if (!liste) { setViewingShareId(null); return []; }
      }
    }
    return articlesAComparer(articlesAEnvoyer(liste.items, null), origineListeRecue(liste));
  };
  const comparerListe = async () => {
    if (comparaisonEnCoursRef.current) return;
    comparaisonEnCoursRef.current = true;
    setComparaisonEnCours(readOnly);
    try {
      const chosen = await choisirPourComparer();
      if (!chosen.length) return;
      await AsyncStorage.setItem(KEY_SELECTED, JSON.stringify(chosen));
      DeviceEventEmitter.emit('PRODUCTS_RESET');
      allerA(navigation, ROUTE_ACHETER, { segment: SEGMENT_COMPARER, source: 'liste', n: Date.now() });
      setSelection(null);
    } catch {} finally {
      comparaisonEnCoursRef.current = false;
      setComparaisonEnCours(false);
    }
  };
  // Hauteur du bouton du bas (bottomWrap : 12 × 2 + bouton)
  // et du message « Annuler » : la dernière ligne n'est jamais cachée dessous.
  // Clavier ouvert (saisie d'un article) : le bouton flottant est masqué, il cacherait les lignes.
  const barreBas = itemsToSend.length > 0;
  const barreBasVisible = itemsToSend.length > 0 && !clavierOuvert;
  const hauteurBarreBas = barreBasVisible ? 24 + TAILLES.bouton + 6 + (prixAffiche ? 26 : 0) : 0;
  const hauteurToast = annulation ? TAILLES.boutonPetit + 8 + 12 : 0;
  const margeBasListe = hauteurBarreBas + hauteurToast + 24;
  const etatSynchroTexte = (!readOnly && isLoggedIn && activeListId === DEFAULT_LIST_ID && etatSynchro)
    ? t('listScreen.synchro_' + etatSynchro, { envoi: 'Synchronisation…', ok: 'Enregistrée sur votre compte', erreur: 'Hors ligne, gardée sur l\'appareil' }[etatSynchro])
    : null;

  // Courses annoncées aux autres : « Ma liste » si quelqu'un y a accès, ou la liste reçue d'une personne.
  const listePresence = !isLoggedIn || modeSelection ? null
    : readOnly ? (!activeShared.nommee && activeShared.owner?.id != null ? activeShared.owner.id : null)
      : activeListId === DEFAULT_LIST_ID && (granted.accepted.length > 0 || membres.length > 1) ? MA_LISTE : null;

  const Header = (
    <>
    <EnteteListe t={t} readOnly={readOnly}
      nomListe={readOnly ? (activeShared.nom || activeShared.owner?.name || t('tabs.myList')) : activeListName}
      nbArticles={sourceItems.filter(Boolean).length} nbAchetes={nbAchetes} etatSynchro={etatSynchroTexte} nbAcces={granted.accepted.length}
      nbDemandes={isLoggedIn ? shareRequests.length : 0}
      onOuvrirListes={() => setFeuilleActive('listes')} onScanner={ouvrirScan} scanBusy={scanBusy}
      onPartage={(activeListId === DEFAULT_LIST_ID || isLoggedIn || activeItems.length > 0) ? () => ouvrirPartage(activeListId === DEFAULT_LIST_ID && isLoggedIn && shareRequests.length === 0) : null}
      serie={serie ? serie.serie : 0} onSerie={() => setFeuilleActive('serie')}
      onMenu={() => setFeuilleActive('menu')} onAjouter={addFromInput} inputRef={enteteInputRef}
      onRechercher={() => { Keyboard.dismiss(); setRechercheOuverte(true); }}
      dicteePossible={dicteePossible} langue={langueListe} onDicteeFinie={surDicteeFinie}
      onScanCode={scanCodePossible ? () => setScanCodeOuvert(true) : undefined}
      peutAjouter={peutAjouter} libellePartage={partageEditable ? t('listeAvancee.partageModifiable')
        : readOnly && activeShared.nommee && activeShared.owner?.name ? `${activeShared.owner.name} · ${t('listScreen.readOnlyShort', 'lecture seule')}` : null}
      suggestionsPour={suggestionsPour} onChoisirPuce={choisirPuce} titreHabituels={t('listeAvancee.habituels')}
      libelleAjouterNom={(nom) => t('listeAvancee.ajouterNom', { nom })}
      modeSelection={modeSelection} toutCoche={toutCoche} nbCoches={nbCoches}
      onToutSelectionner={toggleSelectAll} onSupprimerSelection={supprimerSelection} onFinSelection={finSelection} />
    {listePresence !== null ? <PresenceCourses key={String(listePresence)} t={t} liste={listePresence} /> : null}
    <CartePrevenirListe t={t} moment={partagesAcceptes} actif={ecranVisible && isLoggedIn} />
    <CarteAchatsPearl t={t} langue={langueListe} actif={ecranVisible && isLoggedIn && !readOnly} vider={viderSaisie} />
    </>
  );

  // Liste nommée ouverte : partagée ou non (null = pas encore lu).
  const listeActivePartagee = listesPartagees === null ? null : listesPartagees.includes(String(activeListId));

  // Contenu de la fenêtre unique selon la feuille active.
  const fermerFeuilleCourante = () => {
    const f = feuilleActiveRef.current;
    if (f === 'edition') closeEdit();
    else if (f === 'scan') { setScanArticles(null); fermerFeuille(); }
    else fermerFeuille();
  };
  // Haut de la fenêtre : toucher la poignée ou glisser vers le bas = même fermeture que le fond.
  const glisserFeuille = useGlisserPourFermer(fermerFeuilleCourante);
  const retourFeuille = () => {
    if (feuilleActiveRef.current === 'profilInvite') setFeuilleActive('partage');
    else fermerFeuilleCourante();
  };
  const contenuFeuille = (f) => {
    if (f === 'menu') {
      return (
        <MenuListe t={t} onFermer={fermerFeuille} nbArticles={items.filter(Boolean).length} toutBarre={toutBarre}
          modeSelection={modeSelection}
          onSelectionner={() => { setSelection(new Set()); fermerFeuille(); }}
          onToutBarrer={() => { toggleStrikeAll(); fermerFeuille(); }}
          onEssentiels={() => { ajouterEssentiels(); fermerFeuille(); }}
          parRayon={parRayon} onParRayon={(v) => { choisirParRayon(v); fermerFeuille(); }} />
      );
    }
    if (f === 'serie') {
      // Chargée à la première ouverture.
      const FeuilleSerie = require('./FeuilleSerie').default;
      return <FeuilleSerie t={t} langue={langueListe} resume={serie} onFermer={fermerFeuille} />;
    }
    if (f === 'listes' || f === 'creerListe' || f === 'renommerListe') {
      return (
        <FeuilleListes t={t} mode={f} onFermer={fermerFeuille} myLists={myLists} readOnly={readOnly} activeListId={activeListId}
          switchOwnList={switchOwnList} renameList={renameList} deleteList={deleteList} createList={createList} sharedLists={toutesRecues}
          viewingShareId={viewingShareId} onVoirPartagee={(id) => { setViewingShareId(id); fermerFeuille(); }} onQuitter={quitterRecue}
          createInputRef={createInputRef} setNewListName={setNewListName} newListName={newListName} confirmCreateList={confirmCreateList}
          renameInputRef={renameInputRef} renameName={renameName} setRenameName={setRenameName} confirmRenameList={confirmRenameList} />
      );
    }
    if (f === 'partage' || f === 'profilInvite') {
      return (
        <FeuillePartage t={t} mode={f} texteEnvoi={readOnly ? '' : texteListe(activeItems, { langue: langueListe, titre: activeListName })} onFermer={fermerFeuille} onRetour={() => setFeuilleActive('partage')}
          partageable={!readOnly && (activeListId === DEFAULT_LIST_ID || (isLoggedIn && listeActivePartagee === true))}
          partageListe={!readOnly && isLoggedIn && activeListId !== DEFAULT_LIST_ID
            ? { actif: listeActivePartagee, occupe: partageListeOccupe, onChanger: changerPartageListe } : null}
          listesPartagees={myLists.filter((l) => l.id !== DEFAULT_LIST_ID && (listesPartagees || []).includes(String(l.id)))} repasPartages={repasPartages}
          isLoggedIn={isLoggedIn} partage={partage}
          profilPartage={profilPartage} granted={granted} onRetirer={retirerAcces} ouvrirProfilPartage={ouvrirProfilPartage}
          onConnexion={() => fermerPuis(() => DeviceEventEmitter.emit('OPEN_AUTH'))} onConnexionLien={connexionPourInviter} focusInvite={focusInvite}
          shareInputRef={shareInputRef} shareInputKey={shareInputKey} shareInput={shareInput} onShareInputChange={onShareInputChange}
          submitShareRequest={submitShareRequest} shareSuggestions={shareSuggestions} pickShareUser={pickShareUser} shareBusy={shareBusy} demandesEnvoyees={demandesEnvoyees} />
      );
    }
    if (f === 'edition') {
      return (
        <FeuilleEdition t={t} item={editItem} focusQuantite={editFocusQte} editText={editText} setEditText={setEditText} editInputRef={editInputRef}
          closeEdit={annulerEdit} saveEdit={saveEdit} deleteEditedItem={deleteEditedItem} precisionRef={editPrecisionRef}
          onMinus={noterTouche('qty', onMinus, it => (it.qty || 1) > 1)} onPlus={noterTouche('qty', onPlus, () => true)} setQty={noterTouche('qty', setQty, (it, id, q) => q !== (it.qty || 1))} setUnit={noterTouche('unit', setUnit, (it, id, u) => u !== (it.unit || 'u'))}
          dicteePossible={dicteePossible} langue={langueListe} personnes={personnes} moi={moi} onConfier={noterTouche('assigne', confierArticle, (it, id, qui) => qui !== (it.assigne ?? null))} />
      );
    }
    if (f === 'confier' && aConfier) {
      const actuel = sourceItems.find(it => it && aConfier.id != null && it.id === aConfier.id)
        || sourceItems.find(it => it && nomNormalise(it.name) === nomNormalise(aConfier.name)) || aConfier;
      // Précision comparée à celle d'ouverture : celle écrite entre-temps par une autre personne est gardée.
      const enregistrer = (qui) => {
        const change = precisionPropre(editPrecisionRef.current) !== precisionPropre(aConfier.precision);
        envoyerOpsPartage(opsArticleRecu(actuel, activeShared, { precision: change ? editPrecisionRef.current : undefined, qui }));
        fermerFeuille();
      };
      return (
        <FeuilleConfier t={t} nom={nomAffiche(aConfier, langueListe)} personnes={personnes} moi={moi} choisie={actuel.assigne ?? null}
          onFermer={fermerFeuille}
          precisionRef={precisable ? editPrecisionRef : undefined} onEnregistrer={() => enregistrer()} onChoisir={enregistrer} />
      );
    }
    if (f === 'choixScan') {
      return (
        <FeuilleChoixScan t={t} onFermer={fermerFeuille}
          onCode={scanCodePossible ? () => fermerPuis(() => setScanCodeOuvert(true)) : undefined}
          onPhoto={() => fermerPuis(() => lancerScan('camera'))}
          onGalerie={() => fermerPuis(() => lancerScan('galerie'))} />
      );
    }
    if (f === 'scan') {
      return (
        <FeuilleScan t={t} scanArticles={scanArticles} setScanArticles={setScanArticles} scanCoches={scanCoches} ajouterScan={ajouterScan}
          onFermer={() => { setScanArticles(null); fermerFeuille(); }} />
      );
    }
    return null;
  };

  return (
    <View style={lstyles.screen}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <SafeAreaView style={lstyles.screen} edges={['top']}>
      <ReorderableList
        ref={listeRef}
        onScrollToIndexFailed={surEchecDefilement}
        data={donneesListe}
        onReorder={onReorder}
        keyExtractor={cleArticle}
        renderItem={renderItem}
        // La sélection vit hors des articles : les lignes sont redessinées quand elle change.
        extraData={selection}
        ListHeaderComponent={Header}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          sourceItems.length === 0 ? (
            !readOnly && !listeLue ? (
              <SqueletteListe />
            ) : readOnly ? (
              <View style={lstyles.empty}>
                {/* Liste d'un autre en lecture seule : pas d'invitation à ajouter (impossible ici). */}
                <TexteEquilibre style={lstyles.emptyTitle}>{t('listScreen.noItems')}</TexteEquilibre>
              </View>
            ) : (
              <View style={lstyles.videZone}>
                <TexteEquilibre style={lstyles.videTitre}>{t('listScreen.videTitre')}</TexteEquilibre>
                <TexteEquilibre style={lstyles.videTexte}>{t('listScreen.videTexte')}</TexteEquilibre>
                <TouchableOpacity onPress={ajouterEssentiels} activeOpacity={0.85} style={lstyles.cta} accessibilityRole="button">
                  <Ionicons name="basket-outline" size={18} color={MARCHE.surAccent} />
                  <Text style={lstyles.ctaTxt} numberOfLines={1}>{t('listScreen.videEssentiels')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={ouvrirScan} disabled={scanBusy} activeOpacity={0.7} style={[lstyles.videLien, { marginTop: 16 }]}
                  accessibilityRole="button" accessibilityState={{ busy: scanBusy }}>
                  {scanBusy ? <ActivityIndicator size="small" color={THEME.terraDark} /> : <Ionicons name="scan-outline" size={18} color={THEME.terraDark} />}
                  <Text style={lstyles.videLienTxt} numberOfLines={1}>{t('listScreen.videScanner')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => allerA(navigation, 'menus', { segment: 'discover', n: Date.now() })} activeOpacity={0.7} style={lstyles.videLien}
                  accessibilityRole="button">
                  <Ionicons name="restaurant-outline" size={18} color={THEME.terraDark} />
                  <Text style={lstyles.videLienTxt} numberOfLines={1}>{t('menus.week.takeRecipe')}</Text>
                </TouchableOpacity>
              </View>
            )
          ) : null
        }
        // Les articles barrés vivent hors de la zone déplaçable : toujours en
        // bas, jamais déplaçables, donc jamais de conflit avec le drag.
        // Titre « Achetés (n) » : un appui replie ou déplie la section.
        ListFooterComponent={
          nbAchetes > 0 ? (
            <View>
              {carteFinie ? (
                <CarteCoursesFinies t={t} nb={nbAchetes} onVider={readOnly ? null : viderAchetes}
                  onCeSoir={ceSoir ? () => allerA(navigation, 'menus', { segment: 'week', n: Date.now() }) : null} />
              ) : null}
              {CarteProposition ? (
                <View style={{ marginHorizontal: TAILLES.marge }}>
                  <CarteProposition type="courses" actif updateReminders={activerRappel} />
                </View>
              ) : null}
              <TouchableOpacity onPress={() => setHideCrossed(v => !v)} activeOpacity={0.7} style={lstyles.sectionAchetes}
                accessibilityRole="button" accessibilityState={{ expanded: !hideCrossed }}
                accessibilityLabel={`${t('listScreen.sectionAchetes', 'Achetés')} (${nbAchetes})`}>
                <Text style={lstyles.sectionAchetesTxt} numberOfLines={1}>{t('listScreen.sectionAchetes', 'Achetés')} ({nbAchetes})</Text>
                <Ionicons name={hideCrossed ? 'chevron-down' : 'chevron-up'} size={18} color={THEME.muted} />
              </TouchableOpacity>
              {achetesAffiches.map(it => (
                <View key={cleArticle(it)}>{renderRow(it, undefined)}</View>
              ))}
              {!hideCrossed && (achetesCaches > 0 || toutVoirAchetes) && crossedItems.length > MAX_ACHETES_VISIBLES ? (
                <TouchableOpacity onPress={() => setToutVoirAchetes(v => !v)} activeOpacity={0.7} style={lstyles.videLien}
                  accessibilityRole="button">
                  <Text style={lstyles.videLienTxt} numberOfLines={1}>
                    {toutVoirAchetes ? t('listScreen.achetesVoirMoins') : t('listScreen.achetesVoirTout', { count: nbAchetes })}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {!hideCrossed && !readOnly && !carteFinie ? (
                <TouchableOpacity onPress={viderAchetes} activeOpacity={0.7} style={lstyles.videLien}
                  accessibilityRole="button">
                  <Text style={lstyles.videLienTxt} numberOfLines={1}>{t('listScreen.viderAchetes')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null
        }
        contentContainerStyle={(activeItems.length === 0 && nbAchetes === 0) ? { flexGrow: 1 } : { paddingBottom: margeBasListe }}
      />

      {/* Liste terminée : couche décorative, ne bloque jamais le toucher. */}
      <Celebration visible={listeFinie} taille="grande" couleurs={CONFETTIS} />
      <Toast visible={bandeauFini} message={t('listScreen.listeTerminee', 'Liste terminée, bien joué !')} />

      {/* Bouton du bas permanent : cochés s'il y en a, sinon tous les non barrés. */}
      {barreBas && (
      <VueClavier propriete="opacity" valeur={barreBasVisible ? 1 : 0} style={lstyles.bottomWrap}
        pointerEvents={barreBasVisible ? 'auto' : 'none'} accessibilityElementsHidden={!barreBasVisible}
        importantForAccessibility={barreBasVisible ? 'auto' : 'no-hide-descendants'}>
        <TouchableOpacity activeOpacity={0.9} style={[lstyles.cta, rayonStyles.ctaGros]}
        accessibilityRole="button" accessibilityLabel={`${modeSelection ? t('listScreen.comparerSelection', 'Comparer la sélection') : t('listScreen.findExactProducts')} (${itemsToSend.length})`} accessibilityState={{ busy: comparaisonEnCours }} onPress={comparerListe}>
          {comparaisonEnCours ? <ActivityIndicator size="small" color={MARCHE.surAccent} /> : <Ionicons name="bag-check-outline" size={20} color={MARCHE.surAccent} />}
          <Text style={[lstyles.ctaTxt, rayonStyles.ctaGrosTxt]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{modeSelection ? t('listScreen.comparerSelection', 'Comparer la sélection') : t('listScreen.findExactProducts')} ({itemsToSend.length})</Text>
        </TouchableOpacity>
        {prixAffiche && (
          <Text style={rayonStyles.prix} numberOfLines={1}
            accessibilityLabel={t('listeAvancee.prixEstimeA11y', { prix: fmtPrice(prixAffiche.total) })}>
            {t('listeAvancee.prixEstime', { prix: fmtPrice(prixAffiche.total) })}
          </Text>
        )}
      </VueClavier>
      )}

      {annulation && (
        <VueClavier propriete="bottom" valeur={barreBasVisible ? hauteurBarreBas + 8 : 12} style={lstyles.toastAnnuler}
          accessibilityLiveRegion="polite">
          <Text style={lstyles.toastAnnulerTxt} numberOfLines={1}>
            {annulation.message || t('listScreen.supprimes', { count: annulation.retires.length, defaultValue_one: '{{count}} article supprimé', defaultValue_other: '{{count}} articles supprimés' })}
          </Text>
          <TouchableOpacity onPress={annulerSuppression} activeOpacity={0.7} style={lstyles.toastAnnulerBtn} accessibilityRole="button">
            <Text style={lstyles.toastAnnulerBtnTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
          </TouchableOpacity>
        </VueClavier>
      )}

      {scanCodePossible && (scanCodeOuvert || scanDejaOuvert) && (
        <ScannerCodeBarres visible={scanCodeOuvert} onClose={() => setScanCodeOuvert(false)} onCode={surCodeBarres} avecQr />
      )}

      {RechercheGlobale ? (
        <RechercheGlobale visible={rechercheOuverte} onClose={() => setRechercheOuverte(false)} onAjouter={ajouterDepuisRecherche} />
      ) : null}

      {/* Fenêtre unique de Ma Liste : une feuille à la fois. */}
      <Modal visible={feuilleActive !== null && feuillePossible} transparent animationType="fade" onRequestClose={retourFeuille} onDismiss={lancerApresFermeture}>
        <KeyboardAvoidingView behavior="padding" style={[lstyles.modalBackdrop, { paddingTop: insetsListe.top + 8 }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={fermerFeuilleCourante} accessibilityLabel={t('common.close', 'Fermer')} />
          {/* flexShrink : boîte haute + clavier sur petit écran, elle rétrécit (sa liste défile) au lieu
              de déborder en haut, et sa croix reste touchable. */}
          <Animated.View style={[{ flexShrink: 1, marginBottom: insetsListe.bottom + 8 }, glisserFeuille.style]}>
            {contenuFeuille(feuilleActive || derniereFeuilleRef.current)}
            {/* Poignée dans la marge haute de la boîte (24 px), hors de la croix : rien ne bouge dans la boîte. */}
            <ZoneFermer glisser={glisserFeuille} label={t('common.close', 'Fermer')} style={ZONE_FERMER_BOITE} />
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
    </KeyboardAvoidingView>
    </View>
  );
}

// En-têtes de rayon (« Par rayon ») et prix estimé sous le bouton du bas.
const rayonStyles = creerStyles(() => ({
  titre: { ...TYPO.boutonPetit, fontSize: 13, color: THEME.muted, letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 20, marginBottom: 0, marginHorizontal: TAILLES.marge },
  // Gros bouton vert fluo du bas (style Muscu).
  ctaGros: { height: TAILLES.bouton + 6, borderRadius: RAYON.bouton },
  ctaGrosTxt: { fontSize: 17, fontWeight: '800' },
  prix: { marginTop: 8, textAlign: 'center', fontSize: 13, fontWeight: '600', color: THEME.muted, fontVariant: ['tabular-nums'] },
}));
