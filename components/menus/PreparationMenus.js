// Préparation animée des menus, juste après le questionnaire de première ouverture (« Composer ma semaine »).
// Même écran que la composition du programme Muscu (fond sombre, anneau vert fluo, lignes cochées une à une,
// confettis, bouton) ; seuls changent les lignes, les textes, le son de fin et les icônes des côtés (des plats).
// Les valeurs affichées sont les vraies : personnes du foyer, recettes de l'app, repas cochés dans la semaine.
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import CompositionProgramme from './muscu/CompositionProgramme';
import { ICONES_MENUS } from './IconesCotes';
import { useMenus } from './MenusContext';
import useT from './useT';
import { activeMembers } from '../../lib/menus/needs';
import { nombreDeRepas } from '../../lib/menus/accueil';

/** Personnes du foyer : celles du mode personnalisé, sinon adultes et enfants du mode simple. */
export function personnesDe(profile) {
  try {
    const membres = activeMembers(profile).length;
    if (membres) return membres;
  } catch {}
  const p = profile || {};
  const n = Math.round(Number(p.adults) || 0) + Math.round(Number(p.children) || 0);
  return n > 0 ? n : 0;
}

const nombre = (n, lang) => {
  try {
    return Number(n).toLocaleString(lang);
  } catch {
    return String(n);
  }
};

export default function PreparationMenus({ onFinish }) {
  const t = useT();
  const { i18n } = useTranslation();
  const lang = (i18n && i18n.language) || 'fr';
  const { recipeById, profile } = useMenus();
  const total = recipeById && recipeById.size ? recipeById.size : 0;
  const personnes = personnesDe(profile);
  const repas = nombreDeRepas(profile, null);

  const lignes = useMemo(
    () => [
      [t('prep.l_gouts'), personnes ? t('prep.nPers', { n: personnes }) : null],
      [t('prep.l_saison'), total ? nombre(total, lang) : null],
      [t('prep.l_equilibre'), repas ? t('prep.nRepas', { n: repas }) : null],
      [t('prep.l_courses'), null],
    ],
    [t, personnes, total, repas, lang]
  );
  const textes = useMemo(
    () => ({
      surtitre: t('prep.surtitre'),
      enCours: t('prep.titre'),
      pret: t('prep.pret'),
      pretSous: t('prep.pretSous'),
      bouton: t('prep.voir'),
    }),
    [t]
  );

  return (
    <CompositionProgramme
      t={t}
      lignes={lignes}
      textes={textes}
      son="bravo"
      icones={ICONES_MENUS}
      onFinish={onFinish}
    />
  );
}
