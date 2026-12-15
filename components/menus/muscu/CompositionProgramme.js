// Composition animée du programme Muscu, troisième étape du démarrage (Onboarding) : grand anneau qui se
// remplit de 0 à 100 %, lignes qui s'allument une par une avec une coche (profil, besoins en kcal, exercices
// pour le lieu, séances de la semaine, programme), puis « Votre programme est prêt » avec un léger rebond et
// onFinish() une seule fois. Environ 5 s en tout. Aucun son ; vibration légère si le réglage l'autorise.
// Réduire les animations : pas de balayage ni de rebond, les étapes s'affichent d'un coup. Lecteur d'écran :
// chaque ligne et la fin sont annoncées. Minuteurs et animations arrêtés au démontage.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Animated,
  Easing,
  AccessibilityInfo,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../ui/IoniconsSens';
import { A, RingTimer } from './kit';
import { muscuNeeds } from '../../../lib/menus/muscu';
import { leger, succes } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { MARCHE, TAILLES, ESPACE } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';

/** Lignes de la composition, dans l'ordre. */
export const LIGNES = ['profil', 'besoins', 'exos', 'seances', 'pret'];
/** Durée du remplissage de l'anneau (ms), puis temps passé sur « prêt » avant de passer la main. */
export const DUREE_MS = 4200;
export const PAUSE_PRET_MS = 1100;

/** Pourcentage affiché au centre de l'anneau (entier de 0 à 100). */
export function pourcentAffiche(p) {
  const v = Number(p);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, Math.round(v * 100)));
}

/** Nombre de lignes allumées pour une progression p (0 à 1) sur n lignes : la dernière à 100 %. */
export function lignesAllumees(p, n = LIGNES.length) {
  const v = Number(p);
  if (!Number.isFinite(v) || n <= 0) return 0;
  return Math.max(0, Math.min(n, Math.floor(v * n + 1e-9)));
}

/**
 * Besoin en kcal par jour d'après la fiche complétée par le patch (le poids saisi compte, pas une ancienne
 * pesée). null si les mesures manquent.
 */
export function besoinKcal(profile, patch) {
  try {
    const n = muscuNeeds({ ...(profile || {}), ...(patch || {}), weights: [] });
    return n && Number.isFinite(n.kcal) ? n.kcal : null;
  } catch {
    return null;
  }
}

/** Nombre avec les espaces de la langue (« 2 450 »). */
const nombre = (n, lang) => {
  try {
    return Number(n).toLocaleString(lang);
  } catch {
    return String(n);
  }
};

