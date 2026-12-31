// Section « Moyens de paiement » — cartes enregistrées (UserSaveCard).
// Lister/supprimer = pur appel API (marche même en Expo Go, donc la carte déjà
// rattachée au compte s'affiche). Ajouter une carte = tokenisation Stripe (SDK
// natif) → n'est actif qu'en build natif ; en Expo Go on l'indique proprement.
// Tout Stripe passe par services/stripeNative.js (guarded require) → aucun crash.
import React from 'react';
import { KeyboardAvoidingView, View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Alert, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MARCHE, SERIF, TAILLES, RAYON, TYPO, rondNav, ICONE_NAV } from './ui/marche';
import { STRIPE_PUBLISHABLE_KEY } from '../services/config';
import useSecureScreen from '../lib/useSecureScreen';
import { marquerPaiement } from '../services/otaRapide';
// Deplie : feuille posee dans la moitie de l'ecran, comme les autres fenetres.
import Modal from './DeuxEcrans';
import { StripeAvailable, StripeProvider, useStripe, CardField } from '../services/stripeNative';
import { getSavedCardsApi, peekSavedCards, saveCardApi, deleteSavedCardApi, createStripeCustomerApi } from '../services/payment';
import { creerStyles } from './ui/apparence';
import TexteEquilibre from './ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from './ui/GlisserPourFermer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur, hautSur } from './ui/zonesSures';


function brandIcon(brand) {
  const b = String(brand || '').toLowerCase();
  if (b.includes('visa')) return 'card';
  if (b.includes('master')) return 'card';
  return 'card-outline';
}

