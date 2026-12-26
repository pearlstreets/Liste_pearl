// Composition animée de la semaine, dans la fenêtre du parcours : sur le vert de l'ouverture, les photos des aliments
// aimés et de la maison tournent en spirale autour de l'assiette et y plongent une à une, pendant que besoins, goûts et
// budget se cochent. Puis l'assiette éclate : chaque plat surgit en grand et file à sa place dans la mosaïque, celui du
// jour en dernier et en grand. Fond clair, « Votre semaine est prête » : voir ou partager. Un toucher va droit au
// résultat.
// ⛔ aucune animation comptée comme interaction : generate() attend la fin des interactions, une boucle
// comptée comme interaction l'empêcherait de démarrer.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  I18nManager,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, RAYON, TAILLES } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';
import Celebration from '../../ui/anim/Celebration';
import { RESSORT, RESSORT_REBOND } from '../../ui/anim/reglages';
import { leger, succes } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { MAX_FONT, useRangeeSens } from '../muscu/kit';
import RecipeVisual from '../RecipeVisual';
import PhotoAliment from './PhotoAliment';
import { PrimaryButton } from '../ui';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { jourDeDate } from '../../../lib/menus/demanderRecettes';
import { toISO } from '../../../lib/menus/weeks';
import { joursComposes, mosaique } from './logique';

const FOND = '#D7F25C'; // même vert que l'ouverture de l'app
const ENCRE = '#14160A';
const ASSIETTE = 176;
const COCHES_MS = [1100, 2300, 3500];
const TOUR_MS = 2200; // un aliment : arrivée, tour de l'assiette, plongeon
const ECART_MS = TOUR_MS / 10; // un plongeon à la fois, régulier
const PLUIE_MS = 4300; // durée minimale, même si la semaine est déjà calculée
const ECLAT_MS = 420;
const PLAT_MS = 900; // un plat : surgit, se montre, file à sa place
const PAS_PLAT_MS = 520;
const ALIMENT = 66;
const COCHES_PX = 164; // carte des trois étapes, sous l'assiette
const LARGEUR_MAX = 560; // tablette
const RAYON_PX = 700; // rayons de lumière : jusqu'aux bords de l'écran

// Où chaque aliment se pose dans l'assiette (part du rayon) et sa rotation finale.
const POSES = [
  [0, 0, -8],
  [-0.42, -0.2, 14],
  [0.42, -0.16, -16],
  [-0.2, 0.4, 10],
  [0.26, 0.4, -12],
  [0.04, -0.46, 18],
  [-0.56, 0.18, -20],
  [0.58, 0.2, 16],
  [-0.3, -0.5, -10],
  [0.36, -0.5, 12],
];
// Dégradé sous le nom du plat : une petite image étirée, sans marches visibles, dans le code pour être là aussitôt.
const OMBRE = {
  uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAEACAYAAACUF9fcAAABy0lEQVR42p3IQxMeBgAG4Y3d2Elj27ZtozEbO43d2EZj2/pvvWb2vXyTnXkuC4VURH5nFJUCRjHJUVwKGCUkR0kpYJSSHKUlRxnJUVZylJMc5SVHBeEPyVFRclQSKkuOKpKjqlBNclQXakiOmkItobbkqCPUlRz1hPrCn5KjgdBQaCQ5GgtNhKZCM8nRXGghtBRaCa0lRxuhrdBOaC90EDpKjk5CZ6GL0FXoJnQXegg9hV6So7fQR+gr9BP6CwOEgcIgYbAwRBgqDBOGCyOEkZJjlDBaGCOMFcYJ44UJwkRhkjBZmCJMFaYJ04UZwkxhljBbmCPMFeYJ84W/hAXCQmGRsFhYIiwVlgnLhRXCSmGVsFr4W1gjOdYK64T1wgZho7BJ2CxsEbYK24Ttwg5hp/CPsEvYLewR9gr7JMd+4YBwUDgkHBaOCEeFY8K/wnHJcUI4KZwSTgtnhLPCOclxXrggXBQuCZclxxXhqnBNuC45bgg3hVvCbclxR/hPuCs57gn3JccD4aHwSHI8Fp5IjqfCM8nxXHK8EF5KjlfCa8nxRnK8lRzvJMd7yfFBcnyUHJ8kx2fJ8UUKGF8lxzcpYHyXAsYP+Z3x81f/A2eWeXDu7ccuAAAAAElFTkSuQmCC',
};
const RAYONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const temps = (v, toValue, duration, easing, delay = 0) =>
  Animated.timing(v, { toValue, duration, delay, easing, useNativeDriver: true, isInteraction: false });
