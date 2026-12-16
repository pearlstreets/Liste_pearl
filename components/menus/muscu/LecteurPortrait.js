// Écran de séance en portrait « style lecteur vidéo » (design 3, demande du 16/12), sous l'image de l'exercice
// (ou le chrono au repos) posée en pleine largeur dans WorkoutScreen :
//  1. barre de progression fine : répétitions faites / cible (secondes pour un exercice en secondes) ; au repos,
//     temps de récupération écoulé ;
//  2. rangée de boutons centrée : ⏮ exercice précédent (grisé au premier), gros rond ⏸ / ▶ (BoutonVideo :
//     Commencer, Pause, Reprendre), ⏭ suivant (passer l'exercice, au repos passer le repos) ; le son est sur l'image, en bas à droite ;
//  3. nom de l'exercice centré en gras ;
//  4. carte jaune « Série 1/2 · Rép. 1/6 » (au repos « Récupération 90 s ») et carte grise « Ensuite ».
// Le plein écran couché (PlayerLandscape) garde sa colonne des étapes.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { A, RingTimer } from './kit';
import { bordeaux, secondesRestantes, secondesTexte } from './ChronoRepos';
import BoutonVideo from './BoutonVideo';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

export const TAILLE_PLAY = 64;
const TOUCHE = 44; // zone de toucher minimale

/** Part 0..1 de la série faite (compte / cible), bornée. */
export const partSerie = (n, cible) => (cible > 0 ? Math.max(0, Math.min(1, (n || 0) / cible)) : 0);

/** Part 0..1 du repos écoulée : repos { end, total, gel? } (gel : ms restantes figées), now en ms. */
export function partRepos(repos, now) {
  if (!repos) return 0;
  const total = Math.max(1, repos.total || 0) * 1000;
  const reste = repos.gel != null ? repos.gel : (repos.end || 0) - now;
  return Math.max(0, Math.min(1, 1 - reste / total));
}

/** Barre fine : part (0..1) ; au repos, suit seule le temps écoulé (4 fois par seconde, figée en pause). */
export function BarreLecteur({ part = 0, repos = null }) {
  const [now, setNow] = useState(Date.now());
  const end = repos ? repos.end : 0;
  const gel = repos && repos.gel != null ? repos.gel : null;
  useEffect(() => {
    if (!end || gel != null) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end, gel]);
  const p = repos ? partRepos(repos, now) : Math.max(0, Math.min(1, part || 0));
  return (
    <View style={s.barre} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={[s.barrePleine, { width: `${Math.round(p * 1000) / 10}%` }]} />
    </View>
  );
}

/**
 * Fondu enchaîné (~300 ms) quand `cle` change (série ↔ récupération) : le nouveau contenu est posé dessous tout de
 * suite, l'ancien reste monté par-dessus et s'efface (superposés, jamais de passage par le fond) ;
 * entree : fondu depuis 0 à l'apparition.
 */
