// Section de la recherche globale : titre, carte des résultats (4 au plus), lien « Voir tout ».
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MARCHE, TYPO, RAYON, ESPACE, TAILLES } from '../ui/marche';
import { creerStyles } from '../ui/apparence';

function SectionResultats({ titre, total, plus, libelleVoirTout, onVoirTout, children }) {
  return (
    <View style={s.section}>
      <View style={s.entete} accessibilityRole="header">
        <Text style={s.titre} numberOfLines={1}>
          {titre}
        </Text>
        {plus ? (
          <TouchableOpacity
            onPress={onVoirTout}
            style={s.voirTout}
            accessibilityRole="button"
            accessibilityLabel={libelleVoirTout}
          >
            <Text style={s.voirToutTxt} numberOfLines={1}>
              {libelleVoirTout}
            </Text>
          </TouchableOpacity>
        ) : (
          <Text style={s.total}>{total}</Text>
        )}
      </View>
      <View style={s.carte}>{children}</View>
    </View>
  );
}

export default memo(SectionResultats);

const s = creerStyles(() => ({
  section: { marginTop: ESPACE.xl },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TAILLES.icone,
    marginBottom: ESPACE.xs,
  },
  titre: { ...TYPO.corpsGras, fontSize: 17, color: MARCHE.ink, flexShrink: 1 },
  total: { ...TYPO.detail, color: MARCHE.muted },
  voirTout: { minHeight: TAILLES.icone, justifyContent: 'center', paddingStart: ESPACE.m },
  voirToutTxt: { ...TYPO.boutonPetit, color: MARCHE.terra },
  carte: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    overflow: 'hidden',
  },
}));
