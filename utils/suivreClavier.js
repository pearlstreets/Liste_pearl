// Suivi du clavier, le SEUL endroit qui écoute son ouverture pour déplacer ou
// cacher quelque chose (user 02/01/2027 : « Rechercher un ami » saccadait).
//
// Trois fautes donnaient la saccade sur iPhone :
// - attendre `keyboardDidShow` : la fenêtre monte avec le clavier, puis se
//   redessine une seconde fois quand il est arrivé ;
// - changer la hauteur dès `keyboardWillShow` sans animation : elle saute d'un
//   coup pendant que le clavier, lui, glisse ;
// - compter sur `LayoutAnimation` (`Keyboard.scheduleLayoutAnimation`) : il ne
//   fait RIEN dans nos apps. Reanimated prend sa place au démarrage
//   (ReanimatedModuleProxy.cpp, `setAnimationDelegate`) et la mise en page
//   saute, sans erreur. Même le KeyboardAvoidingView de React Native sautait :
//   il est corrigé par utils/evitementClavier.js (chargé par App.js).
// Ici tout bouge par Reanimated, avec la durée et la courbe du clavier :
// - `VueClavier` : une taille ou une marge qui suit le clavier ;
// - `Repli` : un bloc rangé pendant la saisie.
// Android n'annonce le clavier qu'une fois ouvert (`Did`), la fenêtre y est
// redimensionnée par le système : valeurs posées directement.
//
// Contrôle : __tests__/clavier-fluide.test.js.
import React, {forwardRef, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Keyboard, Platform, View} from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

// Course du clavier iOS, relevée image par image : ressort sans rebond.
const RAIDEUR = 9.2;
export const courbeClavier = u => {
  'worklet';
  const reste = x => (1 + x) * Math.exp(-x);
  return (1 - reste(RAIDEUR * u)) / (1 - reste(RAIDEUR));
};

// Dernier départ du clavier : ce qui change pendant sa course le suit.
let depart = 0;
let duree = 0;
export const noterClavier = e => {
  const d = Platform.OS === 'ios' && e?.duration > 10 ? e.duration : 0;
  // iOS annonce le même mouvement deux fois (Show et ChangeFrame).
  if (d && d === duree && Date.now() - depart < 50) return;
  depart = Date.now();
  duree = d;
};

// Réglage `withTiming` pour finir avec le clavier, null hors de sa course.
export const reglageClavier = () => {
  const reste = duree - (Date.now() - depart);
  if (!duree || reste <= 0) return null;
  // Le clavier glisse même avec « Réduire les animations » : on le suit.
  return {duration: Math.max(reste, 120), easing: courbeClavier, reduceMotion: ReduceMotion.Never};
};

const useValeurClavier = (valeur, immediat) => {
  const v = useSharedValue(valeur);
  const posee = useRef(valeur);
  useLayoutEffect(() => {
    if (posee.current === valeur) return;
    posee.current = valeur;
    const reglage = immediat ? null : reglageClavier();
    v.value = reglage ? withTiming(valeur, reglage) : valeur;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valeur]);
  return v;
};

// Vue dont UNE dimension (`propriete` : height, paddingBottom, marginBottom,
// maxHeight…) vaut `valeur` et glisse avec le clavier quand il la change.
// `immediat` : pose la valeur sans glisser (fenêtre encore en train d'entrer).
export const VueClavier = forwardRef(({propriete, valeur, immediat, style, ...props}, ref) => {
  const v = useValeurClavier(valeur, immediat);
  // Jamais `{[propriete]: …}` ici : Reanimated n'emporte pas ce nom sur le fil
  // d'animation, l'app plante à l'ouverture (les tests simulés passent).
  const anime = useAnimatedStyle(() => {
    const cle = propriete;
    const dimension = {};
    dimension[cle] = v.value;
    return dimension;
  }, [propriete]);
  return <Animated.View ref={ref} {...props} style={[style, anime]} />;
});

// Bloc rangé pendant la saisie : sa hauteur se replie avec le clavier au lieu
// de disparaître d'un coup. Ouvert, sa hauteur reste libre.
// `scroll` et non `hidden` (même coupe à l'écran) : sinon la mise en page borne
// le contenu à la hauteur repliée, il se mesure à 0 et revient d'un coup.
export const Repli = ({replie, children}) => {
  const p = useValeurClavier(replie ? 1 : 0);
  const hauteur = useSharedValue(0);
  const anime = useAnimatedStyle(() =>
    p.value === 0
      ? {height: 'auto', opacity: 1, overflow: 'visible'}
      : {height: hauteur.value * (1 - p.value), opacity: 1 - p.value, overflow: 'scroll'},
  );
  return (
    <Animated.View
      style={anime}
      pointerEvents={replie ? 'none' : 'auto'}
      accessibilityElementsHidden={!!replie}
      importantForAccessibility={replie ? 'no-hide-descendants' : 'auto'}>
      <View
        style={{flexShrink: 0}}
        onLayout={e => {
          hauteur.value = e.nativeEvent.layout.height;
        }}>
        {children}
      </View>
    </Animated.View>
  );
};

// Écoute seule (défilement, mesure) : rend la fonction qui l'arrête.
export const ecouterClavier = ({ouverture, fermeture}) => {
  const ios = Platform.OS === 'ios';
  const suivi = f => e => {
    noterClavier(e);
    f(e);
  };
  const abonnements = [
    ouverture && Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', suivi(ouverture)),
    fermeture && Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', suivi(fermeture)),
  ];
  return () => abonnements.forEach(a => a?.remove?.());
};

// Hauteur du clavier, 0 fermé. `actif` faux : n'écoute plus et garde la
// dernière valeur, une fenêtre qui se ferme ne change pas de taille en
// descendant ; remise à 0 à l'ouverture suivante.
export const useHauteurClavier = (actif = true) => {
  const [hauteur, setHauteur] = useState(0);
  const derniere = useRef(0);
  useEffect(() => {
    if (!actif) return undefined;
    derniere.current = 0;
    setHauteur(0);
    const poser = h => {
      if (derniere.current === h) return;
      derniere.current = h;
      setHauteur(h);
    };
    return ecouterClavier({
      ouverture: e => poser(e?.endCoordinates?.height || 1),
      fermeture: () => poser(0),
    });
  }, [actif]);
  return hauteur;
};

export const useClavierOuvert = actif => useHauteurClavier(actif) > 0;
