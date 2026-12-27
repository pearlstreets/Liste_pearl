// Briques de l'écran de cuisine (pas à pas et mode optimisé) : plein écran sans la barre d'onglets,
// en-tête compact sur une ligne, barre de progression animée, feuille du bas, boutons, ingrédients d'une étape.
// Fond sombre dans les deux modes (cuisine : lisible de loin, peu éblouissant).
import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Platform,
  ScrollView,
  I18nManager,
  useWindowDimensions,
} from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Modal from '../../DeuxEcrans';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { TAILLES, RAYON, TYPO } from '../theme';
import { creerStyles } from '../../ui/apparence';
import { IngredientThumb } from '../RecipeVisual';
import { leger, succes, selection } from '../../../lib/natif/haptique';
import { lierUnites, lierQuantite } from '../../../lib/menus/espacesInsecables';

export const CREME = '#F5F6F0';
export const SECOND = '#A9AEA4';
export const AVENIR = '#34373C';
export const CONTOUR = '#42464C';
export const CARTE = '#1E2024';
export const CARTE_HAUTE = '#262A2F';
export const ETEINT = '#6E737A';
export const ORANGE = '#F5B04C';

const natif = Platform.OS !== 'web';
const web = !natif;

/**
 * Retour au toucher. Android vibre déjà par feedback() (services/cookAlerts) pour les actions du minuteur :
 * ici seulement iOS pour celles-là ; 'page' et 'coche' (sans son) vibrent partout.
 */
export function toucher(kind) {
  try {
    if (kind === 'page' || kind === 'coche') {
      selection();
      return;
    }
    if (Platform.OS !== 'ios') return;
    if (kind === 'ok' || kind === 'bravo' || kind === 'timer' || kind === 'ready') succes();
    else leger();
  } catch {}
}

/** Bas de l'écran : au-dessus de la barre système, jamais collé (12 pt au moins), jamais compté deux fois. */
export function useBas() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 12);
}

/**
 * Plein écran : la barre d'onglets et la barre d'état passent dessous. Masqué tant que l'écran (onglet)
 * qui l'a ouvert n'est plus affiché. onRetour : bouton retour Android (et geste).
 */
