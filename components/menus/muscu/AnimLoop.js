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
export const FOND_ANIM = '#FFFFFF';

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
 * horloge de répétitions) ; horloge (muscuHorloge) : avec pilote, l'image la suit ; sinon la boucle libre l'écrit
 * (les étapes du mouvement restent calées sur la vidéo) ; large (0..1) : part de l'image occupée par le geste, la
 * vidéo est alors agrandie autant que possible sans rien couper ; style, radius, resizeMode. Hors lecture (playing faux et pas d'index imposé) : ni
 * préchargement (sauf precharger : pendant le repos, l'exercice qui vient) ni minuteur. L'image suit l'heure (aucune dérive) et la pause garde la position dans la boucle.
 */
export default function AnimLoop({
  anim,
  playing = true,
  precharger = false,
  repMs,
  frame,
  horloge,
  pilote = false,
  large,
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
  const suivie = !!horloge && pilote;
  const active = controlled || playing || suivie;

  const [readyKey, setReadyKey] = useState(() => (key && isReady(key) ? key : null));
  const ready = !!key && readyKey === key;
  const [i, setI] = useState(0);

  // Préchargement : seulement quand l'animation est affichée en lecture ou va l'être (precharger) ; résultat ignoré après démontage.
  useEffect(() => {
    if ((!active && !precharger) || !key || ready) return undefined;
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
  }, [active, precharger, key, ready, uris]);

  // Position dans la boucle (0 à 1), gardée pendant la pause et au changement de rythme.
  const phaseRef = useRef(0);
  useEffect(() => {
    if (!suivie || n < 2) return undefined;
    const voir = (p) => setI(Math.min(n - 1, Math.floor(p * n)));
    voir(horloge.lire());
    return horloge.suivre(voir);
  }, [suivie, horloge, n]);
  const loopMs = repMs > 0 ? repMs : (n * 1000) / Math.max(1, (anim && anim.fps) || 10);
  useEffect(() => {
    if (controlled || suivie || !playing || !ready || n < 2 || !(loopMs > 0)) return undefined;
    const start = Date.now() - phaseRef.current * loopMs;
    const t = setInterval(() => {
      const p = ((Date.now() - start) % loopMs) / loopMs;
      phaseRef.current = p;
      setI(Math.min(n - 1, Math.floor(p * n)));
      if (horloge) horloge.poser(p);
    }, loopMs / n);
    return () => clearInterval(t);
  }, [controlled, suivie, horloge, playing, ready, n, loopMs]);

  const [boite, setBoite] = useState(null);

  if (!anim || (!anim.poster && !n)) return null;
  const cur = n ? (((controlled ? Math.floor(frame) : i) % n) + n) % n : 0;
  const scene = (
    <>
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
    </>
  );
  return (
    <View
      style={[s.box, { borderRadius: radius }, style]}
      onLayout={large ? (e) => setBoite(e.nativeEvent.layout) : undefined}
    >
      {large ? <View style={[s.cadre, tailleCadree(boite, large)]}>{scene}</View> : scene}
    </View>
  );
}

/** Taille de l'image 16/9 dans une boîte : aussi grande que possible sans couper le geste (large : part occupée). */
export function tailleCadree(boite, large = 1) {
  if (!boite || !(boite.width > 0) || !(boite.height > 0)) return { width: '100%', aspectRatio: 16 / 9 };
  const w = Math.min((boite.height * 16) / 9, boite.width / Math.min(1, Math.max(0.2, large * 1.05)));
  return { width: Math.round(w), height: Math.round((w * 9) / 16) };
}

/** Une seule image du mouvement (phase 0..1), cadrée comme la vidéo : vignettes des étapes. */
export const ImageGeste = memo(function ImageGeste({ anim, phase = 0, large = 1, style }) {
  const [boite, setBoite] = useState(null);
  const n = (anim && anim.count) || 0;
  const uri = n ? frameUri(anim.id, Math.min(n - 1, Math.max(0, Math.floor(phase * n))), anim.perso) : null;
  const source = useMemo(() => (uri ? { uri } : anim && anim.poster), [uri, anim]);
  if (!source) return null;
  const { width, height } = tailleCadree(boite, large);
  return (
    <View style={[s.vignette, style]} onLayout={(e) => setBoite(e.nativeEvent.layout)}>
      {boite ? <Image source={source} fadeDuration={0} resizeMode="contain" style={{ width, height }} /> : null}
    </View>
  );
});

// Une image de la boucle : seules les deux images qui changent de visibilité sont redessinées à chaque pas.
const Frame = memo(function Frame({ uri, on, resizeMode }) {
  const source = useMemo(() => ({ uri }), [uri]);
  return (
    <Image source={source} resizeMode={resizeMode} fadeDuration={0} style={on ? s.on : s.off} />
  );
});

const s = creerStyles(() => ({
  box: { overflow: 'hidden', backgroundColor: A.greenSoft, aspectRatio: 16 / 9, justifyContent: 'center' },
  cadre: { alignSelf: 'center' },
  vignette: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: FOND_ANIM },
  full: { width: '100%', height: '100%' },
  on: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 1 },
  off: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 0 },
}));
