// Image d'une salle ou d'un studio (demande du 31/12) : carré aux coins un peu arrondis dans la liste, rond sur
// la carte. Sans image, ou trop petite pour être nette, le dessin de l'activité.
import React, { memo, useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

const ICONES = { salle: 'barbell-outline', yoga: 'body-outline' };
const NETTE = 48; // largeur (px) en dessous de laquelle l'image serait floue

/** `photo` : vraie photo (remplit le cadre), sinon logo (entier). `onPret` : image affichée ou abandonnée. */
function PhotoLieu({ uri, genre, taille, rond, photo, actif, onPret }) {
  const [ratee, setRatee] = useState('');
  const visible = !!uri && ratee !== uri;
  useEffect(() => {
    if (!visible && onPret) onPret();
  }, [visible, onPret]);

  const cadre = { width: taille, height: taille, borderRadius: rond ? taille / 2 : 12 };
  return (
    <View style={[s.cadre, cadre, rond && s.rond, actif && s.actif]}>
      {visible ? (
        <Image
          source={{ uri }}
          style={s.image}
          resizeMode={photo ? 'cover' : 'contain'}
          onLoad={(e) => {
            const src = e && e.nativeEvent && e.nativeEvent.source;
            if (src && src.width && src.width < NETTE) setRatee(uri);
            else if (onPret) onPret();
          }}
          onError={() => setRatee(uri)}
        />
      ) : (
        <Ionicons name={ICONES[genre] || ICONES.salle} size={taille * 0.46} color={MARCHE.ink} />
      )}
    </View>
  );
}

export default memo(PhotoLieu);

const s = creerStyles(() => ({
  cadre: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.border,
  },
  rond: { borderWidth: 2, borderColor: MARCHE.ink },
  actif: { borderWidth: 4 },
  image: { width: '100%', height: '100%' },
}));
