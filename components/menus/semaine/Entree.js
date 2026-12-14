// Accueil Menus : bloc qui entre en cascade (opacité 0 vers 1, translateY 12 vers 0, 320 ms, 40 ms par rang),
// seulement quand jouer est vrai (useJouerUneFois : une fois par jour, jamais avec « réduire les animations »).
import React, { useLayoutEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

export default function Entree({ index = 0, jouer, children }) {
  const v = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    if (!jouer) return undefined;
    v.setValue(0);
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: 320,
      delay: index * 40,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
      v.setValue(1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jouer]);
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
