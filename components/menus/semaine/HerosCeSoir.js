// Accueil Menus, section CE SOIR : héros sombre (même allure que celui de Muscu) avec la photo du plat, son nom,
// le temps et le prix, et UNE seule action pleine (Cuisiner, Reprendre ou Composer ma semaine). Un lien doux en
// dessous au besoin (Envie d'autre chose ?). children : contenu glissé avant le bouton (compteur de recettes).
import React, { memo, useEffect, useState } from 'react';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, RAYON, TAILLES } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import RecipeVisual from '../RecipeVisual';
import { MAX_FONT, useRangeeSens } from '../muscu/kit';
import { usePulsation } from '../muscu/useMouvementReduit';
import { cuisineEnCours } from '../../../lib/menus/menusElan';
import { leger } from '../../../lib/natif/haptique';

const BLANC = '#FFFFFF';
// Fond fixe des cartes sombres (style Muscu), même en thème sombre.
const FOND = '#3A4048'; // gris ardoise (16/12)
// Vignette ronde de la photo du plat.
const PHOTO = 76;
const BLANC_DOUX = 'rgba(255,255,255,0.72)';

/**
 * Cuisine commencée de cette recette (mode cuisine ou pas à pas, moins de 12 h) : 'cuisine', 'pasAPas' ou null.
 * Relu quand `cle` change (retour sur l'écran, plat changé).
 */
export function useCuisineEnCours(id, cle) {
  const [etat, setEtat] = useState(null);
  useEffect(() => {
    if (!id) {
      setEtat(null);
      return undefined;
    }
    let vivant = true;
    Promise.all([
      AsyncStorage.getItem(`menus.cuisineEnCours.${id}`).catch(() => null),
      AsyncStorage.getItem(`menus.pasAPas.${id}`).catch(() => null),
    ])
      .then(([cuisine, pasAPas]) => {
        if (vivant) setEtat(cuisineEnCours(id, { cuisine, pasAPas }));
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [id, cle]);
  return etat;
}

/** Bouton plein du héros (vert fluo, 56 de haut), pulsation douce si anime. */
const BoutonHeros = memo(function BoutonHeros({ label, icon, onPress, anime, disabled }) {
  const echelle = usePulsation(!!anime && !disabled, { haut: 1.02, periode: 1600 });
  const rangee = useRangeeSens();
  return (
    <Animated.View style={[s.boutonBloc, { transform: [{ scale: echelle }] }]}>
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={disabled}
        onPress={() => {
          try {
            leger();
          } catch {}
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        style={[s.bouton, rangee, disabled && { opacity: 0.5 }]}
      >
        {icon ? <Ionicons name={icon} size={20} color={MARCHE.surAccent} /> : null}
        <Text
          style={s.boutonTxt}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={MAX_FONT}
        >
          {label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
});

export default memo(function HerosCeSoir({
  recipe,
  ingredients,
  kicker,
  titre,
  sous,
  onOpen,
  action,
  lien,
  anime,
  children,
}) {
  const rangee = useRangeeSens();
  const Tete = onOpen ? TouchableOpacity : View;
  return (
    <View style={s.heros}>
      <View style={[s.halo, rangee ? { left: -60 } : { right: -60 }]} pointerEvents="none" />
      <Tete
        activeOpacity={0.85}
        onPress={onOpen}
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={[kicker, titre, sous].filter(Boolean).join('. ')}
      >
        <View style={[s.tete, rangee]}>
          <View style={s.texte}>
            {kicker ? (
              <Text style={s.kicker} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {kicker}
              </Text>
            ) : null}
            <Text
              style={[s.nom, kicker && s.nomSousKicker]}
              numberOfLines={2}
              maxFontSizeMultiplier={MAX_FONT}
            >
              {titre}
            </Text>
            {sous ? (
              <Text style={s.sous} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
                {sous}
              </Text>
            ) : null}
          </View>
          {recipe ? (
            <View style={s.photo}>
              <RecipeVisual recipe={recipe} ingredients={ingredients} height={PHOTO} round />
            </View>
          ) : null}
        </View>
      </Tete>
      {children}
      {action ? (
        <BoutonHeros
          label={action.label}
          icon={action.icon}
          onPress={action.onPress}
          disabled={action.disabled}
          anime={anime}
        />
      ) : null}
      {lien ? (
        <TouchableOpacity
          onPress={lien.onPress}
          activeOpacity={0.7}
          accessibilityRole="button"
          hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
          style={[s.lien, rangee]}
        >
          <Text style={s.lienTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            {lien.label}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={BLANC_DOUX} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  heros: {
    padding: ESPACE.l,
    borderRadius: 20,
    backgroundColor: FOND,
    overflow: 'hidden',
    borderWidth: SOMBRE ? 1 : 0,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  halo: {
    position: 'absolute',
    top: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: MARCHE.accent,
    opacity: 0.12,
  },
  tete: { flexDirection: 'row', alignItems: 'center', columnGap: ESPACE.m },
  texte: { flex: 1, minWidth: 0 },
  photo: {
    width: PHOTO + 6,
    height: PHOTO + 6,
    borderRadius: (PHOTO + 6) / 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: MARCHE.accent,
    overflow: 'hidden',
  },
  kicker: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: MARCHE.accent,
  },
  nom: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: BLANC,
  },
  // Sans étiquette (CE SOIR est déjà le titre de section), le nom ne garde pas d'écart au-dessus.
  nomSousKicker: { marginTop: ESPACE.xs },
  sous: {
    fontSize: 15,
    lineHeight: 21,
    color: BLANC_DOUX,
    marginTop: ESPACE.xs,
    fontVariant: ['tabular-nums'],
  },
  boutonBloc: { marginTop: ESPACE.m },
  bouton: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: ESPACE.s,
    paddingHorizontal: ESPACE.l,
  },
  boutonTxt: { flexShrink: 1, fontSize: 17, fontWeight: '800', color: MARCHE.surAccent },
  lien: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    minHeight: 40,
    marginTop: ESPACE.xs,
    columnGap: 4,
  },
  lienTxt: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: BLANC_DOUX },
}));
