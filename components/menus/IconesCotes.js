// Icônes qui flottent doucement sur les côtés d'un écran de préparation (plats pour les menus, muscu pour le
// programme). Décor seulement : rien de touchable, caché au lecteur d'écran, immobile si les animations sont
// réduites. Placées en haut de l'écran, à hauteur de l'anneau, pour ne jamais passer sur les lignes.
import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, AccessibilityInfo, StyleSheet } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { MARCHE } from '../ui/marche';

export const ICONES_MENUS = [
  'pizza-outline',
  'fish-outline',
  'nutrition-outline',
  'cafe-outline',
  'ice-cream-outline',
  'leaf-outline',
];
export const ICONES_MUSCU = [
  'barbell-outline',
  'fitness-outline',
  'stopwatch-outline',
  'flame-outline',
  'trophy-outline',
  'heart-outline',
];

// Gauche puis droite, 3 par côté : position verticale (part de la hauteur), taille, couleur, durée d'un aller.
const PLACES = [
  { cote: 'left', y: 0.07, t: 28, c: MARCHE.accent, d: 2300 },
  { cote: 'left', y: 0.2, t: 22, c: '#FFFFFF', d: 2900 },
  { cote: 'left', y: 0.33, t: 26, c: '#FF7A1A', d: 2600 },
  { cote: 'right', y: 0.1, t: 24, c: '#FFC83D', d: 2700 },
  { cote: 'right', y: 0.23, t: 28, c: MARCHE.accent, d: 2400 },
  { cote: 'right', y: 0.36, t: 22, c: '#FFFFFF', d: 3000 },
];

export default function IconesCotes({ icones, hauteur }) {
  const vals = useRef(PLACES.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    let vivant = true;
    let boucles = [];
    const lancer = () => {
      if (!vivant) return;
      boucles = vals.map((v, i) =>
        Animated.loop(
          Animated.sequence([
            Animated.timing(v, {
              toValue: 1,
              duration: PLACES[i].d,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
              isInteraction: false,
            }),
            Animated.timing(v, {
              toValue: 0,
              duration: PLACES[i].d,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
              isInteraction: false,
            }),
          ])
        )
      );
      boucles.forEach((b) => b.start());
    };
    let demande = null;
    try {
      demande = AccessibilityInfo.isReduceMotionEnabled?.();
    } catch {
      demande = null;
    }
    if (demande && typeof demande.then === 'function') {
      demande.then((r) => !r && lancer()).catch(lancer);
    } else lancer();
    return () => {
      vivant = false;
      boucles.forEach((b) => b.stop());
    };
  }, [vals]);

  const liste = Array.isArray(icones) && icones.length ? icones : ICONES_MENUS;
  const h = Number(hauteur) || 700;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
      {PLACES.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            top: Math.round(p.y * h),
            [p.cote]: 14,
            opacity: 0.55,
            transform: [
              { translateY: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
              {
                rotate: vals[i].interpolate({
                  inputRange: [0, 1],
                  outputRange: p.cote === 'left' ? ['-12deg', '10deg'] : ['12deg', '-10deg'],
                }),
              },
            ],
          }}
        >
          <Ionicons name={liste[i % liste.length]} size={p.t} color={p.c} />
        </Animated.View>
      ))}
    </View>
  );
}
