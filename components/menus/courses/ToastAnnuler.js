// Bandeau « Fait · Annuler » posé en bas de son conteneur (au-dessus des onglets), sans bloquer l'écran dessous :
// message court, bouton « Annuler » de 44 pt. Disparaît seul après `duree` ms (onFin), ou au toucher d'Annuler
// (onAnnuler, puis onFin). Jamais d'exception : une annulation qui échoue ferme simplement le bandeau.
import React, { memo, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MARCHE, RAYON, TAILLES } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

export const DUREE_ANNULER = 8000;

export default memo(function ToastAnnuler({
  message,
  actionLabel,
  onAnnuler,
  onFin,
  duree,
  style,
}) {
  const fin = useRef(onFin);
  fin.current = onFin;
  useEffect(() => {
    const id = setTimeout(
      () => {
        if (fin.current) fin.current();
      },
      duree > 0 ? duree : DUREE_ANNULER
    );
    return () => clearTimeout(id);
  }, [message, duree]);
  return (
    <View style={[s.boite, style]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={s.txt} numberOfLines={2}>
        {message}
      </Text>
      {onAnnuler ? (
        <TouchableOpacity
          onPress={async () => {
            try {
              await onAnnuler();
            } catch {
              /* annulation impossible : le bandeau se ferme quand même */
            }
            if (fin.current) fin.current();
          }}
          style={s.btn}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Text style={s.btnTxt} numberOfLines={1}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  boite: {
    position: 'absolute',
    left: TAILLES.marge,
    right: TAILLES.marge,
    bottom: 12,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.ink,
    borderRadius: RAYON.carte,
    paddingLeft: 16,
    paddingRight: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    zIndex: 50,
  },
  txt: { flex: 1, color: MARCHE.bg, fontSize: 14, fontWeight: '600', paddingVertical: 12 },
  btn: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, justifyContent: 'center' },
  btnTxt: { color: MARCHE.bg, fontSize: 14, fontWeight: '800', textDecorationLine: 'underline' },
}));
