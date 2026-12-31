// Haut de l'écran de séance (choix du 31/12) : nom de l'exercice en gros à gauche avec la série et la cible dessous,
// compteur géant à droite (répétitions faites, secondes, ou temps de récupération restant en rouge).
import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Platform, Text, View } from 'react-native';
import { A } from './kit';
import { bordeaux, secondesRestantes, secondesTexte } from './ChronoRepos';
import { minSec } from './LecteurPortrait';
import { ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

/** Temps de récupération restant, horloge propre (4 fois par seconde), figé en pause. */
export function ResteRepos({ repos, t }) {
  const [now, setNow] = useState(Date.now());
  const { end, gel = null } = repos;
  useEffect(() => {
    if (!end || gel != null) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end, gel]);
  const reste = secondesRestantes(end, now, gel);
  return (
    <Text
      style={[s.nombre, s.moyen, { color: bordeaux() }]}
      numberOfLines={1}
      maxFontSizeMultiplier={1.05}
      accessibilityLabel={`${t('muscu.sx.col_recup', 'Temps de récupération')}, ${secondesTexte(t, reste)}`}
    >
      {minSec(reste)}
    </Text>
  );
}

/** Compteur qui « bat » à chaque répétition. */
function Compteur({ valeur, long, mini }) {
  const e = useRef(new Animated.Value(1)).current;
  const avant = useRef(valeur);
  useEffect(() => {
    if (avant.current === valeur) return undefined;
    avant.current = valeur;
    e.setValue(1.18);
    const a = Animated.spring(e, { toValue: 1, speed: 24, bounciness: 8, useNativeDriver: Platform.OS !== 'web' });
    a.start();
    return () => a.stop();
  }, [valeur, e]);
  return (
    <Animated.Text style={[s.nombre, (long || mini) && s.moyen, { transform: [{ scale: e }] }]} numberOfLines={1} maxFontSizeMultiplier={1.05}>
      {valeur}
    </Animated.Text>
  );
}

export default memo(function EnteteExercice({ t, nom, ligne, valeur, long, repos, mini }) {
  return (
    <View style={s.rangee}>
      <View style={s.textes}>
        <Text style={s.nom} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.72} maxFontSizeMultiplier={1.15}>
          {nom}
        </Text>
        <Text style={s.ligne} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.15} accessibilityLiveRegion="polite">
          {ligne}
        </Text>
      </View>
      {repos ? <ResteRepos repos={repos} t={t} /> : valeur != null ? <Compteur valeur={valeur} long={long} mini={mini} /> : null}
    </View>
  );
});

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
  textes: { flex: 1 },
  nom: { fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.7, color: A.ink },
  ligne: { marginTop: 2, fontSize: 15, lineHeight: 20, fontWeight: '600', color: A.muted },
  nombre: { fontSize: 64, lineHeight: 70, fontWeight: '900', letterSpacing: -2, color: A.ink, fontVariant: ['tabular-nums'] },
  moyen: { fontSize: 44, lineHeight: 52, letterSpacing: -1.2 },
}));
