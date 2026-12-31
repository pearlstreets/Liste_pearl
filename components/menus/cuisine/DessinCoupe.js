// Aliment une fois coupé (rondelles, dés, lamelles…), dans une case de 78 x 68 comme sur la maquette : la photo
// en ligne si le manifeste la liste, sinon un dessin. Le dessin = 3 calques blancs superposés, teintés aux
// couleurs de l'aliment ; ils sont produits par scripts/gen-dessins-coupes.py.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Image } from 'react-native';
import ImageCache from '../../ui/ImageCache';
import { creerStyles } from '../../ui/apparence';
import { C } from './ui';
import { couleursDe } from '../../../lib/menus/coupes';
import { remoteCoupeSource } from '../../../lib/menus/photoManifest';
import { useManifestVersion } from '../../../services/photoManifest';

export const LARGEUR_COUPE = 78;
export const HAUTEUR_COUPE = 68;

/** Calques d'une forme, du dessous vers le dessus : côté, dessus, clair. */
const CALQUES = {
  rondelles: [
    require('../../../assets/menus/coupes/rondelles-cote.webp'),
    require('../../../assets/menus/coupes/rondelles-dessus.webp'),
    require('../../../assets/menus/coupes/rondelles-clair.webp'),
  ],
  'demi-rondelles': [
    require('../../../assets/menus/coupes/demi-rondelles-cote.webp'),
    require('../../../assets/menus/coupes/demi-rondelles-dessus.webp'),
    require('../../../assets/menus/coupes/demi-rondelles-clair.webp'),
  ],
  des: [
    require('../../../assets/menus/coupes/des-cote.webp'),
    require('../../../assets/menus/coupes/des-dessus.webp'),
    require('../../../assets/menus/coupes/des-clair.webp'),
  ],
  'des-gros': [
    require('../../../assets/menus/coupes/des-gros-cote.webp'),
    require('../../../assets/menus/coupes/des-gros-dessus.webp'),
    require('../../../assets/menus/coupes/des-gros-clair.webp'),
  ],
  lamelles: [
    require('../../../assets/menus/coupes/lamelles-cote.webp'),
    require('../../../assets/menus/coupes/lamelles-dessus.webp'),
    require('../../../assets/menus/coupes/lamelles-clair.webp'),
  ],
  batonnets: [
    require('../../../assets/menus/coupes/batonnets-cote.webp'),
    require('../../../assets/menus/coupes/batonnets-dessus.webp'),
    require('../../../assets/menus/coupes/batonnets-clair.webp'),
  ],
  quartiers: [
    require('../../../assets/menus/coupes/quartiers-cote.webp'),
    require('../../../assets/menus/coupes/quartiers-dessus.webp'),
    require('../../../assets/menus/coupes/quartiers-clair.webp'),
  ],
  morceaux: [
    require('../../../assets/menus/coupes/morceaux-cote.webp'),
    require('../../../assets/menus/coupes/morceaux-dessus.webp'),
    require('../../../assets/menus/coupes/morceaux-clair.webp'),
  ],
  tranches: [
    require('../../../assets/menus/coupes/tranches-cote.webp'),
    require('../../../assets/menus/coupes/tranches-dessus.webp'),
    require('../../../assets/menus/coupes/tranches-clair.webp'),
  ],
  fleurettes: [
    require('../../../assets/menus/coupes/fleurettes-cote.webp'),
    require('../../../assets/menus/coupes/fleurettes-dessus.webp'),
    require('../../../assets/menus/coupes/fleurettes-clair.webp'),
  ],
  hache: [
    require('../../../assets/menus/coupes/hache-cote.webp'),
    require('../../../assets/menus/coupes/hache-dessus.webp'),
    require('../../../assets/menus/coupes/hache-clair.webp'),
  ],
  rape: [
    require('../../../assets/menus/coupes/rape-cote.webp'),
    require('../../../assets/menus/coupes/rape-dessus.webp'),
    require('../../../assets/menus/coupes/rape-clair.webp'),
  ],
  ecrase: [
    require('../../../assets/menus/coupes/ecrase-cote.webp'),
    require('../../../assets/menus/coupes/ecrase-dessus.webp'),
    require('../../../assets/menus/coupes/ecrase-clair.webp'),
  ],
  moitie: [
    require('../../../assets/menus/coupes/moitie-cote.webp'),
    require('../../../assets/menus/coupes/moitie-dessus.webp'),
    require('../../../assets/menus/coupes/moitie-clair.webp'),
  ],
};

