// Photo de produit qui ne laisse jamais une case grise vide : image absente,
// adresse invalide ou chargement en échec (404, réseau) = repli standard.
//  - ImageProduit : repli icône « cube » (fiches et lignes des boutiques) ;
//  - VignetteProduit : même rendu que ProductImage, repli pastille emoji
//    (ProductThumb), pour les cartes de suggestion et les Rayons.
import React from 'react';
import { View } from 'react-native';
import ImageCache from '../../components/ui/ImageCache';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { THEME } from '../../components/commun/theme';
import { ProductThumb } from '../../components/commun/ProductImage';
import { creerStyles } from '../../components/ui/apparence';

/** Adresse d'image affichable (http(s) ou data:). */
export function imageAffichable(uri) {
  return typeof uri === 'string' && (/^https?:\/\//i.test(uri) || uri.startsWith('data:'));
}

// Échec mémorisé pour l'adresse en cours : une nouvelle adresse est retentée.
function useEchecImage(uri) {
  const [echec, setEchec] = React.useState(null);
  const enEchec = echec !== null && echec === uri;
  const surErreur = React.useCallback(() => setEchec(uri), [uri]);
  return [enEchec, surErreur];
}

export const ImageProduit = React.memo(function ImageProduit({
  uri,
  style,
  iconeTaille = 22,
  resizeMode = 'cover',
}) {
  const [enEchec, surErreur] = useEchecImage(uri);
  if (imageAffichable(uri) && !enEchec) {
    // image-taille-ok: style imposé par l'appelant, toujours avec width et height (vignette 56, photo 100 %)
    return <ImageCache source={{ uri }} style={style} resizeMode={resizeMode} onError={surErreur} />;
  }
  return (
    <View style={[style, st.repli]}>
      <Ionicons name="cube-outline" size={iconeTaille} color={THEME.faint} />
    </View>
  );
});

export const VignetteProduit = React.memo(function VignetteProduit({ uri, name, size = 44 }) {
  const [enEchec, surErreur] = useEchecImage(uri);
  if (imageAffichable(uri) && !enEchec) {
    return (
      <ImageCache
        source={{ uri }}
        style={{
          width: size,
          height: size,
          flexShrink: 0,
          borderRadius: 12,
          backgroundColor: THEME.subtle,
        }}
        resizeMode="cover"
        onError={surErreur}
      />
    );
  }
  return <ProductThumb name={name} size={size} />;
});

const st = creerStyles(() => ({
  repli: { alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.subtle },
}));
