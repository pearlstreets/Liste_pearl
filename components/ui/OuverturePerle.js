// Ouverture de l'app, une fois par lancement à froid : le logo de l'écran de lancement prend vie, sans disparaître ni se
// redessiner. La perle en sort, court le long du « p », des aliments et un haltère sautent sur son passage, puis elle
// revient à sa place et l'app apparaît. Toucher l'écran la passe.
// L'app se charge dessous pendant ce temps : une seule valeur, jouée par le système, conduit tout (chargement du code
// compris, rien ne saccade). Pas de SVG ni d'image pour le « p » : des vues, dessinées dès la première image, à la
// taille et à la place exactes du logo de lancement.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, PixelRatio, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLE_RECHARGEMENT } from '../../services/otaRapide';

const FOND = '#D7F25C'; // même fond que l'écran de lancement
const ENCRE = '#14160B';
const PERLE = '#00A686';

// Déroulé (ms).
const DUREE = 2650;
const DEPART = 220;
const PIED = 520;
const ARC = 800;
const SAUT = 1560;
const POSE = 1820;
const SORTIE = 2300;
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
  { image: require('../../assets/ouverture/carotte.png'), ms: 540, x: -1.42, y: 1.1 },
  { image: require('../../assets/ouverture/tomate.png'), ms: 900, x: -1.12, y: -0.98 },
  { image: require('../../assets/ouverture/haltere.png'), ms: 1080, x: 0.12, y: -1.5 },
  { image: require('../../assets/ouverture/avocat.png'), ms: 1260, x: 1.22, y: -0.72 },
  { image: require('../../assets/ouverture/aubergine.png'), ms: 1450, x: 1.12, y: 0.92 },
];

const px = (n) => PixelRatio.roundToNearestPixel(n);
const part = (ms) => ms / DUREE;
let jouee = false;

export default function OuverturePerle() {
  const { width, height } = useWindowDimensions();
  const [finie, setFinie] = useState(jouee);
  const v = useRef(new Animated.Value(0)).current;
  const passe = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (jouee) return undefined;
    jouee = true;
    const fin = () => setFinie(true);
    const a = Animated.timing(v, {
      toValue: 1,
      duration: DUREE,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    a.start(fin);
    // Animations réduites, ou app rechargée à l'instant par une mise à jour : pas d'ouverture.
    AccessibilityInfo.isReduceMotionEnabled?.().then((r) => r && fin()).catch(() => {});
    AsyncStorage.getItem(CLE_RECHARGEMENT)
      .then((x) => x && Math.abs(Date.now() - Number(x)) < RECHARGEMENT_MS && fin())
      .catch(() => {});
    return () => a.stop();
  }, [v]);

  if (finie) return null;

  const k = Math.min(width, height) / COTE;
  const R = px(RAYON * k);
  const E = px(TRAIT * k);
  const H = px(488 * k); // hauteur du montant sous le centre
  const perle = px(186 * k);
  const suivre = (ms, valeurs) =>
    v.interpolate({ inputRange: ms.map(part), outputRange: valeurs, extrapolate: 'clamp' });
  const passer = () =>
    Animated.timing(passe, { toValue: 0, duration: 160, useNativeDriver: true, isInteraction: false }).start(() =>
      setFinie(true)
    );

  // Quart de l'anneau, vu par sa fenêtre.
  const quart = (rang, fenetre, dedans) => (
    <View key={rang} style={[s.coupe, { width: R, height: R }, fenetre]}>
      <View style={[s.abs, dedans, { width: 2 * R, height: 2 * R, borderRadius: R, borderWidth: E, borderColor: ENCRE }]} />
    </View>
  );
  // Départ à la taille du logo de lancement, centré sur l'écran comme lui.
  const e = Platform.OS === 'android' ? LARGEUR_ANDROID / Math.min(width, height) : 1;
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
              { scale: suivre([0, DEPART, SORTIE, DUREE], [e, 1, 1, 1.18]) },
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
                opacity: suivre([p.ms, p.ms + 60], [0, 1]),
                transform: [
                  { translateY: suivre([p.ms, p.ms + 220, p.ms + 380], [R * 0.3, -R * 0.12, 0]) },
                  { rotate: suivre([p.ms, p.ms + 380], ['-50deg', '-8deg']) },
                  { scale: suivre([p.ms, p.ms + 220, p.ms + 380], [0.2, 1.2, 1]) },
                ],
              },
            ]}
          >
            <Image source={p.image} style={{ width: aliment, height: aliment }} fadeDuration={0} />
          </Animated.View>
        ))}
        {/* Montant, puis son pied taillé en biais */}
        <View style={[s.abs, s.encre, { left: -R, top: 0, width: E, height: H }]} />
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
          <View style={[s.abs, s.encre, { left: -px(81 * k), top: R - E, width: px(81 * k), height: E }]} />
        </View>
        {/* La perle saute au pied du montant, le remonte, suit l'anneau, puis revient au centre */}
        <Animated.View
          style={[
            s.abs,
            {
              transform: [
                { translateY: suivre([DEPART, PIED, ARC], [0, H * 0.72, 0]) },
                { rotate: suivre([ARC, SAUT], ['0deg', '270deg']) },
                { translateX: suivre([DEPART, PIED, SAUT, POSE], [0, -(R - E / 2), -(R - E / 2), 0]) },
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
                  scale: suivre(
                    [DEPART, (DEPART + PIED) / 2, PIED, SAUT, (SAUT + POSE) / 2, POSE, POSE + 90, POSE + 190, POSE + 290],
                    [1, 1.35, 0.8, 0.8, 1.35, 1, 0.84, 1.08, 1]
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

const s = StyleSheet.create({
  fond: { backgroundColor: FOND },
  ecran: { direction: 'ltr' }, // un logo ne se retourne pas en arabe
  abs: { position: 'absolute' },
  coupe: { position: 'absolute', overflow: 'hidden' },
  encre: { backgroundColor: ENCRE },
});
