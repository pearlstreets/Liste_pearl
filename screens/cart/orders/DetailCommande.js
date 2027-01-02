import React from "react";
import { annulationPossible } from "../../../lib/annulation";
import { ajouterAuPanier, champsCommande } from "../../../lib/panier";
import { modifierPanier } from "../../../lib/panierServeur";
import { avecOptions, choisirOption, optionsManquantes, sansOptionConnue } from "../../../lib/recommander";
import { cleVariante, optionEpuisee } from "../../../lib/variantes";
import { getProductOptions } from "../../../services/products";
import { DELIVERY_STATUS } from "../../../services/delivery";
import LiveDeliveryMap from "../../../components/LiveDeliveryMap";
import { DeviceEventEmitter, Linking } from 'react-native';
import Modal from '../../../components/DeuxEcrans';
import { Alert, View, Text, TouchableOpacity, FlatList, ActivityIndicator, ScrollView, Animated } from "react-native";
import { useGlisserPourFermer, ZoneFermer } from "../../../components/ui/GlisserPourFermer";
import { usePoigneePage } from "./PoigneePage";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "../../../components/ui/IoniconsSens";
import { SERIF, TAILLES, MARCHE, RAYON, TYPO } from "../../../components/ui/marche";
import { lireDriveCommande, arriveePossible } from "../../../lib/drive";
import { sansMotRepete } from "../../../lib/adresse";
import { THEME } from "../../../components/commun/theme";
import { ProductThumb } from "../../../components/commun/ProductImage";
import { Square } from "../../../components/commun/Coches";
import { profStyles } from "../../profile/profStyles";
import { fmtDate, cleanPickupDate } from "./useCommandes";
import TexteEquilibre from "../../../components/ui/TexteEquilibre";
import Toast from "../../../components/ui/Toast";
import { demanderAvisApresMoment, signalerPaiement } from "../../../services/avisStore";
import { allerA } from "../../../app/onglets";
import { noterEtape } from '../../../services/ecransUsage';
import EncartIndisponible from './EncartIndisponible';
import EncartReprogrammation from './EncartReprogrammation';
import CodeRetrait from './CodeRetrait';

// Détail d'une commande (carte live, livreur, code, pourboire, note, signalement,
// annulation) et fenêtre « Recommander », au même niveau.
// Numéro du livreur gardé pour l'appel (chiffres et « + » seulement).
const numeroAppel = (n) => String(n || '').replace(/[^\d+]/g, '');
// Zone « toucher / glisser pour fermer » autour de la poignée : même espacement qu'avant.
const ZONE_FERMER = { marginTop: -8, marginBottom: -8 };

