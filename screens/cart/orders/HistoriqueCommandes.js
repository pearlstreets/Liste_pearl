import React from "react";
import Modal from '../../../components/DeuxEcrans';
import { View, Text, TouchableOpacity, ScrollView, RefreshControl, Animated } from "react-native";
import { ZoneFermer } from "../../../components/ui/GlisserPourFermer";
import { usePoigneePage } from "./PoigneePage";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "../../../components/ui/IoniconsSens";
import { THEME } from "../../../components/commun/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { profStyles } from "../../profile/profStyles";
import { fmtDate, MAX_HISTORIQUE } from "./useCommandes";
import { MARCHE } from '../../../components/ui/marche';
import { SqueletteCommandes } from '../../../components/ui/squelettes/Panier';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

// L'appareil garde au plus MAX_HISTORIQUE commandes : liste pleine, on le dit
// (les plus anciennes restent sur le compte).
export function historiquePlein(orders, max = MAX_HISTORIQUE) {
  return Array.isArray(orders) && orders.length >= max;
}

export function MentionAnciennes({ orders, t }) {
  if (!historiquePlein(orders)) return null;
  return (
    <Text style={[profStyles.orderDate, { textAlign: 'center', marginTop: 12 }]}>
      {t('profile.olderOrdersOnAccount', { count: MAX_HISTORIQUE })}
    </Text>
  );
}

// Carte d'une commande (numéro, statut, boutiques, date, mode, total).
export function CarteCommande({ order, status, t, fmtPrice, onPress }) {
  return (
                <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={profStyles.orderCard}>
                  <View style={profStyles.orderRow}>
                    <View style={profStyles.orderIcon}>
                      <Ionicons name={status.icon} size={20} color={THEME.brand} />
                    </View>
                    <View style={profStyles.orderBody}>
                      <Text style={profStyles.orderTitle} numberOfLines={1}>{t('profile.orderNumber')} #{String(order.id).slice(-4)}</Text>
                      <View style={profStyles.orderStatusRow}>
                        <View style={[profStyles.orderDot, { backgroundColor: status.color }]} />
                        <Text style={[profStyles.orderStatusTxt, { color: status.color }]}>{status.label}</Text>
                      </View>
                      {(order.shops && order.shops.length > 0) ? (
                        <Text style={profStyles.orderShops} numberOfLines={1}>{order.shops.join(', ')}</Text>
                      ) : null}
                      <Text style={profStyles.orderDate}>{fmtDate(order.date)}</Text>
                    </View>
                    <View style={profStyles.orderSide}>
                      <View style={profStyles.modePill}>
                        <Text style={profStyles.modePillTxt}>
                          {order.mode === 'collect' ? t('productsScreen.clickAndCollect') : t('cart.delivery')}
                        </Text>
                      </View>
                      <Text style={profStyles.orderPrice}>{fmtPrice(order.total||0)}</Text>
                      <Ionicons name="chevron-forward" size={16} color={THEME.faint} style={{marginTop:4}} />
                    </View>
                  </View>
                </TouchableOpacity>
  );
}

// « Mes commandes » de l'onglet Panier : tout l'historique, dans l'écran
// (pas de fenêtre), le détail s'ouvre au toucher.
export function ListeCommandes({ commandes, t, fmtPrice }) {
  const { orders, setDetailOrder, getOrderStatus, loadOrders, commandesChargees, lectureEchouee } = commandes;
  // Tirer pour rafraîchir (geste seul, aucun élément visuel ajouté).
  const [refreshing, setRefreshing] = React.useState(false);
  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try { if (typeof loadOrders === 'function') await loadOrders(); } catch (e) {}
    setRefreshing(false);
  }, [loadOrders]);
  // Première lecture pas finie et rien à montrer : squelette des cartes, pas
  // « Aucune commande ».
  if (!commandesChargees && orders.length === 0) return <SqueletteCommandes />;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal:20, paddingTop:12, paddingBottom:32, flexGrow:1, justifyContent: orders.length === 0 ? 'center' : 'flex-start' }} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {orders.length === 0 ? (
        <View style={{ alignItems: 'center', paddingHorizontal: 24 }}>
          <TexteEquilibre style={profStyles.emptyTitle}>{t(lectureEchouee ? 'cart.echecReseau' : 'profile.noOrders')}</TexteEquilibre>
        </View>
      ) : orders.map((order) => (
        <CarteCommande key={order.id} order={order} status={getOrderStatus(order)} t={t} fmtPrice={fmtPrice} onPress={() => setDetailOrder(order)} />
      ))}
      <MentionAnciennes orders={orders} t={t} />
    </ScrollView>
  );
}

