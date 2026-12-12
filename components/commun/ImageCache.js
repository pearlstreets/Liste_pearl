// Image distante avec cache disque (expo-image). Si le module natif manque (mise à jour OTA sur un ancien
// binaire), retombe sur l'Image de react-native : même propriétés, rien ne plante.
import React from 'react';
import { Image } from 'react-native';

let ExpoImage = null;
try {
  const mod = require('expo-image');
  ExpoImage = mod && mod.Image ? mod.Image : null;
} catch {
  ExpoImage = null;
}

const FIT = { cover: 'cover', contain: 'contain', stretch: 'fill', center: 'none', repeat: 'cover' };

/** Vrai quand l'image vient d'une adresse (objet { uri }) : seules celles-ci profitent du cache disque. */
export const estSourceDistante = (source) =>
  !!source && typeof source === 'object' && !Array.isArray(source) && typeof source.uri === 'string';

export const cacheDisponible = () => !!ExpoImage;

export default function ImageCache({ source, resizeMode = 'cover', style, onError, ...reste }) {
  if (ExpoImage && estSourceDistante(source)) {
    return (
      <ExpoImage
        source={source}
        contentFit={FIT[resizeMode] || 'cover'}
        cachePolicy="disk"
        transition={0}
        style={style}
        onError={onError}
        {...reste}
      />
    );
  }
  return <Image source={source} resizeMode={resizeMode} style={style} onError={onError} {...reste} />;
}
