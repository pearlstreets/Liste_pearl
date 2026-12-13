// Recherches récentes de la recherche globale : relancer d'un toucher, retirer une à une ou tout effacer.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MARCHE, TYPO, RAYON, ESPACE, TAILLES } from '../ui/marche';
import { creerStyles } from '../ui/apparence';

function RecherchesRecentes({ recents, t, onChoisir, onRetirer, onToutEffacer }) {
  return (
    <View style={s.bloc}>
      <View style={s.entete} accessibilityRole="header">
        <Text style={s.titre} numberOfLines={1}>
          {t('rechercheGlobale.recents')}
        </Text>
        <TouchableOpacity
          onPress={onToutEffacer}
          style={s.effacer}
          accessibilityRole="button"
          accessibilityLabel={t('rechercheGlobale.effacerRecents')}
        >
          <Text style={s.effacerTxt} numberOfLines={1}>
            {t('rechercheGlobale.effacerRecents')}
          </Text>
        </TouchableOpacity>
      </View>
      <View style={s.carte}>
        {recents.map((q, i) => (
          <View key={q} style={[s.ligne, i === recents.length - 1 && s.sansFilet]}>
            <TouchableOpacity
              onPress={() => onChoisir(q)}
              style={s.zone}
              accessibilityRole="button"
              accessibilityLabel={q}
            >
              <Ionicons name="time-outline" size={18} color={MARCHE.muted} />
              <Text style={s.texte} numberOfLines={1}>
                {q}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onRetirer(q)}
              style={s.retirer}
              accessibilityRole="button"
              accessibilityLabel={t('rechercheGlobale.retirerRecent', { q })}
            >
              <Ionicons name="close" size={18} color={MARCHE.muted} />
            </TouchableOpacity>
          </View>
        ))}
      </View>
    </View>
  );
}

export default memo(RecherchesRecentes);

const s = creerStyles(() => ({
  bloc: { marginTop: ESPACE.xl },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TAILLES.icone,
    marginBottom: ESPACE.xs,
  },
  titre: { ...TYPO.corpsGras, fontSize: 17, color: MARCHE.ink, flexShrink: 1 },
  effacer: { minHeight: TAILLES.icone, justifyContent: 'center', paddingStart: ESPACE.m },
  effacerTxt: { ...TYPO.boutonPetit, color: MARCHE.terra },
  carte: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    overflow: 'hidden',
  },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: MARCHE.border,
  },
  sansFilet: { borderBottomWidth: 0 },
  zone: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: ESPACE.l,
  },
  texte: { ...TYPO.corps, color: MARCHE.ink, marginStart: ESPACE.m, flexShrink: 1 },
  retirer: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: ESPACE.xs,
  },
}));
