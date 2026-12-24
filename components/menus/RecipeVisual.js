// Visuel d'une recette : sa photo (paquet, puis adresses distantes), sinon un fond teinté avec une
// icône discrète (jamais d'émoji, jamais d'image vide). zoomable : toucher la photo l'ouvre en grand.
import React, { memo, useMemo, useState, useEffect, useCallback } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import RECIPE_IMAGES from '../../lib/menus/recipeImages';
import { uniqueUris, pickPhotoSource } from '../../lib/menus/photoUrls';
import { remoteRecipePhotoUri, remoteIngredientSource } from '../../lib/menus/photoManifest';
import { photoSources } from '../../services/recipePhotos';
import { useManifestVersion } from '../../services/photoManifest';
import { COURSE_TINT, T } from './theme';
import PhotoViewer from './PhotoViewer';
import ImageCache from '../ui/ImageCache';
import useT from './useT';

const ICONE = {
  plat: 'restaurant-outline',
  entree: 'leaf-outline',
  dessert: 'ice-cream-outline',
  'petit-dejeuner': 'cafe-outline',
  boisson: 'cafe-outline',
};

const Zoom = memo(function Zoom({ source, children }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="imagebutton"
        accessibilityLabel={t('recipe.photoZoom')}
      >
        {children}
      </Pressable>
      <PhotoViewer source={source} visible={open} onClose={close} />
    </>
  );
});

/**
 * Photo à montrer pour une recette (null : pas de photo), avec le repli si elle ne charge pas.
 * Les adresses en échec sont retenues une par une (jamais « la suivante » à l'aveugle) : une erreur
 * tardive de l'ancienne photo ne peut pas écarter la bonne photo d'une autre recette. Les échecs
 * sont oubliés quand le manifeste change, pour réessayer.
 */
export function useRecipePhoto(recipe) {
  const local = (recipe && RECIPE_IMAGES[recipe.id]) || null;
  const mv = useManifestVersion(); // photo en ligne seulement si le manifeste la liste
  const uris = useMemo(
    () => (local ? [] : uniqueUris([...photoSources(recipe), remoteRecipePhotoUri(recipe)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recipe, local, mv]
  );
  const [ko, setKo] = useState([]);
  useEffect(() => setKo([]), [mv]);
  const source = pickPhotoSource(
    local,
    uris.filter((u) => !ko.includes(u)),
    0
  );
  const courante = source && !local ? source.uri : null;
  const onError = courante
    ? () => setKo((l) => (l.includes(courante) ? l : [...l, courante]))
    : undefined;
  return { source, onError };
}

const RecipeVisual = memo(function RecipeVisual({
  recipe,
  height = 120,
  radius = 0,
  round,
  zoomable,
}) {
  const tint = (recipe && COURSE_TINT[recipe.course]) || T.brandSoft;
  const { source, onError } = useRecipePhoto(recipe);
  const shape = {
    height,
    // Largeur toujours imposée : sans elle, dans un parent qui ne l'étire pas, le cadre se
    // réduirait à l'icône et la photo n'en montrerait qu'une bande.
    width: round ? height : '100%',
    borderRadius: round ? height / 2 : radius,
    borderTopLeftRadius: round ? height / 2 : radius,
    borderTopRightRadius: round ? height / 2 : radius,
    backgroundColor: tint,
  };
  // Repli : fond teinté et icône du type de plat. Il reste derrière la photo, donc visible tant
  // qu'elle charge, et seul si elle n'existe pas ou ne charge pas : jamais de case vide.
  const repli = (
    <Ionicons
      name={(recipe && ICONE[recipe.course]) || 'restaurant-outline'}
      size={Math.max(16, Math.min(56, Math.round(height * 0.3)))}
      color={T.brandDark}
      style={{ opacity: 0.45 }}
    />
  );
  if (source) {
    const img = (
      <View
        style={[shape, { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {repli}
        <ImageCache
          source={source}
          onError={onError}
          resizeMode="cover"
          // Taille du cadre imposée : une photo du paquet (require) porte sa taille naturelle
          // (640 x 640), qui l'emporterait sur absoluteFill et la montrerait agrandie, coin haut-gauche.
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
        />
      </View>
    );
    return zoomable ? <Zoom source={source}>{img}</Zoom> : img;
  }
  return (
    <View
      style={[shape, { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {repli}
    </View>
  );
});

export default RecipeVisual;

/**
 * Vignette d'un ingrédient, à gauche de sa ligne. Sans photo (ou si elle ne charge pas) : rien du
 * tout, la ligne commence directement par le nom.
 */
export const IngredientThumb = memo(function IngredientThumb({ ingKey, size = 34, style }) {
  const mv = useManifestVersion();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const source = useMemo(() => remoteIngredientSource(ingKey), [ingKey, mv]);
  const [ko, setKo] = useState(false);
  useEffect(() => setKo(false), [source]);
  if (!source || ko) return null;
  return (
    <ImageCache
      source={source}
      onError={() => setKo(true)}
      resizeMode="cover"
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: T.subtle },
        style,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
});
