// Bouton son de la séance, en bas à droite de l'animation (portrait et plein écran, demande du 16/12) : une touche coupe la musique, la voix (un-deux compris) et
// les bruitages ; une autre les rallume. Musique et voix : réglage partagé de muscuAudio (toggleSoundPref) ;
// bruitages : réglage de lib/natif/sons.js (definirSons). Haut-parleur barré quand tout est coupé. Petit rond
// blanc ombré de 44 points ; style : sa position dans la zone de l'animation.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { A, IconBtn } from './kit';
import { muscuAudioAvailable, useSoundPrefs } from '../../../services/muscuAudio';
import { definirSons, sonsActifs, surSons } from '../../../lib/natif/sons';
import { sonGlobal } from './seanceRegles';

export default function BoutonSon({ t, size = 44, style }) {
  const prefs = useSoundPrefs();
  const [bruitages, setBruitages] = useState(sonsActifs);
  useEffect(() => surSons(setBruitages), []);
  const dispo = muscuAudioAvailable();
  const { allume, cible } = sonGlobal({ dispo, music: prefs.music, voice: prefs.voice, bruitages });
  const basculer = () => {
    if (dispo) for (const k of ['music', 'voice']) if (prefs[k] !== cible) prefs.toggle(k);
    definirSons(cible);
  };
  return (
    <View style={[ombre, { borderRadius: size / 2, backgroundColor: A.card }, style]}>
      <IconBtn
        name={allume ? 'volume-high-outline' : 'volume-mute-outline'}
        onPress={basculer}
        label={t(allume ? 'muscu.sx.son_couper' : 'muscu.sx.son_remettre')}
        size={size}
      />
    </View>
  );
}

const ombre = {
  shadowColor: '#000',
  shadowOpacity: 0.18,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 4,
};
