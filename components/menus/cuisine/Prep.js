// Préparation avant de cuisiner : photo, durée, personnes, nombre d'étapes, ce qu'il faut prévoir (four,
// feu, repos, minuteurs) et les ingrédients à cocher (sortis du placard). Un seul grand bouton : C'est parti.
import React, { useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { TAILLES, RAYON } from '../theme';
import { creerStyles } from '../../ui/apparence';
import RecipeVisual, { IngredientThumb } from '../RecipeVisual';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { Entete, Bouton, useBas, toucher, C } from './ui';
import { jouerSon } from '../../../lib/natif/sons';
import { phraseDuree } from '../../../lib/menus/duree';

const ICONES = {
  four: 'flame-outline',
  feu: 'bonfire-outline',
  repos: 'hourglass-outline',
  minuteur: 'timer-outline',
};

export default function Prep({
  t,
  recipe,
  titre,
  personnes,
  dureeMin,
  nEtapes,
  lignes,
  prevoir,
  onCommencer,
  onFermer,
}) {
  const bas = useBas();
  const [faits, setFaits] = useState(() => new Set());
  const fRef = useRef(faits);
  fRef.current = faits;
  const cocher = useCallback((i) => {
    toucher('coche');
    // ingrédient coché : petit « plop » (rien en décochant)
    if (!fRef.current.has(i)) jouerSon('plop');
    setFaits((cur) => {
      const n = new Set(cur);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  }, []);
  const libelle = (p) => {
    if (p.cle === 'four')
      return p.temp ? t('cook.v2.prep.ovenTemp', { temp: p.temp }) : t('cook.v2.prep.oven');
    if (p.cle === 'repos')
      return p.min
        ? phraseDuree(t, 'cook.v2.prep.restMin', 'duree.reposPrep', { min: p.min })
        : t('cook.v2.prep.rest');
    if (p.cle === 'feu') return t('cook.v2.prep.stove');
    return t('cook.v2.prep.timers');
  };
  const n = (lignes || []).length;
  const tout = n > 0 && faits.size >= n;

  return (
    <View style={{ flex: 1 }}>
      <Entete titre={titre} onFermer={onFermer} labelFermer={t('cook.quit')} />
      <ScrollView contentContainerStyle={s.corps} showsVerticalScrollIndicator={false}>
        <RecipeVisual recipe={recipe} height={180} radius={RAYON.carte} />
        <View style={s.meta}>
          {dureeMin > 0 ? (
            <View style={s.metaCase}>
              <Ionicons name="time-outline" size={20} color={C.vert} />
              <Text style={s.metaTxt} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {phraseDuree(t, 'cook.v2.meta.min', 'duree.valeur', { min: dureeMin })}
              </Text>
            </View>
          ) : null}
          {personnes > 0 ? (
            <View style={s.metaCase}>
              <Ionicons name="people-outline" size={20} color={C.vert} />
              <Text style={s.metaTxt} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {t('cook.k.forPersons', { count: personnes })}
              </Text>
            </View>
          ) : null}
          {nEtapes > 0 ? (
            <View style={s.metaCase}>
              <Ionicons name="list-outline" size={20} color={C.vert} />
              <Text style={s.metaTxt} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {t('cook.v2.meta.steps', { count: nEtapes })}
              </Text>
            </View>
          ) : null}
        </View>

        {prevoir && prevoir.length ? (
          <>
            <Text style={s.section} accessibilityRole="header">
              {t('cook.v2.prep.ahead')}
            </Text>
            <View style={s.puces}>
              {prevoir.map((p) => (
                <View key={p.cle} style={s.puce}>
                  <Ionicons
                    name={ICONES[p.cle] || 'ellipse-outline'}
                    size={16}
                    color={C.texte}
                    style={{ marginEnd: 6 }}
                  />
                  <Text style={s.puceTxt} numberOfLines={1}>
                    {libelle(p)}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {n ? (
          <>
            <View style={s.sectionRang}>
              <Text style={[s.section, { flex: 1 }]} accessibilityRole="header">
                {t('recipe.ingredients')}
              </Text>
              <Text style={[s.compte, tout && { color: C.vert }]} numberOfLines={1}>
                {t('cook.v2.prep.ready', { n: faits.size, total: n })}
              </Text>
            </View>
            <TexteEquilibre style={s.aide}>{t('cook.v2.prep.tickHint')}</TexteEquilibre>
            {lignes.map((l, i) => {
              const ok = faits.has(i);
              return (
                <TouchableOpacity
                  key={`${l.key}-${i}`}
                  style={[s.ligne, ok && s.ligneOk]}
                  onPress={() => cocher(i)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: ok }}
                  activeOpacity={0.8}
                >
                  <IngredientThumb ingKey={l.key} size={36} style={{ marginEnd: 12 }} />
                  <Text style={[s.ligneTxt, ok && s.ligneTxtOk]} numberOfLines={2}>
                    {l.qte ? <Text style={[s.qte, ok && s.ligneTxtOk]}>{l.qte} </Text> : null}
                    {l.nom}
                  </Text>
                  <View style={[s.coche, ok && s.cocheOk]}>
                    {ok ? <Ionicons name="checkmark" size={18} color={MARCHE.surAccent} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </>
        ) : null}
      </ScrollView>
      <View style={[s.pied, { paddingBottom: bas }]}>
        <Bouton grand icone="play" label={t('cook.v2.prep.start')} onPress={onCommencer} />
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  corps: { paddingHorizontal: TAILLES.marge, paddingTop: 4, paddingBottom: 24 },
  meta: { flexDirection: 'row', marginTop: 16, marginHorizontal: -4 },
  metaCase: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
    borderRadius: RAYON.bouton,
    paddingVertical: 12,
    paddingHorizontal: 6,
    marginHorizontal: 4,
  },
  metaTxt: { fontSize: 14, fontWeight: '600', color: C.texte, marginTop: 6, textAlign: 'center' },
  section: {
    fontSize: 17,
    fontWeight: '700',
    color: C.texte,
    marginTop: 24,
    marginBottom: 10,
    textAlign: 'left',
  },
  sectionRang: { flexDirection: 'row', alignItems: 'baseline' },
  compte: { fontSize: 14, fontWeight: '600', color: C.second, marginStart: 8 },
  aide: { fontSize: 13, color: C.second, marginTop: -4, marginBottom: 10, textAlign: 'left' },
  puces: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  puce: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.doux,
    borderRadius: RAYON.pilule,
    paddingHorizontal: 14,
    height: 36,
    margin: 4,
    maxWidth: '100%',
  },
  puceTxt: { fontSize: 14, fontWeight: '600', color: C.texte, flexShrink: 1 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RAYON.bouton,
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
    marginBottom: 8,
  },
  ligneOk: { backgroundColor: C.doux, borderColor: C.doux },
  ligneTxt: { flex: 1, fontSize: 16, color: C.texte, textAlign: 'left' },
  ligneTxtOk: { color: C.second, textDecorationLine: 'line-through' },
  qte: { fontWeight: '700', color: C.vert },
  coche: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: C.contour,
    alignItems: 'center',
    justifyContent: 'center',
    marginStart: 12,
  },
  cocheOk: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  pied: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.filet,
    backgroundColor: MARCHE.bg,
  },
}));
