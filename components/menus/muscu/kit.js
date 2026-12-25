// Kit visuel « Atelier Vert » de la section Muscu : fond crème, cartes blanches très arrondies, vert profond
// en dégradé pour l'action du jour, boutons pleins noirs ou blancs, pastilles et feuille du bas.
import React, { memo, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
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
  ImageBackground,
  I18nManager,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, TAILLES, SERIF, RAYON, TYPO, ESPACE } from '../theme';
import { MARCHE, rondNav, ICONE_NAV } from '../../ui/marche';
import { SOMBRE, surChangementTheme, creerStyles, selonMode } from '../../ui/apparence';
import useT from '../useT';
import { langueEstRTL } from '../../../lib/sensEcriture';
import TexteEquilibre from '../../ui/TexteEquilibre';
import useOngletsDeplacables from '../../ui/useOngletsDeplacables';
import { useGlisserPourFermer, ZoneFermer } from '../../ui/GlisserPourFermer';

export { T, TAILLES, SERIF, MARCHE };

/**
 * Plafond des grandes polices système sur les textes du kit (accessibilité) : le texte grandit jusqu'à 1,3 fois,
 * au-delà la mise en page des cartes et des pastilles casserait. Appliqué composant par composant, jamais en global.
 */
export const MAX_FONT = 1.3;

/** Zone tactile minimale recommandée (iOS et Android), en points. */
export const MIN_TOUCH = 44;

/**
 * Marge tactile autour d'un bouton rond de `size` points pour atteindre MIN_TOUCH, jamais moins de `min`
 * (marge déjà donnée aux boutons du kit), bornée à 16 pour ne pas empiéter sur les boutons voisins.
 */
export function hitSlopFor(size, min = 6) {
  const n = Number(size);
  if (!Number.isFinite(n) || n <= 0) return min;
  return Math.min(16, Math.max(min, Math.ceil((MIN_TOUCH - n) / 2)));
}

/** Libellé lu par VoiceOver et TalkBack : les textes non vides, séparés par une virgule (undefined sinon). */
export function a11yLabel(...parts) {
  const out = parts
    .filter((x) => typeof x === 'string' || typeof x === 'number')
    .map((x) => String(x).trim())
    .filter(Boolean);
  return out.length ? out.join(', ') : undefined;
}

/** Palette Atelier Vert (reprise du CSS de la maquette app-atelier.html). */
const A_SOMBRE = {
  bg: '#0E0F11',
  card: '#1A1C1F',
  ink: '#FFFFFF', // encre
  black: '#D7F25C', // fond des boutons pleins : vert fluo
  muted: '#8B9097',
  faint: '#6E737A', // chevrons, cases vides
  line: '#2A2D31', // filets
  ring: '#5A5F67', // contour d'une case non cochée
  green: '#D7F25C',
  greenText: '#D7F25C', // accent lisible pour du texte
  greenDark: '#1A2214',
  greenMid: '#55702A',
  greenSoft: '#1A2214', // fond de puce active
  greenPale: '#1A2214', // fond d'encart
  greenLine: '#2A2D31', // fil de la frise
  greenDot: '#3A3D42',
  greenLight: '#D7F25C', // texte clair sur fond vert
  rest: '#24262A', // jour de repos
  white: '#14160A', // texte posé sur le vert fluo
  shadow: '#000000',
};

/** Palette Atelier Vert (maquette app-atelier.html), boutons pleins en vert fluo. */
const A_CLAIRE = {
  bg: '#FFFFFF',
  card: '#FFFFFF',
  ink: '#14211A', // encre
  black: '#D7F25C', // fond des boutons pleins : vert fluo
  muted: '#5F6B62',
  faint: '#9AA39C', // chevrons, cases vides
  line: '#E3E6E1', // filets
  ring: '#B7BCC2', // contour d'une case non cochée
  green: '#4AA552',
  greenText: '#2F7D38', // vert lisible pour du texte
  greenDark: '#1F4D2B',
  greenMid: '#2C6B3A',
  greenSoft: '#E3F1DF', // fond de puce active
  greenPale: '#EEF6EC', // fond d'encart
  greenLine: '#DDE8D6', // fil de la frise
  greenDot: '#C9D9C3',
  greenLight: '#C9F0C3', // texte clair sur fond vert
  rest: '#F1EBDD', // jour de repos
  white: '#14160A', // texte posé sur le vert fluo
  shadow: '#503C14',
};

export const A = { ...(SOMBRE ? A_SOMBRE : A_CLAIRE) };

/** Échelle typographique (tailles de la maquette, interlettrage en pixels). */
const construireType = () => ({
  h1: { fontSize: 32, lineHeight: 34, fontWeight: '700', letterSpacing: -1.1, color: A.ink },
  h2: { fontSize: 20, lineHeight: 28, fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.2, color: A.ink },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -0.3, color: A.ink },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '500', color: A.ink },
  small: { fontSize: 14, lineHeight: 19, fontWeight: '500', color: A.muted },
  label: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: A.muted },
  number: { fontSize: 34, lineHeight: 36, fontWeight: '700', letterSpacing: -1.4, color: A.ink },
});
export const TYPE = construireType();

/** Ombres douces de la maquette (carte et bouton vert). */
const SOFT = {
  shadowColor: '#000',
  shadowOpacity: 0.06,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};
