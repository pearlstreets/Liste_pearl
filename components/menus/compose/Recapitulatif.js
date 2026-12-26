// Récapitulatif : tout ce qui sert à composer, une ligne par réglage à toucher pour le modifier. Un habitué arrive
// ici directement et compose en un appui.
import React from 'react';
import { View } from 'react-native';
import { MARCHE, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { nombreDeRepas } from '../../../lib/menus/accueil';
import { gardeManger } from '../../../lib/menus/dejaChezVous';
import { besoinsDuJour, cleanMember, repasDe } from '../../../lib/menus/needs';
import { formatEur } from '../../../lib/menus/pricing';
import { Bloc, HerosBesoins, Ligne, TitreEtape } from './Blocs';
import { nomRepas } from './EtapeRepas';
import { alimentsAllergie, compteGouts, joursSport, niveauxFoyer, personneRenseignee } from './logique';

export default function Recapitulatif({ moiEtat, gardes, onOuvrir, onSport }) {
  const t = useT();
  const { profile, gouts, fridge, ingredients, lang } = useMenus();
  // Fiches mises de côté (mode simple) : pas utilisées pour composer, donc pas annoncées ici.
  const { profilVu, misDeCote } = moiEtat;
  const moi = misDeCote ? cleanMember({ id: 'moi', name: '', child: false }) : moiEtat.moi;
  const b = besoinsDuJour(profilVu, moi, null);
  const renseigne = personneRenseignee(moi);
  const pris = repasDe(moi);
  const prevus = t('composer.repasPrevus', { n: nombreDeRepas(profile, null) });
  const c = compteGouts(niveauxFoyer(gouts, profile), alimentsAllergie(profile, ingredients));
  const chez = gardeManger(fridge, profile.pantry).length;
  const jours = joursSport(profilVu);
  return (
    <View>
      <TitreEtape titre={t('composer.recapTitre')} sous={t('composer.recapSous')} />
      <HerosBesoins
        titre={t('composer.besoins')}
        kcal={`${b.kcal} ${t('kcal')}`}
        protein={t('muscu.td_protein', { n: b.protein })}
        libelle={t('nutri.needs', { kcal: b.kcal, protein: b.protein })}
        sous={b.sport ? t('composer.avecSport') : renseigne ? null : t('composer.repereStandard')}
      />
      <Bloc style={s.lignes}>
        <Ligne
          premiere
          icone="person-outline"
          titre={t('composer.vousTitre')}
          valeur={
            renseigne
              ? [
                  moi.weightKg ? `${moi.weightKg} kg` : null,
                  moi.heightCm ? `${moi.heightCm} cm` : null,
                  moi.goal ? t(`nutri.goal_${moi.goal}`) : null,
                ]
                  .filter(Boolean)
                  .join(', ') || t('composer.renseigne')
              : t('composer.aRenseigner')
          }
          onPress={() => onOuvrir('vous')}
        />
        <Ligne
          icone="restaurant-outline"
          titre={t('composer.repasTitre')}
          valeur={pris ? pris.map((x) => nomRepas(t, x)).join(', ') : prevus}
          detail={pris ? prevus : null}
          onPress={() => onOuvrir('repas')}
        />
        <Ligne
          icone="heart-outline"
          titre={t('composer.goutsTitre')}
          valeur={c.aimes + c.evites > 0 ? t('composer.goutsCompte', c) : t('composer.aRenseigner')}
          onPress={() => onOuvrir('gouts')}
        />
        <Ligne
          icone="basket-outline"
          titre={t('composer.chezTitre')}
          valeur={chez > 0 ? t('composer.aliments', { n: chez }) : t('composer.aRenseigner')}
          detail={t(profile.prefs && profile.prefs.courses === 'peu' ? 'composer.peu' : 'composer.acheter')}
          onPress={() => onOuvrir('chez')}
        />
        <Ligne
          icone="wallet-outline"
          titre={t('composer.budgetTitre')}
          valeur={profile.budget != null ? formatEur(profile.budget, lang) : t('week.noBudget')}
          onPress={() => onOuvrir('budget')}
        />
        <Ligne
          icone="barbell-outline"
          titre={t('composer.sport')}
          valeur={
            jours.length ? jours.map((d) => t(`days.short.${d}`)).join(', ') : t('composer.sportInvite')
          }
          detail={jours.length ? t('composer.sportJours') : null}
          onPress={onSport}
        />
      </Bloc>
      {gardes ? <TexteEquilibre style={s.note}>{t('composer.gardes')}</TexteEquilibre> : null}
    </View>
  );
}

const s = creerStyles(() => ({
  lignes: { paddingVertical: ESPACE.xs },
  note: { fontSize: 14, lineHeight: 20, color: MARCHE.muted, textAlign: 'center', marginTop: ESPACE.l },
}));
