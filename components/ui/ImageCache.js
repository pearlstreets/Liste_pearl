// Image distante avec cache mémoire et disque (expo-image, via lib/natif/image.js) et fondu de 150 ms.
// Si le module natif manque (mise à jour OTA sur un ancien binaire), retombe sur l'Image de react-native
// avec les mêmes propriétés : rien ne plante. Images locales (require) : Image de react-native.
import React from 'react';
import { Image } from 'react-native';
import { ExpoImage } from '../../lib/natif/image';

export const CACHE_IMAGE = 'memory-disk';
export const FONDU_IMAGE_MS = 150;

const FIT = { cover: 'cover', contain: 'contain', stretch: 'fill', center: 'none', repeat: 'cover' };

/** Vrai quand l'image vient d'une adresse (objet { uri }) : seules celles-ci profitent du cache. */
export const estSourceDistante = (source) =>
  !!source &&
  typeof source === 'object' &&
  !Array.isArray(source) &&
  typeof source.uri === 'string' &&
  /^https?:\/\//i.test(source.uri);

export const cacheDisponible = () => !!ExpoImage;

/** Propriétés passées à expo-image (fonction pure, testée). */
export function proprietesExpoImage({ source, resizeMode = 'cover', ...reste }) {
  return {
    ...reste,
    source,
    contentFit: FIT[resizeMode] || 'cover',
    cachePolicy: CACHE_IMAGE,
    transition: FONDU_IMAGE_MS,
  };
}

export default function ImageCache({ source, resizeMode = 'cover', style, onError, ...reste }) {
  if (ExpoImage && estSourceDistante(source)) {
    // expo-image ne connaît pas fadeDuration (prop Android de react-native).
    const { fadeDuration, ...props } = reste; // eslint-disable-line no-unused-vars
    return <ExpoImage {...proprietesExpoImage({ source, resizeMode, style, onError, ...props })} />;
  }
  // image-taille-ok: enveloppe générique, la taille vient du style passé par l'appelant (contrôlé là-bas).
  return <Image source={source} resizeMode={resizeMode} style={style} onError={onError} {...reste} />;
}
