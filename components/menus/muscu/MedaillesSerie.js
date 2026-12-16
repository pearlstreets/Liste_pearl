// Accueil Muscu, section MÉDAILLES : carrousel horizontal bord à bord (cartes de hauteur 160 au moins) (palier le plus proche avec son
// anneau, palier suivant verrouillé, dernier palier atteint, record, séances au total). Touchées, elles ouvrent
// Progrès. Palier tout juste franchi (comparé à la valeur mémorisée) : rebond et vibration légère une seule fois.
// Section entière masquée quand il n'y a rien à montrer ; jamais de zéro affiché comme résultat.
// CarrouselMedailles (titre, compteur, cartes déjà traduites) sert aussi à l'accueil Menus.
import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, MARCHE, MAX_FONT, RingTimer, useRangeeSens } from './kit';
import { ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { leger } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { PALIERS, palierAtteint, prochainPalier } from '../../../lib/menus/muscuSerie';
import { rebondir } from './useMouvementReduit';
import SectionAccueil from './SectionAccueil';

/** Mémoire locale du dernier palier de série vu sur l'accueil. */
export const CLE_PALIER = 'muscu_serie_palier_vu';

const LARGEUR = 120;
const ECART = 12;
// Marge latérale de l'écran Muscu (TAILLES.marge).
const MARGE = 20;
const ICONE = 64;
const NUM = { fontVariant: ['tabular-nums'] };

/** Paliers obtenus (compteur du titre de section). */
export function medaillesObtenues(semaines) {
  const s = Math.max(0, Math.floor(Number(semaines) || 0));
  return PALIERS.filter((p) => p <= s).length;
}

const Medaille = memo(function Medaille({
  icone,
  valeur,
  lbl,
  verrou,
  onPress,
  echelle,
  anneau,
  largeur,
  halo,
}) {
  const Conteneur = onPress ? TouchableOpacity : View;
  return (
    <Animated.View
      style={[{ width: largeur }, echelle ? { transform: [{ scale: echelle }] } : null]}
    >
      <Conteneur
        onPress={onPress}
        activeOpacity={0.85}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={lbl ? `${valeur}, ${lbl}` : valeur}
        style={s.medaille}
      >
        <View style={s.zoneIcone}>
          {halo ? (
            // Halo décoratif du palier débloqué : s'élargit en s'estompant, une fois.
            <Animated.View
              pointerEvents="none"
              style={[
                s.halo,
                {
                  opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                  transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.4] }) }],
                },
              ]}
            />
          ) : null}
          {anneau ? (
            <RingTimer
              progress={anneau.p}
              size={ICONE}
              thickness={6}
              color={MARCHE.accent}
              trackColor={A.line}
            >
              <Text style={[s.centre, NUM]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {anneau.centre}
              </Text>
            </RingTimer>
          ) : (
            <View style={[s.rond, verrou && s.rondVerrou]}>
              <Ionicons
                name={verrou ? 'lock-closed' : icone}
                size={22}
                color={verrou ? A.muted : MARCHE.surAccent}
              />
            </View>
          )}
        </View>
        <Text
          style={[s.valeur, NUM, verrou && { color: A.muted }]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={MAX_FONT}
        >
          {valeur}
        </Text>
        {lbl ? (
          <Text style={s.lbl} numberOfLines={3} maxFontSizeMultiplier={MAX_FONT}>
            {lbl}
          </Text>
        ) : null}
      </Conteneur>
    </Animated.View>
  );
});

