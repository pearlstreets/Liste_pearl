// Puces de suggestions sous le champ d'ajout de Ma Liste : un appui ajoute l'article.
import React from 'react';
import { ScrollView, TouchableOpacity, Text, View } from 'react-native';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { TAILLES, RAYON, TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { creerStyles } from '../../components/ui/apparence';

export default function PucesSuggestions({ puces, titre, onChoisir, libelleAjouter }) {
  if (!Array.isArray(puces) || puces.length === 0) return null;
  return (
    <View style={styles.zone}>
      {titre ? (
        <Text style={styles.titre} numberOfLines={1}>
          {titre}
        </Text>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.rangee}
      >
        {puces.map((p) => (
          <TouchableOpacity
            key={`${p.source}:${p.name}`}
            onPress={() => onChoisir(p)}
            activeOpacity={0.8}
            style={styles.puce}
            accessibilityRole="button"
            accessibilityLabel={libelleAjouter(p.name)}
          >
            <Ionicons name="add" size={16} color={THEME.ink} />
            <Text style={styles.puceTxt} numberOfLines={1}>
              {p.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = creerStyles(() => ({
  zone: { marginTop: 12 },
  titre: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.muted,
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  rangee: { paddingRight: TAILLES.marge },
  puce: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.boutonPetit,
    maxWidth: 220,
    paddingLeft: 12,
    paddingRight: 16,
    marginRight: 8,
    borderRadius: RAYON.bouton,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  puceTxt: { ...TYPO.boutonPetit, color: THEME.ink, marginLeft: 4, flexShrink: 1 },
}));
