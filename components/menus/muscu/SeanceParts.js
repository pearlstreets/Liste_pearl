// Pièces de l'écran de séance (WorkoutScreen) : bandeau de repos fixe en haut, boutons − / + de charge et de
// répétitions (saisie directe en touchant le chiffre), puces d'effort « Facile / Bien / Dur », ligne de série
// (touchée : corrigée sur place) et bandeau « Annuler » de 10 s.
import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Vibration } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import RepeatButton from '../../ui/RepeatButton';
import { A, TYPE, RingTimer, keyboardDone } from './kit';
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { jouerSon } from '../../../lib/natif/sons';

/** Saisie de charge : « 62,5 » -> 62.5 ; vide -> null ; impossible -> undefined. */
export const parseKg = (txt) => {
  const brut = String(txt).replace(',', '.').trim();
  if (brut === '') return null;
  const v = Number(brut);
  return Number.isFinite(v) && v >= 0 && v <= 1000 ? Math.round(v * 10) / 10 : undefined;
};
/** Saisie de répétitions (jusqu'à 100) ou de secondes (jusqu'à 600). */
export const parseReps = (txt, max = 100) => {
  const brut = String(txt).trim();
  if (brut === '') return null;
  const v = Number(brut);
  return Number.isInteger(v) && v >= 1 && v <= max ? v : undefined;
};

/** Secondes -> « 1:05 ». */
const mmss = (sec) => {
  const v = Math.max(0, Math.ceil(sec));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
};

/**
 * Bandeau de repos, fixé sous l'en-tête (toujours visible) : anneau, temps restant, suite, −15 s / +15 s /
 * Passer. Vibre à la fin (heure de fin : juste même après un verrouillage). children : puces d'effort.
 * sansChrono : temps restant et suite déjà montrés par l'écran (chrono et colonne des étapes), seulement
 * les boutons.
 */