const enBoucle = (v, duration) => Animated.loop(temps(v, 1, duration, Easing.linear), { isInteraction: false });

/** Un aliment : il arrive de loin, tourne autour de l'assiette et plonge dedans, encore et encore ; il y reste posé. */
const Aliment = memo(function Aliment({ aliment, rang, orbite }) {
  const v = useRef(new Animated.Value(0)).current;
  const pose = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const boucle = enBoucle(v, TOUR_MS);
    const depart = setTimeout(() => boucle.start(), rang * ECART_MS);
    const arrivee = Animated.spring(pose, {
      ...RESSORT,
      toValue: 1,
      delay: rang * ECART_MS + TOUR_MS - 60,
      useNativeDriver: true,
      isInteraction: false,
    });
    arrivee.start();
    return () => {
      clearTimeout(depart);
      boucle.stop();
      arrivee.stop();
    };
  }, [v, pose, rang]);
  const [x, y, angle] = POSES[rang];
  const r = ASSIETTE * 0.34;
  const debut = rang * 144; // places régulières autour de l'assiette quand tous tournent
  const photo = <PhotoAliment cle={aliment.cle} emoji={aliment.emoji} taille={ALIMENT} />;
  return (
    <>
      <Animated.View
        style={[
          s.centre,
          {
            opacity: pose.interpolate({ inputRange: [0, 0.1], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [{ translateX: x * r }, { translateY: y * r }, { rotate: `${angle}deg` }, { scale: pose }],
          },
        ]}
      >
        {photo}
      </Animated.View>
      <Animated.View
        style={[
          s.centre,
          s.devant,
          {
            opacity: v.interpolate({ inputRange: [0, 0.001, 0.12, 0.94, 1], outputRange: [0, 0, 1, 1, 0] }),
            transform: [
              { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${debut}deg`, `${debut + 360}deg`] }) },
              {
                translateX: v.interpolate({
                  inputRange: [0, 0.14, 0.3, 0.7, 0.86, 1],
                  outputRange: [orbite * 1.9, orbite * 1.25, orbite, orbite * 0.94, orbite * 0.62, 0],
                }),
              },
              { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${-debut}deg`, `${-debut - 360}deg`] }) },
              { scale: v.interpolate({ inputRange: [0, 0.3, 0.75, 1], outputRange: [0.4, 1, 1.12, 0.6] }) },
            ],
          },
        ]}
      >
        {photo}
      </Animated.View>
    </>
  );
});

/** Onde qui part de l'assiette. */
const Onde = memo(function Onde({ delai }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const boucle = enBoucle(v, 2200);
    const depart = setTimeout(() => boucle.start(), delai);
    return () => {
      clearTimeout(depart);
      boucle.stop();
    };
  }, [v, delai]);
  return (
    <Animated.View
      style={[
        s.centre,
        s.onde,
        {
          opacity: v.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.6, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
        },
      ]}
    />
  );
});

const Etape = memo(function Etape({ label, valeur, fait }) {
  const rangee = useRangeeSens();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!fait) return undefined;
    v.setValue(0.4);
    const a = Animated.spring(v, { ...RESSORT, toValue: 1, useNativeDriver: true, isInteraction: false });
    a.start();
    return () => a.stop();
  }, [fait, v]);
  return (
    <View style={[s.etape, rangee]} accessible accessibilityLabel={[label, valeur].filter(Boolean).join('. ')}>
      <Animated.View style={[s.rond, fait && s.rondOn, { transform: [{ scale: v }] }]}>
        {fait ? <Ionicons name="checkmark" size={15} color={MARCHE.surAccent} /> : null}
      </Animated.View>
      <Text style={[s.etapeTxt, !fait && s.pale]} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
        {label}
      </Text>
      {fait && valeur ? (
        <Text style={s.valeur} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>{valeur}</Text>
      ) : null}
    </View>
  );
});

