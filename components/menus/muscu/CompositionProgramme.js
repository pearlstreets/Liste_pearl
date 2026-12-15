// Composition animée du programme Muscu, troisième étape du démarrage (Onboarding) : grand anneau qui se
// remplit de 0 à 100 %, lignes qui s'allument une par une avec une coche (profil, besoins en kcal, exercices
// pour le lieu, séances de la semaine, programme), puis « Votre programme est prêt » avec un léger rebond et
// onFinish() une seule fois. Environ 5 s en tout. Aucun son ; vibration légère si le réglage l'autorise.
// Réduire les animations : pas de balayage ni de rebond, les étapes s'affichent d'un coup. Lecteur d'écran :
// chaque ligne et la fin sont annoncées. Minuteurs et animations arrêtés au démontage.
// Design (15/12/2026) : écran sombre plein écran, surtitre vert fluo, anneau vert fluo, chiffres vert fluo,
// confettis et bouton « Continuer » quand c'est prêt (sinon la suite vient seule après PAUSE_PRET_MS).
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
import { A, RingTimer, BlackButton } from './kit';
import IconesCotes, { ICONES_MUSCU } from '../IconesCotes';
import { muscuNeeds } from '../../../lib/menus/muscu';
import { leger, succes } from '../../../lib/natif/haptique';
import { jouerSon } from '../../../lib/natif/sons';
import { MARCHE, TAILLES, ESPACE } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';

/** Lignes de la composition, dans l'ordre. */
export const LIGNES = ['profil', 'besoins', 'exos', 'seances', 'pret'];
/** Durée du remplissage de l'anneau (ms), puis temps passé sur « prêt » avant de passer la main. */
export const DUREE_MS = 4200;
export const PAUSE_PRET_MS = 2600;

/** Fond de l'écran de composition (vert presque noir, dans les deux modes). */
const FOND = '#14211A';
const CONFETTIS = [
  { x: 0.12, c: MARCHE.accent, d: 0 },
  { x: 0.28, c: '#FF7A1A', d: 90 },
  { x: 0.44, c: '#FFC83D', d: 30 },
  { x: 0.6, c: '#3F9A4A', d: 140 },
  { x: 0.74, c: MARCHE.accent, d: 60 },
  { x: 0.88, c: '#FF7A1A', d: 180 },
  { x: 0.2, c: '#FFC83D', d: 220 },
  { x: 0.52, c: MARCHE.accent, d: 260 },
  { x: 0.82, c: '#3F9A4A', d: 300 },
];

