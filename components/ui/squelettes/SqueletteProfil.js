// Squelette de la carte d'en-tête du Profil (avatar, nom, pseudo, bouton
// « Modifier profil ») tant que le profil n'est lu ni dans le cache ni sur le
// serveur. Seule cette carte attend : le titre et les sections du dessous sont
// déjà les vrais. Le conteneur reçoit le style réel de la carte
// (profStyles.profileCard : fond, contour, rayon, marges, padding 16), et les
// blocs reprennent les boîtes réelles : avatar 72 (marge 12), ligne du nom 19 pt
// (hauteur de ligne 23), pseudo 13 pt (ligne 16, marge 2), bouton 44 de haut
// (rayon bouton, marge 12, largeur de « Modifier profil » avec l'icône).
// Rien ne bouge à l'arrivée.
import React from 'react';
import { View } from 'react-native';
import { Squelette, BlocSquelette } from '../Squelette';
import { TAILLES, RAYON } from '../marche';
import { creerStyles } from '../apparence';

export default function SqueletteProfil({ style }) {
  return (
    <View style={style}>
      <Squelette style={s.colonne}>
        <BlocSquelette style={s.avatar} />
        <View style={s.ligneNom}>
          <BlocSquelette style={s.nom} />
        </View>
        <View style={s.lignePseudo}>
          <BlocSquelette style={s.pseudo} />
        </View>
        <BlocSquelette style={s.bouton} />
      </Squelette>
    </View>
  );
}

const s = creerStyles(() => ({
  colonne: { alignItems: 'center', alignSelf: 'stretch' },
  // profStyles.avatarWrap / avatar : 72 × 72, rond, marge du bas 12.
  avatar: { width: 72, height: 72, borderRadius: 36, marginBottom: 12 },
  // profStyles.profileName : 19 pt gras, ligne de 23.
  ligneNom: { height: 23, justifyContent: 'center' },
  nom: { height: 19, width: 140 },
  // profStyles.profileHandle : 13 pt, ligne de 16, marge du haut 2.
  lignePseudo: { height: 16, marginTop: 2, justifyContent: 'center' },
  pseudo: { height: 13, width: 84 },
  // profStyles.editBtn : 16 + icône 16 + 8 + texte 14 pt + 16, 44 de haut.
  bouton: { height: TAILLES.boutonPetit, width: 160, borderRadius: RAYON.bouton, marginTop: 12 },
}));
