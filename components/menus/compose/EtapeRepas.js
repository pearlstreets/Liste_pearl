// Étape « Vos repas » : les repas que VOUS mangez (member.repas), avec ou sans l'app, et ce que chacun représente ;
// puis ceux que l'app prépare (créneaux). Les quantités suivent les repas mangés, jamais le nombre de créneaux : un
// seul repas préparé garde sa part normale. Un créneau que plus personne ne prend s'éteint. Ton neutre : aucun nombre de repas n'est conseillé.
import React from 'react';
import { Text, View } from 'react-native';
import { MARCHE, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import useT from '../useT';
import { MealsSection } from '../ProfileForms';
import { REPAS_PRIS, besoinsDuJour, creneauxPourRepas, repasDe } from '../../../lib/menus/needs';
import { selection } from '../../../lib/natif/haptique';
import { Choix, TitreEtape } from './Blocs';
import { basculerRepas, creneauxApresRepas, estMineur, repasMontres } from './logique';

const ICONES = { matin: 'cafe-outline', midi: 'sunny-outline', soir: 'moon-outline' };
export const nomRepas = (t, slot) => t(slot === 'matin' ? 'meals.breakfast' : `slot.${slot}`);

export default function EtapeRepas({ profile, updateProfile, moiEtat, valider, memoire }) {
  const t = useT();
  const { moi, membre, modifiable, modifier, profilVu } = moiEtat;
  const adulte = modifiable && !estMineur(moi);
  const repas = repasMontres(moi);
  const b = besoinsDuJour(profilVu, moi, null);
  // Gardés par le parcours : l'étape est démontée à chaque changement de page.
  const { eteints, grilleTouchee } = memoire;

  // Repas mangé sans créneau (sans l'app), ou créneau d'un repas que seule une autre personne prend : dit clairement.
  const prevu = (slot) => [0, 1, 2, 3, 4, 5, 6].some((d) => profile.slots && profile.slots[`${d}-${slot}`]);

  const basculer = (slot) => {
    const suite = basculerRepas(repas, slot);
    if (suite === repas) return;
    selection();
    grilleTouchee.current = false;
    const ajoute = suite.includes(slot) ? slot : null;
    modifier({ repas: suite }, (foyer) => {
      const r = creneauxApresRepas(
        { ...profile, ...foyer },
        { ajoute, eteints: eteints.current }
      );
      eteints.current = r.eteints;
      return { slots: r.slots };
    });
  };
  // Continuer : repas réglés ailleurs (fiche de la personne) pris en compte, sauf grille retouchée à la main.
  valider.current = () => {
    if (!membre || !repasDe(membre) || grilleTouchee.current) return;
    const slots = creneauxPourRepas(profile);
    if (Object.keys(slots).some((k) => !!slots[k] !== !!profile.slots[k]))
      Promise.resolve(updateProfile({ slots })).catch(() => {});
  };
  return (
    <View>
      <TitreEtape titre={t('composer.repasTitre')} sous={adulte ? t('composer.repasSous') : null} />
      {adulte ? (
        <>
          {REPAS_PRIS.map((slot) => {
            const r = b.repas.find((x) => x.slot === slot);
            const on = repas.includes(slot);
            return (
              <Choix
                key={slot}
                role="checkbox"
                icone={ICONES[slot]}
                titre={nomRepas(t, slot)}
                sous={
                  on && r
                    ? [
                        t('composer.repasKcal', { kcal: r.kcal, protein: r.protein }),
                        prevu(slot) ? null : t('composer.nonPrevu'),
                      ]
                        .filter(Boolean)
                        .join('\n')
                    : !on && prevu(slot)
                      ? t('composer.prevuAutre')
                      : null
                }
                on={on}
                onPress={() => basculer(slot)}
              />
            );
          })}
          <View accessibilityLiveRegion="polite">
            {b.reste > 0 ? (
              <TexteEquilibre style={s.reste}>{t('composer.reste', { kcal: b.reste })}</TexteEquilibre>
            ) : null}
          </View>
          <TexteEquilibre style={s.mention}>{t('nutri.disclaimer')}</TexteEquilibre>
        </>
      ) : null}
      <Text style={s.section} accessibilityRole="header">{t('composer.joursTitre')}</Text>
      {adulte ? <TexteEquilibre style={s.sectionSous}>{t('composer.joursSous')}</TexteEquilibre> : null}
      <MealsSection
        profile={profile}
        onChange={(patch) => {
          if (patch.slots) grilleTouchee.current = true;
          Promise.resolve(updateProfile(patch)).catch(() => {});
        }}
      />
    </View>
  );
}

const s = creerStyles(() => ({
  reste: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: MARCHE.ink, marginTop: ESPACE.l },
  mention: { fontSize: 13, lineHeight: 18, color: MARCHE.muted, marginTop: ESPACE.xs },
  section: { fontSize: 20, lineHeight: 28, fontWeight: '800', color: MARCHE.ink, marginTop: ESPACE.xl, marginBottom: ESPACE.m },
  sectionSous: { fontSize: 15, lineHeight: 21, color: MARCHE.muted, marginTop: -ESPACE.s, marginBottom: ESPACE.m },
}));
