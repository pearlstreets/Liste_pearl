// Attente en étapes : quelques phrases qui se cochent l'une après l'autre (« Vérification de la liste »...).
// Animated de React Native seulement (aucune bibliothèque native : mise à jour OTA possible).
// Jamais bloquant : la durée totale est fixe (~2 s) ; si le calcul (`pret`) finit plus tard, la dernière
// étape attend au plus `attenteMax` ms, puis onFini part quand même. Toucher l'écran passe l'attente.
import React, { memo, useEffect, useRef, useState } from 'react';
import {
  View,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from './IoniconsSens';
import { MARCHE, SERIF, TAILLES } from './marche';
import { creerStyles } from './apparence';
import TexteEquilibre from './TexteEquilibre';

const Etape = memo(function Etape({ label, etat, anim }) {
  const fait = etat === 'fait';
  return (
    <Animated.View
      style={[
        s.etape,
        {
          opacity: anim,
          transform: [
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          ],
        },
      ]}
    >
      <View style={[s.puce, fait && s.puceFaite]}>
        {fait ? (
          <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} />
        ) : (
          <ActivityIndicator size="small" color={MARCHE.ink} />
        )}
      </View>
      <TexteEquilibre style={[s.txt, !fait && s.txtEnCours]} numberOfLines={2}>
        {label}
      </TexteEquilibre>
    </Animated.View>
  );
});

/**
 * <AttenteEtapes etapes={['...', '...']} pret={bool} onFini={fn} titre="..." />
 * duree : durée totale visée en ms (2000) ; attenteMax : attente maximale de `pret` après la durée (4000).
 */
export default function AttenteEtapes({
  etapes,
  pret = true,
  onFini,
  titre,
  duree = 2000,
  attenteMax = 4000,
  labelPasser,
}) {
  const liste = Array.isArray(etapes) ? etapes.filter(Boolean) : [];
  const n = Math.max(1, liste.length);
  const anims = useRef(liste.map(() => new Animated.Value(0))).current;
  const barre = useRef(new Animated.Value(0)).current;
  const [courante, setCourante] = useState(0);
  const [tempsFini, setTempsFini] = useState(false);
  const fini = useRef(false);
  const finiRef = useRef(onFini);
  finiRef.current = onFini;

  const terminer = () => {
    if (fini.current) return;
    fini.current = true;
    if (typeof finiRef.current === 'function') finiRef.current();
  };

  useEffect(() => {
    const pas = duree / n;
    const timers = [];
    liste.forEach((_, i) => {
      timers.push(
        setTimeout(() => {
          setCourante(i);
          if (anims[i])
            Animated.timing(anims[i], {
              toValue: 1,
              duration: 260,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
              isInteraction: false,
            }).start();
        }, i * pas)
      );
    });
    Animated.timing(barre, {
      toValue: 1,
      duration: duree,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
      isInteraction: false,
    }).start();
    timers.push(setTimeout(() => setTempsFini(true), duree));
    timers.push(setTimeout(terminer, duree + attenteMax));
    return () => timers.forEach(clearTimeout);
    // Lancé une seule fois : les étapes ne changent pas pendant l'attente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tempsFini && pret) {
      setCourante(n);
      const t = setTimeout(terminer, 250);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [tempsFini, pret, n]);

  const largeur = barre.interpolate({ inputRange: [0, 1], outputRange: ['4%', '100%'] });

  return (
    <Pressable
      style={s.fond}
      onPress={terminer}
      accessibilityRole="button"
      accessibilityLabel={labelPasser || titre || liste[courante] || ''}
    >
      <View style={s.carte}>
        {titre ? <TexteEquilibre style={s.titre} numberOfLines={2}>{titre}</TexteEquilibre> : null}
        <View style={s.piste}>
          <Animated.View style={[s.barre, { width: largeur }]} />
        </View>
        {liste.map((label, i) => (
          <Etape
            key={`${i}-${label}`}
            label={label}
            anim={anims[i]}
            etat={i < courante || courante >= n ? 'fait' : 'cours'}
          />
        ))}
      </View>
    </Pressable>
  );
}

const s = creerStyles(() => ({
  fond: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 60,
    backgroundColor: MARCHE.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: TAILLES.marge,
  },
  carte: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: MARCHE.card,
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    padding: 16,
  },
  titre: {
    fontSize: 20,
    fontWeight: '800',
    fontStyle: 'italic',
    letterSpacing: -0.2,
    lineHeight: 28,
    color: MARCHE.ink,
    marginBottom: 12,
  },
  piste: {
    height: 6,
    borderRadius: 3,
    backgroundColor: MARCHE.subtle,
    overflow: 'hidden',
    marginBottom: 16,
  },
  barre: { height: 6, borderRadius: 3, backgroundColor: MARCHE.accent },
  etape: { flexDirection: 'row', alignItems: 'center', minHeight: 36, marginTop: 4 },
  puce: {
    width: 24,
    height: 24,
    flexShrink: 0,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  puceFaite: { backgroundColor: MARCHE.accent },
  txt: { flex: 1, fontSize: 15, fontWeight: '600', color: MARCHE.ink },
  txtEnCours: { color: MARCHE.muted },
}));