/** Confettis qui tombent une fois (rien si les animations sont réduites). */
function Confettis({ largeur, hauteur }) {
  const chutes = useRef(CONFETTIS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const a = Animated.parallel(
      chutes.map((v, i) =>
        Animated.timing(v, {
          toValue: 1,
          duration: 1500,
          delay: CONFETTIS[i].d,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        })
      )
    );
    a.start();
    return () => a.stop();
  }, [chutes]);
  return (
    <View pointerEvents="none" style={s.confettis} importantForAccessibility="no-hide-descendants">
      {CONFETTIS.map((c, i) => (
        <Animated.View
          key={i}
          style={[
            s.confetti,
            {
              left: c.x * largeur,
              backgroundColor: c.c,
              opacity: chutes[i].interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateY: chutes[i].interpolate({ inputRange: [0, 1], outputRange: [-20, hauteur * 0.7] }) },
                { rotate: chutes[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${200 + i * 40}deg`] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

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
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <View style={s.rond} />
        )}
      </View>
      {/* Une seule ligne, jamais coupée : le texte rétrécit un peu (0,75) plutôt que de passer à la ligne. */}
      <Text
        style={[s.ligneTxt, !allumee && !enCours && s.ligneTxtOff]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {label}
      </Text>
      {valeur && allumee ? (
        <Text style={s.valeur} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {valeur}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Props : patch (fiche à créer), profile (fiche actuelle), lieuLabel (lieu affiché), t, onFinish (appelé une
 * seule fois, à la fin). Même écran pour les menus (PreparationMenus) : lignes ([[libellé, valeur]…]),
 * textes ({ surtitre, enCours, pret, pretSous, bouton }), son de fin et icônes des côtés à la place de Muscu.
 */
export default function CompositionProgramme({
  patch,
  profile,
  lieuLabel,
  t,
  onFinish,
  lignes,
  textes,
  son,
  icones,
}) {
  const perso = Array.isArray(lignes) && lignes.length ? lignes : null;
  const cles = perso ? perso.map((_, i) => `l${i}`) : LIGNES;
  const tx = {
    surtitre: t('muscu.compo_surtitre'),
    enCours: t('muscu.compo_enCours'),
    pret: t('muscu.compo_pret'),
    pretSous: t('muscu.compo_pretSous'),
    bouton: t('muscu.compo_continuer'),
    ...(textes || {}),
  };
  const { i18n } = useTranslation();
  const lang = (i18n && i18n.language) || 'fr';
  // Anneau à la taille de l'écran : environ 185 pt sur un iPhone SE, 232 pt au plus sur un Pro Max.
  const { width, height } = useWindowDimensions();
  const taille = Math.round(Math.max(150, Math.min(232, width * 0.58, height * 0.28)));
  const [pct, setPct] = useState(0);
  const [pret, setPret] = useState(false);
  const allumees = lignesAllumees(pct / 100, cles.length);
  const echelles = useRef(cles.map(() => new Animated.Value(0))).current;
  const rebond = useRef(new Animated.Value(1)).current;
  const reduit = useRef(false);
  const fini = useRef(false);
  const finRef = useRef(onFinish);
  finRef.current = onFinish;
  // « Continuer » : la suite tout de suite, sans attendre la fin de la pause (une seule fois).
  const continuer = () => {
    if (fini.current) return;
    fini.current = true;
    if (finRef.current) finRef.current();
  };

  const kcal = useMemo(() => besoinKcal(profile, patch), [profile, patch]);
  const libelles = useMemo(
    () =>
      perso
        ? Object.fromEntries(perso.map((l, i) => [`l${i}`, [l[0], l[1] || null]]))
        : {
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
    },
    // perso : lignes recalculées par l'appelant à chaque rendu, la valeur suffit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, kcal, lang, lieuLabel, patch, JSON.stringify(perso)]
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
      if (son) jouerSon(son);
      else jouerSon('programme_pret');
      AccessibilityInfo.announceForAccessibility?.(tx.pret);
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
      AccessibilityInfo.announceForAccessibility?.(tx.enCours);
      if (sansMouvement) {
        const pas = DUREE_MS / cles.length;
        cles.forEach((_, i) => plus(() => setPct(Math.round(((i + 1) / cles.length) * 100)), pas * (i + 1)));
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
      if (i < cles.length - 1) leger();
      const [label, valeur] = libelles[cles[i]];
      AccessibilityInfo.announceForAccessibility?.(valeur ? `${label}, ${valeur}` : label);
    }
    vues.current = Math.max(vues.current, allumees);
  }, [allumees, echelles, libelles]);

  return (
    <View style={s.fill}>
      <ScrollView
        style={s.fill}
        contentContainerStyle={s.contenu}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={s.centre}>
          <Text style={s.surtitre} numberOfLines={1}>
            {tx.surtitre}
          </Text>
          <RingTimer
            progress={pct / 100}
            size={taille}
            thickness={Math.round(taille * 0.075)}
            color={MARCHE.accent}
            trackColor="rgba(255,255,255,0.12)"
          >
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={pret ? tx.pret : tx.enCours}
              accessibilityValue={{ min: 0, max: 100, now: pct }}
              style={s.ringIn}
            >
              {pret ? (
                <Animated.View
                  style={[
                    s.coche,
                    {
                      width: Math.round(taille * 0.46),
                      height: Math.round(taille * 0.46),
                      borderRadius: Math.round(taille * 0.23),
                      transform: [{ scale: rebond }],
                    },
                  ]}
                >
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
              {pret ? tx.pret : tx.enCours}
            </Text>
            {pret ? (
              <Text style={s.sousTitre} numberOfLines={2}>
                {tx.pretSous}
              </Text>
            ) : null}
          </Animated.View>
        </View>

        <View style={s.carte}>
          {cles.map((cle, i) => (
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
        {pret ? (
          <BlackButton
            label={tx.bouton}
            icon="arrow-forward"
            onPress={continuer}
            style={s.bouton}
          />
        ) : null}
      </ScrollView>
    <IconesCotes icones={icones || ICONES_MUSCU} hauteur={height} />
    {pret && !reduit.current ? <Confettis largeur={width} hauteur={height} /> : null}
    </View>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1, backgroundColor: FOND },
  surtitre: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    color: MARCHE.accent,
    textTransform: 'uppercase',
    marginBottom: ESPACE.l,
    textAlign: 'center',
  },
  confettis: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  confetti: { position: 'absolute', top: 0, width: 8, height: 12, borderRadius: 2 },
  bouton: { marginTop: ESPACE.l, backgroundColor: MARCHE.accent },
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
  pct: { fontWeight: '800', letterSpacing: -1.5, color: MARCHE.accent, fontVariant: ['tabular-nums'] },
  pctSigne: { fontWeight: '700', color: 'rgba(255,255,255,0.7)' },
  // Coche finale : taille fixe donnée au rendu (toujours un rond, jamais d'ovale).
  coche: {
    flexShrink: 0,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titreZone: { alignItems: 'center', marginTop: ESPACE.l, minHeight: 56 },
  titre: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: '#FFFFFF', textAlign: 'center' },
  sousTitre: {
    fontSize: 14,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    marginTop: ESPACE.xs,
  },
  carte: {
    marginTop: ESPACE.l,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.s,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 38 },
  rondZone: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', marginRight: ESPACE.m },
  rond: {
    width: 24,
    height: 24,
    minWidth: 24,
    minHeight: 24,
    borderRadius: 12,
    flexShrink: 0,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  ligneTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  ligneTxtOff: { opacity: 0.45 },
  valeur: {
    marginLeft: ESPACE.s,
    flexShrink: 0,
    maxWidth: '55%',
    fontSize: 14,
    fontWeight: '700',
    color: MARCHE.accent,
    fontVariant: ['tabular-nums'],
  },
}));