export function DetailCommande({ commandes, t, fmtPrice, navigation, apresRecommande }) {
  const { setAllOrdersVisible, detailOrder, setDetailOrder, reorderVisible, setReorderVisible, reorderItems, setReorderItems, deliveryStatuses, tipLoading, merci, pourboiresEnvoyes, submitPostTip, submitRating, submitReport, annulation, annulerCommande, retraitAnnulable, annulerRetrait, messagesAnnulation, getOrderStatus, marketplaceStatuses, arrivee, signalerArrivee } = commandes;
  const [optionsEnLecture, setOptionsEnLecture] = React.useState(false);
  // Commande livrée ouverte : avis sur le store proposé après un court instant, au plus une fois tous les
  // 120 jours (services/avisStore.js), jamais pendant le paiement d'un pourboire ni après un merci.
  const stDetail = detailOrder ? (deliveryStatuses[detailOrder.id]?.status || detailOrder.deliveryStatus) : null;
  const livree = !!detailOrder && detailOrder.mode === 'delivery'
    && (stDetail === 'delivered' || stDetail === DELIVERY_STATUS.DELIVERED);
  React.useEffect(() => {
    signalerPaiement('pourboire', !!tipLoading);
    return () => signalerPaiement('pourboire', false);
  }, [tipLoading]);
  React.useEffect(() => {
    if (!livree || tipLoading || merci) return undefined;
    const id = setTimeout(() => { demanderAvisApresMoment({ moment: 'commandeLivree' }).catch(() => {}); }, 3000);
    return () => clearTimeout(id);
  }, [livree, tipLoading, merci]);
  // Feuille « Recommander » : toucher le haut ou la glisser vers le bas la ferme (même geste partout).
  const glisserRecommander = useGlisserPourFermer(() => setReorderVisible(false));
  // Page du détail : poignée en haut, la toucher ou glisser la page vers le bas la ferme (comme la flèche).
  const haut = usePoigneePage(() => setDetailOrder(null), 56);
  // Pied « Recommander » et feuille : au-dessus de la barre d'accueil / barre système Android.
  const insets = useSafeAreaInsets();
  return (
    <>
      {/* Order Detail Full Page Modal */}
      <Modal onRequestClose={() => setDetailOrder(null)} visible={!!detailOrder} animationType="none">
        <Animated.View style={[{ flex: 1 }, haut.glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <ZoneFermer glisser={haut.glisser} label={t('common.close')} style={haut.zoneStyle} />
          <View style={[profStyles.modalHeader, { paddingTop: haut.paddingTopEntete }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back', 'Retour')} onPress={() => setDetailOrder(null)} style={profStyles.modalBack}>
              <Ionicons name="arrow-back" size={20} color={THEME.ink} />
            </TouchableOpacity>
            <Text style={profStyles.modalTitle}>
              {t('profile.orderNumber')} #{detailOrder ? String(detailOrder.id).slice(-4) : ''}
            </Text>
            {detailOrder && (
              <View style={profStyles.modalHeaderPill}>
                <Text style={profStyles.modalHeaderPillTxt}>
                  {detailOrder.mode === 'collect' ? t('productsScreen.clickAndCollect') : t('cart.delivery')}
                </Text>
              </View>
            )}
          </View>
          {detailOrder && (
            <ScrollView style={{flex:1}} contentContainerStyle={{ paddingHorizontal:20, paddingTop:12, paddingBottom:20 }} showsVerticalScrollIndicator={false}>
              {/* Réponse attendue du client : article indisponible, livraison à reprogrammer. */}
              <EncartIndisponible key={`i${detailOrder.id}`} order={detailOrder} statuts={marketplaceStatuses} t={t} apresAction={commandes.loadOrders} />
              <EncartReprogrammation key={`r${detailOrder.id}`} order={detailOrder} statuts={marketplaceStatuses} t={t} apresAction={commandes.loadOrders} />
              {/* Infos commande */}
              <View style={[profStyles.modalCard, { marginBottom: 12 }]}>
                <View style={profStyles.detailInfoRow}>
                  <Ionicons name="calendar-outline" size={16} color={THEME.brand} />
                  <Text style={profStyles.detailInfoLabel}>{t('profile.orderedOn')}</Text>
                  <Text style={profStyles.detailInfoValue}>{fmtDate(detailOrder.date)}</Text>
                </View>
                {detailOrder.slot ? (
                  <View style={profStyles.detailInfoRow}>
                    <Ionicons name="time-outline" size={16} color={THEME.brand} />
                    <Text style={profStyles.detailInfoLabel}>{detailOrder.mode === 'collect' ? t('cart.collect') : t('cart.delivery')}</Text>
                    <Text style={profStyles.detailInfoValue}>
                      {detailOrder.deliveryDate ? cleanPickupDate(detailOrder.deliveryDate, t) + ', ' : ''}{detailOrder.slot}
                    </Text>
                  </View>
                ) : null}
                {detailOrder.mode === 'delivery' && detailOrder.address ? (
                  <View style={profStyles.detailInfoRow}>
                    <Ionicons name="home-outline" size={16} color={THEME.brand} />
                    <Text style={profStyles.detailInfoLabel}>{t('profile.address')}</Text>
                    <Text style={[profStyles.detailInfoValue, { flex:1 }]} numberOfLines={2}>{sansMotRepete(String(detailOrder.address))}</Text>
                  </View>
                ) : null}
                {detailOrder.mode === 'collect' ? (
                  <View style={profStyles.detailInfoRow}>
                    <Ionicons name="storefront-outline" size={16} color={THEME.brand} />
                    <Text style={profStyles.detailInfoLabel}>{t('profile.storePickup')}</Text>
                  </View>
                ) : null}
                {/* Carte de suivi LIVE (type Uber Eats) : le livreur bouge en
                    direct, ETA recalculé, bandeau de proximité. Affichée dès qu'on
                    a une position livreur ou l'adresse client. */}
                {detailOrder.mode === 'delivery' && deliveryStatuses[detailOrder.id]
                  && (deliveryStatuses[detailOrder.id].driver_lat != null
                      || deliveryStatuses[detailOrder.id].dropoff_lat != null) ? (
                  <View style={{ marginTop: 12 }}>
                    <LiveDeliveryMap status={deliveryStatuses[detailOrder.id]} t={t} />
                  </View>
                ) : null}
                {/* Driver info (from Livraison-app) */}
                {detailOrder.mode === 'delivery' && (detailOrder.driverName || deliveryStatuses[detailOrder.id]?.driver_name) ? (
                  <View style={profStyles.driverChip}>
                    <View style={profStyles.driverChipIcon}>
                      <Ionicons name="bicycle" size={18} color={MARCHE.ink} />
                    </View>
                    <View style={{ flex:1 }}>
                      <Text style={profStyles.driverChipName}>
                        {deliveryStatuses[detailOrder.id]?.driver_name || detailOrder.driverName}
                      </Text>
                      <Text style={profStyles.driverChipSub}>
                        {deliveryStatuses[detailOrder.id]?.estimated_arrival || detailOrder.estimatedArrival || t('orderStatus.onTheWay')}
                      </Text>
                    </View>
                    {numeroAppel(deliveryStatuses[detailOrder.id]?.driver_phone || detailOrder.driverPhone) ? (
                      <TouchableOpacity style={profStyles.driverChipCall} accessibilityRole="button"
                        onPress={() => { Linking.openURL('tel:' + numeroAppel(deliveryStatuses[detailOrder.id]?.driver_phone || detailOrder.driverPhone)).catch(() => {}); }}>
                        <Ionicons name="call" size={16} color={MARCHE.ink} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
                {/* Pourboire APRÈS livraison (type Uber Eats) */}
                {(() => {
                  const st = deliveryStatuses[detailOrder.id]?.status || detailOrder.deliveryStatus;
                  const delivered = st === 'delivered' || st === DELIVERY_STATUS.DELIVERED;
                  if (detailOrder.mode !== 'delivery' || !delivered) return null;
                  // Pourboire passé : plus de boutons, et son montant même si le statut n'est pas encore relu.
                  const envoye = Number(pourboiresEnvoyes?.[detailOrder.id] || 0);
                  const tipped = Math.max(envoye, Number(deliveryStatuses[detailOrder.id]?.tip_amount
                    || deliveryStatuses[detailOrder.id]?.data?.tip_amount || 0));
                  return (
                    <View style={{ marginTop: 12, backgroundColor: THEME.card, borderRadius: 10, borderWidth: 1, borderColor: THEME.border, padding: 16 }}>
                      <TexteEquilibre style={{ fontWeight: '700', fontSize: 15, color: THEME.ink, marginBottom: 8 }}>
                        {tipped > 0
                          ? t('cart.tipThanks', 'Merci pour votre pourboire !') + ' · ' + fmtPrice(tipped)
                          : t('cart.tipDriver', 'Remercier votre livreur')}
                      </TexteEquilibre>
                      {envoye > 0 ? null : (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {[1, 2, 3, 5].map(v => (
                            <TouchableOpacity key={v} activeOpacity={0.85} disabled={tipLoading}
                              onPress={() => submitPostTip(detailOrder.id, v)}
                              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: TAILLES.boutonPetit, borderRadius: RAYON.bouton,
                                borderWidth: 1, borderColor: THEME.borderInput, backgroundColor: THEME.card, opacity: tipLoading ? 0.5 : 1 }}>
                              <Text style={{ ...TYPO.boutonPetit, color: THEME.ink }} numberOfLines={1}>{fmtPrice(v)}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })()}
                {/* Notation du livreur + signalement (post-livraison, type Uber Eats) */}
                {(() => {
                  const st = deliveryStatuses[detailOrder.id]?.status || detailOrder.deliveryStatus;
                  const delivered = st === 'delivered' || st === DELIVERY_STATUS.DELIVERED;
                  if (detailOrder.mode !== 'delivery' || !delivered) return null;
                  const rated = Number(deliveryStatuses[detailOrder.id]?.data?.rating || 0);
                  const plainte = deliveryStatuses[detailOrder.id]?.plainte;
                  const plainteEnCours = !!plainte && plainte.status !== 'resolved' && plainte.status !== 'rejected';
                  return (
                    <View style={{ marginTop: 12, backgroundColor: THEME.card, borderRadius: 10, borderWidth: 1, borderColor: THEME.border, padding: 16 }}>
                      <Text style={{ fontWeight: '700', fontSize: 15, color: THEME.ink, marginBottom: 8 }}>
                        {rated > 0 ? t('rating.yourRating', 'Votre note') : t('rating.rateDriver', 'Noter votre livreur')}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {[1, 2, 3, 4, 5].map(v => (
                          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${v} / 5`} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} key={v} activeOpacity={0.8} disabled={rated > 0} onPress={() => submitRating(detailOrder.id, v)}>
                            <Ionicons name={v <= rated ? 'star' : 'star-outline'} size={28} color={v <= rated ? '#F5A623' : MARCHE.caseVide} />
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TouchableOpacity activeOpacity={0.8} onPress={() => submitReport(detailOrder.id)}
                        style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="alert-circle-outline" size={18} color={MARCHE.danger} />
                        <Text style={{ color: MARCHE.danger, fontWeight: '700', fontSize: 14 }}>{t('report.title', 'Signaler un problème')}</Text>
                      </TouchableOpacity>
                      {plainteEnCours ? (
                        <Text style={{ fontSize: 14, color: THEME.muted, marginTop: 6 }}>{t('report.sentTitle', 'Signalement envoyé')}</Text>
                      ) : null}
                    </View>
                  );
                })()}
                {/* Réponse au signalement (plainte traitée par le support) */}
                {(() => {
                  const plainte = deliveryStatuses[detailOrder.id]?.plainte;
                  if (!plainte || (plainte.status !== 'resolved' && plainte.status !== 'rejected')) return null;
                  const note = String(plainte.resolution_note || '').trim();
                  return (
                    <View style={{ marginTop: 12, backgroundColor: THEME.card, borderRadius: 10, borderWidth: 1, borderColor: THEME.border, padding: 16 }}>
                      <TexteEquilibre style={{ fontWeight: '700', fontSize: 15, color: THEME.ink, marginBottom: 8 }}>
                        {t('report.answerTitle')}
                      </TexteEquilibre>
                      <TexteEquilibre style={{ fontSize: 14, color: THEME.muted }}>{note || t('report.handled')}</TexteEquilibre>
                    </View>
                  );
                })()}
                {/* Code livreur : à communiquer au livreur pour valider la remise */}
                {(() => {
                  const code = deliveryStatuses[detailOrder.id]?.delivery_code || detailOrder.deliveryCode;
                  const st = deliveryStatuses[detailOrder.id]?.status || detailOrder.deliveryStatus;
                  if (detailOrder.mode !== 'delivery' || !code
                      || st === DELIVERY_STATUS.DELIVERED || st === DELIVERY_STATUS.CANCELLED) return null;
                  return (
                    <View style={{ marginTop: 12, marginBottom: 4, padding: 12, borderRadius: 12,
                      backgroundColor: MARCHE.reussiFond, borderWidth: 1, borderColor: MARCHE.reussiContour, alignItems: 'center' }}>
                      <Text style={{ fontSize: 12, color: MARCHE.terra, fontWeight: '600' }}>
                        {t('orderStatus.deliveryCode', 'Code à donner au livreur')}
                      </Text>
                      <Text style={{ fontSize: 26, letterSpacing: 6, fontWeight: '800', color: MARCHE.terra, marginTop: 4 }}>
                        {code}
                      </Text>
                    </View>
                  );
                })()}
                {/* Code de retrait : demandé par la boutique à la remise */}
                <CodeRetrait key={`c${detailOrder.id}`} order={detailOrder} statuts={marketplaceStatuses} t={t} />
                {/* Coûts */}
                <View style={profStyles.costBlock}>
                  {/* Livraison venue du serveur sans ses frais : le total seul, jamais « Gratuit ». */}
                  {detailOrder.mode === 'delivery' && detailOrder.depuisServeur && detailOrder.deliveryFee == null ? null : (<>
                  <View style={profStyles.costRow}>
                    <Text style={profStyles.costLabel}>{t('profile.subtotal')}</Text>
                    <Text style={profStyles.costValue}>{fmtPrice(detailOrder.subtotal != null ? detailOrder.subtotal : Math.max(0, (detailOrder.total||0) - (detailOrder.deliveryFee||0) - (detailOrder.tip||0)))}</Text>
                  </View>
                  <View style={profStyles.costRow}>
                    <Text style={profStyles.costLabel}>{detailOrder.mode === 'delivery' ? t('profile.deliveryFee') : t('profile.collectFee')}</Text>
                    <Text style={(detailOrder.deliveryFee||0) === 0 ? profStyles.costValueFree : profStyles.costValue}>
                      {(detailOrder.deliveryFee||0) === 0 ? t('cart.free') : fmtPrice(detailOrder.deliveryFee||0)}
                    </Text>
                  </View>
                  </>)}
                  {detailOrder.tip > 0 ? (
                    <View style={profStyles.costRow}>
                      <Text style={profStyles.costLabel}>{t('cart.tip', 'Pourboire livreur')}</Text>
                      <Text style={profStyles.costValue}>{fmtPrice(detailOrder.tip)}</Text>
                    </View>
                  ) : null}
                  <View style={profStyles.grandRow}>
                    <Text style={profStyles.grandLabel}>{t('cart.total')}</Text>
                    <Text style={profStyles.grandValue}>{fmtPrice(detailOrder.total||0)}</Text>
                  </View>
                </View>
              </View>

              {/* Statut actuel */}
              {(() => {
                const status = getOrderStatus(detailOrder);
                return (
                  <View style={profStyles.statusCard}>
                    <View style={[profStyles.statusCardIcon, { backgroundColor: status.color + '20' }]}>
                      <Ionicons name={status.icon} size={20} color={status.color} />
                    </View>
                    <View style={{flex:1}}>
                      <Text style={profStyles.statusCardLabel}>{t('profile.orderTracking')}</Text>
                      <Text style={[profStyles.statusCardValue, { color: status.color }]}>{status.label}</Text>
                    </View>
                  </View>
                );
              })()}

              {/* Drive : véhicule indiqué à la commande et bouton « Je suis arrivé ». */}
              {(() => {
                const d = lireDriveCommande(detailOrder);
                if (!d) return null;
                const peut = arriveePossible(detailOrder, marketplaceStatuses);
                const occupe = arrivee && arrivee[detailOrder.id] === 'busy';
                const ligne = [d.vehicule, d.plaque, d.place ? t('drive.placeN', { place: d.place }) : ''].filter(Boolean).join(' · ');
                return (
                  <View style={[profStyles.modalCard, { marginTop: 12 }]}>
                    <Text style={{ fontWeight: '700', fontSize: 15, color: THEME.ink }}>{t('drive.titre')}</Text>
                    {ligne ? <TexteEquilibre style={{ fontSize: 14, color: THEME.muted, marginTop: 6 }}>{ligne}</TexteEquilibre> : null}
                    {d.arrive_le ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
                        <Ionicons name="checkmark-circle" size={18} color={THEME.ink} />
                        <TexteEquilibre style={{ fontSize: 14, fontWeight: '600', color: THEME.ink, marginLeft: 8, flex: 1 }}>{t('drive.boutiquePrevenue')}</TexteEquilibre>
                      </View>
                    ) : peut ? (
                      <TouchableOpacity activeOpacity={0.85} disabled={occupe} onPress={() => signalerArrivee(detailOrder)}
                        style={{ marginTop: 12, height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.noir, alignItems: 'center', justifyContent: 'center', opacity: occupe ? 0.6 : 1 }}
                        accessibilityRole="button" accessibilityLabel={t('drive.arriveBouton')}>
                        {occupe ? <ActivityIndicator color={MARCHE.blanc} /> : (
                          <Text style={{ color: MARCHE.blanc, ...TYPO.bouton }} numberOfLines={1}>{t('drive.arriveBouton')}</Text>
                        )}
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })()}

              {/* Annuler la commande : livraison encore en attente, ou retrait pas
                  encore préparé ; le serveur a le dernier mot (messages neutres). */}
              {(() => {
                const etat = annulation[detailOrder.id];
                const retrait = detailOrder.mode === 'collect';
                const bouton = etat !== 'done' && etat !== 'tooLate'
                  && (retrait ? retraitAnnulable(detailOrder) : annulationPossible(detailOrder, deliveryStatuses[detailOrder.id]));
                const msg = retrait ? (etat && etat !== 'busy' ? messagesAnnulation[detailOrder.id] : '')
                  : etat === 'done' ? t('cancel.done', 'Commande annulée, remboursement en cours.')
                  : etat === 'tooLate' ? t('cancel.tooLate', 'Votre commande est déjà en préparation, elle ne peut plus être annulée.')
                  : etat === 'failed' ? t('cancel.failed', "L'annulation n'a pas abouti. Réessayez dans un instant.")
                  : '';
                if (!bouton && !msg) return null;
                return (
                  <View style={profStyles.cancelWrap}>
                    {msg ? <TexteEquilibre style={profStyles.cancelMsg}>{msg}</TexteEquilibre> : null}
                    {bouton ? (
                      <TouchableOpacity activeOpacity={0.85} disabled={etat === 'busy'}
                        onPress={() => (retrait ? annulerRetrait(detailOrder) : annulerCommande(detailOrder.id))} style={profStyles.cancelBtn}
                        accessibilityRole="button" accessibilityLabel={t('cancel.button', 'Annuler la commande')}>
                        {etat === 'busy' ? <ActivityIndicator color={THEME.danger} /> : (
                          <Text style={profStyles.cancelBtnTxt}>{t('cancel.button', 'Annuler la commande')}</Text>
                        )}
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })()}

              {/* Produits par shop */}
              <View style={[profStyles.sectionHeadRow, { marginTop: 8 }]}>
                <Text style={profStyles.sectionTitle}>{t('profile.productDetails')}</Text>
              </View>
              {(() => {
                const byShop = {};
                (detailOrder.items||[]).forEach(it => {
                  const s = it.shop || '__other__';
                  if (!byShop[s]) byShop[s] = [];
                  byShop[s].push(it);
                });
                return Object.entries(byShop).map(([shop, items]) => (
                  <View key={shop} style={profStyles.shopBlock}>
                    <View style={profStyles.shopBlockHead}>
                      <View style={profStyles.shopBlockIcon}>
                        <Ionicons name="storefront-outline" size={17} color={THEME.brand} />
                      </View>
                      <Text style={profStyles.shopBlockName}>{shop === '__other__' ? t('cart.otherShop') : shop}</Text>
                    </View>
                    {items.map((it, idx) => (
                      <View key={idx} style={[profStyles.detailItemRow, idx > 0 && profStyles.detailItemDivider]}>
                        <ProductThumb name={it.name||it.title} size={36} />
                        <View style={profStyles.detailItemBody}>
                          <Text style={profStyles.detailItemName} numberOfLines={1}>{it.name||it.title}</Text>
                          <Text style={profStyles.detailItemMeta}>{t('cart.qty')}: {it.qty||1} × {fmtPrice((it.price||0))}</Text>
                        </View>
                        <Text style={profStyles.detailItemPrice}>
                          {fmtPrice((it.price||0)*(it.qty||1))}
                        </Text>
                      </View>
                    ))}
                  </View>
                ));
              })()}

            </ScrollView>
          )}

          {/* Bouton recommander fixe en bas */}
          {detailOrder && (
            <View style={[profStyles.detailFooter, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  const items = (detailOrder.items||[]).map((it, i) => ({
                    id: i,
                    name: it.name || it.title,
                    detail: it.detail || '',
                    unitPrice: it.unitPrice || '',
                    qty: it.qty || 1,
                    price: it.price || 0,
                    shop: it.shop || '',
                    // Vraie fiche gardée par l'historique (articles du panier commandés).
                    ...champsCommande(it),
                    selected: true,
                  }));
                  setReorderItems(items);
                  setReorderVisible(true);
                  // Option absente (commande revenue du serveur) : relue sur la fiche.
                  const aLire = sansOptionConnue(items);
                  if (aLire.length) {
                    setOptionsEnLecture(true);
                    Promise.all(aLire.map(async it => [String(it.productId), await getProductOptions(it.productId, it.companyId).catch(() => null)]))
                      .then(lus => setReorderItems(prev => avecOptions(prev, Object.fromEntries(lus))))
                      .finally(() => setOptionsEnLecture(false));
                  }
                }}
                style={profStyles.primaryBtn}
              >
                <Ionicons name="cart-outline" size={18} color={MARCHE.ink} />
                <Text style={profStyles.primaryBtnTxt} numberOfLines={1}>{t('profile.reorder', 'Recommander')}</Text>
              </TouchableOpacity>
            </View>
          )}

        </SafeAreaView>
        <Toast visible={!!merci && merci.visible} message={merci ? merci.texte : ''} />
        </Animated.View>
      </Modal>

      {/* Modal sélection recommander — AU MÊME NIVEAU */}
      <Modal onRequestClose={() => setReorderVisible(false)} visible={reorderVisible} animationType="slide" transparent={true}>
        <View style={profStyles.sheetBackdrop}>
          <Animated.View style={[profStyles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }, glisserRecommander.style]}>
            <ZoneFermer glisser={glisserRecommander} label={t('profile.close', 'Fermer')} poigneeStyle={profStyles.sheetGrabber} style={ZONE_FERMER} />
            <View style={profStyles.sheetHeader}>
              <Text style={profStyles.sheetTitle}>{t('profile.reorder', 'Recommander')}</Text>
              <View style={{flexDirection:'row', alignItems:'center'}}>
                <TouchableOpacity onPress={() => {
                  const allSelected = reorderItems.every(it => it.selected);
                  setReorderItems(prev => prev.map(it => ({...it, selected: !allSelected})));
                }} style={profStyles.selectAllPill}>
                  <Text style={profStyles.selectAllTxt}>{reorderItems.every(it => it.selected) ? t('listScreen.deselectAll') : t('listScreen.selectAll')}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close', 'Fermer')} onPress={() => setReorderVisible(false)} style={profStyles.closeBtn}>
                  <Ionicons name="close" size={18} color={THEME.muted} />
                </TouchableOpacity>
              </View>
            </View>

            <FlatList
              data={reorderItems}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{paddingHorizontal:20, paddingTop:4, paddingBottom:12}}
              showsVerticalScrollIndicator={false}
              renderItem={({item}) => (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setReorderItems(prev => prev.map(it => it.id === item.id ? {...it, selected: !it.selected} : it))}
                  style={[profStyles.reorderRow, item.selected && profStyles.reorderRowOn]}
                >
                  <Square value={item.selected} onPress={() => setReorderItems(prev => prev.map(it => it.id === item.id ? {...it, selected: !it.selected} : it))} />
                  <View style={{width:10}} />
                  <ProductThumb name={item.name} size={40} />
                  <View style={profStyles.reorderBody}>
                    <Text style={profStyles.reorderName}>{item.name}</Text>
                    {item.shop ? <Text style={profStyles.reorderShop}>{item.shop}</Text> : null}
                    {item.options ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }} accessibilityLabel={t('stock.chooseOption', 'Choisissez une option')}>
                        {item.options.map(o => {
                          const choisie = !!item.variant && cleVariante(item.variant) === cleVariante(o);
                          const epuisee = optionEpuisee(o);
                          return (
                            <TouchableOpacity key={cleVariante(o)} disabled={epuisee}
                              onPress={() => setReorderItems(prev => choisirOption(prev, item.id, o))}
                              style={[profStyles.selectAllPill, { marginRight: 0 }, choisie && { borderColor: MARCHE.vert }, epuisee && { opacity: 0.4 }]}
                              accessibilityRole="button" accessibilityState={{ selected: choisie, disabled: epuisee }}>
                              <Text style={profStyles.selectAllTxt}>{o.title}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                  <View style={profStyles.reorderSide}>
                    <Text style={profStyles.reorderQty}>x{item.qty||1}</Text>
                    <Text style={profStyles.reorderPrice}>{fmtPrice((item.price||0)*(item.qty||1))}</Text>
                  </View>
                </TouchableOpacity>
              )}
            />

            <View style={profStyles.reorderTotalRow}>
              <Text style={profStyles.reorderTotalLabel}>{t('cart.total')}</Text>
              <Text style={profStyles.reorderTotalValue}>{fmtPrice(reorderItems.filter(it => it.selected).reduce((s, it) => s + (Number(it.price||0) * Number(it.qty||1)), 0))}</Text>
            </View>
            <View style={profStyles.sheetFooter}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={async () => {
                  const selected = reorderItems.filter(it => it.selected).map(it => ({
                    name: it.name, detail: it.detail, unitPrice: it.unitPrice,
                    qty: it.qty, price: it.price, shop: it.shop,
                    ...champsCommande(it),
                  }));
                  if (!selected.length) return;
                  const sansOption = optionsManquantes(reorderItems);
                  if (sansOption.length) { Alert.alert(t('stock.chooseOption', 'Choisissez une option'), sansOption.join('\n')); return; }
                  // Panier existant GARDÉ : les articles recommandés s'y ajoutent.
                  await modifierPanier((existant) => ajouterAuPanier(existant, selected), { secours: [] });
                  noterEtape('article_panier');
                  DeviceEventEmitter.emit('CART_UPDATED');
                  // Close everything at once and navigate
                  setReorderVisible(false);
                  setDetailOrder(null);
                  setAllOrdersVisible(false);
                  allerA(navigation, 'cart');
                  if (typeof apresRecommande === 'function') apresRecommande();
                }}
                disabled={optionsEnLecture || !reorderItems.some(it => it.selected)}
                style={[profStyles.primaryBtn, !reorderItems.some(it => it.selected) && profStyles.primaryBtnDisabled]}
              >
                <Ionicons name="cart-outline" size={18} color={MARCHE.ink} />
                <Text style={profStyles.primaryBtnTxt} numberOfLines={1}>{t('cart.addToCart', 'Ajouter au panier')} ({reorderItems.filter(it => it.selected).reduce((s, it) => s + (it.qty||1), 0)})</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setReorderVisible(false)} style={[profStyles.cancelBtn, { marginTop: 12 }]}>
                <Text style={profStyles.cancelBtnTxt} numberOfLines={1}>{t('profile.cancel')}</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}
