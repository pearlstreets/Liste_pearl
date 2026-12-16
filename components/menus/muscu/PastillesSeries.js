// Séries de l'exercice en une rangée de pastilles rondes (écran de séance portrait) : échauffements, séries
// faites (coche), série en cours surlignée, séries à venir. Une pastille touchée ouvre la même correction sur
// place qu'avant (onPress fourni par l'écran) ; la série en cours n'est pas touchable.
// items : [{ key, n, state: 'done' | 'current' | 'todo' | 'warm' | 'warmTodo', label, open, onPress }].
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A, MARCHE } from './kit';
import { ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import PopCoche from '../../ui/anim/PopCoche';

const TAILLE = 34;

export default memo(function PastillesSeries({ items, t }) {
  return (
    <View style={s.rangee}>
      {items.map((it) => {
        const fait = it.state === 'done' || it.state === 'warm';
        const warm = it.state === 'warm' || it.state === 'warmTodo';
        const cur = it.state === 'current';
        const Conteneur = it.onPress ? TouchableOpacity : View;
        return (
          <Conteneur
            key={it.key}
            onPress={it.onPress}
            activeOpacity={0.75}
            accessible
            accessibilityRole={it.onPress ? 'button' : undefined}
            accessibilityLabel={it.label}
            accessibilityState={it.onPress ? { expanded: !!it.open } : { selected: cur }}
            style={[
              s.pastille,
              fait && s.fait,
              warm && s.warm,
              cur && s.cur,
              it.open && s.ouverte,
            ]}
          >
            {/* Toujours monté : la coche « pop » quand la série passe à faite. */}
            <PopCoche actif={fait}>
              {fait ? (
                <Ionicons name="checkmark" size={16} color={warm ? A.ink : MARCHE.surAccent} />
              ) : (
                <Text
                  style={[s.num, cur && s.numCur, warm && s.numWarm]}
                  maxFontSizeMultiplier={1.1}
                >
                  {warm ? t('muscu.sx.warm_short', 'É') : it.n}
                </Text>
              )}
            </PopCoche>
          </Conteneur>
        );
      })}
    </View>
  );
});

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: ESPACE.s },
  pastille: {
    width: TAILLE,
    height: TAILLE,
    borderRadius: TAILLE / 2,
    borderWidth: 1.5,
    borderColor: A.ring,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fait: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  warm: { backgroundColor: A.rest, borderColor: A.rest },
  cur: { borderColor: A.greenText, borderWidth: 3, backgroundColor: A.greenPale },
  ouverte: { borderColor: A.ink, borderWidth: 2 },
  num: { fontSize: 13, fontWeight: '700', color: A.muted, fontVariant: ['tabular-nums'] },
  numCur: { color: A.greenText, fontWeight: '800' },
  numWarm: { color: A.muted },
}));
