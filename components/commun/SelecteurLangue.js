// Liste des 13 langues de l'app (premier lancement et Profil > Langue), design « liste claire »
// commun aux 4 apps (27/12/2026) : drapeau rectangulaire, nom d'origine, nom traduit en gris, rond à cocher.
// Aucune couleur figée au chargement du module.
import React, { memo, useCallback, useMemo } from 'react';
import { FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { MARCHE, TAILLES } from '../ui/marche';
import { THEME } from './theme';
import { LANGUAGES } from '../../lib/constants';

const DRAPEAUX = {
  fr: require('../../assets/drapeaux/fr.webp'),
  en: require('../../assets/drapeaux/gb.webp'),
  es: require('../../assets/drapeaux/es.webp'),
  zh: require('../../assets/drapeaux/cn.webp'),
  ar: require('../../assets/drapeaux/sa.webp'),
  de: require('../../assets/drapeaux/de.webp'),
  nl: require('../../assets/drapeaux/nl.webp'),
  it: require('../../assets/drapeaux/it.webp'),
  pt: require('../../assets/drapeaux/pt.webp'),
  ja: require('../../assets/drapeaux/jp.webp'),
  th: require('../../assets/drapeaux/th.webp'),
  sv: require('../../assets/drapeaux/se.webp'),
  ru: require('../../assets/drapeaux/ru.webp'),
};
const LOGO = require('../../assets/icon.png');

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

/** Langue déjà active en tête de liste, les autres dans leur ordre habituel. */
export function languesTriees(courante) {
  const enTete = (l) => estLangueCourante(courante, l.code, true);
  return [...LANGUAGES.filter(enTete), ...LANGUAGES.filter((l) => !enTete(l))];
}

/** Logo et titre centrés, au-dessus de la liste. */
export function TitreLangue({ titre }) {
  return (
    <View style={styles.entete}>
      <Image source={LOGO} style={styles.logo} accessibilityLabel="Pearl List" />
      <Text accessibilityRole="header" style={[styles.titre, { color: THEME.ink }]}>{titre}</Text>
    </View>
  );
}

const Ligne = memo(function Ligne({ langue, traduit, choisie, derniere, onChoisir }) {
  const onPress = useCallback(() => onChoisir(langue.code), [onChoisir, langue.code]);
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      style={[styles.ligne, { borderBottomColor: THEME.border }, derniere && styles.derniereLigne]}
      accessibilityRole="radio"
      accessibilityState={{ selected: choisie, checked: choisie }}
      accessibilityLabel={langue.label}
    >
      <Image source={DRAPEAUX[langue.code]} style={styles.drapeau} />
      <Text numberOfLines={1} style={[styles.nom, { color: THEME.ink }]}>{langue.label}</Text>
      {/* Masqué quand il répète le nom d'origine. */}
      <Text numberOfLines={1} style={[styles.nomTraduit, { color: THEME.muted }]}>{traduit !== langue.label ? traduit : ''}</Text>
      {choisie
        ? (
          <View style={[styles.coche, { backgroundColor: MARCHE.accent }]}>
            <Ionicons name="checkmark" size={17} color={MARCHE.surAccent} />
          </View>
        )
        : <View style={[styles.rond, { borderColor: MARCHE.caseVide }]} />}
    </TouchableOpacity>
  );
});

/**
 * courante : langue active à l'ouverture (en tête, l'ordre ne bouge pas quand on en choisit une autre).
 * estChoisie(code) -> bool ; onChoisir(code) ; t : textes dans la langue touchée.
 */
function SelecteurLangue({ courante, estChoisie, onChoisir, t, contentContainerStyle, style }) {
  const langues = useMemo(() => languesTriees(courante), [courante]);
  return (
    <FlatList
      style={style}
      data={langues}
      initialNumToRender={LANGUAGES.length}
      keyExtractor={(item) => item.code}
      contentContainerStyle={[styles.colonne, contentContainerStyle]}
      showsVerticalScrollIndicator={false}
      renderItem={({ item, index }) => (
        <Ligne
          langue={item}
          traduit={t(`choixLangue.${item.code}`, { defaultValue: '' })}
          choisie={!!estChoisie(item.code)}
          derniere={index === langues.length - 1}
          onChoisir={onChoisir}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  // La colonne suit la fenêtre et s'arrête à une largeur de lecture confortable (iPad, Mac).
  colonne: { width: '100%', maxWidth: 440 + 2 * TAILLES.marge, alignSelf: 'center', paddingHorizontal: TAILLES.marge, paddingBottom: 12 },
  entete: { alignItems: 'center', paddingHorizontal: TAILLES.marge, paddingBottom: 12 },
  logo: { width: 64, height: 64, borderRadius: 18 },
  titre: { fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center', marginTop: 14 },
  // Reste de gauche à droite même en arabe (drapeau à gauche, noms surtout latins).
  ligne: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 4, borderBottomWidth: 1 },
  derniereLigne: { borderBottomWidth: 0 },
  drapeau: { width: 30, height: 20, borderRadius: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.12)', marginEnd: 14 },
  nom: { fontSize: 16.5, fontWeight: '600' },
  nomTraduit: { flex: 1, textAlign: 'right', fontSize: 14, marginHorizontal: 12 },
  // Même vert vif que les boutons de l'app, en clair comme en sombre.
  coche: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rond: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, margin: 1 },
});

export default memo(SelecteurLangue);
