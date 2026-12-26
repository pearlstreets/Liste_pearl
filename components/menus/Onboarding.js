// Première ouverture de Menus : carrousel d'accueil (4 diapos, photos de plats du catalogue), puis le
// questionnaire « Personnaliser mes menus » en un seul écran (foyer et régime pré-remplis, enregistrés
// aussitôt). Le marqueur `onboarded` est posé par « Composer ma semaine », qui lance la génération.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  I18nManager,
  View,
  ScrollView,
  useWindowDimensions,
  DeviceEventEmitter,
} from 'react-native';
import Questionnaire from './Questionnaire';
import PreparationMenus from './PreparationMenus';
import RecipeVisual from './RecipeVisual';
import { PrimaryButton } from './ui';
import { T, SERIF, TAILLES } from './theme';
import { MARCHE } from '../ui/marche';
import { useMenus } from './MenusContext';
import useT from './useT';
import RECIPE_IMAGES from '../../lib/menus/recipeImages';
import { introRecipeIds } from '../../lib/menus/parcours';
import { getSecureItem } from '../../services/secureStorage';
import { KEY_AUTH } from '../../lib/constants';
import { hauteurPhotoDiapo } from './hauteurPhotoDiapo';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import useTailleZone from '../ui/useTailleZone';

const SLIDES = ['s1', 's2', 's3', 's4'];

// Connecté : une session est enregistrée sur l'appareil (même règle que app/Racine.js).
async function estConnecte() {
  try {
    return !!(await getSecureItem(KEY_AUTH));
  } catch {
    return false;
  }
}

function Intro({ onStart }) {
  const t = useT();
  const { recipeById } = useMenus();
  const { width, height, onLayout } = useTailleZone();
  const { fontScale = 1 } = useWindowDimensions();
  const [zoneH, setZoneH] = useState(0);
  const [page, setPage] = useState(0);
  const [connecte, setConnecte] = useState(true); // masqué tant que l'on ne sait pas
  const veille = useRef(null);
  useEffect(() => {
    let vivant = true;
    estConnecte().then((v) => vivant && setConnecte(v));
    return () => {
      vivant = false;
      if (veille.current) clearInterval(veille.current);
    };
  }, []);
  // Après « J'ai déjà un compte » : le bouton disparaît dès que la connexion est faite.
  const ouvrirConnexion = useCallback(() => {
    try {
      DeviceEventEmitter.emit('OPEN_AUTH');
    } catch {}
    if (veille.current) clearInterval(veille.current);
    let n = 0;
    veille.current = setInterval(async () => {
      n += 1;
      const v = await estConnecte();
      if (v || n > 200) {
        clearInterval(veille.current);
        veille.current = null;
        if (v) setConnecte(true);
      }
    }, 1500);
  }, []);
  const photos = useMemo(
    () =>
      introRecipeIds(
        Object.keys(RECIPE_IMAGES).filter((id) => recipeById && recipeById.has(id)),
        (id) => {
          const r = recipeById.get(id);
          return r ? r.course : null;
        },
        SLIDES.length
      ),
    [recipeById]
  );
  const photoH = hauteurPhotoDiapo({ width, height, fontScale, zoneH });
  return (
    <View style={s.fill} onLayout={onLayout}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          // Arabe : la première diapo est à droite, la position se compte depuis la gauche.
          const p = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
          setPage(I18nManager.isRTL ? SLIDES.length - 1 - p : p);
        }}
        onLayout={(e) => setZoneH(e.nativeEvent.layout.height)}
        style={{ flex: 1 }}
      >
        {SLIDES.map((k, i) => (
          <View key={k} style={{ width }}>
            <RecipeVisual recipe={photos[i] ? recipeById.get(photos[i]) : null} height={photoH} />
            <View style={s.slideTxt}>
              <TexteEquilibre style={s.title} lignesMax={2}>{t(`parcours.intro.${k}Title`)}</TexteEquilibre>
              <View style={s.trait} />
              <TexteEquilibre style={s.text}>{t(`parcours.intro.${k}Text`)}</TexteEquilibre>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={s.dots}>
        {SLIDES.map((k, i) => (
          <View key={k} style={[s.dot, i === page && s.dotOn]} />
        ))}
      </View>
      <View style={s.footer}>
        <PrimaryButton label={t('parcours.intro.start')} onPress={onStart} style={s.noir} />
        {connecte ? null : (
          <PrimaryButton
            soft
            label={t('parcours.intro.haveAccount')}
            onPress={ouvrirConnexion}
            style={{ marginTop: 12 }}
          />
        )}
      </View>
    </View>
  );
}

export default function Onboarding() {
  const { finishOnboarding } = useMenus();
  const [intro, setIntro] = useState(true);
  // Les réponses sont déjà enregistrées : la fin pose seulement le marqueur, et compose la semaine si on le veut.
  // « Composer ma semaine » : l'animation de préparation d'abord, puis la semaine (sans composer : direct).
  const [prepa, setPrepa] = useState(false);
  const onFinish = useCallback(
    (generate) => {
      if (generate === false) return finishOnboarding(null, { generate: false });
      setPrepa(true);
      return undefined;
    },
    [finishOnboarding]
  );
  const apresPrepa = useCallback(() => finishOnboarding(null, { generate: true }), [finishOnboarding]);
  if (prepa) return <PreparationMenus onFinish={apresPrepa} />;
  if (intro) return <Intro onStart={() => setIntro(false)} />;
  return <Questionnaire onboarding onFinish={onFinish} onClose={() => setIntro(true)} />;
}

const s = creerStyles(() => ({
  fill: { flex: 1, backgroundColor: T.bg },
  slideTxt: { paddingHorizontal: TAILLES.marge + 4, paddingTop: 24, alignItems: 'center' },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: T.ink,
    lineHeight: 32,
    textAlign: 'center',
  },
  trait: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: T.brand,
    marginTop: 12,
  },
  text: { fontSize: 16, color: T.muted, lineHeight: 23, textAlign: 'center', marginTop: 12 },
  dots: { flexDirection: 'row', justifyContent: 'center', paddingVertical: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: T.border, marginHorizontal: 4 },
  dotOn: { width: 26, backgroundColor: T.brand },
  footer: { paddingHorizontal: TAILLES.marge, paddingBottom: 16 },
  noir: { backgroundColor: MARCHE.accent },
}));
