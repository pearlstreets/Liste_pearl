// Ligne de Ma Liste glissable : vers la droite = cocher (acheté / à acheter),
// vers la gauche = supprimer (l'écran propose ensuite d'annuler).
// Compatible avec le glisser-déposer de react-native-reorderable-list : le glissement
// horizontal ne démarre qu'après un vrai déplacement latéral, l'appui long reste à la liste.
import React from 'react';
import { View, Text } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { MARCHE, TAILLES, RAYON, TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { creerStyles } from '../../components/ui/apparence';
import { leger, selection } from '../../lib/natif/haptique';

export default function LigneGlissable({
  enabled = true,
  barre,
  onCocher,
  onSupprimer,
  libelleCocher,
  libelleDecocher,
  libelleSupprimer,
  children,
}) {
  const ref = React.useRef(null);
  if (!enabled) return children;
  const gauche = () => (
    <View style={[styles.action, styles.actionGauche]}>
      <Ionicons
        name={barre ? 'arrow-undo-outline' : 'checkmark'}
        size={20}
        color={MARCHE.surAccent}
      />
      <Text style={[styles.actionTxt, { color: MARCHE.surAccent }]} numberOfLines={1}>
        {barre ? libelleDecocher : libelleCocher}
      </Text>
    </View>
  );
  const droite = () => (
    <View style={[styles.action, styles.actionDroite]}>
      <Ionicons name="trash-outline" size={20} color="#fff" />
      <Text style={[styles.actionTxt, { color: '#fff' }]} numberOfLines={1}>
        {libelleSupprimer}
      </Text>
    </View>
  );
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      // Toute la largeur : sans cela, le nom de l'article peut se réduire à 0 (web, certains Android).
      containerStyle={styles.conteneur}
      childrenContainerStyle={styles.conteneur}
      leftThreshold={72}
      rightThreshold={72}
      overshootLeft={false}
      overshootRight={false}
      dragOffsetFromLeftEdge={24}
      dragOffsetFromRightEdge={24}
      renderLeftActions={onCocher ? gauche : undefined}
      renderRightActions={onSupprimer ? droite : undefined}
      onSwipeableOpen={(direction) => {
        if (ref.current) ref.current.close();
        // 'right' : la ligne est partie vers la droite (actions de gauche montrées).
        if (direction === 'right') {
          if (onCocher) {
            // Coche : tapotement léger ; décoche : retour de sélection.
            if (barre) selection();
            else leger();
            onCocher();
          }
        }
        else onSupprimer && onSupprimer();
      }}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

const styles = creerStyles(() => ({
  conteneur: { width: '100%', alignSelf: 'stretch' },
  action: {
    width: 104,
    marginTop: 12,
    borderRadius: RAYON.carte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionGauche: { backgroundColor: MARCHE.accent, marginLeft: TAILLES.marge },
  actionDroite: { backgroundColor: THEME.danger, marginRight: TAILLES.marge },
  actionTxt: { ...TYPO.boutonPetit, fontSize: 12, marginTop: 4 },
}));
