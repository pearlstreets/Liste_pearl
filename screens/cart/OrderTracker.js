import React from "react";
import { useTranslation } from "react-i18next";
import Modal from "../../components/DeuxEcrans";
import { View, Text, TouchableOpacity, ScrollView, Animated } from "react-native";
import { ZoneFermer } from "../../components/ui/GlisserPourFermer";
import { usePoigneePage } from "./orders/PoigneePage";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "../../components/ui/IoniconsSens";
import { THEME } from "../../components/commun/theme";
import { useCurrency } from "../../components/commun/devise";
import { cartStyles } from "./cartStyles";
import { MARCHE } from '../../components/ui/marche';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { Celebration, PopCoche, useMouvementReduit, RESSORT, SORTIE } from '../../components/ui/anim';
import { succes } from '../../lib/natif/haptique';
import { jouerSon } from '../../lib/natif/sons';
import { noterFete } from '../../services/avisStore';
import { demanderPermission, enregistrerAppareil, proposerPermission } from '../../services/pushDirect';

// Fête d'une commande PAYÉE : la coche après le glissement de la page, puis la première étape, puis « Me prévenir ».
const COCHE_MS = 450;
const ETAPE_MS = 350;
const CARTE_MS = 1000;
// Dernière commande fêtée : le panier vidé remonte cet écran, la fête ne se rejoue pas.
let derniereFetee = null;

/** Moments de la commande affichée : { echelle (coche), fete, etape, carte }, et `fermerCarte`. */
function useFete({ visible, paid, orderNo, connecte }) {
  const reduit = useMouvementReduit();
  const reduitRef = React.useRef(reduit);
  reduitRef.current = reduit;
  const echelle = React.useRef(new Animated.Value(1)).current;
  const [fete, setFete] = React.useState(false);
  const [etape, setEtape] = React.useState(true);
  const [carte, setCarte] = React.useState(false);
  React.useLayoutEffect(() => {
    setFete(false); setCarte(false); setEtape(true);
    echelle.setValue(1);
    if (!visible || !paid || !orderNo) return undefined;
    let vivant = true;
    const minuteurs = [];
    const plusTard = (fn, ms) => minuteurs.push(setTimeout(fn, ms));
    const proposer = () => {
      if (connecte) proposerPermission(orderNo).then((oui) => { if (vivant && oui) setCarte(true); });
    };
    if (derniereFetee === orderNo) plusTard(proposer, CARTE_MS);
    else {
      const animer = reduitRef.current === false;
      if (animer) { echelle.setValue(0); setEtape(false); }
      plusTard(() => {
        derniereFetee = orderNo;
        noterFete(); // pas de demande d'avis juste après
        succes();
        // commande passée
        jouerSon('commande_passee');
        setFete(true);
        if (animer) Animated.spring(echelle, { toValue: 1, ...RESSORT, useNativeDriver: true }).start();
      }, COCHE_MS);
      plusTard(() => setEtape(true), COCHE_MS + ETAPE_MS);
      plusTard(proposer, COCHE_MS + CARTE_MS);
    }
    return () => { vivant = false; minuteurs.forEach(clearTimeout); echelle.stopAnimation(); };
  }, [visible, paid, orderNo, connecte, echelle]);
  return { echelle, fete, etape, carte, fermerCarte: () => setCarte(false) };
}

