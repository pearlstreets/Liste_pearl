// Pièces de l'écran de séance en portrait : barre fine de la vidéo (répétitions faites sur la cible, ou repos
// écoulé), fondu entre la série et la récupération, temps « 2:14 ».
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { A } from './kit';
import { MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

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

const s = creerStyles(() => ({
  barre: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: A.ring },
  barrePleine: { height: 4, borderRadius: 2, backgroundColor: MARCHE.accent },
}));
