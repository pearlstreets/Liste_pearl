// Briques de l'écran de cuisine (pas à pas et mode optimisé) : plein écran sans la barre d'onglets,
// en-tête compact, barre segmentée (un segment par étape), feuille du bas, boutons, ingrédients d'une étape,
// carte « Sur le feu ». Couleurs du thème : fond blanc le jour, sombre la nuit.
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
import { creerStyles, selonMode, SOMBRE } from '../../ui/apparence';
import { useMouvementReduit } from '../../ui/anim';
import { IngredientThumb } from '../RecipeVisual';
import { leger, succes, selection } from '../../../lib/natif/haptique';
import { lierUnites, lierQuantite } from '../../../lib/menus/espacesInsecables';
import { longueurVue } from '../../../lib/menus/phrases';
import { remoteIngredientSource } from '../../../lib/menus/photoManifest';
import { useManifestVersion } from '../../../services/photoManifest';
import { VIGNETTES_MAX, tailleVignettes, partRestante } from '../../../lib/menus/cuisineVue';

/**
 * Couleurs du mode cuisine, relues à chaque usage (rendu, ou creerStyles) : elles suivent le thème clair ou
 * sombre. Ne jamais les copier dans une constante au chargement du fichier.
 */
export const C = {
  get texte() {
    return MARCHE.ink;
  },
  get second() {
    return MARCHE.muted;
  },
  get eteint() {
    return MARCHE.faint;
  },
  get filet() {
    return MARCHE.border;
  },
  get contour() {
    return MARCHE.borderInput;
  },
  get carte() {
    return MARCHE.card;
  },
  /** Voile d'une carte cochée. */
  get voileCarte() {
    return selonMode('rgba(255,255,255,0.72)', 'rgba(0,0,0,0.6)');
  },
  /** Fond doux de la carte « Maintenant » et de la ligne en cours. */
  get doux() {
    return MARCHE.terraSoft;
  },
  /** Vert lisible en texte et en icône (le vert fluo ne l'est pas sur fond clair). */
  get vert() {
    return MARCHE.terra;
  },
  /** Segments de la barre du haut : vides, remplis. */
  get vide() {
    return selonMode('#E6EADA', MARCHE.anneau);
  },
  get plein() {
    return selonMode('#A9CF1F', MARCHE.accent);
  },
  /** Cuisson en cours : texte, puis anneau et sa piste. */
  get orange() {
    return selonMode('#B4560B', '#F5B04C');
  },
  get flamme() {
    return selonMode('#F0862B', '#F5B04C');
  },
  get flammeVide() {
    return selonMode('#F6E3CF', '#3A2E1C');
  },
};

/** Au-delà, les segments seraient illisibles : une barre continue. */
export const SEGMENTS_MAX = 14;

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
        <StatusBar style={SOMBRE ? 'light' : 'dark'} />
        {children}
      </View>
    </Modal>
  );
}

/** Barre de progression fine, remplie en douceur (0..1). */
export function Progression({ valeur, style }) {
  const v = useRef(new Animated.Value(valeur || 0)).current;
  const [l, setL] = useState(0);
  const reduit = useMouvementReduit();
  useEffect(() => {
    if (reduit !== false) {
      v.setValue(valeur || 0);
      return;
    }
    Animated.timing(v, { toValue: valeur || 0, duration: 380, useNativeDriver: natif }).start();
  }, [valeur, v, reduit]);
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

/**
 * Barre du haut : un segment par étape. faits : segments pleins ; part (0..1) : remplissage du segment en
 * cours. Au-delà de SEGMENTS_MAX étapes, une seule barre continue.
 */
export function BarreSegments({ total, faits, part = 0, label, style }) {
  const n = Math.max(1, total || 1);
  const continu = n > SEGMENTS_MAX;
  const valeur = (i) => (i < faits ? 1 : i === faits ? part : 0);
  return (
    <View
      style={[st.segs, style]}
      accessible={!!label}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: n, now: Math.min(n, faits) }}
    >
      {continu ? (
        <Progression valeur={Math.min(1, (faits + part) / n)} style={st.seg} />
      ) : (
        Array.from({ length: n }, (_, i) => (
          <Progression key={i} valeur={valeur(i)} style={st.seg} />
        ))
      )}
    </View>
  );
}

