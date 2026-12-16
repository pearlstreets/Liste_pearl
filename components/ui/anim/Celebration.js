// Confettis qui tombent une fois quand visible passe à vrai (inspirés de CompositionProgramme.js).
// Couche absolue qui ne bloque jamais le toucher. Rien si les animations sont réduites (ou réglage pas lu).
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import useMouvementReduit from '../../menus/muscu/useMouvementReduit';
import { MARCHE } from '../marche';
import { DUREES, CHUTE } from './reglages';

const COULEURS = [MARCHE.accent, '#FF7A1A', '#FFC83D', '#3F9A4A'];
// Position horizontale (0 à 1) et délai (ms) de chaque confetti.
const PLACES = [
  { x: 0.12, d: 0 },
  { x: 0.28, d: 90 },
  { x: 0.44, d: 30 },
  { x: 0.6, d: 140 },
  { x: 0.74, d: 60 },
  { x: 0.88, d: 180 },
  { x: 0.2, d: 220 },
  { x: 0.52, d: 260 },
  { x: 0.82, d: 300 },
];

/** Une chute : démarre au montage, s'arrête au démontage, prévient à la fin. */
function Chute({ largeur, hauteur, mini, couleurs, fin }) {
  const places = mini ? PLACES.slice(0, 6) : PLACES;
  const chutes = useRef(places.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const a = Animated.parallel(
      chutes.map((v, i) =>
        Animated.timing(v, {
          toValue: 1,
          duration: mini ? DUREES.confettisMini : DUREES.confettisGrande,
          delay: mini ? Math.round(places[i].d / 2) : places[i].d,
          easing: CHUTE,
          useNativeDriver: true,
        })
      )
    );
    a.start(({ finished }) => finished && fin());
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const palette = couleurs && couleurs.length ? couleurs : COULEURS;
  return places.map((p, i) => (
    <Animated.View
      key={i}
      style={[
        mini ? s.mini : s.confetti,
        {
          left: p.x * largeur,
          backgroundColor: palette[i % palette.length],
          opacity: chutes[i].interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: chutes[i].interpolate({ inputRange: [0, 1], outputRange: [-20, hauteur * (mini ? 0.9 : 0.7)] }) },
            { rotate: chutes[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${200 + i * 40}deg`] }) },
          ],
        },
      ]}
    />
  ));
}

/** <Celebration visible taille="mini"|"grande" couleurs? /> : à placer dans le parent (couche absolue). */
export default function Celebration({ visible, taille = 'grande', couleurs }) {
  const reduit = useMouvementReduit();
  const [tour, setTour] = useState(0); // 0 = rien à jouer
  const [zone, setZone] = useState(null);
  const avant = useRef(!!visible);
  useEffect(() => {
    const v = !!visible;
    if (v && !avant.current && reduit === false) setTour((t) => t + 1);
    avant.current = v;
  }, [visible, reduit]);
  // Passage à « réduire » en cours de route : on coupe.
  useEffect(() => {
    if (reduit === true) setTour(0);
  }, [reduit]);
  if (!tour) return null;
  return (
    <View
      pointerEvents="none"
      style={s.couche}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={(e) => setZone(e.nativeEvent.layout)}
    >
      {zone ? (
        <Chute
          key={tour}
          largeur={zone.width}
          hauteur={zone.height}
          mini={taille === 'mini'}
          couleurs={couleurs}
          fin={() => setTour(0)}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  couche: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  confetti: { position: 'absolute', top: 0, width: 8, height: 12, borderRadius: 2 },
  mini: { position: 'absolute', top: 0, width: 5, height: 8, borderRadius: 1.5 },
});
