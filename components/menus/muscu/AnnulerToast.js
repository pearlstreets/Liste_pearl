// Bandeau « Programme recréé · Annuler » de la section Muscu : petite pastille blanche posée juste au-dessus des
// onglets, 4 s depuis le changement (revenir sur la page ne relance pas le délai), fermée aussi d'un appui.
// Il lit le dernier changement réversible du contexte (offerUndo) ; « Annuler » le défait.
import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMuscu } from './MuscuContext';
import { MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

export const UNDO_MS = 4000;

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

/** surOnglets : la page s'arrête déjà au-dessus de la barre d'onglets ; sinon la barre système est évitée. */
export default function AnnulerToast({ surOnglets = false }) {
  const { undo, runUndo, clearUndo, t } = useMuscu();
  const insets = useSafeAreaInsets();
  const opacite = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!undo) return undefined;
    const reste = Math.min(UNDO_MS, Math.max(0, UNDO_MS - (Date.now() - (undo.at || Date.now()))));
    opacite.setValue(0);
    const entree = Animated.timing(opacite, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' });
    entree.start();
    const id = setTimeout(clearUndo, reste);
    return () => {
      clearTimeout(id);
      entree.stop();
    };
  }, [undo, clearUndo, opacite]);
  if (!undo) return null;
  const label = t('muscu.mp_annuler', 'Annuler');
  return (
    <Animated.View
      style={[s.undo, { bottom: (surOnglets ? 0 : insets.bottom) + 10, opacity: opacite }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Text style={s.txt} numberOfLines={2} onPress={clearUndo} suppressHighlighting>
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
    </Animated.View>
  );
}

const s = creerStyles(() => ({
  undo: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '88%',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: 22,
    paddingLeft: 16,
    paddingRight: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    zIndex: 50,
  },
  txt: { flexShrink: 1, color: MARCHE.ink, fontSize: 14, fontWeight: '500', paddingVertical: 8 },
  btn: { minHeight: 42, minWidth: 44, paddingHorizontal: 12, justifyContent: 'center' },
  btnTxt: { color: MARCHE.ink, fontSize: 14, fontWeight: '800' },
}));
