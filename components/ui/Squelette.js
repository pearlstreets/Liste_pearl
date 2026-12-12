// Squelettes de chargement : la forme des vraies cartes, en gris doux qui
// pulse, à la place d'un rond d'attente. Boutiques et Comparer : copies
// exactes des vraies cartes (mêmes boîtes, tailles, rayons et marges).
import React from 'react';
import { View, Animated, Platform } from 'react-native';
import { MARCHE, TAILLES, RAYON } from './marche';
import { creerStyles, selonMode } from './apparence';

export function usePulsation() {
  const valeur = React.useRef(new Animated.Value(0.55)).current;
  React.useEffect(() => {
    const natif = Platform.OS !== 'web';
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(valeur, { toValue: 1, duration: 650, useNativeDriver: natif }),
        Animated.timing(valeur, { toValue: 0.55, duration: 650, useNativeDriver: natif }),
      ])
    );
    boucle.start();
    return () => boucle.stop();
  }, [valeur]);
  return valeur;
}

const Bloc = ({ style }) => <View style={[s.bloc, style]} />;

/** Bloc gris générique (largeur, hauteur, rayon au choix) : à poser dans un <Squelette>. */
export const BlocSquelette = Bloc;

/** Conteneur pulsant et annoncé « chargement » : enveloppe quelques blocs pour un état de chargement léger. */
export function Squelette({ children, style }) {
  const opacite = usePulsation();
  return (
    <Animated.View style={[{ opacity: opacite }, style]} accessibilityRole="progressbar" accessibilityState={{ busy: true }}>
      {children}
    </Animated.View>
  );
}

/** Lignes de texte grises (dernière plus courte), pour un bloc de texte ou une liste simple en chargement. */
export function SqueletteLignes({ nombre = 3, hauteur = 14, style }) {
  return (
    <Squelette style={style}>
      {Array.from({ length: nombre }).map((_, i) => (
        <Bloc key={i} style={{ height: hauteur, width: i === nombre - 1 && nombre > 1 ? '60%' : '100%', marginTop: i ? 12 : 0 }} />
      ))}
    </Squelette>
  );
}

/**
 * Ligne de texte : boîte de la hauteur de ligne réelle, bloc gris de la
 * hauteur de la police centré dedans (le texte occupe la même place).
 */
const Texte = ({ ligne, police, largeur, style }) => (
  <View style={[{ height: ligne, justifyContent: 'center' }, style]}>
    <Bloc style={{ height: police, width: largeur }} />
  </View>
);

// Largeurs typiques des vrais textes (noms de boutique, pastille « N produits »).
const NOMS = ['42%', '78%', '56%', '68%', '50%', '72%'];
const PASTILLES = [86, 72, 86, 88, 80, 86];

/**
 * Liste des boutiques : copie de la carte de ShopsScreen (photo 64, nom 16,
 * adresse 13, pastille « N produits » et chevron, cœur rond 44 en haut à droite).
 */
export function SqueletteBoutiques({ nombre = 6 }) {
  const opacite = usePulsation();
  return (
    <Animated.View style={{ opacity: opacite, paddingHorizontal: TAILLES.marge, paddingTop: 4 }}
      accessibilityRole="progressbar" accessibilityState={{ busy: true }}>
      {Array.from({ length: nombre }).map((_, i) => (
        <View key={i} style={s.carteBoutique}>
          <Bloc style={s.photo} />
          <View style={{ flex: 1 }}>
            <Texte ligne={19} police={16} largeur={NOMS[i % NOMS.length]} />
            <Texte ligne={15.5} police={13} largeur="94%" style={{ marginTop: 2 }} />
            <View style={s.rangeePastille}>
              <Bloc style={[s.pastille, { width: PASTILLES[i % PASTILLES.length] }]} />
              <View style={s.zoneChevron}>
                <Bloc style={s.chevron} />
              </View>
            </View>
          </View>
          <Bloc style={s.rond} />
        </View>
      ))}
    </Animated.View>
  );
}

/**
 * Comparer : copie de la carte boutique de ProductsScreen (case ronde 26,
 * vignette 44, nom, pastille du nombre de produits, cœur rond 44), puis une
 * ligne d'article choisi (fond doux, case, photo 44, nom, prix, compteur),
 * le bouton « Ajouter un produit » et les totaux.
 */
