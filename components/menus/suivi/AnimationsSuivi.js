// Petits mouvements de « Mon suivi du jour » : la carte rebondit et les coches s'allument une à une quand la journée
// est réussie, le nombre de verres rebondit à chaque verre ajouté. Rien au montage ni si les animations sont réduites.
import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { Cascade, useMouvementReduit } from '../../ui/anim';
import { rebondir } from '../muscu/useMouvementReduit';
import { useRangeeSens } from '../muscu/kit';
import { Carte } from './kit';

/** Carte du suivi. signal : compteur ; la carte rebondit légèrement quand il change après l'affichage. */
export function CarteRebond({ signal, style, children }) {
  const reduit = useMouvementReduit();
  const v = useRef(new Animated.Value(1)).current;
  const avant = useRef(signal);
  useEffect(() => {
    if (avant.current === signal) return;
    avant.current = signal;
    if (reduit === false) rebondir(v, 1.03);
  }, [signal, reduit, v]);
  return (
    <Animated.View style={{ transform: [{ scale: v }] }}>
      <Carte style={style}>{children}</Carte>
    </Animated.View>
  );
}

/** Verre ajouté sur le même jour : le nombre rebondit (jamais au changement de jour ni au retrait). */
export function RebondVerres({ verres, jour, children }) {
  const reduit = useMouvementReduit();
  const v = useRef(new Animated.Value(1)).current;
  const avant = useRef({ verres, jour });
  // Arabe sans RTL natif : le nombre reste à droite.
  const rangee = useRangeeSens();
  useEffect(() => {
    const a = avant.current;
    avant.current = { verres, jour };
    if (a.jour === jour && verres > a.verres && reduit === false) rebondir(v, 1.12);
  }, [verres, jour, reduit, v]);
  return (
    <Animated.View
      style={{ alignSelf: rangee ? 'flex-end' : 'flex-start', transform: [{ scale: v }] }}
    >
      {children}
    </Animated.View>
  );
}

/** Coche en cascade : rejouée (remontée) quand signal change après l'affichage, jamais à l'ouverture de la carte. */
export function CocheCascade({ signal, rang, children }) {
  const depart = useRef(signal).current;
  return (
    <Cascade key={signal} rang={rang} jouer={signal !== depart}>
      {children}
    </Cascade>
  );
}
