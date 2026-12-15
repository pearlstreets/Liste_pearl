// Libellé d'onglet lisible jusqu'à 320 pt avec 6 onglets : une ligne, taille réduite.
import React from 'react';
import { Text } from 'react-native';

// iPad (libellé à côté de l'icône) : marge à gauche pour que la pastille du
// compteur, posée sur le coin haut droit de l'icône, ne morde pas sur le mot.
// Sous l'icône : le mot déborde un peu sur les marges de l'onglet (5 pt de chaque côté), assez pour « الملف الشخصي ».
export default function TabLabel({ label, color, position }) {
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      maxFontSizeMultiplier={1.3}
      style={[{ color, fontSize: 10, fontWeight: '600', textAlign: 'center', marginTop: 4 }, position === 'beside-icon' ? { maxWidth: '100%', marginStart: 14 } : { marginHorizontal: -4 }]}
    >
      {label}
    </Text>
  );
}
