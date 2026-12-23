// Onglet Menus en gris pendant la lecture des menus, copie bloc pour bloc de l'écran qui va s'ouvrir,
// pour que son arrivée ne fasse rien bouger :
// - variante « accueil » (par défaut) : accueil de « Ma semaine » (components/menus/Accueil.js) :
//   titre, question, carte compteur + bouton, texte des rayons (2 lignes), carte budget, sélections ;
// - variante « diapos » : diapos d'accueil d'un nouvel utilisateur (components/menus/Onboarding.js) :
//   photo pleine largeur, titre sur 2 lignes, trait, texte, points, bouton principal, bouton secondaire.
// `label` (facultatif, accueil seulement) s'affiche discrètement à la place du texte des rayons.
import React, { useState } from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { Squelette, BlocSquelette } from '../Squelette';
import { MARCHE, TAILLES, RAYON } from '../marche';
import { creerStyles } from '../apparence';
import { hauteurPhotoDiapo } from '../../menus/hauteurPhotoDiapo';
import useTailleZone from '../useTailleZone';

const DIAPOS = [0, 1, 2, 3];

function Diapos() {
  const { width, height, onLayout } = useTailleZone();
  const { fontScale } = useWindowDimensions();
  const [zoneH, setZoneH] = useState(0);
  // Même hauteur de photo que la vraie diapo.
  const photoH = hauteurPhotoDiapo({ width, height, fontScale, zoneH });
  return (
    <View style={s.diapos} onLayout={onLayout}>
      <View style={s.zoneDiapo} onLayout={(e) => setZoneH(e.nativeEvent.layout.height)}>
        <Squelette>
          <BlocSquelette style={{ height: photoH, borderRadius: 0 }} />
          <View style={s.diapoTexte}>
            {/* Titre (26 / 32, centré, 2 lignes) */}
            <View style={s.ligneTitreDiapo}>
              <BlocSquelette style={{ height: 26, width: '90%', borderRadius: 8 }} />
            </View>
            <View style={s.ligneTitreDiapo}>
              <BlocSquelette style={{ height: 26, width: '22%', borderRadius: 8 }} />
            </View>
            <BlocSquelette style={s.trait} />
            {/* Texte (16 / 23, centré) */}
            <View style={[s.ligneTexteDiapo, { marginTop: 12 }]}>
              <BlocSquelette style={{ height: 14, width: '92%' }} />
            </View>
            <View style={s.ligneTexteDiapo}>
              <BlocSquelette style={{ height: 14, width: '60%' }} />
            </View>
          </View>
        </Squelette>
      </View>
      <Squelette>
        <View style={s.points}>
          {DIAPOS.map((i) => (
            <BlocSquelette key={i} style={[s.point, i === 0 && s.pointActif]} />
          ))}
        </View>
        <View style={s.piedDiapos}>
          <BlocSquelette style={s.bouton} />
          <BlocSquelette style={[s.bouton, { marginTop: 12 }]} />
        </View>
      </Squelette>
    </View>
  );
}

function Selection() {
  return (
    <View style={s.selection}>
      <BlocSquelette style={s.photo} />
      <View style={s.selectionCorps}>
        {/* Surtitre (12, majuscules) */}
        <View style={s.ligneSurtitre}>
          <BlocSquelette style={{ height: 11, width: 82 }} />
        </View>
        {/* Nom du groupe (22) */}
        <View style={s.ligneSelection}>
          <BlocSquelette style={{ height: 20, width: 160 }} />
        </View>
        <BlocSquelette style={[s.petitBouton, { width: 152 }]} />
      </View>
    </View>
  );
}

