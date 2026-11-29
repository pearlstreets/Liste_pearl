// Briques visuelles de la section Muscu : mêmes couleurs que l'onglet Menus (thème Marché), une carte sombre
// pour l'action du jour, des cartes blanches à contour fin, des pastilles et une feuille du bas.
import React, { memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  InputAccessoryView,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, TAILLES, SERIF } from '../theme';
import { MARCHE } from '../../ui/marche';

export { T, TAILLES, SERIF, MARCHE };

/** Teinte douce et couleur franche de chaque groupe musculaire (étiquettes, barres). */
export const MUSCLE_TINT = {
  pectoraux: ['#FDECEC', '#D9534F'],
  dos: ['#E8F0FB', '#3B6FB6'],
  epaules: ['#FFF4E0', '#D98A1E'],
  biceps: ['#F1ECFB', '#7A5BC7'],
  triceps: ['#EAF6F6', '#2E8C8C'],
  quadriceps: ['#E8F6EA', '#237A2E'],
  ischios: ['#F5F0E6', '#8A6A35'],
  fessiers: ['#FCEBF3', '#C2477F'],
  mollets: ['#EEF2F5', '#55697A'],
  abdos: ['#FFF8D6', '#A88400'],
  cardio: ['#FFEDE5', '#E0592A'],
};
export const muscleColor = (m) => (MUSCLE_TINT[m] || ['#F1F4F0', T.muted])[1];

export const Card = ({ children, style }) => <View style={[k.card, style]}>{children}</View>;

/** Carte sombre de l'action principale (prochaine séance, séance en cours). */
export const Hero = ({ children, style }) => <View style={[k.hero, style]}>{children}</View>;

