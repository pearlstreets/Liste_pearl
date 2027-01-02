// Médailles Muscu (semaines d'affilée : 2, 4, 8, 12, 26). MedaillesSerie : carrousel de Progrès (obtenues, suivante
// avec son anneau, à venir). FeteMedaille : petite fenêtre de l'accueil quand un palier vient d'être franchi.
// CarrouselMedailles (titre, compteur, cartes déjà traduites) sert aussi à l'accueil Menus.
import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, BlackButton, MARCHE, MAX_FONT, RingTimer, useRangeeSens } from './kit';
import { ESPACE, RAYON } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';
import { Celebration, RESSORT_REBOND } from '../../ui/anim';
import { leger } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { PALIERS } from '../../../lib/menus/muscuSerie';
import { etatsMedailles } from '../../../lib/menus/muscuMedailles';
import { LIEN_PEARL_LIST, progressShareText } from '../../../lib/menus/partage';
import { finVisite, initierFetes, prendreMedailles } from '../../../services/muscuFetes';
import { seanceEstAffichee } from '../../../lib/menus/muscuResume';
import ShareLink from '../ShareLink';
import useMouvementReduit from './useMouvementReduit';
import { OR } from './RubanElan';
import SectionAccueil from './SectionAccueil';

const LARGEUR = 120;
const ECART = 12;
// Marge latérale de l'écran Muscu (TAILLES.marge).
const MARGE = 20;
const ICONE = 64;
const MEDAILLE = 88;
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
  anneau,
  largeur,
}) {
  const Conteneur = onPress ? TouchableOpacity : View;
  return (
    <View style={{ width: largeur }}>
      <Conteneur
        onPress={onPress}
        activeOpacity={0.85}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={lbl ? `${valeur}, ${lbl}` : valeur}
        style={s.medaille}
      >
        <View style={s.zoneIcone}>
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
    </View>
  );
});

/** Cartes du carrousel : obtenues, suivante (anneau de la série en cours), puis à venir. */
export function cartesMedailles({ semaines, record }, t) {
  return etatsMedailles({ semaines, record }).map(({ palier, etat, progres, reste }) => {
    const carte = {
      cle: String(palier),
      valeur: t('muscu.serie_medaille_semaines', { count: palier, n: palier }),
    };
    if (etat === 'atteint') return { ...carte, icone: 'trophy', lbl: t('accueilSemaine.med_obtenue') };
    if (etat === 'verrou') return { ...carte, verrou: true, lbl: t('muscu.serie_medaille_verrou') };
    return {
      ...carte,
      anneau: { p: progres, centre: String(palier) },
      lbl: t('muscu.serie_palier', { count: reste }),
    };
  });
}

/** Progrès : médailles calculées sur la meilleure série, donc jamais retirées. */
export default memo(function MedaillesSerie({ semaines, record }) {
  const { t } = useMuscu();
  const obtenues = medaillesObtenues(Math.max(semaines || 0, record || 0));
  return (
    <CarrouselMedailles
      titre={t('muscu.section_medailles')}
      compteur={obtenues > 0 ? `${obtenues}/${PALIERS.length}` : null}
      medailles={cartesMedailles({ semaines, record }, t)}
    />
  );
});

/** Confettis des fêtes Muscu : citron vert, ardoise et blanc. */
export const couleursFete = () => [MARCHE.accent, selonMode('#3A4048', '#8B9097'), '#FFFFFF'];

// Attente après l'arrivée sur l'accueil (il finit de s'afficher), et délai au-delà duquel la personne a commencé
// autre chose : la fête attend alors la visite suivante.
const ATTENTE_MS = 700;
const ARRIVEE_MS = 8000;

/**
 * Nouvelle médaille : petite fenêtre sans voile, une seule fois par palier, à l'arrivée sur l'accueil Muscu et
 * jamais dans la visite qui vient de montrer un bilan ou une autre fête. libre : aucune séance ni fenêtre ouverte.
 */
