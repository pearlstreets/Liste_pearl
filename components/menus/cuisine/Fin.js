// Fin de recette : bravo animé, photo du plat (prise sur place ou celle de la recette), durée réelle,
// élan (repas fait maison n°, semaines d'affilée, semaine en cours, prochain palier) et partage. Au cap de 10, 25
// ou 50 repas (une seule fois) : médaille dorée. Terminer coche le repas « Mangé ».
import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Animated,
  Image,
  Share,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ETATS } from '../../ui/marche';
import { TAILLES, RAYON } from '../theme';
import { creerStyles } from '../../ui/apparence';
import RecipeVisual from '../RecipeVisual';
import CarteRappel from '../CarteRappel';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { lireSuivi, dateDe } from '../../../lib/menus/suivi';
import { recipeLink, progressShareText } from '../../../lib/menus/partage';
import { elanFin } from '../../../lib/menus/cuisineVue';
import {
  capRepasAFeter,
  repasDejaFait,
  semaineCuisine,
  segmentsSemaine,
  totalFaitsMaison,
} from '../../../lib/menus/menusElan';
import { feedback } from '../../../services/cookAlerts';
import { noterFete } from '../../../services/avisStore';
import { jouerSon } from '../../../lib/natif/sons';
import { succes } from '../../../lib/natif/haptique';
import { OR } from '../muscu/RubanElan';
import { useRangeeSens } from '../muscu/kit';
import { BoutonIcone, Bouton, useBas, toucher, C } from './ui';
import {
  Celebration,
  useMouvementReduit,
  useCompteur,
  RESSORT_REBOND,
  DELAI_LECTURE_MS,
  DUREES,
  SORTIE,
} from '../../ui/anim';

const natif = Platform.OS !== 'web';

/** Mémoire locale du dernier cap de repas fêté (10, 25, 50). */
export const CLE_CAP_REPAS = 'menus_cap_repas_vu';

// Confettis dans la palette : citron vert, ardoise, blanc.
const CONFETTIS = [MARCHE.accent, '#3A4048', '#FFFFFF'];

/** Un seul son et une seule vibration pour la fin du plat : la médaille remplace le bravo. */
function sonnerFin(medaille) {
  if (!natif) {
    feedback('bravo');
    return;
  }
  jouerSon(medaille ? 'medaille' : 'bravo');
  succes();
}

/**
 * Cap à fêter maintenant (0 sinon). Repas pas encore enregistré (`ajout`) : seuls les caps d'avant sont mémorisés,
 * le sien l'est avec le repas (memoriserCapRepas) ; fermer sans enregistrer ne fait donc pas perdre la médaille.
 */
async function prendreCap(total, ajout) {
  try {
    const vu = await AsyncStorage.getItem(CLE_CAP_REPAS);
    const { cap, memoire } = capRepasAFeter({ vu, total, ajout });
    const aEcrire = cap && ajout ? capRepasAFeter({ vu, total: total - 1 }).memoire : memoire;
    if (String(aEcrire) !== vu) await AsyncStorage.setItem(CLE_CAP_REPAS, String(aEcrire));
    return cap;
  } catch {
    return 0;
  }
}

/** Repas enregistré : son cap est mémorisé, jamais rejoué. `suivi` : relu après l'enregistrement. */
export async function memoriserCapRepas(suivi) {
  const vu = await AsyncStorage.getItem(CLE_CAP_REPAS);
  const { memoire } = capRepasAFeter({ vu, total: totalFaitsMaison(suivi), ajout: true });
  if (String(memoire) !== vu) await AsyncStorage.setItem(CLE_CAP_REPAS, String(memoire));
}

async function prendrePhoto() {
  const options = { mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.7 };
  try {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm && perm.status === 'granted') {
      const r = await ImagePicker.launchCameraAsync(options);
      if (r && !r.canceled && r.assets && r.assets[0] && r.assets[0].uri) return r.assets[0].uri;
      if (r && r.canceled) return null;
    }
  } catch {
    // pas d'appareil photo (simulateur, web) : la galerie à la place
  }
  try {
    const r = await ImagePicker.launchImageLibraryAsync(options);
    if (r && !r.canceled && r.assets && r.assets[0] && r.assets[0].uri) return r.assets[0].uri;
  } catch {}
  return null;
}

