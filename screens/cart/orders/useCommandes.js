import React from "react";
import { refusAnnulation } from "../../../lib/annulation";
import { etatDetail, idsAAnnuler, annulationRetraitPossible, lireAnnulationRetrait, bilanAnnulation, lireApercu } from "../../../lib/annulationRetrait";
import { formatEuros } from "../../../lib/rates";
import { succes } from "../../../lib/natif/haptique";
import { getMarketplaceOrdersCompte, driveArrive, getDetailCommandeServeur, annulerCommandeRetrait, apercuAnnulation } from "../../../services/orders";
import { compteConnecte } from "../../../lib/panierServeur";
import { fusionnerHistorique } from "../../../lib/historiqueServeur";
import { lireDriveCommande, idInterneCommande, driveDetailCommande } from "../../../lib/drive";
import { cancelDelivery, getDeliveryStatus, reportDeliveryProblem, rateDelivery, DELIVERY_STATUS, getDeliveryStatusInfo } from "../../../services/delivery";
import { envoyerPourboire, pourboireEnvoye } from "./pourboire";
import { Alert, Platform, AppState, DeviceEventEmitter } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { livraisonsASuivre, retraitsASuivre } from "../parcours/logique";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { KEY_ORDER_HISTORY } from "../../../lib/constants";
import { EVENEMENT_CHANGEMENT_COMPTE, KEY_BASCULE, KEY_PROPRIETAIRE } from "../../../lib/changementCompte";
import { MARCHE } from '../../../components/ui/marche';
import { selonMode } from '../../../components/ui/apparence';

// Couleurs de statut lisibles dans les deux modes (hex 6 chiffres : un suffixe d'opacité y est ajouté)
const C_ALERTE = () => selonMode('#B45309', '#F2B630');
const C_ERREUR = () => selonMode('#D92D20', '#EF4444');
const C_OK = () => selonMode('#4F6B00', '#D7F25C');
const C_LIVRAISON = () => selonMode('#C2410C', '#FB923C');
const C_PROCHE = () => selonMode('#6D28D9', '#A78BFA');

// Historique des commandes de l'appareil (KEY_ORDER_HISTORY) : écritures
// en file d'attente (une seule à la fois, comme lib/menus/listBridge.js),
// au plus MAX_HISTORIQUE entrées. `modifier(hist)` reçoit une copie de la
// liste et rend la nouvelle liste, ou null pour ne rien écrire. Un
// historique illisible n'est jamais écrasé. `permis` (facultatif) : relu juste avant d'écrire, faux = rien.
export const MAX_HISTORIQUE = 200;

// Contenu identique (comparaison structurelle) : évite un setState et un rendu
// du panier quand une relecture ne change rien.
function memeContenu(a, b) {
  if (a === b) return true;
  try { return JSON.stringify(a) === JSON.stringify(b); } catch (_) { return false; }
}
// Mise à jour fonctionnelle d'un statut de livraison : rend `prev` tel quel si
// le statut reçu est identique (statut, ETA, livreur, position…).
const avecStatut = (id, status) => (prev) => (memeContenu(prev[id], status) ? prev : { ...prev, [id]: status });
let fileHistorique = Promise.resolve();
export function modifierHistorique(modifier, permis = null) {
  const tache = async () => {
    let hist = [];
    try {
      const raw = await AsyncStorage.getItem(KEY_ORDER_HISTORY);
      const v = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(v)) return null;
      hist = v;
    } catch (_) {
      return null;
    }
    if (permis && !(await permis())) return null;
    const suite = modifier(hist.slice());
    if (!Array.isArray(suite)) return null;
    const borne = suite.slice(0, MAX_HISTORIQUE);
    await AsyncStorage.setItem(KEY_ORDER_HISTORY, JSON.stringify(borne));
    return borne;
  };
  const r = fileHistorique.then(tache, tache);
  fileHistorique = r.then(() => undefined, () => undefined);
  return r;
}

