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

const Repere = memo(function Repere({ icone, valeur, nom, cible }) {
  const rangee = useRangeeSens();
  return (
    <View style={[s.repere, rangee]} accessible accessibilityLabel={[nom, valeur, cible].filter(Boolean).join(', ')}>
      <View style={s.icone}>
        <Ionicons name={icone} size={17} color={A.ink} />
      </View>
      <View style={s.textes}>
        <Text style={s.valeur} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
          {valeur}
        </Text>
        <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>
          {cible || nom}
        </Text>
      </View>
    </View>
  );
});

export default memo(function ApportsJour({ jour, t }) {
  const rangee = useRangeeSens();
  const a = apportsDuJour(jour);
  if (!a) return null;
  const kcal = (n) => `${n} ${t('kcal')}`;
  const gram = (n) => t('fiche.nutri.gram', { n });
  if (a.lignes)
    return (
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
    );
  return (
    <View>
      <View style={[s.reperes, rangee]}>
        <Repere
          icone="flame-outline"
          valeur={kcal(a.kcal)}
          nom={t('muscu.export_kcal')}
          cible={a.cibleKcal ? t('muscu.av_st_goal', { n: a.cibleKcal }) : ''}
        />
        <Repere
          icone="barbell-outline"
          valeur={gram(a.protein)}
          nom={t('suivi.proteines')}
          cible={
            a.cibleProtein ? `${t('suivi.proteines')}, ${t('muscu.av_st_goal', { n: gram(a.cibleProtein) })}` : ''
          }
        />
      </View>
      <Text style={s.note} maxFontSizeMultiplier={MAX_FONT}>
        {a.foyer ? t('parcours.bar.foyer') : t('recipe.nutrition')}
      </Text>
    </View>
  );
});

const Mesure = memo(function Mesure({ valeur, cible }) {
  return (
    <View style={s.mesure}>
      <Text style={s.mesureTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {valeur}
      </Text>
      {cible ? (
        <Text style={s.nom} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
          {cible}
        </Text>
      ) : null}
    </View>
  );
});

const s = creerStyles(() => ({
  reperes: { flexDirection: 'row', gap: 8 },
  repere: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RAYON.carte,
    backgroundColor: MARCHE.subtle,
  },
  icone: {
    width: 34,
    height: 34,
    borderRadius: 17,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: A.card,
  },
  textes: { flex: 1, minWidth: 0 },
  valeur: { fontSize: 16, fontWeight: '800', color: A.ink, fontVariant: ['tabular-nums'] },
  nom: { fontSize: 12, fontWeight: '600', color: A.muted, marginTop: 1 },
  note: { fontSize: 12, color: A.muted, marginTop: 6 },
  liste: { borderRadius: RAYON.carte, backgroundColor: MARCHE.subtle, paddingHorizontal: 12 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  trait: { borderTopWidth: 1, borderTopColor: A.line },
  personne: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: A.ink },
  mesure: { flex: 1.2, minWidth: 0 },
  mesureTxt: { fontSize: 13, fontWeight: '700', color: A.ink, fontVariant: ['tabular-nums'] },
}));
