// Petits composants communs aux écrans Menus.
import React, { memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES } from './theme';
import { MARCHE } from '../ui/marche';

export const Chip = memo(function Chip({ label, on, onPress, icon, small }) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      hitSlop={{ top: small ? 6 : 2, bottom: small ? 6 : 2, left: 2, right: 2 }}
      style={[s.chip, small && s.chipSmall, on ? s.chipOn : s.chipOff]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={small ? 13 : 15}
          color={on ? '#fff' : T.muted}
          style={{ marginRight: 5 }}
        />
      ) : null}
      <Text
        style={[s.chipTxt, small && { fontSize: 12 }, on && { color: '#fff' }, { flexShrink: 1 }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
});

export const PrimaryButton = memo(function PrimaryButton({
  label,
  onPress,
  icon,
  disabled,
  loading,
  style,
  soft,
}) {
  const off = disabled || loading;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      style={[s.btn, soft ? s.btnSoft : s.btnOn, off && { opacity: 0.55 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={soft ? T.brand : '#fff'} />
      ) : (
        <>
          {icon ? (
            <Ionicons
              name={icon}
              size={19}
              color={soft ? T.brand : '#fff'}
              style={{ marginRight: 8 }}
            />
          ) : null}
          <Text
            style={[s.btnTxt, soft && { color: T.ink }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {label}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
});

export const GhostButton = memo(function GhostButton({ label, onPress, icon, danger }) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="button"
      style={s.ghost}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={16}
          color={danger ? T.danger : T.muted}
          style={{ marginRight: 6 }}
        />
      ) : null}
      <Text style={[s.ghostTxt, danger && { color: T.danger }]}>{label}</Text>
    </TouchableOpacity>
  );
});

export const RoundIcon = memo(function RoundIcon({
  name,
  onPress,
  color,
  bg,
  size = TAILLES.icone,
  label,
  active,
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
        },
        { backgroundColor: bg || (active ? MARCHE.noir : '#fff') },
        !bg && !active && { borderWidth: 1, borderColor: T.borderInput },
      ]}
    >
      <Ionicons name={name} size={size * 0.5} color={color || (active ? '#fff' : T.ink)} />
    </TouchableOpacity>
  );
});

export const Stepper = memo(function Stepper({
  value,
  onChange,
  min = 0,
  max = 12,
  step = 1,
  format,
  label,
  compact,
}) {
  const v = Number(value) || 0;
  return (
    <View style={s.stepper} accessibilityRole="adjustable" accessibilityLabel={label}>
      <TouchableOpacity
        onPress={() => onChange(Math.max(min, v - step))}
        style={[s.stepBtn, compact && s.stepBtnC, v <= min && { opacity: 0.4 }]}
        disabled={v <= min}
        hitSlop={6}
        accessibilityLabel="-"
      >
        <Ionicons name="remove" size={17} color={T.ink} />
      </TouchableOpacity>
      <Text style={[s.stepVal, compact && s.stepValC]}>{format ? format(v) : String(v)}</Text>
      <TouchableOpacity
        onPress={() => onChange(Math.min(max, v + step))}
        style={[s.stepBtn, compact && s.stepBtnC, v >= max && { opacity: 0.4 }]}
        disabled={v >= max}
        hitSlop={6}
        accessibilityLabel="+"
      >
        <Ionicons name="add" size={17} color={T.ink} />
      </TouchableOpacity>
    </View>
  );
});

// Pavés numériques iOS sans touche pour fermer le clavier : un bouton « OK » posé sur le champ lui-même.
const PAVES = ['number-pad', 'decimal-pad', 'numeric', 'phone-pad'];

export const Field = React.forwardRef(function Field(props, ref) {
  const pave = !props.multiline && PAVES.includes(props.keyboardType);
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={T.faint}
      {...(pave ? { returnKeyType: 'done', inputAccessoryViewButtonLabel: 'OK' } : null)}
      {...props}
      style={[s.input, props.style]}
    />
  );
});

export const SectionTitle = memo(function SectionTitle({ title, hint, right }) {
  return (
    <View style={s.sectionRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>{title}</Text>
        {hint ? <Text style={s.sectionHint}>{hint}</Text> : null}
      </View>
      {right || null}
    </View>
  );
});

export const Empty = memo(function Empty({ icon = 'restaurant-outline', title, text, action }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyBubble}>
        <Ionicons name={icon} size={36} color={T.brandDark} />
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      {text ? <Text style={s.emptyText}>{text}</Text> : null}
      {action || null}
    </View>
  );
});

export const Loading = memo(function Loading({ label }) {
  return (
    <View style={s.empty}>
      <ActivityIndicator size="large" color={T.brand} />
      {label ? <Text style={[s.emptyText, { marginTop: 14 }]}>{label}</Text> : null}
    </View>
  );
});

export const ErrorBox = memo(function ErrorBox({ text, onRetry, retryLabel }) {
  return (
    <View style={s.errBox}>
      <Ionicons name="alert-circle" size={20} color={T.danger} />
      <Text style={s.errTxt}>{text}</Text>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry}>
          <Text
            style={[s.errTxt, { color: T.ink, fontWeight: '700', textDecorationLine: 'underline' }]}
          >
            {retryLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

const s = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    height: TAILLES.boutonPetit,
    maxWidth: '100%',
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
    marginBottom: 8,
  },
  chipSmall: { paddingHorizontal: 11, height: 32 },
  chipOn: { backgroundColor: MARCHE.vert, borderColor: MARCHE.vert },
  chipOff: { backgroundColor: '#fff', borderColor: T.border },
  chipTxt: { fontSize: 14, fontWeight: '600', color: T.ink },
  btn: {
    height: TAILLES.bouton,
    borderRadius: TAILLES.rayonBouton,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOn: { backgroundColor: MARCHE.vert, ...T.shadowSm },
  btnSoft: { backgroundColor: '#fff', borderWidth: 1, borderColor: T.borderInput },
  // flexShrink : le libellé reste dans la marge intérieure (réduit par adjustsFontSizeToFit) au lieu de déborder.
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '600', flexShrink: 1 },
  ghost: {
    height: TAILLES.boutonPetit,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  ghostTxt: { color: T.muted, fontSize: 14, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    borderWidth: 1, borderColor: T.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Variante compacte (cartes de Ma semaine) : laisse la place au libellé « Remplacer ».
  stepBtnC: { width: 30, height: 30, borderRadius: 15 },
  stepValC: { minWidth: 24, marginHorizontal: 4, lineHeight: 30, fontSize: 15 },
  stepVal: { minWidth: 44, marginHorizontal: 8, textAlign: 'center', fontSize: 16, lineHeight: 34, fontWeight: '600', fontVariant: ['tabular-nums'], color: T.ink },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: TAILLES.rayonCarte,
    minHeight: TAILLES.champ,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: T.ink,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 24, marginBottom: 12 },
  sectionTitle: { fontFamily: SERIF, fontSize: 20, fontWeight: '600', color: T.ink },
  sectionHint: { fontSize: 13, color: T.muted, marginTop: 2 },
  empty: {
    // Prend la hauteur libre de l'écran : écrans vides centrés verticalement.
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  emptyBubble: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#fff',
    borderWidth: 1, borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: '600',
    color: T.ink,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: T.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
    lineHeight: 21,
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    backgroundColor: T.dangerSoft,
    borderRadius: TAILLES.rayonCarte,
    padding: 12,
    marginVertical: 8,
  },
  errTxt: { color: T.danger, fontSize: 14, fontWeight: '600', marginLeft: 8, flexShrink: 1 },
});
