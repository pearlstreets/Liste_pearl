// Animation 3D d'un exercice (lib/menus/muscuAnim.js) : vignette fixe (affiche, en ligne) pour les listes,
// boucle d'images en ligne pour la fiche, l'écran de séance et le lecteur. Le poster s'affiche tout de suite ; les
// images sont préchargées et la boucle ne démarre qu'une fois toutes prêtes. Échec ou hors ligne : le poster reste,
// sans erreur. Images empilées, seule la courante est visible : aucun clignotement au changement d'image.
// Sans animation, rien n'est rendu (l'appelant garde son affichage).
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { A } from './kit';
import { frameUri } from '../../../lib/menus/muscuAnim';
import { prefetchAll, isReady } from '../../../lib/menus/muscuPrefetch';
import { creerStyles } from '../../ui/apparence';

const PREFETCH_LIMIT = 4;
/** Fond clair des images de l'animation : une boîte plus haute que l'image (contain) garde le même fond. */
export const FOND_ANIM = '#F4F1E9';

/** Vignette fixe d'un exercice, 64 x 36 par défaut. */
export function AnimPoster({ anim, width = 64, height = 36, radius = 10, resizeMode = 'cover', style }) {
  if (!anim || !anim.poster) return null;
  return (
    <Image
      source={anim.poster}
      resizeMode={resizeMode}
      style={[{ width, height, borderRadius: radius, backgroundColor: A.greenSoft }, style]}
    />
  );
}

/**
 * Boucle d'images. Props : anim { id, perso, poster, count, fps } ; playing (vrai par défaut) ; repMs : durée d'une
 * boucle complète (une répétition), sinon count / fps ; frame : index imposé (le lecteur cale l'image sur son
 * horloge de répétitions) ; style, radius, resizeMode. Hors lecture (playing faux et pas d'index imposé) : ni
 * préchargement ni minuteur. L'image suit l'heure (aucune dérive) et la pause garde la position dans la boucle.
 */
export default function AnimLoop({
  anim,
  playing = true,
  repMs,
  frame,
  style,
  radius = 18,
  resizeMode = 'cover',
}) {
  const id = anim && anim.id;
  const perso = anim && anim.perso;
  const n = (anim && anim.count) || 0;
  const uris = useMemo(() => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const u = frameUri(id, k, perso);
      if (!u) return [];
      out.push(u);
    }
    return out;
  }, [id, n, perso]);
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

  // Position dans la boucle (0 à 1), gardée pendant la pause et au changement de rythme.
  const phaseRef = useRef(0);
  const loopMs = repMs > 0 ? repMs : (n * 1000) / Math.max(1, (anim && anim.fps) || 10);
  useEffect(() => {
    if (controlled || !playing || !ready || n < 2 || !(loopMs > 0)) return undefined;
    const start = Date.now() - phaseRef.current * loopMs;
    const t = setInterval(() => {
      const p = ((Date.now() - start) % loopMs) / loopMs;
      phaseRef.current = p;
      setI(Math.min(n - 1, Math.floor(p * n)));
    }, loopMs / n);
    return () => clearInterval(t);
  }, [controlled, playing, ready, n, loopMs]);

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
        ? uris.map((uri, k) => <Frame key={uri} uri={uri} on={k === cur} resizeMode={resizeMode} />)
        : null}
    </View>
  );
}

// Une image de la boucle : seules les deux images qui changent de visibilité sont redessinées à chaque pas.
const Frame = memo(function Frame({ uri, on, resizeMode }) {
  const source = useMemo(() => ({ uri }), [uri]);
  return (
    <Image source={source} resizeMode={resizeMode} fadeDuration={0} style={on ? s.on : s.off} />
  );
});

const s = creerStyles(() => ({
  box: { overflow: 'hidden', backgroundColor: A.greenSoft, aspectRatio: 16 / 9 },
  full: { width: '100%', height: '100%' },
  on: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 1 },
  off: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 0 },
}));
