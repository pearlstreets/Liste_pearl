// Fin de recette : bravo animé, photo du plat (prise sur place ou celle de la recette), durée réelle,
// élan (repas fait maison n°, semaines d'affilée, prochain palier) et partage. Terminer coche le repas « Mangé ».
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
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { TAILLES, RAYON } from '../theme';
import { creerStyles } from '../../ui/apparence';
import RecipeVisual from '../RecipeVisual';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { lireSuivi, dateDe } from '../../../lib/menus/suivi';
import { recipeLink, progressShareText } from '../../../lib/menus/partage';
import { elanFin } from '../../../lib/menus/cuisineVue';
import { BoutonIcone, Bouton, useBas, toucher, CREME, SECOND, CARTE } from './ui';
import {
  Celebration,
  useMouvementReduit,
  useCompteur,
  RESSORT_REBOND,
  DELAI_LECTURE_MS,
} from '../../ui/anim';

const natif = Platform.OS !== 'web';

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

  useEffect(() => {
    toucher('bravo');
  }, []);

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
    if (sansElan) return undefined;
    let vivant = true;
    Promise.resolve()
      .then(() => lireSuivi())
      .then((suivi) => {
        if (vivant) setElan(elanFin(suivi, dateDe(), !!ajout));
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [ajout, sansElan]);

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

  return (
    <View style={{ flex: 1 }}>
      <View style={s.hd}>
        <BoutonIcone icone="close" onPress={onFermer} label={t('cook.quit')} />
      </View>
      <ScrollView contentContainerStyle={s.corps} showsVerticalScrollIndicator={false}>
        <View style={s.photo}>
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
          <Celebration visible={fete} taille="grande" />
          <Animated.View style={[s.medaille, { opacity: a, transform: [{ scale: echelle }] }]}>
            <Ionicons name="checkmark" size={34} color={MARCHE.surAccent} />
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
        </Animated.View>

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
        {elan && elan.prochain ? (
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
  photoImg: { width: '100%', height: 220, borderRadius: RAYON.carte, backgroundColor: CARTE },
  photoBtn: {
    position: 'absolute',
    top: 12,
    end: 12,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 14,
    borderRadius: RAYON.pilule,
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
    borderColor: MARCHE.nuit,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titre: { fontSize: 30, lineHeight: 36, fontWeight: '800', color: CREME, textAlign: 'center' },
  recette: { fontSize: 16, fontWeight: '600', color: CREME, textAlign: 'center', marginTop: 6 },
  duree: { fontSize: 14, color: SECOND, textAlign: 'center', marginTop: 6 },
  elan: { flexDirection: 'row', marginTop: 20, marginHorizontal: -4 },
  elanCase: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: CARTE,
    borderRadius: RAYON.bouton,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginHorizontal: 4,
  },
  elanN: { fontSize: 28, fontWeight: '800', color: MARCHE.accent, fontVariant: ['tabular-nums'] },
  elanTxt: { fontSize: 13, fontWeight: '600', color: CREME, textAlign: 'center', marginTop: 2 },
  palier: { fontSize: 14, color: SECOND, textAlign: 'center', marginTop: 12 },
  pied: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#2A2D31',
    backgroundColor: MARCHE.nuit,
  },
}));
