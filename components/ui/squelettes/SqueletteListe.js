// Ma Liste : lignes d'articles en gris pendant la lecture de la liste active
// (case ronde 26, nom, sélecteur de quantité, pastille d'unité), même gabarit
// que lstyles.card pour que l'arrivée des vrais articles ne fasse rien bouger.
import React from 'react';
import { View } from 'react-native';
import { Squelette, BlocSquelette } from '../Squelette';
import { MARCHE, TAILLES, RAYON } from '../marche';
import { creerStyles } from '../apparence';

const LARGEURS = ['58%', '44%', '66%', '50%', '38%', '62%'];

export default function SqueletteListe({ nombre = 6 }) {
  return (
    <Squelette>
      {Array.from({ length: nombre }).map((_, i) => (
        <View key={i} style={s.carte}>
          <BlocSquelette style={s.caseRonde} />
          <View style={s.nom}>
            <BlocSquelette style={{ height: 14, width: LARGEURS[i % LARGEURS.length] }} />
          </View>
          <BlocSquelette style={s.quantite} />
          <BlocSquelette style={s.unite} />
          <BlocSquelette style={s.fait} />
        </View>
      ))}
    </Squelette>
  );
}

const s = creerStyles(() => ({
  // Mêmes mesures que lstyles.card / check / stepper / unitChip.
  carte: { flexDirection: 'row', alignItems: 'center', backgroundColor: MARCHE.card, borderRadius: RAYON.carte, paddingVertical: 12, paddingHorizontal: 16, marginHorizontal: TAILLES.marge, marginTop: 12, borderWidth: 1, borderColor: MARCHE.border },
  caseRonde: { width: 26, height: 26, borderRadius: 13, flexShrink: 0 },
  nom: { flex: 1, marginLeft: 12, marginRight: 8 },
  quantite: { width: 98, height: 36, borderRadius: RAYON.puce, flexShrink: 0 },
  unite: { width: 36, height: 36, borderRadius: RAYON.puce, flexShrink: 0, marginLeft: 8 },
  fait: { width: 36, height: 36, borderRadius: 18, flexShrink: 0, marginLeft: 8 },
}));
