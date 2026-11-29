// Réglage « Rythme » de la séance Muscu : secondes par répétition, − plus lent, + plus rapide. Le choix est
// gardé par exercice sur l'appareil (lib/menus/muscuTempo.js) et partagé entre l'écran portrait et le lecteur.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A } from './kit';
import { useMuscu } from './MuscuContext';
import {
  TEMPO_MIN,
  TEMPO_MAX,
  loadTempos,
  saveTempo,
  stepTempo,
  tempoFor,
} from '../../../lib/menus/muscuTempo';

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

/** Pastille « Rythme  −  3 s  + ». */
export default function TempoControl({ value, onChange, style }) {
  const { t, fmt } = useMuscu();
  const btn = (dir, icon, label, off) => (
    <TouchableOpacity
      onPress={() => onChange(dir)}
      disabled={off}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      hitSlop={6}
      style={[s.btn, off && s.off]}
    >
      <Ionicons name={icon} size={16} color={A.ink} />
    </TouchableOpacity>
  );
  return (
    <View style={[s.row, style]}>
      <Text style={s.lab}>{t('muscu.tempo')}</Text>
      {btn(-1, 'remove', 'muscu.tempo_slower', value >= TEMPO_MAX)}
      <Text style={s.val}>{t('muscu.wk_sec', { n: fmt(value / 1000, 1) })}</Text>
      {btn(1, 'add', 'muscu.tempo_faster', value <= TEMPO_MIN)}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    height: 38,
    paddingLeft: 12,
    paddingRight: 4,
    borderRadius: 19,
    backgroundColor: A.card,
    shadowColor: A.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  lab: { fontSize: 13, fontWeight: '700', color: A.ink, marginRight: 8 },
  btn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: A.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.35 },
  val: {
    minWidth: 46,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: A.ink,
    fontVariant: ['tabular-nums'],
  },
});
