// Étape « Vous » : sexe, âge, taille, poids, activité, objectif de la personne principale, tout facultatif, avec
// ses besoins du jour en direct. Sans fiche, « Moi » est créée au premier choix, avec ce que Sport sait déjà.
import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { MARCHE, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import useT from '../useT';
import { Chip } from '../ui';
import { HouseholdModeChips, NumField } from '../ProfileForms';
import { loadMuscu, loadMuscuProgram } from '../../../lib/menus/storage';
import { moiFromMuscu, sportFromMuscu } from '../../../lib/menus/muscu';
import { nouvelIdMembre } from '../../../lib/menus/personnes';
import {
  ACTIVITIES,
  CHILD_AGE,
  GOALS,
  activeMembers,
  besoinsDuJour,
  cleanMember,
  isSimpleMode,
  lowBmi,
  principalMember,
} from '../../../lib/menus/needs';
import { Bloc, HerosBesoins, Ligne, TitreEtape } from './Blocs';
import { changerPersonne, estMineur, foyerAvecMoi, personneRenseignee } from './logique';

/** Personne principale (fiche du foyer, sinon proposition tirée de Sport) et la façon de la modifier. */
export function useMoi(profile, updateProfile) {
  const [sport, setSport] = useState(null);
  const membre = principalMember(activeMembers(profile));
  const sansFiche = !membre;
  useEffect(() => {
    if (!sansFiche) return undefined;
    let vivant = true;
    Promise.resolve()
      .then(() => Promise.all([loadMuscu(), loadMuscuProgram()]))
      .then(([fiche, programme]) => vivant && fiche && setSport({ fiche, programme }))
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [sansFiche]);
  const propose = useMemo(
    () => (sansFiche ? foyerAvecMoi(profile, sport && moiFromMuscu(sport.fiche), nouvelIdMembre) : null),
    [sansFiche, profile, sport]
  );
  const moi =
    membre ||
    (propose ? principalMember(propose.members) : null) ||
    cleanMember({ id: 'moi', name: '', child: false });
  /** Écrit un changement ({} : enregistre la fiche proposée telle quelle). `autres(patch du foyer)` : à joindre. */
  const modifier = (patch, autres) => {
    const foyer = membre ? { members: profile.members } : propose;
    if (!foyer) return Promise.resolve();
    const suite = { ...(membre ? null : foyer), ...changerPersonne(foyer.members, moi.id, patch) };
    return Promise.resolve(updateProfile({ ...suite, ...(autres ? autres(suite) : null) })).catch(() => {});
  };
  // Mode simple choisi avec des fiches mises de côté : jamais repris sans un vrai changement.
  const misDeCote = sansFiche && isSimpleMode(profile) && (profile.dormant || []).length > 0;
  const aGarder = sansFiche && !!propose && !misDeCote && personneRenseignee(moi);
  // Profil tel qu'il sera après « Continuer » ou « Composer » : besoins et jours de sport affichés avant d'écrire.
  const profilVu = useMemo(
    () =>
      aGarder
        ? { ...profile, ...propose, sport: sport ? sportFromMuscu(sport.fiche, sport.programme, moi.id) : null }
        : profile,
    [aGarder, profile, propose, sport, moi.id]
  );
  /** Écrit la fiche proposée si elle est connue et pas encore gardée (Promise, tenue une fois enregistrée). */
  const garder = () => (aGarder ? modifier({}) : Promise.resolve());
  return { moi, membre, propose, profilVu, misDeCote, garder, modifiable: !!(membre || propose), modifier };
}

export default function EtapeVous({ profile, updateProfile, moiEtat, onFoyer, valider }) {
  const t = useT();
  const { moi, membre, modifiable, modifier, profilVu, garder } = moiEtat;
  const b = besoinsDuJour(profilVu, moi, null);
  const mineur = estMineur(moi);
  // Continuer : les informations déjà connues par Sport et montrées ici sont gardées.
  valider.current = garder;
  return (
    <View>
      <TitreEtape titre={t('composer.vousTitre')} sous={t('composer.vousSous')} />
      <HerosBesoins
        titre={t('composer.besoins')}
        kcal={`${b.kcal} ${t('kcal')}`}
        protein={t('muscu.td_protein', { n: b.protein })}
        libelle={t('nutri.needs', { kcal: b.kcal, protein: b.protein })}
        sous={
          b.sport ? t('composer.avecSport') : personneRenseignee(moi) ? null : t('composer.repereStandard')
        }
      />
      {modifiable ? (
        <>
          <Bloc>
            <Text style={[s.label, { marginTop: 0 }]}>{t('nutri.sex')}</Text>
            <View style={s.puces}>
              {['f', 'm'].map((x) => (
                <Chip
                  key={x}
                  label={t(x === 'f' ? 'nutri.female' : 'nutri.male')}
                  on={moi.sex === x}
                  onPress={() => modifier({ sex: moi.sex === x ? null : x })}
                />
              ))}
            </View>
            <View style={s.champs}>
              <View style={s.champ}>
                <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit>{t('nutri.age')}</Text>
                <NumField
                  value={moi.age}
                  // chaque frappe s'enregistre : le « 3 » de « 35 » ferait de « Moi » un enfant, donc une autre fiche
                  min={CHILD_AGE}
                  max={110}
                  label={t('nutri.age')}
                  onCommit={(v) => modifier({ age: v })}
                />
              </View>
              <View style={s.champ}>
                <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit>{t('nutri.height')}</Text>
                <NumField
                  value={moi.heightCm}
                  min={45}
                  max={230}
                  label={t('nutri.height')}
                  onCommit={(v) => modifier({ heightCm: v })}
                />
              </View>
              <View style={s.champ}>
                <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit>{t('nutri.weight')}</Text>
                <NumField
                  value={moi.weightKg}
                  min={2}
                  max={300}
                  decimals
                  label={t('nutri.weight')}
                  onCommit={(v) => modifier({ weightKg: v })}
                />
              </View>
            </View>
          </Bloc>
          <Bloc titre={t('nutri.activity')}>
            <View style={s.puces}>
              {ACTIVITIES.map((a) => (
                <Chip
                  key={a}
                  label={t(`nutri.act_${a}`)}
                  on={moi.activity === a}
                  onPress={() => modifier({ activity: moi.activity === a ? null : a })}
                />
              ))}
            </View>
            {moi.activity ? (
              <TexteEquilibre style={s.aide}>{t(`nutri.actHint_${moi.activity}`)}</TexteEquilibre>
            ) : null}
          </Bloc>
          <Bloc titre={t('nutri.goal')}>
            {mineur ? (
              <TexteEquilibre style={[s.aide, { marginTop: 0 }]}>{t('nutri.goalMinor')}</TexteEquilibre>
            ) : (
              <View style={s.puces}>
                {GOALS.map((g) => (
                  <Chip
                    key={g}
                    label={t(`nutri.goal_${g}`)}
                    on={moi.goal === g}
                    onPress={() => modifier({ goal: moi.goal === g ? null : g })}
                  />
                ))}
              </View>
            )}
            {!mineur && moi.goal === 'perdre' && lowBmi(moi) ? (
              <TexteEquilibre style={s.aide}>{t('nutri.goalLowBmi')}</TexteEquilibre>
            ) : null}
          </Bloc>
          <Bloc style={s.blocLigne}>
            <Ligne
              premiere
              icone="people-outline"
              titre={t('composer.foyer')}
              valeur={t('parcours.bar.foyer')}
              onPress={onFoyer}
            />
          </Bloc>
        </>
      ) : (
        <Bloc titre={t('composer.foyerChoix')}>
          <HouseholdModeChips profile={profile} onChange={updateProfile} />
        </Bloc>
      )}
      <TexteEquilibre style={s.mention}>{t('nutri.disclaimer')}</TexteEquilibre>
    </View>
  );
}

const s = creerStyles(() => ({
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: MARCHE.muted, marginTop: ESPACE.m, marginBottom: ESPACE.s },
  puces: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: -ESPACE.s },
  champs: { flexDirection: 'row', columnGap: ESPACE.s, marginTop: ESPACE.s },
  champ: { flex: 1, minWidth: 0 },
  aide: { fontSize: 13, lineHeight: 18, color: MARCHE.muted, marginTop: ESPACE.m },
  blocLigne: { paddingVertical: 0 },
  mention: { fontSize: 13, lineHeight: 18, color: MARCHE.muted, textAlign: 'center', marginTop: ESPACE.l },
}));
