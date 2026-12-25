// Choix d'un exercice : recherche (sans accents), filtre par muscle, matériel du lieu ou bibliothèque entière.
// Utilisé par la séance en cours, l'éditeur de programme et la bibliothèque d'exercices.
// exclude : exercices déjà là (séance ou journée), retirés de la liste pour ne pas les ajouter deux fois.
// Deux rangées de puces : les muscles, puis le matériel présent dans la liste. La recherche lit aussi le matériel
// et les muscles aidants.
// browse : bibliothèque, un appui ouvre la fiche (flèche au lieu du « + »).
// galerie : grandes images sur deux colonnes, plusieurs ajouts sans fermer. choisis = exercices déjà pris (coche
// verte, un nouvel appui les retire) ; onPick(id) est appelé dans les deux cas ; plein = plus de place ; pied =
// barre du bas ; ajouterLabel = bouton de la fiche. Un appui sur l'image montre le mouvement en grand.
// remplace (avec galerie) : exercice à remplacer ; ouvre sur son muscle, un appui choisit le nouveau.
// « Créer un exercice » : formulaire dans la même feuille ; l'exercice créé est choisi tout de suite.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { Sheet, MuscleTag, MUSCLE_TINT, ChipToggle, BlackButton, A, keyboardDone, a11yLabel } from './kit';
import { Field } from '../ui';
import { RAYON, TAILLES, ESPACE } from '../../ui/marche';
import { useMuscu } from './MuscuContext';
import {
  MUSCLES,
  EQUIPS,
  exerciseById,
  exercisesFor,
  allExercises,
  customExercises,
  iconeExercice,
  materielAffiche,
} from '../../../lib/menus/muscuExercises';
import CreerExercice from './CreerExercice';
import ExerciseDetail from './ExerciseDetail';
import ExerciseTile, { GRILLE, COLONNE } from './ExerciseTile';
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
        <Ionicons name={iconeExercice(ex)} size={20} color={fg} />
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
        <Ionicons name="chevron-forward" size={18} color={A.muted} />
      ) : (
        <Ionicons name="add-circle" size={28} color={A.green} />
      )}
    </TouchableOpacity>
  );
});

// Galerie : tuiles affichées d'abord, puis ajoutées à chaque approche du bas (images légères en mémoire).
const PAQUET = 16;
// Liste simple : lignes basses, assez pour remplir un grand écran.
const PAQUET_LIGNES = 40;
// Puces : yoga et cardio d'abord, puis les muscles.
const PUCES = ['yoga', 'cardio', ...MUSCLES];
// Matériel puis lieux du cardio, dans cet ordre.
const MATERIELS = [...EQUIPS, 'exterieur', 'piscine', 'velo', 'accessoire'];

