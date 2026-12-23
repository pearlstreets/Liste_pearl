// Jour de la bande « Mes repas » : même allure que les jours de Sport (nom au-dessus, rond dessous, bande pâle
// seulement pour aujourd'hui). Le rond montre la photo du plat du jour ; jour choisi = anneau foncé ; coche verte
// quand tous les repas du jour sont faits ; jour sans repas = petit point ; repas libre = icône couverts.
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import RecipeVisual from '../RecipeVisual';
import { A, MAX_FONT } from '../muscu/kit';

const PHOTO = 34;
// Anneau (2) et jour (2) autour de la photo : le rond garde la même taille, choisi ou non.
const CADRE = PHOTO + 8;

export default memo(function JourRepas({ d, label, a11y, recipe, prevu, fait, selected, today, alert, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(d)}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected, checked: !!fait }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[s.jour, today && s.jourAuj]}
    >
      <Text
        style={[s.nom, (selected || today) && s.nomOn]}
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_FONT}
      >
        {label}
      </Text>
      <View style={[s.cadre, selected && s.cadreOn]}>
        {recipe ? (
          <RecipeVisual recipe={recipe} height={PHOTO} round />
        ) : prevu ? (
          <View style={s.libre}>
            <Ionicons name="restaurant-outline" size={16} color={MARCHE.surAccent} />
          </View>
        ) : (
          <View style={s.point} />
        )}
        {fait ? (
          <View style={s.coche}>
            <Ionicons name="checkmark" size={11} color={SOMBRE ? MARCHE.surAccent : '#FFFFFF'} />
          </View>
        ) : null}
        {alert ? <View style={s.alerte} /> : null}
      </View>
    </TouchableOpacity>
  );
});

const s = creerStyles(() => ({
  jour: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 6, borderRadius: 14 },
  jourAuj: { backgroundColor: SOMBRE ? 'rgba(215,242,92,0.18)' : '#EEF8C4' },
  nom: { fontSize: 12, fontWeight: '600', color: A.muted, marginBottom: 6 },
  nomOn: { color: A.ink, fontWeight: '800' },
  // Rond verrouillé : largeur = hauteur, jamais étiré par la rangée.
  cadre: {
    width: CADRE,
    height: CADRE,
    minWidth: CADRE,
    flexShrink: 0,
    borderRadius: CADRE / 2,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cadreOn: { borderColor: A.ink },
  libre: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: PHOTO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.accent,
  },
  point: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: A.ring },
  coche: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: A.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: A.green,
  },
  alerte: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: A.card,
    backgroundColor: MARCHE.danger,
  },
}));
