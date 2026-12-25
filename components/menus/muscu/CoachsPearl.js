// Coachs de l'accueil Muscu (demande du 21/12, « comme l'app Basic-Fit ») : les vrais coachs sportifs inscrits
// sur Pearl Streets (sous-catégorie sports_coaching des Expériences), en cartes qui défilent. Ceux de la ville ou
// du département de l'utilisateur d'abord. Une carte ouvre la page du coach sur pearlstreets.com, où l'on réserve.
// Aucun coach reçu (hors ligne, serveur muet) : la rubrique ne s'affiche pas.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { MARCHE, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { MAX_FONT } from './kit';
import SectionAccueil from './SectionAccueil';
import RangeePearl from './RangeePearl';
import { useKnownPlace } from '../usePearl';
import { CATEGORIE, SOUS_CATEGORIE, trierParProximite } from '../../../lib/menus/coachs';

let memoire = null; // coachs déjà lus pendant la session : l'accueil s'affiche tout de suite au retour
let lecture = null;

function lireCoachs() {
  if (memoire) return Promise.resolve(memoire);
  if (!lecture) {
    const { getShopsByCategory } = require('../../../services/products');
    lecture = getShopsByCategory(CATEGORIE, {
      subcategory: SOUS_CATEGORIE,
      parBoutique: 3,
      pages: 5,
    })
      .then((shops) => {
        const liste = (Array.isArray(shops) ? shops : [])
          .map((sh) => ({
            ...sh,
            // Serveur ancien (filtre ignoré) : seules les annonces de coaching comptent.
            products: (sh.products || []).filter(
              (p) => !p.subcategorySlug || p.subcategorySlug === SOUS_CATEGORIE
            ),
          }))
          .filter((sh) => sh.products.length > 0);
        if (liste.length) memoire = liste;
        return liste;
      })
      .catch(() => [])
      .finally(() => {
        lecture = null;
      });
  }
  return lecture;
}

function CoachsPearl({ t }) {
  const lieu = useKnownPlace();
  const [coachs, setCoachs] = useState(memoire);

  useEffect(() => {
    let vivant = true;
    lireCoachs().then((l) => vivant && setCoachs(l));
    return () => {
      vivant = false;
    };
  }, []);

  const tries = useMemo(() => trierParProximite(coachs, lieu), [coachs, lieu]);

  if (!tries.length) return null;

  return (
    <SectionAccueil titre={t('muscu.coachs_titre')} titreNoir>
      <Text style={s.sous} maxFontSizeMultiplier={MAX_FONT}>
        {t('muscu.coachs_sous')}
      </Text>
      <RangeePearl t={t} boutiques={tries} />
    </SectionAccueil>
  );
}

export default memo(CoachsPearl);

const s = creerStyles(() => ({
  sous: { fontSize: 14, lineHeight: 20, color: MARCHE.muted, marginBottom: ESPACE.s },
}));
