// Animation 3D d'un exercice (lib/menus/muscuAnim.js) : vignette fixe (poster, dans le paquet) pour les listes,
// boucle d'images en ligne pour la fiche, l'écran de séance et le lecteur. Le poster s'affiche tout de suite ; les
// images sont préchargées et la boucle ne démarre qu'une fois toutes prêtes. Échec ou hors ligne : le poster reste,
// sans erreur. Images empilées, seule la courante est visible : aucun clignotement au changement d'image.
// Sans animation, rien n'est rendu (l'appelant garde son affichage).
import React, { useEffect, useMemo, useState } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { A } from './kit';
import { frameUri } from '../../../lib/menus/muscuAnim';
import { prefetchAll, isReady } from '../../../lib/menus/muscuPrefetch';

const PREFETCH_LIMIT = 4;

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
 * Boucle d'images. Props : anim { id, poster, count, fps } ; playing (vrai par défaut) ; frame : index imposé (le
 * lecteur cale l'image sur le compteur de répétitions) ; style, radius, resizeMode. Hors lecture (playing faux et
 * pas d'index imposé) : ni préchargement ni minuteur.
 */
export default function AnimLoop({
  anim,
  playing = true,
  frame,
  style,
  radius = 18,
  resizeMode = 'cover',
}) {
  const id = anim && anim.id;
  const n = (anim && anim.count) || 0;
  const uris = useMemo(() => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const u = frameUri(id, k);
      if (!u) return [];
      out.push(u);
    }
    return out;
  }, [id, n]);
  const key = uris[0] || null;
  const controlled = typeof frame === 'number';
  const active = controlled || playing;

  const [readyKey, setReadyKey] = useState(() => (key && isReady(key) ? key : null));
  const ready = !!key && readyKey === key;
  const [i, setI] = useState(0);

  // Préchargement : seulement quand l'animation est affichée en lecture ; résultat ignoré après démontage.
  useEffect(() => {
    if (!active || !key || ready) return undefined;
    if (isReady(key)) {
      setReadyKey(key);
      return undefined;
    }
    let cancelled = false;
    const prefetch = typeof Image.prefetch === 'function' ? (u) => Image.prefetch(u) : null;
    prefetchAll(uris, prefetch, { limit: PREFETCH_LIMIT, isCancelled: () => cancelled })
      .then((ok) => {
        if (ok && !cancelled) setReadyKey(key);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, key, ready, uris]);

  useEffect(() => {
    if (controlled || !playing || !ready || n < 2) return undefined;
    const t = setInterval(
      () => setI((k) => (k + 1) % n),
      1000 / Math.max(1, (anim && anim.fps) || 10)
    );
    return () => clearInterval(t);
  }, [controlled, playing, ready, n, anim]);

  if (!anim || (!anim.poster && !n)) return null;
  const cur = n ? (((controlled ? Math.floor(frame) : i) % n) + n) % n : 0;
  return (
    <View style={[s.box, { borderRadius: radius }, style]}>
      {anim.poster ? (
        <Image
          source={anim.poster}
          resizeMode={resizeMode}
          fadeDuration={0}
          style={[StyleSheet.absoluteFill, s.full]}
        />
      ) : null}
      {ready
        ? uris.map((uri, k) => (
            <Image
              key={uri}
              source={{ uri }}
              resizeMode={resizeMode}
              fadeDuration={0}
              style={[StyleSheet.absoluteFill, s.full, { opacity: k === cur ? 1 : 0 }]}
            />
          ))
        : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: A.greenSoft, aspectRatio: 16 / 9 },
  full: { width: '100%', height: '100%' },
});