export default function Fin({
  t,
  recipe,
  recipeId,
  titre,
  duree,
  ajout,
  plan,
  mealKey,
  note,
  onTerminer,
  onFermer,
  labelTerminer,
  sansElan,
}) {
  const bas = useBas();
  const [photo, setPhoto] = useState(null);
  const [elan, setElan] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const a = useRef(new Animated.Value(0)).current;
  const reduit = useMouvementReduit();
  const [fete, setFete] = useState(false);
  const parti = useRef(false);
  // clé propre à cet affichage : les compteurs rejouent à chaque fin de recette
  const cle = useRef(`cuisine-fin-${Date.now()}`).current;

  // Médaille du cap de repas (0 : aucune), décidée une seule fois par affichage. Halo : 1 = invisible.
  const [cap, setCap] = useState(0);
  const decide = useRef(false);
  // Fin sans médaille : le rappel peut être proposé (sinon il attend la fin suivante).
  const [sansMedaille, setSansMedaille] = useState(false);
  const capLu = useRef(null);
  const halo = useRef(new Animated.Value(1)).current;
  const rangee = useRangeeSens();

  // Arrivée : rebond appuyé de la médaille + confettis ; animations réduites : tout s'affiche directement.
  useEffect(() => {
    if (parti.current) {
      if (reduit === true) {
        a.stopAnimation();
        a.setValue(1);
      }
      return undefined;
    }
    if (reduit === null) {
      // réglage pas encore lu : affichage direct passé le délai
      const id = setTimeout(() => {
        if (parti.current) return;
        parti.current = true;
        a.setValue(1);
      }, DELAI_LECTURE_MS);
      return () => clearTimeout(id);
    }
    parti.current = true;
    if (reduit) {
      a.setValue(1);
      return undefined;
    }
    const anim = Animated.spring(a, { toValue: 1, ...RESSORT_REBOND, useNativeDriver: natif });
    anim.start();
    setFete(true);
    return () => anim.stop();
  }, [a, reduit]);

  useEffect(() => {
    let vivant = true;
    const sonner = (medaille) => {
      if (decide.current) return;
      decide.current = true;
      sonnerFin(medaille);
      setSansMedaille(!medaille);
    };
    if (sansElan) {
      sonner(false);
      return undefined;
    }
    (async () => {
      try {
        const suivi = await lireSuivi();
        // repas déjà coché « Mangé » : il est dans le total, on ne le compte pas deux fois
        const plus = !!ajout && !repasDejaFait(plan, suivi, mealKey);
        const e = elanFin(suivi, dateDe(), plus);
        if (!vivant) return;
        const semaine = semaineCuisine(plan, suivi, dateDe(), ajout ? mealKey : null);
        if (!decide.current) {
          // une seule lecture par affichage, même si le plan change entre-temps
          if (!capLu.current) capLu.current = prendreCap(e.n, plus);
          const c = await capLu.current;
          if (!vivant) return;
          if (c) {
            setCap(c);
            noterFete(); // la demande d'avis attend un autre jour
          }
          sonner(!!c);
        }
        setElan({ ...e, semaine });
      } catch {
        if (vivant) sonner(false);
      }
    })();
    return () => {
      vivant = false;
    };
  }, [ajout, sansElan, plan, mealKey]);

  // Halo doré de la médaille : s'élargit en s'estompant, une fois (rien si animations réduites).
  useEffect(() => {
    if (!cap || reduit !== false) return undefined;
    halo.setValue(0);
    const anim = Animated.timing(halo, {
      toValue: 1,
      duration: DUREES.long * 2,
      easing: SORTIE,
      useNativeDriver: natif,
    });
    anim.start();
    return () => anim.stop();
  }, [cap, reduit, halo]);

  const onPhoto = useCallback(async () => {
    const uri = await prendrePhoto();
    if (uri) {
      toucher('coche');
      setPhoto(uri);
    }
  }, []);

  const onPartager = useCallback(async () => {
    const lien = recipe && !recipe.custom ? recipeLink(recipeId) : '';
    const message = progressShareText({
      message:
        elan && elan.n > 1
          ? t('cook.v2.end.shareMsgN', { recipe: titre, count: elan.n })
          : t('cook.v2.end.shareMsg', { recipe: titre }),
      link: lien,
      signature: t('share.signature'),
    });
    try {
      // iOS : la photo du plat part avec le texte ; Android ne partage que le texte (pas de module de partage de fichier)
      await Share.share(photo && Platform.OS === 'ios' ? { message, url: photo } : { message });
    } catch {}
  }, [recipe, recipeId, elan, t, titre, photo]);

  const terminer = async () => {
    if (envoi) return;
    setEnvoi(true);
    try {
      await onTerminer();
    } finally {
      setEnvoi(false);
    }
  };

  const echelle = a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  // chiffres de l'élan comptés de 0 à leur valeur (valeur finale directe si animations réduites)
  const nAffiche = useCompteur(elan ? elan.n : 0, { cle: `${cle}-n`, reduit });
  const semainesAffiche = useCompteur(elan && elan.semaines ? elan.semaines : 0, {
    cle: `${cle}-s`,
    delai: 120,
    reduit,
  });

  const barre = segmentsSemaine(
    elan && elan.semaine ? elan.semaine.faits : 0,
    elan && elan.semaine ? elan.semaine.prevus : 0
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={s.hd}>
        <BoutonIcone icone="close" onPress={onFermer} label={t('cook.quit')} />
      </View>
      <ScrollView contentContainerStyle={s.corps} showsVerticalScrollIndicator={false}>
        <View style={[s.photo, cap ? s.photoCap : null]}>
          {photo ? (
            <Image
              source={{ uri: photo }}
              style={s.photoImg}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          ) : (
            <RecipeVisual recipe={recipe} height={220} radius={RAYON.carte} />
          )}
          {natif ? (
            <TouchableOpacity
              style={s.photoBtn}
              onPress={onPhoto}
              accessibilityRole="button"
              activeOpacity={0.85}
            >
              <Ionicons
                name="camera-outline"
                size={18}
                color={MARCHE.surAccent}
                style={{ marginEnd: 6 }}
              />
              <Text style={s.photoBtnTxt} numberOfLines={1}>
                {photo ? t('cook.v2.end.retake') : t('cook.v2.end.photo')}
              </Text>
            </TouchableOpacity>
          ) : null}
          {/* confettis derrière la médaille (couche décorative, ne bloque pas le toucher) */}
          <Celebration visible={fete} taille="grande" couleurs={CONFETTIS} />
          {cap ? (
            <Animated.View
              pointerEvents="none"
              style={[
                s.medaille,
                s.medailleOr,
                s.halo,
                {
                  opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                  transform: [
                    { scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) },
                  ],
                },
              ]}
            />
          ) : null}
          <Animated.View
            style={[
              s.medaille,
              cap ? s.medailleOr : null,
              { opacity: a, transform: [{ scale: echelle }] },
            ]}
          >
            <Ionicons
              name={cap ? 'medal' : 'checkmark'}
              size={cap ? 44 : 34}
              color={MARCHE.surAccent}
            />
          </Animated.View>
        </View>

        <Animated.View
          style={{
            opacity: a,
            transform: [
              { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
            ],
          }}
        >
          <TexteEquilibre style={s.titre} accessibilityRole="header">
            {t('cook.k.bonAppetit')}
          </TexteEquilibre>
          <Text style={s.recette} numberOfLines={2}>
            {titre}
          </Text>
          {duree ? <TexteEquilibre style={s.duree}>{duree}</TexteEquilibre> : null}
          {cap ? (
            <TexteEquilibre style={s.cap} accessibilityLiveRegion="polite">
              {t('cook.v2.end.capAtteint', {
                count: cap,
                defaultValue: 'Cap des {{count}} repas atteint',
              })}
            </TexteEquilibre>
          ) : null}
        </Animated.View>

        {/* Juste sous le titre : visible sans faire défiler, même sur un petit écran. */}
        <CarteRappel type="repas" actif={sansMedaille} sombre style={{ marginTop: 20 }} />

        {elan && elan.n > 0 ? (
          <View style={s.elan}>
            <View style={s.elanCase}>
              <Text style={s.elanN}>{nAffiche}</Text>
              <Text style={s.elanTxt} numberOfLines={2}>
                {t('cook.v2.end.meals', { count: elan.n })}
              </Text>
            </View>
            {elan.semaines ? (
              <View style={s.elanCase}>
                <Text style={s.elanN}>{semainesAffiche}</Text>
                <Text style={s.elanTxt} numberOfLines={2}>
                  {t('cook.v2.end.weeks', { count: elan.semaines })}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {elan && elan.semaine ? (
          <View style={s.semaine}>
            <Text style={s.semaineTxt}>
              {t('cook.v2.end.semaine', {
                count: elan.semaine.prevus,
                faits: elan.semaine.faits,
                defaultValue: 'Cette semaine : {{faits}} repas sur {{count}}',
              })}
            </Text>
            <View style={[s.barre, rangee]}>
              {Array.from({ length: barre.segments }, (_, i) => (
                <View key={i} style={[s.seg, i < barre.pleins && { backgroundColor: C.plein }]} />
              ))}
            </View>
          </View>
        ) : null}
        {elan && elan.prochain && !cap ? (
          <TexteEquilibre style={s.palier}>
            {t('cook.v2.end.nextMilestone', {
              count: elan.prochain.reste,
              palier: elan.prochain.palier,
            })}
          </TexteEquilibre>
        ) : null}

        <Bouton
          contour
          icone="share-outline"
          label={t('cook.v2.end.share')}
          onPress={onPartager}
          style={{ marginTop: 20 }}
        />
        {note}
      </ScrollView>
      <View style={[s.pied, { paddingBottom: bas }]}>
        <Bouton
          grand
          icone="checkmark-circle"
          label={labelTerminer || t('cook.done')}
          onPress={terminer}
          disabled={envoi}
        />
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  hd: {
    flexDirection: 'row',
    paddingHorizontal: TAILLES.marge - 8,
    paddingTop: 6,
    paddingBottom: 4,
  },
  corps: { paddingHorizontal: TAILLES.marge, paddingBottom: 24 },
  photo: { borderRadius: RAYON.carte, overflow: 'visible', marginBottom: 36 },
  photoCap: { marginBottom: 48 },
  photoImg: { width: '100%', height: 220, borderRadius: RAYON.carte, backgroundColor: C.doux },
  photoBtn: {
    position: 'absolute',
    top: 12,
    end: 12,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 14,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.accent,
    // 80 % : « Opnieuw fotograferen » (nl) tient entier à 320 px
    maxWidth: '80%',
  },
  photoBtnTxt: { fontSize: 14, fontWeight: '700', color: MARCHE.surAccent, flexShrink: 1 },
  medaille: {
    position: 'absolute',
    bottom: -32,
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: MARCHE.accent,
    borderWidth: 4,
    borderColor: MARCHE.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Or réservé aux médailles.
  medailleOr: { bottom: -44, width: 88, height: 88, borderRadius: 44, backgroundColor: OR },
  halo: { borderWidth: 0 },
  cap: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: ETATS.alerte.texte,
    textAlign: 'center',
    marginTop: 12,
  },
  titre: { fontSize: 30, lineHeight: 36, fontWeight: '800', color: C.texte, textAlign: 'center' },
  recette: { fontSize: 16, fontWeight: '600', color: C.texte, textAlign: 'center', marginTop: 6 },
  duree: { fontSize: 14, color: C.second, textAlign: 'center', marginTop: 6 },
  elan: { flexDirection: 'row', marginTop: 20, marginHorizontal: -4 },
  elanCase: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
    borderRadius: RAYON.bouton,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginHorizontal: 4,
  },
  elanN: { fontSize: 28, fontWeight: '800', color: C.vert, fontVariant: ['tabular-nums'] },
  elanTxt: { fontSize: 13, fontWeight: '600', color: C.texte, textAlign: 'center', marginTop: 2 },
  semaine: {
    marginTop: 8,
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
    borderRadius: RAYON.bouton,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  semaineTxt: { fontSize: 14, fontWeight: '600', color: C.texte },
  // même barre en segments que la carte de semaine Muscu
  barre: { flexDirection: 'row', columnGap: 4, marginTop: 10 },
  seg: { flex: 1, height: 8, borderRadius: 4, backgroundColor: C.vide },
  palier: { fontSize: 14, color: C.second, textAlign: 'center', marginTop: 12 },
  pied: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.filet,
    backgroundColor: MARCHE.bg,
  },
}));
