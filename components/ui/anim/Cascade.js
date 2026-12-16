// Entrée en cascade (généralisation de menus/semaine/Entree.js) : fondu + montée de 8 px, 40 ms par rang
// (8 rangs décalés au plus). Jouée une fois au montage, seulement si le réglage « réduire les animations »
// est lu et faux à temps ; sinon le contenu s'affiche directement.
import React, { useLayoutEffect, useRef } from 'react';
import { Animated } from 'react-native';
import useMouvementReduit from '../../menus/muscu/useMouvementReduit';
import { DUREES, PAS_CASCADE_MS, RANGS_MAX, MONTEE_PX, SORTIE, DELAI_LECTURE_MS } from './reglages';

/** <Cascade rang={i} jouer? style?>{enfant}</Cascade> */
export default function Cascade({ rang = 0, jouer = true, style, children }) {
  const reduit = useMouvementReduit();
  const v = useRef(new Animated.Value(1)).current;
  const decide = useRef(false);
  const monte = useRef(Date.now());
  const anim = useRef(null);
  useLayoutEffect(() => {
    if (decide.current || reduit === null) return;
    decide.current = true;
    if (!jouer || reduit || Date.now() - monte.current > DELAI_LECTURE_MS) return;
    v.setValue(0);
    const r = Math.max(0, Math.min(RANGS_MAX, Number(rang) || 0));
    anim.current = Animated.timing(v, {
      toValue: 1,
      duration: DUREES.moyen,
      delay: r * PAS_CASCADE_MS,
      easing: SORTIE,
      useNativeDriver: true,
    });
    anim.current.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduit]);
  // Arrêt au démontage, ou passage à « réduire » : état final.
  useLayoutEffect(() => {
    if (reduit === true && anim.current) {
      anim.current.stop();
      v.setValue(1);
    }
  }, [reduit, v]);
  useLayoutEffect(
    () => () => {
      if (anim.current) anim.current.stop();
    },
    []
  );
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [MONTEE_PX, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
