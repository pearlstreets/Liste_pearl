// Écran de paiement (Option A) — sélecteur : cartes enregistrées + nouvelle carte.
// Miroir du flux prod d'AppUser :
//  - carte enregistrée → payOrderApi(payment_method_id = carte.stripe_payment_method_id)
//    (aucune saisie ; le SDK natif n'est requis que pour la reprise 3DS) ;
//  - nouvelle carte → CardField → createPaymentMethod (SDK natif) → payOrderApi.
// Puis reprise 3DS via handleNextAction, réconciliation is_paid côté serveur/webhook.
// Tout Stripe passe par services/stripeNative.js (guarded require) → aucun crash Expo Go.
import React from 'react';
import { KeyboardAvoidingView, View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Switch, DeviceEventEmitter, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MARCHE, SERIF, TAILLES, RAYON, TYPO } from './ui/marche';
import { STRIPE_PUBLISHABLE_KEY } from '../services/config';
import useSecureScreen from '../lib/useSecureScreen';
import { marquerPaiement } from '../services/otaRapide';
// Deplie : feuille posee dans la moitie de l'ecran, comme les autres fenetres.
import Modal from './DeuxEcrans';
import { StripeAvailable, StripeProvider, useStripe, CardField } from '../services/stripeNative';
import { createStripeCustomerApi, payOrderApi, getSavedCardsApi, peekSavedCards } from '../services/payment';
import { creerStyles } from './ui/apparence';
import TexteEquilibre from './ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from './ui/GlisserPourFermer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur, hautSur } from './ui/zonesSures';
import { useCurrency } from './commun/devise';
import { repartirCagnotte, corpsCagnotte } from '../lib/cagnotte';
import { lireCagnotte, rafraichirCagnotte, CAGNOTTE_CHANGE } from '../services/cagnotte';
import { getDetailCommandeServeur } from '../services/orders';
import { debiterCommande } from '../lib/tunnelRetrait';
import { formatEuros, prixConvertis } from '../lib/rates';
import { carteChoisieApresRelecture, cleEchecPaiement, erreurReseau, listeBoutiquesPaiement } from '../screens/cart/parcours/logique';
import i18n from '../i18n';

const NEW_CARD = '__new__';
// URL de retour app (scheme enregistré dans Info.plist) : permet au SDK Stripe de
// refermer automatiquement la vue 3DS et de revenir dans l'app après validation banque.
const STRIPE_RETURN_URL = 'pearl-list://stripe-redirect';

// Finalise une charge dont le PaymentIntent a été créé+confirmé côté serveur.
// Copie de AppUser Payment/index.js:186-233 (reprise 3DS + branches succeeded/échec).
// Rend { ok, erreur } : `erreur` (SDK Stripe) sert à dire la cause d'un échec.
async function finalisePaymentIntent(data, handleNextAction) {
  const status = data?.status;
  const clientSecret = data?.client_secret;
  const requiresAction =
    data?.requires_action || status === 'requires_action' || status === 'requires_source_action';
  if (requiresAction && clientSecret) {
    if (typeof handleNextAction !== 'function') return { ok: false, erreur: null };
    const { paymentIntent, error } = await handleNextAction(clientSecret, STRIPE_RETURN_URL);
    if (error) return { ok: false, erreur: error };
    return { ok: paymentIntent?.status === 'succeeded', erreur: null };
  }
  if (status === 'succeeded') return { ok: true, erreur: null };
  return { ok: false, erreur: null };
}

