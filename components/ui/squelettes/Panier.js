// Squelettes de l'onglet Panier : copie en gris du panier rempli (carte
// boutique, ligne d'article, « Ajouter un produit », sous-total, bouton
// « Ajouter des produits », carte du total avec « Finaliser ») et des cartes
// de « Mes commandes », aux mêmes boîtes et mesures que les vrais écrans
// (cartStyles, parcours/styles, profStyles), pour que rien ne bouge à l'arrivée.
import React from 'react';
import { View } from 'react-native';
import { Squelette, BlocSquelette as Bloc } from '../Squelette';
import { MARCHE, TAILLES, RAYON } from '../marche';
import { creerStyles } from '../apparence';

// Ligne de texte : boîte de la hauteur de ligne réelle, bloc de la taille de police.
const Ligne = ({ police, largeur, haut = Math.round(police * 1.2), style }) => (
  <View style={[{ height: haut, justifyContent: 'center' }, style]}>
    <Bloc style={{ height: police, width: largeur }} />
  </View>
);

/** Panier : sous le titre et le segment réels, comme la FlatList du panier rempli. */
export function SquelettePanier({ nombre = 1, articles = 1 }) {
  return (
    <Squelette style={{ flex: 1 }}>
      <View style={{ paddingTop: 4 }}>
        {Array.from({ length: nombre }).map((_, i) => (
          <View key={i} style={s.carte}>
            {/* En-tête boutique : case, pastille, nom, « n articles • prix ». */}
            <View style={s.tete}>
              <Bloc style={s.case} />
              <Bloc style={s.pastille} />
              <View style={{ flex: 1 }}>
                <Ligne police={15} largeur="60%" />
                <Ligne police={13} largeur="50%" style={{ marginTop: 2 }} />
              </View>
            </View>
            {/* Articles : case, photo 60, nom sur deux lignes, marque, format, quantité + Changer, prix + corbeille. */}
            {Array.from({ length: articles }).map((__, j) => (
              <View key={j} style={[s.ligne, j < articles - 1 && s.separateur]}>
                <Bloc style={[s.case, { marginTop: 16 }]} />
                <Bloc style={s.photo} />
                <View style={s.corps}>
                  <Ligne police={15} haut={20} largeur="90%" />
                  <Ligne police={15} haut={20} largeur="60%" />
                  <Ligne police={12.5} haut={15} largeur="80%" style={{ marginTop: 2 }} />
                  <Ligne police={12.5} haut={15} largeur="90%" style={{ marginTop: 1 }} />
                  <View style={s.bas}>
                    <Bloc style={s.quantite} />
                    <Bloc style={s.changer} />
                  </View>
                </View>
                <View style={s.cote}>
                  <Ligne police={15} largeur={68} />
                  <Bloc style={s.corbeille} />
                </View>
              </View>
            ))}
            <Bloc style={s.ajouterUn} />
            <View style={s.sousTotal}>
              <Ligne police={13} largeur={50} />
              <Ligne police={15} largeur={64} />
            </View>
          </View>
        ))}
        {/* « Ajouter des produits » (ListeMagique : marge 20, marginTop 8 + 4). */}
        <View style={{ paddingHorizontal: TAILLES.marge, marginTop: 8 }}>
          <Bloc style={s.ajouterDes} />
        </View>
      </View>
      {/* Carte du total en bas (cartStyles.bottomWrap) : articles cochés d'office. */}
      <View style={s.total}>
        <View style={s.rangee}>
          <Ligne police={13} largeur={91} />
          <Ligne police={13} largeur={8} />
        </View>
        <View style={[s.rangee, { marginTop: 6 }]}>
          <Ligne police={16} haut={24} largeur={149} />
          <Ligne police={20} haut={24} largeur={83} />
        </View>
        <Bloc style={s.finaliser} />
      </View>
    </Squelette>
  );
}

/** Mes commandes : cartes de commande (pastille, numéro, statut, boutiques, date, mode, total, chevron). */
export function SqueletteCommandes({ nombre = 4 }) {
  return (
    <Squelette style={{ paddingHorizontal: TAILLES.marge, paddingTop: 12 }}>
      {Array.from({ length: nombre }).map((_, i) => (
        <View key={i} style={s.commande}>
          <Bloc style={s.pastilleCommande} />
          <View style={s.corpsCommande}>
            <Ligne police={15} largeur="58%" />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
              <Bloc style={{ width: 8, height: 8, borderRadius: 4, marginRight: 6 }} />
              <Ligne police={13} largeur={80} />
            </View>
            <Ligne police={13} largeur="70%" style={{ marginTop: 3 }} />
            <Ligne police={12} largeur="50%" style={{ marginTop: 2 }} />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Bloc style={s.mode} />
            <Ligne police={15} largeur={60} />
            <Bloc style={s.chevron} />
          </View>
        </View>
      ))}
    </Squelette>
  );
}

const s = creerStyles(() => ({
  // cartStyles.card / shopHead / shopIcon / check.
  carte: { backgroundColor: MARCHE.card, borderRadius: TAILLES.rayonCarte, padding: 16, marginHorizontal: TAILLES.marge, marginTop: 12, borderWidth: 1.5, borderColor: MARCHE.border },
  tete: { flexDirection: 'row', alignItems: 'center', paddingBottom: 12, marginBottom: 2, borderBottomWidth: 1, borderBottomColor: MARCHE.border },
  case: { width: 24, height: 24, borderRadius: 12 },
  pastille: { width: 38, height: 38, borderRadius: 16, marginLeft: 12, marginRight: 12 },
  // parcours/styles : ligne, ligneCorps, ligneBas, stepper, changer, ligneCote, corbeille.
  ligne: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12 },
  separateur: { borderBottomWidth: 1, borderBottomColor: MARCHE.border },
  photo: { width: 60, height: 60, borderRadius: 12, marginLeft: 12 },
  corps: { flex: 1, marginLeft: 12 },
  bas: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  quantite: { width: 92, height: 36, borderRadius: RAYON.puce },
  changer: { width: 84, height: 36, borderRadius: RAYON.puce, marginLeft: 12 },
  cote: { alignItems: 'flex-end', marginLeft: 8 },
  corbeille: { width: 30, height: 30, borderRadius: 15, marginTop: 8 },
  // cartStyles.addMoreBtn / subtotalRow.
  ajouterUn: { marginTop: 12, height: TAILLES.boutonPetit, borderRadius: RAYON.bouton },
  sousTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: MARCHE.border },
  // parcours/styles.btnBlanc (marginTop 4).
  ajouterDes: { marginTop: 4, height: TAILLES.bouton, borderRadius: RAYON.bouton },
  // cartStyles.bottomWrap / bottomRow / cta.
  total: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: MARCHE.card, paddingHorizontal: TAILLES.marge, paddingVertical: 16, borderRadius: RAYON.carte, borderWidth: 1, borderColor: MARCHE.border },
  rangee: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  finaliser: { marginTop: 12, height: TAILLES.bouton, borderRadius: RAYON.bouton },
  // profStyles.orderCard / orderIcon / orderBody / modePill.
  commande: { flexDirection: 'row', alignItems: 'center', backgroundColor: MARCHE.card, borderRadius: RAYON.carte, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: MARCHE.border },
  pastilleCommande: { width: 44, height: 44, borderRadius: 16 },
  corpsCommande: { flex: 1, marginLeft: 12, marginRight: 8 },
  mode: { width: 70, height: 21, borderRadius: 8, marginBottom: 4 },
  chevron: { width: 16, height: 16, borderRadius: 4, marginTop: 4 },
}));
