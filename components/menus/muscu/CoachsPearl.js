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
import { AGE_MAX_LISTE_LOCALE_MS } from '../../../lib/boutiquesEnLigne';
import {
  CLE_COACHS,
  alleger,
  auChangementDeCompte,
  compteActuel,
  ecrireGarde,
  lireGarde,
  recent,
} from './gardeSport';

let memoire = null; // coachs déjà lus pendant la session : l'accueil s'affiche tout de suite au retour
let lecture = null;

auChangementDeCompte(() => {
  memoire = null;
  lecture = null;
});

/** Dernière liste gardée sur le téléphone (24 h) : aperçu seulement, elle ne remplace jamais la relecture. */
export async function coachsGardes() {
  const g = await lireGarde(CLE_COACHS);
  return g && Array.isArray(g.liste) && recent(g.at, AGE_MAX_LISTE_LOCALE_MS) ? g.liste : [];
}

export function lireCoachs() {
  if (memoire) return Promise.resolve(memoire);
  if (!lecture) {
    const { getShopsByCategory } = require('../../../services/products');
    const pour = compteActuel();
    const enCours = Promise.resolve(
      getShopsByCategory(CATEGORIE, {
        subcategory: SOUS_CATEGORIE,
        parBoutique: 3,
        pages: 5,
      })
    )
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
        // Réponse vide (hors ligne, serveur muet) : la liste gardée reste.
        if (!liste.length) return coachsGardes();
        if (pour === compteActuel()) memoire = liste;
        ecrireGarde(CLE_COACHS, { at: Date.now(), liste: alleger(liste) }, pour);
        return liste;
      })
      .catch(coachsGardes)
      .finally(() => {
        if (lecture === enCours) lecture = null;
      });
    lecture = enCours;
  }
  return lecture;
}

function CoachsPearl({ t }) {
  const lieu = useKnownPlace();
  const [coachs, setCoachs] = useState(memoire);

  useEffect(() => {
    let vivant = true;
    let relu = false;
    if (!memoire) coachsGardes().then((l) => vivant && !relu && l.length && setCoachs(l));
    lireCoachs().then((l) => {
      relu = true;
      if (vivant) setCoachs(l);
    });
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
