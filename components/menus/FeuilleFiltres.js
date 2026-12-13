// Feuille « Filtres » de l'écran Recettes : toutes les anciennes rangées de puces (catégories, repères santé,
// envies, cuisines du monde, « Adapté à mon profil ») réunies, appliquées tout de suite, avec le nombre de
// résultats, « Effacer » et « Voir les recettes », plus le tri (pertinence, prix, temps, protéines) et le budget
// par portion, les calories et les protéines. Fermeture : croix de
// l'en-tête, « Voir les résultats », toucher le voile ou la poignée, glisser la poignée vers le bas.
import React, { memo } from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { CUISINES, visibleGroups } from '../../lib/menus';
import {
  basculer,
  compterFiltres,
  COUTS_PORTION,
  KCALS_PORTION,
  PROTEINES_PORTION,
  TRIS,
} from '../../lib/menus/filtresRecettes';
import { formatEur } from '../../lib/menus/pricing';
import { T } from './theme';
import { Chip, PrimaryButton, GhostButton, RoundIcon } from './ui';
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
  lang,
  onClear,
  onClose,
}) {
  const t = useT();
  const f = filtres || {};
  const tags = Array.isArray(f.tags) ? f.tags : [];
  const set = (kind, value) => onChange(basculer(f, kind, value));
  const n = compterFiltres(f);
  // Liste des puces bornée : la feuille ne couvre jamais tout l'écran, le voile reste visible au-dessus
  // (touché, il ferme) et la poignée ne se colle pas sous l'en-tête de Menus.
  const hauteurMax = Math.max(220, Math.round(useWindowDimensions().height * 0.45));
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={s.tete}>
        <View style={s.teteTxt}>
          <Text style={s.grand} accessibilityRole="header" numberOfLines={1}>
            {t('discover.filters.title', 'Filtres')}
          </Text>
          {typeof total === 'number' ? (
            <Text style={s.compte} numberOfLines={1}>
              {t('discover.filters.count', { n: total, defaultValue: 'Résultats : {{n}}' })}
            </Text>
          ) : null}
        </View>
        <RoundIcon name="close" onPress={onClose} label={t('common.close')} size={36} bg={T.subtle} />
      </View>
      <ScrollView
        style={[s.defile, { maxHeight: hauteurMax }]}
        contentContainerStyle={{ paddingBottom: 8 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Section titre={t('nReglages.filtres.trierPar', 'Trier par')}>
          {TRIS.map((x) => (
            <Chip
              small
              key={x}
              label={t(`nReglages.filtres.tri.${x}`, x)}
              on={(TRIS.includes(f.tri) ? f.tri : 'pertinence') === x}
              onPress={() => set('tri', x)}
            />
          ))}
        </Section>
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
        <Section titre={t('nReglages.filtres.budgetNutrition', 'Budget et nutrition')}>
          {COUTS_PORTION.map((x) => (
            <Chip
              small
              key={`c${x}`}
              label={t('nReglages.filtres.coutMax', {
                montant: formatEur(x, lang),
                defaultValue: '≤ {{montant}} / portion',
              })}
              on={f.maxCost === x}
              onPress={() => set('maxCost', x)}
            />
          ))}
          {KCALS_PORTION.map((x) => (
            <Chip
              small
              key={`k${x}`}
              label={t('nReglages.filtres.kcalMax', { n: x, defaultValue: '≤ {{n}} kcal' })}
              on={f.maxKcal === x}
              onPress={() => set('maxKcal', x)}
            />
          ))}
          {PROTEINES_PORTION.map((x) => (
            <Chip
              small
              key={`p${x}`}
              label={t('nReglages.filtres.protMin', { n: x, defaultValue: '≥ {{n}} g protéines' })}
              on={f.minProtein === x}
              onPress={() => set('minProtein', x)}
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
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  teteTxt: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', marginRight: 12 },
  grand: { flexShrink: 0, fontSize: 20, fontWeight: '700', color: T.ink },
  compte: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: T.muted, marginLeft: 12 },
  defile: { flexGrow: 0, flexShrink: 1 },
  section: { marginTop: 12 },
  titre: { fontSize: 15, fontWeight: '600', color: T.ink, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  pied: { marginTop: 12 },
}));