/** Une ligne : rond qui se coche en rebondissant, libellé, valeur à droite. */
function Ligne({ label, valeur, allumee, enCours, echelle }) {
  return (
    <View style={s.ligne}>
      <View style={s.rondZone}>
        {allumee ? (
          <Animated.View style={[s.rond, s.rondOn, { transform: [{ scale: echelle }] }]}>
            <Ionicons name="checkmark" size={15} color={MARCHE.surAccent} />
          </Animated.View>
        ) : enCours ? (
          <ActivityIndicator size="small" color={A.ink} />
        ) : (
          <View style={s.rond} />
        )}
      </View>
      <Text style={[s.ligneTxt, !allumee && !enCours && s.ligneTxtOff]} numberOfLines={2}>
        {label}
      </Text>
      {valeur && allumee ? (
        <Text style={s.valeur} numberOfLines={1}>
          {valeur}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Props : patch (fiche à créer), profile (fiche actuelle), lieuLabel (lieu affiché), t, onFinish (appelé une
 * seule fois, à la fin).
 */
export default function CompositionProgramme({ patch, profile, lieuLabel, t, onFinish }) {
  const { i18n } = useTranslation();
  const lang = (i18n && i18n.language) || 'fr';
  // Anneau à la taille de l'écran : environ 185 pt sur un iPhone SE, 232 pt au plus sur un Pro Max.
  const { width, height } = useWindowDimensions();
  const taille = Math.round(Math.max(150, Math.min(232, width * 0.58, height * 0.28)));
  const [pct, setPct] = useState(0);
  const [pret, setPret] = useState(false);
  const allumees = lignesAllumees(pct / 100);
  const echelles = useRef(LIGNES.map(() => new Animated.Value(0))).current;
  const rebond = useRef(new Animated.Value(1)).current;
  const reduit = useRef(false);
  const fini = useRef(false);
  const finRef = useRef(onFinish);
  finRef.current = onFinish;

  const kcal = useMemo(() => besoinKcal(profile, patch), [profile, patch]);
  const libelles = useMemo(
    () => ({
      profil: [t('muscu.compo_ligne_profil'), null],
      besoins: [
        t('muscu.compo_ligne_besoins'),
        kcal ? t('muscu.compo_kcalJour', { kcal: nombre(kcal, lang) }) : null,
      ],
      exos: [t('muscu.compo_ligne_exos'), lieuLabel || null],
      seances: [
        t('muscu.compo_ligne_seances'),
        patch && patch.trainDays ? t('muscu.compo_parSemaine', { n: patch.trainDays }) : null,
      ],
      pret: [t('muscu.compo_ligne_pret'), null],
    }),
    [t, kcal, lang, lieuLabel, patch]
  );

  // Déroulé : anneau animé (ou par paliers si les animations sont réduites), puis « prêt », puis onFinish.
  useEffect(() => {
    let vivant = true;
    const minuteurs = [];
    const plus = (fn, ms) => minuteurs.push(setTimeout(() => vivant && fn(), ms));
    const finir = () => {
      if (fini.current) return;
      fini.current = true;
      if (finRef.current) finRef.current();
    };
    const annoncerPret = () => {
      setPret(true);
      succes();
      // programme composé et prêt
      jouerSon('programme_pret');
      AccessibilityInfo.announceForAccessibility?.(t('muscu.compo_pret'));
      if (!reduit.current) {
        rebond.setValue(0.86);
        Animated.spring(rebond, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
      }
      plus(finir, PAUSE_PRET_MS);
    };
    const prog = new Animated.Value(0);
    let ecoute = null;
    let anim = null;
    const lancer = (sansMouvement) => {
      if (!vivant) return;
      reduit.current = sansMouvement;
      AccessibilityInfo.announceForAccessibility?.(t('muscu.compo_enCours'));
      if (sansMouvement) {
        const pas = DUREE_MS / LIGNES.length;
        LIGNES.forEach((_, i) => plus(() => setPct(Math.round(((i + 1) / LIGNES.length) * 100)), pas * (i + 1)));
        plus(annoncerPret, DUREE_MS + 150);
        return;
      }
      ecoute = prog.addListener(({ value }) => {
        const v = pourcentAffiche(value);
        setPct((cur) => (cur === v ? cur : v));
      });
      anim = Animated.timing(prog, {
        toValue: 1,
        duration: DUREE_MS,
        easing: Easing.bezier(0.45, 0.05, 0.35, 1),
        useNativeDriver: false,
      });
      anim.start(({ finished }) => {
        if (finished && vivant) plus(annoncerPret, 150);
      });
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
      if (ecoute) prog.removeListener(ecoute);
      rebond.stopAnimation();
      echelles.forEach((e) => e.stopAnimation());
    };
    // Une seule composition par montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Chaque ligne qui s'allume : coche qui rebondit, petite vibration, annonce au lecteur d'écran.
  const vues = useRef(0);
  useEffect(() => {
    for (let i = vues.current; i < allumees; i += 1) {
      const e = echelles[i];
      if (reduit.current) e.setValue(1);
      else {
        e.setValue(0.3);
        Animated.spring(e, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start();
      }
      if (i < LIGNES.length - 1) leger();
      const [label, valeur] = libelles[LIGNES[i]];
      AccessibilityInfo.announceForAccessibility?.(valeur ? `${label}, ${valeur}` : label);
    }
    vues.current = Math.max(vues.current, allumees);
  }, [allumees, echelles, libelles]);

  return (
    <ScrollView
      style={s.fill}
      contentContainerStyle={s.contenu}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={s.centre}>
        <RingTimer
          progress={pct / 100}
          size={taille}
          thickness={Math.round(taille * 0.075)}
          color={MARCHE.accent}
          trackColor={selonMode('#ECECE8', MARCHE.border)}
        >
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t(pret ? 'muscu.compo_pret' : 'muscu.compo_enCours')}
            accessibilityValue={{ min: 0, max: 100, now: pct }}
            style={s.ringIn}
          >
            {pret ? (
              <Animated.View style={[s.coche, { transform: [{ scale: rebond }] }]}>
                <Ionicons name="checkmark" size={Math.round(taille * 0.2)} color={MARCHE.surAccent} />
              </Animated.View>
            ) : (
              <Text style={[s.pct, { fontSize: Math.round(taille * 0.22) }]} allowFontScaling={false}>
                {pct}
                <Text style={[s.pctSigne, { fontSize: Math.round(taille * 0.1) }]}>%</Text>
              </Text>
            )}
          </View>
        </RingTimer>

        <Animated.View
          style={[s.titreZone, pret ? { transform: [{ scale: rebond }] } : null]}
          accessibilityLiveRegion="polite"
        >
          <Text style={s.titre} accessibilityRole="header" numberOfLines={2}>
            {t(pret ? 'muscu.compo_pret' : 'muscu.compo_enCours')}
          </Text>
          {pret ? (
            <Text style={s.sousTitre} numberOfLines={2}>
              {t('muscu.compo_pretSous')}
            </Text>
          ) : null}
        </Animated.View>
      </View>

      <View style={s.carte}>
        {LIGNES.map((cle, i) => (
          <Ligne
            key={cle}
            label={libelles[cle][0]}
            valeur={libelles[cle][1]}
            allumee={i < allumees}
            enCours={!pret && i === allumees}
            echelle={echelles[i]}
          />
        ))}
      </View>
    </ScrollView>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1 },
  // Centré verticalement ; défile si l'écran est trop court (grand texte, petit iPhone).
  contenu: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: ESPACE.m,
    paddingBottom: ESPACE.l,
  },
  centre: { alignItems: 'center' },
  ringIn: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  pct: { fontWeight: '800', letterSpacing: -1.5, color: A.ink, fontVariant: ['tabular-nums'] },
  pctSigne: { fontWeight: '700', color: selonMode('#5C6058', MARCHE.muted) },
  coche: {
    width: '46%',
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titreZone: { alignItems: 'center', marginTop: ESPACE.l, minHeight: 56 },
  titre: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: A.ink, textAlign: 'center' },
  sousTitre: {
    fontSize: 14,
    lineHeight: 19,
    color: selonMode('#5C6058', MARCHE.muted),
    textAlign: 'center',
    marginTop: ESPACE.xs,
  },
  carte: {
    marginTop: ESPACE.l,
    borderRadius: 20,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: selonMode('#ECECE8', MARCHE.border),
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.s,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 38 },
  rondZone: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', marginRight: ESPACE.m },
  rond: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: selonMode('#B8BBB0', MARCHE.caseVide),
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  ligneTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: A.ink },
  ligneTxtOff: { opacity: 0.45 },
  valeur: {
    marginLeft: ESPACE.s,
    maxWidth: '45%',
    fontSize: 14,
    fontWeight: '700',
    color: selonMode('#3F5200', MARCHE.vert),
    fontVariant: ['tabular-nums'],
  },
}));
