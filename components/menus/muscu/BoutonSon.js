// Bouton son de l'en-tête de la séance portrait : une touche coupe la musique, la voix (un-deux compris) et
// les bruitages ; une autre les rallume. Musique et voix : réglage partagé de muscuAudio (toggleSoundPref) ;
// bruitages : réglage de lib/natif/sons.js (definirSons). Haut-parleur barré quand tout est coupé.
import React, { useEffect, useState } from 'react';
import { IconBtn } from './kit';
import { muscuAudioAvailable, useSoundPrefs } from '../../../services/muscuAudio';
import { definirSons, sonsActifs, surSons } from '../../../lib/natif/sons';
import { sonGlobal } from './seanceRegles';

export default function BoutonSon({ t, size = 40 }) {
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
    <IconBtn
      name={allume ? 'volume-high-outline' : 'volume-mute-outline'}
      onPress={basculer}
      label={t(allume ? 'muscu.sx.son_couper' : 'muscu.sx.son_remettre')}
      size={size}
    />
  );
}