/** Un jour : son plat surgit en grand au centre, puis file à sa place (case de la mosaïque, repérée depuis le centre). */
const Jour = memo(function Jour({ v, grand, place, heros, jour, titre, recipe }) {
  const { x, y, w, h } = place;
  const agrandi = Math.max(1, grand / w); // la photo est rendue à sa plus grande taille : nette en vol comme posée
  const W = w * agrandi;
  const H = h * agrandi;
  const petit = 1 / agrandi;
  const vers = (n) => v.interpolate({ inputRange: [0, 0.62, 1], outputRange: [0, 0, n] });
  return (
    <>
      <Animated.View
        style={[
          s.centre,
          {
            width: W,
            height: H,
            opacity: v.interpolate({ inputRange: [0, 0.08], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [
              { translateX: vers(x) },
              { translateY: vers(y) },
              { rotate: v.interpolate({ inputRange: [0, 0.24, 0.62, 0.82, 1], outputRange: ['-28deg', '3deg', '0deg', '6deg', '0deg'] }) },
              { scale: v.interpolate({ inputRange: [0, 0.24, 0.36, 0.62, 0.92, 1], outputRange: [0.1, 1.08, 1, 1.03, petit * 0.94, petit] }) },
            ],
          },
        ]}
      >
        {/* Arrondi agrandi d'autant que la photo sera réduite : le même que partout une fois à sa place. */}
        <RecipeVisual recipe={recipe} height={H} radius={RAYON.champ * agrandi} />
      </Animated.View>
      <Animated.View
        style={[
          s.centre,
          s.legende,
          {
            width: w,
            height: h,
            opacity: v.interpolate({ inputRange: [0, 0.94, 1], outputRange: [0, 0, 1] }),
            transform: [{ translateX: x }, { translateY: y }],
          },
        ]}
        accessible
        accessibilityLabel={`${jour}. ${titre}`}
      >
        {/* image-taille-ok: ombre en dégradé, pas une photo ; largeur et hauteur imposées, étirement voulu */}
        <Image source={OMBRE} style={[s.voile, { width: w }]} resizeMode="stretch" fadeDuration={0} />
        <Text style={[s.puce, heros && s.puceHeros]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{jour}</Text>
        <Text style={[s.plat, heros && s.platHeros]} numberOfLines={2} maxFontSizeMultiplier={1.15}>{titre}</Text>
      </Animated.View>
    </>
  );
});

/** Un chiffre de la semaine et ce qu'il est. */
const Chiffre = memo(function Chiffre({ valeur, label, premier }) {
  return (
    <View style={[s.chiffre, !premier && s.trait]} accessible accessibilityLabel={`${label}. ${valeur}`}>
      <Text style={s.nombre} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={MAX_FONT}>
        {valeur}
      </Text>
      <Text style={s.chiffreTxt} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>{label}</Text>
    </View>
  );
});

/**
 * plan : null tant que la semaine se calcule ; etapes : [[libellé, valeur]] (trois) ; aliments : [{ cle, emoji }] à
 * faire tourner ; reduit : animations réduites ; onVoir() ferme, onPartager() ouvre le partage de la semaine.
 */
export default function Composition({ plan, etapes, aliments, reduit, onVoir, onPartager }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const rangee = useRangeeSens();
  const { width, height } = useWindowDimensions();
  const { recipeById, texts } = useMenus();
  const [phase, setPhase] = useState('pluie'); // pluie, jours, pret
  const [faites, setFaites] = useState(reduit ? etapes.length : 0);
  const [mini, setMini] = useState(!!reduit);
  // Plat du jour en grand (à défaut le premier de la semaine), sorti en dernier ; les autres dans l'ordre des jours.
  const jours = useMemo(() => {
    const tous = joursComposes(plan);
    const auj = jourDeDate(plan, toISO(new Date()));
    const heros = tous.find((j) => j.day === auj) || tous[0];
    return heros ? [...tous.filter((j) => j !== heros), { ...heros, heros: true, ceSoir: heros.day === auj && heros.soir }] : [];
  }, [plan]);
  const cartes = useRef([0, 1, 2, 3, 4, 5, 6].map(() => new Animated.Value(0))).current;
  const assiette = useRef(new Animated.Value(1)).current;
  const souffle = useRef(new Animated.Value(0)).current;
  const soleil = useRef(new Animated.Value(0)).current;
  const eclat = useRef(new Animated.Value(0)).current;
  const rebond = useRef(new Animated.Value(1)).current;
  const clair = useRef(new Animated.Value(reduit ? 1 : 0)).current; // le vert laisse place au fond de l'app
  const pret = phase === 'pret';

  useEffect(() => {
    if (reduit || pret) return undefined; // résultat affiché : plus de coche ni de boucle en route
    const ids = COCHES_MS.slice(0, etapes.length).map((ms, i) =>
      setTimeout(() => {
        leger();
        setFaites((n) => Math.max(n, i + 1));
      }, ms)
    );
    ids.push(setTimeout(() => setMini(true), PLUIE_MS));
    const doux = Easing.inOut(Easing.sin);
    const boucle = Animated.loop(Animated.sequence([temps(souffle, 1, 700, doux), temps(souffle, 0, 700, doux)]), {
      isInteraction: false,
    });
    boucle.start();
    const rayons = enBoucle(soleil, 16000);
    rayons.start();
    return () => {
      ids.forEach(clearTimeout);
      boucle.stop();
      rayons.stop();
    };
    // Une seule fois par composition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pret]);

  // Semaine calculée et pluie finie : l'assiette éclate, les plats sortent.
  useEffect(() => {
    if (phase !== 'pluie' || !plan || !mini) return;
    setFaites(etapes.length);
    setPhase(reduit ? 'pret' : 'jours');
  }, [phase, plan, mini, reduit, etapes.length]);

  useEffect(() => {
    if (phase !== 'jours') return undefined;
    const sortie = Easing.out(Easing.cubic);
    const depart = (i) => ECLAT_MS * 0.6 + i * PAS_PLAT_MS;
    const a = Animated.parallel([
      temps(assiette, 0, ECLAT_MS * 0.7, Easing.in(Easing.cubic)),
      temps(eclat, 1, ECLAT_MS * 1.6, sortie, ECLAT_MS * 0.45),
      ...jours.map((_, i) => temps(cartes[i], 1, PLAT_MS, Easing.linear, depart(i))),
    ]);
    a.start();
    const ids = jours.map((_, i) => setTimeout(leger, depart(i) + PLAT_MS * 0.2));
    ids.push(setTimeout(() => setPhase('pret'), depart(jours.length - 1) + PLAT_MS));
    return () => {
      a.stop();
      ids.forEach(clearTimeout);
    };
  }, [phase, jours, assiette, eclat, cartes]);

  useEffect(() => {
    if (!pret) return undefined;
    assiette.setValue(0);
    eclat.setValue(1);
    cartes.forEach((c) => c.setValue(1));
    succes();
    jouerSon('bravo');
    AccessibilityInfo.announceForAccessibility?.(t('prep.pret'));
    if (reduit) return undefined;
    rebond.setValue(0.86);
    const a = Animated.parallel([
      Animated.spring(rebond, { ...RESSORT_REBOND, toValue: 1, useNativeDriver: true, isInteraction: false }),
      temps(clair, 1, 380, Easing.out(Easing.quad)),
    ]);
    a.start();
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pret]);

  // Toucher l'écran : droit au résultat (dès que la semaine est calculée).
  const passer = () => {
    if (pret) return;
    setMini(true);
    if (!plan) return;
    setFaites(etapes.length);
    setPhase('pret');
  };

  // Zone entre le titre et les chiffres : l'assiette et les étapes d'abord, puis la mosaïque, à la même place.
  const largeur = Math.min(width, LARGEUR_MAX) - 2 * TAILLES.marge;
  const zone = Math.max(320, Math.min(largeur * 1.35, height - insets.top - Math.max(insets.bottom, ESPACE.m) - 296));
  const scene = zone - COCHES_PX;
  const orbite = Math.min(170, Math.max(scene / 2 + ALIMENT * 0.3, ASSIETTE * 0.72), width / 2 - ALIMENT * 0.62);
  const grand = Math.min(270, zone * 0.62, largeur * 0.7);
  // En arabe, le premier jour est à droite.
  const sens = rangee || I18nManager.isRTL ? -1 : 1;
  const cases = useMemo(() => mosaique(jours.length, largeur, zone, ESPACE.s), [jours.length, largeur, zone]);
  const recettes = pret ? plan.meals.filter((x) => x && x.recipeId && !x.free).length : 0;
  return (
    <Pressable accessible={false} onPress={passer} style={s.ecran}>
      <StatusBar barStyle={pret || reduit ? selonMode('dark-content', 'light-content') : 'dark-content'} />
      <Animated.View pointerEvents="none" style={[s.fondClair, { opacity: clair }]} />
      <ScrollView
        scrollEnabled={pret}
        showsVerticalScrollIndicator={pret}
        style={pret ? null : s.defile}
        contentContainerStyle={[s.contenu, { paddingTop: insets.top + ESPACE.l }]}
      >
        <Animated.View style={[s.tete, { transform: [{ scale: rebond }] }]} accessibilityLiveRegion="polite">
          <Text
            style={[s.titre, (pret || reduit) && s.titrePret]}
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={MAX_FONT}
          >
            {t(pret ? 'prep.pret' : 'prep.titre')}
          </Text>
        </Animated.View>
        <View style={[s.scene, { width: largeur, height: zone }]}>
          {pret ? null : (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[s.centre, { top: scene / 2 }]}
            >
              {reduit ? null : (
                <Animated.View
                  style={[
                    s.centre,
                    { transform: [{ rotate: soleil.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] },
                  ]}
                >
                  {RAYONS.map((i) => (
                    <View key={i} style={[s.centre, s.rayon, { transform: [{ rotate: `${i * 30}deg` }, { translateY: -RAYON_PX / 2 }] }]} />
                  ))}
                </Animated.View>
              )}
              <Animated.View
                style={[
                  s.centre,
                  {
                    opacity: assiette.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
                    transform: [
                      { scale: assiette.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.1, 1.12, 1] }) },
                      { rotate: assiette.interpolate({ inputRange: [0, 1], outputRange: ['200deg', '0deg'] }) },
                      { scale: souffle.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) },
                    ],
                  },
                ]}
              >
                {reduit ? null : [0, 1100].map((d) => <Onde key={d} delai={d} />)}
                <View style={[s.centre, s.assiette]}>
                  <View style={s.creux} />
                </View>
                {reduit
                  ? null
                  : aliments
                      .slice(0, POSES.length)
                      .map((a, i) => <Aliment key={a.cle} aliment={a} rang={i} orbite={orbite} />)}
              </Animated.View>
              <Animated.View
                style={[
                  s.centre,
                  s.eclat,
                  {
                    opacity: eclat.interpolate({ inputRange: [0, 0.01, 0.3, 1], outputRange: [0, 0.95, 0.6, 0] }),
                    transform: [{ scale: eclat.interpolate({ inputRange: [0, 1], outputRange: [0.2, 10] }) }],
                  },
                ]}
              />
            </View>
          )}
          {phase === 'pluie' ? (
            <View style={s.carte}>
              {etapes.map(([label, valeur], i) => (
                <Etape key={label} label={label} valeur={valeur} fait={i < faites} />
              ))}
            </View>
          ) : null}
          {/* Plats montés dès que la semaine est calculée : leurs photos se chargent pendant que l'assiette se remplit. */}
          <View
            style={s.centre}
            accessibilityElementsHidden={!pret}
            importantForAccessibility={pret ? 'auto' : 'no-hide-descendants'}
          >
            {jours.map((j, i) => (
              <Jour
                key={j.day}
                v={cartes[i]}
                grand={grand}
                place={{ ...cases[i], x: sens * cases[i].x }}
                heros={!!j.heros}
                jour={j.ceSoir ? t('ceSoir.title') : t(`days.short.${j.day}`)}
                titre={texts.recipeTitle(j.recipeId)}
                recipe={recipeById.get(j.recipeId)}
              />
            ))}
          </View>
        </View>
        {/* Place gardée dès le début, comme les boutons. */}
        <View style={[s.chiffres, rangee, { width: largeur }]}>
          {pret ? (
            <>
              <Chiffre premier valeur={String(recettes)} label={t('nav.discover')} />
              {etapes.filter(([, valeur]) => valeur).map(([label, valeur]) => <Chiffre key={label} valeur={valeur} label={label} />)}
            </>
          ) : null}
        </View>
      </ScrollView>
      {/* Place gardée dès le début : rien ne bouge quand les boutons arrivent. */}
      <View style={[s.pied, { paddingBottom: Math.max(insets.bottom, ESPACE.m) + ESPACE.s }]}>
        {pret ? (
          <>
            <PrimaryButton label={t('prep.voir')} onPress={onVoir} />
            <TouchableOpacity
              onPress={onPartager}
              style={[s.partager, rangee]}
              accessibilityRole="button"
              accessibilityLabel={t('viral.shareWeek')}
            >
              <Ionicons name="share-outline" size={20} color={MARCHE.ink} />
              <Text style={s.partagerTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {t('viral.shareWeek')}
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>
      <Celebration visible={pret} />
    </Pressable>
  );
}

const s = creerStyles(() => ({
  ecran: { flex: 1, backgroundColor: FOND },
  fondClair: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: MARCHE.bg },
  defile: { overflow: 'visible' }, // les rayons passent aussi derrière les boutons
  contenu: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.s },
  tete: { zIndex: 1, alignSelf: 'stretch' }, // les aliments tombent derrière le titre
  titre: { fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -0.8, color: ENCRE, textAlign: 'center' },
  titrePret: { color: MARCHE.ink },
  scene: { justifyContent: 'center', alignItems: 'center', marginTop: ESPACE.l, marginBottom: ESPACE.m },
  centre: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  devant: { zIndex: 1 }, // en vol : au-dessus des aliments déjà posés
  assiette: {
    width: ASSIETTE,
    height: ASSIETTE,
    borderRadius: ASSIETTE / 2,
    backgroundColor: '#FFFFFF',
  },
  onde: { width: ASSIETTE, height: ASSIETTE, borderRadius: ASSIETTE / 2, borderWidth: 3, borderColor: '#FFFFFF' },
  eclat: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFFFFF' },
  // Triangle dont la pointe est au centre
  rayon: {
    width: 0,
    height: 0,
    borderLeftWidth: RAYON_PX * 0.12,
    borderRightWidth: RAYON_PX * 0.12,
    borderTopWidth: RAYON_PX,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: 'rgba(255,255,255,0.28)',
  },
  creux: {
    width: ASSIETTE * 0.76,
    height: ASSIETTE * 0.76,
    borderRadius: ASSIETTE * 0.38,
    backgroundColor: '#F6F7F4',
    borderWidth: 2,
    borderColor: '#E4E7E0',
  },
  legende: { alignItems: 'flex-start', justifyContent: 'space-between', borderRadius: RAYON.champ, overflow: 'hidden', padding: ESPACE.s },
  voile: { position: 'absolute', left: 0, bottom: 0, height: '62%' },
  puce: {
    maxWidth: '100%',
    borderRadius: 8,
    overflow: 'hidden',
    paddingHorizontal: ESPACE.s,
    paddingVertical: 3,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    color: ENCRE,
    backgroundColor: '#FFFFFF',
  },
  puceHeros: { fontSize: 15, lineHeight: 20, backgroundColor: MARCHE.accent },
  plat: { alignSelf: 'stretch', fontSize: 13, lineHeight: 16, fontWeight: '700', color: '#FFFFFF' },
  platHeros: { fontSize: 20, lineHeight: 25, fontWeight: '800', padding: ESPACE.xs },
  chiffres: { flexDirection: 'row', minHeight: 68 },
  chiffre: { flex: 1, alignItems: 'center', paddingHorizontal: ESPACE.xs },
  trait: { borderStartWidth: 1, borderStartColor: MARCHE.border },
  nombre: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5, color: MARCHE.ink },
  chiffreTxt: { fontSize: 13, lineHeight: 17, fontWeight: '500', color: MARCHE.muted, textAlign: 'center' },
  carte: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: RAYON.carte,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.s,
  },
  etape: { flexDirection: 'row', alignItems: 'center', columnGap: ESPACE.m, minHeight: 44 },
  rond: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#B7BCC2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  etapeTxt: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: ENCRE },
  pale: { opacity: 0.5 },
  valeur: { flexShrink: 0, maxWidth: '50%', fontSize: 15, fontWeight: '700', color: ENCRE },
  pied: { width: '100%', maxWidth: LARGEUR_MAX, alignSelf: 'center', minHeight: 140, paddingHorizontal: TAILLES.marge, justifyContent: 'flex-end' },
  partager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: ESPACE.s, minHeight: 48, marginTop: ESPACE.xs },
  partagerTxt: { fontSize: 16, fontWeight: '700', color: MARCHE.ink },
}));
