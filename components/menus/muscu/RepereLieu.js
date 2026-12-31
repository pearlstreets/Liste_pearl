// Repère rond d'une salle sur la carte. La carte ne redessine le repère que le temps de charger l'image ou de
// changer de sélection : redessiner 60 repères en permanence la ferait ramer.
import React, { memo, useCallback, useEffect, useState } from 'react';
import PhotoLieu from './PhotoLieu';

function RepereLieu({ Marker, lieu, genre, actif, onChoisir }) {
  const [pret, setPret] = useState(false);
  const [suivre, setSuivre] = useState(true);
  const onPret = useCallback(() => setPret(true), []);

  useEffect(() => {
    setSuivre(true);
    if (!pret) return undefined;
    const fin = setTimeout(() => setSuivre(false), 400);
    return () => clearTimeout(fin);
  }, [pret, actif]);

  return (
    <Marker
      coordinate={{ latitude: lieu.lat, longitude: lieu.lng }}
      title={lieu.nom}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={actif ? 1 : 0}
      tracksViewChanges={suivre}
      onPress={() => onChoisir(lieu)}
    >
      <PhotoLieu
        uri={lieu.image}
        genre={genre}
        taille={actif ? 52 : 38}
        rond
        actif={actif}
        onPret={onPret}
      />
    </Marker>
  );
}

export default memo(RepereLieu);
