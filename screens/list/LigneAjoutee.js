// Article tout juste ajouté à Ma Liste : la ligne arrive en petit ressort, un voile citron s'efface.
// Une seule fois par ajout, jamais au défilement. Animations réduites : le voile s'efface, rien ne bouge.
import React, { useLayoutEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { MARCHE, TAILLES, RAYON } from '../../components/ui/marche';
import { creerStyles } from '../../components/ui/apparence';
import { DUREES, RESSORT, SORTIE } from '../../components/ui/anim';
import { ligneAAnimer } from './logiqueListe';

/** lot : ajouts récents (lotAjouts) ; cle : cleAjout(article) ; reduit : réglage « réduire les animations ». */
export default function LigneAjoutee({ lot, cle, reduit, children }) {
  const echelle = useRef(new Animated.Value(1)).current;
  const voile = useRef(new Animated.Value(0)).current;
  const anim = useRef(null);
  useLayoutEffect(() => {
    if (!ligneAAnimer(lot, cle)) return;
    lot.jouees.add(cle);
    if (anim.current) anim.current.stop();
    voile.setValue(0.55);
    const fondu = Animated.timing(voile, {
      toValue: 0,
      duration: DUREES.long,
      easing: SORTIE,
      useNativeDriver: true,
    });
    if (reduit === false) {
      echelle.setValue(0.94);
      anim.current = Animated.parallel([
        fondu,
        Animated.spring(echelle, { toValue: 1, ...RESSORT, useNativeDriver: true }),
      ]);
    } else {
      echelle.setValue(1);
      anim.current = fondu;
    }
    anim.current.start();
  }, [lot, cle, reduit, echelle, voile]);
  useLayoutEffect(
    () => () => {
      if (anim.current) anim.current.stop();
    },
    []
  );
  return (
    <Animated.View style={{ transform: [{ scale: echelle }] }}>
      {children}
      <View pointerEvents="none" style={s.zone}>
        <Animated.View style={[s.voile, { opacity: voile }]} />
      </View>
    </Animated.View>
  );
}

const s = creerStyles(() => ({
  // Même place que la carte de la ligne (lstyles.card).
  zone: { position: 'absolute', top: 12, bottom: 0, left: TAILLES.marge, right: TAILLES.marge },
  voile: { flex: 1, borderRadius: RAYON.carte, backgroundColor: MARCHE.accent },
}));