export default function SqueletteAccueilMenus({ label, variante = 'accueil' }) {
  if (variante === 'diapos') return <Diapos />;
  return (
    <ScrollView
      contentContainerStyle={s.scroll}
      showsVerticalScrollIndicator={false}
      scrollEnabled={false}
    >
      <Squelette>
        {/* « Bonjour ! » (34 / 40) */}
        <View style={s.ligneTitre}>
          <BlocSquelette style={{ height: 30, width: '58%', borderRadius: 8 }} />
        </View>
        {/* Question (16 / 22) */}
        <View style={s.ligneQuestion}>
          <BlocSquelette style={{ height: 15, width: '83%' }} />
        </View>

        {/* Carte : compteur (34) puis bouton principal (52) */}
        <View style={s.carte}>
          <View style={s.compteur}>
            <BlocSquelette style={s.rondPas} />
            <View style={s.valeur}>
              <BlocSquelette style={{ width: 12, height: 16 }} />
            </View>
            <BlocSquelette style={s.rondPas} />
            <BlocSquelette style={{ height: 15, width: 80, marginLeft: 12 }} />
          </View>
          <BlocSquelette style={s.bouton} />
        </View>

        {/* Texte des rayons (14 / 20, centré, 2 lignes, padding 16) */}
        <View style={s.rayons}>
          {label ? (
            <View style={s.zoneLabel}>
              <Text style={s.label} numberOfLines={2}>
                {label}
              </Text>
            </View>
          ) : (
            <>
              <View style={s.ligneRayons}>
                <BlocSquelette style={{ height: 13, width: '94%' }} />
              </View>
              <View style={s.ligneRayons}>
                <BlocSquelette style={{ height: 13, width: '62%' }} />
              </View>
            </>
          )}
        </View>

        {/* Carte budget : rond 44, titre (15 / 20, une ligne), petit bouton 44 */}
        <View style={[s.carte, s.budget]}>
          <BlocSquelette style={s.rondBudget} />
          <View style={s.budgetTitre}>
            <BlocSquelette style={{ height: 14, width: '100%' }} />
          </View>
          <BlocSquelette style={[s.petitBouton, { width: 94 }]} />
        </View>

        {/* Sélections : photo 150, surtitre, nom (22), petit bouton */}
        <Selection />
        <Selection />
      </Squelette>
    </ScrollView>
  );
}

const s = creerStyles(() => ({
  // Accueil (mêmes mesures que components/menus/Accueil.js).
  scroll: { paddingHorizontal: TAILLES.marge, paddingTop: 16, paddingBottom: 24 },
  ligneTitre: { height: 40, justifyContent: 'center' },
  ligneQuestion: { height: 22, marginTop: 6, justifyContent: 'center' },
  carte: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginTop: 12,
  },
  compteur: { flexDirection: 'row', alignItems: 'center', height: 34, marginBottom: 16 },
  rondPas: { width: 34, height: 34, borderRadius: 17 },
  valeur: { minWidth: 44, marginHorizontal: 8, alignItems: 'center' },
  bouton: { height: TAILLES.bouton, borderRadius: RAYON.bouton },
  rayons: { paddingVertical: 16, paddingHorizontal: 4 },
  ligneRayons: { height: 20, alignItems: 'center', justifyContent: 'center' },
  zoneLabel: { height: 40, justifyContent: 'center' },
  label: { fontSize: 14, lineHeight: 20, color: MARCHE.muted, textAlign: 'center' },
  budget: { flexDirection: 'row', alignItems: 'center', marginTop: 0 },
  rondBudget: { width: 44, height: 44, borderRadius: 22, flexShrink: 0 },
  budgetTitre: { flex: 1, height: 20, marginHorizontal: 12, justifyContent: 'center' },
  petitBouton: { height: TAILLES.boutonPetit, borderRadius: RAYON.bouton, flexShrink: 0 },
  selection: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: TAILLES.rayonCarte,
    overflow: 'hidden',
    marginTop: 12,
  },
  photo: { height: 150, borderRadius: 0 },
  selectionCorps: { padding: 16 },
  ligneSurtitre: { height: 15, justifyContent: 'center' },
  ligneSelection: { height: 27, marginTop: 4, marginBottom: 12, justifyContent: 'center' },
  // Diapos (mêmes mesures que components/menus/Onboarding.js).
  diapos: { flex: 1, backgroundColor: MARCHE.bg },
  zoneDiapo: { flex: 1, overflow: 'hidden' },
  diapoTexte: { paddingHorizontal: TAILLES.marge + 4, paddingTop: 24, alignItems: 'center' },
  ligneTitreDiapo: {
    height: 32,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trait: { width: 36, height: 3, borderRadius: 2, marginTop: 12 },
  ligneTexteDiapo: {
    height: 23,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  points: { flexDirection: 'row', justifyContent: 'center', paddingVertical: 12 },
  point: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 4 },
  pointActif: { width: 26 },
  piedDiapos: { paddingHorizontal: TAILLES.marge, paddingBottom: 16 },
}));
