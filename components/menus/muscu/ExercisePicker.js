// Choix d'un exercice : recherche (sans accents), filtre par muscle, matériel du lieu ou bibliothèque entière.
// Utilisé par la séance en cours, l'éditeur de programme et la bibliothèque d'exercices.
// exclude : exercices déjà là (séance ou journée), retirés de la liste pour ne pas les ajouter deux fois.
// browse : bibliothèque, un appui ouvre la fiche (flèche au lieu du « + »).
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Sheet, MuscleTag, MUSCLE_TINT, ChipToggle, A, keyboardDone, a11yLabel } from './kit';
import { Field } from '../ui';
import { RAYON, TAILLES, ESPACE } from '../../ui/marche';
import { useMuscu } from './MuscuContext';
import { EXERCISES, MUSCLES, exercisesFor } from '../../../lib/menus/muscuExercises';
import { norm } from '../../../lib/menus/util';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

const ExRow = memo(function ExRow({ ex, name, muscle, equip, onPress, browse }) {
  const [bg, fg] = MUSCLE_TINT[ex.muscle] || [A.greenPale, A.muted];
  return (
    <TouchableOpacity
      onPress={() => onPress(ex.id)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel(name, muscle, equip)}
      style={s.row}
    >
      <View style={[s.rowIcon, { backgroundColor: bg }]}>
        <Ionicons name="barbell-outline" size={20} color={fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle} numberOfLines={2}>
          {name}
        </Text>
        <View style={s.rowMeta}>
          <MuscleTag muscle={ex.muscle} label={muscle} small />
          <Text style={s.equip} numberOfLines={1}>
            {equip}
          </Text>
        </View>
      </View>
      {browse ? (
        <Ionicons name="chevron-forward" size={20} color={A.faint} />
      ) : (
        <Ionicons name="add-circle" size={28} color={A.green} />
      )}
    </TouchableOpacity>
  );
});

export default function ExercisePicker({
  visible,
  onClose,
  onPick,
  place,
  title,
  exclude,
  browse,
}) {
  const { t, exName, muscleName } = useMuscu();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState(null);
  const [mine, setMine] = useState(true);

  // Chaque ouverture repart d'une recherche vide.
  useEffect(() => {
    if (visible) {
      setQuery('');
      setMuscle(null);
      setMine(true);
    }
  }, [visible]);

  const named = useMemo(
    () =>
      (mine ? exercisesFor(place) : EXERCISES)
        .map((ex) => ({
          ex,
          name: exName(ex.id),
          key: norm(`${exName(ex.id)} ${muscleName(ex.muscle)}`),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [mine, place, exName, muscleName]
  );

  const list = useMemo(() => {
    const q = norm(query).trim();
    const mots = q ? q.split(/\s+/) : [];
    const deja = new Set(exclude || []);
    return named.filter(
      (x) =>
        !deja.has(x.ex.id) &&
        (!muscle || x.ex.muscle === muscle) &&
        mots.every((m) => x.key.includes(m))
    );
  }, [named, query, muscle, exclude]);

  const pick = (id) => {
    onPick(id);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={title || t('muscu.wk_pick_title')} full>
      <View style={s.search}>
        <Ionicons name="search" size={18} color={A.faint} style={s.searchIcon} />
        <Field
          {...keyboardDone}
          value={query}
          onChangeText={setQuery}
          placeholder={t('muscu.wk_pick_search')}
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          style={s.searchField}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.chips}
      >
        <ChipToggle label={t('muscu.wk_pick_mine')} on={mine} onPress={() => setMine((v) => !v)} />
        <View style={s.sep} />
        <ChipToggle
          label={t('muscu.wk_pick_all')}
          on={!muscle && !mine}
          onPress={() => {
            setMuscle(null);
            setMine(false);
          }}
        />
        {MUSCLES.map((m) => (
          <ChipToggle
            key={m}
            label={muscleName(m)}
            on={muscle === m}
            onPress={() => setMuscle((cur) => (cur === m ? null : m))}
          />
        ))}
      </ScrollView>
      {list.length ? (
        list.map((x) => (
          <ExRow
            key={x.ex.id}
            ex={x.ex}
            name={x.name}
            muscle={muscleName(x.ex.muscle)}
            equip={t(`muscu.equip_${x.ex.equip}`)}
            onPress={pick}
            browse={browse}
          />
        ))
      ) : (
        <View style={s.empty}>
          <Ionicons name="search-outline" size={28} color={A.faint} />
          <TexteEquilibre style={s.emptyTxt}>{t('muscu.wk_pick_none')}</TexteEquilibre>
        </View>
      )}
      <View style={{ height: 12 }} />
    </Sheet>
  );
}

const s = creerStyles(() => ({
  search: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 14, zIndex: 1 },
  searchField: {
    paddingLeft: 42,
    borderRadius: RAYON.champ,
    height: TAILLES.champ,
    backgroundColor: A.card,
    borderColor: A.line,
  },
  chips: { paddingVertical: ESPACE.m, gap: ESPACE.s, alignItems: 'center' },
  sep: { width: 1, height: 22, backgroundColor: A.line, marginHorizontal: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: ESPACE.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: A.line,
  },
  rowIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowTitle: { fontSize: 16, fontWeight: '700', color: A.ink },
  rowMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  equip: { fontSize: 12, color: A.muted, marginBottom: 6, flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyTxt: { fontSize: 14, color: A.muted, marginTop: 8, textAlign: 'center' },
}));
