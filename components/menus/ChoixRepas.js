// Repas à préparer : Petit-déjeuner, Midi, Soir, un ou plusieurs, comme le choix muscu ou yoga. Un appui règle toute
// la semaine ; le jour par jour reste dans « Mes repas ». Dessous, le nombre de repas par jour.
import React, { useCallback, useMemo } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { REPAS_PRIS } from '../../lib/menus/needs';
import { creneauxDuRepas, repasPrevu, repasParJour } from '../../lib/menus/accueil';
import { MARCHE, RAYON } from '../ui/marche';
import { creerStyles } from '../ui/apparence';

const ICONES = { matin: 'cafe-outline', midi: 'sunny-outline', soir: 'moon-outline' };

/** « 2 repas par jour » ; « 1-2 repas par jour » quand les jours diffèrent. */
export const texteRepasParJour = (t, n) => (n === '1' ? t('ici.unRepas') : t('muscu.pf2_mealsN', { n }));

const ChoixRepas = React.memo(function ChoixRepas({ profile, onChange, t, disabled, style }) {
  const n = useMemo(() => repasParJour(profile), [profile]);
  const toucher = useCallback(
    (slot) => {
      const patch = creneauxDuRepas(profile, slot);
      if (patch) onChange(patch);
    },
    [profile, onChange]
  );
  return (
    <View style={style}>
      <View style={s.rangee} accessibilityLabel={t('muscu.meals')}>
        {REPAS_PRIS.map((slot) => {
          const on = repasPrevu(profile, slot);
          return (
            <Pressable
              key={slot}
              disabled={disabled}
              onPress={() => toucher(slot)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !!disabled }}
              accessibilityLabel={t(slot === 'matin' ? 'meals.breakfast' : `slot.${slot}`)}
              style={[s.choix, on && s.choixOn]}
            >
              <Ionicons name={ICONES[slot]} size={18} color={on ? MARCHE.surAccent : MARCHE.ink} />
              <Text
                style={[s.texte, on && { color: MARCHE.surAccent }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                maxFontSizeMultiplier={1.2}
              >
                {t(slot === 'matin' ? 'meals.breakfast' : `slot.${slot}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.compte} accessibilityLiveRegion="polite">
        {texteRepasParJour(t, n)}
      </Text>
    </View>
  );
});

export default ChoixRepas;

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', marginHorizontal: -3 },
  choix: {
    flex: 1,
    minHeight: 56,
    marginHorizontal: 3,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.card,
  },
  choixOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  texte: { fontSize: 13, fontWeight: '600', color: MARCHE.ink, marginTop: 2 },
  compte: { fontSize: 15, fontWeight: '700', color: MARCHE.ink, textAlign: 'center', marginTop: 8 },
}));
