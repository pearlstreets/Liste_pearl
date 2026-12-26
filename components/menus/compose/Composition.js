// Composition animée de la semaine, dans la fenêtre du parcours : les aliments aimés et ceux de la maison tombent
// dans l'assiette pendant que besoins, goûts et budget se cochent, puis les jours se retournent un à un sur la photo
// du plat, et « Votre semaine est prête » propose de voir ou de partager. Un toucher va droit au résultat.
// ⛔ aucune animation comptée comme interaction : generate() attend la fin des interactions, une boucle
// comptée comme interaction l'empêcherait de démarrer.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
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
import { creerStyles } from '../../ui/apparence';
import Celebration from '../../ui/anim/Celebration';
import { RESSORT, RESSORT_REBOND } from '../../ui/anim/reglages';
import { leger, succes } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { MAX_FONT, useRangeeSens } from '../muscu/kit';
import RecipeVisual from '../RecipeVisual';
import { PrimaryButton } from '../ui';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { joursComposes } from './logique';

const FOND = '#14211A'; // même fond que la composition du programme Sport
const ASSIETTE = 216;
const COCHES_MS = [650, 1350, 2050];
const PLUIE_MS = 2600; // durée minimale, même si la semaine est déjà calculée
const PAS_JOUR_MS = 120;
const RETOURNE_MS = 360;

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

const temps = (v, toValue, duration, easing, delay = 0) =>
  Animated.timing(v, { toValue, duration, delay, easing, useNativeDriver: true, isInteraction: false });

