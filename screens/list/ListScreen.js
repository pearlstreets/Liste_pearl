import React, { useEffect, useMemo, useState } from "react";
import { getSharedWithMe, syncMyList, getMyList, sendShareRequest, revokeShare, searchUsers, getGrantedShares, getPublicProfile, editSharedList } from "../../services/sharedLists";
import { getTokens } from "../../services/api";
import { useTranslation } from 'react-i18next';
import { DeviceEventEmitter, AppState } from 'react-native';
import ImageCache from "../../components/ui/ImageCache";
import { leger, selection } from "../../lib/natif/haptique";
// Coche d'un article : tapotement léger ; décoche : retour de sélection.
const vibrerCoche = (dejaBarre) => (dejaBarre ? selection() : leger());
import Modal from '../../components/DeuxEcrans';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Switch, Keyboard, Pressable, Alert, ActivityIndicator, ScrollView, Platform, KeyboardAvoidingView, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ReorderableList from "react-native-reorderable-list";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useFocusEffect, useRoute } from "@react-navigation/native";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { loadListItems, loadSyncBase, saveSyncBase, creerPersistanceDifferee, loadHistorique, saveHistorique } from "../../lib/listStore";
import { listItemPack } from "../../lib/menus/shopping";
import { openCamera } from "../../utils/openCamera";
import RepeatButton from "../../components/ui/RepeatButton";
import { MARCHE, TAILLES, SERIF, RAYON, TYPO } from "../../components/ui/marche";
import { articlesEssentiels } from "../../lib/menus/acheterIngredients";
import { parseMulti } from "../../lib/parseMulti";
import { fusionnerArticles, fusionnerSynchro } from "../../lib/fusionListe";
import { reconcilierListes } from "../../lib/listesCompte";
import { onMenusRemoteChange } from "../../services/menusSync";
import { scanListPhoto } from "../../services/listScan";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { QtyInput } from "../../components/commun/QtyInput";
import { DragWrap } from "../../components/commun/DragWrap";
import { KEY_ITEMS, KEY_LISTS, KEY_ACTIVE_LIST, DEFAULT_LIST_ID, listItemsKey, KEY_SELECTED } from "../../lib/constants";
import { EVENEMENT_PARTAGE, prendrePartageAOuvrir } from "../../services/pushToucher";
import { useDemandesPartage, DemandesPartageModale } from "./DemandesPartage";
import { allerA } from '../../app/onglets';
import SqueletteListe from "../../components/ui/squelettes/SqueletteListe";
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { useCurrency } from '../../components/commun/devise';
import { useProduitsBoutiques, useFavorisProduits, useProduitsHabituels } from '../shop/rayons/useRayons';
import LigneGlissable from './LigneGlissable';
import { ecouterReseau } from '../../lib/natif/reseau';
import { lireFile, mettreOpsEnAttente, marquerSynchroMaListe, rejouerFile } from '../../lib/fileEnvois';
import ScannerCodeBarres from '../../components/natif/ScannerCodeBarres';
import { cameraDisponible } from '../../lib/natif/camera';
import { dicteeDisponible, demarrerDictee, arreterDictee, annulerDictee } from '../../lib/natif/dictee';
import { produitDepuisCode } from '../../lib/codeBarres';
import { articlesDictes } from '../../lib/dicteeTexte';
import { peekShops, hydrateShops } from '../../lib/shopsCache';
import { prendrePartage, onPartage } from '../../lib/partageEntrant';
import ToastAnnuler from './ToastAnnuler';
import PucesSuggestions from './PucesSuggestions';
import {
  nomNormalise, decouperSaisie, suggestionsSaisie, pucesHabituels, ajouterAHistorique, rangerParRayon,
  estimerPrixListe, fusionConflit, lireVersion, estConflitVersion, appliquerOps, partageModifiable, MAX_OPS,
} from './logiqueListe';

