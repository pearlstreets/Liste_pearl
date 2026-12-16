// Pop d'une coche : quand actif passe de faux à vrai, écrasement à 0,85 puis ressort vers 1 (léger
// dépassement). Rien au premier rendu ni si les animations sont réduites.
import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import useMouvementReduit from '../../menus/muscu/useMouvementReduit';
import { RESSORT, ECHELLE_POP } from './reglages';

/** Hook : rend une Animated.Value d'échelle (1 au repos) à mettre dans transform: [{ scale }]. */
export function usePop(actif) {
  const reduit = useMouvementReduit();
  const v = useRef(new Animated.Value(1)).current;
  const avant = useRef(!!actif);
  const anim = useRef(null);
  useEffect(() => {
    const a = !!actif;
    if (a && !avant.current && reduit === false) {
      if (anim.current) anim.current.stop();
      v.setValue(ECHELLE_POP);
      anim.current = Animated.spring(v, { toValue: 1, ...RESSORT, useNativeDriver: true });
      anim.current.start();
    }
    avant.current = a;
  }, [actif, reduit, v]);
  useEffect(
    () => () => {
      if (anim.current) anim.current.stop();
    },
    []
  );
  return v;
}

/** <PopCoche actif style?>{enfant}</PopCoche> */
export default function PopCoche({ actif, style, children }) {
  const echelle = usePop(actif);
  return <Animated.View style={[style, { transform: [{ scale: echelle }] }]}>{children}</Animated.View>;
}
