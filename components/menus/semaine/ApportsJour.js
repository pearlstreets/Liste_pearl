// Apports du jour choisi (« Mes repas ») : deux repères lisibles, calories et protéines, avec l'objectif quand il
// est connu. Plusieurs personnes renseignées : une ligne par personne ; au-delà de 4, le total du foyer.
import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, RAYON } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { A, MAX_FONT, useRangeeSens } from '../muscu/kit';

/**
 * Ce qu'il faut afficher pour un jour de dayTotals : null (rien à dire), des lignes (une par personne) ou un
 * seul couple de chiffres (`foyer` : total du foyer, sinon par personne).
 */
export function apportsDuJour(jour) {
  if (!jour || !(jour.meals > 0)) return null;
  const membres = Array.isArray(jour.members) ? jour.members : [];
  if (membres.length > 1 && membres.length <= 4) return { lignes: membres };
  const src = membres.length === 1 ? membres[0] : membres.length > 4 ? jour.household : null;
  if (src)
    return {
      foyer: membres.length > 4,
      kcal: src.kcal,
      protein: src.protein,
      cibleKcal: src.targetKcal || 0,
      cibleProtein: src.targetProtein || 0,
    };
  return {
    foyer: false,
    kcal: jour.kcal,
    protein: jour.protein,
    cibleKcal: (jour.target && jour.target.kcal) || 0,
    cibleProtein: (jour.target && jour.target.protein) || 0,
  };
}

// Un chiffre du jour : icône et valeur, avec l'objectif en gris quand il est connu (« 880 / 1200 kcal »).
const Repere = memo(function Repere({ icone, valeur, a11y }) {
  const rangee = useRangeeSens();
  return (
    <View style={[s.repere, rangee]} accessible accessibilityLabel={a11y}>
      <Ionicons name={icone} size={16} color={A.ink} />
      <Text style={s.valeur} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {valeur}
      </Text>
    </View>
  );
});

const Mesure = memo(function Mesure({ valeur, cible }) {
  return (
    <View style={s.mesure}>
      <Text style={s.valeur} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {valeur}
      </Text>
      {cible ? (
        <Text style={s.cible} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
          {cible}
        </Text>
      ) : null}
    </View>
  );
});

/** Ligne du jour choisi : son nom, puis calories et protéines. */
export default memo(function ApportsJour({ titre, jour, t }) {
  const rangee = useRangeeSens();
  const a = apportsDuJour(jour);
  const kcal = (n) => `${n} ${t('kcal')}`;
  const gram = (n) => t('fiche.nutri.gram', { n });
  const sur = (n, cible, unite) => (cible ? `${n} / ${unite(cible)}` : unite(n));
  const nom = a && a.foyer ? t('parcours.bar.foyer') : t('recipe.nutrition');
  return (
    <View style={s.bloc}>
      <View style={[s.tete, rangee]}>
        <Text style={s.titre} numberOfLines={1} accessibilityRole="header">
          {titre}
        </Text>
        {a && !a.lignes ? (
          <View style={[s.reperes, rangee]}>
            <Repere
              icone="flame-outline"
              valeur={sur(a.kcal, a.cibleKcal, kcal)}
              a11y={`${nom} : ${sur(a.kcal, a.cibleKcal, kcal)}`}
            />
            <Repere
              icone="barbell-outline"
              valeur={sur(a.protein, a.cibleProtein, gram)}
              a11y={`${t('suivi.proteines')} : ${sur(a.protein, a.cibleProtein, gram)}`}
            />
          </View>
        ) : null}
      </View>
      {a && a.lignes ? (
        <View style={s.liste}>
          {a.lignes.map((p, i) => (
            <View key={p.id || i} style={[s.ligne, rangee, i > 0 && s.trait]}>
              <Text style={s.personne} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {(p.name || '').trim() || t('nutri.person', { n: p.n })}
              </Text>
              <Mesure valeur={kcal(p.kcal)} cible={p.targetKcal ? t('muscu.av_st_goal', { n: p.targetKcal }) : ''} />
              <Mesure
                valeur={t('muscu.td_protein', { n: p.protein })}
                cible={p.targetProtein ? t('muscu.av_st_goal', { n: gram(p.targetProtein) }) : ''}
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  bloc: { marginTop: 16, marginBottom: 10 },
  tete: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 2,
  },
  titre: { flexShrink: 1, fontSize: 20, fontWeight: '800', letterSpacing: -0.2, lineHeight: 28, color: A.ink },
  reperes: { flexDirection: 'row', alignItems: 'center', columnGap: 14 },
  repere: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  valeur: { fontSize: 13, fontWeight: '700', color: A.ink, fontVariant: ['tabular-nums'] },
  cible: { fontSize: 12, fontWeight: '500', color: A.muted, marginTop: 1 },
  liste: { borderRadius: RAYON.petit, backgroundColor: MARCHE.subtle, paddingHorizontal: 12, marginTop: 8 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  trait: { borderTopWidth: 1, borderTopColor: A.line },
  personne: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: A.ink },
  mesure: { flex: 1.2, minWidth: 0 },
}));
