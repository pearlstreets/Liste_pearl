// Corps cliquable (face et dos) : on touche les muscles à développer en priorité. Dessiné en formes simples
// (View arrondies), sans dépendance : chaque zone est une case à cocher accessible avec le nom du muscle.
// Même champ que les anciennes puces : `value` = liste des muscles (focus de la fiche), vide = tout le corps.
import React, { memo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MARCHE, SERIF, RAYON, TYPO, ESPACE } from '../../ui/marche';
import {
  MAX_FOCUS_CORPS,
  CORPS_W,
  CORPS_H,
  SILHOUETTE as SIL,
  ZONES,
  basculerMuscle,
} from '../../../lib/menus/sport';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

export { MAX_FOCUS_CORPS };

// Repère de dessin : 180 x 380 (zones des muscles dans lib/menus/sport.js).
const W = CORPS_W;
const H = CORPS_H;
function CorpsCliquable({ value, onChange, t, width = 220, max = MAX_FOCUS_CORPS }) {
  const [face, setFace] = useState('face');
  const focus = Array.isArray(value) ? value : [];
  const k = width / W;
  const plein = focus.length >= max;
  const nom = (m) => t(`muscu.muscle_${m}`);
  const toucher = (m) => onChange(basculerMuscle(focus, m, max));
  const box = (x, y, w, h, r) => ({
    position: 'absolute',
    left: x * k,
    top: y * k,
    width: w * k,
    height: h * k,
    borderRadius: r * k,
  });

  return (
    <View style={s.wrap}>
      <View style={s.faces} accessibilityRole="tablist">
        {['face', 'dos'].map((f) => {
          const on = f === face;
          return (
            <TouchableOpacity
              key={f}
              onPress={() => setFace(f)}
              activeOpacity={0.85}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[s.faceBtn, on && s.faceOn]}
            >
              <Text style={[s.faceTxt, on && s.faceTxtOn]}>{t(`muscu.sp_corps_${f}`)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={{ width: W * k, height: H * k, alignSelf: 'center' }}>
        {SIL.map(([x, y, w, h, r], i) => (
          <View key={`s${i}`} pointerEvents="none" style={[box(x, y, w, h, r), s.sil]} />
        ))}
        {(ZONES[face] || []).map(([m, x, y, w, h, r], i) => {
          const on = focus.includes(m);
          const off = !on && plein;
          return (
            <TouchableOpacity
              key={`${face}${i}`}
              onPress={() => toucher(m)}
              activeOpacity={0.7}
              hitSlop={4}
              accessibilityRole="checkbox"
              accessibilityLabel={nom(m)}
              accessibilityState={{ checked: on, disabled: off }}
              accessibilityHint={off ? t('muscu.sp_corps_max', { n: max }) : undefined}
              style={[box(x, y, w, h, r), s.zone, on && s.zoneOn, off && s.zoneOff]}
            />
          );
        })}
      </View>

      <View style={s.chips}>
        <TouchableOpacity
          onPress={() => onChange([])}
          activeOpacity={0.85}
          accessibilityRole="radio"
          accessibilityState={{ selected: !focus.length }}
          style={[s.chip, !focus.length && s.chipOn]}
        >
          <Text style={[s.chipTxt, !focus.length && s.chipTxtOn]}>{t('muscu.pf2_focusAll')}</Text>
        </TouchableOpacity>
        {focus.map((m) => (
          <TouchableOpacity
            key={m}
            onPress={() => toucher(m)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={t('muscu.sp_corps_retirer', { muscle: nom(m) })}
            style={[s.chip, s.chipOn]}
          >
            <Text style={[s.chipTxt, s.chipTxtOn]}>{nom(m)}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TexteEquilibre style={s.hint}>
        {plein ? t('muscu.sp_corps_max', { n: max }) : t('muscu.sp_corps_hint', { n: max })}
      </TexteEquilibre>
    </View>
  );
}

export default memo(CorpsCliquable);

const s = creerStyles(() => ({
  wrap: { marginTop: 4 },
  faces: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: MARCHE.subtle,
    borderRadius: RAYON.segment,
    padding: ESPACE.xs,
    marginBottom: ESPACE.l,
  },
  faceBtn: {
    minWidth: 92,
    height: 36,
    borderRadius: RAYON.segmentInterieur,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOn: { backgroundColor: MARCHE.card, borderWidth: 1, borderColor: MARCHE.border },
  faceTxt: { ...TYPO.boutonPetit, color: MARCHE.muted },
  faceTxtOn: { color: MARCHE.ink },
  sil: { backgroundColor: MARCHE.subtle },
  zone: { backgroundColor: MARCHE.anneau, borderWidth: 1, borderColor: MARCHE.card },
  zoneOn: { backgroundColor: MARCHE.noir },
  zoneOff: { opacity: 0.55 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: ESPACE.l, justifyContent: 'center' },
  chip: {
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
    margin: 4,
  },
  chipOn: { borderColor: MARCHE.terra },
  chipTxt: { ...TYPO.boutonPetit, color: MARCHE.muted },
  chipTxtOn: { color: MARCHE.ink, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 18, color: MARCHE.faint, textAlign: 'center', marginTop: 8 },
}));
