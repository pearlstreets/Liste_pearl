// Taille de la zone où un écran est affiché : la fenêtre sur téléphone (rien ne change), la zone mesurée
// quand elle est moins large que la fenêtre (tablette agrandie, moitié d'un pliable déplié).
import { useCallback, useState } from 'react';
import { useWindowDimensions } from 'react-native';

export default function useTailleZone() {
  const fenetre = useWindowDimensions();
  const [zone, setZone] = useState(null);
  const onLayout = useCallback((e) => {
    const { width, height } = e.nativeEvent.layout;
    if (!(width > 0) || !(height > 0)) return;
    setZone((z) => (z && z.width === width && z.height === height ? z : { width, height }));
  }, []);
  const taille = zone && Math.abs(zone.width - fenetre.width) > 1 ? zone : fenetre;
  return { width: taille.width, height: taille.height, onLayout };
}
