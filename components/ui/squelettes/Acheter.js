// Squelettes de l'onglet Acheter (Rayons, barre de recherche des Boutiques) :
// copie en gris des vrais éléments, mêmes boîtes, mêmes tailles, mêmes places
// (mesures prises dans RayonsScreen et ShopsScreen), pour que le passage
// squelette → contenu ne fasse rien bouger. Jetons MARCHE seulement.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { MARCHE, RAYON, TAILLES } from '../marche';
import { Squelette, BlocSquelette } from '../Squelette';
import { creerStyles } from '../apparence';

/**
 * Ligne de texte : boîte de la hauteur de ligne réelle, bloc gris de la
 * hauteur de la police centré dedans (le texte occupe la même place).
 */
const Texte = ({ ligne, police, largeur, style }) => (
  <View style={[{ height: ligne, justifyContent: 'center' }, style]}>
    <BlocSquelette style={{ height: police, width: largeur }} />
  </View>
);

/**
 * Rayons : lignes produit de RayonsScreen (photo 72, nom 16/20, boutique 12,5,
 * prix 15,5 ; cœur 34 et bouton + 38 à droite), séparées par un filet, dans la
 * marge d'écran de la vraie liste.
 */
export function SqueletteRayons({ nombre = 7 }) {
  return (
    <Squelette style={{ paddingHorizontal: TAILLES.marge }}>
      {Array.from({ length: nombre }).map((_, i) => (
        <View key={i} style={s.ligne}>
          <BlocSquelette style={s.photo} />
          <View style={s.corps}>
            <Texte ligne={20} police={16} largeur={i % 2 ? '86%' : '92%'} />
            {i % 3 !== 0 ? <Texte ligne={20} police={16} largeur={i % 2 ? '44%' : '58%'} /> : null}
            <Texte ligne={15} police={12.5} largeur={i % 2 ? '46%' : '58%'} style={{ marginTop: 2 }} />
            <Texte ligne={18.5} police={15.5} largeur={i % 2 ? 60 : 72} style={{ marginTop: 6 }} />
          </View>
          <View style={s.actions}>
            <View style={s.coeur}>
              <BlocSquelette style={s.icCoeur} />
            </View>
            <BlocSquelette style={s.plus} />
          </View>
        </View>
      ))}
    </Squelette>
  );
}

/** Boutiques : barre de recherche (même carte, même hauteur, loupe 18, texte d'exemple 16), affichée pendant le chargement. */
export function SqueletteRechercheBoutiques() {
  return (
    <Squelette style={s.recherche}>
      <BlocSquelette style={s.loupe} />
      <Texte ligne={19} police={16} largeur="68%" style={s.exemple} />
    </Squelette>
  );
}

const s = creerStyles(() => ({
  // Mêmes mesures que st.ligne / st.corps / st.actions de RayonsScreen.
  ligne: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: MARCHE.border,
  },
  photo: { width: 72, height: 72, flexShrink: 0, borderRadius: 12 },
  corps: { flex: 1, marginLeft: 12 },
  actions: { alignItems: 'center', justifyContent: 'space-between', marginLeft: 8, alignSelf: 'stretch' },
  coeur: { width: 34, height: 34, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  icCoeur: { width: 19, height: 19, borderRadius: 9.5 },
  plus: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, marginTop: 6 },
  // Même carte que shopStyles.searchWrap de ShopsScreen.
  recherche: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.champ,
    paddingHorizontal: 16,
    height: TAILLES.champ,
    marginHorizontal: TAILLES.marge,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: MARCHE.border,
  },
  loupe: { width: 18, height: 18, borderRadius: 9 },
  exemple: { flex: 1, marginLeft: 8 },
}));
