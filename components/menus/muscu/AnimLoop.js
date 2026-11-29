// Animation 3D d'un exercice (lib/menus/muscuAnim.js) : vignette fixe (poster) pour les listes, boucle d'images
// pour la fiche, l'écran de séance et le lecteur. Les images sont empilées et seule la courante est visible :
// aucun clignotement au changement d'image. Sans animation, rien n'est rendu (l'appelant garde son affichage).
import React, { useEffect, useState } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { A } from './kit';

/** Vignette fixe d'un exercice, 64 x 36 par défaut. */
export function AnimPoster({ anim, width = 64, height = 36, radius = 10, style }) {
  if (!anim || !anim.poster) return null;
  return (
    <Image
      source={anim.poster}
      resizeMode="cover"
      style={[{ width, height, borderRadius: radius, backgroundColor: A.greenSoft }, style]}
    />
  );
}

/**
 * Boucle d'images. Props : anim { frames, fps } ; playing (vrai par défaut) ; frame : index imposé (le lecteur
 * cale l'image sur le compteur de répétitions) ; style, radius, resizeMode.
 */
export default function AnimLoop({
  anim,
  playing = true,
  frame,
  style,
  radius = 18,
  resizeMode = 'cover',
}) {
  const frames = (anim && anim.frames) || [];
  const n = frames.length;
  const [i, setI] = useState(0);
  const controlled = typeof frame === 'number';

  useEffect(() => {
    if (controlled || !playing || n < 2) return undefined;
    const id = setInterval(() => setI((k) => (k + 1) % n), 1000 / Math.max(1, anim.fps || 10));
    return () => clearInterval(id);
  }, [controlled, playing, n, anim]);

  if (!n) return null;
  const cur = (((controlled ? Math.floor(frame) : i) % n) + n) % n;
  return (
    <View style={[s.box, { borderRadius: radius }, style]}>
      {frames.map((src, k) => (
        <Image
          key={k}
          source={src}
          resizeMode={resizeMode}
          fadeDuration={0}
          style={[
            StyleSheet.absoluteFill,
            { width: '100%', height: '100%', opacity: k === cur ? 1 : 0 },
          ]}
        />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: A.greenSoft, aspectRatio: 16 / 9 },
});
