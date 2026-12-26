// Photo ronde d'un aliment, serrée sur l'aliment ; son émoji derrière quand il n'a pas (encore) de photo.
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { IngredientThumb } from '../RecipeVisual';

const SERRAGE = 1.3; // les photos montrent l'aliment dans une assiette : on coupe le vide autour

export default memo(function PhotoAliment({ cle, emoji, taille, bord = 3 }) {
  return (
    <View style={[s.rond, { width: taille, height: taille, borderRadius: taille / 2, borderWidth: bord }]}>
      <Text style={{ fontSize: taille * 0.5, lineHeight: taille * 0.64 }} allowFontScaling={false}>{emoji}</Text>
      <View style={[StyleSheet.absoluteFill, s.photo]}>
        <IngredientThumb ingKey={cle} size={Math.round(taille * SERRAGE)} />
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  rond: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  photo: { alignItems: 'center', justifyContent: 'center' },
});
