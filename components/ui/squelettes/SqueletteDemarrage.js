// Démarrage de l'app (lecture de la session, de la langue et de la devise) :
// l'écran Ma Liste en gris, avec les mêmes blocs aux mêmes tailles et places
// que le vrai (titre, Partager, Scan, sélecteur, champ, boutons, articles, carte
// du bas), et la barre d'onglets à la même hauteur que la vraie (MainNavigator :
// 64 + zone sûre du bas, contour du haut 1 px). Rien ne bouge à l'arrivée.
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Squelette, BlocSquelette } from '../Squelette';
import { MARCHE, TAILLES, RAYON } from '../marche';
import SqueletteListe from './SqueletteListe';
import { creerStyles } from '../apparence';

// Ma Liste, Panier, Acheter, Menus, Profil.
const ONGLETS = [0, 1, 2, 3, 4];

export default function SqueletteDemarrage() {
  const zones = useSafeAreaInsets();
  const insetBas = Math.max(zones.bottom, 8);
  return (
    <View style={s.ecran}>
      <View style={[s.page, { paddingTop: zones.top + 10 }]}>
        <Squelette>
          <View style={s.entete}>
            <View>
              <BlocSquelette style={s.titre} />
              <BlocSquelette style={s.sousTitre} />
            </View>
            <View style={s.boutonsHaut}>
              <BlocSquelette style={[s.bouton, { width: 109 }]} />
              <BlocSquelette style={[s.bouton, { width: 85, marginLeft: 8 }]} />
            </View>
          </View>
          <BlocSquelette style={[s.bouton, s.selecteur]} />
          <View style={s.rangeeChamp}>
            <BlocSquelette style={s.champ} />
            <BlocSquelette style={s.plus} />
          </View>
          <View style={s.rangeeActions}>
            <BlocSquelette style={[s.bouton, { flex: 171 }]} />
            <BlocSquelette style={[s.bouton, { flex: 111, marginLeft: 8 }]} />
            <BlocSquelette style={[s.bouton, { width: 54, marginLeft: 16 }]} />
          </View>
        </Squelette>
        <SqueletteListe nombre={1} />
        <View style={{ flex: 1 }} />
        <Squelette style={s.carteBas}>
          <View style={s.ligneMasquer}>
            <BlocSquelette style={s.interrupteur} />
            <BlocSquelette style={s.texteMasquer} />
          </View>
          <BlocSquelette style={s.boutonPrincipal} />
        </Squelette>
      </View>
      <View style={[s.barre, { height: 64 + insetBas, paddingBottom: insetBas }]}>
        <Squelette style={s.rangee}>
          {ONGLETS.map((i) => (
            <View key={i} style={s.onglet}>
              <View style={s.zoneIcone}>
                <BlocSquelette style={s.icone} />
              </View>
              <BlocSquelette style={s.libelle} />
            </View>
          ))}
        </Squelette>
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  ecran: { flex: 1, backgroundColor: MARCHE.bg },
  page: { flex: 1 },
  // Mesures relevées sur l'écran Ma Liste réel.
  entete: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: TAILLES.marge },
  titre: { width: 134, height: 36, borderRadius: 10, marginTop: 2 },
  sousTitre: { width: 128, height: 14, marginTop: 10 },
  boutonsHaut: { flexDirection: 'row', marginTop: 4 },
  bouton: { height: 44, borderRadius: RAYON.bouton },
  selecteur: { width: 131, marginLeft: TAILLES.marge, marginTop: 16 },
  rangeeChamp: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TAILLES.marge, marginTop: 18 },
  champ: { flex: 1, height: 48, borderRadius: RAYON.champ },
  plus: { width: 48, height: 48, borderRadius: 24, marginLeft: 16 },
  rangeeActions: { flexDirection: 'row', paddingHorizontal: TAILLES.marge, marginTop: 13 },
  carteBas: { backgroundColor: MARCHE.card, borderRadius: RAYON.carte, borderWidth: 1, borderColor: MARCHE.border, marginHorizontal: TAILLES.marge, marginBottom: 14, padding: 16 },
  ligneMasquer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  interrupteur: { width: 44, height: 26, borderRadius: 13 },
  texteMasquer: { width: 176, height: 14, marginLeft: 14 },
  boutonPrincipal: { height: 52, borderRadius: RAYON.bouton },
  barre: { paddingTop: 6, backgroundColor: MARCHE.ongletsFond, borderTopColor: MARCHE.ongletsContour, borderTopWidth: 1 },
  rangee: { flex: 1, flexDirection: 'row' },
  onglet: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Mêmes mesures que tabBarIconStyle (32) et TabLabel (10 pt, marge 4).
  zoneIcone: { height: 32, alignItems: 'center', justifyContent: 'center' },
  icone: { width: 24, height: 24, borderRadius: 12 },
  libelle: { width: 40, height: 10, borderRadius: 5, marginTop: 6 },
}));
