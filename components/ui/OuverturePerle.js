// Ouverture de l'app, une fois par lancement à froid. Trois cas, selon l'app installée :
// - iPhone récent : tout est natif (plugins/lancement/LancementAnime.swift), rien ici ;
// - Android récent : fond vert vide, le « p » se dessine derrière la perle ;
// - app plus ancienne : son image de lancement porte déjà le logo, il reste affiché et la perle en sort.
// Des aliments et un haltère sautent au passage de la perle, elle finit au centre et l'app apparaît. Toucher l'écran
// passe l'ouverture.
// L'app se charge dessous pendant ce temps : une seule valeur, jouée par le système, conduit tout (chargement du code
// compris, rien ne saccade). Elle n'est montée qu'une fois le logo dessiné (avantMontage, App.js) : le montage de tous
// les écrans occupait le système et avalait l'animation. Animations réduites sur le téléphone : version douce, sans
// déplacement, jamais rien du tout. Pas de SVG ni d'image pour le « p » : des vues, dessinées dès la première image, à la
// taille et à la place exactes du logo de lancement.
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLE_RECHARGEMENT } from '../../services/otaRapide';

const FOND = '#D7F25C'; // même fond que l'écran de lancement
const ENCRE = '#14160B';
const PERLE = '#00A686';

// Déroulé (ms).
const DUREE = 1500;
// Rien ne bouge avant : l'image de lancement est encore devant (elle s'efface en 200 ms, App.js).
const AVANCE = 250;
const DEPART = 50;
const PIED = 170;
const ARC = 330;
const SAUT = 640;
const POSE = 780;
const SORTIE = 1340;
const RECHARGEMENT_MS = 20000;

// Logo : carré de 1024, centre de l'anneau en (541, 392), rayon 283, trait 138.
const COTE = 1024;
const RAYON = 283;
const TRAIT = 138;
const APLATI = 278 / 283; // l'anneau du logo est un peu moins haut que large
// Android affiche le logo de lancement sur 200 points de large (app.json, imageWidth), l'iPhone sur toute la largeur.
const LARGEUR_ANDROID = 200;

// Aliments : image, départ (ms), place depuis le centre de l'anneau (part de la demi-largeur libre et du rayon).
const PASSAGES = [
  { image: require('../../assets/ouverture/carotte.png'), ms: 190, x: -1.42, y: 1.1 },
  { image: require('../../assets/ouverture/tomate.png'), ms: 340, x: -1.12, y: -0.98 },
  { image: require('../../assets/ouverture/haltere.png'), ms: 430, x: 0.12, y: -1.5 },
  { image: require('../../assets/ouverture/avocat.png'), ms: 530, x: 1.22, y: -0.72 },
  { image: require('../../assets/ouverture/aubergine.png'), ms: 620, x: 1.12, y: 0.92 },
];

const px = (n) => PixelRatio.roundToNearestPixel(n);
const part = (ms) => (AVANCE + ms) / (AVANCE + DUREE);
const inverse = (d) => ({ left: -d.left, top: -d.top });

// Derniers binaires dont l'image de lancement porte le logo.
const DERNIER_AVEC_LOGO = { ios: 1046, android: 33 };
const lancementVide = () => {
  try {
    return Number(require('expo-application').nativeBuildVersion) > DERNIER_AVEC_LOGO[Platform.OS];
  } catch {
    return false;
  }
};
const VIDE = lancementVide();
let jouee = VIDE && Platform.OS === 'ios';

// Tenue quand l'animation est partie, ou qu'il n'y en a pas : l'app peut alors charger son code sans la retarder.
let debut = 0;
let signaler = () => {};
export const ouverturePartie = new Promise((r) => {
  signaler = r;
});
if (jouee) signaler();
else setTimeout(signaler, 600); // filet : l'app se charge quoi qu'il arrive
/** Temps restant (ms) avant de monter l'app : le logo est alors dessiné, il ne reste qu'à s'effacer. */
export const avantMontage = () =>
  debut ? Math.max(0, debut + AVANCE + POSE + 120 - Date.now()) : 0;
// Réponse du téléphone attendue 300 ms au plus.
const vite = (p) =>
  Promise.race([
    Promise.resolve(p).catch(() => null),
    new Promise((r) => setTimeout(r, 300, null)),
  ]);

