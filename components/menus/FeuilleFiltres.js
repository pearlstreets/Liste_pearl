// Feuille « Filtres » de l'écran Recettes : toutes les anciennes rangées de puces (catégories, repères santé,
// envies, cuisines du monde, « Adapté à mon profil ») réunies, appliquées tout de suite, avec le nombre de
// résultats, « Effacer » et « Voir les recettes ». Aucun filtre retiré, aucun tri ajouté.
import React, { memo } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { CUISINES, visibleGroups } from '../../lib/menus';
import { basculer, compterFiltres } from '../../lib/menus/filtresRecettes';
import { T } from './theme';
import { Chip, PrimaryButton, GhostButton } from './ui';
import { Sheet } from './Sheets';
import useT from './useT';
import { creerStyles } from '../ui/apparence';

// Groupes calculés au build (sans groupe vide), comme l'ancienne rangée.
const GROUPES = visibleGroups();
export const ENVIES = ['leger', 'economique', 'enfants', 'batch', 'sans-cuisson'];
// Temps maximal (minutes) : « Rapide » ou « Moins de 30 min », une seule à la fois.
export const TEMPS = [
  { max: 20, label: 'discover.quick20' },
  { max: 30, label: 'discover.under30' },
];

const Section = memo(function Section({ titre, children }) {
  return (
    <View style={s.section}>
      {titre ? <Text style={s.titre}>{titre}</Text> : null}
      <View style={s.wrap}>{children}</View>
    </View>
  );
});

/**
 * filtres / onChange : objet de lib/menus/filtresRecettes. mine / onMine : « Adapté à mon profil » (gardé
 * tel quel par « Effacer »). total : nombre de résultats (null : inconnu).
 */
export default memo(function FeuilleFiltres({
  filtres,
  onChange,
  mine,
  onMine,
  total,
  onClear,
  onClose,
}) {
  const t = useT();
  const f = filtres || {};
  const tags = Array.isArray(f.tags) ? f.tags : [];
  const set = (kind, value) => onChange(basculer(f, kind, value));
  const n = compterFiltres(f);
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={s.tete}>
        <Text style={s.grand} accessibilityRole="header">
          {t('discover.filters.title', 'Filtres')}
        </Text>
        {typeof total === 'number' ? (
          <Text style={s.compte}>
            {t('discover.filters.count', { n: total, defaultValue: 'Résultats : {{n}}' })}
          </Text>
        ) : null}
      </View>
      <ScrollView
        style={s.defile}
        contentContainerStyle={{ paddingBottom: 8 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Section>
          <Chip
            small
            icon={mine ? 'checkmark' : 'options-outline'}
            label={t('discover.mine')}
            on={mine}
            onPress={() => onMine(!mine)}
          />
        </Section>
        {GROUPES.length ? (
          <Section titre={t('discover.filters.groups', 'Catégories')}>
            {GROUPES.map((g) => (
              <Chip
                small
                key={g}
                label={t(`group.${g}`)}
                on={f.group === g}
                onPress={() => set('group', g)}
              />
            ))}
          </Section>
        ) : null}
        <Section titre={t('discover.filters.health', 'Envies')}>
          <Chip
            small
            label={t('discover.balanced')}
            on={!!f.balanced}
            onPress={() => set('balanced')}
          />
          {TEMPS.map((x) => (
            <Chip
              small
              key={x.max}
              label={t(x.label)}
              on={f.maxTime === x.max}
              onPress={() => set('maxTime', x.max)}
            />
          ))}
          <Chip
            small
            label={t('discover.plentyVeg')}
            on={!!f.plentyVeg}
            onPress={() => set('plentyVeg')}
          />
          {ENVIES.map((x) => (
            <Chip
              small
              key={x}
              label={t(`tags.${x}`)}
              on={tags.includes(x)}
              onPress={() => set('tag', x)}
            />
          ))}
        </Section>
        <Section titre={t('discover.cuisinesTitle')}>
          {CUISINES.map((x) => (
            <Chip
              small
              key={x}
              label={t(`discover.cuisines.${x}`)}
              on={f.cuisine === x}
              onPress={() => set('cuisine', x)}
            />
          ))}
        </Section>
      </ScrollView>
      <View style={s.pied}>
        <PrimaryButton label={t('discover.filters.show', 'Voir les résultats')} onPress={onClose} />
        {n > 0 ? (
          <GhostButton icon="close-circle-outline" label={t('common.clear')} onPress={onClear} />
        ) : null}
      </View>
    </Sheet>
  );
});

const s = creerStyles(() => ({
  tete: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  grand: { fontSize: 20, fontWeight: '700', color: T.ink },
  compte: { fontSize: 14, fontWeight: '600', color: T.muted, marginLeft: 12 },
  defile: { flexGrow: 0, flexShrink: 1 },
  section: { marginTop: 12 },
  titre: { fontSize: 15, fontWeight: '600', color: T.ink, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  pied: { marginTop: 12 },
}));
