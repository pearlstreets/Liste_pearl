// Réglage « Rythme » de la séance Muscu : secondes par répétition, boutons « Plus lent » et « Plus rapide »
// écrits en toutes lettres (un « + » pouvait se lire « plus de secondes »). Le choix est
// gardé par exercice sur l'appareil (lib/menus/muscuTempo.js) et partagé entre l'écran portrait et le lecteur.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { A } from './kit';
import { RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { useMuscu } from './MuscuContext';
import {
  TEMPO_MIN,
  TEMPO_MAX,
  loadTempos,
  saveTempo,
  stepTempo,
  tempoFor,
} from '../../../lib/menus/muscuTempo';
import { creerStyles } from '../../ui/apparence';

// Rythmes gardés, lus une fois et partagés par tous les écrans ouverts.
let cache = null;
const abonnes = new Set();
const diffuse = () => abonnes.forEach((f) => f(cache));

/** Rythme d'un exercice (ms) et changement d'un pas : dir > 0 plus rapide, dir < 0 plus lent. */
export function useTempo(ex) {
  const [saved, setSaved] = useState(cache || {});
  useEffect(() => {
    abonnes.add(setSaved);
    if (!cache)
      loadTempos().then((v) => {
        if (!cache) {
          cache = v;
          diffuse();
        }
      });
    return () => abonnes.delete(setSaved);
  }, []);
  const tempo = tempoFor(saved, ex);
  const id = ex && ex.id;
  const change = useCallback(
    (dir) => {
      if (!id) return;
      const next = stepTempo(tempo, dir);
      cache = { ...(cache || {}), [id]: next };
      diffuse();
      saveTempo(id, next);
    },
    [id, tempo]
  );
  return [tempo, change];
}

/** Pastille « Rythme  [Plus lent]  3 s/rép.  [Plus rapide] ». */
export default function TempoControl({ value, onChange, style }) {
  const { t, fmt } = useMuscu();
  const valTxt = t('muscu.seance_tempo_value', { n: fmt(value / 1000, 1) });
  const btn = (dir, label, off) => (
    <TouchableOpacity
      onPress={() => onChange(dir)}
      disabled={off}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${t('muscu.tempo')} : ${t(label)}`}
      accessibilityHint={valTxt}
      accessibilityState={{ disabled: !!off }}
      hitSlop={{ top: 7, bottom: 7, left: 3, right: 3 }}
      style={[s.btn, off && s.off]}
    >
      <Text style={s.btnTxt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {t(label)}
      </Text>
    </TouchableOpacity>
  );
  return (
    <View style={[s.row, style]}>
      <Text style={s.lab} maxFontSizeMultiplier={1.2}>
        {t('muscu.tempo')}
      </Text>
      {btn(-1, 'muscu.tempo_slower', value >= TEMPO_MAX)}
      <Text style={s.val} maxFontSizeMultiplier={1.1} accessibilityLiveRegion="polite">
        {valTxt}
      </Text>
      {btn(1, 'muscu.tempo_faster', value <= TEMPO_MIN)}
    </View>
  );
}

const s = creerStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    height: TAILLES.boutonPetit,
    paddingLeft: ESPACE.m,
    paddingRight: ESPACE.xs,
    borderRadius: RAYON.segment,
    backgroundColor: A.card,
    shadowColor: A.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  lab: { fontSize: 13, fontWeight: '700', color: A.ink, marginRight: 8 },
  btn: {
    flexDirection: 'row',
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.segmentInterieur,
    backgroundColor: A.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnTxt: { ...TYPO.boutonPetit, color: A.ink },
  off: { opacity: 0.35 },
  val: {
    minWidth: 58,
    paddingHorizontal: 6,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: A.ink,
    fontVariant: ['tabular-nums'],
  },
}));
