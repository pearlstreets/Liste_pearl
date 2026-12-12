// Bandeau « Article supprimé · Annuler » de Ma Liste (5 s), posé sous l'encoche.
import React from 'react';
import { View, TouchableOpacity, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAILLES, RAYON, TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { creerStyles } from '../../components/ui/apparence';

export const DUREE_ANNULATION_MS = 5000;

export default function ToastAnnuler({ annulable, libelleAnnuler, onFin }) {
  const insets = useSafeAreaInsets();
  React.useEffect(() => {
    if (!annulable) return undefined;
    const tm = setTimeout(() => onFin && onFin(), DUREE_ANNULATION_MS);
    return () => clearTimeout(tm);
  }, [annulable, onFin]);
  if (!annulable) return null;
  return (
    <View style={[styles.boite, { top: insets.top + 8 }]} accessibilityLiveRegion="polite">
      <TexteEquilibre style={styles.texte} numberOfLines={2}>
        {annulable.message}
      </TexteEquilibre>
      <TouchableOpacity
        onPress={() => {
          annulable.restaurer();
          onFin && onFin();
        }}
        activeOpacity={0.8}
        style={styles.bouton}
        accessibilityRole="button"
        accessibilityLabel={libelleAnnuler}
      >
        <Text style={styles.boutonTxt} numberOfLines={1}>
          {libelleAnnuler}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = creerStyles(() => ({
  boite: {
    position: 'absolute',
    left: TAILLES.marge,
    right: TAILLES.marge,
    zIndex: 9999,
    elevation: 6,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: RAYON.carte,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 6,
    ...THEME.shadow,
  },
  texte: { flex: 1, color: THEME.ink, fontSize: 14, fontWeight: '600', marginRight: 8 },
  bouton: {
    height: TAILLES.boutonPetit,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    backgroundColor: THEME.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boutonTxt: { ...TYPO.boutonPetit, color: THEME.card },
}));
