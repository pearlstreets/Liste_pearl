// Pages plein écran ouvertes en fenêtre (suivi, commandes, détail, favoris, rayons, chat) :
// même geste que les feuilles du bas (demande du user du 12/12/2026). Une poignée en haut de
// la page ; la toucher ou glisser la page vers le bas depuis cette zone la ferme. L'en-tête
// (flèche, croix, titre) et le défilement ne changent pas : seule la zone de la poignée capte
// le geste.
//
// Usage :
//   const haut = usePoigneePage(onClose, 56);           // 56 = marge que l'en-tête réservait en haut
//   <Animated.View style={[{ flex: 1 }, haut.glisser.style]}>
//     <ZoneFermer glisser={haut.glisser} label={…} style={haut.zoneStyle} />
//     <View style={[s.entete, { paddingTop: haut.paddingTopEntete }]}>…</View>
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { calculerPoigneePage } from './poigneePageCalcul';

/**
 * @param onClose  fermeture (même fonction que la flèche / la croix)
 * @param margeEntete  marge haute que l'en-tête avait (la place est reprise par la poignée)
 * @param sousZoneSure  true si la page applique déjà la zone sûre du haut (SafeAreaView edges top)
 */
export function usePoigneePage(onClose, margeEntete, sousZoneSure = false) {
  const glisser = useGlisserPourFermer(onClose);
  const insets = useSafeAreaInsets();
  const c = calculerPoigneePage(insets && insets.top, margeEntete, sousZoneSure);
  return { glisser, zoneStyle: c.zoneStyle, paddingTopEntete: c.paddingTopEntete };
}