// Bloc « Historique des commandes » du Profil : trois dernières commandes.
export function ApercuCommandes({ commandes, t, fmtPrice }) {
  const { orders, setAllOrdersVisible, setDetailOrder, getOrderStatus } = commandes;
  return (
        <View style={profStyles.section}>
          <View style={profStyles.sectionHeadRow}>
            <Text style={profStyles.sectionTitle}>{t('profile.orderHistory')}</Text>
            {orders.length > 0 ? <Text style={profStyles.sectionCount}>{orders.length}</Text> : null}
          </View>

          {orders.length === 0 ? (
            <View style={profStyles.empty}>
              <TexteEquilibre style={profStyles.emptyTitle}>{t('profile.noOrders')}</TexteEquilibre>
            </View>
          ) : (
            <>
              {orders.slice(0,3).map((order) => {
                const status = getOrderStatus(order);
                return (
                <TouchableOpacity key={order.id} activeOpacity={0.8} onPress={() => setDetailOrder(order)} style={profStyles.orderCard}>
                  <View style={profStyles.orderRow}>
                    <View style={profStyles.orderIcon}>
                      <Ionicons name={status.icon} size={20} color={THEME.brand} />
                    </View>
                    <View style={profStyles.orderBody}>
                      <Text style={profStyles.orderTitle} numberOfLines={1}>{t('profile.orderNumber')} #{String(order.id).slice(-4)}</Text>
                      <View style={profStyles.orderStatusRow}>
                        <View style={[profStyles.orderDot, { backgroundColor: status.color }]} />
                        <Text style={[profStyles.orderStatusTxt, { color: status.color }]}>{status.label}</Text>
                      </View>
                      {(order.shops && order.shops.length > 0) ? (
                        <Text style={profStyles.orderShops} numberOfLines={1}>{order.shops.join(', ')}</Text>
                      ) : null}
                      <Text style={profStyles.orderDate}>{fmtDate(order.date)}</Text>
                    </View>
                    <View style={profStyles.orderSide}>
                      <View style={profStyles.modePill}>
                        <Text style={profStyles.modePillTxt}>
                          {order.mode === 'collect' ? t('productsScreen.clickAndCollect') : t('cart.delivery')}
                        </Text>
                      </View>
                      <Text style={profStyles.orderPrice}>{fmtPrice(order.total||0)}</Text>
                      <Ionicons name="chevron-forward" size={16} color={THEME.faint} style={{marginTop:4}} />
                    </View>
                  </View>
                </TouchableOpacity>
                );
              })}
              {orders.length > 0 && (
                <TouchableOpacity activeOpacity={0.85} onPress={() => setAllOrdersVisible(true)} style={profStyles.primaryBtn}>
                  <Ionicons name="time-outline" size={18} color={MARCHE.ink} />
                  <Text style={profStyles.primaryBtnTxt} numberOfLines={1}>{t('profile.openAllHistory')} ({orders.length})</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
  );
}

// Fenêtre « Toutes les commandes ».
export function ToutesLesCommandes({ commandes, t, fmtPrice }) {
  const { orders, allOrdersVisible, setAllOrdersVisible, setDetailOrder, getOrderStatus } = commandes;
  // Poignée en haut : la toucher ou glisser la page vers le bas la ferme (comme la flèche).
  const haut = usePoigneePage(() => setAllOrdersVisible(false), 56);
  const insets = useSafeAreaInsets();
  return (
      <Modal onRequestClose={() => setAllOrdersVisible(false)} visible={allOrdersVisible} animationType="none">
        <Animated.View style={[{ flex: 1 }, haut.glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <ZoneFermer glisser={haut.glisser} label={t('common.close')} style={haut.zoneStyle} />
          <View style={[profStyles.modalHeader, { paddingTop: haut.paddingTopEntete }]}>
            <TouchableOpacity onPress={() => setAllOrdersVisible(false)} style={profStyles.modalBack}>
              <Ionicons name="arrow-back" size={20} color={THEME.ink} />
            </TouchableOpacity>
            <Text style={profStyles.modalTitle}>{t('profile.allOrders')}</Text>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal:20, paddingTop:12, paddingBottom:32 + insets.bottom }} showsVerticalScrollIndicator={false}>
            {orders.map((order) => {
              const status = getOrderStatus(order);
              return (
              <TouchableOpacity key={order.id} activeOpacity={0.8} onPress={() => { setAllOrdersVisible(false); setTimeout(() => setDetailOrder(order), 300); }}
                style={profStyles.orderCard}>
                <View style={profStyles.orderRow}>
                  <View style={profStyles.orderIcon}>
                    <Ionicons name={status.icon} size={20} color={THEME.brand} />
                  </View>
                  <View style={profStyles.orderBody}>
                    <Text style={profStyles.orderTitle} numberOfLines={1}>{t('profile.orderNumber')} #{String(order.id).slice(-4)}</Text>
                    <View style={profStyles.orderStatusRow}>
                      <View style={[profStyles.orderDot, { backgroundColor: status.color }]} />
                      <Text style={[profStyles.orderStatusTxt, { color: status.color }]}>{status.label}</Text>
                    </View>
                    {(order.shops && order.shops.length > 0) ? (
                      <Text style={profStyles.orderShops} numberOfLines={1}>{order.shops.join(', ')}</Text>
                    ) : null}
                    <Text style={profStyles.orderDate}>{fmtDate(order.date)}</Text>
                  </View>
                  <View style={profStyles.orderSide}>
                    <View style={profStyles.modePill}>
                      <Text style={profStyles.modePillTxt}>
                        {order.mode === 'collect' ? t('productsScreen.clickAndCollect') : t('cart.delivery')}
                      </Text>
                    </View>
                    <Text style={profStyles.orderPrice}>{fmtPrice(order.total||0)}</Text>
                    <Ionicons name="chevron-forward" size={16} color={THEME.faint} style={{marginTop:4}} />
                  </View>
                </View>
              </TouchableOpacity>
              );
            })}
            <MentionAnciennes orders={orders} t={t} />
          </ScrollView>
        </SafeAreaView>
        </Animated.View>
      </Modal>
  );
}
