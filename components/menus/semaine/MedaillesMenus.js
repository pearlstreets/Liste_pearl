// Accueil Menus, section MÉDAILLES : 10 / 25 / 50 repas faits maison, 4 semaines d'affilée, 100 € économisés.
// Même carrousel que Muscu (CarrouselMedailles : cartes alignées, bord à bord, ouverture à droite en arabe).
// Le prochain palier se voit dès zéro (anneau vide), le suivant est verrouillé, les obtenus ont leur icône.
import React, { memo } from 'react';
import { CarrouselMedailles } from '../muscu/MedaillesSerie';
import { NB_MEDAILLES } from '../../../lib/menus/menusElan';
import { formatEur } from '../../../lib/menus/pricing';

const ICONES = { repas: 'trophy', serie: 'flame', economie: 'leaf' };

/** Cartes traduites d'après medaillesMenus(...) ; t = useT de Menus. */
export function cartesMedaillesMenus(medailles, t, lang) {
  const eur = (n) => formatEur(n, lang).replace(/[.,]00(?=\D|$)/, '');
  const valeur = (m) =>
    m.type === 'repas'
      ? t('accueilSemaine.med_repas', { count: m.valeur })
      : m.type === 'serie'
        ? t('accueilSemaine.med_semaines', { count: m.valeur })
        : t('accueilSemaine.med_economie', { montant: eur(m.valeur) });
  const reste = (m) =>
    m.type === 'repas'
      ? t('accueilSemaine.med_reste_repas', { count: m.reste })
      : m.type === 'serie'
        ? t('accueilSemaine.med_reste_semaines', { count: m.reste })
        : t('accueilSemaine.med_reste_economie', { montant: eur(m.reste) });
  return (medailles || []).map((m) => {
    if (m.etat === 'atteint')
      return { cle: m.cle, icone: ICONES[m.type], valeur: valeur(m), lbl: t('accueilSemaine.med_obtenue') };
    if (m.etat === 'verrou')
      return { cle: m.cle, verrou: true, valeur: valeur(m), lbl: t('accueilSemaine.med_verrou') };
    return {
      cle: m.cle,
      anneau: { p: m.progres, centre: m.type === 'economie' ? '€' : String(m.valeur) },
      valeur: valeur(m),
      lbl: reste(m),
    };
  });
}

export default memo(function MedaillesMenus({ medailles, obtenues, t, lang }) {
  const cartes = cartesMedaillesMenus(medailles, t, lang);
  if (!cartes.length) return null;
  return (
    <CarrouselMedailles
      titre={t('accueilSemaine.section_medailles')}
      compteur={obtenues > 0 ? `${obtenues}/${NB_MEDAILLES}` : null}
      medailles={cartes}
    />
  );
});