export const RestBand = memo(function RestBand({ rest, next, onAdd, onSkip, onDone, t, children, sansChrono, style }) {
  const [now, setNow] = useState(Date.now());
  const fini = useRef(false);
  // Repos en pause (rest.gel : ms restantes figées) : aucune horloge, jamais de fin.
  const gele = rest.gel != null;
  useEffect(() => {
    fini.current = false;
    if (gele) return undefined;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      if (!fini.current && n >= rest.end) {
        fini.current = true;
        try {
          Vibration.vibrate([0, 300, 150, 300]);
        } catch {}
        // fin du repos : ding-ding (aucune voix sur l'écran portrait)
        jouerSon('fin_repos');
        onDone();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [rest.end, onDone, gele]);
  const left = Math.max(0, (gele ? rest.gel : rest.end - now) / 1000);
  return (
    <View style={[s.band, style]} accessibilityLiveRegion="polite">
      <View style={s.bandRow}>
        {sansChrono ? null : (
          <RingTimer progress={left / Math.max(1, rest.total)} size={44} thickness={5}>
            <Ionicons name="timer-outline" size={18} color={A.ink} />
          </RingTimer>
        )}
        <View style={s.bandMid}>
          {sansChrono ? null : (
            <Text style={s.bandTime} maxFontSizeMultiplier={1.1}>
              {mmss(left)}
            </Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => onAdd(-15)}
          accessibilityRole="button"
          accessibilityLabel={t('muscu.sx.minus15', '−15 s')}
          hitSlop={6}
          style={s.bandBtn}
        >
          <Text style={s.bandBtnTxt} maxFontSizeMultiplier={1.2}>
            {t('muscu.sx.minus15', '−15 s')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onAdd(15)}
          accessibilityRole="button"
          accessibilityLabel={t('muscu.av_wk_plus15')}
          hitSlop={6}
          style={s.bandBtn}
        >
          <Text style={s.bandBtnTxt} maxFontSizeMultiplier={1.2}>
            {t('muscu.av_wk_plus15')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onSkip}
          accessibilityRole="button"
          accessibilityLabel={t('muscu.wk_rest_skip')}
          hitSlop={6}
          style={[s.bandBtn, s.bandSkip]}
        >
          <Text
            style={[s.bandBtnTxt, { color: MARCHE.surAccent }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            {t('muscu.wk_rest_skip')}
          </Text>
        </TouchableOpacity>
      </View>
      {/* Ce qui suit, sur toute la largeur (deux lignes au plus) : jamais coupé par les boutons. */}
      {sansChrono ? null : (
        <Text style={s.bandNext} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {next ? t('muscu.av_wk_rest_then', { next }) : t('muscu.sx.rest', 'Repos')}
        </Text>
      )}
      {children}
    </View>
  );
});

const EFFORTS = [
  ['easy', 'muscu.sx.easy', 'Facile'],
  ['ok', 'muscu.sx.ok', 'Bien'],
  ['hard', 'muscu.sx.hard', 'Dur'],
];

/** Puces d'effort ressenti : un toucher note, retoucher la même efface. label facultatif à gauche. */
export const EffortChips = memo(function EffortChips({ value, onPick, t, label, style }) {
  return (
    <View style={[s.effRow, style]}>
      {label ? (
        <Text style={s.effLab} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {label}
        </Text>
      ) : null}
      {EFFORTS.map(([k, key, def]) => {
        const on = value === k;
        return (
          <TouchableOpacity
            key={k}
            onPress={() => onPick(on ? null : k)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            hitSlop={4}
            style={[s.eff, on && s.effOn]}
          >
            <Text
              style={[s.effTxt, on && { color: MARCHE.surAccent }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {t(key, def)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

/** Libellé d'un effort (« Facile »), '' sans effort. */
export const effortLabel = (t, e) => {
  const f = EFFORTS.find((x) => x[0] === e);
  return f ? t(f[1], f[2]) : '';
};

/**
 * Grand bouton − / + avec le chiffre au milieu, modifiable au clavier. Appui long : répète.
 * Props : label, value (nombre), display (texte affiché), unit, onStep(dir), onSubmit(nombre), parse, decimal,
 * big (carte de la série en cours : plus grand, pleine largeur).
 */
export function Stepper({ label, value, display, unit, onStep, onSubmit, parse, decimal, big, sansTitre, t }) {
  const [txt, setTxt] = useState(display);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setTxt(display);
  }, [display, focus]);
  const commit = () => {
    setFocus(false);
    const v = parse(txt);
    if (v !== undefined && v !== null && v !== value) onSubmit(v);
    else setTxt(display);
  };
  const size = big ? 52 : 40;
  return (
    <View style={big || sansTitre ? null : s.stepCol}>
      {sansTitre ? null : (
        <Text style={s.stepLab} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {label}
        </Text>
      )}
      <View style={s.stepRow}>
        <RepeatButton
          onPress={() => onStep(-1)}
          onLongAction={() => onStep(-1)}
          accessibilityLabel={t('muscu.sx.less', 'Moins')}
          style={[s.stepBtn, { width: size, height: size, borderRadius: RAYON.bouton }]}
        >
          <Ionicons name="remove" size={big ? 26 : 20} color={A.ink} />
        </RepeatButton>
        <View style={s.stepMid}>
          <TextInput
            {...keyboardDone}
            value={txt}
            onChangeText={setTxt}
            onFocus={() => setFocus(true)}
            onBlur={commit}
            onSubmitEditing={commit}
            keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
            maxLength={decimal ? 6 : 3}
            selectTextOnFocus
            returnKeyType="done"
            accessibilityLabel={label}
            maxFontSizeMultiplier={1.1}
            style={[s.stepInput, big && s.stepInputBig]}
          />
          {unit ? (
            <Text style={s.stepUnit} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {unit}
            </Text>
          ) : null}
        </View>
        <RepeatButton
          onPress={() => onStep(1)}
          onLongAction={() => onStep(1)}
          accessibilityLabel={t('muscu.sx.more', 'Plus')}
          style={[s.stepBtn, { width: size, height: size, borderRadius: RAYON.bouton }]}
        >
          <Ionicons name="add" size={big ? 26 : 20} color={A.ink} />
        </RepeatButton>
      </View>
    </View>
  );
}

/**
 * Ligne d'une série dans la liste de l'exercice : numéro (coche si faite), charge x répétitions, effort.
 * state : 'done' | 'current' | 'todo' | 'warm' (échauffement fait) | 'warmTodo'. Touchée : onPress.
 */
export const SetRow = memo(function SetRow({ n, text, state, effort, open, onPress, t }) {
  const done = state === 'done' || state === 'warm';
  const warm = state === 'warm' || state === 'warmTodo';
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded: !!open }}
      style={[s.setRow, state === 'current' && s.setRowCur]}
    >
      <View style={[s.setNum, done && s.setNumDone, warm && s.setNumWarm]}>
        {done ? (
          <Ionicons name="checkmark" size={14} color={warm ? A.ink : MARCHE.surAccent} />
        ) : (
          <Text style={s.setNumTxt} maxFontSizeMultiplier={1.1}>
            {warm ? t('muscu.sx.warm_short', 'É') : n}
          </Text>
        )}
      </View>
      <Text
        style={[s.setTxt, state === 'todo' && { color: A.muted }, warm && s.setTxtWarm]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
      >
        {text}
      </Text>
      {effort ? (
        <Text style={s.setEff} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {effort}
        </Text>
      ) : null}
      {onPress ? (
        <Ionicons
          name={open ? 'chevron-up' : 'create-outline'}
          size={16}
          color={A.faint}
          style={{ marginLeft: 6 }}
        />
      ) : null}
    </TouchableOpacity>
  );
});

/** Bandeau « Annuler » en bas, 10 s (ou jusqu'au suivant). toast : { id, msg, onUndo } ou null. */
export function UndoToast({ toast, onHide, bottom, t }) {
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(onHide, toast.ms || 10000);
    return () => clearTimeout(id);
  }, [toast, onHide]);
  if (!toast) return null;
  return (
    <View style={[s.toast, { bottom }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={s.toastTxt} numberOfLines={2} maxFontSizeMultiplier={1.2}>
        {toast.msg}
      </Text>
      {toast.onUndo ? (
        <TouchableOpacity
          onPress={() => {
            onHide();
            toast.onUndo();
          }}
          accessibilityRole="button"
          hitSlop={8}
          style={s.toastBtn}
        >
          <Text style={s.toastBtnTxt} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {t('muscu.sx.undo', 'Annuler')}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  band: {
    marginHorizontal: TAILLES.marge,
    marginBottom: ESPACE.s,
    paddingVertical: ESPACE.s,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.carte,
    backgroundColor: A.greenPale,
  },
  bandRow: { flexDirection: 'row', alignItems: 'center' },
  bandMid: { flex: 1, marginLeft: ESPACE.m, marginRight: ESPACE.xs },
  bandTime: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '800',
    color: A.ink,
    fontVariant: ['tabular-nums'],
  },
  bandNext: { ...TYPE.small, marginTop: ESPACE.xs },
  bandBtn: {
    height: 36,
    minWidth: 44,
    paddingHorizontal: ESPACE.s,
    borderRadius: RAYON.puce,
    backgroundColor: A.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: A.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  bandSkip: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  bandBtnTxt: { ...TYPO.boutonPetit, fontSize: 13, color: A.ink, fontVariant: ['tabular-nums'] },
  effRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: ESPACE.s,
    rowGap: 6,
  },
  effLab: { ...TYPE.label, marginRight: ESPACE.s, flexShrink: 1 },
  eff: {
    height: 32,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: A.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: A.line,
    justifyContent: 'center',
    marginRight: 6,
  },
  effOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  effTxt: { ...TYPO.boutonPetit, fontSize: 13, color: A.ink },
  stepCol: { flex: 1 },
  stepLab: { ...TYPE.label, marginBottom: 6 },
  stepRow: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: A.card,
    borderWidth: 1,
    borderColor: A.line,
  },
  stepMid: { flex: 1, alignItems: 'center', justifyContent: 'center', minWidth: 0 },
  stepInput: {
    minWidth: 48,
    paddingVertical: 2,
    paddingHorizontal: 2,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: A.ink,
    fontVariant: ['tabular-nums'],
  },
  stepInputBig: { fontSize: 28, letterSpacing: -0.8 },
  stepUnit: { ...TYPE.label, marginTop: -2 },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: ESPACE.s,
    borderRadius: RAYON.petit,
  },
  setRowCur: { backgroundColor: A.greenPale },
  setNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: A.ring,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ESPACE.m,
  },
  setNumDone: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  setNumWarm: { backgroundColor: A.rest, borderColor: A.rest },
  setNumTxt: { fontSize: 12, fontWeight: '700', color: A.muted },
  setTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: A.ink, fontVariant: ['tabular-nums'] },
  setTxtWarm: { color: A.muted, fontWeight: '500' },
  setEff: { ...TYPE.label, marginLeft: ESPACE.s },
  toast: {
    position: 'absolute',
    left: TAILLES.marge,
    right: TAILLES.marge,
    minHeight: TAILLES.boutonPetit + 4,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: ESPACE.s,
    paddingLeft: ESPACE.l,
    paddingRight: ESPACE.s,
    borderRadius: RAYON.carte,
    backgroundColor: A.ink,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  toastTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: A.bg },
  toastBtn: {
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: MARCHE.accent,
    justifyContent: 'center',
    marginLeft: ESPACE.s,
  },
  toastBtnTxt: { ...TYPO.boutonPetit, color: MARCHE.surAccent },
}));