/** Carte « Me prévenir » : la fenêtre du système ne s'ouvre qu'au toucher du bouton. */
function CartePrevenir({ t, onFini }) {
  const reduit = useMouvementReduit();
  const entree = React.useRef(new Animated.Value(reduit === false ? 0 : 1)).current;
  React.useEffect(() => {
    const a = Animated.timing(entree, { toValue: 1, duration: 260, easing: SORTIE, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [entree]);
  const prevenir = () => {
    onFini();
    demanderPermission().then((oui) => (oui ? enregistrerAppareil() : null)).catch(() => {});
  };
  return (
    <Animated.View style={[cartStyles.prevenirCarte, { opacity: entree, transform: [{ translateY: entree.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
      <TexteEquilibre style={cartStyles.prevenirTxt}>{t('commande.prevenirQuestion', 'Voulez-vous savoir quand votre commande est prête ?')}</TexteEquilibre>
      <TouchableOpacity onPress={prevenir} activeOpacity={0.85} style={cartStyles.prevenirBtn} accessibilityRole="button" accessibilityLabel={t('commande.mePrevenir', 'Me prévenir')}>
        <Ionicons name="notifications-outline" size={18} color={THEME.ink} />
        <Text style={cartStyles.prevenirBtnTxt}>{t('commande.mePrevenir', 'Me prévenir')}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const OrderTracker = ({ visible, onClose, onCancel, items, total, mode, orderNo, notices, paid, connecte, onTrack }) => {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  const isCollect = mode === 'collect';
  // Suivi HONNÊTE : la commande est réellement créée à la confirmation. On
  // n'affiche donc plus de fausse progression temporisée ni de « Livré » simulé.
  // Seule l'étape « confirmée » est validée ; la suite est le parcours à venir,
  // suivi en temps réel dans Panier, Mes commandes.
  // Pas encore payée : « enregistrée », jamais « confirmée », et aucune fête.
  const premiere = paid ? t('orderStatus.confirmed') : t('commande.enregistree', 'Commande enregistrée');
  const { echelle, fete, etape, carte, fermerCarte } = useFete({ visible, paid, orderNo, connecte });
  const steps = isCollect ? [
    { icon: "checkmark-circle", label: premiere },
    { icon: "storefront", label: t('orderStatus.preparing') },
    { icon: "bag-handle", label: t('orderStatus.ready') },
    { icon: "checkmark-done", label: t('orderStatus.collected') },
  ] : [
    { icon: "checkmark-circle", label: premiere },
    { icon: "storefront", label: t('orderStatus.preparing') },
    { icon: "bicycle", label: t('orderStatus.onTheWay') },
    { icon: "home", label: t('orderStatus.delivered') },
  ];
  const currentStep = etape ? 0 : -1; // la première uniquement, allumée après la coche ; les étapes suivantes sont informatives
  // Poignée en haut : la toucher ou glisser la page vers le bas la ferme (comme la croix).
  const haut = usePoigneePage(onCancel || onClose, 56);
  // Pied « Terminé » au-dessus de la barre d'accueil et de la barre à 3 boutons Android.
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <Animated.View style={[{ flex: 1 }, haut.glisser.style]}>
      <SafeAreaView style={cartStyles.screen} edges={[]}>
        <ZoneFermer glisser={haut.glisser} label={t('common.close')} style={haut.zoneStyle} />
        {/* Header */}
        <View style={[cartStyles.trackerHeader, { paddingTop: haut.paddingTopEntete }]}>
          <View style={cartStyles.trackerHeaderRow}>
            <TexteEquilibre style={cartStyles.trackerTitle}>{t('cart.orderTracking')}</TexteEquilibre>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={onCancel || onClose} activeOpacity={0.8} style={cartStyles.closeBtn}>
              <Ionicons name="close" size={20} color={THEME.muted} />
            </TouchableOpacity>
          </View>
          <Text style={cartStyles.trackerOrderNo}>N° {orderNo || '-'}</Text>
        </View>

        {/* Tout défile (petit écran, texte agrandi) : le pied et « Terminé » restent visibles et ne bougent pas. */}
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        {/* Confirmation (état honnête, sans ETA simulée) */}
        <View style={cartStyles.etaWrap}>
          <View style={cartStyles.etaCircle}>
            <Animated.View style={{ transform: [{ scale: echelle }] }}>
              <Ionicons name="checkmark" size={50} color={THEME.terra} />
            </Animated.View>
          </View>
          <Text style={cartStyles.etaCaption}>{paid ? t('cart.orderConfirmedTitle', 'Commande confirmée') : premiere}</Text>
          <TexteEquilibre style={[cartStyles.stepLabel, cartStyles.stepLabelOff, { textAlign: 'center', marginTop: 6, paddingHorizontal: 32 }]}>
            {isCollect ? t('cart.orderConfirmedCollectCart', 'Votre commande sera préparée pour le retrait. Suivez son statut dans Mes commandes, en haut du panier.') : t('cart.orderConfirmedDeliveryCart', 'Un livreur va prendre en charge votre commande. Suivez son statut dans Mes commandes, en haut du panier.')}
          </TexteEquilibre>
          <Celebration visible={fete} taille="mini" couleurs={[MARCHE.accent, MARCHE.terra, THEME.ink]} />
        </View>

        {/* Steps */}
        <View style={cartStyles.stepsWrap}>
          {steps.map((step, i) => (
            <View key={i} style={cartStyles.stepItem}>
              <PopCoche actif={i <= currentStep} style={[cartStyles.stepDot, i <= currentStep ? cartStyles.stepDotOn : cartStyles.stepDotOff]}>
                <Ionicons name={step.icon} size={18} color={i <= currentStep ? MARCHE.surAccent : THEME.faint} />
              </PopCoche>
              {i < steps.length - 1 && (
                <View style={[cartStyles.stepConnector, { backgroundColor: i < currentStep ? THEME.terra : THEME.border }]} />
              )}
              <View style={cartStyles.stepLabelWrap}>
                <Text style={[cartStyles.stepLabel, i <= currentStep ? cartStyles.stepLabelOn : cartStyles.stepLabelOff]}>{step.label}</Text>
              </View>
              {i <= currentStep && (
                <Ionicons name="checkmark" size={18} color={THEME.terra} />
              )}
            </View>
          ))}
        </View>

        {/* Order summary */}
        <View style={cartStyles.trackerSummary}>
          <View style={cartStyles.trackerSummaryCard}>
            <Text style={cartStyles.trackerSummaryTitle}>{t('cart.summary')}</Text>
            {/* Écarts de stock à la création de la course : lignes neutres. */}
            {Array.isArray(notices) && notices.length ? (
              <View style={{ marginBottom: 12 }}>
                {notices.map((n, i) => <TexteEquilibre key={i} style={cartStyles.stockNotice}>{String(n)}</TexteEquilibre>)}
              </View>
            ) : null}
            {(() => {
              const grouped = {};
              (items || []).forEach(it => {
                const shop = it.shop || '__other__';
                if (!grouped[shop]) grouped[shop] = [];
                grouped[shop].push(it);
              });
              return Object.entries(grouped).map(([shop, shopItems], si) => (
                <View key={si} style={{ marginBottom: 12 }}>
                  <View style={cartStyles.trackerShopRow}>
                    <Ionicons name="storefront" size={14} color={THEME.terra} />
                    <Text style={cartStyles.trackerShopName}>{shop === '__other__' ? t('cart.otherShop') : shop}</Text>
                  </View>
                  {shopItems.map((it, i) => (
                    <View key={i} style={cartStyles.trackerLineRow}>
                      <Text style={cartStyles.trackerLineName}>{it.qty || 1}x {t('productNames.' + (it.name || it.title), { defaultValue: it.name || it.title })}{it.variant && it.variant.title ? ` (${it.variant.title})` : ''}</Text>
                      <Text style={cartStyles.trackerLinePrice}>{fmtPrice(Number(it.price || 0) * Number(it.qty || 1))}</Text>
                    </View>
                  ))}
                </View>
              ));
            })()}
            <View style={cartStyles.trackerTotalRow}>
              <Text style={cartStyles.trackerTotalLabel}>{t('cart.total')}</Text>
              <Text style={cartStyles.trackerTotalValue}>{fmtPrice(total || 0)}</Text>
            </View>
            <View style={[cartStyles.trackerLineRow, { paddingLeft: 0, marginTop: 8 }]}>
              <Text style={cartStyles.trackerLineName}>{t('cart.payment', 'Paiement')}</Text>
              <Text style={cartStyles.trackerLinePrice}>{paid ? t('cart.paidByCard', 'Payé par carte') : isCollect ? t('cart.payAtPickup', 'À payer au retrait') : t('cart.payAtDelivery', 'À payer à la livraison')}</Text>
            </View>
          </View>
        </View>
        </ScrollView>

        {carte ? <CartePrevenir t={t} onFini={fermerCarte} /> : null}

        {/* Terminé — toujours disponible (la commande est déjà enregistrée) */}
        <View style={[cartStyles.trackerFooter, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          {typeof onTrack === 'function' ? (
            <TouchableOpacity onPress={onTrack} activeOpacity={0.9} style={[cartStyles.ghostBtn, { flexDirection: 'row', marginBottom: 12 }]} accessibilityRole="button" accessibilityLabel={t('cart.trackMyOrder', 'Suivre ma commande')}>
              <Ionicons name="navigate-outline" size={18} color={MARCHE.ink} />
              <Text style={[cartStyles.ghostBtnTxt, { marginLeft: 8 }]} numberOfLines={1}>{t('cart.trackMyOrder', 'Suivre ma commande')}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={onClose} activeOpacity={0.9} style={cartStyles.primaryBtn} accessibilityRole="button" accessibilityLabel={t('cart.done')}>
            <Ionicons name="checkmark-circle" size={20} color={MARCHE.surAccent} />
            <Text style={cartStyles.primaryBtnTxt}>{t('cart.done')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      </Animated.View>
    </Modal>
  );
};

export default OrderTracker;