export function Fondu({ cle, entree = false, style, children }) {
  const v = useRef(new Animated.Value(entree ? 0 : 1)).current;
  const w = useRef(new Animated.Value(0)).current;
  const dernier = useRef(children);
  const [vue, setVue] = useState({ cle, sortant: null });
  if (vue.cle !== cle) setVue({ cle, sortant: { cle: vue.cle, children: dernier.current } });
  useEffect(() => {
    dernier.current = children;
  });
  useEffect(() => {
    if (!entree) return undefined;
    const a = Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: Platform.OS !== 'web' });
    a.start();
    return () => a.stop();
  }, [entree, v]);
  const sortant = vue.sortant;
  useEffect(() => {
    if (!sortant) return undefined;
    w.setValue(1);
    const a = Animated.timing(w, { toValue: 0, duration: 300, useNativeDriver: Platform.OS !== 'web' });
    a.start(({ finished }) => {
      if (finished) setVue((x) => (x.sortant === sortant ? { cle: x.cle, sortant: null } : x));
    });
    return () => a.stop();
  }, [sortant, w]);
  // Même type et même clé pour chaque couche : l'ancien contenu garde son instance (pas de remontage) en passant dessus.
  return (
    <Animated.View style={[style, { opacity: v }]}>
      <Animated.View key={String(vue.cle)} style={style}>
        {children}
      </Animated.View>
      {sortant ? (
        <Animated.View
          key={String(sortant.cle)}
          pointerEvents="none"
          style={[style, StyleSheet.absoluteFill, { opacity: w }]}
        >
          {sortant.children}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** « 2:14 » : minutes et secondes restantes. */
export const minSec = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

/**
 * Anneau de la récupération (à gauche du nom, à la place des répétitions) : rouge du chrono de repos, se vide
 * avec le temps restant (repos { end, total, gel }), « 2:14 » au centre. Horloge propre au repos (4 fois par
 * seconde pour un anneau qui se vide sans à-coups), arrêtée en pause et au démontage.
 */
export function AnneauRepos({ repos, t, size = 80, thickness = 8, lisse }) {
  const [now, setNow] = useState(Date.now());
  const end = repos ? repos.end : 0;
  const gel = repos && repos.gel != null ? repos.gel : null;
  useEffect(() => {
    if (!end || gel != null) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end, gel]);
  const totalMs = Math.max(1, (repos && repos.total) || 1) * 1000;
  const resteMs = Math.max(0, gel != null ? gel : end - now);
  const reste = secondesRestantes(end, now, gel);
  return (
    <View accessible accessibilityLabel={`${t('muscu.sx.col_recup', 'Temps de récupération')}, ${secondesTexte(t, reste)}`}>
      <RingTimer
        progress={Math.min(1, resteMs / totalMs)}
        size={size}
        thickness={thickness}
        color={bordeaux()}
        trackColor={A.line}
        lisse={lisse}
      >
        <Fondu cle="repos" entree>
          <Text style={[s.reste, { color: bordeaux() }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
            {minSec(reste)}
          </Text>
        </Fondu>
      </RingTimer>
    </View>
  );
}

function Touche({ icone, label, onPress, off }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={off}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off }}
      style={[s.touche, off && s.off]}
    >
      <Ionicons name={icone} size={28} color={A.ink} />
    </TouchableOpacity>
  );
}

/**
 * Props : t ; etat / onPlay (BoutonVideo) ; onPrev, prevOff ; onNext, nextOff, auRepos (⏭ = passer le repos) ;
 * anneau : anneau des répétitions affiché à gauche du nom et de la ligne (16/12) ;
 * nom ; ligne : « Série 1 sur 2 · 10 répétitions » sous le nom ; part / repos : barre de progression.
 * Rangement clair (16/12) : nom puis ligne ; barre fine et rangée ⏮ ▶ ⏭ retirées (demande du 16/12, les
 * commandes sont en bas de l'écran).
 */
export default function LecteurPortrait({
  t,
  etat,
  onPlay,
  onPrev,
  prevOff = false,
  onNext,
  nextOff = false,
  auRepos = false,
  nom,
  ligne,
  part = 0,
  repos = null,
  anneau = null,
}) {
  return (
    <View style={[s.racine, anneau && s.racineRangee]}>
      {/* Anneau des répétitions à gauche du nom et de la ligne (demande du 16/12) */}
      {anneau}
      <View style={anneau ? s.textes : null}>
        {nom ? (
          <Text style={[s.nom, anneau && s.aGauche]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={1.2}>
            {nom}
          </Text>
        ) : null}
        {ligne ? (
          <Text style={[s.ligne, anneau && s.aGaucheLigne]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={1.2} accessibilityLiveRegion="polite">
            {ligne}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  racine: { marginBottom: ESPACE.m },
  racineRangee: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ESPACE.m, marginTop: ESPACE.m },
  textes: { flexShrink: 1 },
  aGauche: { textAlign: 'left', marginTop: 0 },
  aGaucheLigne: { textAlign: 'left' },
  barre: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: A.ring, marginTop: ESPACE.s },
  barrePleine: { height: 4, borderRadius: 2, backgroundColor: MARCHE.accent },
  commandes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ESPACE.m,
  },
  touche: { width: TOUCHE, height: TOUCHE, alignItems: 'center', justifyContent: 'center', marginHorizontal: 6 },
  off: { opacity: 0.3 },
  play: { backgroundColor: MARCHE.accent, marginHorizontal: 10 },
  nom: {
    marginTop: ESPACE.m,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    color: A.ink,
    textAlign: 'center',
  },
  reste: { fontSize: 22, lineHeight: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  ligne: { marginTop: 4, fontSize: 15, lineHeight: 20, fontWeight: '600', color: A.muted, textAlign: 'center' },
}));
