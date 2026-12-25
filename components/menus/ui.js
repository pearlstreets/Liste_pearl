// Petits composants communs aux écrans Menus (socle visuel : voir le guide lot4-socle).
// Noms français = nouvelle API ; anciens noms (PrimaryButton, SectionTitle, Empty...) gardés en alias.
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
import { MARCHE, ESPACE, RAYON, TYPO, ETATS, rondNav, ICONE_NAV } from '../ui/marche';
import { Squelette, SqueletteLignes } from '../ui/Squelette';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import useT from './useT';

// Toast : import direct depuis components/ui/Toast (dépend des marges système, donc non ré-exporté ici).
export { Squelette, SqueletteLignes };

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
          size={small ? 13 : 16}
          color={on ? MARCHE.surAccent : T.muted}
          style={{ marginRight: small ? 4 : 8 }}
        />
      ) : null}
      <Text
        style={[s.chipTxt, small && { fontSize: 12 }, on && { color: MARCHE.surAccent }, { flexShrink: 1 }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
});

// Bouton : primaire (noir plein), secondaire (blanc bordé, `soft` ou variant="secondaire"),
// discret (sans fond, variant="discret"). Hauteur 50 (44 minimum garanti), libellé réduit plutôt que coupé.
export const PrimaryButton = memo(function PrimaryButton({
  label,
  onPress,
  icon,
  disabled,
  loading,
  style,
  soft,
  variant,
  accessibilityLabel,
  lignes = 1,
}) {
  const off = disabled || loading;
  // lignes > 1 : libellé centré, passe à la ligne puis se réduit un peu (0,85) plutôt que d'être coupé.
  const multi = lignes > 1;
  const v = variant || (soft ? 'secondaire' : 'primaire');
  const plein = v === 'primaire';
  const fond = v === 'primaire' ? s.btnOn : v === 'secondaire' ? s.btnSoft : s.btnDiscret;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={[s.btn, fond, off && { opacity: 0.55 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={plein ? MARCHE.surAccent : T.ink} />
      ) : (
        <>
          {icon ? (
            <Ionicons
              name={icon}
              size={18}
              color={plein ? MARCHE.surAccent : T.ink}
              style={{ marginRight: 8 }}
            />
          ) : null}
          <Text
            style={[s.btnTxt, !plein && { color: T.ink }, multi && s.btnTxtMulti]}
            numberOfLines={lignes}
            adjustsFontSizeToFit
            minimumFontScale={multi ? 0.85 : 0.75}
          >
            {label}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
});

export const Bouton = PrimaryButton;

export const GhostButton = memo(function GhostButton({ label, onPress, icon, danger }) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 2, bottom: 2, left: 4, right: 4 }}
      style={s.ghost}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={16}
          color={danger ? T.danger : T.muted}
          style={{ marginRight: 8 }}
        />
      ) : null}
      <Text style={[s.ghostTxt, danger && { color: T.danger }]} numberOfLines={1}>{label}</Text>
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
          flexShrink: 0,
        },
        { backgroundColor: bg || (active ? MARCHE.accent : MARCHE.second) },
        !bg && !active && { borderWidth: 1, borderColor: MARCHE.border },
      ]}
    >
      <Ionicons name={name} size={size * 0.5} color={color || (active ? MARCHE.surAccent : T.ink)} />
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
  const t = useT();
  const v = Number(value) || 0;
  // step : un nombre, ou (valeur, sens) => nombre (durées : le pas grandit avec la durée).
  const pas = (dir) => (typeof step === 'function' ? step(v, dir) : step);
  return (
    <View style={s.stepper} accessibilityRole="adjustable" accessibilityLabel={label}>
      <TouchableOpacity
        onPress={() => onChange(Math.max(min, v - pas(-1)))}
        style={[s.stepBtn, compact && s.stepBtnC, v <= min && { opacity: 0.4 }]}
        disabled={v <= min}
        hitSlop={compact ? 8 : 6}
        accessibilityRole="button"
        accessibilityLabel={label ? t('stepper.lessOf', { label }) : t('stepper.less')}
      >
        <Ionicons name="remove" size={compact ? 18 : 20} color={T.ink} />
      </TouchableOpacity>
      <Text style={[s.stepVal, compact && s.stepValC]} numberOfLines={1}>{format ? format(v) : String(v)}</Text>
      <TouchableOpacity
        onPress={() => onChange(Math.min(max, v + pas(1)))}
        style={[s.stepBtn, compact && s.stepBtnC, v >= max && { opacity: 0.4 }]}
        disabled={v >= max}
        hitSlop={compact ? 8 : 6}
        accessibilityRole="button"
        accessibilityLabel={label ? t('stepper.moreOf', { label }) : t('stepper.more')}
      >
        <Ionicons name="add" size={compact ? 18 : 20} color={T.ink} />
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
    <View style={s.sectionRow} accessibilityRole="header">
      <View style={{ flex: 1 }}>
        <Text style={s.sectionTitle} numberOfLines={1}>{title}</Text>
        {hint ? <TexteEquilibre style={s.sectionHint} numberOfLines={2}>{hint}</TexteEquilibre> : null}
      </View>
      {right || null}
    </View>
  );
});

