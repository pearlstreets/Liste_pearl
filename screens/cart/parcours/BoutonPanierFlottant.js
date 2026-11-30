// Bouton flottant « Voir le panier · total » pendant qu'on parcourt les
// produits d'une boutique. Relit le panier enregistré à chaque ajout.
import React from 'react';
import { Text, TouchableOpacity, View, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { INSET_BAS } from '../../../components/commun/theme';
import { useCurrency } from '../../../components/commun/devise';
import { KEY_CART } from '../../../lib/constants';
import { ps } from './styles';

export default function BoutonPanierFlottant({ onPress, bas = 16 }) {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  const [panier, setPanier] = React.useState({ nb: 0, total: 0 });
  const relire = React.useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY_CART);
      const arr = raw ? JSON.parse(raw) || [] : [];
      const lignes = Array.isArray(arr) ? arr.filter(Boolean) : [];
      setPanier({
        nb: lignes.reduce((s, it) => s + Number(it.qty || 1), 0),
        total: lignes.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0),
      });
    } catch (_) {}
  }, []);
  React.useEffect(() => {
    relire();
    const a = DeviceEventEmitter.addListener('CART_UPDATED', relire);
    const b = DeviceEventEmitter.addListener('CART_COUNT_CHANGED', relire);
    return () => { a.remove(); b.remove(); };
  }, [relire]);
  if (!panier.nb) return null;
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[ps.flottant, { bottom: bas + INSET_BAS }]}
      accessibilityRole="button" accessibilityLabel={t('commande.voirPanierTotal', { total: fmtPrice(panier.total) })}>
      <View style={ps.flottantNb}><Text style={ps.flottantNbTxt}>{panier.nb}</Text></View>
      <Text style={ps.flottantTxt} numberOfLines={1}>{t('cart.viewCart')}</Text>
      <Ionicons name="cart" size={18} color={MARCHE.blanc} style={{ marginRight: 8 }} />
      <Text style={ps.flottantTotal}>{fmtPrice(panier.total)}</Text>
    </TouchableOpacity>
  );
}
