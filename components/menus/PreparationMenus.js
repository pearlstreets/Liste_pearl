// Préparation animée des menus, juste après le questionnaire de première ouverture (« Composer ma semaine »).
// Volontairement différente de celle de Muscu (anneau sur fond sombre) : fond crème et orange, compteur des
// recettes passées au crible, 7 ronds des jours qui se remplissent chacun d'une vraie photo de plat (rebond,
// « plop », petite vibration), une étape à la fois sous les ronds, puis « Votre semaine est prête » avec son
// bravo et le bouton « Voir mes menus » ; la suite vient seule après PAUSE_MS. Environ 4,5 s en tout.
// Réduire les animations : tout s'affiche d'un coup. Lecteur d'écran : étapes et fin annoncées.
// Minuteurs et animations arrêtés au démontage ; onFinish appelé une seule fois.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  Animated,
  Easing,
  AccessibilityInfo,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../ui/IoniconsSens';
import { useMenus } from './MenusContext';
import useT from './useT';
import { PrimaryButton } from './ui';
import RECIPE_IMAGES from '../../lib/menus/recipeImages';
import { introRecipeIds } from '../../lib/menus/parcours';
import { leger, succes } from '../../lib/natif/haptique';
import { jouerSon } from '../../lib/natif/sons';
import { MARCHE, TAILLES, ESPACE } from '../ui/marche';
import { SOMBRE, creerStyles } from '../ui/apparence';

/** Nombre de jours remplis, délai avant le premier, temps entre deux jours, pause sur « prête » (ms). */
export const JOURS = 7;
export const DEBUT_MS = 450;
export const PAS_MS = 520;
export const PAUSE_MS = 2600;
/** Étapes affichées une à une sous les ronds. */
export const ETAPES = ['gouts', 'saison', 'equilibre', 'courses'];
const ORANGE = '#FF7A1A';

/** Étape affichée quand n jours sur JOURS sont remplis. */
export function etapeDe(n) {
  const v = Number(n) || 0;
  return Math.max(0, Math.min(ETAPES.length - 1, Math.floor((v * ETAPES.length) / (JOURS + 1))));
}

/** Libellés courts des jours, lundi d'abord (« Lun », « Mar »…). */
function joursCourts(lang) {
  return Array.from({ length: JOURS }, (_, i) => {
    try {
      const l = new Date(2024, 0, 1 + i, 12).toLocaleDateString(lang, { weekday: 'short' }).replace('.', '');
      return l.charAt(0).toUpperCase() + l.slice(1);
    } catch {
      return String(i + 1);
    }
  });
}

const nombre = (n, lang) => {
  try {
    return Number(n).toLocaleString(lang);
  } catch {
    return String(n);
  }
};