function PaymentMethodsInner({ t, onClose }) {
  const tr = (k, fb) => (typeof t === 'function' ? t(k, fb) : fb);
  const stripe = useStripe() || {};
  // Cartes déjà lues pour ce compte : affichées tout de suite, relues en fond.
  const [cards, setCards] = React.useState(() => peekSavedCards() || []);
  const [loading, setLoading] = React.useState(!cards.length);
  const tour = React.useRef(0); // une carte supprimée pendant la relecture ne revient pas
  const [cartesKo, setCartesKo] = React.useState(false); // lecture ratée : à ne pas prendre pour « aucune carte »
  const [adding, setAdding] = React.useState(false);
  const [cardDetails, setCardDetails] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(onClose);
  // Modal transparente en edge-to-edge : feuille sous la barre d'état et pied au-dessus de la
  // barre d'accueil / barre Android à 3 boutons (zones lues au fournisseur, fiables dans une Modal).
  const zones = useSafeAreaInsets();

  const load = React.useCallback(async () => {
    const n = ++tour.current;
    if (!(peekSavedCards() || []).length) setLoading(true);
    setCartesKo(false);
    try {
      const list = await getSavedCardsApi();
      if (n !== tour.current) return;
      setCards(Array.isArray(list) ? list : []);
    } catch (_) {
      if (n !== tour.current) return;
      // Relecture ratée : les cartes affichées restent, sauf session fermée (mémoire vidée).
      if (!(peekSavedCards() || []).length) {
        setCards([]);
        setCartesKo(true);
      }
    }
    setLoading(false);
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const handleAdd = async () => {
    setError('');
    if (!StripeAvailable || typeof stripe.createPaymentMethod !== 'function') {
      setError(tr('cart.addCardNeedsBuild', "L'ajout de carte nécessite la version complète de l'app."));
      return;
    }
    if (!cardDetails?.complete) {
      setError(tr('cart.cardIncomplete', 'Renseignez une carte valide.'));
      return;
    }
    setBusy(true);
    try {
      try { await createStripeCustomerApi(); } catch (_) {}
      const { paymentMethod, error: pmErr } = await stripe.createPaymentMethod({ paymentMethodType: 'Card' });
      if (pmErr || !paymentMethod?.id) {
        setError(pmErr?.message || tr('cart.cardDeclined', 'Carte refusée.'));
        setBusy(false);
        return;
      }
      await saveCardApi(paymentMethod.id);
      setAdding(false);
      setCardDetails(null);
      await load();
    } catch (e) {
      setError(e?.message || tr('cart.paymentError', 'Erreur.'));
    }
    setBusy(false);
  };

  const handleDelete = (card) => {
    Alert.alert(
      tr('cart.deleteCard', 'Supprimer la carte'),
      (card.brand ? `${card.brand} ` : '') + (card.last4 ? `•••• ${card.last4}` : ''),
      [
        { text: tr('cart.cancel', 'Annuler'), style: 'cancel' },
        {
          text: tr('cart.delete', 'Supprimer'),
          style: 'destructive',
          onPress: async () => {
            const prev = cards;
            tour.current += 1;
            setError('');
            setCards(cards.filter((c) => c.id !== card.id));
            try { await deleteSavedCardApi(card.id); } catch (e) {
              setCards(prev);
              setError(e?.message || tr('cart.paymentError', 'Erreur.'));
            }
          },
        },
      ],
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
        <View style={styles.headRow}>
          <TexteEquilibre style={styles.title}>{tr('cart.paymentMethods', 'Moyens de paiement')}</TexteEquilibre>
          <TouchableOpacity onPress={onClose} style={[styles.closeBtn, rondNav()]} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={ICONE_NAV} color={MARCHE.ink} />
          </TouchableOpacity>
        </View>

        <ScrollView ref={defil} style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" onLayout={montrerSaisie}>
          {loading ? (
            <ActivityIndicator style={{ marginVertical: 24 }} color={MARCHE.terra} />
          ) : cartesKo ? (
            <View style={styles.cartesKo}>
              <TexteEquilibre style={styles.empty}>{tr('cart.cartesIndisponibles', "Vos cartes enregistrées n'ont pas pu être chargées.")}</TexteEquilibre>
              <TouchableOpacity onPress={load} accessibilityRole="button" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Text style={styles.cartesKoBtn}>{tr('common.reessayer', 'Réessayer')}</Text>
              </TouchableOpacity>
            </View>
          ) : cards.length === 0 ? (
            <TexteEquilibre style={styles.empty}>{tr('cart.noCards', 'Aucune carte enregistrée.')}</TexteEquilibre>
          ) : (
            cards.map((card) => (
              <View key={String(card.id)} style={styles.cardRow}>
                <View style={styles.cardIcon}>
                  <Ionicons name={brandIcon(card.brand)} size={20} color={MARCHE.terra} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardBrand}>
                    {(card.brand || 'Card').toUpperCase()} {card.last4 ? `•••• ${card.last4}` : ''}
                  </Text>
                  {!!card.exp_month && !!card.exp_year && (
                    <Text style={styles.cardExp}>
                      {String(card.exp_month).padStart(2, '0')}/{String(card.exp_year % 100).padStart(2, '0')}
                    </Text>
                  )}
                </View>
                <TouchableOpacity onPress={() => handleDelete(card)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                  <Ionicons name="trash-outline" size={20} color={MARCHE.danger} />
                </TouchableOpacity>
              </View>
            ))
          )}

          {adding ? (
            <View style={styles.addBox}>
              {CardField ? (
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
                <TexteEquilibre style={styles.info}>{tr('cart.addCardNeedsBuild', "L'ajout de carte nécessite la version complète de l'app.")}</TexteEquilibre>
              )}
              {error ? <TexteEquilibre style={styles.err}>{error}</TexteEquilibre> : null}
              <TouchableOpacity activeOpacity={0.9} onPress={handleAdd} disabled={busy} style={[styles.saveBtn, busy && { opacity: 0.6 }]}>
                {busy ? <ActivityIndicator color={MARCHE.ink} /> : <Text style={styles.saveTxt} numberOfLines={1}>{tr('cart.saveCard', 'Enregistrer la carte')}</Text>}
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {error ? <TexteEquilibre style={styles.err}>{error}</TexteEquilibre> : null}
              <TouchableOpacity activeOpacity={0.85} onPress={() => { setError(''); setAdding(true); }} style={styles.addBtn}>
                <Ionicons name="add-circle-outline" size={18} color={MARCHE.terra} />
                <Text style={styles.addTxt} numberOfLines={1}>{tr('cart.addCard', 'Ajouter une carte')}</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>

        <TexteEquilibre style={styles.secure}>
          <Ionicons name="shield-checkmark" size={12} color={MARCHE.faint} /> {tr('cart.securedByStripe', 'Paiement sécurisé par Stripe')}
        </TexteEquilibre>
      </Animated.View>
    </View>
    </KeyboardAvoidingView>
  );
}

export default function PaymentMethodsModal({ visible, t, onClose }) {
  // Saisie ou liste de cartes : capture bloquée (Android). La modale ne
  // s'ouvre qu'une fois la protection posée (voir lib/useSecureScreen.js).
  const pret = useSecureScreen('moyens-de-paiement', !!visible);
  // Paiement ouvert : aucune mise à jour OTA ne recharge l'app (services/otaRapide.js).
  React.useEffect(() => {
    marquerPaiement('moyens-de-paiement', !!visible);
    return () => marquerPaiement('moyens-de-paiement', false);
  }, [visible]);
  return (
    <Modal figer visible={!!visible && pret} transparent animationType="slide" onRequestClose={() => onClose && onClose()}>
      <StripeProvider
        publishableKey={STRIPE_PUBLISHABLE_KEY}
        urlScheme="pearl-list"
        merchantIdentifier="merchant.com.pearlstreets.list"
      >
        <PaymentMethodsInner t={t} onClose={onClose} />
      </StripeProvider>
    </Modal>
  );
}

const styles = creerStyles(() => ({
  backdrop: { flex: 1, backgroundColor: MARCHE.voile, justifyContent: 'flex-end' },
  sheet: { backgroundColor: MARCHE.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: TAILLES.marge, paddingTop: 8, maxHeight: '82%' },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: MARCHE.border, marginBottom: 12 },
  zoneFermer: { marginTop: -8, marginBottom: -8, marginHorizontal: -TAILLES.marge },
  closeBtn: { width: TAILLES.icone, height: TAILLES.icone, alignItems: 'center', justifyContent: 'center' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: MARCHE.ink },
  cartesKo: { alignItems: 'center', marginBottom: 16 },
  cartesKoBtn: { fontSize: 13, fontWeight: '700', color: MARCHE.terra },
  empty: { color: MARCHE.muted, fontSize: 14, textAlign: 'center', marginVertical: 24 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, backgroundColor: MARCHE.card, borderRadius: RAYON.carte, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 12, borderWidth: 1, borderColor: MARCHE.border },
  cardIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: MARCHE.subtle, alignItems: 'center', justifyContent: 'center' },
  cardBrand: { fontSize: 15, fontWeight: '600', color: MARCHE.ink },
  cardExp: { fontSize: 12.5, color: MARCHE.muted, marginTop: 2 },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: TAILLES.bouton, marginTop: 4 },
  addTxt: { color: MARCHE.terra, ...TYPO.bouton },
  addBox: { marginTop: 8, backgroundColor: MARCHE.card, borderRadius: RAYON.carte, padding: 16, borderWidth: 1, borderColor: MARCHE.border },
  cardField: { width: '100%', height: TAILLES.champ, marginBottom: 8 },
  info: { color: MARCHE.muted, fontSize: 13, textAlign: 'center', marginVertical: 8 },
  err: { color: MARCHE.danger, fontSize: 13, textAlign: 'center', marginTop: 6, marginBottom: 2 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: MARCHE.borderInput, backgroundColor: MARCHE.card, borderRadius: RAYON.bouton, height: TAILLES.bouton, marginTop: 12 },
  saveTxt: { color: MARCHE.ink, ...TYPO.bouton },
  secure: { fontSize: 11.5, color: MARCHE.muted, textAlign: 'center', marginTop: 8 },
}));
