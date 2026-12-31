// « Le mouvement en 3 images » (choix du 31/12) : trois cartes sous la vidéo, image, verbe, consigne courte. La carte
// éclairée suit la vidéo à l'image près : la mise en place avant le départ, puis l'aller et le retour. Dessous, une
// seule ligne : l'erreur à éviter. Toucher ouvre le détail de l'exercice.
import React, { memo, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A, MARCHE } from './kit';
import { ESPACE } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';
import { ImageGeste } from './AnimLoop';
import { etapeDe } from '../../../lib/menus/muscuGeste';

/** Étape en cours, redessinée seulement quand elle change. */
export function useEtape(horloge, enCours, bout) {
  const [e, setE] = useState(() => etapeDe(enCours, horloge.lire(), bout));
  useEffect(() => {
    const voir = (p) => setE(etapeDe(enCours, p, bout));
    voir(horloge.lire());
    return horloge.suivre(voir);
  }, [horloge, enCours, bout]);
  return e;
}

export default memo(function EtapesGeste({ etapes, erreur, anim, horloge, enCours, bout = 0.5, large = 1, tenue, petit, mini, onPress }) {
  const cur = useEtape(horloge, enCours, bout);
  // Dernière image : retour au départ ; posture tenue : la fin de la boucle.
  const phases = [0, bout, tenue ? (1 + bout) / 2 : 0];
  return (
    <View>
      <TouchableOpacity activeOpacity={0.85} onPress={onPress} accessibilityRole="button" style={s.rangee}>
        {etapes.map((e, i) => (
          <View key={i} style={[s.carte, i === cur && s.carteCur]}>
            {anim ? (
              <ImageGeste anim={anim} phase={phases[i]} large={large} style={mini ? s.imageMini : petit ? s.imagePetite : s.image} />
            ) : null}
            <View style={[s.num, i === cur && s.numCur]}>
              <Text style={[s.numTxt, i === cur && s.numTxtCur]} maxFontSizeMultiplier={1}>
                {i + 1}
              </Text>
            </View>
            <Text style={s.titre} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.15}>
              {e.titre}
            </Text>
            <Text style={s.texte} numberOfLines={3} maxFontSizeMultiplier={1.15}>
              {e.texte}
            </Text>
          </View>
        ))}
      </TouchableOpacity>
      {erreur ? (
        <View style={s.erreur}>
          <Ionicons name="warning" size={18} color={selonMode('#C43D2B', '#FF8A78')} />
          <Text style={s.erreurTxt} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            {erreur}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  rangee: { flexDirection: 'row', gap: 8 },
  carte: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: A.line,
    backgroundColor: MARCHE.card,
    overflow: 'hidden',
    paddingBottom: ESPACE.s,
    // Même place prise par les deux bordures : rien ne bouge quand la carte s'éclaire.
    margin: 1.5,
  },
  carteCur: { borderWidth: 2.5, borderColor: '#B9DB2E', margin: 0 },
  image: { width: '100%', height: 84 },
  imagePetite: { width: '100%', height: 58 },
  imageMini: { width: '100%', height: 46 },
  num: {
    position: 'absolute',
    top: 6,
    start: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: A.line,
  },
  numCur: { backgroundColor: '#D9F55C', borderColor: '#D9F55C' },
  numTxt: { fontSize: 12.5, lineHeight: 16, fontWeight: '800', color: A.ink },
  numTxtCur: { color: '#14210F' },
  titre: { marginTop: 4, paddingHorizontal: 4, fontSize: 15, lineHeight: 19, fontWeight: '800', color: A.ink, textAlign: 'center' },
  texte: { marginTop: 2, paddingHorizontal: 5, fontSize: 12.5, lineHeight: 16, fontWeight: '600', color: A.muted, textAlign: 'center' },
  erreur: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s, marginTop: ESPACE.s },
  erreurTxt: { flex: 1, fontSize: 14.5, lineHeight: 19, fontWeight: '700', color: A.ink },
}));