export const FeteMedaille = memo(function FeteMedaille({ log, today, personneId, focused, libre }) {
  const [paliers, setPaliers] = useState(null);
  const [visite, setVisite] = useState(0);
  const arrivee = useRef(Date.now());
  const libreRef = useRef(libre);
  libreRef.current = libre && focused !== false;

  // Médailles déjà obtenues : mémorisées dès la première lecture, jamais rejouées.
  useEffect(() => {
    initierFetes({ personneId, log, today });
    // Une fois par personne : la suite est comparée à cette valeur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personneId]);

  useEffect(() => {
    const abo = AppState.addEventListener('change', (etat) => {
      // Séance ou bilan à l'écran : la visite continue, la fête attend toujours la suivante.
      if (etat === 'background') {
        if (!seanceEstAffichee()) finVisite();
      } else if (etat === 'active') {
        arrivee.current = Date.now();
        setVisite((v) => v + 1);
      }
    });
    return () => abo.remove();
  }, []);
  useEffect(() => {
    if (focused === false) finVisite();
    else arrivee.current = Date.now();
  }, [focused]);

  useEffect(() => {
    if (!libre || focused === false) return undefined;
    let vivant = true;
    const id = setTimeout(() => {
      if (Date.now() - arrivee.current > ARRIVEE_MS) return;
      prendreMedailles({
        personneId,
        log,
        today,
        libre: () =>
          vivant && libreRef.current && !seanceEstAffichee() && AppState.currentState !== 'background',
      }).then((pris) => {
        if (pris.length) setPaliers(pris);
      });
    }, ATTENTE_MS);
    return () => {
      vivant = false;
      clearTimeout(id);
    };
  }, [libre, focused, visite, personneId, log, today]);

  if (!paliers) return null;
  return <FenetreMedaille paliers={paliers} onClose={() => setPaliers(null)} />;
});

/** La fenêtre : médaille dorée en rebond, halo citron, petits confettis, un son et une vibration légère. */
function FenetreMedaille({ paliers, onClose }) {
  const { t } = useMuscu();
  const rangee = useRangeeSens();
  const reduit = useMouvementReduit();
  const [pret, setPret] = useState(false);
  const echelle = useRef(new Animated.Value(1)).current;
  // Halo : 1 = fini, invisible.
  const halo = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    leger();
    jouerSon('medaille');
    setPret(true);
  }, []);
  useLayoutEffect(() => {
    if (reduit !== false) return undefined;
    echelle.setValue(0.4);
    halo.setValue(0);
    const a = Animated.parallel([
      Animated.spring(echelle, { toValue: 1, ...RESSORT_REBOND, useNativeDriver: true }),
      Animated.timing(halo, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    a.start();
    return () => {
      a.stop();
      echelle.setValue(1);
      halo.setValue(1);
    };
  }, [reduit, echelle, halo]);
  const plusHaut = paliers[paliers.length - 1];
  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={s.feteFond}>
        <View style={s.fete} accessibilityViewIsModal>
          <View style={[s.feteRangee, rangee]}>
            {paliers.map((p) => (
              <View key={p} style={s.feteUne}>
                <View style={s.feteZone}>
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      s.feteHalo,
                      {
                        opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
                        transform: [
                          { scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) },
                        ],
                      },
                    ]}
                  />
                  <Animated.View style={[s.feteOr, { transform: [{ scale: echelle }] }]}>
                    <Ionicons name="medal" size={46} color="#633806" />
                  </Animated.View>
                </View>
                {paliers.length > 1 ? (
                  <Text style={s.valeur} maxFontSizeMultiplier={MAX_FONT}>
                    {t('muscu.serie_medaille_semaines', { count: p, n: p })}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
          <Text style={s.feteTitre} accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT}>
            {paliers.length > 1
              ? t('muscu.fete_titre_plusieurs', 'Nouvelles médailles !')
              : t('muscu.fete_titre', 'Nouvelle médaille !')}
          </Text>
          <Text style={s.feteTexte} maxFontSizeMultiplier={MAX_FONT}>
            {t('muscu.fete_cap', {
              count: plusHaut,
              defaultValue: 'Cap des {{count}} semaines atteint',
            })}
          </Text>
          <BlackButton label={t('muscu.fete_ok', 'Super')} onPress={onClose} style={s.feteBtn} />
          <ShareLink
            label={t('muscu.serie_partager')}
            message={progressShareText({
              message: t('muscu.serie_partage_msg', { count: plusHaut }),
              link: LIEN_PEARL_LIST,
              signature: t('share.signature'),
            })}
            etape="partage_sport"
            style={s.fetePartage}
          />
          <Celebration
            visible={pret && reduit === false}
            taille="mini"
            couleurs={couleursFete()}
          />
        </View>
      </View>
    </Modal>
  );
}

/**
 * Section de médailles en carrousel bord à bord : cartes alignées (zone d'icône fixe 64 × 64, titres sur la même
 * ligne). medailles = [{ cle, icone, valeur, lbl, verrou, anneau: { p, centre } }], textes traduits.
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
  // Fenêtre « Nouvelle médaille » : carte à ombre douce, sans voile derrière.
  feteFond: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: ESPACE.xl },
  fete: {
    width: '100%',
    maxWidth: 340,
    padding: ESPACE.xl,
    borderRadius: RAYON.grand,
    backgroundColor: A.card,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  feteRangee: { flexDirection: 'row', justifyContent: 'center', columnGap: ESPACE.l },
  feteUne: { alignItems: 'center' },
  feteZone: { width: MEDAILLE, height: MEDAILLE, alignItems: 'center', justifyContent: 'center' },
  feteOr: {
    width: MEDAILLE,
    height: MEDAILLE,
    borderRadius: MEDAILLE / 2,
    backgroundColor: OR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feteHalo: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MEDAILLE,
    height: MEDAILLE,
    borderRadius: MEDAILLE / 2,
    borderWidth: 6,
    borderColor: MARCHE.accent,
  },
  feteTitre: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    color: A.ink,
    textAlign: 'center',
    marginTop: ESPACE.l,
  },
  feteTexte: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: A.muted,
    textAlign: 'center',
    marginTop: ESPACE.xs,
  },
  feteBtn: { alignSelf: 'stretch', marginTop: ESPACE.l },
  fetePartage: { marginTop: ESPACE.l },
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
