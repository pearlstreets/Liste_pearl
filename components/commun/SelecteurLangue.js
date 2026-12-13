// Liste des 13 langues de l'app, partagée par le Profil (Langue, avec Confirmer)
// et la page de connexion (choix immédiat). Chaque écran garde son apparence :
// il passe ses styles de ligne. Aucune couleur figée au chargement du module.
import React, { memo, useCallback } from 'react';
import { FlatList, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { THEME } from './theme';
import { LANGUAGES } from '../../lib/constants';

/** Nom de la langue dans sa propre langue (« Français », « 日本語 »), sinon le code. */
export function nomLangue(code) {
  const l = LANGUAGES.find((x) => x.code === code);
  return l ? l.label : (code || '');
}

/** Drapeau de la langue, sinon un globe. */
export function drapeauLangue(code) {
  const l = LANGUAGES.find((x) => x.code === code);
  return l ? l.flag : '🌐';
}

/**
 * Vrai si `code` est la langue courante. `prefixe` : « fr-FR » compte pour « fr »
 * (comportement du Profil) ; sans, égalité stricte (page de connexion).
 */
export function estLangueCourante(courante, code, prefixe = false) {
  const c = typeof courante === 'string' ? courante : '';
  if (!c || !code) return false;
  return c === code || (prefixe && c.startsWith(code));
}

const Ligne = memo(function Ligne({ langue, choisie, onChoisir, styles, couleurCoche, tailleCoche }) {
  const onPress = useCallback(() => onChoisir(langue.code), [onChoisir, langue.code]);
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[styles.row, choisie && styles.rowOn]}
      accessibilityRole="radio"
      accessibilityState={{ selected: choisie }}
      accessibilityLabel={langue.label}
    >
      <Text style={styles.flag}>{langue.flag}</Text>
      <Text numberOfLines={1} style={[styles.label, choisie && styles.labelOn, { flex: 1 }]}>{langue.label}</Text>
      {choisie ? <Ionicons name="checkmark-circle" size={tailleCoche} color={couleurCoche || THEME.terra} /> : null}
    </TouchableOpacity>
  );
});

/**
 * estChoisie(code) -> bool ; onChoisir(code). styles : { row, rowOn, flag, label, labelOn }.
 */
function SelecteurLangue({ estChoisie, onChoisir, styles, couleurCoche, tailleCoche = 22, contentContainerStyle, style }) {
  const st = styles || {};
  return (
    <FlatList
      style={style}
      data={LANGUAGES}
      keyExtractor={(item) => item.code}
      contentContainerStyle={contentContainerStyle}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => (
        <Ligne
          langue={item}
          choisie={!!(estChoisie && estChoisie(item.code))}
          onChoisir={onChoisir}
          styles={st}
          couleurCoche={couleurCoche}
          tailleCoche={tailleCoche}
        />
      )}
    />
  );
}

export default memo(SelecteurLangue);
