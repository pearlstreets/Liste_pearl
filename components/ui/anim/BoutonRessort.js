// Bouton qui s'écrase légèrement à l'appui (0,96 en ressort) puis revient ; remplace TouchableOpacity ou
// Pressable avec les mêmes props. Vibration optionnelle (vibrer : 'leger' | 'succes' | false).
// Réduire les animations : aucun mouvement.
import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import useMouvementReduit from '../../menus/muscu/useMouvementReduit';
import { leger, succes } from '../../../lib/natif/haptique';
import { RESSORT, ECHELLE_APPUI } from './reglages';

const PressableAnime = Animated.createAnimatedComponent(Pressable);

export default function BoutonRessort({
  style,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  vibrer = false,
  activeOpacity, // prop de TouchableOpacity, ignorée
  children,
  ...reste
}) {
  const reduit = useMouvementReduit();
  const echelle = useRef(new Animated.Value(1)).current;
  const anim = useRef(null);

  const aller = useCallback(
    (cible) => {
      if (anim.current) anim.current.stop();
      if (reduit !== false) {
        echelle.setValue(1);
        return;
      }
      anim.current = Animated.spring(echelle, { toValue: cible, ...RESSORT, useNativeDriver: true });
      anim.current.start();
    },
    [reduit, echelle]
  );

  // Arrêt au démontage.
  useEffect(
    () => () => {
      if (anim.current) anim.current.stop();
    },
    []
  );

  const appuiDebut = useCallback(
    (e) => {
      if (!disabled) aller(ECHELLE_APPUI);
      if (onPressIn) onPressIn(e);
    },
    [disabled, aller, onPressIn]
  );
  const appuiFin = useCallback(
    (e) => {
      aller(1);
      if (onPressOut) onPressOut(e);
    },
    [aller, onPressOut]
  );
  const appui = useCallback(
    (e) => {
      if (disabled) return;
      if (vibrer === 'succes') succes();
      else if (vibrer === 'leger') leger();
      if (onPress) onPress(e);
    },
    [disabled, vibrer, onPress]
  );

  // Le style passé reste tel quel ; l'échelle s'ajoute à ses éventuelles transformations.
  const plat = StyleSheet.flatten(style) || {};
  const transform = [...(Array.isArray(plat.transform) ? plat.transform : []), { scale: echelle }];

  return (
    <PressableAnime
      {...reste}
      disabled={disabled}
      onPress={appui}
      onPressIn={appuiDebut}
      onPressOut={appuiFin}
      style={[plat, { transform }]}
    >
      {children}
    </PressableAnime>
  );
}
