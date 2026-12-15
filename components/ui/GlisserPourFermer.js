// Feuilles du bas : même geste partout (demande du user du 12/12/2026). Toucher le haut de la
// feuille (zone de la poignée) ou la glisser vers le bas la ferme. Ailleurs dans la feuille,
// le défilement et les boutons marchent comme avant : seul le haut capte le geste.
//
// Usage :
//   const g = useGlisserPourFermer(onClose);
//   <Animated.View style={[s.sheet, g.style]}>
//     <ZoneFermer glisser={g} label={t('common.close')} />   // poignée incluse
//     …contenu…
//   </Animated.View>
import React from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { MARCHE } from './marche';
import { creerStyles } from './apparence';

import { decisionRelacher } from './glisserDecision';

export { decisionRelacher };

export function useGlisserPourFermer(onClose) {
  const y = React.useRef(new Animated.Value(0)).current;
  const fermer = React.useRef(onClose);
  fermer.current = onClose;
  const enCours = React.useRef(false);

  const pan = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => y.setValue(Math.max(0, g.dy || 0)),
        onPanResponderRelease: (_e, g) => {
          const d = decisionRelacher(g.dx, g.dy, g.vy);
          const appeler = () => {
            if (enCours.current) return;
            enCours.current = true;
            try {
              if (typeof fermer.current === 'function') fermer.current();
            } finally {
              // La feuille peut rester montée (fermeture animée par le parent) : on la remet en place.
              setTimeout(() => {
                y.setValue(0);
                enCours.current = false;
              }, 350);
            }
          };
          if (d === 'toucher') {
            y.setValue(0);
            appeler();
          } else if (d === 'fermer') {
            Animated.timing(y, { toValue: 700, duration: 180, useNativeDriver: true }).start(appeler);
          } else {
            Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [y]
  );

  // Glisser seulement (titre d'une feuille, 15/12/2026) : un toucher ne ferme pas, un glissé net vers le bas
  // ferme ; le geste ne démarre qu'au mouvement vertical, les boutons et le texte restent touchables.
  const panGlisse = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => y.setValue(Math.max(0, g.dy || 0)),
        onPanResponderRelease: (_e, g) => {
          if (decisionRelacher(g.dx, g.dy, g.vy) === 'fermer') {
            Animated.timing(y, { toValue: 700, duration: 180, useNativeDriver: true }).start(() => {
              if (enCours.current) return;
              enCours.current = true;
              try {
                if (typeof fermer.current === 'function') fermer.current();
              } finally {
                setTimeout(() => {
                  y.setValue(0);
                  enCours.current = false;
                }, 350);
              }
            });
          } else {
            Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [y]
  );

  return { style: { transform: [{ translateY: y }] }, handlers: pan.panHandlers, handlersGlisse: panGlisse.panHandlers };
}

/**
 * Haut de la feuille : zone de 28 px de haut sur toute la largeur, poignée au centre.
 * `poigneeStyle` : style de la barre déjà utilisé par la feuille (garde son aspect) ;
 * `poignee={false}` : zone sans barre visible (la feuille dessine la sienne ailleurs).
 */
export function ZoneFermer({ glisser, label, poigneeStyle, poignee = true, style }) {
  return (
    <View
      {...(glisser ? glisser.handlers : null)}
      style={[z.zone, style]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 12, left: 0, right: 0, bottom: 4 }}
    >
      {poignee ? <View style={poigneeStyle || z.barre} /> : null}
    </View>
  );
}

// Couleur lue au thème courant (jamais figée au chargement du module).
const z = creerStyles(() => ({
  zone: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', minHeight: 28, paddingVertical: 8 },
  barre: { width: 44, height: 5, borderRadius: 2.5, backgroundColor: MARCHE.border },
}));