export default memo(function MedaillesSerie({ resume, total, onPress, reduit = true }) {
  const { t, fmt, exName } = useMuscu();
  const semaines = (resume && resume.semaines) || 0;
  const rec = resume && resume.record;
  const proche = prochainPalier(semaines);
  const atteint = palierAtteint(semaines);

  // Palier tout juste franchi : comparé à la valeur mémorisée (première lecture : mémorisé sans fête).
  const echelle = useRef(new Animated.Value(1)).current;
  // Halo : 1 = fini, invisible (seule la fête le fait partir de 0).
  const halo = useRef(new Animated.Value(1)).current;
  const animHalo = useRef(null);
  useEffect(
    () => () => {
      if (animHalo.current) animHalo.current.stop();
    },
    []
  );
  // Réglage lu via une ref : sa réponse asynchrone ne relance pas l'effet (sinon la mémoire, déjà écrite, perdrait la fête).
  const reduitRef = useRef(reduit);
  reduitRef.current = reduit;
  useEffect(() => {
    let vivant = true;
    (async () => {
      try {
        const brut = await AsyncStorage.getItem(CLE_PALIER);
        const vu = brut === null ? null : Number(brut);
        if (!vivant || vu === atteint) return;
        await AsyncStorage.setItem(CLE_PALIER, String(atteint));
        if (vu !== null && Number.isFinite(vu) && atteint > vu && vivant) {
          if (reduitRef.current === false) {
            rebondir(echelle, 1.12);
            halo.setValue(0);
            animHalo.current = Animated.timing(halo, {
              toValue: 1,
              duration: 450,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            });
            animHalo.current.start();
          }
          try {
            leger();
          } catch {}
          // nouvelle médaille de série
          jouerSon('medaille');
        }
      } catch {}
    })();
    return () => {
      vivant = false;
    };
  }, [atteint, echelle, halo]);

  const medailles = [];
  // Nouveau venu (0 semaine) : le premier palier est montré comme un but, anneau vide.
  if (proche)
    medailles.push({
      cle: 'proche',
      anneau: { p: semaines / proche.palier, centre: String(proche.palier) },
      valeur: t('muscu.serie_medaille_semaines', { count: proche.palier, n: proche.palier }),
      lbl: t('muscu.serie_palier', { count: proche.reste }),
    });
  const suivant = proche ? PALIERS.find((p) => p > proche.palier) : null;
  if (suivant)
    medailles.push({
      cle: 'verrou',
      verrou: true,
      valeur: t('muscu.serie_medaille_semaines', { count: suivant, n: suivant }),
      lbl: t('muscu.serie_medaille_verrou'),
    });
  if (atteint > 0)
    medailles.push({
      cle: 'atteint',
      icone: 'trophy',
      valeur: t('muscu.serie_medaille_semaines', { count: atteint, n: atteint }),
      lbl: t('muscu.av_st_regularity'),
      echelle,
      halo,
    });
  if (rec)
    medailles.push({
      cle: 'record',
      icone: 'ribbon',
      valeur:
        rec.kg > 0
          ? t('muscu.serie_record_valeur', { kg: t('muscu.kg', { n: fmt(rec.kg) }), n: rec.reps })
          : t('muscu.serie_record_fois', { n: rec.reps }),
      lbl: exName(rec.exId),
    });
  if (total > 0)
    medailles.push({
      cle: 'total',
      icone: 'barbell',
      valeur: t('muscu.serie_medaille_total', { count: total, n: total }),
    });
  if (!medailles.length) return null;

  const obtenues = medaillesObtenues(semaines);
  return (
    <CarrouselMedailles
      titre={t('muscu.section_medailles')}
      compteur={obtenues > 0 ? `${obtenues}/${PALIERS.length}` : null}
      medailles={medailles}
      onPress={onPress}
    />
  );
});

/**
 * Section de médailles en carrousel bord à bord : cartes alignées (zone d'icône fixe 64 × 64, titres sur la même
 * ligne). medailles = [{ cle, icone, valeur, lbl, verrou, anneau: { p, centre }, echelle }], textes traduits.
 * Arabe sans RTL natif : cartes de droite à gauche, ouverture au bout droit.
 */
export const CarrouselMedailles = memo(function CarrouselMedailles({
  titre,
  compteur,
  medailles,
  onPress,
}) {
  const rangee = useRangeeSens();
  const [place, setPlace] = useState(0);
  const defilement = useRef(null);
  if (!medailles || !medailles.length) return null;
  // Largeur des cartes d'après la place réelle : 2 cartes ou moins remplissent la ligne ; au-delà, la 3e dépasse
  // du bord pour montrer qu'on peut faire défiler.
  const n = medailles.length;
  const largeur =
    place > 0 ? (n <= 2 ? (place - ECART * (n - 1)) / n : (place - ECART) / 2.35) : LARGEUR;
  return (
    <SectionAccueil titre={titre} compteur={compteur}>
      <View onLayout={(e) => setPlace(Math.round(e.nativeEvent.layout.width))}>
        <ScrollView
          ref={defilement}
          horizontal
          onContentSizeChange={() => {
            if (rangee && defilement.current) defilement.current.scrollToEnd({ animated: false });
          }}
          showsHorizontalScrollIndicator={false}
          snapToInterval={largeur + ECART}
          decelerationRate="fast"
          style={s.bordABord}
          contentContainerStyle={[s.rangee, rangee]}
        >
          {medailles.map((m) => (
            <Medaille key={m.cle} {...m} largeur={largeur} onPress={onPress} />
          ))}
        </ScrollView>
      </View>
    </SectionAccueil>
  );
});

const s = creerStyles(() => ({
  // Carrousel bord à bord : sort de la marge de l'écran, compensée par le même retrait intérieur.
  bordABord: { marginHorizontal: -MARGE },
  rangee: {
    flexDirection: 'row',
    columnGap: ECART,
    paddingVertical: 4,
    paddingHorizontal: MARGE,
  },
  medaille: {
    flex: 1,
    minHeight: 136,
    padding: ESPACE.m,
    borderRadius: 20,
    backgroundColor: A.card,
    alignItems: 'center',
    justifyContent: 'flex-start',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  // Même zone d'icône pour toutes les cartes : titres sur la même ligne, sous-textes alignés en haut.
  zoneIcone: { width: ICONE, height: ICONE, alignItems: 'center', justifyContent: 'center' },
  rond: {
    width: ICONE,
    height: ICONE,
    borderRadius: ICONE / 2,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondVerrou: { backgroundColor: A.line },
  halo: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: ICONE,
    height: ICONE,
    borderRadius: ICONE / 2,
    borderWidth: 3,
    borderColor: MARCHE.accent,
  },
  centre: { fontSize: 18, fontWeight: '800', color: A.ink },
  valeur: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    color: A.ink,
    marginTop: ESPACE.s,
    textAlign: 'center',
  },
  lbl: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '600',
    color: A.muted,
    marginTop: 2,
    textAlign: 'center',
  },
}));