export const EnteteSection = SectionTitle;

export const Empty = memo(function Empty({ icon = 'restaurant-outline', title, text, action }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyBubble}>
        <Ionicons name={icon} size={30} color={T.brandDark} />
      </View>
      <TexteEquilibre style={s.emptyTitle}>{title}</TexteEquilibre>
      {text ? <TexteEquilibre style={s.emptyText}>{text}</TexteEquilibre> : null}
      {action || null}
    </View>
  );
});

export const EtatVide = Empty;

/**
 * En-tête d'écran unique : flèche retour (écrans empilés, `onRetour`), titre 28 px, sous-titre facultatif, et à
 * droite une ou deux actions rondes ({ icon, label, onPress }) ; `label` sert d'accessibilityLabel (icône seule).
 * Pour les actions rares : une seule action « ⋯ » qui ouvre une feuille à libellés texte.
 */
export const EnTete = memo(function EnTete({ titre, sousTitre, onRetour, retourLabel, actions, compact, style }) {
  const liste = (Array.isArray(actions) ? actions : []).filter((a) => a && a.onPress);
  return (
    <View style={[s.enTete, style]}>
      {onRetour ? (
        <TouchableOpacity
          onPress={onRetour}
          style={[s.enTeteRetour, rondNav()]}
          accessibilityRole="button"
          accessibilityLabel={retourLabel}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
        </TouchableOpacity>
      ) : null}
      <View style={s.enTeteTextes}>
        <Text
          style={[s.enTeteTitre, compact && s.enTeteTitreCompact]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {titre}
        </Text>
        {sousTitre ? (
          <Text style={s.enTeteSous} numberOfLines={1}>
            {sousTitre}
          </Text>
        ) : null}
      </View>
      {liste.map((a, i) => (
        <View key={a.key || a.icon || i} style={i > 0 ? s.enTeteEcart : null}>
          <RoundIcon name={a.icon} label={a.label} onPress={a.onPress} color={a.color} />
        </View>
      ))}
    </View>
  );
});

export const Loading = memo(function Loading({ label }) {
  return (
    <View style={s.empty} accessibilityRole="progressbar" accessibilityState={{ busy: true }}>
      <ActivityIndicator size="large" color={T.brand} />
      {label ? <TexteEquilibre style={[s.emptyText, { marginTop: 16 }]}>{label}</TexteEquilibre> : null}
    </View>
  );
});

export const ErrorBox = memo(function ErrorBox({ text, onRetry, retryLabel }) {
  return (
    <View style={s.errBox} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={20} color={T.danger} />
      <TexteEquilibre style={[s.errTxt, { alignSelf: 'center' }]}>{text}</TexteEquilibre>
      {onRetry ? (
        <TouchableOpacity
          onPress={onRetry}
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={s.errRetry}
        >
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

// Carte : fond blanc, contour fin, sans ombre. `compact` réduit le remplissage ; `onPress` la rend touchable.
export const Carte = memo(function Carte({ children, onPress, compact, style, accessibilityLabel }) {
  const base = [s.carte, compact && s.carteCompacte, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={base}
    >
      {children}
    </TouchableOpacity>
  );
});

// Pastille d'état : neutre, succes, alerte, erreur, info, accent (texte AA sur fond doux), `plein` = noire.
export const Pastille = memo(function Pastille({ label, ton = 'neutre', icon, plein, style }) {
  const c = plein
    ? { texte: MARCHE.surAccent, fond: MARCHE.accent }
    : ton === 'neutre'
      ? { texte: T.muted, fond: T.subtle }
      : ton === 'accent'
        ? { texte: MARCHE.terraDark, fond: MARCHE.terraSoft }
        : ETATS[ton] || ETATS.info;
  return (
    <View style={[s.pastille, { backgroundColor: c.fond }, style]}>
      {icon ? <Ionicons name={icon} size={12} color={c.texte} style={{ marginRight: 4 }} /> : null}
      <Text style={[s.pastilleTxt, { color: c.texte }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
});

// Ligne d'information : icône, libellé (gauche), valeur (droite). Touchable (44 px) quand `onPress` est donné.
export const LigneInfo = memo(function LigneInfo({ icon, label, value, onPress, danger, last }) {
  const Cmp = onPress ? TouchableOpacity : View;
  return (
    <Cmp
      {...(onPress ? { onPress, activeOpacity: 0.7, accessibilityRole: 'button' } : null)}
      accessibilityLabel={value != null && value !== '' ? `${label} ${value}` : label}
      style={[s.ligne, !last && s.ligneSep]}
    >
      {icon ? <Ionicons name={icon} size={18} color={danger ? T.danger : T.muted} style={{ marginRight: ESPACE.m }} /> : null}
      <Text style={[s.ligneLabel, danger && { color: T.danger }]} numberOfLines={2}>
        {label}
      </Text>
      {value != null && value !== '' ? (
        <Text style={s.ligneValeur} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={T.muted} style={{ marginLeft: ESPACE.s }} /> : null}
    </Cmp>
  );
});

const s = creerStyles(() => ({
  carte: {
    backgroundColor: T.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    padding: ESPACE.l,
    marginBottom: ESPACE.m,
  },
  carteCompacte: { padding: ESPACE.m, marginBottom: ESPACE.s },
  pastille: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    height: 24,
    paddingHorizontal: ESPACE.s + 2,
    borderRadius: RAYON.pilule,
  },
  pastilleTxt: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: ESPACE.s },
  ligneSep: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
  ligneLabel: { ...TYPO.corps, color: T.ink, flex: 1 },
  ligneValeur: { ...TYPO.corpsGras, color: T.muted, marginLeft: ESPACE.s, maxWidth: '50%' },
  errRetry: { minHeight: 32, justifyContent: 'center', marginLeft: ESPACE.s },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ESPACE.l,
    height: 36,
    maxWidth: '100%',
    borderRadius: RAYON.puce,
    borderWidth: 1,
    marginRight: 8,
    marginBottom: 8,
  },
  chipSmall: { paddingHorizontal: ESPACE.m, height: 36 },
  chipOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  chipOff: { backgroundColor: MARCHE.card, borderColor: T.border },
  chipTxt: { ...TYPO.boutonPetit, color: T.ink },
  btn: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOn: { backgroundColor: MARCHE.accent },
  btnDiscret: { backgroundColor: 'transparent' },
  btnSoft: { backgroundColor: MARCHE.second, borderWidth: 1, borderColor: MARCHE.border },
  // flexShrink : le libellé reste dans la marge intérieure (réduit par adjustsFontSizeToFit) au lieu de déborder.
  btnTxt: { color: MARCHE.surAccent, ...TYPO.bouton, flexShrink: 1 },
  btnTxtMulti: { textAlign: 'center', lineHeight: 20 },
  ghost: {
    height: TAILLES.boutonPetit,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  ghostTxt: { color: T.muted, ...TYPO.boutonPetit },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: MARCHE.second,
    borderWidth: 1, borderColor: MARCHE.border,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Variante compacte (cartes de Ma semaine) : laisse la place au libellé « Remplacer ».
  stepBtnC: { width: 36, height: 36, borderRadius: 18 },
  stepValC: { minWidth: 24, marginHorizontal: 4, lineHeight: 30, fontSize: 15 },
  stepVal: { minWidth: 44, marginHorizontal: 8, textAlign: 'center', fontSize: 16, lineHeight: 34, fontWeight: '600', fontVariant: ['tabular-nums'], color: T.ink },
  input: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: RAYON.champ,
    minHeight: TAILLES.champ,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: T.ink,
  },
  enTete: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  enTeteRetour: { marginRight: 10 },
  enTeteTextes: { flex: 1, minWidth: 0 },
  enTeteTitre: { fontSize: 28, fontWeight: '800', color: T.ink, letterSpacing: -0.56, lineHeight: 34 },
  enTeteTitreCompact: { fontSize: 24, lineHeight: 30 },
  enTeteSous: { fontSize: 14, color: T.muted, fontWeight: '600', marginTop: 2 },
  enTeteEcart: { marginLeft: 8 },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: ESPACE.xl, marginBottom: ESPACE.m },
  sectionTitle: { fontSize: 20, fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.2, lineHeight: 28, color: T.ink },
  sectionHint: { fontSize: 13, color: T.muted, marginTop: 2 },
  empty: {
    // Prend la hauteur libre de l'écran : écrans vides centrés verticalement.
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 32,
  },
  emptyBubble: {
    width: 72,
    height: 72,
    borderRadius: 36,
    flexShrink: 0,
    backgroundColor: MARCHE.card,
    borderWidth: 1, borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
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
    padding: 16,
    marginVertical: 8,
  },
  errTxt: { color: T.danger, fontSize: 14, fontWeight: '600', marginLeft: 8, flexShrink: 1 },
}));