/** Taille chiffrée (« 3 cm », « 5 mm », « 2 à 3 cm ») en centimètres, ou null. */
export function tailleEnCm(taille) {
  const m = /(\d+(?:[.,]\d+)?)(?:\s*(?:à|ou|x|-|–)\s*\d+(?:[.,]\d+)?)*\s*(mm|cm)\b/i.exec(
    typeof taille === 'string' ? taille : ''
  );
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.'));
  return m[2].toLowerCase() === 'mm' ? n / 10 : n;
}

/** Calques à montrer : les dés de 2 cm et plus ont leur dessin de gros cubes. null si la forme est inconnue. */
export function calquesDe(forme, taille) {
  if (forme === 'des' && tailleEnCm(taille) >= 2) return CALQUES['des-gros'];
  return Object.prototype.hasOwnProperty.call(CALQUES, forme) ? CALQUES[forme] : null;
}

const CONTOUR_MAX = 165; // clarté (0 à 255) au-delà de laquelle un contour se perd sur le fond blanc
const rvb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const clarte = ([r, v, b]) => 0.3 * r + 0.59 * v + 0.11 * b;
const hexa = (c) => `#${c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;

/**
 * Teintes des calques [côté, dessus, clair]. Aliments pâles (ail, navet, chou-fleur…) : le côté, qui dessine
 * aussi les contours, est assombri juste assez pour rester visible sur le blanc. Un « clair » plus sombre que
 * le côté devient blanc.
 */
export function teintesDe({ dessus, cote, clair }) {
  const c = rvb(cote);
  const l = clarte(c);
  return [
    l > CONTOUR_MAX ? hexa(c.map((x) => (x * CONTOUR_MAX) / l)) : cote,
    dessus,
    clarte(rvb(clair)) < l ? '#FFFFFF' : clair,
  ];
}

/** forme : une des FORMES ; cle : clé de l'ingrédient ; taille : taille de la coupe (« 1 cm ») ou null. */
function DessinCoupe({ forme, cle, taille }) {
  const mv = useManifestVersion(); // photo en ligne arrivée : elle remplace le dessin
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const photo = useMemo(() => remoteCoupeSource(cle, forme), [cle, forme, mv]);
  const [ko, setKo] = useState(false);
  useEffect(() => setKo(false), [photo]);
  const calques = calquesDe(forme, taille);
  const avecPhoto = !!photo && !ko;
  if (!avecPhoto && !calques) return null;
  const teintes = teintesDe(couleursDe(cle));
  return (
    <View
      style={st.case}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {avecPhoto ? (
        <ImageCache
          source={photo}
          onError={() => setKo(true)}
          resizeMode="cover"
          style={{ width: LARGEUR_COUPE, height: HAUTEUR_COUPE }}
        />
      ) : (
        <View style={st.dessin}>
          {teintes.map((teinte, i) => (
            <Image
              key={i}
              source={calques[i]}
              resizeMode="contain"
              fadeDuration={0}
              style={[st.calque, { width: 70, height: 56, tintColor: teinte }]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export default memo(DessinCoupe);

const st = creerStyles(() => ({
  case: {
    width: LARGEUR_COUPE,
    height: HAUTEUR_COUPE,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: C.filet,
    backgroundColor: C.carte,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dessin: { width: 70, height: 56 },
  calque: { position: 'absolute', top: 0, left: 0 },
}));