/** En-tête du mode cuisine : fermer, barre segmentée, actions ; une ligne discrète centrée dessous. */
export function EnteteEtapes({ onFermer, labelFermer, actions, barre, ligne, children }) {
  return (
    <View style={st.hd}>
      <View style={st.hdRang}>
        <BoutonIcone icone="close" onPress={onFermer} label={labelFermer} />
        <BarreSegments {...barre} style={{ flex: 1, marginHorizontal: 8 }} />
        <View style={st.hdActions}>{actions}</View>
      </View>
      {ligne || children ? (
        <View style={st.hdLigne}>
          {ligne ? (
            <Text style={st.hdLigneTxt} accessibilityLiveRegion="polite">
              {lierUnites(ligne)}
            </Text>
          ) : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Demi-anneau visible d'un seul côté (cote : 90 à droite, 270 à gauche), tourné de rot degrés. Que des View (pas
 * de module natif de dessin), et aucun left / right : identique en arabe.
 */
function DemiAnneau({ taille, trait, couleur, cote, rot }) {
  const plein = { width: taille, height: taille };
  const moitie = { width: taille, height: taille / 2, overflow: 'hidden' };
  return (
    <View style={[plein, { position: 'absolute', transform: [{ rotate: `${cote}deg` }] }]}>
      <View style={moitie}>
        <View style={[plein, { transform: [{ rotate: `${rot}deg` }] }]}>
          <View style={moitie}>
            <View
              style={[
                plein,
                { borderRadius: taille / 2, borderWidth: trait, borderColor: couleur },
              ]}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

/** Anneau qui se vide avec le temps restant (part : 1 au départ, 0 à la fin). */
export function Anneau({ part, taille = 58, trait = 7, couleur, children }) {
  const p = Math.max(0, Math.min(1, part || 0));
  const demi = { taille, trait, couleur: couleur || C.flamme };
  return (
    <View
      style={{
        width: taille,
        height: taille,
        borderRadius: taille / 2,
        borderWidth: trait,
        borderColor: C.flammeVide,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* le contour prend sa largeur sur le contenu : les demi-anneaux débordent d'autant */}
      <View
        style={{
          position: 'absolute',
          top: -trait,
          start: -trait,
          width: taille,
          height: taille,
        }}
      >
        {p > 0 ? <DemiAnneau {...demi} cote={90} rot={Math.min(0, 360 * p - 180)} /> : null}
        {p > 0.5 ? <DemiAnneau {...demi} cote={270} rot={360 * p - 360} /> : null}
      </View>
      {children}
    </View>
  );
}

/**
 * Carte d'une cuisson (ou d'une étape) qui tourne à côté : anneau qui se vide, nom, temps en grand. Toucher la
 * carte ouvre ses actions sur place. prete : carte verte.
 */
export function CarteFeu({
  etiquette,
  nom,
  temps,
  reste,
  total,
  prete,
  labelPrete,
  pause,
  ouvert,
  onPress,
  serre,
  children,
}) {
  const taille = serre ? 40 : 58;
  const encre = prete ? MARCHE.surAccent : C.texte;
  return (
    <View style={[st.feu, serre && st.feuSerre, prete && st.feuPrete]}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPress}
        disabled={!onPress}
        style={st.feuRang}
        accessibilityRole={onPress ? 'button' : 'summary'}
        accessibilityState={onPress ? { expanded: !!ouvert } : undefined}
        accessibilityLabel={[etiquette, nom, prete ? labelPrete : temps].filter(Boolean).join(', ')}
        accessibilityLiveRegion={prete ? 'assertive' : 'none'}
      >
        {prete ? (
          <View style={[st.feuCoche, { width: taille, height: taille, borderRadius: taille / 2 }]}>
            <Ionicons name="checkmark" size={serre ? 24 : 32} color={MARCHE.surAccent} />
          </View>
        ) : (
          <Anneau
            part={partRestante(reste, total)}
            taille={taille}
            trait={serre ? 5 : 7}
            couleur={pause ? C.eteint : undefined}
          >
            {pause ? <Ionicons name="pause" size={serre ? 14 : 20} color={C.second} /> : null}
          </Anneau>
        )}
        <View style={st.feuMilieu}>
          <Text
            style={[st.feuEtiq, { color: prete ? encre : pause ? C.second : C.orange }]}
            numberOfLines={1}
          >
            {etiquette}
          </Text>
          <Text style={[st.feuNom, serre && st.feuNomSerre, { color: encre }]} numberOfLines={2}>
            {nom}
          </Text>
        </View>
        <Text
          style={[
            st.feuTemps,
            serre && st.feuTempsSerre,
            prete && st.feuTempsPrete,
            { color: pause && !prete ? C.second : encre },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={1.4}
        >
          {prete ? labelPrete : temps}
        </Text>
      </TouchableOpacity>
      {ouvert && children ? <View style={st.feuActions}>{children}</View> : null}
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
      <Ionicons name={icone} size={22} color={couleur || (actif ? MARCHE.surAccent : C.texte)} />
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

/** Police d'un libellé gras qui tient sur une ligne dans cette largeur (18 au plus, 12 au moins). */
export const tailleBouton = (label, largeur) =>
  Math.max(12, Math.min(18, Math.floor((largeur / (longueurVue(label) * 0.55)) * 2) / 2));

/**
 * Bouton du mode cuisine : plein (accent) ou contour, grand (56) ou normal (52). Libellé jamais coupé par
 * « … » : il passe sur 2 lignes centrées (lignes), puis se réduit un peu (0,85) sur natif en dernier recours.
 * taille : police imposée (tailleBouton, libellé sur une seule ligne).
 */
export function Bouton({
  label,
  icone,
  onPress,
  disabled,
  contour,
  grand,
  style,
  a11y,
  lignes = 2,
  taille,
}) {
  const couleur = contour ? C.texte : MARCHE.surAccent;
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
            taille && { fontSize: taille },
          ]}
          numberOfLines={lignes}
          adjustsFontSizeToFit
          minimumFontScale={taille ? 0.6 : multi ? 0.85 : 0.75}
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
          color={plein ? MARCHE.surAccent : C.texte}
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

/** Case d'un ingrédient sans photo : même taille, icône discrète. */
function SansPhoto({ taille }) {
  return (
    <View style={[st.vigVide, { width: taille, height: taille, borderRadius: taille * 0.17 }]}>
      <Ionicons name="nutrition-outline" size={Math.round(taille * 0.4)} color={C.vert} />
    </View>
  );
}

/**
 * Photos des ingrédients de l'étape en grand : carrés arrondis, nom et quantité dessous. Taille selon leur
 * nombre (VIGNETTES_MAX au plus, puis « + N »). max : plafond de taille quand la place manque.
 */
export function GrandesVignettes({ lignes, max, style, onPlus, a11yPlus }) {
  useManifestVersion(); // photo en ligne arrivée : la case se remplit
  const [largeur, setLargeur] = useState(0);
  if (!lignes || !lignes.length) return null;
  // sans feuille des ingrédients à ouvrir (cuisine en lot), tout reste affiché
  const vues = onPlus ? lignes.slice(0, VIGNETTES_MAX) : lignes;
  const plus = lignes.length - vues.length;
  const ecart = 12;
  const { taille, cellule } = tailleVignettes(vues.length, largeur, max, ecart);
  return (
    <View style={style} onLayout={(e) => setLargeur(Math.floor(e.nativeEvent.layout.width))}>
      {largeur > 0 ? (
        <View style={[st.vigs, { columnGap: ecart, rowGap: ecart }]}>
          {vues.map((l, i) => (
            <View key={`${l.key}-${i}`} style={{ width: cellule, alignItems: 'center' }}>
              {remoteIngredientSource(l.key) ? (
                <IngredientThumb
                  ingKey={l.key}
                  size={taille}
                  style={{ borderRadius: taille * 0.17 }}
                />
              ) : (
                <SansPhoto taille={taille} />
              )}
              <Text style={st.vigNom} numberOfLines={2}>
                {l.nom}
              </Text>
              {l.qte ? (
                <Text style={st.vigQte} numberOfLines={2}>
                  {lierQuantite(l.qte)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {plus > 0 ? (
        <TouchableOpacity
          style={st.vigPlus}
          onPress={onPlus}
          accessibilityRole="button"
          accessibilityLabel={a11yPlus}
        >
          <Text style={st.vigPlusTxt}>{`+ ${plus}`}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** Rappel d'ingrédient remplacé sous une étape (texte vide : rien). */
export function RappelRemplacement({ texte, style }) {
  if (!texte) return null;
  return (
    <View style={[st.rappel, style]}>
      <Ionicons name="swap-horizontal" size={18} color={C.orange} style={{ marginEnd: 8 }} />
      <Text style={st.rappelTxt}>{texte}</Text>
    </View>
  );
}

/**
 * Feuille du bas (ingrédients, étapes, quitter). Monte en douceur, toucher à côté = fermer. garde : contenu en
 * tête qui reste monté feuille fermée (minuteurs libres : ils tournent, sonnent et se sauvegardent seuls).
 */
export function Feuille({ visible, onFermer, titre, children, labelFermer, defile = true, garde }) {
  const bas = useBas();
  const { height } = useWindowDimensions();
  const a = useRef(new Animated.Value(0)).current;
  const [monte, setMonte] = useState(visible);
  const reduit = useMouvementReduit();
  useEffect(() => {
    if (visible) setMonte(true);
    if (reduit) {
      a.setValue(visible ? 1 : 0);
      if (!visible) setMonte(false);
      return;
    }
    Animated.timing(a, {
      toValue: visible ? 1 : 0,
      duration: visible ? 240 : 180,
      useNativeDriver: natif,
    }).start(({ finished }) => {
      if (finished && !visible) setMonte(false);
    });
  }, [visible, a, reduit]);
  if (!monte && !garde) return null;
  const contenu = defile ? (
    <ScrollView style={{ maxHeight: height * 0.62 }} contentContainerStyle={{ paddingBottom: 8 }}>
      {garde}
      {monte ? children : null}
    </ScrollView>
  ) : (
    children
  );
  return (
    <View
      style={[st.feuilleRacine, !monte && { display: 'none' }]}
      pointerEvents={visible ? 'auto' : 'none'}
    >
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
export function Bandeau({ texte, lien, onLien, icone = 'information-circle-outline', couleur }) {
  const teinte = couleur || C.second;
  return (
    <View style={st.band} accessibilityLiveRegion="polite">
      <Ionicons name={icone} size={18} color={teinte} style={{ marginEnd: 8 }} />
      <Text style={[st.bandTxt, { color: teinte }]}>{texte}</Text>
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
  plein: { flex: 1, backgroundColor: MARCHE.bg },
  prog: { height: 6, borderRadius: 3, backgroundColor: C.vide, overflow: 'hidden' },
  progIn: { height: 6, borderRadius: 3, backgroundColor: C.plein },
  segs: { flexDirection: 'row', alignItems: 'center', columnGap: 5 },
  seg: { flex: 1 },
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
  hdTitre: { fontSize: 16, fontWeight: '700', color: C.texte, textAlign: 'center' },
  hdSous: { fontSize: 13, fontWeight: '500', color: C.second, textAlign: 'center', marginTop: 2 },
  hdActions: { flexDirection: 'row', alignItems: 'center' },
  hdLigne: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 4,
  },
  hdLigneTxt: { fontSize: 15, fontWeight: '600', color: C.second, textAlign: 'center' },
  feu: {
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.filet,
    backgroundColor: C.carte,
  },
  feuSerre: { marginTop: 8, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18 },
  feuPrete: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  feuRang: { flexDirection: 'row', alignItems: 'center', columnGap: 14 },
  feuCoche: {
    borderWidth: 3,
    borderColor: MARCHE.surAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feuMilieu: { flex: 1, minWidth: 0 },
  feuEtiq: { fontSize: 14, fontWeight: '700', textAlign: 'left' },
  feuNom: { fontSize: 18, fontWeight: '800', textAlign: 'left' },
  feuNomSerre: { fontSize: 16 },
  feuTemps: {
    maxWidth: '42%',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  feuTempsSerre: { fontSize: 26 },
  feuTempsPrete: { fontSize: 20, letterSpacing: 0 },
  feuActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  vigs: { flexDirection: 'row', flexWrap: 'wrap' },
  vigVide: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
  },
  vigNom: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '700',
    color: C.texte,
    marginTop: 7,
    textAlign: 'center',
  },
  vigQte: { fontSize: 13.5, fontWeight: '600', color: C.second, textAlign: 'center' },
  vigPlus: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  vigPlusTxt: { fontSize: 16, fontWeight: '700', color: C.vert, textAlign: 'left' },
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
  btnContour: { borderWidth: 1, borderColor: C.contour, backgroundColor: 'transparent' },
  btnIcone: { marginEnd: 8 },
  btnTxt: { ...TYPO.bouton, textAlign: 'center', flexShrink: 1 },
  btnTxtGrand: { fontSize: 18 },
  // 2 lignes au besoin : la hauteur reste celle du bouton (52 / 56) et ne grandit qu'avec un texte agrandi.
  btnMulti: {
    height: 'auto',
    minHeight: TAILLES.bouton,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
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
    borderColor: C.contour,
    backgroundColor: C.carte,
  },
  pilOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  pilTxt: { ...TYPO.boutonPetit, color: C.texte },
  ings: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  ing: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
    borderRadius: RAYON.puce,
    paddingVertical: 6,
    paddingStart: 6,
    paddingEnd: 12,
    margin: 4,
    maxWidth: '100%',
  },
  ingTxt: { fontSize: 15, color: C.texte, flexShrink: 1 },
  rappel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rappelTxt: { fontSize: 15, lineHeight: 21, color: C.texte, flexShrink: 1 },
  ingQte: { fontWeight: '700', color: C.vert },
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
    backgroundColor: C.carte,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: C.filet,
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
    backgroundColor: C.contour,
    marginBottom: 6,
  },
  feuilleHd: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  feuilleTitre: { flex: 1, fontSize: 18, fontWeight: '700', color: C.texte, textAlign: 'left' },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginHorizontal: TAILLES.marge,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RAYON.bouton,
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
  },
  bandTxt: { flex: 1, minWidth: 140, fontSize: 14, lineHeight: 19 },
  bandLien: { minHeight: 44, justifyContent: 'center', paddingStart: 12 },
  bandLienTxt: { fontSize: 14, fontWeight: '700', color: C.texte, textDecorationLine: 'underline' },
}));
