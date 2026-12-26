// Démarrage de l'app : l'écran Accueil en gris, affiché dès la première image
// (App.js, avant même le chargement du reste de l'app), puis pendant la lecture
// de la session, de la langue et de la devise (app/Racine.js). Mêmes blocs aux
// mêmes places que le vrai Accueil (titre, champ de recherche, cartes en
// chargement : SqueletteCartesAccueil, la même que l'Accueil pendant sa lecture)
// et la barre des 6 onglets à la même hauteur que la vraie (MainNavigator :
// 64 + zone sûre du bas, contour du haut 1 px), Accueil actif. Rien ne bouge à
// l'arrivée du vrai écran.
// Imports légers seulement (react-native, zones sûres, jetons de couleur) :
// ce fichier est chargé avant tout le reste de l'app.
import React from 'react';
import { View, Animated, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlocSquelette } from '../Squelette';
import { MARCHE, TAILLES, RAYON, ESPACE } from '../marche';
import { creerStyles, SOMBRE } from '../apparence';

// Pulsation commune à tous les squelettes de démarrage : le passage du
// squelette d'App.js à celui de Racine (même écran, autre instance) garde la
// même opacité, sans saut. Arrêtée une seconde après le dernier squelette retiré.
let pulsation = null;
let boucle = null;
let utilisateurs = 0;
let arret = null;

function usePulsationDemarrage() {
  if (!pulsation) pulsation = new Animated.Value(0.55);
  React.useEffect(() => {
    utilisateurs += 1;
    if (arret) {
      clearTimeout(arret);
      arret = null;
    }
    if (!boucle) {
      const natif = Platform.OS !== 'web';
      boucle = Animated.loop(
        Animated.sequence([
          Animated.timing(pulsation, { toValue: 1, duration: 650, useNativeDriver: natif, isInteraction: false }),
          Animated.timing(pulsation, { toValue: 0.55, duration: 650, useNativeDriver: natif, isInteraction: false }),
        ])
      );
      boucle.start();
    }
    return () => {
      utilisateurs -= 1;
      if (utilisateurs > 0) return;
      arret = setTimeout(() => {
        arret = null;
        if (utilisateurs === 0 && boucle) {
          boucle.stop();
          boucle = null;
        }
      }, 1000);
    };
  }, []);
  return pulsation;
}

const Pulse = ({ opacite, style, children }) => (
  <Animated.View style={[{ opacity: opacite }, style]}>{children}</Animated.View>
);

/**
 * Cartes de l'Accueil en chargement : copie de la carte « Reprendre ma liste »
 * (Carte de components/menus/ui : contour 1 px, rayon 20, marge intérieure 16,
 * titre 17, détail 13, chevron 18). À poser dans un conteneur pulsant.
 */
export function SqueletteCartesAccueil({ nombre = 2 }) {
  return Array.from({ length: nombre }).map((_, i) => (
    <View key={i} style={s.carte}>
      <View style={s.rangee}>
        <View style={s.flex}>
          <View style={s.ligneTitre}>
            <BlocSquelette style={[s.texteTitre, { width: i % 2 ? '46%' : '58%' }]} />
          </View>
          <View style={s.ligneDetail}>
            <BlocSquelette style={[s.texteDetail, { width: i % 2 ? '52%' : '40%' }]} />
          </View>
        </View>
        <BlocSquelette style={s.chevron} />
      </View>
    </View>
  ));
}

/** Accueil en chargement (corps seul, sous le titre et la recherche de l'écran) : cartes grises pulsantes. */
export function SqueletteCorpsAccueil() {
  const opacite = usePulsationDemarrage();
  return (
    <Pulse opacite={opacite}>
      <View accessibilityRole="progressbar" accessibilityState={{ busy: true }}>
        <SqueletteCartesAccueil />
      </View>
    </Pulse>
  );
}

// Accueil, Ma Liste, Acheter, Menus, Muscu, Profil.
const ONGLETS = [0, 1, 2, 3, 4, 5];

export default function SqueletteDemarrage() {
  const zones = useSafeAreaInsets();
  const opacite = usePulsationDemarrage();
  const insetBas = Math.max(zones.bottom, 8);
  return (
    <View style={s.ecran}>
      <View style={[s.page, { paddingTop: zones.top + ESPACE.m }]}>
        <Pulse opacite={opacite}>
          <View accessibilityRole="progressbar" accessibilityState={{ busy: true }}>
            <View style={s.titre}>
              <BlocSquelette style={s.texteGrand} />
            </View>
            <View style={s.recherche}>
              <BlocSquelette style={s.loupe} />
              <BlocSquelette style={s.texteRecherche} />
            </View>
            <SqueletteCartesAccueil />
          </View>
        </Pulse>
      </View>
      <View style={[s.barre, { height: 64 + insetBas, paddingBottom: insetBas }]}>
        <View style={s.rangeeOnglets}>
          {ONGLETS.map((i) => (
            <View key={i} style={s.onglet}>
              <View style={s.zoneIcone}>
                {i === 0 && !SOMBRE ? (
                  <View style={s.rondActif} />
                ) : (
                  <Pulse opacite={opacite}>
                    <BlocSquelette style={s.icone} />
                  </Pulse>
                )}
              </View>
              <Pulse opacite={opacite}>
                <BlocSquelette style={s.libelle} />
              </Pulse>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  ecran: { flex: 1, backgroundColor: MARCHE.bg },
  // Mêmes marges que le contenu de l'Accueil (paddingHorizontal 20, paddingTop 12).
  page: { flex: 1, paddingHorizontal: TAILLES.marge },
  // Titre « Bonjour » : TYPO.titreEcran (34 pt, ligne de 40), marge du bas 16.
  titre: { height: 40, justifyContent: 'center', marginBottom: ESPACE.l },
  texteGrand: { width: 150, height: 30, borderRadius: 10 },
  // Champ de recherche : hauteur 48, rayon 14, contour 1 px, marge du bas 24.
  recherche: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.champ,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.champ,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.border,
    marginBottom: ESPACE.xl,
  },
  loupe: { width: 18, height: 18, borderRadius: 9 },
  texteRecherche: { flex: 1, maxWidth: 240, height: 14, marginStart: ESPACE.s },
  carte: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    padding: ESPACE.l,
    marginBottom: ESPACE.m,
  },
  rangee: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  flex: { flex: 1 },
  ligneTitre: { height: 21, justifyContent: 'center' },
  texteTitre: { height: 15 },
  ligneDetail: { height: 18, justifyContent: 'center', marginStart: ESPACE.xs },
  texteDetail: { height: 12 },
  chevron: { width: 10, height: 16, borderRadius: 3, marginHorizontal: 4 },
  barre: { paddingTop: 6, backgroundColor: MARCHE.ongletsFond, borderTopColor: MARCHE.ongletsContour, borderTopWidth: 1 },
  rangeeOnglets: { flex: 1, flexDirection: 'row' },
  onglet: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Mêmes mesures que tabBarIconStyle (32) et TabLabel (10 pt, marge 4).
  zoneIcone: { height: 32, alignItems: 'center', justifyContent: 'center' },
  icone: { width: 24, height: 24, borderRadius: 12 },
  // Onglet actif en clair : rond vert fluo de 32 (MainNavigator).
  rondActif: { width: 32, height: 32, borderRadius: 16, backgroundColor: MARCHE.accent },
  libelle: { width: 40, height: 10, borderRadius: 5, marginTop: 6 },
}));
