// Galerie « Modèles » de la section Muscu : un appui sur un modèle montre l'aperçu (séances et exercices, mêmes
// séries et durée que la séance), « Utiliser ce modèle » le prend. Le programme actuel est gardé (« Annuler »,
// « Programmes précédents »). Chaque modèle est adapté au matériel, au niveau et à la durée de la personne.
import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { Sheet, BlackButton, TextLink, A, TYPE } from './kit';
import { MODELES, modeleDispo } from '../../../lib/menus/muscuModeles';
import { estimateMinutes } from '../../../lib/menus/muscuTraining';
import { exerciseById } from '../../../lib/menus/muscuExercises';
import { plageDuree } from '../../../lib/menus/muscuDuree';
import { RAYON, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

// Libellés par défaut (français) des modèles.
export const NOMS = {
  full3: ['Full body 3 jours', 'Tout le corps à chaque séance, idéal pour progresser vite'],
  hautbas4: ['Haut / Bas 4 jours', 'Haut du corps puis jambes, deux fois par semaine'],
  ppl3: ['Push / Pull / Legs 3 jours', 'Poussée, tirage, jambes'],
  ppl6: ['Push / Pull / Legs 6 jours', 'Chaque muscle deux fois par semaine'],
  force5x5: ['5x5 force', 'Grands mouvements, 5 séries de 5, charges qui montent'],
  maison0: ['Débutant maison sans matériel', 'Au poids du corps, partout'],
  halteres: ['Haltères seulement', 'Tout avec une paire d’haltères'],
};

export default function ModelesSheet({ visible, onClose }) {
  const { t, owned, profile, modeleProgram, applyModele, planOf, dayName, exName } = useMuscu();
  const [choix, setChoix] = useState(null);
  const fermer = () => {
    setChoix(null);
    onClose();
  };
  // Aperçu : le programme du modèle dans sa version de la semaine (séries, repos et durée de la séance).
  const apercu = useMemo(() => {
    if (!choix) return null;
    const p = modeleProgram(choix);
    const pl = p ? planOf(p) : null;
    return pl ? pl.program : p;
  }, [choix, modeleProgram, planOf]);
  const nom = (id) => t(`muscu.mp_modele_${id}`, NOMS[id][0]);

  return (
    <Sheet
      visible={!!visible}
      onClose={fermer}
      full
      title={choix ? nom(choix) : t('muscu.mp_modeles', 'Modèles')}
      footer={
        choix && apercu ? (
          <BlackButton
            label={t('muscu.mp_utiliser', 'Utiliser ce modèle')}
            onPress={() => {
              applyModele(choix);
              fermer();
            }}
            height={54}
            style={{ marginTop: 12 }}
          />
        ) : !choix ? (
          // Pied fixe, hors de la liste qui défile : la phrase reste lisible en entier au-dessus du bas d'écran.
          <TexteEquilibre style={s.note}>
            {t('muscu.mp_modelesNote', 'Votre programme actuel est gardé : vous pourrez y revenir.')}
          </TexteEquilibre>
        ) : null
      }
    >
      {choix ? (
        <View style={s.pad}>
          <TextLink label={t('muscu.mp_tousModeles', 'Tous les modèles')} onPress={() => setChoix(null)} style={s.retour} />
          {apercu ? (
            apercu.days.map((d) => (
              <View key={d.id} style={s.jour}>
                <View style={s.jourTete}>
                  <Text style={s.jourNom} numberOfLines={1}>
                    {dayName(d)}
                  </Text>
                  <Text style={s.min}>{t('muscu.pg_minutes', { n: estimateMinutes(d) })}</Text>
                </View>
                {d.exercises.map((x, i) => (
                  <View key={`${x.exId}-${i}`} style={s.ligne}>
                    <Text style={s.exNom} numberOfLines={1}>
                      {exName(x.exId)}
                    </Text>
                    <Text style={s.series}>{`${x.sets} x ${(exerciseById(x.exId) || {}).unit === 'sec' ? plageDuree(t, x.repsMin, x.repsMax) : x.repsMin === x.repsMax ? x.repsMin : `${x.repsMin}-${x.repsMax}`}`}</Text>
                  </View>
                ))}
              </View>
            ))
          ) : (
            <TexteEquilibre style={s.note}>{t('muscu.mp_modeleImpossible', 'Ce modèle demande du matériel que vous n’avez pas coché.')}</TexteEquilibre>
          )}
        </View>
      ) : (
        <View style={s.pad}>
          {MODELES.map((m) => {
            const dispo = modeleDispo(m.id, { owned, place: profile.place });
            return (
              <TouchableOpacity
                key={m.id}
                onPress={() => setChoix(m.id)}
                activeOpacity={0.75}
                accessibilityRole="button"
                style={s.carte}
              >
                <View style={s.icone}>
                  <Ionicons name={m.icon} size={20} color={A.greenText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.titre} numberOfLines={1}>
                    {nom(m.id)}
                  </Text>
                  <Text style={s.sous} numberOfLines={2}>
                    {dispo === true
                      ? t(`muscu.mp_modeleSub_${m.id}`, NOMS[m.id][1])
                      : t('muscu.mp_modeleHalteres', 'Cochez des haltères dans votre matériel')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={A.muted} />
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}

const s = creerStyles(() => ({
  pad: { paddingBottom: 24 },
  retour: { alignSelf: 'flex-start', marginBottom: ESPACE.m },
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: ESPACE.m,
    borderBottomWidth: 1,
    borderBottomColor: A.line,
  },
  icone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: A.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ESPACE.m,
  },
  titre: { ...TYPE.title },
  sous: { ...TYPE.small, marginTop: 2 },
  note: { ...TYPE.small, marginTop: ESPACE.m, paddingBottom: ESPACE.xs, textAlign: 'center' },
  jour: {
    backgroundColor: A.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: A.line,
    padding: ESPACE.l,
    marginBottom: ESPACE.m,
  },
  jourTete: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.s },
  jourNom: { flex: 1, fontSize: 16, fontWeight: '700', color: A.ink },
  min: { fontSize: 13, fontWeight: '600', color: A.muted },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  exNom: { flex: 1, fontSize: 14, color: A.ink, marginRight: ESPACE.s },
  series: { fontSize: 14, fontWeight: '700', color: A.ink },
}));