// Date d'une commande dans la langue de l'app (repli : français).
export const fmtDate = (iso, langue) => {
  const options = { day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' };
  let lng = langue;
  if (!lng) {
    try { lng = require('../../../i18n').default.language; } catch (_) { lng = null; }
  }
  try {
    const d = new Date(iso);
    try {
      return d.toLocaleDateString(lng || 'fr-FR', options);
    } catch (_) {
      return d.toLocaleDateString('fr-FR', options);
    }
  } catch(e) { return iso; }
};

// Nettoie un libelle de retrait stocke ("Aujourd'hui 13 juil", fige a l'achat) : retire le mot relatif perime.
export function cleanPickupDate(label, t) {
  if (!label) return '';
  let s = String(label).trim();
  for (const key of ['cart.today', 'cart.tomorrow']) {
    const w = t(key);
    if (w && s.toLowerCase().startsWith((w + ' ').toLowerCase())) { s = s.slice(w.length + 1).trim(); break; }
  }
  return s;
}

// Historique des commandes de l'appareil, statuts réels et suivi livraison
// (relevé toutes les 30 s, et toutes les 5 s quand le détail est ouvert).
export function useCommandes(t) {
  const [orders, setOrders] = React.useState([]);
  const [allOrdersVisible, setAllOrdersVisible] = React.useState(false);
  const [detailOrder, setDetailOrder] = React.useState(null);
  const [reorderVisible, setReorderVisible] = React.useState(false);
  const [reorderItems, setReorderItems] = React.useState([]); // [{...item, selected: true/false}]
  // Vrai statut backend par order_id Marketplace (dont remboursement). Alimenté
  // au focus ; utilisé par getOrderStatus pour refléter le cycle de vie réel.
  const [marketplaceStatuses, setMarketplaceStatuses] = React.useState({});
  // Vrai dès que des commandes sont lues sur l'appareil, ou que la première
  // relecture serveur est finie : avant, « Mes commandes » montre un squelette
  // au lieu de « Aucune commande ».
  const [commandesChargees, setCommandesChargees] = React.useState(false);
  // Compte connecté mais commandes illisibles (réseau, serveur) : « Mes commandes » ne dit pas « Aucune commande ».
  const [lectureEchouee, setLectureEchouee] = React.useState(false);
  // Avance à chaque déconnexion : une lecture lancée avant ne réécrit plus rien.
  const generation = React.useRef(0);
  // `options.localSeul` : l'appareil seulement (les jetons du nouveau compte ne sont pas encore enregistrés).
  const loadOrders = React.useCallback(async (options) => {
    const g = generation.current;
    try {
      const raw = await AsyncStorage.getItem(KEY_ORDER_HISTORY);
      if (g !== generation.current) return;
      if (raw) {
        const lues = JSON.parse(raw);
        const liste = Array.isArray(lues) ? lues.filter(Boolean) : [];
        setOrders((prev) => (memeContenu(prev, liste) ? prev : liste));
        if (liste.length > 0) setCommandesChargees(true);
      }
    } catch(e) {}
    if (options && options.localSeul === true) return;
    // Relit les commandes du compte sur le serveur : leur VRAI statut
    // (remboursé/annulé/prête/terminée) remplace le statut simulé, et celles
    // qui manquent à cet appareil rejoignent l'historique (compte utilisé sur
    // un autre téléphone). Silencieux si KO : l'historique local reste.
    try {
      const proprietaire = await AsyncStorage.getItem(KEY_PROPRIETAIRE);
      const srv = await getMarketplaceOrdersCompte();
      if (g !== generation.current) return;
      setLectureEchouee(!srv && !!(await compteConnecte()));
      if (g !== generation.current) return;
      if (srv) {
        setMarketplaceStatuses((prev) => (memeContenu(prev, srv.statuts) ? prev : srv.statuts));
        const fusion = await modifierHistorique((hist) => {
          if (g !== generation.current) return null;
          const r = fusionnerHistorique(hist, srv.commandes, MAX_HISTORIQUE);
          return r.change ? r.liste : null;
        // Autre compte connecté pendant la lecture : ses commandes ne reçoivent jamais celles du précédent.
        }, async () => !(await AsyncStorage.getItem(KEY_BASCULE)) && (await AsyncStorage.getItem(KEY_PROPRIETAIRE)) === proprietaire);
        if (Array.isArray(fusion) && g === generation.current) setOrders(fusion);
      }
    } catch(e) {}
    setCommandesChargees(true);
  }, []);
  // Déconnexion, compte supprimé, autre compte connecté : plus rien de l'ancien compte en mémoire.
  React.useEffect(() => {
    if (!DeviceEventEmitter) return undefined;
    const vider = () => {
      generation.current += 1;
      setOrders([]);
      setMarketplaceStatuses({});
      setDeliveryStatuses({});
      setEtatsRetrait({});
      setMessagesAnnulation({});
      setAnnulation({});
      setArrivee({});
      setAllOrdersVisible(false);
      setDetailOrder(null);
      setReorderVisible(false);
      setReorderItems([]);
      setMerci(null);
      setLectureEchouee(false);
    };
    const subs = [
      DeviceEventEmitter.addListener('USER_DATA_CLEARED', vider),
      // Historique de ce compte déjà rendu à l'appareil (lib/changementCompte.js) ; le serveur est relu à la
      // connexion, une fois ses jetons enregistrés.
      DeviceEventEmitter.addListener(EVENEMENT_CHANGEMENT_COMPTE, () => { vider(); loadOrders({ localSeul: true }); }),
    ];
    return () => subs.forEach((s) => { if (s) s.remove(); });
  }, [loadOrders]);

  // Track delivery status from API for delivery orders
  const [deliveryStatuses, setDeliveryStatuses] = React.useState({});

  // Poll delivery status for recent delivery orders. Les commandes sont lues
  // dans une ref : relire l'historique (focus, segment, commande passée) ne
  // relance pas une salve d'appels, seul le cycle de 30 s interroge l'API.
  const ordersRef = React.useRef(orders);
  ordersRef.current = orders;
  const statutsMarketplaceRef = React.useRef(marketplaceStatuses);
  statutsMarketplaceRef.current = marketplaceStatuses;
  const aDesCommandes = orders.length > 0;
  // Sondage suspendu quand l'app passe en arrière-plan ou que l'écran perd le
  // focus ; repris (avec un appel immédiat) au retour.
  const ecranVisible = useIsFocused();
  const [appActive, setAppActive] = React.useState(AppState.currentState == null || AppState.currentState === 'active');
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (etat) => setAppActive(etat === 'active'));
    return () => sub.remove();
  }, []);
  const sondageActif = ecranVisible && appActive;
  React.useEffect(() => {
    let mounted = true;
    const pollDeliveryStatuses = async () => {
      const recentDeliveryOrders = livraisonsASuivre(ordersRef.current, [DELIVERY_STATUS.DELIVERED, DELIVERY_STATUS.CANCELLED], 5);
      // Commandes actives interrogées en parallèle (les écritures d'historique restent en file).
      await Promise.all(recentDeliveryOrders.map(async (order) => {
        try {
          const status = await getDeliveryStatus(order.id);
          if (mounted && status && status.status) {
            setDeliveryStatuses(avecStatut(order.id, status));
            // Update order in history
            await modifierHistorique((hist) => {
              const idx = hist.findIndex(o => o && o.id === order.id);
              if (idx < 0 || hist[idx].deliveryStatus === status.status) return null;
              hist[idx] = {
                ...hist[idx],
                deliveryStatus: status.status,
                driverName: status.driver_name || '',
                driverPhone: status.driver_phone || '',
                estimatedArrival: status.estimated_arrival || '',
                deliveryCode: status.delivery_code || hist[idx].deliveryCode || '',
              };
              return hist;
            });
          }
        } catch(e) {}
      }));
    };
    if (aDesCommandes && sondageActif) {
      pollDeliveryStatuses();
      const interval = setInterval(pollDeliveryStatuses, 30000); // Poll every 30s
      return () => { mounted = false; clearInterval(interval); };
    }
    return () => { mounted = false; };
  }, [aDesCommandes, sondageActif]);

  // Retraits en cours : statut serveur (prête, terminée…) relu toutes les 60 s
  // pendant que l'écran est visible, comme les livraisons.
  React.useEffect(() => {
    if (!aDesCommandes || !sondageActif) return undefined;
    let mounted = true;
    const sonder = async () => {
      if (!retraitsASuivre(ordersRef.current, statutsMarketplaceRef.current).length) return;
      try {
        const srv = await getMarketplaceOrdersCompte();
        if (mounted && srv && srv.statuts) setMarketplaceStatuses((prev) => (memeContenu(prev, srv.statuts) ? prev : srv.statuts));
      } catch (_) {}
    };
    const iv = setInterval(sonder, 60000);
    return () => { mounted = false; clearInterval(iv); };
  }, [aDesCommandes, sondageActif]);

  // Suivi LIVE (type Uber Eats) : quand le modal détail est ouvert sur une
  // livraison EN COURS, on rafraîchit la position du livreur toutes les 5 s
  // (carte + ETA fluides). S'arrête à la livraison/annulation ou à la fermeture.
  // Une seule requête à la fois : le relevé suivant n'est armé qu'après la
  // réponse, et rien ne tourne quand l'app est en arrière-plan.
  React.useEffect(() => {
    if (!detailOrder || detailOrder.mode !== 'delivery' || !appActive) return;
    let mounted = true, stopped = false, minuteur = null;
    const tick = async () => {
      if (stopped || !mounted) return;
      try {
        const status = await getDeliveryStatus(detailOrder.id);
        if (mounted && status && status.status) {
          setDeliveryStatuses(avecStatut(detailOrder.id, status));
          const s2 = String(status.status).toLowerCase();
          if (s2 === 'delivered' || s2 === 'cancelled') stopped = true;
        }
      } catch (e) {}
      if (mounted && !stopped) minuteur = setTimeout(tick, 5000);
    };
    tick();
    return () => { mounted = false; if (minuteur) clearTimeout(minuteur); };
  }, [detailOrder, appActive]);

  // Pourboire APRÈS livraison (type Uber Eats) : débite la carte enregistrée et
  // crédite le livreur, puis rafraîchit le suivi (reçu à jour).
  const [tipLoading, setTipLoading] = React.useState(false);
  // Merci après un pourboire ou une note : bandeau dans la fenêtre du détail. Il s'efface seul, `merci` reste
  // jusqu'à la fermeture (pas de demande d'avis juste après, DetailCommande). Détail quitté entre-temps : alerte.
  const [merci, setMerci] = React.useState(null);
  const minuteurMerci = React.useRef(null);
  const detailId = detailOrder ? detailOrder.id : null;
  const detailIdRef = React.useRef(detailId);
  detailIdRef.current = detailId;
  const remercier = React.useCallback((texte, orderId) => {
    succes();
    if (detailIdRef.current !== orderId) { Alert.alert(texte); return; }
    setMerci({ texte, visible: true });
    if (minuteurMerci.current) clearTimeout(minuteurMerci.current);
    minuteurMerci.current = setTimeout(() => setMerci((m) => (m ? { ...m, visible: false } : m)), 1800);
  }, []);
  React.useEffect(() => () => { if (minuteurMerci.current) clearTimeout(minuteurMerci.current); setMerci(null); }, [detailId]);
  // Pourboires passés (orderId -> total) : les boutons disparaissent, même si la relecture du statut rate
  // ou après un redémarrage hors connexion.
  const [pourboiresEnvoyes, setPourboiresEnvoyes] = React.useState({});
  const noterPourboire = React.useCallback((orderId, total) => setPourboiresEnvoyes((p) => ({ ...p, [orderId]: total })), []);
  React.useEffect(() => {
    if (detailId == null) return undefined;
    let vivant = true;
    pourboireEnvoye(detailId).then((total) => { if (vivant && total > 0) noterPourboire(detailId, total); });
    return () => { vivant = false; };
  }, [detailId, noterPourboire]);
  const submitPostTip = React.useCallback(async (orderId, amount) => {
    setTipLoading(true);
    try {
      const r = await envoyerPourboire(orderId, amount);
      if (r.etat === 'envoye') {
        noterPourboire(orderId, r.total);
        remercier(t('commande.pourboireEnvoye', 'Pourboire envoyé'), orderId);
        // Reçu à jour : une relecture ratée n'annule pas le pourboire.
        const s = await getDeliveryStatus(orderId).catch(() => null);
        if (s && s.status) setDeliveryStatuses(avecStatut(orderId, s));
      } else if (r.etat === 'inconnu') {
        // Issue inconnue : seul le même montant est proposé, avec la même clé.
        let lng = null;
        try { lng = require('../../../i18n').default.language; } catch (_) {}
        Alert.alert(
          t('cart.tip', 'Pourboire'),
          t('commande.pourboireIncertain', { montant: formatEuros(r.montant, lng) }),
          [
            { text: t('common.cancel', 'Annuler'), style: 'cancel' },
            { text: t('common.reessayer', 'Réessayer'), onPress: () => submitPostTip(orderId, r.montant) },
          ],
        );
      } else if (r.etat === 'refuse') {
        Alert.alert(t('cart.tip', 'Pourboire'), t('cart.tipFailed', 'Échec du pourboire.'));
      }
    } finally { setTipLoading(false); }
  }, [t, remercier, noterPourboire]);

  // Notation du livreur (post-livraison) + signalement de problème (type Uber Eats).
  const submitRating = React.useCallback(async (orderId, stars) => {
    try {
      const res = await rateDelivery(orderId, stars);
      if (res && (res.status === 'success' || res.status === true)) {
        // Note enregistrée : une relecture ratée n'est pas un échec.
        const s = await getDeliveryStatus(orderId).catch(() => null);
        if (s && s.status) setDeliveryStatuses(avecStatut(orderId, s));
        remercier(t('commande.noteEnregistree', 'Merci, votre note est enregistrée'), orderId);
      } else {
        Alert.alert(t('rating.rateDriver', 'Noter votre livreur'), t('rating.failed', "Votre note n'a pas pu être enregistrée. Veuillez réessayer."));
      }
    } catch (e) {
      Alert.alert(t('rating.rateDriver', 'Noter votre livreur'), t('rating.failed', "Votre note n'a pas pu être enregistrée. Veuillez réessayer."));
    }
  }, [t, remercier]);
  const submitReport = React.useCallback((orderId) => {
    const cats = [
      { key: 'not_received', label: t('report.notReceived', 'Commande non reçue') },
      { key: 'missing_item', label: t('report.missingItem', 'Article manquant') },
      { key: 'wrong_order', label: t('report.wrongOrder', 'Mauvaise commande') },
      { key: 'damaged', label: t('report.damaged', 'Commande endommagée') },
      { key: 'other', label: t('report.other', 'Autre') },
    ];
    const titre = t('report.title', 'Signaler un problème');
    const question = t('report.pick', "Que s'est-il passé ?");
    const echec = () => Alert.alert(titre, t('report.failed', "Votre signalement n'a pas pu être envoyé. Veuillez réessayer."));
    const bouton = c => ({ text: c.label, onPress: async () => {
      try {
        const res = await reportDeliveryProblem(orderId, c.key);
        if (res && res.status === 'success') {
          Alert.alert(t('report.sentTitle', 'Signalement envoyé'), t('report.sent', 'Notre support va traiter votre demande.'));
        } else {
          echec();
        }
      } catch (e) { echec(); }
    } });
    const annuler = { text: t('common.cancel', 'Annuler'), style: 'cancel' };
    if (Platform.OS === 'android') {
      // Android n'affiche que 3 boutons par Alert : motifs répartis sur deux
      // Alert successifs (2 motifs + « Autres motifs… », puis les 3 autres).
      // Pas de place pour « Annuler » : retour ou toucher à côté ferme l'Alert.
      Alert.alert(titre, question, [
        ...cats.slice(0, 2).map(bouton),
        { text: t('report.moreReasons', 'Autres motifs…'), onPress: () => {
          Alert.alert(titre, question, cats.slice(2).map(bouton), { cancelable: true });
        } },
      ], { cancelable: true });
      return;
    }
    Alert.alert(titre, question, [...cats.map(bouton), annuler], { cancelable: true });
  }, [t]);

  // Annulation par le client (course livraison). Le serveur décide : refus 409
  // (`already_in_preparation` / `already_picked_up`) dès qu'une boutique a
  // commencé la préparation ou qu'un livreur a récupéré la course. Après un
  // refus, le bouton ne revient plus (cancelRefused gardé dans l'historique).
  const [annulation, setAnnulation] = React.useState({}); // orderId -> 'busy' | 'done' | 'tooLate' | 'failed'
  const majCommandeLocale = React.useCallback(async (orderId, patch) => {
    setOrders(prev => (Array.isArray(prev) ? prev.map(o => (o && o.id === orderId ? { ...o, ...patch } : o)) : prev));
    setDetailOrder(d => (d && d.id === orderId ? { ...d, ...patch } : d));
    try {
      await modifierHistorique((hist) => {
        const idx = hist.findIndex(o => o && o.id === orderId);
        if (idx < 0) return null;
        hist[idx] = { ...hist[idx], ...patch };
        return hist;
      });
    } catch (_) {}
  }, []);
  const annulerCommande = React.useCallback((orderId) => {
    Alert.alert(
      t('cancel.confirmTitle', 'Annuler la commande ?'),
      t('cancel.confirmMsg', 'Vous serez remboursé intégralement.'),
      [
        { text: t('cancel.keep', 'Garder'), style: 'cancel' },
        { text: t('cancel.button', 'Annuler la commande'), style: 'destructive', onPress: async () => {
          setAnnulation(p => ({ ...p, [orderId]: 'busy' }));
          try {
            await cancelDelivery(orderId);
            setDeliveryStatuses(prev => ({ ...prev, [orderId]: { ...(prev[orderId] || {}), status: DELIVERY_STATUS.CANCELLED } }));
            await majCommandeLocale(orderId, { deliveryStatus: DELIVERY_STATUS.CANCELLED });
            setAnnulation(p => ({ ...p, [orderId]: 'done' }));
          } catch (e) {
            if (refusAnnulation(e)) {
              await majCommandeLocale(orderId, { cancelRefused: true });
              setAnnulation(p => ({ ...p, [orderId]: 'tooLate' }));
            } else {
              setAnnulation(p => ({ ...p, [orderId]: 'failed' }));
            }
          }
        } },
      ],
    );
  }, [t, majCommandeLocale]);

  // Annulation par le client (retrait / drive) : statut réel relu à l'ouverture
  // du détail (le bouton n'apparaît que si le serveur la permet encore), montant
  // remboursé annoncé d'après le serveur, avant et après.
  const [etatsRetrait, setEtatsRetrait] = React.useState({}); // order_id -> etatDetail
  const [messagesAnnulation, setMessagesAnnulation] = React.useState({}); // orderId -> texte
  const detailRetraitId = detailOrder && detailOrder.mode === 'collect' ? detailOrder.id : null;
  React.useEffect(() => {
    const ids = detailRetraitId != null && Array.isArray(detailOrder.marketplaceOrderIds) ? detailOrder.marketplaceOrderIds : [];
    if (!ids.length || detailOrder.annulee || detailOrder.cancelRefused) return undefined;
    let vivant = true;
    ids.forEach(async (id) => {
      try {
        const e = etatDetail(await getDetailCommandeServeur(id));
        if (vivant && e) setEtatsRetrait((p) => ({ ...p, [String(id)]: e }));
      } catch (_) {}
    });
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailRetraitId]);
  const retraitAnnulable = (order) => annulationRetraitPossible(order, etatsRetrait);
  const annulerRetrait = React.useCallback(async (order) => {
    const ids = idsAAnnuler(order, etatsRetrait);
    let lng = null;
    try { lng = require('../../../i18n').default.language; } catch (_) {}
    const etat = (v) => setAnnulation(p => ({ ...p, [order.id]: v }));
    const texte = ({ cle, montant }) => t(cle, { montant: formatEuros(montant, lng) });
    etat('busy');
    const apercu = lireApercu(await Promise.all(ids.map((id) => apercuAnnulation(id).catch(() => null))));
    const garder = () => etat(undefined);
    Alert.alert(t('cancel.confirmTitle', 'Annuler la commande ?'), texte(apercu), [
      { text: t('cancel.keep', 'Garder'), style: 'cancel', onPress: garder },
      { text: t('cancel.button', 'Annuler la commande'), style: 'destructive', onPress: async () => {
        const resultats = [];
        for (const id of ids) {
          let rep = null;
          try { rep = await annulerCommandeRetrait(id); } catch (_) {}
          const r = lireAnnulationRetrait(rep);
          resultats.push(r);
          // Annulée : ne se propose plus, même si une autre boutique refuse.
          if (r.ok) setEtatsRetrait(p => ({ ...p, [String(id)]: { ...(p[String(id)] || {}), status: 'cancelled' } }));
        }
        const bilan = bilanAnnulation(resultats);
        setMessagesAnnulation(p => ({ ...p, [order.id]: texte(bilan) }));
        if (bilan.ok) await majCommandeLocale(order.id, { annulee: true });
        else if (bilan.definitif) await majCommandeLocale(order.id, { cancelRefused: true });
        etat(bilan.ok ? 'done' : bilan.definitif ? 'tooLate' : 'failed');
        if (bilan.ok) loadOrders();
      } },
    ], { cancelable: true, onDismiss: garder });
  }, [t, etatsRetrait, majCommandeLocale, loadOrders]);

  // Drive : « Je suis arrivé » prévient la boutique (confirmation d'abord).
  // Idempotent côté serveur : un nouvel essai après un échec est sans risque.
  const [arrivee, setArrivee] = React.useState({}); // orderId -> 'busy' | 'failed'
  const signalerArrivee = React.useCallback((order) => {
    const d = lireDriveCommande(order);
    const ids = order && Array.isArray(order.marketplaceOrderIds) ? order.marketplaceOrderIds : [];
    if (!d || !ids.length) return;
    Alert.alert(
      t('drive.arriveTitre'),
      t('drive.arriveConfirmation'),
      [
        { text: t('common.cancel', 'Annuler'), style: 'cancel' },
        { text: t('drive.arriveBouton'), onPress: async () => {
          setArrivee(p => ({ ...p, [order.id]: 'busy' }));
          try {
            // drive-arrive attend le pk : lu sur le détail serveur de chaque
            // référence ; une commande sans drive côté serveur est laissée.
            const reponses = (await Promise.all(ids.map(async id => {
              const det = await getDetailCommandeServeur(id);
              if (!driveDetailCommande(det)) return undefined;
              const pk = idInterneCommande(det);
              return pk ? driveArrive(pk) : null;
            }))).filter(r => r !== undefined);
            if (!reponses.length || !reponses.every(r => r && r.ok)) throw new Error('drive-arrive');
            const quand = (reponses.map(r => r.data && r.data.data && r.data.data.arrive_le).find(Boolean)) || new Date().toISOString();
            await majCommandeLocale(order.id, { drive: { ...d, arrive_le: quand } });
            setArrivee(p => { const n = { ...p }; delete n[order.id]; return n; });
          } catch (e) {
            setArrivee(p => ({ ...p, [order.id]: 'failed' }));
            Alert.alert(t('drive.arriveTitre'), t('drive.arriveEchec'));
          }
        } },
      ],
    );
  }, [t, majCommandeLocale]);

  // Drive : à l'ouverture du détail, arrivée relue sur le serveur (gardée
  // après un redémarrage ou un signalement depuis un autre appareil).
  React.useEffect(() => {
    const order = detailOrder;
    const d = lireDriveCommande(order);
    const ids = order && Array.isArray(order.marketplaceOrderIds) ? order.marketplaceOrderIds : [];
    if (!d || d.arrive_le || !ids.length) return;
    let vivant = true;
    (async () => {
      for (const id of ids) {
        let det = null;
        try { det = await getDetailCommandeServeur(id); } catch (_) { continue; }
        const ds = driveDetailCommande(det);
        if (ds && ds.arrive_le) {
          if (vivant) await majCommandeLocale(order.id, { drive: { ...d, arrive_le: ds.arrive_le } });
          return;
        }
      }
    })();
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailId, majCommandeLocale]);

  // Get order status - uses delivery API for delivery orders, simulated for collect
  const getOrderStatus = (order) => {
    // VRAI statut backend (dont remboursement) si la commande a un order_id
    // Marketplace (tunnel carte). Prime sur le statut simulé ci-dessous.
    const mids = Array.isArray(order.marketplaceOrderIds) ? order.marketplaceOrderIds : [];
    if (mids.length > 0) {
      const infos = mids.map(id => marketplaceStatuses[String(id)]).filter(Boolean);
      if (infos.length > 0) {
        const st = (i) => String(i.status || '').toLowerCase();
        const has = (pred) => infos.some(pred);
        const isCollect = order.mode === 'collect';
        // Livraison suivie : les étapes sont celles du livreur. La commande du serveur ne prime que
        // remboursée ou annulée, et en entier seulement si toutes ses boutiques le sont.
        if (order.mode === 'delivery' && order.deliveryStatus) {
          const rembourse = (i) => i.is_refunded || st(i) === 'refunded';
          const annule = (i) => st(i) === 'cancelled' || st(i) === 'canceled';
          const toutes = infos.length === mids.length && infos.every(i => rembourse(i) || annule(i));
          if (toutes && has(rembourse))
            return { step: -1, label: t('orderStatus.refunded', 'Remboursée'), color: MARCHE.muted, icon: 'arrow-undo-circle' };
          if (toutes)
            return { step: -1, label: t('orderStatus.cancelled'), color: C_ERREUR(), icon: 'close-circle' };
          if (has(i => rembourse(i) || i.is_partially_refunded || st(i) === 'partially_refunded' || st(i) === 'partial_refunded'))
            return { step: -1, label: t('orderStatus.partiallyRefunded', 'Partiellement remboursée'), color: C_ALERTE(), icon: 'arrow-undo' };
          const suivi = deliveryStatuses[order.id];
          return getDeliveryStatusInfo((suivi && suivi.status) || order.deliveryStatus, t);
        }
        if (has(i => i.is_refunded || st(i) === 'refunded'))
          return { step: -1, label: t('orderStatus.refunded', 'Remboursée'), color: MARCHE.muted, icon: 'arrow-undo-circle' };
        if (has(i => i.is_partially_refunded || st(i) === 'partially_refunded' || st(i) === 'partial_refunded'))
          return { step: -1, label: t('orderStatus.partiallyRefunded', 'Partiellement remboursée'), color: C_ALERTE(), icon: 'arrow-undo' };
        if (has(i => st(i) === 'cancelled' || st(i) === 'canceled'))
          return { step: -1, label: t('orderStatus.cancelled'), color: C_ERREUR(), icon: 'close-circle' };
        if (has(i => st(i) === 'awaiting_payment'))
          return { step: 0, label: t('orderStatus.awaitingPayment', 'En attente de paiement'), color: C_ALERTE(), icon: 'time-outline' };
        if (has(i => ['completed','fulfilled','delivered','picked_up','served','finished'].includes(st(i))))
          return { step: 5, label: t('orderStatus.completed', 'Terminée'), color: C_OK(), icon: 'checkmark-done' };
        if (has(i => ['processing','ready','prete','prêt'].includes(st(i))))
          return isCollect
            ? { step: 2, label: t('orderStatus.ready'), color: C_OK(), icon: 'bag-handle' }
            : { step: 3, label: t('orderStatus.onTheWay'), color: C_LIVRAISON(), icon: 'bicycle' };
        if (has(i => st(i) === 'accepted'))
          return { step: 1, label: t('orderStatus.preparing'), color: C_ALERTE(), icon: 'storefront' };
        return { step: 0, label: t('orderStatus.confirmed'), color: C_OK(), icon: 'checkmark-circle' };
      }
    }
    // Retrait annulé depuis l'app, statut serveur pas encore relu.
    if (order.annulee) return { step: -1, label: t('orderStatus.cancelled'), color: C_ERREUR(), icon: 'close-circle' };
    // For delivery orders, check real delivery status from API
    if (order.mode === 'delivery' && order.deliveryStatus) {
      const apiStatus = deliveryStatuses[order.id];
      if (apiStatus && apiStatus.status) {
        return getDeliveryStatusInfo(apiStatus.status, t);
      }
      // Fallback: use stored delivery status
      return getDeliveryStatusInfo(order.deliveryStatus, t);
    }

    // Commande connue du serveur mais statut pas encore lu (hors connexion, ouverture à froid) : payée, rien de
    // plus. Jamais « Prête » ni « Retirée » d'après l'heure.
    if (mids.length > 0) return { step: 0, label: t('orderStatus.confirmed'), color: C_OK(), icon: 'checkmark-circle' };

    // Simulated status based on time elapsed (collect mode or no delivery tracking)
    const elapsed = Date.now() - (order.id || Date.parse(order.date) || 0);
    const minutes = elapsed / 60000;
    const isCollect = order.mode === 'collect';
    if (minutes < 5) return { step: 0, label: t('orderStatus.confirmed'), color: C_OK(), icon: 'checkmark-circle' };
    if (minutes < 15) return { step: 1, label: t('orderStatus.preparing'), color: C_ALERTE(), icon: 'storefront' };
    if (minutes < 30) return { step: 2, label: isCollect ? t('orderStatus.ready') : t('orderStatus.onTheWay'), color: isCollect ? C_OK() : C_LIVRAISON(), icon: isCollect ? 'bag-handle' : 'bicycle' };
    if (minutes < 45) return { step: 3, label: isCollect ? t('orderStatus.waitingPickup') : t('orderStatus.almostThere'), color: C_PROCHE(), icon: isCollect ? 'walk' : 'location' };
    return { step: 4, label: isCollect ? t('orderStatus.collected') : t('orderStatus.delivered'), color: C_OK(), icon: 'checkmark-done' };
  };
  return { orders, setOrders, allOrdersVisible, setAllOrdersVisible, detailOrder, setDetailOrder, reorderVisible, setReorderVisible, reorderItems, setReorderItems, marketplaceStatuses, setMarketplaceStatuses, loadOrders, commandesChargees, lectureEchouee, deliveryStatuses, setDeliveryStatuses, tipLoading, setTipLoading, merci, pourboiresEnvoyes, submitPostTip, submitRating, submitReport, annulation, setAnnulation, majCommandeLocale, annulerCommande, retraitAnnulable, annulerRetrait, messagesAnnulation, getOrderStatus, arrivee, signalerArrivee };
}