const Aliment = memo(function Aliment({ emoji, rang }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = temps(v, 1, 620, Easing.bounce, 120 + rang * 190);
    a.start();
    return () => a.stop();
  }, [v, rang]);
  const [x, y, angle] = POSES[rang];
  const r = ASSIETTE * 0.36;
  return (
    <Animated.Text
      allowFontScaling={false}
      style={[
        s.emoji,
        {
          opacity: v.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateX: x * r },
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-ASSIETTE * 1.3, y * r] }) },
            { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${angle * 8}deg`, `${angle}deg`] }) },
          ],
        },
      ]}
    >
      {emoji}
    </Animated.Text>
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

/** Un jour : dos uni, puis la photo du plat (retournement en largeur, identique sur iOS et Android). */
const Jour = memo(function Jour({ v, taille, jour, titre, recipe }) {
  return (
    <View style={{ width: taille }} accessible accessibilityLabel={`${jour}. ${titre}`}>
      <Animated.View
        style={{ transform: [{ scaleX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.02, 1] }) }] }}
      >
        <View style={[s.dos, { height: taille }]}>
          <Ionicons name="restaurant" size={22} color={MARCHE.accent} />
        </View>
        <Animated.View
          style={[s.face, { opacity: v.interpolate({ inputRange: [0, 0.49, 0.51, 1], outputRange: [0, 0, 1, 1] }) }]}
        >
          <RecipeVisual recipe={recipe} height={taille} radius={RAYON.champ} />
        </Animated.View>
      </Animated.View>
      <Text style={s.jour} numberOfLines={1} maxFontSizeMultiplier={1.15}>{jour}</Text>
    </View>
  );
});

/**
 * plan : null tant que la semaine se calcule ; etapes : [[libellé, valeur]] (trois) ; aliments : émojis à faire
 * tomber ; reduit : animations réduites ; onVoir() ferme, onPartager() ouvre le partage de la semaine.
 */
export default function Composition({ plan, etapes, aliments, reduit, onVoir, onPartager }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const rangee = useRangeeSens();
  const { width } = useWindowDimensions();
  const { recipeById, texts } = useMenus();
  const [phase, setPhase] = useState('pluie'); // pluie, jours, pret
  const [faites, setFaites] = useState(reduit ? etapes.length : 0);
  const [mini, setMini] = useState(!!reduit);
  const jours = useMemo(() => joursComposes(plan), [plan]);
  const cartes = useRef([0, 1, 2, 3, 4, 5, 6].map(() => new Animated.Value(0))).current;
  const assiette = useRef(new Animated.Value(1)).current;
  const souffle = useRef(new Animated.Value(0)).current;
  const rebond = useRef(new Animated.Value(1)).current;
  const pret = phase === 'pret';

  useEffect(() => {
    if (reduit) return undefined;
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
    return () => {
      ids.forEach(clearTimeout);
      boucle.stop();
    };
    // Une seule fois par composition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Semaine calculée et pluie finie : les jours se retournent.
  useEffect(() => {
    if (phase !== 'pluie' || !plan || !mini) return;
    setFaites(etapes.length);
    setPhase(reduit ? 'pret' : 'jours');
  }, [phase, plan, mini, reduit, etapes.length]);

  useEffect(() => {
    if (phase !== 'jours') return undefined;
    const sortie = Easing.out(Easing.cubic);
    const a = Animated.parallel([
      temps(assiette, 0, 240, sortie),
      ...jours.map((_, i) => temps(cartes[i], 1, RETOURNE_MS, Easing.inOut(Easing.quad), 260 + i * PAS_JOUR_MS)),
    ]);
    a.start();
    const ids = jours.map((_, i) => setTimeout(leger, 260 + i * PAS_JOUR_MS + RETOURNE_MS / 2));
    ids.push(setTimeout(() => setPhase('pret'), 260 + jours.length * PAS_JOUR_MS + RETOURNE_MS));
    return () => {
      a.stop();
      ids.forEach(clearTimeout);
    };
  }, [phase, jours, assiette, cartes]);

  useEffect(() => {
    if (!pret) return undefined;
    assiette.setValue(0);
    cartes.forEach((c) => c.setValue(1));
    succes();
    jouerSon('bravo');
    AccessibilityInfo.announceForAccessibility?.(t('prep.pret'));
    if (reduit) return undefined;
    rebond.setValue(0.86);
    const a = Animated.spring(rebond, { ...RESSORT_REBOND, toValue: 1, useNativeDriver: true, isInteraction: false });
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

  const taille = Math.floor(Math.min(96, (width - 2 * TAILLES.marge - 3 * ESPACE.s) / 4));
  return (
    <Pressable accessible={false} onPress={passer} style={s.ecran}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        scrollEnabled={pret}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.contenu, { paddingTop: insets.top + ESPACE.l }]}
      >
        <Animated.View style={[s.tete, { transform: [{ scale: rebond }] }]} accessibilityLiveRegion="polite">
          <Text
            style={s.titre}
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={MAX_FONT}
          >
            {t(pret ? 'prep.pret' : 'prep.titre')}
          </Text>
          <Text style={s.sous} maxFontSizeMultiplier={MAX_FONT}>
            {pret ? t('parcours.recipes', { count: plan.meals.filter((x) => x && x.recipeId && !x.free).length }) : ' '}
          </Text>
        </Animated.View>
        <View style={[s.scene, { minHeight: Math.max(ASSIETTE + ESPACE.xl, 2 * (taille + 30) + ESPACE.m) }]}>
          {phase === 'pluie' || phase === 'jours' ? (
            <Animated.View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                s.assietteZone,
                {
                  opacity: assiette,
                  transform: [
                    { scale: assiette.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                    { scale: souffle.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) },
                  ],
                },
              ]}
            >
              <View style={s.assiette}>
                <View style={s.creux} />
              </View>
              {reduit ? null : aliments.slice(0, POSES.length).map((e, i) => <Aliment key={e} emoji={e} rang={i} />)}
            </Animated.View>
          ) : null}
          {phase === 'pluie' ? null : (
            <View style={[s.jours, rangee]}>
              {jours.map((j, i) => (
                <Jour
                  key={j.day}
                  v={cartes[i]}
                  taille={taille}
                  jour={t(`days.short.${j.day}`)}
                  titre={texts.recipeTitle(j.recipeId)}
                  recipe={recipeById.get(j.recipeId)}
                />
              ))}
            </View>
          )}
        </View>
        <View style={s.carte}>
          {etapes.map(([label, valeur], i) => (
            <Etape key={label} label={label} valeur={valeur} fait={i < faites} />
          ))}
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
              <Ionicons name="share-outline" size={20} color="#FFFFFF" />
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
  contenu: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.l },
  tete: { zIndex: 1 }, // les aliments tombent derrière le titre
  titre: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: '#FFFFFF', textAlign: 'center' },
  sous: { fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: ESPACE.xs },
  scene: { justifyContent: 'center', alignItems: 'center', marginVertical: ESPACE.l },
  assietteZone: { position: 'absolute', width: ASSIETTE, height: ASSIETTE, alignItems: 'center', justifyContent: 'center' },
  assiette: {
    position: 'absolute',
    width: ASSIETTE,
    height: ASSIETTE,
    borderRadius: ASSIETTE / 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  creux: {
    width: ASSIETTE * 0.76,
    height: ASSIETTE * 0.76,
    borderRadius: ASSIETTE * 0.38,
    backgroundColor: '#F6F7F4',
    borderWidth: 2,
    borderColor: '#E4E7E0',
  },
  emoji: { position: 'absolute', fontSize: 42, lineHeight: 52 },
  jours: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: ESPACE.s },
  dos: {
    borderRadius: RAYON.champ,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  face: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  jour: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', marginTop: ESPACE.xs },
  carte: {
    borderRadius: RAYON.carte,
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.s,
  },
  etape: { flexDirection: 'row', alignItems: 'center', columnGap: ESPACE.m, minHeight: 44 },
  rond: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  etapeTxt: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: '#FFFFFF' },
  pale: { opacity: 0.5 },
  valeur: { flexShrink: 0, maxWidth: '50%', fontSize: 15, fontWeight: '700', color: MARCHE.accent },
  pied: { minHeight: 140, paddingHorizontal: TAILLES.marge, justifyContent: 'flex-end' },
  partager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: ESPACE.s, minHeight: 48, marginTop: ESPACE.xs },
  partagerTxt: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
}));