export function PleinEcran({ children, onRetour }) {
  const insets = useSafeAreaInsets();
  const navigation = useContext(NavigationContext);
  const [affiche, setAffiche] = useState(() => {
    try {
      return navigation && navigation.isFocused ? navigation.isFocused() !== false : true;
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (!navigation || !navigation.addListener) return undefined;
    const a = navigation.addListener('focus', () => setAffiche(true));
    const b = navigation.addListener('blur', () => setAffiche(false));
    return () => {
      if (typeof a === 'function') a();
      if (typeof b === 'function') b();
    };
  }, [navigation]);
  return (
    <Modal
      visible={affiche}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onRetour}
    >
      <View
        style={[
          st.plein,
          { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
        ]}
      >
        <StatusBar style="light" />
        {children}
      </View>
    </Modal>
  );
}

/** Barre de progression fine, remplie en douceur (0..1). */
export function Progression({ valeur, style }) {
  const v = useRef(new Animated.Value(valeur || 0)).current;
  const [l, setL] = useState(0);
  useEffect(() => {
    Animated.timing(v, { toValue: valeur || 0, duration: 380, useNativeDriver: natif }).start();
  }, [valeur, v]);
  return (
    <View style={[st.prog, style]} onLayout={(e) => setL(e.nativeEvent.layout.width)}>
      {l > 0 ? (
        <Animated.View
          style={[
            st.progIn,
            {
              width: l,
              transform: [
                // translation seule (animée nativement) : le remplissage part du bord de début (droite en RTL)
                {
                  translateX: v.interpolate({
                    inputRange: [0, 1],
                    outputRange: [I18nManager.isRTL ? l : -l, 0],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

/** Icône ronde de 44 pt (fermer, ingrédients, étapes…). */
export function BoutonIcone({ icone, onPress, label, actif, style, couleur, disabled }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[st.icone, actif && st.iconeOn, style]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!actif, disabled: !!disabled }}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
    >
      <Ionicons name={icone} size={22} color={couleur || (actif ? MARCHE.surAccent : CREME)} />
    </TouchableOpacity>
  );
}

/** En-tête compact : fermer, titre sur une ligne et sous-titre, actions à droite, progression dessous. */
export function Entete({ titre, sousTitre, onFermer, labelFermer, actions, progression }) {
  return (
    <View style={st.hd}>
      <View style={st.hdRang}>
        <BoutonIcone icone="close" onPress={onFermer} label={labelFermer} />
        <View style={st.hdTxt}>
          <Text style={st.hdTitre} numberOfLines={1}>
            {titre}
          </Text>
          {sousTitre ? <SousTitre texte={lierUnites(sousTitre)} /> : null}
        </View>
        <View style={st.hdActions}>{actions}</View>
      </View>
      {progression !== undefined ? (
        <Progression valeur={progression} style={{ marginTop: 10 }} />
      ) : null}
    </View>
  );
}

/**
 * Sous-titre de l'en-tête toujours sur une ligne : la police se réduit (jusqu'à 0,7) au lieu de passer à la
 * ligne. Natif : adjustsFontSizeToFit ; web (qui l'ignore) : largeur naturelle mesurée, puis police ajustée.
 */
function SousTitre({ texte }) {
  const [place, setPlace] = useState(0);
  const [naturel, setNaturel] = useState(0);
  // marge de 7 % : le rendu du texte n'est pas tout à fait proportionnel à la taille de police
  const echelle = web && place > 0 && naturel > place ? Math.max(0.7, (place / naturel) * 0.93) : 1;
  return (
    <View
      style={web ? st.sousWeb : null}
      onLayout={web ? (e) => setPlace(e.nativeEvent.layout.width) : undefined}
    >
      {web ? (
        <Text
          aria-hidden
          style={[st.hdSous, st.mesure]}
          onLayout={(e) => setNaturel(e.nativeEvent.layout.width)}
        >
          {texte}
        </Text>
      ) : null}
      <Text
        style={[
          st.hdSous,
          web && st.uneLigneWeb,
          echelle < 1 && { fontSize: Math.floor(13 * echelle * 10) / 10 },
        ]}
        numberOfLines={web ? undefined : 1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        accessibilityLiveRegion="polite"
      >
        {texte}
      </Text>
    </View>
  );
}

/**
 * Bouton du mode cuisine : plein (accent) ou contour, grand (56) ou normal (52). Libellé jamais coupé par
 * « … » : il passe sur 2 lignes centrées (lignes), puis se réduit un peu (0,85) sur natif en dernier recours.
 */
export function Bouton({ label, icone, onPress, disabled, contour, grand, style, a11y, lignes = 2 }) {
  const couleur = contour ? CREME : MARCHE.surAccent;
  const multi = lignes > 1;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y || label}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        st.btn,
        grand && st.btnGrand,
        multi && st.btnMulti,
        multi && grand && st.btnMultiGrand,
        contour ? st.btnContour : st.btnPlein,
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {icone ? (
        <Ionicons
          name={icone}
          size={grand ? 22 : 18}
          color={couleur}
          style={label ? st.btnIcone : null}
        />
      ) : null}
      {label ? (
        <Text
          style={[
            st.btnTxt,
            grand && st.btnTxtGrand,
            multi && (grand ? st.btnTxtMultiGrand : st.btnTxtMulti),
            { color: couleur },
          ]}
          numberOfLines={lignes}
          adjustsFontSizeToFit
          minimumFontScale={multi ? 0.85 : 0.75}
        >
          {label}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

/** Petit bouton pilule (Pause, +1 min, Annuler…), 44 pt de haut. */
export function Pilule({ label, icone, onPress, plein, a11y, style }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[st.pil, plein && st.pilOn, style]}
      accessibilityRole="button"
      accessibilityLabel={a11y || label}
    >
      {icone ? (
        <Ionicons
          name={icone}
          size={16}
          color={plein ? MARCHE.surAccent : CREME}
          style={label ? { marginEnd: 6 } : null}
        />
      ) : null}
      {label ? (
        <Text style={[st.pilTxt, plein && { color: MARCHE.surAccent }]} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

/** Ingrédients d'une étape : vignette, quantité en gras, nom. lignes : [{ key, qte, nom }]. */
export function IngredientsEtape({ lignes, style }) {
  if (!lignes || !lignes.length) return null;
  return (
    <View style={[st.ings, style]}>
      {lignes.map((l, i) => (
        <View key={`${l.key}-${i}`} style={st.ing}>
          <IngredientThumb ingKey={l.key} size={28} style={{ marginEnd: 8 }} />
          <Text style={st.ingTxt} numberOfLines={2}>
            {l.qte ? <Text style={st.ingQte}>{lierQuantite(l.qte)} </Text> : null}
            {l.nom}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Rappel d'ingrédient remplacé sous une étape (texte vide : rien). */
export function RappelRemplacement({ texte, style }) {
  if (!texte) return null;
  return (
    <View style={[st.rappel, style]}>
      <Ionicons name="swap-horizontal" size={18} color={ORANGE} style={{ marginEnd: 8 }} />
      <Text style={st.rappelTxt}>{texte}</Text>
    </View>
  );
}

/** Feuille du bas sur voile sombre (ingrédients, étapes, quitter). Monte en douceur, touche du voile = fermer. */
export function Feuille({ visible, onFermer, titre, children, labelFermer, defile = true }) {
  const bas = useBas();
  const { height } = useWindowDimensions();
  const a = useRef(new Animated.Value(0)).current;
  const [monte, setMonte] = useState(visible);
  useEffect(() => {
    if (visible) setMonte(true);
    Animated.timing(a, {
      toValue: visible ? 1 : 0,
      duration: visible ? 240 : 180,
      useNativeDriver: natif,
    }).start(({ finished }) => {
      if (finished && !visible) setMonte(false);
    });
  }, [visible, a]);
  if (!monte) return null;
  const contenu = defile ? (
    <ScrollView style={{ maxHeight: height * 0.62 }} contentContainerStyle={{ paddingBottom: 8 }}>
      {children}
    </ScrollView>
  ) : (
    children
  );
  return (
    <View style={st.feuilleRacine} pointerEvents={visible ? 'auto' : 'none'}>
      <TouchableWithoutFeedback onPress={onFermer} accessibilityLabel={labelFermer}>
        <Animated.View style={[st.voile, { opacity: a }]} />
      </TouchableWithoutFeedback>
      <Animated.View
        accessibilityViewIsModal
        style={[
          st.feuille,
          { paddingBottom: bas + 8 },
          {
            transform: [
              { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [400, 0] }) },
            ],
          },
        ]}
      >
        <View style={st.poignee} />
        {titre ? (
          <View style={st.feuilleHd}>
            <Text style={st.feuilleTitre} numberOfLines={1}>
              {titre}
            </Text>
            <BoutonIcone icone="close" onPress={onFermer} label={labelFermer} />
          </View>
        ) : null}
        {contenu}
      </Animated.View>
    </View>
  );
}

/** Bandeau d'information (reprise, alarme coupée…) : texte et lien. */
export function Bandeau({
  texte,
  lien,
  onLien,
  icone = 'information-circle-outline',
  couleur = SECOND,
}) {
  return (
    <View style={st.band} accessibilityLiveRegion="polite">
      <Ionicons name={icone} size={18} color={couleur} style={{ marginEnd: 8 }} />
      <Text style={[st.bandTxt, { color: couleur }]}>{texte}</Text>
      {lien ? (
        <TouchableOpacity onPress={onLien} accessibilityRole="button" style={st.bandLien}>
          <Text style={st.bandLienTxt} numberOfLines={1}>
            {lien}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export const st = creerStyles(() => ({
  plein: { flex: 1, backgroundColor: MARCHE.nuit },
  prog: { height: 4, borderRadius: 2, backgroundColor: AVENIR, overflow: 'hidden' },
  progIn: { height: 4, borderRadius: 2, backgroundColor: MARCHE.accent },
  icone: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconeOn: { backgroundColor: MARCHE.accent },
  hd: { paddingHorizontal: TAILLES.marge - 8, paddingTop: 6, paddingBottom: 10 },
  hdRang: { flexDirection: 'row', alignItems: 'center' },
  hdTxt: { flex: 1, minWidth: 0, paddingHorizontal: 6 },
  hdTitre: { fontSize: 16, fontWeight: '700', color: CREME, textAlign: 'center' },
  hdSous: { fontSize: 13, fontWeight: '500', color: SECOND, textAlign: 'center', marginTop: 2 },
  hdActions: { flexDirection: 'row', alignItems: 'center' },
  // web : une seule ligne sans « … » (le rendu du texte à petite taille n'est pas tout à fait proportionnel)
  sousWeb: { overflow: 'hidden' },
  uneLigneWeb: { whiteSpace: 'nowrap' },
  // web : copie invisible sur une ligne, pour mesurer la largeur naturelle du sous-titre
  mesure: {
    position: 'absolute',
    opacity: 0,
    whiteSpace: 'nowrap',
    alignSelf: 'flex-start',
    pointerEvents: 'none',
  },
  btn: {
    height: TAILLES.bouton,
    minWidth: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGrand: { height: 56, minWidth: 56, borderRadius: 16 },
  btnPlein: { backgroundColor: MARCHE.accent },
  btnContour: { borderWidth: 1, borderColor: CONTOUR, backgroundColor: 'transparent' },
  btnIcone: { marginEnd: 8 },
  btnTxt: { ...TYPO.bouton, textAlign: 'center', flexShrink: 1 },
  btnTxtGrand: { fontSize: 18 },
  // 2 lignes au besoin : la hauteur reste celle du bouton (52 / 56) et ne grandit qu'avec un texte agrandi.
  btnMulti: { height: 'auto', minHeight: TAILLES.bouton, paddingVertical: 4, paddingHorizontal: 12 },
  btnMultiGrand: { minHeight: 56 },
  btnTxtMulti: { lineHeight: 20 },
  btnTxtMultiGrand: { lineHeight: 22 },
  pil: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: TAILLES.boutonPetit,
    minWidth: TAILLES.boutonPetit,
    paddingHorizontal: 14,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: CONTOUR,
    backgroundColor: CARTE,
  },
  pilOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  pilTxt: { ...TYPO.boutonPetit, color: CREME },
  ings: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  ing: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARTE_HAUTE,
    borderRadius: RAYON.puce,
    paddingVertical: 6,
    paddingStart: 6,
    paddingEnd: 12,
    margin: 4,
    maxWidth: '100%',
  },
  ingTxt: { fontSize: 15, color: CREME, flexShrink: 1 },
  rappel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rappelTxt: { fontSize: 15, lineHeight: 21, color: CREME, flexShrink: 1 },
  ingQte: { fontWeight: '700', color: MARCHE.accent },
  feuilleRacine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'flex-end',
  },
  voile: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'transparent', // aucun voile derrière une fenêtre (16/12)
  },
  feuille: {
    backgroundColor: CARTE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 8,
  },
  poignee: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: CONTOUR,
    marginBottom: 6,
  },
  feuilleHd: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  feuilleTitre: { flex: 1, fontSize: 18, fontWeight: '700', color: CREME, textAlign: 'left' },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginHorizontal: TAILLES.marge,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RAYON.bouton,
    backgroundColor: CARTE,
  },
  bandTxt: { flex: 1, minWidth: 140, fontSize: 14, lineHeight: 19 },
  bandLien: { minHeight: 44, justifyContent: 'center', paddingStart: 12 },
  bandLienTxt: { fontSize: 14, fontWeight: '700', color: CREME, textDecorationLine: 'underline' },
}));
