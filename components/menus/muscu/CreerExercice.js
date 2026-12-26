// « Créer un exercice » : nom, muscle travaillé, matériel et unité (poids, répétitions ou durée).
// Affiché dans la feuille de choix d'exercice (ExercisePicker) ; l'exercice créé rejoint la bibliothèque
// et se choisit ensuite partout comme les autres (séance, programme, bibliothèque).
import React, { useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { ChipToggle, BlackButton, TextLink, A, TYPE, keyboardDone } from './kit';
import { Field } from '../ui';
import { RAYON, TAILLES, ESPACE } from '../../ui/marche';
import { useMuscu } from './MuscuContext';
import { MUSCLES, EQUIPS, CUSTOM_UNITS } from '../../../lib/menus/muscuExercises';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const UNIT_FR = { kg: 'Poids et répétitions', reps: 'Répétitions', sec: 'Durée' };

/** Rangée de puces à choix unique, défilante. */
function Choix({ items, value, onChange, label }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={s.chips}
    >
      {items.map((x) => (
        <ChipToggle key={x} label={label(x)} on={value === x} onPress={() => onChange(x)} />
      ))}
    </ScrollView>
  );
}

/**
 * Props : nom (texte de départ, la recherche en cours), muscle (muscle filtré), onCreated(id), onCancel.
 */
export default function CreerExercice({ nom = '', muscle = null, onCreated, onCancel }) {
  const { t, muscleName, createExercise } = useMuscu();
  const [name, setName] = useState(nom);
  const [mu, setMu] = useState(muscle || 'pectoraux');
  const [equip, setEquip] = useState('halteres');
  const [unit, setUnit] = useState(muscle === 'cardio' ? 'sec' : 'kg');
  const [plein, setPlein] = useState(false);
  const ok = name.trim().length > 0;

  const creer = () => {
    if (!ok) return;
    let id = null;
    try {
      id = createExercise({ name, muscle: mu, equip, unit });
    } catch {
      id = null;
    }
    if (id) onCreated(id);
    else setPlein(true);
  };

  return (
    <View style={s.wrap}>
      <Text style={s.label}>{t('muscu.mp_crNom', 'Nom')}</Text>
      <Field
        {...keyboardDone}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setPlein(false);
        }}
        placeholder={t('muscu.mp_crNomEx', 'ex. Pompes déclinées')}
        maxLength={60}
        autoFocus={!nom}
        returnKeyType="done"
        style={s.field}
      />
      <Text style={s.label}>{t('muscu.mp_crMuscle', 'Muscle travaillé')}</Text>
      <Choix items={[...MUSCLES, 'cardio', 'yoga']} value={mu} onChange={setMu} label={muscleName} />
      <Text style={s.label}>{t('muscu.mp_crMateriel', 'Matériel')}</Text>
      <Choix items={EQUIPS} value={equip} onChange={setEquip} label={(x) => t(`muscu.equip_${x}`)} />
      <Text style={s.label}>{t('muscu.mp_crUnite', 'On note')}</Text>
      <Choix
        items={CUSTOM_UNITS}
        value={unit}
        onChange={setUnit}
        label={(x) => t(`muscu.mp_crUnite_${x}`, UNIT_FR[x])}
      />
      {plein ? (
        <TexteEquilibre style={s.plein}>
          {t('muscu.mp_crPlein', "Vous avez atteint le nombre maximal d'exercices personnels.")}
        </TexteEquilibre>
      ) : null}
      <BlackButton
        label={t('muscu.mp_crCreer', "Créer l'exercice")}
        onPress={creer}
        disabled={!ok}
        icon="add"
        style={s.btn}
      />
      <TextLink label={t('common.cancel', 'Annuler')} onPress={onCancel} style={s.annuler} />
    </View>
  );
}

const s = creerStyles(() => ({
  wrap: { paddingTop: ESPACE.s, paddingBottom: ESPACE.l },
  label: { ...TYPE.small, fontWeight: '600', color: A.muted, marginTop: ESPACE.l, marginBottom: ESPACE.s },
  field: {
    borderRadius: RAYON.champ,
    height: TAILLES.champ,
    backgroundColor: A.card,
    borderColor: A.line,
  },
  chips: { gap: ESPACE.s, alignItems: 'center', paddingRight: ESPACE.l },
  plein: { ...TYPE.small, color: A.muted, marginTop: ESPACE.l },
  btn: { marginTop: ESPACE.xl },
  annuler: { alignSelf: 'center', marginTop: ESPACE.l },
}));