// Préférence « Ranger par rayon » de Ma Liste.
const KEY_PAR_RAYON = 'SG_LIST_PAR_RAYON';
const RAFRAICHISSEMENT_MS = 15000;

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
  // Liste demandée par l'onglet Menus (navigate('myList', { listId, n })) : ouverte
  // une seule fois par demande (n), au chargement ou au retour sur l'onglet.
  const route = useRoute();
  const listeDemandee = route && route.params ? route.params.listId : undefined;
  const listeDemandeeN = route && route.params ? route.params.n : undefined;
  const demandeListeRef = React.useRef(null);
  demandeListeRef.current = listeDemandee != null && listeDemandeeN != null ? { id: String(listeDemandee), n: listeDemandeeN } : null;
  const demandeListeTraiteeRef = React.useRef(null);
  const [text, setText] = useState("");
  const [items, setItems] = useState([]);
  // Faux tant que la liste active n'a pas été lue : squelette au lieu de l'état vide.
  const [listeLue, setListeLue] = useState(false);
  const [, setSelectAll] = useState(false);
  const [, setStrikeAll] = useState(false);
  const [hideCrossed, setHideCrossed] = useState(false);

  const [editVisible, setEditVisible] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editText, setEditText] = useState("");

  const [unitPickerId, setUnitPickerId] = useState(null);
  // Scan : lecture de la photo en cours, puis articles trouvés (null = feuille fermée).
  const [scanBusy, setScanBusy] = useState(false);
  const [scanArticles, setScanArticles] = useState(null); // null = feuille fermée

  // --- Partage de listes (compte marketplace unifié) ---
  const [sharedLists, setSharedLists] = useState([]);          // listes partagées AVEC moi (lecture seule)
  const [viewingShareId, setViewingShareId] = useState(null);  // null = MA liste
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareInput, setShareInput] = useState("");
  const [shareBusy, setShareBusy] = useState(false);
  const [shareSuggestions, setShareSuggestions] = useState([]);
  const [shareInputKey, setShareInputKey] = useState(0); // remonte l'input non contrôlé après un choix
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [granted, setGranted] = useState({ accepted: [], pending: [], count: 0 }); // qui a accès à MA liste
  const [grantedOpen, setGrantedOpen] = useState(false);
  // Pop-up « profil Pearl Streets » d'une personne de « Qui a accès à ma liste ».
  const [profilPartage, setProfilPartage] = useState(null); // { username, user?, loading }
  // Ouvre la fenêtre de partage (bouton « Partager » et « Ajouter une personne »).
  const ouvrirPartage = () => {
    setShareInput(''); setShareInputKey((k) => k + 1); setShareModalOpen(true);
    // Connecté : liste des utilisateurs affichée d'emblée (cache -> instantané).
    // Sans compte : aucune suggestion d'autres utilisateurs (vie privée).
    setShareSuggestions(isLoggedIn ? (shareCache.current.get('') || []) : []);
    getTokens().then((tok) => {
      setIsLoggedIn(!!tok);
      if (tok) fetchShareUsers('');
      else { shareReqId.current++; shareCache.current.clear(); setShareSuggestions([]); }
    }).catch(() => {});
  };
  const ouvrirProfilPartage = async (u) => {
    const username = u?.username;
    if (!username) return;
    setProfilPartage({ username, user: { ...u }, loading: true });
    try {
      const r = await getPublicProfile(username);
      const pu = r && (r.user || r.data?.user);
      setProfilPartage((p) => (p && p.username === username ? { username, user: { ...u, ...(pu || {}) }, loading: false } : p));
    } catch {
      setProfilPartage((p) => (p && p.username === username ? { ...p, loading: false } : p));
    }
  };
  // Demandes de partage reçues + utilisateurs bloqués (fenêtre « Partage de listes »).
  const partage = useDemandesPartage(t);
  const { shareRequests, setShareRequestsVisible, loadShareData } = partage;
  // Demande de partage (push ou lien pearl-list://partage, services/pushToucher.js) :
  // fenêtre « Partage de listes », rechargée. iOS n'empile pas deux Modal : une
  // autre fenêtre de Ma Liste ouverte est fermée d'abord, la suivante vient 300 ms après.
  const autreModaleListe = React.useRef(false);
  const fermerModalesListe = React.useRef(() => {});
  const ouvrirPartageDepuisPush = React.useCallback(() => {
    if (!prendrePartageAOuvrir()) return;
    loadShareData();
    if (autreModaleListe.current) {
      fermerModalesListe.current();
      setTimeout(() => setShareRequestsVisible(true), 300);
    } else {
      setShareRequestsVisible(true);
    }
  }, [loadShareData]);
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
      loadShareData();
      if (autreModaleListe.current) {
        fermerModalesListe.current();
        setTimeout(() => setShareRequestsVisible(true), 300);
      } else {
        setShareRequestsVisible(true);
      }
    });
    return () => sub.remove();
  }, [loadShareData]);
  // L'onglet peut ne pas être monté quand l'évènement part : la demande est
  // aussi prise au focus, avec le compteur des demandes rechargé.
  useFocusEffect(React.useCallback(() => {
    loadShareData();
    ouvrirPartageDepuisPush();
  }, [loadShareData, ouvrirPartageDepuisPush]));
  const shareDebounce = React.useRef(null);
  const shareCache = React.useRef(new Map()); // requête -> résultats (affichage instantané)
  const shareReqId = React.useRef(0);         // ignore les réponses réseau périmées

  // --- Multi-listes (MES listes) ---
  const [myLists, setMyLists] = useState([{ id: DEFAULT_LIST_ID, name: '' }]);
  const [activeListId, setActiveListId] = useState(DEFAULT_LIST_ID);
  const activeListIdRef = React.useRef(activeListId);
  activeListIdRef.current = activeListId;
  const viewingShareIdRef = React.useRef(viewingShareId);
  viewingShareIdRef.current = viewingShareId;
  const myListsRef = React.useRef(myLists);
  myListsRef.current = myLists;
  const [createListOpen, setCreateListOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameId, setRenameId] = useState(null);
  const [renameName, setRenameName] = useState('');
  // Refs pour focus fiable des inputs en modale (New Arch : autoFocus peu fiable).
  const createInputRef = React.useRef(null);
  const renameInputRef = React.useRef(null);
  const shareInputRef = React.useRef(null);
  const editInputRef = React.useRef(null);
  // Fenêtres de Ma Liste ouvertes (lu par ouvrirPartageDepuisPush).
  autreModaleListe.current = switcherOpen || shareModalOpen || grantedOpen || createListOpen || renameOpen || editVisible || unitPickerId !== null || scanArticles !== null;
  fermerModalesListe.current = () => {
    setSwitcherOpen(false); setShareModalOpen(false); setGrantedOpen(false); setProfilPartage(null);
    setCreateListOpen(false); setRenameOpen(false); setUnitPickerId(null);
    setEditVisible(false); setEditId(null); setEditText("");
    setScanArticles(null);
  };
  const activeListName = (myLists.find(l => l.id === activeListId)?.name) || t('tabs.myList');
  const activeShared = viewingShareId != null
    ? sharedLists.find(l => String(l.share_id) === String(viewingShareId))
    : null;
  const readOnly = !!activeShared;
  // Liste reçue modifiable (serveur récent, partage accepté) : cocher, ajouter, supprimer, quantité.
  const partageEditable = readOnly && partageModifiable(activeShared);
  const sourceItems = readOnly ? (Array.isArray(activeShared.items) ? activeShared.items : []) : items;

  // Charge les listes partagées avec moi (si connecté), au focus de l'écran.
  useFocusEffect(React.useCallback(() => {
    let alive = true;
    (async () => {
      try {
        const tok = await getTokens();
        if (alive) setIsLoggedIn(!!tok);
        if (!tok) { if (alive) { setSharedLists([]); setViewingShareId(null); } return; }
        // Connexion faite depuis un autre écran : « Ma liste » du serveur est lue
        // avant tout envoi (reprendreMaListe).
        if (alive && hydrated.current && !serveurLuRef.current) reprendreMaListe();
        const res = await getSharedWithMe();
        if (alive && res && res.status) setSharedLists(res.data?.lists || []);
        const g = await getGrantedShares();
        if (alive && g && g.status && g.data) {
          setGranted({ accepted: g.data.accepted || [], pending: g.data.pending || [], count: g.data.count || 0 });
        }
      } catch {}
    })();
    return () => { alive = false; };
  }, []));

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
  const rafraichirPartages = React.useCallback(async () => {
    try {
      const res = await getSharedWithMe();
      if (opsPartageEnCoursRef.current > 0 || opsEnAttenteRef.current) return;
      if (res && res.status) {
        const lists = res.data?.lists || [];
        setSharedLists(prev => (JSON.stringify(prev) === JSON.stringify(lists) ? prev : lists));
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!ecranVisible || !isLoggedIn) return undefined;
    let etat = AppState.currentState;
    const iv = setInterval(() => {
      if (etat !== 'active') return;
      rafraichirPartages();
      synchroRef.current();
    }, RAFRAICHISSEMENT_MS);
    const sub = AppState.addEventListener('change', (e) => { etat = e; });
    return () => { clearInterval(iv); sub.remove(); };
  }, [ecranVisible, isLoggedIn, rafraichirPartages]);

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
        if (alive && res && res.status) setSharedLists(res.data?.lists || []);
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
  const synchroEnCoursRef = React.useRef(false);
  const synchroARefaireRef = React.useRef(false);
  // Envoi de « Ma liste » impossible (hors connexion) : noté, puis relancé au retour du réseau.
  const synchroEnAttenteRef = React.useRef(false);
  const noterSynchroEnAttente = () => {
    if (synchroEnAttenteRef.current) return;
    synchroEnAttenteRef.current = true;
    marquerSynchroMaListe(true).catch(() => {});
  };
  const effacerSynchroEnAttente = () => {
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
      if (!srv) { noterSynchroEnAttente(); return; } // serveur illisible ou injoignable : rien n'est envoyé, refait au retour du réseau
      // Liste modifiée ou changée pendant la lecture : refaite juste après.
      if (activeListIdRef.current !== DEFAULT_LIST_ID) return;
      if (itemsRef.current !== instantane) { synchroARefaireRef.current = true; return; }
      const base = await loadSyncBase();
      let fusion = fusionnerSynchro(instantane, srv, base);
      if (JSON.stringify(fusion) !== JSON.stringify(srv)) {
        let env = await syncMyList(fusion, '', lireVersion(r));
        for (let essai = 0; essai < 2 && estConflitVersion(env); essai += 1) {
          fusion = fusionConflit(fusion, env.data.items);
          env = await syncMyList(fusion, '', lireVersion(env));
        }
        if (!env || env.status === false) return;
      }
      await saveSyncBase(fusion);
      effacerSynchroEnAttente();
      appliquerFusion(instantane, fusion);
    } catch { noterSynchroEnAttente(); } finally {
      synchroEnCoursRef.current = false;
      if (synchroARefaireRef.current) {
        synchroARefaireRef.current = false;
        setTimeout(() => { synchroRef.current(); }, 300);
      }
    }
  }, [appliquerFusion]);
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
      if (!srv) { noterSynchroEnAttente(); return; } // serveur injoignable : pas d'envoi (la liste du compte est gardée), refait au retour du réseau
      // Relue après la réponse : un ajout fait pendant la lecture est pris en compte.
      const encore = await loadListItems(DEFAULT_LIST_ID, act);
      if (!encore.ok) return;
      const base = await loadSyncBase();
      const fusion = fusionnerSynchro(encore.items, srv, base);
      const payload = JSON.stringify(fusion);
      if (payload !== JSON.stringify(encore.items)) {
        await AsyncStorage.setItem(listItemsKey(DEFAULT_LIST_ID), payload);
        const actNow = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
        if (actNow === DEFAULT_LIST_ID) {
          await AsyncStorage.setItem(KEY_ITEMS, payload);
          if (activeListIdRef.current === DEFAULT_LIST_ID) {
            const depart = itemsRef.current;
            setItems(prev => {
              if (prev === depart && JSON.stringify(prev) === JSON.stringify(encore.items)) return fusion;
              return fusionnerSynchro(prev, fusion, encore.items);
            });
          }
        }
      }
      if (payload !== JSON.stringify(srv)) {
        const env = await syncMyList(fusion, '');
        if (env && env.status === false) return; // envoi refusé : on réessaiera
      }
      await saveSyncBase(fusion);
      serveurLuRef.current = true;
      effacerSynchroEnAttente();
    } catch { noterSynchroEnAttente(); }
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
        setItems(r.items);
        setListeLue(true);
      } catch {}
    });
    return () => sub.remove();
  }, []);
  // Listes nommées sur le compte : fusion avec celles du compte après chaque changement de listes
  // ou d'articles (envoi différé), à la reprise et quand le compte en reçoit de nouvelles.
  const listesCompteRef = React.useRef(null);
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
      setListeLue(true);
      if (ok && (bascule || !externalReload.current)) await AsyncStorage.setItem(KEY_ITEMS, JSON.stringify(parsed));
    } catch {}
    setListeLue(true);
    if (!lisible) return;
    hydrated.current = true;
    reprendreMaListe();
    reconcilierListes().then(r => { if (r && r.changed) DeviceEventEmitter.emit('LISTS_UPDATED'); }).catch(() => {});
  })(); }, []);
  // Déconnexion ou suppression du compte : les listes ont été effacées de
  // l'appareil, on vide aussi celles affichées en mémoire.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('USER_DATA_CLEARED', () => {
      serveurLuRef.current = false;
      persistanceRef.current.annuler();
      setHistorique([]);
      setMyLists([{ id: DEFAULT_LIST_ID, name: '' }]);
      setActiveListId(DEFAULT_LIST_ID);
      setItems([]);
      setSharedLists([]);
      setViewingShareId(null);
      setGranted({ accepted: [], pending: [], count: 0 });
      setIsLoggedIn(false);
      shareCache.current.clear();
    });
    return () => sub.remove();
  }, []);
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
  if (!persistanceRef.current) persistanceRef.current = creerPersistanceDifferee(300);
  useEffect(() => {
    if (!hydrated.current) return;
    dernierEcritRef.current = JSON.stringify(Array.isArray(items) ? items : []);
    persistanceRef.current.planifier(activeListId, items); // canonique de l'active + miroir (compat panier)
  }, [items, activeListId]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') persistanceRef.current.vider();
    });
    return () => { sub.remove(); persistanceRef.current.vider(); };
  }, []);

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
    return () => { persistanceRef.current.vider(); };
  }, []));
  // Ajout au panier (articles rayés) ou écriture venue d'ailleurs : recharge explicite.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('CART_UPDATED', () => { rechargerSiChangeRef.current(); });
    return () => sub.remove();
  }, []);

  const addFromInput = (garderClavier) => {
    const parsed = parseMulti(text);
    if (parsed.length === 0) return;
    ajouterArticles(parsed);
    setText("");
    if (!garderClavier) Keyboard.dismiss();
  };
  // Ajout d'articles { name, qty, unit } : dans ma liste, ou dans la liste reçue modifiable.
  const ajouterArticles = (ajouts) => {
    if (!ajouts || ajouts.length === 0) return;
    if (partageEditable) {
      envoyerOpsPartage(ajouts.map(a => ({ op: 'add', item: { name: a.name, qty: a.qty || 1, unit: a.unit || 'u' } })));
    } else if (!readOnly) {
      setItems(prev => fusionnerArticles(prev, ajouts));
    } else return;
    noterHistorique(ajouts.map(a => a.name));
  };

  // --- Code-barres (expo-camera), dictée (expo-speech-recognition), texte partagé vers l'app ---
  // Modules natifs par lib/natif : sur un binaire qui ne les a pas, boutons cachés et rien ne se passe.
  const scanCodePossible = cameraDisponible();
  const dicteePossible = dicteeDisponible();
  const [scanCodeOuvert, setScanCodeOuvert] = useState(false);
  const [ecoute, setEcoute] = useState(false);
  const champRef = React.useRef(null);
  const texteAvantDictee = React.useRef('');
  const texteDicte = React.useRef('');
  const ajouterArticlesRef = React.useRef(ajouterArticles);
  ajouterArticlesRef.current = ajouterArticles;
  const ouvrirReglages = () => { Linking.openSettings().catch(() => {}); };
  // Produit reconnu : catalogue des boutiques en cache, sinon Open Food Facts, sinon saisie du nom.
  const surCodeBarres = async (code) => {
    let boutiques = peekShops('product_purchase');
    if (!boutiques) boutiques = await hydrateShops('product_purchase');
    const r = await produitDepuisCode(code, { boutiques, lang: langueListe });
    setScanCodeOuvert(false);
    if (r && r.nom) {
      ajouterArticles([{ name: r.nom, qty: 1, unit: 'u' }]);
      return;
    }
    Alert.alert(t('natif.scannerInconnuTitre'), t('natif.scannerInconnuMsg'), [
      { text: t('natif.annuler'), style: 'cancel' },
      { text: t('natif.scannerSaisir'), onPress: () => { if (champRef.current) champRef.current.focus(); } },
    ]);
  };
  // Dictée : le texte s'écrit dans le champ pendant l'écoute, puis devient des articles (parseMulti).
  const finirDictee = () => {
    const dit = texteDicte.current;
    texteDicte.current = '';
    setEcoute(false);
    setText(texteAvantDictee.current);
    if (!dit.trim()) return;
    const ajouts = articlesDictes(dit, langueListe);
    if (ajouts.length > 0) ajouterArticlesRef.current(ajouts);
    else Alert.alert(t('natif.dicter'), t('natif.dicteeRien'));
  };
  const basculerDictee = async () => {
    if (ecoute) { arreterDictee(); return; }
    texteAvantDictee.current = text;
    texteDicte.current = '';
    const r = await demarrerDictee({
      lang: langueListe,
      onPartiel: (p) => { texteDicte.current = p; setText(p); },
      onFinal: (f) => { texteDicte.current = f; },
      onFin: finirDictee,
    });
    if (r === 'ok') { setEcoute(true); return; }
    if (r === 'refus') {
      Alert.alert(t('natif.dicter'), t('natif.dicteeRefus'), [
        { text: t('natif.annuler'), style: 'cancel' },
        { text: t('natif.reglages'), onPress: ouvrirReglages },
      ]);
    } else Alert.alert(t('natif.dicter'), t('natif.dicteeIndispo'));
  };
  useEffect(() => () => annulerDictee(), []);
  // Texte partagé vers Pearl List depuis une autre app : ajouté à la liste, une fois la liste lue.
  useEffect(() => {
    if (!listeLue) return undefined;
    const prendre = () => {
      const d = prendrePartage('liste');
      if (!d || !d.texte) return;
      const ajouts = parseMulti(d.texte);
      if (ajouts.length > 0) ajouterArticlesRef.current(ajouts);
    };
    prendre();
    return onPartage((d) => { if (d && d.type === 'liste') prendre(); });
  }, [listeLue]);
  // Puce de suggestion : ajoutée avec la quantité tapée devant (« 3 poi » -> 3 × la puce),
  // les articles déjà tapés avant la virgule restent dans le champ.
  const choisirPuce = (p) => {
    const { avant, qty } = decouperSaisie(text);
    ajouterArticles([{ name: p.name, qty: text.trim() ? qty : 1, unit: 'u' }]);
    setText(avant ? avant + ', ' : '');
  };

  // --- Scan : photo lue par le serveur, articles proposés dans une feuille ---
  const lancerScan = async () => {
    if (readOnly || scanBusy) return;
    const uri = await openCamera();
    if (!uri) return;
    setScanBusy(true);
    const res = await scanListPhoto(uri, langueListe);
    setScanBusy(false);
    if (res.error === 'login') {
      Alert.alert(t('listScreen.scanLoginTitle'), t('listScreen.scanLoginMsg'), [
        { text: t('listScreen.cancel'), style: 'cancel' },
        { text: t('auth.loginBtn'), onPress: () => DeviceEventEmitter.emit('OPEN_AUTH') },
      ]);
      return;
    }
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
  };
  // Ma Liste vide : les essentiels en un geste (noms dans la langue de l'app).
  const ajouterEssentiels = () => {
    if (readOnly) return;
    const ajouts = articlesEssentiels(t);
    if (ajouts.length > 0) setItems(prev => fusionnerArticles(prev, ajouts));
  };
  const scanCoches = (scanArticles || []).filter(a => a.on);
  const ajouterScan = () => {
    const ajouts = scanCoches.map(({ name, qty, unit }) => ({ name, qty, unit }));
    if (ajouts.length > 0) setItems(prev => fusionnerArticles(prev, ajouts));
    setScanArticles(null);
  };

  const onMinus = id => setItems(prev => prev.map(it => it && it.id === id ? { ...it, qty: Math.max(1, (it.qty || 1) - 1) } : it));
  const onPlus  = id => setItems(prev => prev.map(it => it && it.id === id ? { ...it, qty: (it.qty || 1) + 1 } : it));
  const setQty  = (id, q) => setItems(prev => prev.map(it => it && it.id === id ? { ...it, qty: q } : it));
  const setUnit = (id, u) => setItems(items.map(it => it.id === id ? { ...it, unit: u } : it));
  const toggleSelected = id => setItems(items.map(it => it.id === id ? { ...it, selected: !it.selected } : it));
  const toggleCrossed  = id => setItems(prev => prev.map(it => it && it.id === id ? { ...it, crossed: !it.crossed, crossedAt: Date.now(), selected: it.crossed ? it.selected : false } : it));

  const toggleSelectAll = () => {
    const v = !toutCoche; setSelectAll(v);
    setItems(items.map(it => it.crossed ? it : { ...it, selected: v }));
  };
  const toggleStrikeAll = () => {
    const v = !toutBarre; setStrikeAll(v);
    const quand = Date.now();
    setItems(items.map(it => ({ ...it, crossed: v, crossedAt: it.crossed === v ? it.crossedAt : quand, selected: v ? false : it.selected })));
  };

  // --- Suppression par glissement, avec « Annuler » (5 s) ---
  const [annulable, setAnnulable] = useState(null); // { message, restaurer }
  const finAnnulation = React.useCallback(() => setAnnulable(null), []);
  const supprimerAvecAnnulation = (id) => {
    const avant = itemsRef.current;
    const idx = avant.findIndex(it => it && it.id === id);
    if (idx < 0) return;
    const article = avant[idx];
    const listeId = activeListIdRef.current;
    setItems(prev => prev.filter(it => !(it && it.id === id)));
    setAnnulable({
      message: t('listeAvancee.articleSupprime', { nom: article.name }),
      restaurer: () => {
        if (activeListIdRef.current !== listeId || viewingShareIdRef.current != null) return;
        setItems(prev => (prev.some(x => x && x.id === id) ? prev : [...prev.slice(0, idx), article, ...prev.slice(idx)]));
      },
    });
  };

  // --- Liste reçue modifiable : opérations envoyées au serveur, affichées tout de suite ---
  const envoyerOpsPartage = async (ops, liste = activeShared) => {
    if (!partageModifiable(liste) || !liste.owner || liste.owner.id == null || !ops || ops.length === 0) return;
    const shareId = String(liste.share_id);
    const lot = ops.slice(0, MAX_OPS);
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
        majListe(x => ({ ...x, items: d.items, version: typeof d.version === 'number' ? d.version : x.version }));
      } else if (r && r.status === 403) refus = true;
    } catch {
      // Pas de réponse (hors connexion) : l'opération est gardée et renvoyée au retour du réseau.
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
      synchroniser: avecSynchro ? () => (serveurLuRef.current ? synchroRef.current() : reprendreMaListe()) : undefined,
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
  const changerQtePartage = (item, qty) => {
    const liste = activeShared;
    if (!partageModifiable(liste)) return;
    const q = Math.max(1, Number(qty) || 1);
    const shareId = String(liste.share_id);
    const op = { op: 'qty', name: item.name, qty: q };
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
  const basculerPartage = (item) => envoyerOpsPartage([{ op: 'toggle', name: item.name, crossed: !item.crossed }]);
  const supprimerPartage = (item) => {
    const liste = activeShared;
    const shareId = String(liste.share_id);
    envoyerOpsPartage([{ op: 'remove', name: item.name }], liste);
    setAnnulable({
      message: t('listeAvancee.articleSupprime', { nom: item.name }),
      restaurer: () => {
        if (String(viewingShareIdRef.current) !== shareId) return;
        envoyerOpsPartage([
          { op: 'add', item: { name: item.name, qty: Number(item.qty) || 1, unit: item.unit || 'u' } },
          ...(item.crossed ? [{ op: 'toggle', name: item.name, crossed: true }] : []),
        ], liste);
      },
    });
  };

  // Les articles barrés descendent TOUJOURS en bas de liste, sans perdre leur
  // ordre relatif (tri stable) ni celui des articles restants. L'ordre manuel
  // (flèches) porte donc sur les articles actifs, ce qui est ce qu'on veut.
  // Deux listes séparées : la liste DÉPLAÇABLE ne contient que les articles
  // actifs, les barrés sont rendus dans un pied de liste fixe. Ils sont donc
  // toujours en bas par construction, et aucun glisser-déposer ne peut les
  // atteindre — c'est ce qui garantit que l'affichage ne peut pas se
  // désynchroniser des données.
  const activeItems = useMemo(() => sourceItems.filter(i => i && !i.crossed), [sourceItems]);
  const crossedItems = useMemo(
    () => (hideCrossed ? [] : sourceItems.filter(i => i && i.crossed)),
    [sourceItems, hideCrossed],
  );
  // --- Suggestions : habituels (commandes et favoris), historique des listes, catalogue ---
  const { produits } = useProduitsBoutiques(true);
  const { favoris } = useFavorisProduits(true);
  const { habituels } = useProduitsHabituels(produits, favoris, true);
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
  const puces = useMemo(() => {
    if (!peutAjouter) return [];
    if (text.trim()) return suggestionsSaisie({ texte: text, habituels: nomsHabituels, historique, catalogue: produits, dejaDansListe: activeItems });
    if (sourceItems.length === 0) return [];
    return pucesHabituels({ habituels: nomsHabituels, historique, dejaDansListe: activeItems });
  }, [peutAjouter, text, nomsHabituels, historique, produits, activeItems, sourceItems.length]);

  // --- Ranger par rayon (préférence mémorisée) : en-têtes de rayon, glisser-déposer coupé ---
  const [parRayon, setParRayon] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY_PAR_RAYON).then(v => setParRayon(v === '1')).catch(() => {});
  }, []);
  const basculerParRayon = () => {
    const v = !parRayon;
    setParRayon(v);
    AsyncStorage.setItem(KEY_PAR_RAYON, v ? '1' : '0').catch(() => {});
  };
  const cacheRayonRef = React.useRef({ produits: null, cache: new Map() });
  const donneesListe = useMemo(() => {
    if (!parRayon) return activeItems;
    if (cacheRayonRef.current.produits !== produits) cacheRayonRef.current = { produits, cache: new Map() };
    const groupes = rangerParRayon(activeItems, produits, cacheRayonRef.current.cache);
    // Un seul groupe sans rayon reconnu (catalogue absent) : pas d'en-tête.
    if (groupes.length === 1 && groupes[0].cle === '_') return activeItems;
    const out = [];
    groupes.forEach(g => {
      out.push({ __rayon: true, id: 'rayon:' + g.cle, nom: g.nom });
      g.items.forEach(it => out.push(it));
    });
    return out;
  }, [parRayon, activeItems, produits]);

  // --- Prix estimé de ma liste (boutique la moins chère couvrant le plus d'articles) ---
  const [prixEstime, setPrixEstime] = useState(null);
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

  // États des pastilles calculés sur les articles (et non un état local).
  const toutCoche = activeItems.length > 0 && activeItems.every(i => i.selected);
  const toutBarre = sourceItems.length > 0 && sourceItems.every(i => i && i.crossed);

  const openEdit = (it) => { setEditId(it.id); setEditText(it.name); setEditVisible(true); };
  const closeEdit = () => { setEditVisible(false); setEditId(null); setEditText(""); };
  const saveEdit = () => {
    if (!editText.trim()) { closeEdit(); return; }
    setItems(prev => prev.map(it => it.id === editId ? { ...it, name: editText.trim() } : it));
    closeEdit();
  };
  // « Supprimer cet article » depuis « Modifier l'article », après confirmation.
  const deleteEditedItem = () => {
    const id = editId;
    if (id == null) return;
    Alert.alert(
      t('listScreen.deleteThisItem'),
      t('listScreen.deleteThisItemConfirm'),
      [
        { text: t('listScreen.cancel'), style: 'cancel' },
        { text: t('listScreen.delete'), style: 'destructive', onPress: () => {
          setItems(prev => prev.filter(it => it.id !== id));
          closeEdit();
        }},
      ]
    );
  };

  // --- Multi-listes : bascule / création / suppression ---
  const switchOwnList = async (id) => {
    if (id === activeListId && viewingShareId == null) { setSwitcherOpen(false); return; }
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
        setSwitcherOpen(false);
        Alert.alert(t('listScreen.listUnreadable'));
        return;
      }
      const parsed = lu.items;
      setActiveListId(id);
      setItems(parsed);
      setViewingShareId(null);
      setSelectAll(false); setStrikeAll(false);
      await AsyncStorage.setItem(KEY_ITEMS, JSON.stringify(parsed)); // miroir immédiat (panier)
      await AsyncStorage.setItem(KEY_ACTIVE_LIST, id);
    } catch {}
    setSwitcherOpen(false);
  };

  const switchOwnListRef = React.useRef(switchOwnList);
  switchOwnListRef.current = switchOwnList;

  // Création via modale custom (cross-platform iOS + Android — Alert.prompt est iOS-only).
  const createList = () => {
    setSwitcherOpen(false);
    setNewListName('');
    setCreateListOpen(true);
  };
  const confirmCreateList = async () => {
    const nm = (newListName || '').trim();
    if (!nm) { setCreateListOpen(false); return; }
    const id = 'l_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const next = [...myLists, { id, name: nm }];
    setMyLists(next);
    try {
      await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(next));
      await AsyncStorage.setItem(listItemsKey(id), JSON.stringify([]));
    } catch {}
    setCreateListOpen(false);
    await switchOwnList(id);
  };

  const deleteList = (id) => {
    if (id === DEFAULT_LIST_ID) return;
    Alert.alert(
      t('listScreen.deleteListTitle', 'Supprimer la liste'),
      t('listScreen.deleteListConfirm', 'Cette liste et son contenu seront supprimés.'),
      [
        { text: t('listScreen.cancel'), style: 'cancel' },
        { text: t('listScreen.delete'), style: 'destructive', onPress: async () => {
          try {
            const next = myLists.filter(l => l.id !== id);
            setMyLists(next);
            persistanceRef.current.annuler(id);
            await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(next));
            await AsyncStorage.removeItem(listItemsKey(id));
            if (activeListId === id) await switchOwnList(DEFAULT_LIST_ID);
          } catch {}
        }},
      ]
    );
  };

  // Renommage d'une liste (modale custom cross-platform).
  const renameList = (l) => {
    setSwitcherOpen(false);
    setRenameId(l.id);
    setRenameName(l.name || (l.id === DEFAULT_LIST_ID ? t('tabs.myList') : ''));
    setRenameOpen(true);
  };
  const confirmRenameList = async () => {
    const nm = (renameName || '').trim();
    if (!nm || !renameId) { setRenameOpen(false); return; }
    const next = myLists.map(l => l.id === renameId ? { ...l, name: nm } : l);
    setMyLists(next);
    try { await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(next)); } catch {}
    setRenameOpen(false);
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

  // Envoi d'une demande de partage — réutilisé par le bouton ET la touche Entrée du clavier.
  const submitShareRequest = async () => {
    const id = (shareInput || '').trim();
    if (!id || shareBusy) return;
    setShareBusy(true);
    try {
      const res = await sendShareRequest(id);
      const ok = !!(res && res.status);
      if (ok) { setShareModalOpen(false); setShareInput(''); }
      Alert.alert(
        ok ? t('listScreen.shareSentTitle', 'Demande envoyée') : t('listScreen.shareFailedTitle', 'Échec'),
        (res && res.message) || (ok ? t('listScreen.shareSentMsg', 'La personne recevra votre demande de partage à accepter.') : t('listScreen.shareFailedMsg', "Impossible d'envoyer la demande."))
      );
    } catch (e) {
      Alert.alert(t('listScreen.shareFailedTitle', 'Échec'), t('auth.errorNetwork', 'Connexion au serveur impossible.'));
    }
    setShareBusy(false);
  };

  // Rendu d'une ligne. `drag` n'est fourni que pour les articles actifs de la
  // liste déplaçable ; les barrés sont rendus sans lui (pied de liste fixe).
  const renderRow = (item, drag) => {
    const isCrossed = !!item.crossed;
    const paquet = listItemPack(item, tMenus, optsPaquet);
    const libellesGlisser = {
      libelleCocher: t('listeAvancee.cocher'),
      libelleDecocher: t('listeAvancee.decocher'),
      libelleSupprimer: t('listeAvancee.supprimer'),
    };
    const actionsA11y = [{ name: 'delete', label: t('listeAvancee.supprimer') }];
    if (partageEditable) {
      // Liste reçue modifiable : cocher, quantité, glisser pour cocher ou supprimer.
      return (
        <LigneGlissable barre={isCrossed} onCocher={() => basculerPartage(item)} onSupprimer={() => supprimerPartage(item)} {...libellesGlisser}>
          <View style={[lstyles.card, isCrossed && { opacity: 0.62 }]}>
            <View style={{ flex: 1, marginRight: 8 }} accessible accessibilityActions={actionsA11y}
              onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'delete') supprimerPartage(item); }}>
              <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>{paquet.name}</Text>
              {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
            </View>
            <View style={[lstyles.stepper, isCrossed && { opacity: 0.5 }]}>
              <RepeatButton onPress={() => !isCrossed && changerQtePartage(item, (Number(item.qty) || 1) - 1)} onLongAction={() => {}} style={lstyles.stepBtn}
                accessibilityLabel={t('listeAvancee.diminuer')}><Ionicons name="remove" size={14} color={THEME.ink} /></RepeatButton>
              <Text style={lstyles.stepQty} numberOfLines={1}>{(item.qty || 1)}{item.unit && item.unit !== 'u' ? ' ' + item.unit : ''}</Text>
              <RepeatButton onPress={() => !isCrossed && changerQtePartage(item, (Number(item.qty) || 1) + 1)} onLongAction={() => {}} style={lstyles.stepBtn}
                accessibilityLabel={t('listeAvancee.augmenter')}><Ionicons name="add" size={14} color={THEME.ink} /></RepeatButton>
            </View>
            <TouchableOpacity onPress={() => { vibrerCoche(isCrossed); basculerPartage(item); }} activeOpacity={0.7} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} style={{ marginLeft: 8 }}
              accessibilityRole="checkbox" accessibilityState={{ checked: !!isCrossed }} accessibilityLabel={t('listScreen.markBought', 'Marquer comme acheté')}>
              <View style={[lstyles.doneBtn, isCrossed && lstyles.doneBtnOn]}>
                <Ionicons name="checkmark" size={15} color={isCrossed ? MARCHE.surAccent : THEME.faint} />
              </View>
            </TouchableOpacity>
          </View>
        </LigneGlissable>
      );
    }
    if (readOnly) {
      // Vue lecture seule d'une liste partagée par quelqu'un d'autre.
      return (
        <View style={[lstyles.card, isCrossed && { opacity: 0.55 }]}>
          <View style={[lstyles.check, item.selected && !isCrossed && lstyles.checkOn]}>
            {item.selected && !isCrossed ? <Ionicons name="checkmark-sharp" size={16} color={MARCHE.surAccent} /> : null}
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>{paquet.name}</Text>
            {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
          </View>
          <Text style={lstyles.stepQty} numberOfLines={1}>{(item.qty || 1)}{item.unit && item.unit !== 'u' ? ' ' + item.unit : ''}</Text>
        </View>
      );
    }
    return (
    <LigneGlissable barre={isCrossed} onCocher={() => toggleCrossed(item.id)} onSupprimer={() => supprimerAvecAnnulation(item.id)} {...libellesGlisser}>
    <Pressable
      onLongPress={drag}
      delayLongPress={220}
      style={({ pressed }) => [lstyles.card, isCrossed && { opacity: 0.62 }, pressed && drag && { opacity: 0.9 }]}
      accessibilityHint={drag ? t('listScreen.dragHint', 'Appui long pour déplacer') : undefined}
    >
      {/* Select checkbox */}
      <TouchableOpacity onPress={() => !isCrossed && toggleSelected(item.id)} activeOpacity={0.7} hitSlop={{top:9,bottom:9,left:9,right:9}}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!(item.selected && !isCrossed) }} accessibilityLabel={paquet.name}>
        <View style={[lstyles.check, item.selected && !isCrossed && lstyles.checkOn]}>
          {item.selected && !isCrossed ? <Ionicons name="checkmark-sharp" size={16} color={MARCHE.surAccent} /> : null}
        </View>
      </TouchableOpacity>

      {/* Name — tap to edit, appui long pour déplacer la ligne */}
      <TouchableOpacity onPress={() => openEdit(item)} onLongPress={drag} delayLongPress={220} activeOpacity={0.7} style={{ flex: 1, marginLeft: 12, marginRight: 8 }}
        accessibilityActions={actionsA11y} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'delete') supprimerAvecAnnulation(item.id); }}>
        <Text numberOfLines={1} style={[lstyles.itemName, isCrossed && lstyles.itemNameCrossed]}>{paquet.name}</Text>
        {paquet.detail ? <Text numberOfLines={1} style={lstyles.itemPack}>{paquet.detail}</Text> : null}
      </TouchableOpacity>

      {/* Quantity stepper */}
      <View style={[lstyles.stepper, isCrossed && { opacity: 0.5 }]}>
        <RepeatButton onPress={() => !isCrossed && onMinus(item.id)} onLongAction={() => !isCrossed && onMinus(item.id)} style={lstyles.stepBtn}><Ionicons name="remove" size={14} color={THEME.ink} /></RepeatButton>
        {isCrossed ? (
          <Text style={lstyles.stepQty} numberOfLines={1}>{item.qty || 1}</Text>
        ) : (
          <QtyInput value={item.qty || 1} onCommit={(q) => setQty(item.id, q)} />
        )}
        <RepeatButton onPress={() => !isCrossed && onPlus(item.id)} onLongAction={() => !isCrossed && onPlus(item.id)} style={lstyles.stepBtn}><Ionicons name="add" size={14} color={THEME.ink} /></RepeatButton>
      </View>

      {/* Unit chip — tap to choose kg/g/L/mL/cL/mg */}
      <TouchableOpacity
        onPress={() => !isCrossed && setUnitPickerId(item.id)}
        activeOpacity={0.7}
        disabled={isCrossed}
        hitSlop={{top:6,bottom:6,left:4,right:4}}
        style={[lstyles.unitChip, (item.unit && item.unit !== 'u') && lstyles.unitChipOn, isCrossed && { opacity: 0.5 }]}
      >
        <Text style={[lstyles.unitChipTxt, (item.unit && item.unit !== 'u') && lstyles.unitChipTxtOn]} numberOfLines={1}>
          {item.unit && item.unit !== 'u' ? item.unit : t('listScreen.unitPiece', 'u')}
        </Text>
      </TouchableOpacity>

      {/* Done toggle */}
      <TouchableOpacity onPress={() => { vibrerCoche(isCrossed); toggleCrossed(item.id); }} activeOpacity={0.7} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} style={{ marginLeft: 8 }}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!isCrossed }} accessibilityLabel={t('listScreen.markBought', 'Marquer comme acheté')}>
        <View style={[lstyles.doneBtn, isCrossed && lstyles.doneBtnOn]}>
          <Ionicons name="checkmark" size={15} color={isCrossed ? MARCHE.surAccent : THEME.faint} />
        </View>
      </TouchableOpacity>
    </Pressable>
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
      <DragWrap enabled={!parRayon && !partageEditable && activeItems.length > 1}>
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

  // Articles envoyés vers l'optimiseur : JAMAIS les articles barrés.
  // Priorité aux articles cochés ; sinon tous les non-barrés. Un seul critère,
  // visible dans le libellé du bouton (fini le fallback caché « tout envoyer »).
  const selectableItems = items.filter(it => it && !it.crossed);
  const selectedForSend = selectableItems.filter(it => it.selected || it.checked);
  // Plus de repli silencieux vers « tout envoyer » : on n'envoie QUE ce qui est
  // coché, et le bouton n'apparaît que dans ce cas (demande user).
  const itemsToSend = selectedForSend;

  const Header = (
    <View style={lstyles.header}>
      <View style={lstyles.headerRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={lstyles.title} numberOfLines={1}>{readOnly ? (activeShared.owner?.name || t('tabs.myList')) : t('tabs.myList')}</Text>
          <Text style={lstyles.subtitle} numberOfLines={1}>{readOnly ? (partageEditable ? t('listeAvancee.partageModifiable') : t('listScreen.readOnlyShared', 'Liste partagée · lecture seule')) : t('counts.listSelected', { count: items.filter(it => it && it.selected && !it.crossed).length })}</Text>
        </View>
        {/* Seule « Ma liste » (par défaut) est partagée et sauvegardée sur le compte. */}
        {!readOnly && activeListId === DEFAULT_LIST_ID && (
          <TouchableOpacity onPress={ouvrirPartage} activeOpacity={0.8} style={lstyles.scanBtn}>
            <Ionicons name="share-social-outline" size={16} color={THEME.brandDark} />
            <Text style={lstyles.scanTxt} numberOfLines={1}>{t('listScreen.share', 'Partager')}</Text>
          </TouchableOpacity>
        )}
        {!readOnly && (
          <TouchableOpacity onPress={lancerScan} disabled={scanBusy} activeOpacity={0.8} style={lstyles.scanBtn}>
            {scanBusy
              ? <ActivityIndicator size="small" color={THEME.brandDark} />
              : <Ionicons name="scan-outline" size={16} color={THEME.brandDark} />}
            <Text style={lstyles.scanTxt} numberOfLines={1}>{t('listScreen.scan')}</Text>
          </TouchableOpacity>
        )}
      </View>
      {scanBusy && (
        <View style={{ flexDirection:'row', alignItems:'center', marginTop:8 }}>
          <ActivityIndicator size="small" color={THEME.brandDark} />
          <TexteEquilibre style={{ marginLeft:8, color:THEME.faint, fontSize:13 }}>{t('listScreen.scanReading')}</TexteEquilibre>
        </View>
      )}

      {/* Nom de liste à gauche, badge de partage aligné à DROITE sur la même ligne. */}
      <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginTop:12 }}>
        <TouchableOpacity onPress={() => setSwitcherOpen(true)} activeOpacity={0.8}
          style={{ flexDirection:'row', alignItems:'center', backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, borderRadius:RAYON.bouton, paddingHorizontal:12, height:TAILLES.boutonPetit, flexShrink:1 }}>
          <Ionicons name="swap-horizontal" size={16} color={THEME.brandDark} />
          <Text style={{ marginHorizontal:8, ...TYPO.boutonPetit, color:THEME.ink, maxWidth:190 }} numberOfLines={1}>
            {readOnly ? (activeShared.owner?.name || t('tabs.myList')) : activeListName}
          </Text>
          <Ionicons name="chevron-down" size={15} color={THEME.faint} />
        </TouchableOpacity>

        <View style={{ flexDirection:'row', alignItems:'center' }}>
        {/* Demandes de partage reçues et utilisateurs bloqués (connecté) : pastille rouge du nombre de demandes. */}
        {!readOnly && isLoggedIn && (
          <TouchableOpacity onPress={() => { loadShareData(); setShareRequestsVisible(true); }} activeOpacity={0.8}
            accessibilityRole="button" accessibilityLabel={shareRequests.length > 0 ? `${t('profile.listShares')}, ${t('counts.pendingRequests', { count: shareRequests.length })}` : t('profile.listShares')}
            style={{ flexDirection:'row', alignItems:'center', justifyContent:'center', backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, borderRadius:RAYON.bouton, paddingHorizontal:12, height:TAILLES.boutonPetit, marginLeft:8 }}>
            <Ionicons name="mail-outline" size={16} color={THEME.brandDark} />
            {shareRequests.length > 0 && (
              <View style={{ backgroundColor: THEME.danger, borderRadius:10, minWidth:20, height:20, alignItems:'center', justifyContent:'center', paddingHorizontal:5, marginLeft:6 }}>
                <Text style={{ color:'#fff', fontWeight:'800', fontSize: 12, fontVariant:['tabular-nums'] }} numberOfLines={1}>{shareRequests.length}</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
        {/* Ma liste est partagée : icône + nombre. Un appui montre qui y a accès. */}
        {!readOnly && (granted.accepted.length > 0 || granted.pending.length > 0) && (
          <TouchableOpacity onPress={() => setGrantedOpen(true)} activeOpacity={0.8}
            style={{ flexDirection:'row', alignItems:'center', justifyContent:'center', backgroundColor:THEME.terraSoft, borderRadius:RAYON.bouton, paddingHorizontal:12, height:TAILLES.boutonPetit, marginLeft:8 }}>
            <Ionicons name="people" size={16} color={THEME.terraDark} />
            <Text style={{ marginLeft:8, ...TYPO.boutonPetit, color:THEME.terraDark, fontVariant:['tabular-nums'] }} numberOfLines={1}>
              {granted.accepted.length}
              {granted.pending.length > 0 ? ` (+${granted.pending.length})` : ''}
            </Text>
          </TouchableOpacity>
        )}
        </View>
      </View>

      {peutAjouter && (<>
      <View style={lstyles.inputWrap}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
        <TextInput
          ref={champRef}
          autoCorrect={true}
          spellCheck={true}
          autoCapitalize="sentences"
          keyboardType="default"
          textContentType="none"
          secureTextEntry={false}
          value={text}
          onChangeText={setText}
          placeholder={ecoute ? t('natif.dicteeEcoute') : t('listScreen.inputPlaceholderCourt', 'Ajouter un article (ex : 2 pommes)')}
          placeholderTextColor={THEME.faint}
          numberOfLines={1}
          style={[lstyles.input, dicteePossible && { paddingEnd: 48 }]}
          editable={!ecoute}
          returnKeyType="done"
          blurOnSubmit={false}
          onSubmitEditing={() => addFromInput(true)}
        />
        {dicteePossible && (
          <TouchableOpacity onPress={basculerDictee} activeOpacity={0.85}
            style={[natifStyles.micBtn, ecoute && natifStyles.micBtnOn]}
            accessibilityRole="button"
            accessibilityLabel={ecoute ? t('natif.dicteeArreter') : t('natif.dicter')}
            accessibilityState={{ selected: ecoute }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Ionicons name={ecoute ? 'mic' : 'mic-outline'} size={20} color={ecoute ? MARCHE.surAccent : THEME.ink} />
          </TouchableOpacity>
        )}
        </View>
        {scanCodePossible && (
          <TouchableOpacity onPress={() => setScanCodeOuvert(true)} activeOpacity={0.85} style={lstyles.addBtn}
            accessibilityRole="button" accessibilityLabel={t('natif.scannerA11y')}>
            <Ionicons name="barcode-outline" size={22} color={MARCHE.ink} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => addFromInput(false)} activeOpacity={0.85} style={lstyles.addBtn}>
          <Ionicons name="add" size={26} color={MARCHE.ink} />
        </TouchableOpacity>
      </View>
      <PucesSuggestions
        puces={puces}
        titre={text.trim() ? null : t('listeAvancee.habituels')}
        onChoisir={choisirPuce}
        libelleAjouter={(nom) => t('listeAvancee.ajouterNom', { nom })}
      />
      </>)}

      {!readOnly && (<>
      {items.length > 0 && (
      <View style={[lstyles.toolRow, { flexWrap: 'wrap', rowGap: 8 }]}>
        <TouchableOpacity onPress={toggleSelectAll} activeOpacity={0.8} style={[lstyles.pill, toutCoche && lstyles.pillOn]}>
          <Text style={[lstyles.pillTxt, toutCoche && lstyles.pillTxtOn]} numberOfLines={1}>{t(toutCoche ? 'listScreen.deselectAll' : 'listScreen.selectAll')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={toggleStrikeAll} activeOpacity={0.8} style={[lstyles.pill, toutBarre && lstyles.pillOnDark]}>
          <Text style={[lstyles.pillTxt, toutBarre && lstyles.pillTxtOn]} numberOfLines={1}>{t('listScreen.strikeAll')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={basculerParRayon} activeOpacity={0.8} style={[lstyles.pill, parRayon && lstyles.pillOn]}
          accessibilityRole="switch" accessibilityState={{ checked: parRayon }} accessibilityLabel={t('listeAvancee.parRayon')}>
          <Text style={[lstyles.pillTxt, parRayon && lstyles.pillTxtOn]} numberOfLines={1}>{t('listeAvancee.parRayon')}</Text>
        </TouchableOpacity>
        {items.some(it => it && it.selected && !it.crossed) && (
          <TouchableOpacity onPress={() => {
            const count = items.filter(it => it && it.selected && !it.crossed).length;
            Alert.alert(t('listScreen.deleteTitle'), `${t('listScreen.deleteConfirm')} ${t('counts.listSelected', { count })}`, [
              { text: t('listScreen.cancel'), style: 'cancel' },
              { text: t('listScreen.delete'), style: 'destructive', onPress: () => {
                setItems(prev => prev.filter(it => it && !(it.selected && !it.crossed)));
                setSelectAll(false);
              }}
            ]);
          }} activeOpacity={0.8} style={lstyles.delPill}>
            <Ionicons name="trash-outline" size={16} color={THEME.danger} />
            <Text style={lstyles.delTxt} numberOfLines={1}>{items.filter(it => it && it.selected && !it.crossed).length}</Text>
          </TouchableOpacity>
        )}
      </View>
      )}
      </>)}
    </View>
  );

  return (
    <View style={lstyles.screen}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <SafeAreaView style={lstyles.screen} edges={['top']}>
      <ReorderableList
        data={donneesListe}
        onReorder={onReorder}
        keyExtractor={(it) => String(it.id != null ? it.id : 'n:' + nomNormalise(it.name))}
        renderItem={renderItem}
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
                <TexteEquilibre style={lstyles.emptyTitle}>{t('listScreen.noItems')}</TexteEquilibre>
                <TexteEquilibre style={lstyles.emptyHint}>{t('listScreen.inputPlaceholder')}</TexteEquilibre>
              </View>
            ) : (
              <View style={videStyles.zone}>
                <TexteEquilibre style={videStyles.titre}>{t('listScreen.videTitre')}</TexteEquilibre>
                <TexteEquilibre style={videStyles.texte}>{t('listScreen.videTexte')}</TexteEquilibre>
                <TouchableOpacity
                  onPress={() => allerA(navigation, 'menus')}
                  activeOpacity={0.85}
                  style={[videStyles.bouton, videStyles.boutonNoir]}
                  accessibilityRole="button"
                >
                  <Ionicons name="restaurant-outline" size={18} color={MARCHE.surAccent} />
                  <Text style={[videStyles.boutonTxt, { color: MARCHE.surAccent }]} numberOfLines={1}>{t('listScreen.videComposer')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={ajouterEssentiels}
                  activeOpacity={0.85}
                  style={videStyles.bouton}
                  accessibilityRole="button"
                >
                  <Ionicons name="basket-outline" size={18} color={MARCHE.ink} />
                  <Text style={videStyles.boutonTxt} numberOfLines={1}>{t('listScreen.videEssentiels')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={lancerScan}
                  disabled={scanBusy}
                  activeOpacity={0.85}
                  style={videStyles.bouton}
                  accessibilityRole="button"
                  accessibilityState={{ busy: scanBusy }}
                >
                  {scanBusy ? <ActivityIndicator size="small" color={MARCHE.ink} /> : <Ionicons name="scan-outline" size={18} color={MARCHE.ink} />}
                  <Text style={videStyles.boutonTxt} numberOfLines={1}>{t('listScreen.videScanner')}</Text>
                </TouchableOpacity>
              </View>
            )
          ) : null
        }
        // Les articles barrés vivent hors de la zone déplaçable : toujours en
        // bas, jamais déplaçables, donc jamais de conflit avec le drag.
        ListFooterComponent={
          crossedItems.length ? (
            <View>{crossedItems.map(it => (
              <View key={String(it.id != null ? it.id : 'n:' + nomNormalise(it.name))}>{renderRow(it, undefined)}</View>
            ))}</View>
          ) : null
        }
        contentContainerStyle={(activeItems.length === 0 && crossedItems.length === 0) ? { flexGrow: 1 } : { paddingBottom: 180 }}
      />

      {!readOnly && (
      <View style={lstyles.bottomWrap}>
        {/* Toute la ligne bascule l'option : le Switch seul offrait une cible
            minuscule et restait insensible au toucher. */}
        <Pressable
          onPress={() => setHideCrossed(v => !v)}
          hitSlop={{ top: 10, bottom: 10, left: 20, right: 20 }}
          style={[lstyles.hideRow, itemsToSend.length > 0 && lstyles.hideRowAvecBouton]}
          accessibilityRole="switch"
          accessibilityState={{ checked: hideCrossed }}
          accessibilityLabel={t('listScreen.hideStriked')}
        >
          <Switch
            value={hideCrossed}
            onValueChange={setHideCrossed}
            pointerEvents="none"
            trackColor={{ true: THEME.terra, false: THEME.borderInput }}
            thumbColor="#fff"
            style={{ transform:[{ scale:0.85 }] }}
          />
          <Text style={lstyles.hideTxt}>{t('listScreen.hideStriked')}</Text>
        </Pressable>
        {itemsToSend.length > 0 && (
        <TouchableOpacity activeOpacity={0.9} style={lstyles.cta}
        accessibilityRole="button" accessibilityLabel={`${t('listScreen.compareMyList')} (${itemsToSend.length})`} onPress={async ()=>{
        try{
          // Un seul critère : les articles à envoyer (non barrés), jamais les barrés.
          const chosen = itemsToSend.map(it=>({
            name: String(it.name||it.title||'').trim(),
            qty: Number(it.qty||it.quantity||1),
            unit: it.unit || 'u',
            // Article venu de Menus : noms français équivalents pour la correspondance
            // (valables tant que le nom n'a pas été modifié).
            ...((Array.isArray(it.matchNames) && it.matchNames.length && it.matchFor === it.name) ? { matchNames: it.matchNames, matchFor: it.name } : {}),
            // Liste d'origine : l'ajout au panier raye dans CETTE liste, même si
            // une autre est devenue active entre-temps (sans listId : l'active).
            listId: activeListId,
          })).filter(it=>it.name);
          await AsyncStorage.setItem(KEY_SELECTED, JSON.stringify(chosen));
        }catch(e){}
        DeviceEventEmitter.emit('PRODUCTS_RESET');
        allerA(navigation, 'products');
      }}>
          <Ionicons name="bag-check-outline" size={18} color={MARCHE.surAccent} />
          <Text style={lstyles.ctaTxt} numberOfLines={1}>{t('listScreen.compareMyList')} ({itemsToSend.length})</Text>
        </TouchableOpacity>
        )}
        {prixEstime && (
          <Text style={rayonStyles.prix} numberOfLines={1}
            accessibilityLabel={t('listeAvancee.prixEstimeA11y', { prix: fmtPrice(prixEstime.total) })}>
            {t('listeAvancee.prixEstime', { prix: fmtPrice(prixEstime.total) })}
          </Text>
        )}
      </View>
      )}

      <ToastAnnuler annulable={annulable} libelleAnnuler={t('listeAvancee.annuler')} onFin={finAnnulation} />
      {scanCodePossible && (
        <ScannerCodeBarres visible={scanCodeOuvert} onClose={() => setScanCodeOuvert(false)} onCode={surCodeBarres} />
      )}

      {/* Switcher : Mes listes (+ créer) / listes partagées avec moi */}
      <Modal visible={switcherOpen} transparent animationType="fade" onRequestClose={() => setSwitcherOpen(false)}>
        <Pressable style={lstyles.modalBackdrop} onPress={() => setSwitcherOpen(false)}>
          <Pressable style={lstyles.modalBox} onPress={() => {}}>
            <View style={{ flexDirection:'row', alignItems:'center', marginBottom:12 }}>
              <TexteEquilibre style={[lstyles.modalTitle, { flex:1, marginBottom:0 }]}>{t('listScreen.chooseList', 'Choisir une liste')}</TexteEquilibre>
              <TouchableOpacity onPress={() => setSwitcherOpen(false)} activeOpacity={0.7}
                hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center', marginLeft:8 }}>
                <Ionicons name="close" size={18} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
              {/* --- Mes listes --- */}
              <Text style={{ fontSize:12, fontWeight:'700', color:THEME.terraDark, textTransform:'uppercase', letterSpacing:1, marginTop:4, marginBottom:2 }}>{t('listScreen.myLists', 'Mes listes')}</Text>
              {myLists.map((l) => {
                const isActive = !readOnly && activeListId === l.id;
                return (
                  <View key={l.id} style={{ flexDirection:'row', alignItems:'center', borderBottomWidth:1, borderBottomColor:THEME.border }}>
                    <TouchableOpacity onPress={() => switchOwnList(l.id)} activeOpacity={0.8}
                      style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, flex:1 }}>
                      <Ionicons name="list" size={20} color={THEME.brandDark} />
                      <Text style={{ marginLeft:12, fontWeight: isActive ? '800' : '600', color:THEME.ink, flex:1 }} numberOfLines={1}>{l.name || t('tabs.myList')}</Text>
                      {isActive && <Ionicons name="checkmark" size={18} color={THEME.terra} />}
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => renameList(l)} activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:12 }}>
                      <Ionicons name="create-outline" size={18} color={THEME.muted} />
                    </TouchableOpacity>
                    {l.id !== DEFAULT_LIST_ID && (
                      <TouchableOpacity onPress={() => deleteList(l.id)} activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:12 }}>
                        <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
              <TouchableOpacity onPress={createList} activeOpacity={0.8}
                style={{ flexDirection:'row', alignItems:'center', paddingVertical:12 }}>
                <Ionicons name="add-circle-outline" size={20} color={THEME.brand} />
                <Text style={{ marginLeft:12, fontWeight:'700', color:THEME.brand, flex:1 }}>{t('listScreen.createList', 'Créer une liste')}</Text>
              </TouchableOpacity>

              {/* --- Partagées avec moi --- */}
              {sharedLists.length > 0 && (
                <>
                  <Text style={{ fontSize:12, fontWeight:'700', color:THEME.terraDark, textTransform:'uppercase', letterSpacing:1, marginTop:12, marginBottom:2 }}>{t('listScreen.sharedWithMe', 'Partagées avec moi')}</Text>
                  {sharedLists.map((l) => (
                    <TouchableOpacity key={String(l.share_id)} onPress={() => { setViewingShareId(l.share_id); setSwitcherOpen(false); }} activeOpacity={0.8}
                      style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
                      <Ionicons name="people-outline" size={20} color={THEME.brandDark} />
                      <Text style={{ marginLeft:12, fontWeight:'600', color:THEME.ink, flex:1 }} numberOfLines={1}>{l.owner?.name || '-'}</Text>
                      {String(viewingShareId) === String(l.share_id) && <Ionicons name="checkmark" size={18} color={THEME.terra} />}
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Qui a accès à MA liste */}
      <Modal visible={grantedOpen} transparent animationType="fade" onRequestClose={() => { if (profilPartage) setProfilPartage(null); else setGrantedOpen(false); }} onDismiss={() => setProfilPartage(null)}>
        <View style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => { setProfilPartage(null); setGrantedOpen(false); }} />
          {profilPartage ? (() => {
            const pu = profilPartage.user || {};
            const nom = pu.display_name || pu.name || pu.username;
            return (
              <View style={[lstyles.modalBox, { alignItems:'center' }]}>
                <View style={{ alignSelf:'stretch', flexDirection:'row', alignItems:'center', marginBottom:6 }}>
                  <TouchableOpacity onPress={() => setProfilPartage(null)} activeOpacity={0.7}
                    hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                    style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center' }}>
                    <Ionicons name="chevron-back" size={18} color={THEME.muted} />
                  </TouchableOpacity>
                  <View style={{ flex:1 }} />
                  <TouchableOpacity onPress={() => { setProfilPartage(null); setGrantedOpen(false); }} activeOpacity={0.7}
                    hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                    style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center' }}>
                    <Ionicons name="close" size={18} color={THEME.muted} />
                  </TouchableOpacity>
                </View>
                {pu.profileImage
                  ? <ImageCache source={{ uri: pu.profileImage }} style={{ width:84, height:84, borderRadius:42, backgroundColor:THEME.subtle }} />
                  : <View style={{ width:84, height:84, borderRadius:42, alignItems:'center', justifyContent:'center', backgroundColor:THEME.brandSoft }}>
                      <Ionicons name="person" size={38} color={THEME.brandDark} />
                    </View>}
                <Text style={{ fontSize:18, fontWeight:'800', color:THEME.ink, marginTop:12 }} numberOfLines={1}>{nom}</Text>
                <Text style={{ fontSize: 13, color:THEME.faint, marginTop:2 }} numberOfLines={1}>@{pu.username}</Text>
                {profilPartage.loading ? (
                  <ActivityIndicator style={{ marginTop:16 }} color={THEME.brand} />
                ) : (
                  <>
                    {(pu.followers_count != null || pu.following_count != null) && (
                      <View style={{ flexDirection:'row', marginTop:16 }}>
                        <View style={{ alignItems:'center', marginHorizontal:18 }}>
                          <Text style={{ fontSize:16, fontWeight:'800', color:THEME.ink }}>{pu.followers_count ?? 0}</Text>
                          <Text style={{ fontSize: 13, color:THEME.faint }}>{t('listScreen.profileFollowers', 'Abonnés')}</Text>
                        </View>
                        <View style={{ alignItems:'center', marginHorizontal:18 }}>
                          <Text style={{ fontSize:16, fontWeight:'800', color:THEME.ink }}>{pu.following_count ?? 0}</Text>
                          <Text style={{ fontSize: 13, color:THEME.faint }}>{t('listScreen.profileFollowing', 'Abonnements')}</Text>
                        </View>
                      </View>
                    )}
                    {!!(pu.bio && String(pu.bio).trim()) && (
                      <TexteEquilibre style={{ fontSize: 13, color:THEME.muted, textAlign:'center', marginTop:12 }} numberOfLines={4}>{String(pu.bio).trim()}</TexteEquilibre>
                    )}
                  </>
                )}
                <TouchableOpacity
                  onPress={() => Linking.openURL(`https://pearlstreets.com/user-profile/share-profile-link?userName=${encodeURIComponent(pu.username || '')}`).catch(() => {})}
                  activeOpacity={0.8}
                  style={{ alignSelf:'stretch', marginTop:24, height:TAILLES.bouton, borderRadius:RAYON.bouton, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.borderInput, alignItems:'center', justifyContent:'center' }}>
                  <Text style={{ color:THEME.ink, ...TYPO.bouton }} numberOfLines={1}>{t('listScreen.profileOpenFull', 'Voir le profil sur Pearl Streets')}</Text>
                </TouchableOpacity>
              </View>
            );
          })() : (
          <View style={lstyles.modalBox}>
            <View style={{ flexDirection:'row', alignItems:'center', marginBottom:12 }}>
              <TexteEquilibre style={[lstyles.modalTitle, { flex:1, marginBottom:0 }]}>{t('listScreen.grantedTitle', 'Qui a accès à ma liste')}</TexteEquilibre>
              <TouchableOpacity onPress={() => setGrantedOpen(false)} activeOpacity={0.7}
                hitSlop={{ top:10, bottom:10, left:10, right:10 }}
                style={{ width:TAILLES.icone, height:TAILLES.icone, borderRadius:TAILLES.icone / 2, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.border, alignItems:'center', justifyContent:'center', marginLeft:8 }}>
                <Ionicons name="close" size={18} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {granted.accepted.length === 0 && granted.pending.length === 0 && (
                <TexteEquilibre style={{ color:THEME.faint, paddingVertical:12 }}>{t('listScreen.grantedNobody', 'Personne pour le moment.')}</TexteEquilibre>
              )}
              {granted.accepted.map((g) => (
                <View key={`a-${g.share_id}`} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12, borderBottomWidth:1, borderBottomColor:THEME.border }}>
                  <TouchableOpacity onPress={() => ouvrirProfilPartage(g.user)} activeOpacity={0.7} style={{ flex:1, flexDirection:'row', alignItems:'center' }}>
                  {g.user?.profileImage
                    ? <ImageCache source={{ uri: g.user.profileImage }} style={lstyles.suggestAvatar} />
                    : <View style={[lstyles.suggestAvatar, { alignItems:'center', justifyContent:'center', backgroundColor:THEME.brandSoft }]}>
                        <Ionicons name="person" size={16} color={THEME.brandDark} />
                      </View>}
                  <View style={{ flex:1, marginLeft:12 }}>
                    <Text style={{ fontSize:14, fontWeight:'700', color:THEME.ink }} numberOfLines={1}>{g.user?.name || g.user?.username}</Text>
                    <Text style={{ fontSize: 13, color:THEME.faint }} numberOfLines={1}>@{g.user?.username}</Text>
                  </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      try { await revokeShare(g.user?.username); } catch {}
                      try {
                        const r = await getGrantedShares();
                        if (r && r.status && r.data) setGranted({ accepted: r.data.accepted || [], pending: r.data.pending || [], count: r.data.count || 0 });
                      } catch {}
                    }}
                    activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:6 }}>
                    <Text style={{ color:THEME.danger, ...TYPO.boutonPetit }} numberOfLines={1}>{t('listScreen.revoke', 'Retirer')}</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {granted.pending.length > 0 && (
                <Text style={{ fontSize:12, fontWeight:'700', color:THEME.terraDark, textTransform:'uppercase', letterSpacing:1, marginTop:12, marginBottom:2 }}>
                  {t('listScreen.grantedPending', 'En attente de réponse')}
                </Text>
              )}
              {granted.pending.map((g) => (
                <View key={`p-${g.share_id}`} style={{ flexDirection:'row', alignItems:'center', paddingVertical:12 }}>
                  <TouchableOpacity onPress={() => ouvrirProfilPartage(g.user)} activeOpacity={0.7} style={{ flex:1, flexDirection:'row', alignItems:'center' }}>
                  <Ionicons name="time-outline" size={18} color={THEME.faint} />
                  <Text style={{ flex:1, marginLeft:12, fontSize:14, color:THEME.muted }} numberOfLines={1}>@{g.user?.username}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      try { await revokeShare(g.user?.username); } catch {}
                      try {
                        const r = await getGrantedShares();
                        if (r && r.status && r.data) setGranted({ accepted: r.data.accepted || [], pending: r.data.pending || [], count: r.data.count || 0 });
                      } catch {}
                    }}
                    activeOpacity={0.7} style={{ paddingHorizontal:8, paddingVertical:6 }}>
                    <Text style={{ color:THEME.danger, ...TYPO.boutonPetit }} numberOfLines={1}>{t('listScreen.revoke', 'Retirer')}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => { setGrantedOpen(false); setTimeout(ouvrirPartage, 350); }}
              activeOpacity={0.8}
              style={{ flexDirection:'row', alignItems:'center', justifyContent:'center', marginTop:12, height:TAILLES.bouton, borderRadius:RAYON.bouton, backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.borderInput }}>
              <Ionicons name="person-add-outline" size={18} color={THEME.ink} />
              <Text style={{ color:THEME.ink, ...TYPO.bouton, marginLeft:8 }} numberOfLines={1}>{t('listScreen.grantedAdd', 'Ajouter une personne')}</Text>
            </TouchableOpacity>
          </View>
          )}
        </View>
      </Modal>

      {/* Créer une liste (modale custom cross-platform) */}
      <Modal visible={createListOpen} transparent animationType="fade" onRequestClose={() => setCreateListOpen(false)}
        onShow={() => setTimeout(() => createInputRef.current?.focus(), 80)}>
        <KeyboardAvoidingView behavior="padding" style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCreateListOpen(false)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.newListTitle', 'Nouvelle liste')}</TexteEquilibre>
            <TextInput
              ref={createInputRef}
              key={createListOpen ? 'cl-open' : 'cl-closed'}
              defaultValue=""
              onChangeText={setNewListName}
              placeholder={t('listScreen.newListPrompt', 'Nom de la liste')}
              placeholderTextColor={THEME.faint}
              returnKeyType="done"
              onSubmitEditing={confirmCreateList}
              style={[lstyles.input, { flex: 0 }]}
            />
            <View style={lstyles.modalRow}>
              <TouchableOpacity onPress={() => setCreateListOpen(false)} activeOpacity={0.8} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmCreateList} activeOpacity={0.85} disabled={!newListName.trim()}
                style={[lstyles.modalSave, { opacity: newListName.trim() ? 1 : 0.5 }]}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.create', 'Créer')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Renommer une liste */}
      <Modal visible={renameOpen} transparent animationType="fade" onRequestClose={() => setRenameOpen(false)}
        onShow={() => setTimeout(() => renameInputRef.current?.focus(), 80)}>
        <View style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRenameOpen(false)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.renameListTitle', 'Renommer la liste')}</TexteEquilibre>
            {renameOpen ? (
              <TextInput
                ref={renameInputRef}
                defaultValue={renameName}
                onChangeText={setRenameName}
                placeholder={t('listScreen.newListPrompt', 'Nom de la liste')}
                placeholderTextColor={THEME.faint}
                returnKeyType="done"
                onSubmitEditing={confirmRenameList}
                style={[lstyles.input, { flex: 0 }]}
              />
            ) : null}
            <View style={lstyles.modalRow}>
              <TouchableOpacity onPress={() => setRenameOpen(false)} activeOpacity={0.8} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmRenameList} activeOpacity={0.85} disabled={!renameName.trim()}
                style={[lstyles.modalSave, { opacity: renameName.trim() ? 1 : 0.5 }]}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.save', 'Enregistrer')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Partager ma liste */}
      <Modal visible={shareModalOpen} transparent animationType="fade" onRequestClose={() => setShareModalOpen(false)}
        onShow={() => setTimeout(() => shareInputRef.current?.focus(), 80)}>
        <KeyboardAvoidingView behavior="padding" style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShareModalOpen(false)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.shareTitle', 'Partager ma liste')}</TexteEquilibre>
            <TexteEquilibre style={{ color:THEME.faint, marginBottom:12 }}>{t('listScreen.shareHint', 'Email ou pseudo de la personne. Elle recevra une demande à accepter.')}</TexteEquilibre>
            {!isLoggedIn && (
              <TouchableOpacity activeOpacity={0.8} accessibilityRole="button"
                onPress={() => { setShareModalOpen(false); setTimeout(() => DeviceEventEmitter.emit('OPEN_AUTH'), 350); }}
                style={{ flexDirection:'row', alignItems:'center', backgroundColor:THEME.brandSoft, borderRadius:12, padding:12, marginBottom:12 }}>
                <Ionicons name="information-circle-outline" size={18} color={THEME.brandDark} style={{ marginRight:8 }} />
                <TexteEquilibre style={{ flex:1, fontSize: 13, color:THEME.brandDark, fontWeight:'600' }}>
                  {t('listScreen.shareNeedsLogin', 'Connectez-vous pour pouvoir envoyer une demande de partage.')} {t('auth.loginBtn')}
                </TexteEquilibre>
              </TouchableOpacity>
            )}
            {shareModalOpen ? (
            <TextInput
              ref={shareInputRef}
              key={`share-${shareInputKey}`}
              defaultValue={shareInput}
              onChangeText={onShareInputChange}
              placeholder={t('listScreen.sharePlaceholder', 'email ou pseudo')}
              placeholderTextColor={THEME.faint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="send"
              onSubmitEditing={submitShareRequest}
              style={[lstyles.input, { flex: 0 }]}
            />
            ) : null}
            {isLoggedIn && shareSuggestions.length > 0 && (
              <View style={lstyles.suggestBox}>
                {shareSuggestions.map((u, i) => (
                  <TouchableOpacity key={String(u.id ?? i)} onPress={() => pickShareUser(u)} activeOpacity={0.7}
                    style={[lstyles.suggestRow, i < shareSuggestions.length - 1 && { borderBottomWidth: 1, borderBottomColor: THEME.border }]}>
                    {u.profileImage
                      ? <ImageCache source={{ uri: u.profileImage }} style={lstyles.suggestAvatar} />
                      : <View style={[lstyles.suggestAvatar, { alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.brandSoft }]}>
                          <Ionicons name="person" size={16} color={THEME.brandDark} />
                        </View>}
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: THEME.ink }} numberOfLines={1}>{u.display_name || u.firstName || u.username}</Text>
                      <Text style={{ fontSize: 13, color: THEME.faint }} numberOfLines={1}>@{u.username}</Text>
                    </View>
                    <Ionicons name="add-circle-outline" size={20} color={THEME.brand} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <TouchableOpacity activeOpacity={0.9} disabled={shareBusy}
              style={[lstyles.cta, { marginTop:12 }, shareBusy && { opacity:0.5 }]}
              onPress={submitShareRequest}>
              <Ionicons name="paper-plane-outline" size={18} color={MARCHE.surAccent} />
              <Text style={lstyles.ctaTxt} numberOfLines={1}>{t('listScreen.sendRequest', 'Envoyer la demande')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Unit picker modal */}
      <Modal visible={unitPickerId !== null} transparent animationType="fade" onRequestClose={() => setUnitPickerId(null)}>
        <Pressable style={lstyles.modalBackdrop} onPress={() => setUnitPickerId(null)}>
          <Pressable style={lstyles.modalBox} onPress={() => {}}>
            <Text style={lstyles.modalTitle}>{t('listScreen.unit')}</Text>
            <View style={lstyles.unitGrid}>
              {['u','g','kg','mL','cL','L','mg'].map((u) => {
                const current = items.find(i => i.id === unitPickerId)?.unit || 'u';
                const active = current === u;
                return (
                  <Pressable
                    key={u}
                    onPress={() => { setUnit(unitPickerId, u); setUnitPickerId(null); }}
                    style={[lstyles.unitOpt, active && lstyles.unitOptOn]}
                  >
                    <Text style={[lstyles.unitOptTxt, active && lstyles.unitOptTxtOn]} numberOfLines={1}>{u === 'u' ? t('listScreen.unitPiece', 'u') : u}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={[lstyles.modalRow, { marginTop: 16 }]}>
              <Pressable onPress={() => setUnitPickerId(null)} style={[lstyles.modalCancel, { flex: 1, marginRight: 0 }]}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={closeEdit}
        onShow={() => setTimeout(() => editInputRef.current?.focus(), 80)}>
        <KeyboardAvoidingView behavior="padding" style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeEdit} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.editItem')}</TexteEquilibre>
            {editVisible ? (
            <TextInput
              ref={editInputRef}
              defaultValue={editText}
              onChangeText={setEditText}
              style={lstyles.modalInput}
              autoCorrect={true}
              spellCheck={true}
              autoCapitalize="sentences"
              keyboardType="default"
              textContentType="none"
              returnKeyType="done"
              onSubmitEditing={saveEdit}
            />
            ) : null}
            <View style={lstyles.modalRow}>
              <Pressable onPress={closeEdit} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </Pressable>
              <Pressable onPress={saveEdit} style={lstyles.modalSave}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.save')}</Text>
              </Pressable>
            </View>
            <Pressable onPress={deleteEditedItem} accessibilityRole="button"
              style={{ marginTop:12, height:TAILLES.bouton, borderRadius:RAYON.bouton, flexDirection:'row', alignItems:'center', justifyContent:'center', backgroundColor:THEME.card, borderWidth:1, borderColor:THEME.borderInput }}>
              <Ionicons name="trash-outline" size={18} color={THEME.danger} />
              <Text style={{ marginLeft:8, color:THEME.danger, ...TYPO.bouton }} numberOfLines={1}>{t('listScreen.deleteThisItem')}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Scan : articles lus sur la photo, à cocher avant l'ajout */}
      <Modal visible={scanArticles !== null} transparent animationType="fade" onRequestClose={() => setScanArticles(null)}>
        <View style={lstyles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setScanArticles(null)} />
          <View style={lstyles.modalBox}>
            <TexteEquilibre style={lstyles.modalTitle}>{t('listScreen.scanFoundTitle')}</TexteEquilibre>
            <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
              {(scanArticles || []).map((a, i) => (
                <Pressable key={a.key} accessibilityRole="checkbox" accessibilityState={{ checked: a.on }}
                  onPress={() => setScanArticles(prev => (prev || []).map(x => x.key === a.key ? { ...x, on: !x.on } : x))}
                  style={[{ flexDirection:'row', alignItems:'center', paddingVertical:12 }, i < scanArticles.length - 1 && { borderBottomWidth:1, borderBottomColor:THEME.border }]}>
                  <Ionicons name={a.on ? 'checkbox' : 'square-outline'} size={22} color={a.on ? MARCHE.terra : THEME.faint} />
                  <Text style={{ flex:1, marginLeft:12, fontSize:15, color:THEME.ink }} numberOfLines={2}>{a.name}</Text>
                  <Text style={{ marginLeft:8, fontSize:14, fontWeight:'600', color:THEME.ink }}>
                    {a.qty} {a.unit === 'u' ? t('listScreen.unitPiece', 'u') : a.unit}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={lstyles.modalRow}>
              <Pressable onPress={() => setScanArticles(null)} style={lstyles.modalCancel}>
                <Text style={lstyles.modalCancelTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
              </Pressable>
              <Pressable onPress={ajouterScan} disabled={scanCoches.length === 0}
                style={[lstyles.modalSave, { opacity: scanCoches.length > 0 ? 1 : 0.5 }]}>
                <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.scanAdd', { count: scanCoches.length })}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Partage de listes : demandes reçues (Accepter, Refuser, Bloquer) et utilisateurs bloqués (Débloquer). */}
      <DemandesPartageModale t={t} partage={partage} />
    </SafeAreaView>
    </KeyboardAvoidingView>
    </View>
  );
}

// État vide de Ma Liste : titre serif, beaucoup d'air, un bouton noir plein et
// deux boutons blancs à contour (jetons de components/ui/marche.js).
// Bouton micro posé dans le champ d'ajout (dictée), à droite en lecture gauche-droite.
const natifStyles = creerStyles(() => ({
  micBtn: { position: 'absolute', end: 6, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  micBtnOn: { backgroundColor: MARCHE.accent },
}));

const rayonStyles = creerStyles(() => ({
  titre: { ...TYPO.boutonPetit, fontSize: 13, color: THEME.muted, letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 20, marginBottom: 0, marginHorizontal: TAILLES.marge },
  prix: { marginTop: 8, textAlign: 'center', fontSize: 13, fontWeight: '600', color: THEME.muted, fontVariant: ['tabular-nums'] },
}));

const videStyles = creerStyles(() => ({
  zone: { flex: 1, justifyContent: 'center', paddingHorizontal: TAILLES.marge + 12, paddingVertical: 40 },
  titre: { fontWeight: '700', fontSize: 24, color: MARCHE.ink, textAlign: 'center' },
  texte: { fontSize: 15, lineHeight: 21, color: MARCHE.muted, textAlign: 'center', marginTop: 12, marginBottom: 24 },
  bouton: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    backgroundColor: MARCHE.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 12,
  },
  boutonNoir: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir, marginTop: 0 },
  boutonTxt: { ...TYPO.bouton, color: MARCHE.ink, marginLeft: 8 },
}));
