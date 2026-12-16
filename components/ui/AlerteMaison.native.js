// Boîtes d'alerte maison dans toute l'app (demande du user le 16/12/2026) : Alert.alert n'ouvre plus
// la boîte grise du système mais une carte claire aux boutons ronds, aux couleurs de Pearl List,
// SANS fond sombre derrière. Les 125 appels Alert.alert existants restent tels quels :
// poserAlertesMaison() (index.js) remplace Alert.alert avant le premier rendu.
//
// Une alerte s'affiche dans la couche la plus haute : la racine de l'app, ou la dernière fenêtre
// (Modal) ouverte, car chaque Modal reçoit son propre hôte. Ainsi la boîte passe toujours devant
// une feuille ouverte, sur iOS comme sur Android, sans empiler de fenêtre native.
import React, { useEffect, useReducer, useRef } from 'react';
import { Animated, BackHandler, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MARCHE } from './marche';
import { SOMBRE } from './apparence';

let file = []; // alertes en attente, la première est affichée
let hotes = []; // hôtes montés, le dernier est au-dessus
const abonnes = new Set();
let prochainId = 1;

const prevenir = () => abonnes.forEach((f) => f());

// Même signature qu'Alert.alert(titre, message, boutons, options).
export function alerteMaison(titre, message, boutons, options) {
  const liste = Array.isArray(boutons) && boutons.length ? boutons.filter(Boolean) : [{ text: 'OK' }];
  file = [...file, { id: prochainId++, titre: titre == null ? '' : String(titre), message: message == null ? '' : String(message), boutons: liste, options: options || {} }];
  prevenir();
}

function retirer(id) {
  file = file.filter((a) => a.id !== id);
  prevenir();
}

// Ordre et rôle des boutons : « Annuler » à gauche sur une ligne, en bas dans une colonne ;
// un seul bouton plein (le préféré, sinon le dernier bouton normal).
export function disposerBoutons(boutons) {
  const annuler = boutons.filter((b) => b.style === 'cancel');
  const autres = boutons.filter((b) => b.style !== 'cancel');
  const normaux = autres.filter((b) => b.style !== 'destructive');
  const prefere = autres.find((b) => b.isPreferred) || normaux[normaux.length - 1] || null;
  const total = boutons.length;
  const courts = boutons.every((b) => String(b.text || '').length <= 14);
  const enLigne = total === 2 && courts;
  const ordre = enLigne ? [...annuler, ...autres] : [...autres, ...annuler];
  return {
    enLigne,
    boutons: ordre.map((b) => ({
      bouton: b,
      role: b.style === 'destructive' ? 'danger' : b.style === 'cancel' ? 'annuler' : b === prefere ? 'plein' : 'doux',
    })),
  };
}

export function HoteAlerte() {
  const id = useRef(null);
  if (id.current === null) id.current = prochainId++;
  const [, maj] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    const moi = id.current;
    hotes = [...hotes, moi];
    abonnes.add(maj);
    prevenir();
    return () => {
      hotes = hotes.filter((h) => h !== moi);
      abonnes.delete(maj);
      prevenir();
    };
  }, []);
  const dessus = hotes[hotes.length - 1] === id.current;
  const alerte = dessus ? file[0] : null;
  if (!alerte) return null;
  return <BoiteAlerte key={alerte.id} alerte={alerte} />;
}