export function SqueletteComparer({ nombre = 3 }) {
  const opacite = usePulsation();
  return (
    <Animated.View style={{ opacity: opacite }} accessibilityRole="progressbar" accessibilityState={{ busy: true }}>
      {Array.from({ length: nombre }).map((_, i) => (
        <View key={i} style={s.carteComparer}>
          <View style={s.tete}>
            <View style={s.teteGauche}>
              <Bloc style={s.caseRonde} />
              <Bloc style={s.vignette} />
              <View style={{ flex: 1 }}>
                <Texte ligne={19} police={16} largeur={i % 2 ? '52%' : '70%'} />
                <Bloc style={s.puceMeta} />
              </View>
            </View>
            <Bloc style={s.rondComparer} />
          </View>
          <View style={s.ligneProduit}>
            <View style={s.choisi}>
              <Bloc style={s.caseRonde} />
              <Bloc style={s.photoChoisi} />
              <View style={s.corpsChoisi}>
                <Texte ligne={18} police={15} largeur={i % 2 ? '64%' : '82%'} />
                <View style={s.rangeePrix}>
                  <Bloc style={{ height: 15, width: 56 }} />
                  <Bloc style={s.coeurChoisi} />
                </View>
              </View>
              <Bloc style={s.compteur} />
            </View>
          </View>
          <Bloc style={s.ajouter} />
          <View style={s.totaux}>
            <View style={s.rangeeTotal}>
              <Texte ligne={15.5} police={13} largeur={112} />
              <Texte ligne={15.5} police={13} largeur={64} />
            </View>
            <View style={[s.rangeeTotal, { marginTop: 6 }]}>
              <Texte ligne={18} police={15} largeur={44} />
              <Texte ligne={18} police={15} largeur={64} />
            </View>
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const s = creerStyles(() => ({
  // Gris bien visible sur le fond clair (pas de blocs presque blancs).
  bloc: { backgroundColor: selonMode(MARCHE.border, MARCHE.subtle), borderRadius: 6 },
  // Mêmes mesures que shopStyles.card / cover / badgeRow / badge / favBtn de ShopsScreen.
  carteBoutique: { flexDirection: 'row', alignItems: 'center', backgroundColor: MARCHE.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: MARCHE.border },
  photo: { width: 64, height: 64, flexShrink: 0, borderRadius: 12, marginRight: 12 },
  rangeePastille: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  pastille: { height: 22, borderRadius: RAYON.pilule },
  zoneChevron: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  chevron: { width: 8, height: 14, borderRadius: 3 },
  rond: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2, marginLeft: 12, alignSelf: 'flex-start' },
  // Mêmes mesures que prodStyles.card / cardHead / shopIcon / metaChip / picked / stepper / addMoreBtn / totalsBox de ProductsScreen.
  carteComparer: { backgroundColor: MARCHE.card, borderRadius: RAYON.carte, padding: 16, marginHorizontal: TAILLES.marge, marginTop: 12, borderWidth: 1, borderColor: MARCHE.border },
  tete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  teteGauche: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  caseRonde: { width: 26, height: 26, flexShrink: 0, borderRadius: 13 },
  vignette: { width: 44, height: 44, flexShrink: 0, borderRadius: 12, marginLeft: 12, marginRight: 12 },
  puceMeta: { height: 22, width: 92, borderRadius: RAYON.pilule, marginTop: 6 },
  rondComparer: { flexShrink: 0, width: TAILLES.icone, height: TAILLES.icone, borderRadius: TAILLES.icone / 2 },
  ligneProduit: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: MARCHE.border },
  choisi: { flexDirection: 'row', alignItems: 'center', marginTop: 12, padding: 12, backgroundColor: MARCHE.subtle, borderRadius: 10 },
  photoChoisi: { width: 44, height: 44, flexShrink: 0, borderRadius: 12, marginLeft: 12 },
  corpsChoisi: { flex: 1, marginLeft: 12 },
  rangeePrix: { flexDirection: 'row', alignItems: 'center', height: 18, marginTop: 4 },
  coeurChoisi: { width: 18, height: 18, borderRadius: 9, marginLeft: 8 },
  compteur: { width: 94, height: 36, flexShrink: 0, borderRadius: RAYON.puce },
  ajouter: { height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, marginTop: 12 },
  totaux: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: MARCHE.border },
  rangeeTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
}));