const GREEN_SHADOW = {
  shadowColor: '#000',
  shadowOpacity: 0.06,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

/** Teinte douce et couleur franche de chaque groupe musculaire (étiquettes, barres). */
const MUSCLE_TINT_CLAIR = {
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
  yoga: ['#E6F5F1', '#1F8A70'],
};
const MUSCLE_TINT_SOMBRE = {
  pectoraux: ['#24262A', '#D9534F'],
  dos: ['#24262A', '#3B6FB6'],
  epaules: ['#24262A', '#D98A1E'],
  biceps: ['#24262A', '#7A5BC7'],
  triceps: ['#24262A', '#2E8C8C'],
  quadriceps: ['#24262A', '#237A2E'],
  ischios: ['#24262A', '#8A6A35'],
  fessiers: ['#24262A', '#C2477F'],
  mollets: ['#24262A', '#55697A'],
  abdos: ['#24262A', '#A88400'],
  cardio: ['#24262A', '#E0592A'],
  yoga: ['#24262A', '#1F8A70'],
};
export const MUSCLE_TINT = { ...(SOMBRE ? MUSCLE_TINT_SOMBRE : MUSCLE_TINT_CLAIR) };
export const muscleColor = (m) => (MUSCLE_TINT[m] || [SOMBRE ? '#24262A' : '#F1F4F0', T.muted])[1];

// Changement de mode : mêmes objets, nouvelles valeurs.
surChangementTheme((sombre) => {
  Object.assign(A, sombre ? A_SOMBRE : A_CLAIRE);
  const ty = construireType();
  for (const k of Object.keys(ty)) Object.assign(TYPE[k], ty[k]);
  Object.assign(MUSCLE_TINT, sombre ? MUSCLE_TINT_SOMBRE : MUSCLE_TINT_CLAIR);
});

const IMG_HERO = require('../../../assets/muscu/hero-green.png');

/** Carte blanche très arrondie, ombre douce (props : style). */
export const Card = ({ children, style }) => <View style={[k.card, style]}>{children}</View>;

/**
 * Carte verte profonde en dégradé (image pré-rendue), coins 32, halos et cercles décoratifs.
 * Props : children, style (hauteur, padding...).
 */
export const HeroCard = ({ children, style }) => (
  <View style={k.heroShadow}>
    <ImageBackground
      source={IMG_HERO}
      resizeMode="cover"
      style={[k.hero, style]}
      imageStyle={{ borderRadius: RAYON.carte, width: '100%', height: '100%' }}
    >
      <View pointerEvents="none" style={k.heroRing1} />
      <View pointerEvents="none" style={k.heroRing2} />
      {children}
    </ImageBackground>
  </View>
);

/** Ancien nom de HeroCard, conservé pour les écrans qui l'utilisent encore. */
export const Hero = HeroCard;

export const MuscleTag = memo(function MuscleTag({ muscle, label, small }) {
  const [bg, fg] = MUSCLE_TINT[muscle] || ['#F1F4F0', T.muted];
  return (
    <View style={[k.tag, { backgroundColor: bg }, small && k.tagSmall]}>
      <Text
        maxFontSizeMultiplier={MAX_FONT}
        style={[k.tagTxt, { color: fg }, small && { fontSize: 12 }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
});

/** Pastille verte douce (props : label, icon, dark = sur fond vert, style). */
export const Pill = memo(function Pill({ label, icon, dark, style }) {
  return (
    <View style={[k.pill, dark && k.pillDark, style]}>
      {icon ? (
        <Ionicons
          name={icon}
          size={13}
          color={dark ? '#fff' : MARCHE.terra}
          style={{ marginRight: 4 }}
        />
      ) : null}
      <Text
        maxFontSizeMultiplier={MAX_FONT}
        style={[k.pillTxt, dark && { color: '#fff' }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
});

export const Stat = memo(function Stat({ value, label, icon, color }) {
  return (
    <View style={k.stat}>
      {icon ? <Ionicons name={icon} size={18} color={color || MARCHE.terra} /> : null}
      {/* Valeur longue (« 37,5 kg x 6 ») : plus petite pour rester lisible en entier (le web ne réduit pas
      tout seul). */}
      <Text
        maxFontSizeMultiplier={MAX_FONT}
        style={[
          k.statValue,
          String(value).length > 7 && { fontSize: String(value).length > 10 ? 15 : 18 },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT} style={k.statLabel} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
});

/** Barre de progression fine (props : value, max, color, height, marks = repères en valeur). */
export const Bar = memo(function Bar({ value, max, color = A.green, height = 8, marks }) {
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

/** Bouton rond à icône (props : name, onPress, label, dark = noir, size, color). */
export const IconBtn = memo(function IconBtn({ name, onPress, label, dark, size = 40, color, nav }) {
  // nav : bouton retour ou fermer, le même rond que partout ailleurs dans l'app (14/12).
  if (nav) {
    return (
      <TouchableOpacity
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={hitSlopFor(TAILLES.icone)}
        activeOpacity={0.8}
        style={rondNav()}
      >
        <Ionicons name={name} size={ICONE_NAV} color={MARCHE.ink} />
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={hitSlopFor(size)}
      activeOpacity={0.8}
      style={[
        k.iconBtn,
        { width: size, height: size, borderRadius: size / 2 },
        dark && { backgroundColor: A.black },
      ]}
    >
      <Ionicons name={name} size={size * 0.5} color={color || (dark ? MARCHE.surAccent : A.ink)} />
    </TouchableOpacity>
  );
});

/** Rangée cliquable avec icône, titre, sous-titre et chevron. */
export const Row = memo(function Row({ icon, title, subtitle, right, onPress, tint }) {
  const Inner = (
    <View style={k.row}>
      {icon ? (
        <View style={[k.rowIcon, tint && { backgroundColor: tint }]}>
          <Ionicons name={icon} size={18} color={MARCHE.terra} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text maxFontSizeMultiplier={MAX_FONT} style={k.rowTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text maxFontSizeMultiplier={MAX_FONT} style={k.rowSub} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right !== undefined ? (
        right
      ) : onPress ? (
        <Ionicons name="chevron-forward" size={18} color={A.muted} />
      ) : null}
    </View>
  );
  return onPress ? (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel(title, subtitle)}
    >
      {Inner}
    </TouchableOpacity>
  ) : (
    Inner
  );
});

/** Feuille qui monte du bas, avec poignée, titre et bouton fermer. */
// cache : feuille gardée ouverte (rien n'est perdu) mais invisible, quand une autre feuille la remplace
// (résultats d'une demande) : un seul voile à l'écran.
// defilement : réglages de la liste (onScroll...), pour une longue galerie affichée au fur et à mesure.
export function Sheet({ visible, onClose, title, children, footer, full, cache, sombre, surtitre, defilement, entiere, cle }) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const closeLabel = t('common.close');
  // Toucher le haut de la feuille ou la glisser vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(onClose);
  return (
    <Modal
      visible={!!visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {/* Clavier : toute la feuille remonte au-dessus du clavier (iOS et Android, la Modal plein écran
          d'Android ne se redimensionne plus ; si elle le fait, le décalage calculé vaut 0). Une seule
          correction à la fois : la liste dessous ne s'ajuste plus elle-même, sinon ses champs défilaient
          hors de vue et la feuille paraissait disparaître. */}
      <KeyboardAvoidingView
        sansEchelle
        style={[k.sheetWrap, { paddingTop: insets.top + 8 }, cache && k.sheetCache]}
        behavior="padding"
        pointerEvents={cache ? 'none' : 'auto'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        />
        <Animated.View
          style={[
            k.sheet,
            full && { height: '88%' },
            sombre && k.sheetSombre,
            { paddingBottom: Math.max(16, insets.bottom + 8) },
            glisser.style,
          ]}
        >
          <ZoneFermer
            glisser={glisser}
            label={closeLabel}
            poigneeStyle={[k.handle, sombre && { backgroundColor: 'rgba(255,255,255,0.25)' }]}
            style={k.zoneFermer}
          />
          {sombre ? (
            // Version sombre (style Muscu) : surtitre vert fluo, titre blanc droit, croix dans un rond discret.
            <View style={[k.sheetHead, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1, marginRight: ESPACE.s }}>
                {surtitre ? (
                  <Text maxFontSizeMultiplier={MAX_FONT} style={k.sheetSurtitre} numberOfLines={1}>
                    {String(surtitre).toUpperCase()}
                  </Text>
                ) : null}
                <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={k.sheetTitreSombre} numberOfLines={2}>
                  {title}
                </TexteEquilibre>
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={closeLabel}
                hitSlop={8}
                style={k.sheetFermerSombre}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : (
            <View style={k.sheetHead}>
              <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={k.sheetTitle} numberOfLines={2}>
                {title}
              </TexteEquilibre>
              <IconBtn nav name="close" onPress={onClose} label={closeLabel} />
            </View>
          )}
          <ScrollView
            // `cle` : quand elle change, le contenu repart du haut (exercice similaire ouvert dans la même feuille).
            key={cle}
            // `entiere` : toute la hauteur utile, rien de coupé tant que l'écran suffit.
            style={full ? { flex: 1 } : entiere ? { flexGrow: 0, flexShrink: 1 } : { maxHeight: 520, flexGrow: 0 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}
            {...defilement}
          >
            {children}
          </ScrollView>
          {footer || null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Titre de section (props : children, right = élément à droite, style). */
export const H2 = ({ children, right, style }) => (
  <View style={[k.h2Row, style]}>
    <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={k.h2}>
      {children}
    </TexteEquilibre>
    {right || null}
  </View>
);

/** Grand titre d'écran avec sous-titre facultatif (props : title, subtitle, style, small = 28 px). */
export const ScreenTitle = ({ title, subtitle, small, style }) => (
  <View style={style}>
    <TexteEquilibre
      maxFontSizeMultiplier={MAX_FONT}
      style={[TYPE.h1, small && { fontSize: 28, lineHeight: 30, letterSpacing: -1 }]}
    >
      {title}
    </TexteEquilibre>
    {subtitle ? (
      <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={k.screenSub}>
        {subtitle}
      </TexteEquilibre>
    ) : null}
  </View>
);

/**
 * Sens des rangées ordonnées (onglets, jours de la semaine) : en arabe, le premier élément est à droite.
 * Quand l'app est déjà en droite à gauche (I18nManager.isRTL), 'row' est retourné par React Native lui-même :
 * on ne retourne pas une seconde fois. Sinon (web, rechargement pas encore fait), 'row-reverse'.
 */
export function rangeeSens(lang, isRTL = I18nManager.isRTL) {
  return langueEstRTL(lang) && !isRTL ? { flexDirection: 'row-reverse' } : null;
}

export function useRangeeSens() {
  const { i18n } = useTranslation();
  return rangeeSens(i18n && i18n.language);
}

/**
 * Navigation de la section Muscu : capsule blanche, onglet actif noir. Les onglets se rangent au doigt.
 * Props : cle (mémoire de l'ordre), onglets (clés, tableau constant), libelle(clé), value (clé active),
 * onChange(clé), style.
 */
export const SegmentTabs = ({ cle, onglets, libelle, value, onChange, style }) => {
  const rangement = useOngletsDeplacables(cle, onglets);
  return (
    <View style={[k.seg, useRangeeSens(), style]} {...rangement.barre}>
      {rangement.ordre.map((x) => {
        const on = x === value;
        const place = rangement.place(x);
        return (
          <Animated.View key={x} onLayout={place.onLayout} style={[k.segPlace, place.style]}>
            <TouchableOpacity
              {...rangement.bouton(x)}
              onPress={() => onChange && onChange(x)}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[k.segItem, rangement.tenu === x && k.segItemTenu, on && k.segItemOn]}
            >
              <Text
                maxFontSizeMultiplier={MAX_FONT}
                style={[k.segTxt, on && { color: MARCHE.surAccent }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                {libelle(x)}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        );
      })}
    </View>
  );
};

/**
 * Bouton principal de 52 px aux coins arrondis 14, noir (ou blanc sur fond sombre avec white).
 * Props : label, onPress, white, disabled, icon (nom Ionicons), height, style, textStyle.
 */
export const BlackButton = ({
  label,
  onPress,
  white,
  disabled,
  icon,
  height = TAILLES.bouton,
  style,
  textStyle,
}) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    activeOpacity={0.85}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled: !!disabled }}
    style={[
      k.btn,
      { height, borderRadius: RAYON.bouton },
      white && k.btnWhite,
      disabled && { opacity: 0.4 },
      style,
    ]}
  >
    {icon ? (
      <Ionicons name={icon} size={18} color={white ? A.ink : MARCHE.surAccent} style={{ marginRight: ESPACE.s }} />
    ) : null}
    <Text
      maxFontSizeMultiplier={MAX_FONT}
      style={[k.btnTxt, white && { color: A.ink }, textStyle]}
      numberOfLines={1}
    >
      {label}
    </Text>
  </TouchableOpacity>
);

/** Lien texte souligné discret (« J'ai fait moins »). Props : label, onPress, light (sur fond sombre), style. */
export const TextLink = ({ label, onPress, light, style }) => (
  <TouchableOpacity
    onPress={onPress}
    hitSlop={8}
    activeOpacity={0.7}
    accessibilityRole="button"
    accessibilityLabel={a11yLabel(label)}
    style={[{ alignSelf: 'center', paddingVertical: 6 }, style]}
  >
    <Text
      maxFontSizeMultiplier={MAX_FONT}
      style={[k.link, light && { color: 'rgba(255,255,255,0.85)' }]}
    >
      {label}
    </Text>
  </TouchableOpacity>
);

/**
 * Grande carte à choisir : titre, sous-titre, rond coché. Sélectionnée = fond vert dégradé.
 * Props : title, subtitle, selected, onPress, small (74 px au lieu de 94), style.
 */
export const ChoiceCard = ({ title, subtitle, selected, onPress, small, style }) => {
  const body = (
    <View style={[k.choiceIn, small && { height: 74 }]}>
      <View style={{ flex: 1 }}>
        <Text
          maxFontSizeMultiplier={MAX_FONT}
          style={[k.choiceT, small && { fontSize: 20 }, selected && { color: MARCHE.surAccent }]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {subtitle ? (
          <TexteEquilibre
            maxFontSizeMultiplier={MAX_FONT}
            style={[
              k.choiceSub,
              small && { fontSize: 14 },
              selected && { color: MARCHE.surAccent, opacity: 0.7 },
            ]}
            numberOfLines={2}
          >
            {subtitle}
          </TexteEquilibre>
        ) : null}
      </View>
      <View style={[k.choiceDot, selected && k.choiceDotOn]}>
        {selected ? <Ionicons name="checkmark" size={18} color={MARCHE.accent} /> : null}
      </View>
    </View>
  );
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="radio"
      accessibilityLabel={a11yLabel(title, subtitle)}
      accessibilityState={{ selected: !!selected, checked: !!selected }}
      style={[k.choice, selected ? GREEN_SHADOW : SOFT, style]}
    >
      {selected ? (
        <View style={{ borderRadius: RAYON.carte, backgroundColor: MARCHE.accent }}>{body}</View>
      ) : (
        body
      )}
    </TouchableOpacity>
  );
};

/** Rond de choix numérique (2 3 4 5 6). Props : label, selected, onPress, size (56), style. */
export const RoundChoice = ({ label, selected, onPress, size = 56, style }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.85}
    accessibilityRole="radio"
    accessibilityLabel={a11yLabel(label)}
    accessibilityState={{ selected: !!selected, checked: !!selected }}
    style={[
      k.round,
      { width: size, height: size, borderRadius: size / 2 },
      k.roundOmbre,
      selected && k.roundOn,
      style,
    ]}
  >
    <Text maxFontSizeMultiplier={MAX_FONT} style={[k.roundTxt, selected && k.roundTxtOn]}>
      {label}
    </Text>
  </TouchableOpacity>
);

/** Puce à cocher (matériel...). Props : label, on, onPress, style. Active = fond vert doux et contour vert. */
export const ChipToggle = ({ label, on, onPress, style }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    accessibilityRole="checkbox"
    accessibilityLabel={a11yLabel(label)}
    accessibilityState={{ checked: !!on }}
    style={[k.chip, on && k.chipOn, style]}
  >
    <Text
      maxFontSizeMultiplier={MAX_FONT}
      style={[k.chipTxt, on && { color: MARCHE.surAccent }]}
      numberOfLines={1}
    >
      {label}
    </Text>
  </TouchableOpacity>
);

/**
 * Bandeau de la semaine : une capsule par jour.
 * Props : days = [{ key, label ('L'), state: 'done'|'today'|'planned'|'rest', onPress }], style.
 * done = vert avec coche, today = contour noir avec point, planned = blanc, rest = beige.
 */
export const DayStrip = ({ days, style }) => (
  <View style={[k.wk, style]}>
    {days.map((d, i) => {
      const st = d.state || 'planned';
      const Cap = d.onPress ? TouchableOpacity : View;
      return (
        <Cap
          key={d.key || i}
          onPress={d.onPress}
          activeOpacity={0.8}
          style={k.wkCol}
          accessibilityRole={d.onPress ? 'button' : undefined}
          accessibilityLabel={a11yLabel(d.label)}
          accessibilityState={{ selected: st === 'today', checked: st === 'done' }}
        >
          <Text
            maxFontSizeMultiplier={MAX_FONT}
            style={[k.wkLab, st === 'today' && { color: A.ink }]}
          >
            {d.label}
          </Text>
          <View
            style={[
              k.wkCap,
              st === 'done' && { backgroundColor: A.green, borderColor: A.green },
              st === 'today' && { borderColor: MARCHE.terra, borderWidth: 2 },
              st === 'rest' && { backgroundColor: A.rest, borderColor: A.rest },
            ]}
          >
            {st === 'done' ? <Ionicons name="checkmark" size={20} color={MARCHE.surAccent} /> : null}
            {st === 'today' ? <View style={k.wkDot} /> : null}
          </View>
        </Cap>
      );
    })}
  </View>
);

/**
 * Ligne d'information : libellé à gauche, valeur en gras à droite, filet entre deux lignes.
 * Props : label, value, first (pas de filet au-dessus), height (48), onPress, style.
 */
export const InfoLine = ({ label, value, first, height = 48, onPress, style }) => {
  const Wrap = onPress ? TouchableOpacity : View;
  return (
    <Wrap
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? a11yLabel(label, value) : undefined}
      style={[k.li, { height }, !first && k.liSep, style]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT} style={k.liL} numberOfLines={1}>
        {label}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT} style={k.liV} numberOfLines={1}>
        {value}
      </Text>
    </Wrap>
  );
};

/**
 * Boîte de chiffre : petit libellé gris, grand nombre, unité (carte blanche arrondie).
 * Props : label, value, unit, right (texte vert à droite du libellé), height (104), style, children (sous le chiffre).
 */
export const StatBox = ({ label, value, unit, right, height, style, children }) => (
  <View style={[k.sb, height ? { minHeight: height } : null, SOFT, style]}>
    <View style={k.sbTop}>
      <Text maxFontSizeMultiplier={MAX_FONT} style={k.sbLab} numberOfLines={1}>
        {label}
      </Text>
      {right ? (
        <Text maxFontSizeMultiplier={MAX_FONT} style={k.sbRight}>
          {right}
        </Text>
      ) : null}
    </View>
    <Text maxFontSizeMultiplier={MAX_FONT} style={k.sbVal} numberOfLines={1} adjustsFontSizeToFit>
      {value}
      {unit ? <Text maxFontSizeMultiplier={MAX_FONT} style={k.sbUnit}>{` ${unit}`}</Text> : null}
    </Text>
    {children}
  </View>
);

/**
 * Frise verticale : heure, point, libellé. L'élément courant est plein vert et en gras.
 * Props : items = [{ key, time ('08:00'), label, current }], style.
 */
export const Timeline = ({ items, style }) => (
  <View style={[k.tl, style]}>
    <View style={k.tlLine} pointerEvents="none" />
    {items.map((it, i) => (
      <View key={it.key || i} style={k.tlIt}>
        <Text maxFontSizeMultiplier={MAX_FONT} style={[k.tlTm, it.current && { color: A.ink }]}>
          {it.time}
        </Text>
        <View style={[k.tlDot, it.current && k.tlDotOn]} />
        <Text
          maxFontSizeMultiplier={MAX_FONT}
          style={[k.tlLabel, it.current && { fontWeight: '700' }]}
          numberOfLines={1}
        >
          {it.label}
        </Text>
      </View>
    ))}
  </View>
);

/**
 * Anneau de compte à rebours construit avec des bordures et des rotations (aucune dépendance).
 * Props : progress 0..1 (part déjà remplie), size (250), thickness (20), color, trackColor,
 * children (au centre, dans un disque blanc), style.
 * lisse (facultatif) : Animated.Value gardée par l'appelant ; la progression glisse en ~300 ms vers sa nouvelle
 * valeur au lieu de sauter, y compris d'un anneau à l'autre s'ils partagent la même valeur (animation arrêtée
 * à chaque changement et au démontage).
 */
export const RingTimer = ({
  progress,
  size = 250,
  thickness = 20,
  color = A.green,
  trackColor = A.line,
  children,
  style,
  lisse,
}) => {
  const p = Math.max(0, Math.min(1, progress || 0));
  const deg = p * 360;
  const anime = !!lisse && typeof lisse.interpolate === 'function';
  useEffect(() => {
    if (!anime) return undefined;
    const a = Animated.timing(lisse, {
      toValue: p,
      duration: 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });
    a.start();
    return () => a.stop();
  }, [anime, lisse, p]);
  const Moitie = anime ? Animated.View : View;
  // En droite à gauche, React Native inverse gauche et droite mais pas les rotations : angles opposés.
  const angleSens = (a) => (I18nManager.isRTL ? `${-parseFloat(a)}deg` : a);
  const tourDroite = anime
    ? lisse.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: ['-135deg', '45deg', '45deg'].map(angleSens),
        extrapolate: 'clamp',
      })
    : angleSens(`${-135 + Math.min(deg, 180)}deg`);
  const tourGauche = anime
    ? lisse.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: ['-135deg', '-135deg', '45deg'].map(angleSens),
        extrapolate: 'clamp',
      })
    : angleSens(`${-135 + Math.max(deg - 180, 0)}deg`);
  const half = size / 2;
  const base = {
    position: 'absolute',
    top: 0,
    width: size,
    height: size,
    borderRadius: half,
    borderWidth: thickness,
    borderColor: 'transparent',
  };
  const inner = size - thickness * 2;
  return (
    <View style={[{ width: size, height: size }, style]}>
      <View style={[base, { left: 0, borderColor: trackColor }]} />
      {/* moitié droite : 0 à 180 degrés */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: half,
          width: half,
          height: size,
          overflow: 'hidden',
        }}
      >
        <Moitie
          style={[
            base,
            {
              left: -half,
              borderTopColor: color,
              borderRightColor: color,
              transform: [{ rotate: tourDroite }],
            },
          ]}
        />
      </View>
      {/* moitié gauche : 180 à 360 degrés */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: half,
          height: size,
          overflow: 'hidden',
        }}
      >
        <Moitie
          style={[
            base,
            {
              left: 0,
              borderBottomColor: color,
              borderLeftColor: color,
              transform: [{ rotate: tourGauche }],
            },
          ]}
        />
      </View>
      <View
        style={[
          k.ringIn,
          { width: inner, height: inner, borderRadius: inner / 2, top: thickness, left: thickness },
        ]}
      >
        {children}
      </View>
    </View>
  );
};

/**
 * Barres d'étapes (démarrage 1 sur 3, série 2 sur 4).
 * Props : total, current (nombre d'étapes faites, ou index de l'étape en cours avec cursor),
 * cursor (l'étape current - 1 est dessinée en anneau vert), height (4), gap (6), style.
 */
export const ProgressSegments = ({ total, current, cursor, height = 4, gap = 6, style }) => (
  <View style={[{ flexDirection: 'row' }, style]}>
    {Array.from({ length: total }, (_, i) => {
      const isCur = cursor && i === current - 1;
      const on = cursor ? i < current - 1 : i < current;
      return (
        <View
          key={i}
          style={{
            flex: 1,
            height,
            borderRadius: height / 2,
            marginLeft: i ? gap : 0,
            backgroundColor: on ? A.green : isCur ? A.card : A.line,
            borderWidth: isCur ? 2 : 0,
            borderColor: A.green,
          }}
        />
      );
    })}
  </View>
);

/**
 * Alert.alert(titre, texte, boutons) qui marche aussi sur le web (Alert y est muet) : confirmation du
 * navigateur, le bouton qui n'est pas « cancel » est appliqué sur OK.
 */
// Web : Alert y est muet et window.confirm peut être bloqué ou refusé tout seul par le navigateur. Une
// fenêtre maison (AskHost, montée par MuscuScreen) pose la question ; window.confirm reste le secours.
let askHost = null;

export function ask(title, text, buttons = []) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, text, buttons);
    return;
  }
  if (askHost) {
    askHost({ title, text, buttons });
    return;
  }
  const ok = buttons.filter((b) => b && b.style !== 'cancel').pop();
  const cancel = buttons.find((b) => b && b.style === 'cancel');

  const yes = typeof window !== 'undefined' && window.confirm(text ? `${title}\n\n${text}` : title);
  if (yes && ok && ok.onPress) ok.onPress();
  if (!yes && cancel && cancel.onPress) cancel.onPress();
}

/** Fenêtre de confirmation du web pour ask() (même aspect que celle de la séance). Rien sur iOS et Android. */
export function AskHost() {
  const t = useT();
  const [q, setQ] = useState(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const fn = (x) => setQ(x);
    askHost = fn;
    return () => {
      if (askHost === fn) askHost = null;
    };
  }, []);
  // Poignée du haut de la fenêtre : la toucher ou la glisser vers le bas vaut « Annuler » (comme le retour).
  const glisser = useGlisserPourFermer(() => {
    const c = q && q.buttons.find((b) => b && b.style === 'cancel');
    setQ(null);
    if (c && c.onPress) c.onPress();
  });
  // Montée seulement à la question : la fenêtre s'ajoute alors en dernier à la page, au-dessus d'un volet
  // déjà ouvert (sinon elle resterait cachée derrière lui).
  if (Platform.OS !== 'web' || !q) return null;
  const press = (b) => {
    setQ(null);
    if (b && b.onPress) b.onPress();
  };
  const cancel = q.buttons.find((b) => b && b.style === 'cancel');
  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => press(cancel)}>
      <View style={k.cfBack}>
        <Animated.View style={[k.cfBox, glisser.style]}>
          <ZoneFermer glisser={glisser} label={t('common.close')} style={k.cfZone} />
          <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={k.cfTitle}>
            {q.title}
          </TexteEquilibre>
          {q.text ? (
            <TexteEquilibre maxFontSizeMultiplier={MAX_FONT} style={k.cfText}>
              {q.text}
            </TexteEquilibre>
          ) : null}
          <View style={k.cfBtns}>
            {q.buttons.filter(Boolean).map((b) => (
              <Pressable
                key={b.text}
                accessibilityRole="button"
                style={[k.cfBtn, { backgroundColor: b.style === 'cancel' ? A.rest : A.black }]}
                onPress={() => press(b)}
              >
                <Text
                  maxFontSizeMultiplier={MAX_FONT}
                  numberOfLines={1}
                  style={[k.cfBtnTxt, b.style !== 'cancel' && { color: MARCHE.surAccent }]}
                >
                  {b.text}
                </Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Identifiant de la barre « OK » au-dessus du clavier (iOS : le pavé numérique n'a pas de touche pour fermer). */
export const KEYBOARD_DONE_ID = 'muscu-clavier-ok';

/**
 * Ancienne barre « OK » au-dessus du clavier : un InputAccessoryView ne s'attache qu'au premier champ trouvé
 * dans sa fenêtre, les autres champs (feuilles, séance) perdaient toute touche pour fermer le pavé
 * numérique. Le bouton « OK » vient désormais de chaque champ (keyboardDone). Gardée vide pour les écrans
 * qui la montent encore.
 */
export function KeyboardDoneBar() {
  return null;
}

/**
 * Propriétés à donner à chaque champ de saisie : bouton « OK » au-dessus du pavé numérique iOS (barre posée
 * par React Native sur le champ lui-même, valable dans les Modal et les feuilles) et touche « OK » Android.
 */
export const keyboardDone = {
  returnKeyType: 'done',
  inputAccessoryViewButtonLabel: 'OK',
  submitBehavior: 'blurAndSubmit',
};

/** Durée en secondes -> « 1:05 » ; avec heures -> « 1:02:05 ». */
export function clock(sec) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

export const k = creerStyles(() => ({
  cfBack: {
    flex: 1,
    backgroundColor: MARCHE.voile,
    justifyContent: 'center',
    padding: ESPACE.xl,
  },
  cfBox: { backgroundColor: A.bg, borderRadius: RAYON.grand, padding: ESPACE.xl },
  // Poignée en haut de la fenêtre centrée : prend la place du haut du rembourrage.
  cfZone: { minHeight: 0, paddingTop: 0, paddingBottom: ESPACE.m, marginTop: -ESPACE.m },
  cfTitle: { fontSize: 18, fontWeight: '700', color: A.ink },
  cfText: { fontSize: 15, color: A.muted, marginTop: 8, lineHeight: 21 },
  cfBtns: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 20 },
  cfBtn: {
    height: TAILLES.boutonPetit,
    justifyContent: 'center',
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.bouton,
    marginLeft: ESPACE.s,
  },
  cfBtnTxt: { ...TYPO.boutonPetit, color: A.ink },
  card: {
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    padding: ESPACE.l,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  heroShadow: { borderRadius: RAYON.carte, ...GREEN_SHADOW },
  hero: { borderRadius: RAYON.carte, padding: ESPACE.xl, overflow: 'hidden' },
  heroRing1: {
    position: 'absolute',
    right: -70,
    top: -70,
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  heroRing2: {
    position: 'absolute',
    right: -20,
    top: -20,
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.16)',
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
    backgroundColor: A.greenSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6,
    marginBottom: 6,
  },
  pillDark: { backgroundColor: 'rgba(255,255,255,0.16)' },
  pillTxt: { fontSize: 12, fontWeight: '700', color: MARCHE.terra },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 6, paddingHorizontal: 4 },
  statValue: { fontSize: 24, fontWeight: '700', letterSpacing: -0.8, color: A.ink, marginTop: 4 },
  statLabel: { fontSize: 12, color: A.muted, marginTop: 2, textAlign: 'center', lineHeight: 15 },
  bar: { backgroundColor: A.line, flexDirection: 'row', overflow: 'hidden' },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: A.bg },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: A.card,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: A.greenPale,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowTitle: { fontSize: 16, fontWeight: '600', color: A.ink },
  rowSub: { fontSize: 14, color: A.muted, marginTop: 2, lineHeight: 19 },
  backdrop: { flex: 1, backgroundColor: MARCHE.voile },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: MARCHE.voile },
  sheetCache: { opacity: 0 },
  sheet: {
    flexShrink: 1,
    backgroundColor: A.bg,
    borderTopLeftRadius: RAYON.grand,
    borderTopRightRadius: RAYON.grand,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: A.line,
    marginBottom: 8,
  },
  zoneFermer: { marginTop: -8, marginBottom: -8, marginHorizontal: -TAILLES.marge },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.m },
  sheetTitle: { flex: 1, ...TYPE.h2, marginRight: ESPACE.s },
  sheetSombre: { backgroundColor: '#14211A' },
  sheetSurtitre: {
    color: MARCHE.accent,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  sheetTitreSombre: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '800' },
  sheetFermerSombre: {
    width: 40,
    height: 40,
    minWidth: 40,
    flexShrink: 0,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  h2Row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: ESPACE.xl,
    marginBottom: ESPACE.m,
  },
  h2: { fontSize: 20, lineHeight: 28, fontWeight: '800', fontStyle: 'italic', letterSpacing: -0.2, color: A.ink },
  screenSub: { fontSize: 16, lineHeight: 22, color: A.muted, marginTop: ESPACE.s },
  seg: {
    flexDirection: 'row',
    backgroundColor: A.card,
    borderRadius: RAYON.segment,
    padding: ESPACE.xs,
    height: TAILLES.boutonPetit,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segPlace: { flex: 1, minWidth: 0 },
  segItem: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.segmentInterieur,
  },
  segItemTenu: { backgroundColor: MARCHE.second },
  segItemOn: { backgroundColor: A.black },
  segTxt: { ...TYPO.boutonPetit, letterSpacing: -0.2, color: A.muted },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: A.black,
    paddingHorizontal: 24,
  },
  btnWhite: { backgroundColor: MARCHE.card },
  btnTxt: { ...TYPO.bouton, color: MARCHE.surAccent, letterSpacing: -0.2 },
  link: {
    fontSize: 15,
    fontWeight: '500',
    color: A.muted,
    textDecorationLine: 'underline',
    textDecorationColor: MARCHE.faint,
  },
  choice: { borderRadius: RAYON.carte, backgroundColor: MARCHE.card, marginBottom: ESPACE.m },
  choiceIn: {
    height: 94,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: ESPACE.xl,
    paddingRight: ESPACE.xl,
  },
  choiceT: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6, color: A.ink },
  choiceSub: { fontSize: 15, fontWeight: '500', color: A.muted, marginTop: 3 },
  choiceDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: A.ring,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  choiceDotOn: { backgroundColor: MARCHE.surAccent, borderColor: MARCHE.surAccent },
  // Ronds de choix (Séances par semaine, 14/12) : non choisi blanc avec fin contour, choisi vert citron et
  // chiffre foncé ; même ombre courte et nette pour tous, sans ombre colorée.
  round: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: selonMode('#ECECE8', MARCHE.border),
  },
  roundOmbre: { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  roundOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  roundTxt: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, color: selonMode('#141610', MARCHE.ink) },
  roundTxtOn: { color: MARCHE.surAccent },
  chip: {
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
    marginRight: ESPACE.s,
    marginBottom: ESPACE.s,
  },
  chipOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  chipTxt: { ...TYPO.boutonPetit, color: A.ink },
  wk: { flexDirection: 'row', justifyContent: 'space-between' },
  wkCol: { alignItems: 'center', width: 39 },
  wkLab: { fontSize: 14, fontWeight: '600', color: A.muted },
  wkCap: {
    width: 39,
    height: 48,
    borderRadius: RAYON.puce,
    marginTop: ESPACE.s,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: A.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wkDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: MARCHE.terra },
  li: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liSep: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: A.line },
  liL: { flex: 1, fontSize: 16, color: A.ink, marginRight: 12 },
  liV: { fontSize: 16, fontWeight: '700', color: A.ink, maxWidth: '60%' },
  sb: {
    flex: 1,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    paddingVertical: ESPACE.l,
    paddingHorizontal: ESPACE.l,
  },
  sbTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sbLab: { fontSize: 14, fontWeight: '600', color: A.muted },
  sbRight: { fontSize: 13, fontWeight: '600', color: A.greenText },
  sbVal: { fontSize: 32, fontWeight: '700', letterSpacing: -1.1, color: A.ink, marginTop: 8 },
  sbUnit: { fontSize: 16, fontWeight: '600', color: A.muted, letterSpacing: 0 },
  tl: { position: 'relative' },
  tlLine: {
    position: 'absolute',
    left: 55,
    top: 13,
    bottom: 13,
    width: 2,
    backgroundColor: A.greenLine,
  },
  tlIt: { flexDirection: 'row', alignItems: 'center', height: 26 },
  tlTm: { width: 50, fontSize: 13, fontWeight: '600', color: A.muted },
  tlDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: MARCHE.card,
    borderWidth: 2.5,
    borderColor: A.greenDot,
    marginRight: ESPACE.m,
  },
  tlDotOn: { backgroundColor: A.green, borderColor: A.green },
  tlLabel: { flex: 1, fontSize: 15, color: A.ink },
  ringIn: {
    position: 'absolute',
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  kbBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    backgroundColor: MARCHE.subtle,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: T.borderInput,
  },
  kbBtn: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.puce,
    backgroundColor: A.black,
  },
  kbTxt: { color: MARCHE.surAccent, ...TYPO.boutonPetit },
}));
