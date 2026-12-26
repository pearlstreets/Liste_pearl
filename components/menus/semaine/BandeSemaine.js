// Accueil Menus : bande sombre de 4 ronds (style Muscu) avec les chiffres de la semaine déjà calculés par
// l'écran : budget estimé (rond vert fluo), recettes, repas faits, articles à acheter. Chaque rond est
// verrouillé (largeur = hauteur), le chiffre se resserre au lieu de se couper. onPress facultatif par rond.
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { creerStyles } from '../../ui/apparence';
import { MARCHE, MAX_FONT, useRangeeSens } from '../muscu/kit';

const FOND = '#3A4048'; // gris ardoise (16/12)
const BLANC = '#FFFFFF';
const BLANC_DOUX = 'rgba(255,255,255,0.72)';
const ENCRE = '#14160A';
const ROND = 54;

/** Taille du chiffre selon sa longueur : un montant (« 62,07 € », « 102,50 € ») tient dans le rond sans être coupé. */
export function tailleValeur(valeur) {
  const n = String(valeur == null ? '' : valeur).replace(/[\u200e\u200f\u2066-\u2069]/g, '').length;
  if (n >= 9) return 9.5;
  if (n === 8) return 10.5;
  if (n === 7) return 12;
  if (n === 6) return 13.5;
  return 17;
}

/** items = [{ cle, valeur, label, a11y, avant (n'importe plus : tous les ronds sont vert fluo, 16/12), onPress }] */
export default memo(function BandeSemaine({ items, style }) {
  const rangee = useRangeeSens();
  const liste = (items || []).filter(Boolean);
  if (!liste.length) return null;
  return (
    <View style={[s.bande, rangee, style]}>
      {liste.map((it) => {
        const Bloc = it.onPress ? TouchableOpacity : View;
        return (
          <Bloc
            key={it.cle}
            style={s.case}
            activeOpacity={0.85}
            onPress={it.onPress}
            accessible
            accessibilityRole={it.onPress ? 'button' : 'text'}
            accessibilityLabel={it.a11y || `${it.valeur} ${it.label}`}
          >
            <View style={[s.rond, s.rondAvant]}>
              <Text
                style={[s.valeur, { color: ENCRE, fontSize: tailleValeur(it.valeur) }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={MAX_FONT}
              >
                {it.valeur}
              </Text>
            </View>
            <Text
              style={s.label}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={MAX_FONT}
            >
              {it.label}
            </Text>
          </Bloc>
        );
      })}
    </View>
  );
});

const s = creerStyles(() => ({
  bande: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: FOND,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginTop: 8,
  },
  case: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 2 },
  rond: {
    width: ROND,
    height: ROND,
    minWidth: ROND,
    borderRadius: ROND / 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  rondAvant: { backgroundColor: MARCHE.accent },
  valeur: { fontSize: 17, fontWeight: '800', color: BLANC, fontVariant: ['tabular-nums'] },
  label: { marginTop: 6, fontSize: 12, fontWeight: '700', color: BLANC_DOUX, textAlign: 'center' },
}));