function OuverturePerle() {
  const { width, height } = useWindowDimensions();
  const [finie, setFinie] = useState(jouee);
  const [reglage, setReglage] = useState(null); // { calme } une fois les réglages du téléphone lus
  const v = useRef(new Animated.Value(0)).current;
  const passe = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (jouee) return undefined;
    jouee = true;
    // App rechargée à l'instant par une mise à jour : pas d'ouverture une seconde fois.
    Promise.all([
      vite(AccessibilityInfo.isReduceMotionEnabled?.()),
      vite(AsyncStorage.getItem(CLE_RECHARGEMENT)),
    ]).then(([calme, x]) => {
      if (x && Math.abs(Date.now() - Number(x)) < RECHARGEMENT_MS) {
        setFinie(true);
        signaler();
      } else setReglage({ calme: calme === true });
    });
    return undefined;
  }, []);

  useEffect(() => {
    if (!reglage) return undefined;
    const a = Animated.timing(v, {
      toValue: 1,
      duration: AVANCE + DUREE,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    debut = Date.now();
    a.start(() => setFinie(true));
    signaler();
    return () => a.stop();
  }, [v, reglage]);

  if (finie) return null;
  const calme = !!reglage && reglage.calme;
  const dessine = VIDE && !calme; // le « p » se dessine derrière la perle

  const k = Math.min(width, height) / COTE;
  const R = px(RAYON * k);
  const E = px(TRAIT * k);
  const H = px(488 * k); // hauteur du montant sous le centre
  const perle = px(186 * k);
  const suivre = (ms, valeurs) =>
    v.interpolate({ inputRange: ms.map(part), outputRange: valeurs, extrapolate: 'clamp' });
  const passer = () =>
    Animated.timing(passe, {
      toValue: 0,
      duration: 160,
      useNativeDriver: true,
      isInteraction: false,
    }).start(() => setFinie(true));

  // Quart de l'anneau, vu par sa fenêtre. Quand le « p » se dessine, il y tourne en suivant la perle.
  const quart = (rang, fenetre, dedans) => {
    const pas = (SAUT - ARC) / 3;
    const t0 = ARC + rang * pas;
    const tour = dessine
      ? [{ transform: [{ rotate: suivre([t0, t0 + pas], ['-90deg', '0deg']) }] }]
      : null;
    return (
      <View key={rang} style={[s.coupe, { width: R, height: R }, fenetre]}>
        <Animated.View style={[s.abs, { width: 2 * R, height: 2 * R }, dedans, tour]}>
          <View style={[s.coupe, { width: R, height: R }, inverse(dedans)]}>
            <View
              style={[
                s.abs,
                dedans,
                {
                  width: 2 * R,
                  height: 2 * R,
                  borderRadius: R,
                  borderWidth: E,
                  borderColor: ENCRE,
                },
              ]}
            />
          </View>
        </Animated.View>
      </View>
    );
  };
  // Départ à la taille du logo de lancement, centré sur l'écran comme lui.
  const e = Platform.OS === 'android' && !VIDE ? LARGEUR_ANDROID / Math.min(width, height) : 1;
  const aliment = Math.round(Math.min(64, R * 0.56));
  const libre = Math.min(width / 2 - aliment * 0.6, R * 1.42) / 1.42;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        s.fond,
        s.ecran,
        { opacity: Animated.multiply(passe, suivre([0, SORTIE, DUREE], [1, 1, 0])) },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={passer} />
      <Animated.View
        pointerEvents="none"
        style={[
          s.abs,
          {
            left: px(width / 2 + 29 * k),
            top: px(height / 2 - 120 * k),
            transform: [
              { translateX: suivre([0, DEPART], [29 * k * (e - 1), 0]) },
              { translateY: suivre([0, DEPART], [-120 * k * (e - 1), 0]) },
              { scale: suivre([0, DEPART, SORTIE, DUREE], [e, 1, 1, calme ? 1 : 1.18]) },
            ],
          },
        ]}
      >
        {PASSAGES.map((p) => (
          <Animated.View
            key={p.ms}
            style={[
              s.abs,
              {
                width: aliment,
                height: aliment,
                left: p.x * libre - aliment / 2,
                top: p.y * R - aliment / 2,
                opacity: suivre([p.ms, p.ms + (calme ? 250 : 40)], [0, 1]),
                transform: calme
                  ? [{ rotate: '-8deg' }]
                  : [
                      {
                        translateY: suivre([p.ms, p.ms + 150, p.ms + 250], [R * 0.3, -R * 0.12, 0]),
                      },
                      { rotate: suivre([p.ms, p.ms + 250], ['-50deg', '-8deg']) },
                      { scale: suivre([p.ms, p.ms + 150, p.ms + 250], [0.2, 1.2, 1]) },
                    ],
              },
            ]}
          >
            <Image source={p.image} style={{ width: aliment, height: aliment }} fadeDuration={0} />
          </Animated.View>
        ))}
        {/* Montant, puis son pied taillé en biais */}
        <View style={[s.coupe, { left: -R, top: 0, width: E, height: H }]}>
          <Animated.View
            style={[
              s.encre,
              { width: E, height: H },
              dessine && { transform: [{ translateY: suivre([0, ARC], [H, 0]) }] },
            ]}
          />
        </View>
        <View
          style={[
            s.abs,
            s.fond,
            // Son bord du haut passe par (258, 880) et (396, 824) du logo : pivot au milieu de ce bord.
            {
              left: -R - E / 2,
              top: H - 28 * k,
              width: 2 * E,
              height: E,
              transform: [{ translateY: -E / 2 }, { rotate: '-22deg' }, { translateY: E / 2 }],
            },
          ]}
        />
        {/* Anneau (trois quarts) et fin du trait */}
        <View style={[s.abs, { transform: [{ scaleY: APLATI }] }]}>
          {quart(0, { left: -R, top: -R }, { left: 0, top: 0 })}
          {quart(1, { left: 0, top: -R }, { left: -R, top: 0 })}
          {quart(2, { left: 0, top: 0 }, { left: -R, top: -R })}
          <Animated.View
            style={[
              s.abs,
              s.encre,
              { left: -px(81 * k), top: R - E, width: px(81 * k), height: E },
              dessine && { opacity: suivre([SAUT - 1, SAUT], [0, 1]) },
            ]}
          />
        </View>
        {/* La perle saute au pied du montant, le remonte, suit l'anneau, puis revient au centre */}
        <Animated.View
          style={[
            s.abs,
            {
              transform: calme
                ? []
                : [
                    {
                      translateY: VIDE
                        ? suivre([0, ARC], [H, 0])
                        : suivre([DEPART, PIED, ARC], [0, H * 0.72, 0]),
                    },
                    { rotate: suivre([ARC, SAUT], ['0deg', '270deg']) },
                    {
                      translateX: VIDE
                        ? suivre([SAUT, POSE], [-(R - E / 2), 0])
                        : suivre([DEPART, PIED, SAUT, POSE], [0, -(R - E / 2), -(R - E / 2), 0]),
                    },
                  ],
            },
          ]}
        >
          <Animated.View
            style={{
              position: 'absolute',
              left: -perle / 2,
              top: -perle / 2,
              width: perle,
              height: perle,
              borderRadius: perle / 2,
              backgroundColor: PERLE,
              transform: [
                {
                  scale: calme
                    ? suivre([PIED, SAUT, SORTIE], [1, 1.14, 1])
                    : suivre(
                        [
                          DEPART,
                          (DEPART + PIED) / 2,
                          PIED,
                          SAUT,
                          (SAUT + POSE) / 2,
                          POSE,
                          POSE + 40,
                          POSE + 80,
                          POSE + 120,
                        ],
                        [VIDE ? 0.8 : 1, VIDE ? 0.8 : 1.35, 0.8, 0.8, 1.35, 1, 0.84, 1.08, 1]
                      ),
                },
              ],
            }}
          />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

// Redessinée avec l'app (App.js), elle remettait ses vues à leur point de départ.
export default React.memo(OuverturePerle);

const s = StyleSheet.create({
  fond: { backgroundColor: FOND },
  ecran: { direction: 'ltr' }, // un logo ne se retourne pas en arabe
  abs: { position: 'absolute' },
  coupe: { position: 'absolute', overflow: 'hidden' },
  encre: { backgroundColor: ENCRE },
});
