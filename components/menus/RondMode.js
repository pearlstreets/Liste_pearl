// Rond de filtre (icône dans un rond, libellé dessous, coche quand actif) : Recettes, « Envie d'autre
// chose ? » et « Remplacer ». FiltresRonds : la rangée Rapide / Équilibré / Facile et passeFiltres pour l'appliquer.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T } from './theme';
import { MARCHE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import { isBalanced } from '../../lib/menus/healthy';
import useT from './useT';

// Rond de mode rapide (Adapté à mon profil, Rapide, Équilibré, Facile) : icône dans un rond, libellé dessous.
const RondMode = memo(function RondMode({ icon, label, on, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={s.rond}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on }}
    >
      <View style={[s.cercle, on && s.cercleOn]}>
        <Ionicons name={icon} size={22} color={on ? '#14160A' : T.faint} />
        {on ? (
          <View style={s.coche}>
            <Ionicons name="checkmark" size={12} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
      <Text style={[s.txt, !on && s.txtOff]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
        {label}
      </Text>
    </TouchableOpacity>
  );
});

export default RondMode;

/** Filtres vides : { rapide: false, equilibre: false, facile: false }. */
export const FILTRES_VIDES = { rapide: false, equilibre: false, facile: false };

/** La recette passe-t-elle les filtres cochés ? Rapide = 20 min au plus, Facile = difficulté 1. */
export function passeFiltres(recipe, f, ingredients) {
  if (!recipe || !f) return true;
  if (f.rapide) {
    const n = Number(recipe.timeMin);
    if (!(Number.isFinite(n) && n > 0 && n <= 20)) return false;
  }
  if (f.facile && !(Number(recipe.difficulty) <= 1)) return false;
  if (f.equilibre) {
    try {
      if (!isBalanced(recipe, ingredients)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

/** Rangée Rapide / Équilibré / Facile ; value = { rapide, equilibre, facile }, onChange(nouvelle valeur). */
export const FiltresRonds = memo(function FiltresRonds({ value, onChange, style }) {
  const t = useT();
  const v = value || FILTRES_VIDES;
  const bascule = (k) => onChange({ ...v, [k]: !v[k] });
  return (
    <View style={[s.rangee, style]}>
      <RondMode icon="flash" label={t('tags.rapide')} on={v.rapide} onPress={() => bascule('rapide')} />
      <RondMode icon="nutrition" label={t('discover.balanced')} on={v.equilibre} onPress={() => bascule('equilibre')} />
      <RondMode icon="thumbs-up" label={t('recettesPlus.discover.easy', 'Facile')} on={v.facile} onPress={() => bascule('facile')} />
    </View>
  );
});

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 12 },
  rond: { flex: 1, alignItems: 'center', marginHorizontal: 4 },
  cercle: {
    width: 52,
    height: 52,
    minWidth: 52,
    borderRadius: 26,
    flexShrink: 0,
    // Éteint : rond gris clair, icône grise ; allumé : rond vert, icône noire et coche (demande du 16/12).
    backgroundColor: '#EEF0F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cercleOn: { backgroundColor: MARCHE.accent },
  coche: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#14160A',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  txtOff: { fontWeight: '500', color: T.muted },
  txt: {
    fontSize: 12,
    fontWeight: '700',
    color: T.ink,
    lineHeight: 15,
    marginTop: 6,
    textAlign: 'center',
  },
}));
