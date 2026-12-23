// Bandeau « Programme recréé · Annuler » de la section Muscu : en bas de l'écran (au-dessus des onglets et de la
// barre système), 8 s. Il lit le dernier changement réversible du contexte (offerUndo) ; « Annuler » le défait.
import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMuscu } from './MuscuContext';
import { MARCHE, RAYON, TAILLES } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

export const UNDO_MS = 8000;

// Libellés par défaut (français) des changements réversibles.
const DEFAUTS = {
  mp_undoRecree: 'Programme recréé',
  mp_undoModele: 'Modèle appliqué',
  mp_undoRestaure: 'Programme restauré',
  mp_undoRetire: 'Exercice retiré',
  mp_undoSeanceRetiree: 'Séance retirée',
  mp_undoDuplique: 'Séance dupliquée',
  mp_undoJour: 'Jour changé',
  co_undo: 'Semaine enregistrée',
  mp_undoCmd_duree: 'Séance réglée à {{n}} min',
  mp_undoCmd_materiel: 'Séance du jour réglée sur ce matériel',
  mp_undoCmd_sans: 'Muscles laissés de côté cette semaine',
  mp_undoCmd_plus: 'Muscles prioritaires ajoutés',
};

/** bottom : hauteur à laisser libre sous le bandeau (barre d'onglets), sinon la barre système. */
export default function AnnulerToast({ bottom = 0 }) {
  const { undo, runUndo, clearUndo, t } = useMuscu();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!undo) return undefined;
    const id = setTimeout(clearUndo, UNDO_MS);
    return () => clearTimeout(id);
  }, [undo, clearUndo]);
  if (!undo) return null;
  const label = t('muscu.mp_annuler', 'Annuler');
  return (
    <View
      style={[s.undo, { bottom: Math.max(bottom, insets.bottom) + 12 }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Text style={s.txt} numberOfLines={2}>
        {t(`muscu.${undo.cle}`, { defaultValue: DEFAUTS[undo.cle] || '', ...undo.params })}
      </Text>
      <TouchableOpacity
        onPress={runUndo}
        style={s.btn}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      >
        <Text style={s.btnTxt} numberOfLines={1}>
          {label}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const s = creerStyles(() => ({
  undo: {
    position: 'absolute',
    left: TAILLES.marge,
    right: TAILLES.marge,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.ink,
    borderRadius: RAYON.carte,
    paddingLeft: 16,
    paddingRight: 4,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    zIndex: 50,
  },
  txt: { flex: 1, color: MARCHE.bg, fontSize: 14, fontWeight: '600', paddingVertical: 12 },
  btn: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, justifyContent: 'center' },
  btnTxt: { color: MARCHE.bg, fontSize: 14, fontWeight: '800', textDecorationLine: 'underline' },
}));