// DESCENDANT de <StripeProvider> → useStripe() garanti initialisé.
function CardPaymentInner({ occupeRef, orders, totalLabel, montantExact, notices, t, onSuccess, onOrderPaid, onTentative, onCancel }) {
  const tr = (k, fb) => (typeof t === 'function' ? t(k, fb) : fb);
  const stripe = useStripe() || {};
  // Cartes déjà lues pour ce compte (préchargées à « Confirmer ») : affichées tout de suite, relues en fond.
  const [savedCards, setSavedCards] = React.useState(() => peekSavedCards() || []);
  const [cardsLoading, setCardsLoading] = React.useState(!savedCards.length);
  const [selectedCardId, setSelectedCardId] = React.useState(savedCards.length ? savedCards[0].id : NEW_CARD);
  const cartesAffichees = React.useRef(savedCards.length > 0);
  const [cardDetails, setCardDetails] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  // Partagé avec la fenêtre : le bouton retour d'Android ne la ferme pas pendant un débit.
  const busyRef = occupeRef;
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme, sauf paiement en cours (comme Annuler).
  const glisser = useGlisserPourFermer(() => { if (!busyRef.current) onCancel && onCancel(); });
  // Modal transparente en edge-to-edge : feuille sous la barre d'état et pied au-dessus de la
  // barre d'accueil / barre Android à 3 boutons (zones lues au fournisseur, fiables dans une Modal).
  const zones = useSafeAreaInsets();
  const { fmtPrice, currency } = useCurrency();
  // Cagnotte : solde lu à l'ouverture. Hors ligne ou erreur : ligne masquée,
  // le paiement par carte marche comme avant. `utiliser` null = choix par
  // défaut (activée dès qu'elle est utilisable, un toucher de moins).
  const [cagnotte, setCagnotte] = React.useState(null);
  const [utiliser, setUtiliser] = React.useState(null);

  React.useEffect(() => {
    let alive = true;
    lireCagnotte()
      .then((c) => { if (alive) setCagnotte(c); })
      .catch(() => { if (alive) setCagnotte(null); });
    const sub = DeviceEventEmitter.addListener(CAGNOTTE_CHANGE, (c) => { if (alive && c) setCagnotte(c); });
    return () => { alive = false; sub.remove(); };
  }, []);

  const listeCommandes = Array.isArray(orders) ? orders : [];
  // Total de chaque commande : montant du serveur, sinon sous-total indicatif
  // plus les frais connus de l'écran (livraison, pourboire). Le serveur déduit
  // de son total réel, frais compris : sans montant serveur, « À payer » n'est
  // qu'une estimation et la carte peut encore être débitée.
  const bases = listeCommandes.map((o) => (o && Number.isFinite(o.montant) ? o.montant
    : (o && Number.isFinite(o.sousTotal) ? o.sousTotal + (Number.isFinite(o.fraisIndicatifs) ? o.fraisIndicatifs : 0) : null)));
  const totalIndicatif = listeCommandes.some((o) => !(o && Number.isFinite(o.montant)));
  const solde = cagnotte ? cagnotte.solde : 0;
  const plan = repartirCagnotte(solde, bases, cagnotte ? cagnotte.minimum : 0);
  const cagnotteUtilisable = plan.totalDeduit > 0;
  const cagnotteActive = cagnotteUtilisable && utiliser !== false;

  // Cartes enregistrées : un échec de lecture (hors ligne) est dit, avec un
  // bouton Réessayer, au lieu de ne laisser que « Nouvelle carte » sans explication.
  const [cartesKo, setCartesKo] = React.useState(false);
  const aliveRef = React.useRef(true);
  React.useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  const chargerCartes = React.useCallback(async () => {
    const enFond = cartesAffichees.current;
    if (!enFond) setCardsLoading(true);
    setCartesKo(false);
    try {
      const list = await getSavedCardsApi();
      // Paiement en cours : ni la liste ni la carte choisie ne bougent.
      if (!aliveRef.current || busyRef.current) return;
      const cards = Array.isArray(list) ? list : [];
      cartesAffichees.current = cards.length > 0;
      setSavedCards(cards);
      setSelectedCardId((id) => carteChoisieApresRelecture(enFond ? id : null, cards, NEW_CARD));
    } catch (_) {
      // Relecture ratée : les cartes affichées restent, sauf session fermée (mémoire vidée).
      if (busyRef.current || (enFond && peekSavedCards())) return;
      cartesAffichees.current = false;
      if (aliveRef.current) { setSavedCards([]); setSelectedCardId(NEW_CARD); setCartesKo(true); }
    }
    if (aliveRef.current) setCardsLoading(false);
  }, [busyRef]);
  React.useEffect(() => { chargerCartes(); }, [chargerCartes]);

  // Montant débité en euros, rappelé quand les prix sont affichés dans une
  // autre devise (comme au récapitulatif). Seulement si le total est connu.
  const totalEuros = totalIndicatif || bases.some((b) => b === null) ? null
    : (cagnotteActive && plan.totalAPayer !== null ? plan.totalAPayer : bases.reduce((a, b) => a + b, 0));
  const mentionEuros = Number.isFinite(totalEuros) && prixConvertis(currency)
    && typeof t === 'function'
    ? t('commande.debiteEnEuros', { montant: formatEuros(totalEuros, i18n.language), defaultValue: 'Montants convertis à titre indicatif. Le paiement est débité en euros : {{montant}}' })
    : null;

  const isNew = selectedCardId === NEW_CARD;

  const handlePay = async () => {
    setError('');
    const savedCard = !isNew ? savedCards.find((c) => c.id === selectedCardId) : null;
    let pmId = savedCard?.stripe_payment_method_id || null;
    if (isNew) {
      if (!StripeAvailable || typeof stripe.createPaymentMethod !== 'function') {
        setError(tr('cart.paymentUnavailable', 'Paiement par nouvelle carte indisponible dans cette version (build requis).'));
        return;
      }
      if (!cardDetails?.complete) {
        setError(tr('cart.cardIncomplete', 'Renseignez une carte valide.'));
        return;
      }
    } else if (!pmId) {
      setError(tr('cart.cardDeclined', 'Carte refusée.'));
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      try { await createStripeCustomerApi(); } catch (_) {}
      if (isNew) {
        const { paymentMethod, error: pmError } = await stripe.createPaymentMethod({ paymentMethodType: 'Card' });
        if (pmError || !paymentMethod?.id) {
          // Cause connue (carte expirée, CVC…) : message traduit ; sinon celui du SDK, comme avant.
          const cle = pmError ? cleEchecPaiement(pmError) : null;
          const precise = cle && cle !== 'cart.paymentFailed' && cle !== 'cart.echec3ds';
          setError(precise ? tr(cle, 'Carte refusée.') : (pmError?.message || tr('cart.cardDeclined', 'Carte refusée.')));
          return;
        }
        pmId = paymentMethod.id;
      }
      const list = listeCommandes;
      // Parts de cagnotte figées au tap (le serveur recalcule et borne).
      const parts = cagnotteActive ? plan.parts : [];
      const payees = [];
      // Échec sur une boutique : cause, et en paiement multi-boutiques, ce qui
      // est déjà payé et ce qui reste (Payer maintenant ne reprend que le reste).
      const echouer = (message) => {
        if (!payees.length) { setError(message); return; }
        const autre = tr('cart.otherShop', 'Boutique');
        setError([
          message,
          typeof t === 'function' ? t('cart.paiementDejaPaye', { boutiques: listeBoutiquesPaiement(payees, fmtPrice, autre) }) : '',
          typeof t === 'function' ? t('cart.paiementResteAPayer', { boutiques: listeBoutiquesPaiement(list.slice(payees.length), fmtPrice, autre) }) : '',
        ].filter(Boolean).join('\n'));
      };
      for (let i = 0; i < list.length; i += 1) {
        const ord = list[i];
        // Débit d'une commande, jamais deux fois : un essai précédent à l'issue
        // inconnue est vérifié sur le serveur au lieu d'être refait.
        const { issue, erreur, cause } = await debiterCommande(ord, { payment_method_id: pmId, ...corpsCagnotte(parts[i]) }, {
          payer: payOrderApi,
          lireDetail: getDetailCommandeServeur,
          finaliser: (data) => finalisePaymentIntent(data, stripe.handleNextAction),
          marquer: async (o, tentative) => { if (typeof onTentative === 'function') await onTentative(o, tentative); },
          maintenant: Date.now,
        });
        if (issue === 'doute') {
          echouer(cause === 'confirmation' && typeof t === 'function'
            ? t('refus.paiementEnCours', { boutique: ord.shopName || t('cart.otherShop', 'Boutique') })
            : tr('cart.paiementAVerifier', 'Nous n\'avons pas pu confirmer le paiement. Ouvrez Mes commandes avant de réessayer.'));
          return;
        }
        if (issue !== 'payee') {
          const cle = erreur ? cleEchecPaiement(erreur) : 'cart.paymentFailed';
          // Validation bancaire annulée par l'utilisateur : pas de message d'erreur,
          // sauf en multi-boutiques où il faut dire ce qui est déjà payé.
          if (cle === null) {
            if (payees.length) echouer('');
            return;
          }
          echouer((cle === 'cart.paymentFailed' && erreur instanceof Error && erreur.message) || tr(cle, 'Le paiement a échoué.'));
          return;
        }
        payees.push(ord);
        // Commande de cette boutique payée : l'écran l'enregistre tout de suite
        // (un échec sur la boutique suivante ne la fait pas disparaître).
        if (typeof onOrderPaid === 'function') {
          try { await onOrderPaid(ord); } catch (_) {}
        }
      }
      onSuccess && onSuccess();
    } catch (e) {
      setError(erreurReseau(e) ? tr('cart.echecReseau', 'Pas de connexion. Vérifiez votre réseau et réessayez.') : (e?.message || tr('cart.paymentError', 'Erreur de paiement.')));
    } finally {
      busyRef.current = false;
      setBusy(false);
      // Solde à jour après paiement (ou échec partiel) : modale et Profil.
      if (cagnotteActive) rafraichirCagnotte();
    }
  };

  const Row = ({ id, label, sub, icon }) => {
    const on = selectedCardId === id;
    return (
      <TouchableOpacity activeOpacity={0.85} onPress={() => { setError(''); setSelectedCardId(id); }} style={[styles.optRow, on && styles.optRowOn]}
        accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={sub ? `${label}, ${sub}` : label}>
        <Ionicons name={icon} size={20} color={on ? MARCHE.terra : MARCHE.faint} />
        <View style={{ flex: 1 }}>
          <Text style={styles.optLabel}>{label}</Text>
          {sub ? <TexteEquilibre style={styles.optSub}>{sub}</TexteEquilibre> : null}
        </View>
        <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? MARCHE.terra : MARCHE.borderInput} />
      </TouchableOpacity>
    );
  };

  // Clavier ouvert sur la carte : la zone rétrécit, le champ (tout en bas) reste visible.
  const defil = React.useRef(null);
  const saisieCarte = React.useRef(false);
  const montrerSaisie = () => { if (saisieCarte.current && defil.current) defil.current.scrollToEnd({ animated: true }); };

  return (
    // Clavier (saisie de carte) : la feuille remonte au lieu d'être cachée (iOS et Android).
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
    <View style={[styles.backdrop, { paddingTop: hautSur(zones) + 8 }]}>
      <Animated.View style={[styles.sheet, { paddingBottom: basSur(zones) }, glisser.style]}>
        <ZoneFermer glisser={glisser} label={tr('common.close', 'Fermer')} poigneeStyle={styles.handle} style={styles.zoneFermer} />
        <TexteEquilibre style={styles.title}>{tr('cart.payByCard', 'Paiement par carte')}</TexteEquilibre>
        {/* Tout défile sauf l'erreur et les boutons : la carte reste accessible clavier ouvert. */}
        <ScrollView ref={defil} style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 2 }} showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" onLayout={montrerSaisie}>
        {/* Montant exact rendu par le serveur à la création des commandes. */}
        {montantExact ? (
          <TexteEquilibre style={styles.exact}>{typeof t === 'function' ? t('cart.youWillPay', { amount: montantExact }) : montantExact}</TexteEquilibre>
        ) : null}
        <TexteEquilibre style={styles.total}>{tr('cart.subtotal', 'Sous-total produits')} · {totalLabel}</TexteEquilibre>
        {montantExact ? <View style={{ height: 12 }} /> : (
          <TexteEquilibre style={styles.subtotalNote}>{tr('cart.amountConfirmedByShop', 'Montant indicatif. Frais et total définitifs confirmés par la boutique.')}</TexteEquilibre>
        )}
        {mentionEuros ? <TexteEquilibre style={styles.subtotalNote}>{mentionEuros}</TexteEquilibre> : null}
        {/* Cagnotte : solde, part déduite et reste à payer AVANT le paiement. */}
        {solde > 0 ? (
          <View style={styles.cagnotte}>
            <View style={styles.cagnotteLigne}>
              <Text style={[styles.cagnotteLabel, !cagnotteUtilisable && { color: MARCHE.faint }]}>
                {tr('cart.walletUse', 'Utiliser ma cagnotte')} ({fmtPrice(solde)})
              </Text>
              <Switch
                value={cagnotteActive}
                onValueChange={(v) => setUtiliser(v)}
                disabled={!cagnotteUtilisable || busy}
                accessibilityLabel={tr('cart.walletUse', 'Utiliser ma cagnotte')}
                trackColor={{ false: MARCHE.borderInput, true: MARCHE.terra }}
                thumbColor="#fff"
                ios_backgroundColor={MARCHE.borderInput}
              />
            </View>
            {cagnotteActive ? (
              <>
                <View style={styles.cagnotteLigne}>
                  <Text style={styles.cagnotteDetail}>{tr('cart.walletDeducted', 'Remis (cagnotte)')}</Text>
                  <Text style={styles.cagnotteRemise}>−{fmtPrice(plan.totalDeduit)}</Text>
                </View>
                {plan.totalAPayer !== null ? (
                  <View style={styles.cagnotteLigne}>
                    <Text style={styles.cagnotteAPayer}>{totalIndicatif ? tr('cart.walletToPayFrom', 'À payer, à partir de') : tr('cart.walletToPay', 'À payer')}</Text>
                    <Text style={styles.cagnotteAPayer}>{fmtPrice(plan.totalAPayer)}</Text>
                  </View>
                ) : null}
                {plan.totalAPayer === 0 && !totalIndicatif ? (
                  <TexteEquilibre style={styles.cagnotteNote}>{tr('cart.walletCoversAll', 'Votre cagnotte couvre tout : la carte ne sera pas débitée.')}</TexteEquilibre>
                ) : null}
              </>
            ) : null}
            {plan.sousMinimum && cagnotte && cagnotte.minimum > 0 ? (
              <TexteEquilibre style={styles.cagnotteNote}>
                {typeof t === 'function' ? t('cart.walletMinOrder', { amount: fmtPrice(cagnotte.minimum) }) : ''}
              </TexteEquilibre>
            ) : null}
          </View>
        ) : null}
        {/* Écarts de stock à la création de la course (lignes neutres). */}
        {Array.isArray(notices) && notices.length ? (
          <View style={styles.notices}>
            {notices.map((n, i) => (
              <TexteEquilibre key={i} style={styles.notice}>
                {String(n)}
              </TexteEquilibre>
            ))}
          </View>
        ) : null}

          {cardsLoading ? (
            <ActivityIndicator style={{ marginVertical: 16 }} color={MARCHE.terra} />
          ) : (
            <>
              {savedCards.map((card) => (
                <Row
                  key={String(card.id)}
                  id={card.id}
                  icon="card"
                  label={`${(card.brand || 'Card').toUpperCase()} ${card.last4 ? `•••• ${card.last4}` : ''}`}
                  sub={card.exp_month && card.exp_year ? `${String(card.exp_month).padStart(2, '0')}/${String(card.exp_year % 100).padStart(2, '0')}` : ''}
                />
              ))}
              {cartesKo ? (
                <View style={styles.cartesKo}>
                  <TexteEquilibre style={styles.cartesKoTxt}>{tr('cart.cartesIndisponibles', 'Vos cartes enregistrées n\'ont pas pu être chargées. Vérifiez votre connexion.')}</TexteEquilibre>
                  <TouchableOpacity onPress={chargerCartes} accessibilityRole="button" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={styles.cartesKoBtn}>{tr('common.reessayer', 'Réessayer')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              <Row id={NEW_CARD} icon="add-circle-outline" label={tr('cart.newCard', 'Nouvelle carte')} sub="" />
              {isNew ? (
                CardField ? (
                  <CardField
                    postalCodeEnabled={false}
                    placeholders={{ number: '4242 4242 4242 4242' }}
                    cardStyle={{ backgroundColor: MARCHE.card, textColor: MARCHE.ink, borderColor: MARCHE.border, borderWidth: 1, borderRadius: RAYON.champ }}
                    style={styles.cardField}
                    onCardChange={(d) => setCardDetails(d)}
                    onFocus={() => { saisieCarte.current = true; }}
                    onBlur={() => { saisieCarte.current = false; }}
                  />
                ) : (
                  <TexteEquilibre style={styles.err}>{tr('cart.paymentUnavailable', 'Paiement par nouvelle carte indisponible dans cette version (build requis).')}</TexteEquilibre>
                )
              ) : null}
            </>
          )}
        </ScrollView>

        {error ? <TexteEquilibre style={styles.err} accessibilityLiveRegion="polite" accessibilityRole="alert">{error}</TexteEquilibre> : null}

        <TouchableOpacity activeOpacity={0.9} onPress={handlePay} disabled={busy || cardsLoading} style={[styles.payBtn, (busy || cardsLoading) && { opacity: 0.6 }]}
          accessibilityRole="button" accessibilityLabel={tr('cart.payNow', 'Payer maintenant')} accessibilityState={{ disabled: busy || cardsLoading, busy }}>
          {busy ? <ActivityIndicator color={MARCHE.ink} /> : (
            <>
              <Ionicons name="lock-closed" size={18} color={MARCHE.ink} />
              <Text style={styles.payTxt} numberOfLines={1}>{tr('cart.payNow', 'Payer maintenant')}</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => { if (!busy) onCancel && onCancel(); }} style={styles.cancelBtn} accessibilityRole="button" accessibilityState={{ disabled: busy }}>
          <Text style={styles.cancelTxt} numberOfLines={1}>{tr('cart.cancel', 'Annuler')}</Text>
        </TouchableOpacity>

        <TexteEquilibre style={styles.secure}>
          <Ionicons name="shield-checkmark" size={12} color={MARCHE.faint} /> {tr('cart.securedByStripe', 'Paiement sécurisé par Stripe')}
        </TexteEquilibre>
      </Animated.View>
    </View>
    </KeyboardAvoidingView>
  );
}

export default function CardPaymentModal({
  visible,
  orders,
  totalLabel,
  montantExact,
  notices,
  t,
  onSuccess,
  onOrderPaid,
  onTentative,
  onCancel,
}) {
  // Saisie ou liste de cartes : capture bloquée (Android). La modale ne
  // s'ouvre qu'une fois la protection posée (voir lib/useSecureScreen.js).
  const pret = useSecureScreen('paiement-carte', !!visible);
  const occupeRef = React.useRef(false);
  // Paiement ouvert : aucune mise à jour OTA ne recharge l'app (services/otaRapide.js).
  React.useEffect(() => {
    marquerPaiement('paiement-carte', !!visible);
    return () => marquerPaiement('paiement-carte', false);
  }, [visible]);
  return (
    <Modal figer visible={!!visible && pret} transparent animationType="slide" onRequestClose={() => { if (!occupeRef.current && onCancel) onCancel(); }}>
      <StripeProvider
        publishableKey={STRIPE_PUBLISHABLE_KEY}
        urlScheme="pearl-list"
        merchantIdentifier="merchant.com.pearlstreets.list"
      >
        <CardPaymentInner occupeRef={occupeRef} orders={orders} totalLabel={totalLabel} montantExact={montantExact} notices={notices} t={t} onSuccess={onSuccess} onOrderPaid={onOrderPaid} onTentative={onTentative} onCancel={onCancel} />
      </StripeProvider>
    </Modal>
  );
}

const styles = creerStyles(() => ({
  backdrop: { flex: 1, backgroundColor: MARCHE.voile, justifyContent: 'flex-end' },
  sheet: { flexShrink: 1, backgroundColor: MARCHE.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: TAILLES.marge, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: MARCHE.border, marginBottom: 12 },
  zoneFermer: { marginTop: -8, marginBottom: -8, marginHorizontal: -TAILLES.marge },
  title: { fontSize: 20, fontWeight: '700', color: MARCHE.ink, textAlign: 'center' },
  exact: { fontSize: 24, fontWeight: '700', color: MARCHE.ink, textAlign: 'center', marginTop: 6 },
  total: { fontSize: 15, fontWeight: '600', color: MARCHE.terra, textAlign: 'center', marginTop: 4 },
  subtotalNote: { fontSize: 11.5, color: MARCHE.muted, textAlign: 'center', marginTop: 3, marginBottom: 12, paddingHorizontal: 8 },
  notices: {
    backgroundColor: MARCHE.subtle,
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  notice: { fontSize: 12.5, lineHeight: 17, color: MARCHE.muted, fontWeight: '600' },
  cagnotte: { backgroundColor: MARCHE.subtle, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 12, gap: 6 },
  cagnotteLigne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cagnotteLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: MARCHE.ink },
  cagnotteDetail: { fontSize: 13, color: MARCHE.muted, fontWeight: '600' },
  cagnotteRemise: { fontSize: 13, color: MARCHE.terra, fontWeight: '700' },
  cagnotteAPayer: { fontSize: 15, color: MARCHE.ink, fontWeight: '700' },
  cagnotteNote: { fontSize: 12, lineHeight: 16, color: MARCHE.muted },
  optRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: MARCHE.card, borderRadius: RAYON.carte, minHeight: 56, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 8, borderWidth: 1, borderColor: MARCHE.border },
  optRowOn: { borderColor: MARCHE.terra, backgroundColor: MARCHE.subtle },
  optLabel: { fontSize: 15, fontWeight: '600', color: MARCHE.ink },
  optSub: { fontSize: 12.5, color: MARCHE.muted, marginTop: 2 },
  cardField: { width: '100%', height: TAILLES.champ, marginTop: 2, marginBottom: 6 },
  cartesKo: { alignItems: 'center', gap: 4, marginBottom: 8 },
  cartesKoTxt: { fontSize: 12.5, color: MARCHE.muted, textAlign: 'center' },
  cartesKoBtn: { fontSize: 13, fontWeight: '700', color: MARCHE.terra },
  err: { color: MARCHE.danger, fontSize: 13, textAlign: 'center', marginTop: 8, marginBottom: 2 },
  payBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: MARCHE.borderInput, backgroundColor: MARCHE.card, borderRadius: RAYON.bouton, height: TAILLES.bouton, marginTop: 12 },
  payTxt: { color: MARCHE.ink, ...TYPO.bouton },
  cancelBtn: { alignItems: 'center', justifyContent: 'center', height: TAILLES.bouton },
  cancelTxt: { color: MARCHE.muted, ...TYPO.bouton },
  secure: { fontSize: 11.5, color: MARCHE.muted, textAlign: 'center', marginTop: 2 },
}));