export default function PreparationMenus({ onFinish }) {
  const t = useT();
  const { i18n } = useTranslation();
  const lang = (i18n && i18n.language) || 'fr';
  const { recipeById } = useMenus();
  const { width } = useWindowDimensions();
  // Ronds des jours : 7 sur une ligne, taille fixe (toujours des ronds, jamais d'ovale).
  const rond = Math.max(34, Math.min(46, Math.floor((width - TAILLES.marge * 2 - 6 * 6) / JOURS)));
  const jours = useMemo(() => joursCourts(lang), [lang]);
  const total = recipeById && recipeById.size ? recipeById.size : 0;
  const photos = useMemo(() => {
    if (!recipeById) return [];
    const ids = Object.keys(RECIPE_IMAGES).filter((id) => recipeById.has(id));
    return introRecipeIds(
      ids,
      (id) => {
        const r = recipeById.get(id);
        return r ? r.course : null;
      },
      JOURS
    );
  }, [recipeById]);

  const [n, setN] = useState(0);
  const [compte, setCompte] = useState(0);
  const [pret, setPret] = useState(false);
  const echelles = useRef(Array.from({ length: JOURS }, () => new Animated.Value(0))).current;
  const rebond = useRef(new Animated.Value(1)).current;
  const fini = useRef(false);
  const finRef = useRef(onFinish);
  finRef.current = onFinish;
  const continuer = () => {
    if (fini.current) return;
    fini.current = true;
    if (finRef.current) finRef.current();
  };

  useEffect(() => {
    let vivant = true;
    const minuteurs = [];
    const plus = (fn, ms) => minuteurs.push(setTimeout(() => vivant && fn(), ms));
    const compteur = new Animated.Value(0);
    let ecoute = null;
    let anim = null;
    const annoncerPret = (sansMouvement) => {
      setPret(true);
      setCompte(total);
      succes();
      jouerSon('bravo');
      AccessibilityInfo.announceForAccessibility?.(t('prep.pret'));
      if (!sansMouvement) {
        rebond.setValue(0.8);
        Animated.spring(rebond, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
      }
      plus(continuer, PAUSE_MS);
    };
    const lancer = (sansMouvement) => {
      if (!vivant) return;
      AccessibilityInfo.announceForAccessibility?.(t('prep.titre'));
      if (sansMouvement) {
        echelles.forEach((e) => e.setValue(1));
        setN(JOURS);
        plus(() => annoncerPret(true), 300);
        return;
      }
      ecoute = compteur.addListener(({ value }) => {
        const v = Math.round(value);
        setCompte((c) => (c === v ? c : v));
      });
      anim = Animated.timing(compteur, {
        toValue: total,
        duration: DEBUT_MS + PAS_MS * JOURS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      });
      anim.start();
      for (let i = 0; i < JOURS; i += 1) {
        plus(() => {
          setN(i + 1);
          echelles[i].setValue(0.2);
          Animated.spring(echelles[i], { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
          jouerSon('plop');
          leger();
        }, DEBUT_MS + PAS_MS * i);
      }
      plus(() => annoncerPret(false), DEBUT_MS + PAS_MS * JOURS + 250);
    };
    let demande = null;
    try {
      demande = AccessibilityInfo.isReduceMotionEnabled?.();
    } catch {
      demande = null;
    }
    if (demande && typeof demande.then === 'function') {
      demande.then((r) => lancer(!!r)).catch(() => lancer(false));
    } else lancer(false);
    return () => {
      vivant = false;
      minuteurs.forEach(clearTimeout);
      if (anim) anim.stop();
      if (ecoute) compteur.removeListener(ecoute);
      rebond.stopAnimation();
      echelles.forEach((e) => e.stopAnimation());
    };
    // Une seule préparation par montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const etape = ETAPES[etapeDe(n)];
  const taillePhoto = { width: rond, height: rond, borderRadius: rond / 2 };

  return (
    <View style={s.fill}>
      <ScrollView contentContainerStyle={s.contenu} bounces={false} showsVerticalScrollIndicator={false}>
        <Text style={s.surtitre} numberOfLines={1}>
          {t('prep.surtitre')}
        </Text>
        <Animated.View style={pret ? { transform: [{ scale: rebond }] } : null} accessibilityLiveRegion="polite">
          <Text style={s.titre} accessibilityRole="header" numberOfLines={2}>
            {t(pret ? 'prep.pret' : 'prep.titre')}
          </Text>
        </Animated.View>

        {total > 0 ? (
          <View style={s.compteurZone}>
            <Text style={s.compteur} allowFontScaling={false}>
              {nombre(compte, lang)}
            </Text>
            <Text style={s.compteurLib} numberOfLines={1}>
              {t('prep.recettes', { count: total })}
            </Text>
          </View>
        ) : null}

        <View style={s.jours}>
          {jours.map((lib, i) => {
            const plein = i < n;
            const src = photos[i] ? RECIPE_IMAGES[photos[i]] : null;
            return (
              <View key={i} style={s.jourCol}>
                <Text style={[s.jourLib, plein && s.jourLibOn]} numberOfLines={1}>
                  {lib}
                </Text>
                <View style={[s.rond, taillePhoto, plein ? s.rondPlein : s.rondVide]}>
                  {plein ? (
                    <Animated.View
                      style={[taillePhoto, s.centre, { transform: [{ scale: pret ? rebond : echelles[i] }] }]}
                    >
                      {src ? (
                        <Image source={src} style={taillePhoto} resizeMode="cover" accessibilityIgnoresInvertColors />
                      ) : (
                        <Ionicons name="restaurant" size={Math.round(rond * 0.42)} color={ORANGE} />
                      )}
                    </Animated.View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        {pret ? (
          <>
            <Text style={s.sousTitre} numberOfLines={2}>
              {t('prep.pretSous')}
            </Text>
            <PrimaryButton
              label={t('prep.voir')}
              icon="arrow-forward"
              onPress={continuer}
              style={s.bouton}
            />
          </>
        ) : (
          <View style={s.etape}>
            <Ionicons name="checkmark-circle" size={18} color={ORANGE} />
            <Text style={s.etapeTxt} numberOfLines={1}>
              {t(`prep.l_${etape}`)}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1, backgroundColor: SOMBRE ? MARCHE.bg : '#FFF6EA' },
  contenu: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingVertical: ESPACE.xl,
  },
  surtitre: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    color: ORANGE,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  titre: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: MARCHE.ink,
    textAlign: 'center',
    marginTop: ESPACE.s,
  },
  compteurZone: { alignItems: 'center', marginTop: ESPACE.xl },
  compteur: {
    fontSize: 46,
    lineHeight: 52,
    fontWeight: '800',
    letterSpacing: -1.5,
    color: ORANGE,
    fontVariant: ['tabular-nums'],
  },
  compteurLib: { fontSize: 13, fontWeight: '600', color: MARCHE.muted, marginTop: 2 },
  jours: {
    flexDirection: 'row',
    justifyContent: 'center',
    columnGap: 6,
    marginTop: ESPACE.xl,
    alignSelf: 'stretch',
  },
  jourCol: { alignItems: 'center' },
  jourLib: { fontSize: 11, fontWeight: '600', color: MARCHE.muted, marginBottom: 6 },
  jourLibOn: { color: MARCHE.ink, fontWeight: '800' },
  rond: { flexShrink: 0, flexGrow: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rondVide: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: SOMBRE ? 'rgba(255,255,255,0.25)' : '#F2C9A0',
  },
  rondPlein: { backgroundColor: SOMBRE ? 'rgba(255,255,255,0.10)' : '#FFFFFF', borderWidth: 0 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  etape: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: 8,
    backgroundColor: SOMBRE ? 'rgba(255,255,255,0.08)' : '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginTop: ESPACE.xl,
    maxWidth: '100%',
  },
  etapeTxt: { fontSize: 14, fontWeight: '700', color: MARCHE.ink, flexShrink: 1 },
  sousTitre: {
    fontSize: 14,
    lineHeight: 19,
    color: MARCHE.muted,
    textAlign: 'center',
    marginTop: ESPACE.xl,
  },
  bouton: { marginTop: ESPACE.l, alignSelf: 'stretch', backgroundColor: MARCHE.accent },
}));