export const MuscleTag = memo(function MuscleTag({ muscle, label, small }) {
  const [bg, fg] = MUSCLE_TINT[muscle] || ['#F1F4F0', T.muted];
  return (
    <View style={[k.tag, { backgroundColor: bg }, small && k.tagSmall]}>
      <Text style={[k.tagTxt, { color: fg }, small && { fontSize: 11 }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
});

export const Pill = memo(function Pill({ label, icon, dark, style }) {
  return (
    <View style={[k.pill, dark && k.pillDark, style]}>
      {icon ? (
        <Ionicons
          name={icon}
          size={13}
          color={dark ? '#fff' : T.brandDark}
          style={{ marginRight: 4 }}
        />
      ) : null}
      <Text style={[k.pillTxt, dark && { color: '#fff' }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
});

export const Stat = memo(function Stat({ value, label, icon, color }) {
  return (
    <View style={k.stat}>
      {icon ? <Ionicons name={icon} size={18} color={color || T.brandDark} /> : null}
      <Text style={k.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={k.statLabel} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
});

export const Bar = memo(function Bar({ value, max, color = MARCHE.vert, height = 8, marks }) {
  const pct = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  return (
    <View style={[k.bar, { height, borderRadius: height / 2 }]}>
      <View style={{ width: `${pct * 100}%`, backgroundColor: color, borderRadius: height / 2 }} />
      {(marks || []).map((m) => (
        <View key={m} style={[k.mark, { left: `${Math.min(100, (m / max) * 100)}%` }]} />
      ))}
    </View>
  );
});

export const IconBtn = memo(function IconBtn({ name, onPress, label, dark, size = 40, color }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      activeOpacity={0.8}
      style={[
        k.iconBtn,
        { width: size, height: size, borderRadius: size / 2 },
        dark && { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
      ]}
    >
      <Ionicons name={name} size={size * 0.5} color={color || (dark ? '#fff' : T.ink)} />
    </TouchableOpacity>
  );
});

/** Rangée cliquable avec icône, titre, sous-titre et chevron. */
export const Row = memo(function Row({ icon, title, subtitle, right, onPress, tint }) {
  const Inner = (
    <View style={k.row}>
      {icon ? (
        <View style={[k.rowIcon, tint && { backgroundColor: tint }]}>
          <Ionicons name={icon} size={18} color={T.brandDark} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={k.rowTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={k.rowSub} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right !== undefined ? (
        right
      ) : onPress ? (
        <Ionicons name="chevron-forward" size={18} color={T.faint} />
      ) : null}
    </View>
  );
  return onPress ? (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button">
      {Inner}
    </TouchableOpacity>
  ) : (
    Inner
  );
});

/** Feuille qui monte du bas, avec poignée, titre et bouton fermer. */
export function Sheet({ visible, onClose, title, children, footer, full }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={k.backdrop} onPress={onClose} accessibilityLabel="close" />
        <View
          style={[
            k.sheet,
            full && { height: '88%' },
            { paddingBottom: Math.max(16, insets.bottom + 8) },
          ]}
        >
          <View style={k.handle} />
          <View style={k.sheetHead}>
            <Text style={k.sheetTitle} numberOfLines={2}>
              {title}
            </Text>
            <IconBtn name="close" onPress={onClose} size={34} label="close" />
          </View>
          <ScrollView
            style={full ? { flex: 1 } : { maxHeight: 520 }}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer || null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * Alert.alert(titre, texte, boutons) qui marche aussi sur le web (Alert y est muet) : confirmation du
 * navigateur, le bouton qui n'est pas « cancel » est appliqué sur OK.
 */
export function ask(title, text, buttons = []) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, text, buttons);
    return;
  }
  const ok = buttons.filter((b) => b && b.style !== 'cancel').pop();
  const cancel = buttons.find((b) => b && b.style === 'cancel');
  // eslint-disable-next-line no-alert
  const yes = typeof window !== 'undefined' && window.confirm(text ? `${title}\n\n${text}` : title);
  if (yes && ok && ok.onPress) ok.onPress();
  if (!yes && cancel && cancel.onPress) cancel.onPress();
}

/** Identifiant de la barre « OK » au-dessus du clavier (iOS : le pavé numérique n'a pas de touche pour fermer). */
export const KEYBOARD_DONE_ID = 'muscu-clavier-ok';

/** Barre « OK » au-dessus du clavier, iOS seulement (Android : touche de validation du clavier). */
export function KeyboardDoneBar({ label = 'OK' }) {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE_ID}>
      <View style={k.kbBar}>
        <TouchableOpacity
          onPress={() => Keyboard.dismiss()}
          hitSlop={10}
          accessibilityRole="button"
          style={k.kbBtn}
        >
          <Text style={k.kbTxt}>{label}</Text>
        </TouchableOpacity>
      </View>
    </InputAccessoryView>
  );
}

/** Propriétés à donner à chaque champ de saisie : barre « OK » (iOS) et touche « OK » (Android). */
export const keyboardDone = {
  inputAccessoryViewID: KEYBOARD_DONE_ID,
  returnKeyType: 'done',
  blurOnSubmit: true,
};

export const H2 = ({ children, right, style }) => (
  <View style={[k.h2Row, style]}>
    <Text style={k.h2}>{children}</Text>
    {right || null}
  </View>
);

/** Durée en secondes -> « 1:05 » ; avec heures -> « 1:02:05 ». */
export function clock(sec) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

export const k = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: T.border,
  },
  hero: {
    backgroundColor: MARCHE.noir,
    borderRadius: 24,
    padding: 20,
    overflow: 'hidden',
  },
  tag: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 6,
    marginBottom: 6,
  },
  tagSmall: { paddingHorizontal: 8, paddingVertical: 2 },
  tagTxt: { fontSize: 12, fontWeight: '700' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: T.brandSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6,
    marginBottom: 6,
  },
  pillDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
  pillTxt: { fontSize: 12, fontWeight: '700', color: T.brandDark },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 6, paddingHorizontal: 4 },
  statValue: { fontSize: 22, fontWeight: '800', color: T.ink, marginTop: 4 },
  statLabel: { fontSize: 11, color: T.muted, marginTop: 2, textAlign: 'center', lineHeight: 14 },
  bar: { backgroundColor: T.subtle, flexDirection: 'row', overflow: 'hidden' },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#fff' },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.borderInput,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowTitle: { fontSize: 15, fontWeight: '600', color: T.ink },
  rowSub: { fontSize: 13, color: T.muted, marginTop: 2, lineHeight: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,24,21,0.45)' },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: T.border,
    marginBottom: 8,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sheetTitle: { flex: 1, fontSize: 19, fontWeight: '800', color: T.ink, marginRight: 10 },
  h2Row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 26,
    marginBottom: 12,
  },
  kbBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    backgroundColor: '#F2F3F2',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: T.borderInput,
  },
  kbBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: MARCHE.noir,
  },
  kbTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  h2: { fontFamily: SERIF, fontSize: 21, fontWeight: '700', color: T.ink },
});