export default function ExercisePicker({
  visible,
  onClose,
  onPick,
  place,
  title,
  exclude,
  browse,
  galerie,
  choisis,
  plein,
  pied,
  ajouterLabel,
  remplace,
}) {
  const { t, exName, muscleName } = useMuscu();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState(null);
  const [mine, setMine] = useState(true);
  const [equip, setEquip] = useState(null);
  const [creer, setCreer] = useState(false);
  const [fiche, setFiche] = useState(null);
  const paquet = galerie ? PAQUET : PAQUET_LIGNES;
  const [montrees, setMontrees] = useState(paquet);
  // Change après une création : la liste relit la bibliothèque (exercices personnels compris).
  const [version, setVersion] = useState(0);

  // Remplacement : le muscle de l'exercice est choisi à l'ouverture, et sa puce passe en premier.
  const muscleDepart = remplace ? (exerciseById(remplace) || {}).muscle || null : null;
  // Chaque ouverture repart d'une recherche vide.
  useEffect(() => {
    if (visible) {
      setQuery('');
      setMuscle(muscleDepart);
      setMine(true);
      setEquip(null);
      setCreer(false);
      setFiche(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- muscleDepart : lu à l'ouverture seulement
  }, [visible]);
  useEffect(() => setMontrees(paquet), [visible, query, muscle, mine, equip, paquet]);

  const named = useMemo(
    () =>
      (mine ? exercisesFor(place) : allExercises())
        .map((ex) => ({
          ex,
          name: exName(ex.id),
          key: norm(
            [exName(ex.id), ...[ex.muscle, ...(ex.also || [])].map(muscleName), t(`muscu.equip_${materielAffiche(ex)}`)].join(' ')
          ),
        }))
        // Les classiques d'abord, puis la bibliothèque étendue.
        .sort((a, b) => (a.ex.biblio ? 1 : 0) - (b.ex.biblio ? 1 : 0) || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version : relecture après une création
    [mine, place, exName, muscleName, t, version]
  );

  // Puces de matériel : seulement ce que la liste contient pour ce muscle (et la puce choisie, pour la retirer).
  const materiels = useMemo(() => {
    const la = new Set(named.filter((x) => !muscle || x.ex.muscle === muscle).map((x) => materielAffiche(x.ex)));
    return MATERIELS.filter((e) => la.has(e) || e === equip);
  }, [named, muscle, equip]);

  const list = useMemo(() => {
    const q = norm(query).trim();
    const mots = q ? q.split(/\s+/) : [];
    const deja = new Set(exclude || []);
    return named.filter(
      (x) =>
        !deja.has(x.ex.id) &&
        (!muscle || x.ex.muscle === muscle) &&
        (!equip || materielAffiche(x.ex) === equip) &&
        mots.every((m) => x.key.includes(m))
    );
  }, [named, query, muscle, equip, exclude]);

  const pick = (id) => {
    onPick(id);
    if (!galerie) onClose();
  };

  // Exercice créé : choisi tout de suite (bibliothèque : de retour à la liste, où il apparaît).
  const created = (id) => {
    setCreer(false);
    setVersion((v) => v + 1);
    if (browse) {
      setMine(false);
      setQuery('');
      setEquip(null);
    } else pick(id);
  };

  if (creer) {
    return (
      <Sheet
        visible={visible}
        onClose={onClose}
        title={t('muscu.mp_crTitre', 'Créer un exercice')}
        full
      >
        <CreerExercice
          nom={query.trim()}
          muscle={muscle}
          onCreated={created}
          onCancel={() => setCreer(false)}
        />
      </Sheet>
    );
  }

  const nbPerso = customExercises().length;
  const creerRow = (
    <TouchableOpacity
      onPress={() => setCreer(true)}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={s.row}
    >
      <View style={[s.rowIcon, s.creerIcon]}>
        <Ionicons name="add" size={22} color={A.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{t('muscu.mp_crTitre', 'Créer un exercice')}</Text>
        <Text style={s.equip} numberOfLines={1}>
          {nbPerso
            ? t('muscu.mp_crPersoN', { count: nbPerso, defaultValue: '{{count}} exercices personnels' })
            : t('muscu.mp_crSub', 'Nom, muscle, matériel : il rejoint la bibliothèque')}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const pris = new Set(choisis || []);
  const onScroll = (e) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    if (contentOffset.y + layoutMeasurement.height * 2 > contentSize.height)
      setMontrees((n) => (n < list.length ? n + paquet : n));
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title || t('muscu.wk_pick_title')}
      full
      footer={galerie ? pied : null}
      defilement={{ onScroll, scrollEventThrottle: 100 }}
    >
      <View style={s.search}>
        <Ionicons name="search" size={18} color={A.faint} style={s.searchIcon} />
        <Field
          {...keyboardDone}
          value={query}
          onChangeText={setQuery}
          placeholder={t('muscu.wk_pick_search')}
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
          on={!muscle && !mine && !equip}
          onPress={() => {
            setMuscle(null);
            setMine(false);
            setEquip(null);
          }}
        />
        {(remplace && muscleDepart
          ? [muscleDepart, ...PUCES.filter((m) => m !== muscleDepart)]
          : PUCES
        ).map((m) => (
          <ChipToggle
            key={m}
            label={muscleName(m)}
            on={muscle === m}
            onPress={() => setMuscle((cur) => (cur === m ? null : m))}
          />
        ))}
      </ScrollView>
      {materiels.length > 1 || equip ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.chips, s.chipsMateriel]}
        >
          {materiels.map((e) => (
            <ChipToggle
              key={e}
              label={t(`muscu.equip_${e}`)}
              on={equip === e}
              onPress={() => setEquip((cur) => (cur === e ? null : e))}
            />
          ))}
        </ScrollView>
      ) : null}
      {galerie ? null : creerRow}
      {list.length && galerie ? (
        <View style={GRILLE}>
          {list.slice(0, montrees).map((x) => {
            const fait = pris.has(x.ex.id);
            return (
              <View key={x.ex.id} style={COLONNE}>
                <ExerciseTile
                  exId={x.ex.id}
                  nom={x.name}
                  detail={t(`muscu.equip_${materielAffiche(x.ex)}`)}
                  onVoir={() => setFiche(x.ex.id)}
                  action={{
                    ton: fait ? 'fait' : 'ajouter',
                    icon: fait ? 'checkmark' : remplace ? 'swap-horizontal' : 'add',
                    label: fait
                      ? t('muscu.co_retirer', 'Retirer')
                      : remplace
                        ? t('muscu.wk_menu_swap')
                        : t('muscu.add', 'Ajouter'),
                    onPress: () => pick(x.ex.id),
                    disabled: plein && !fait,
                  }}
                />
              </View>
            );
          })}
        </View>
      ) : list.length ? (
        list.slice(0, montrees).map((x) => (
          <ExRow
            key={x.ex.id}
            ex={x.ex}
            name={x.name}
            muscle={muscleName(x.ex.muscle)}
            equip={t(`muscu.equip_${materielAffiche(x.ex)}`)}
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
      {galerie && montrees >= list.length ? creerRow : null}
      <View style={{ height: 12 }} />
      {galerie ? (
        <ExerciseDetail
          exId={fiche}
          visible={!!fiche}
          onClose={() => setFiche(null)}
          footer={
            <BlackButton
              white={pris.has(fiche)}
              icon={pris.has(fiche) ? 'close' : remplace ? 'swap-horizontal' : 'add'}
              label={pris.has(fiche) ? t('muscu.co_retirer', 'Retirer') : ajouterLabel}
              disabled={plein && !pris.has(fiche)}
              onPress={() => {
                pick(fiche);
                setFiche(null);
              }}
              height={54}
              style={{ marginTop: ESPACE.m }}
            />
          }
        />
      ) : null}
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
  chipsMateriel: { paddingTop: 0 },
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
  creerIcon: { backgroundColor: A.card, borderWidth: 1, borderColor: A.line },
  rowTitle: { fontSize: 16, fontWeight: '700', color: A.ink },
  rowMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  equip: { fontSize: 12, color: A.muted, marginBottom: 6, flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyTxt: { fontSize: 14, color: A.muted, marginTop: 8, textAlign: 'center' },
}));