function BoiteAlerte({ alerte }) {
  const { width } = useWindowDimensions();
  const apparition = useRef(new Animated.Value(0)).current;
  const fermee = useRef(false);

  useEffect(() => {
    Animated.timing(apparition, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [apparition]);

  const fermer = (apres) => {
    if (fermee.current) return;
    fermee.current = true;
    Animated.timing(apparition, { toValue: 0, duration: 130, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      retirer(alerte.id);
      if (typeof apres === 'function') {
        try {
          apres();
        } catch {
          /* rien */
        }
      }
    });
  };

  const annuler = alerte.boutons.find((b) => b.style === 'cancel');
  const horsCarte = () => {
    if (alerte.options.cancelable) fermer(alerte.options.onDismiss);
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (annuler) fermer(annuler.onPress);
      else if (alerte.options.cancelable) fermer(alerte.options.onDismiss);
      return true;
    });
    return () => sub.remove();
  });

  const { enLigne, boutons } = disposerBoutons(alerte.boutons);
  const largeur = Math.min(width - 48, 340);
  const echelle = apparition.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable style={StyleSheet.absoluteFill} onPress={horsCarte} accessible={false} />
      <View style={s.centre} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[
            s.carte,
            {
              width: largeur,
              backgroundColor: SOMBRE ? '#1F2124' : '#FFFFFF',
              borderColor: SOMBRE ? '#2E3135' : 'rgba(20,22,10,0.06)',
              shadowOpacity: SOMBRE ? 0.5 : 0.16,
              opacity: apparition,
              transform: [{ scale: echelle }],
            },
          ]}
        >
          {alerte.titre ? <Text style={[s.titre, { color: MARCHE.ink }]}>{alerte.titre}</Text> : null}
          {alerte.message ? (
            <Text style={[s.message, { color: MARCHE.muted }, !alerte.titre && s.messageSeul]}>{alerte.message}</Text>
          ) : null}
          <View style={[s.boutons, enLigne ? s.boutonsLigne : s.boutonsColonne]}>
            {boutons.map(({ bouton, role }, i) => {
              const fond = role === 'plein' ? MARCHE.accent : role === 'danger' ? MARCHE.danger : SOMBRE ? '#2A2D31' : '#F1F3EC';
              const couleur = role === 'plein' ? '#14160A' : role === 'danger' ? '#FFFFFF' : MARCHE.ink;
              return (
                <Pressable
                  key={`${i}-${bouton.text}`}
                  accessibilityRole="button"
                  onPress={() => fermer(bouton.onPress)}
                  style={({ pressed }) => [s.bouton, enLigne && s.boutonLigne, { backgroundColor: fond, opacity: pressed ? 0.75 : 1 }]}
                >
                  <Text style={[s.boutonTxt, { color: couleur }, role === 'annuler' && s.boutonTxtAnnuler]} numberOfLines={2}>
                    {bouton.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  centre: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  carte: {
    borderRadius: 28,
    borderWidth: 1,
    paddingTop: 26,
    paddingHorizontal: 20,
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowRadius: 36,
    elevation: 24,
  },
  titre: { fontSize: 19, lineHeight: 24, fontWeight: '700', textAlign: 'center', letterSpacing: -0.2, paddingHorizontal: 4 },
  message: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8, paddingHorizontal: 4 },
  messageSeul: { marginTop: 0, fontSize: 16, lineHeight: 22 },
  boutons: { marginTop: 22, gap: 10 },
  boutonsLigne: { flexDirection: 'row' },
  boutonsColonne: { flexDirection: 'column' },
  bouton: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  boutonLigne: { flex: 1 },
  boutonTxt: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  boutonTxtAnnuler: { fontWeight: '600' },
});

let pose = false;

// Remplace Alert.alert et ajoute un hôte d'alerte dans chaque Modal. Appelé une fois dans index.js.
export function poserAlertesMaison() {
  if (pose) return;
  pose = true;
  try {
    const moduleAlerte = require('react-native/Libraries/Alert/Alert');
    const Alert = moduleAlerte.default || moduleAlerte;
    if (Alert && typeof Alert.alert === 'function') {
      Alert.alertSysteme = Alert.alert;
      Alert.alert = alerteMaison;
    }
  } catch {
    /* boîte du système : rien ne casse */
  }
  try {
    // `import { Modal } from 'react-native'` relit ce module à chaque accès : remplacer son export suffit.
    const moduleModal = require('react-native/Libraries/Modal/Modal');
    const Origine = moduleModal.default;
    if (Origine) {
      const Modal = React.forwardRef(function Modal(props, ref) {
        return React.createElement(Origine, { ...props, ref }, props.children, React.createElement(HoteAlerte));
      });
      Modal.displayName = 'Modal';
      moduleModal.default = Modal;
    }
  } catch {
    /* Modal d'origine */
  }
}
