// Barre flottante « Voir le panier · N · total » pendant qu'on parcourt les
// produits (boutique, Rayons, Comparer). Relit le panier enregistré (KEY_CART)
// à chaque changement ; quand le nombre d'articles augmente, elle annonce
// l'ajout quelques instants (« Ajouté · Voir le panier »). onPress fourni par
// l'appelant.
// bas : marge au-dessus du bas de l'écran. avecInset : ajoute la marge système
// du bas (écran plein, fenêtre) ; false dans un onglet (la barre d'onglets la
// porte déjà, jamais de marge en double). masque : rien d'affiché, l'état est
// gardé (l'annonce d'un ajout fait juste avant reste visible ensuite).
import React from 'react';
import { Text, TouchableOpacity, View, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCurrency } from '../../../components/commun/devise';
import { KEY_CART } from '../../../lib/constants';
import { resumePanier } from '../../shop/logiqueAcheter';
import { ps } from './styles';

const DUREE_ANNONCE_MS = 1800;

export default function BoutonPanierFlottant({ onPress, bas = 16, avecInset = true, masque = false }) {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  // Zone sûre du bas lue en direct (barre d'accueil iPhone, barre à 3 boutons ou gestes Android).
  const insets = useSafeAreaInsets();
  const [panier, setPanier] = React.useState({ nb: 0, total: 0 });
  const [ajoute, setAjoute] = React.useState(false);
  const precedent = React.useRef(null); // nombre d'articles à la lecture d'avant (null = jamais lu)
  const monte = React.useRef(true);
  const minuterie = React.useRef(null);
  const relire = React.useCallback(async () => {
    let raw = null;
    try {
      raw = await AsyncStorage.getItem(KEY_CART);
    } catch (_) {
      return;
    }
    if (!monte.current) return;
    const r = resumePanier(raw);
    if (precedent.current !== null && r.nb > precedent.current) {
      setAjoute(true);
      if (minuterie.current) clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => {
        minuterie.current = null;
        if (monte.current) setAjoute(false);
      }, DUREE_ANNONCE_MS);
    }
    precedent.current = r.nb;
    setPanier(r);
  }, []);
  React.useEffect(() => {
    monte.current = true;
    relire();
    const a = DeviceEventEmitter.addListener('CART_UPDATED', relire);
    const b = DeviceEventEmitter.addListener('CART_COUNT_CHANGED', relire);
    return () => {
      monte.current = false;
      a.remove();
      b.remove();
      if (minuterie.current) clearTimeout(minuterie.current);
      minuterie.current = null;
    };
  }, [relire]);
  if (!panier.nb || masque) return null;
  const libelle = ajoute ? `${t('cart.added')} · ${t('cart.viewCart')}` : t('cart.viewCart');
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[ps.flottant, { bottom: bas + (avecInset ? insets.bottom : 0) }]}
      accessibilityRole="button" accessibilityLabel={`${ajoute ? t('cart.added') + ', ' : ''}${t('commande.voirPanierTotal', { total: fmtPrice(panier.total) })}`}>
      <View style={ps.flottantNb}><Text style={ps.flottantNbTxt}>{panier.nb}</Text></View>
      {ajoute ? <Ionicons name="checkmark-circle" size={18} color={MARCHE.blanc} style={{ marginLeft: 10 }} /> : null}
      <Text style={[ps.flottantTxt, ajoute && { marginLeft: 6 }]} numberOfLines={1}>{libelle}</Text>
      <Ionicons name="cart" size={18} color={MARCHE.blanc} style={{ marginRight: 8 }} />
      <Text style={ps.flottantTotal}>{fmtPrice(panier.total)}</Text>
    </TouchableOpacity>
  );
}
