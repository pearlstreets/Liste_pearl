// Ligne de Ma Liste glissable : vers la droite = cocher (acheté / à acheter),
// vers la gauche = poubelle rouge qui reste ouverte (un appui supprime), et un
// glisser jusqu'au bout supprime directement (l'écran propose ensuite d'annuler).
// Compatible avec le glisser-déposer de react-native-reorderable-list : le glissement
// horizontal ne démarre qu'après un vrai déplacement latéral, l'appui long reste à la liste.
import React from 'react';
import { View, Text, Pressable, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, runOnJS } from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { MARCHE, TAILLES, RAYON, TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { creerStyles } from '../../components/ui/apparence';
import { leger, selection } from '../../lib/natif/haptique';

const LARGEUR_ACTION = 104;
// Déplacement affiché au-delà duquel lâcher la ligne la supprime sans passer
// par la poubelle ouverte : bien plus loin que la poubelle, ~40 % de la ligne.
const seuilGlisserComplet = (largeur) => Math.max(largeur * 0.4, LARGEUR_ACTION + TAILLES.marge + 50);

// Fond rouge derrière la ligne : il s'étire avec le doigt, la poubelle suit le bord.
function ActionSupprimer({ translation, seuil, libelle, onAppui, onPlein }) {
  useAnimatedReaction(
    () => translation.value <= -seuil,
    (plein, avant) => {
      if (avant !== null && plein !== avant) runOnJS(onPlein)(plein);
    },
    [seuil, onPlein]
  );
  const fond = useAnimatedStyle(() => ({
    width: Math.max(LARGEUR_ACTION, -translation.value - TAILLES.marge),
  }));
  return (
    <View style={styles.boiteDroite}>
      <Animated.View style={[styles.fondDroite, fond]}>
        <Pressable onPress={onAppui} style={styles.contenuAction}
          accessibilityRole="button" accessibilityLabel={libelle}>
          <Ionicons name="trash-outline" size={20} color="#fff" />
          <Text style={[styles.actionTxt, { color: '#fff' }]} numberOfLines={1}>
            {libelle}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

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
  const plein = React.useRef(false);
  const fait = React.useRef(false);
  const { width } = useWindowDimensions();
  const surPlein = React.useCallback((v) => {
    plein.current = v;
    if (v) leger();
  }, []);
  if (!enabled) return children;
  const supprimer = () => {
    if (fait.current) return;
    fait.current = true;
    if (ref.current) ref.current.close();
    onSupprimer && onSupprimer();
  };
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
  const droite = (_progres, translation) => (
    <ActionSupprimer translation={translation} seuil={seuilGlisserComplet(width)}
      libelle={libelleSupprimer} onAppui={supprimer} onPlein={surPlein} />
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
      overshootRight={!!onSupprimer}
      // Une fois la poubelle visible, la ligne suit le doigt 1:1 (friction 2 × 0,5).
      overshootFriction={0.5}
      dragOffsetFromLeftEdge={24}
      dragOffsetFromRightEdge={24}
      renderLeftActions={onCocher ? gauche : undefined}
      renderRightActions={onSupprimer ? droite : undefined}
      onSwipeableWillOpen={(direction) => {
        // Lâchée au-delà du glisser complet : suppression directe.
        if (direction === 'left' && plein.current) supprimer();
      }}
      onSwipeableClose={() => { plein.current = false; fait.current = false; }}
      onSwipeableOpen={(direction) => {
        // Vers la gauche : la poubelle reste ouverte, un appui dessus supprime.
        if (direction === 'left') return;
        if (ref.current) ref.current.close();
        // 'right' : la ligne est partie vers la droite (actions de gauche montrées).
        if (direction === 'right') {
          if (onCocher) {
            // Coche : tapotement léger ; décoche : retour de sélection.
            // Dernier article : la vibration de réussite (jouerCoche) remplace le tapotement.
            const son = onCocher();
            if (barre) selection();
            else if (son !== 'liste_terminee') leger();
          }
        }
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
  boiteDroite: { width: LARGEUR_ACTION, marginTop: 12, marginRight: TAILLES.marge },
  fondDroite: {
    position: 'absolute', right: 0, top: 0, bottom: 0,
    backgroundColor: THEME.danger, borderRadius: RAYON.carte, overflow: 'hidden',
  },
  contenuAction: { width: LARGEUR_ACTION, flex: 1, alignItems: 'center', justifyContent: 'center' },
  actionTxt: { ...TYPO.boutonPetit, fontSize: 12, marginTop: 4 },
}));
