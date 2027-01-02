// Carte « Me prévenir » des listes partagées : même carte que celle d'une commande payée (screens/cart/OrderTracker.js),
// posée dans la page après une invitation envoyée ou un partage accepté. La fenêtre du téléphone ne s'ouvre qu'au
// toucher du bouton ; déjà répondu ou déjà proposée ici : jamais remontrée (services/pushDirect.js).
import React from 'react';
import { Animated, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { THEME } from '../../components/commun/theme';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { demanderPermission, enregistrerAppareil, proposerPermissionListe } from '../../services/pushDirect';

function Carte({ t, style, onFini }) {
  // Chargés à l'affichage seulement : la carte n'apparaît qu'une fois par téléphone.
  const { useMouvementReduit, SORTIE } = require('../../components/ui/anim');
  const { cartStyles } = require('../cart/cartStyles');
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
    <Animated.View style={[cartStyles.prevenirCarte, style, { opacity: entree, transform: [{ translateY: entree.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
      <TexteEquilibre style={cartStyles.prevenirTxt}>{t('listScreen.prevenirQuestion', 'Voulez-vous être prévenu quand une liste partagée change ?')}</TexteEquilibre>
      <TouchableOpacity onPress={prevenir} activeOpacity={0.85} style={cartStyles.prevenirBtn} accessibilityRole="button" accessibilityLabel={t('commande.mePrevenir', 'Me prévenir')}>
        <Ionicons name="notifications-outline" size={18} color={THEME.ink} />
        <Text style={cartStyles.prevenirBtnTxt}>{t('commande.mePrevenir', 'Me prévenir')}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

/**
 * `moment` : 0 tant que rien ne s'est passé, puis augmenté à chaque invitation envoyée ou partage accepté.
 * `actif` : false quand l'écran est quitté ou la session fermée, la carte s'en va.
 */
export default function CartePrevenirListe({ t, moment, style, actif = true }) {
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    if (!moment) return undefined;
    let vivant = true;
    proposerPermissionListe().then((oui) => { if (vivant && oui) setVisible(true); });
    return () => { vivant = false; };
  }, [moment]);
  React.useEffect(() => { if (!actif) setVisible(false); }, [actif]);
  return visible && actif ? <Carte t={t} style={style} onFini={() => setVisible(false)} /> : null;
}
