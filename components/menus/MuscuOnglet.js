// Onglet Muscu du bas (à droite de Menus) : la section Muscu, sortie du segment de Menus. Mêmes données que
// Menus (MenusPartage : un seul fournisseur) ; la roue des réglages Muscu est dans l'en-tête de MuscuScreen. Une recette
// ouverte depuis Muscu (Nutrition) s'ouvre par-dessus cet onglet ; « Composer » (OUVRIR_SEGMENT) ouvre Menus
// sur le bon segment.
import React, { useCallback, useEffect, useState } from 'react';
import { View, BackHandler, StyleSheet, DeviceEventEmitter } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { T } from './theme';
import { ErrorBox, Loading } from './ui';
import { useMenus } from './MenusContext';
import { AvecMenus } from './MenusPartage';
import useT from './useT';
import MuscuScreen from './MuscuScreen';
import RecipeScreen from './RecipeScreen';
import CookMode from './CookMode';
import RecipeEditScreen from './RecipeEditScreen';
import { OUVRIR_SEGMENT } from '../../lib/menus/suivi';
import { creerStyles } from '../ui/apparence';
import { useEcran } from '../../services/ecransUsage';

const ECRANS_DESSUS = { recipe: 'recette', cook: 'cuisine', recipeEdit: 'recette_modif' };

function Contenu({ navigation, route }) {
  const t = useT();
  const m = useMenus();
  const focused = useIsFocused();
  const [stack, setStack] = useState([]); // {type:'recipe',id,mealKey} | {type:'cook',id,persons} | {type:'recipeEdit',id}
  const dessusUsage = stack.length ? ECRANS_DESSUS[stack[stack.length - 1].type] : null;
  useEcran(dessusUsage, !!dessusUsage, 'muscu');
  const push = useCallback((x) => setStack((s) => [...s, x]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const openRecipe = useCallback((id, mealKey) => push({ type: 'recipe', id, mealKey }), [push]);
  const openCook = useCallback(
    (id, persons, opts) =>
      push({ type: 'cook', id, persons, pasAPas: !!(opts && opts.pasAPas) }),
    [push]
  );
  const openEdit = useCallback((id) => push({ type: 'recipeEdit', id: id || null }), [push]);
  // Plus de page plein écran « Voir tout mon suivi » ni « Tableau de suivi » : le suivi vit dans le volet
  // Aujourd'hui (jours passés aux flèches ‹ ›) et les graphiques dans le volet Progrès.
  // Volet demandé ({ volet, n }) : paramètres de la route (allerA(navigation, 'muscu', { volet, n })) ou ancien
  // segment 'today' émis par un écran.
  const [voletDemande, setVoletDemande] = useState(null);
  const voletParam = route && route.params ? route.params.volet : undefined;
  const voletNonce = route && route.params ? route.params.n : undefined;
  useEffect(() => {
    if (typeof voletParam !== 'string' || !voletParam) return;
    setStack([]);
    setVoletDemande({ volet: voletParam, n: voletNonce });
  }, [voletParam, voletNonce]);

  // Fiche d'exercice demandée (recherche globale via Menus : navigate('muscu', { exo, n })) : s'ouvre
  // par-dessus Muscu (ExerciseDetail de MuscuScreen).
  const [exoAOuvrir, setExoAOuvrir] = useState(null);
  const exoParam = route && route.params ? route.params.exo : undefined;
  useEffect(() => {
    if (exoParam === undefined || exoParam === null || exoParam === '') return;
    setStack([]);
    setExoAOuvrir(exoParam);
  }, [exoParam, voletNonce]);
  const fermerExo = useCallback(() => setExoAOuvrir(null), []);

  // Segment de Menus demandé depuis Muscu (« Composer » de Nutrition : Ma semaine) : l'onglet Menus s'ouvre
  // sur ce segment (Menus pas encore monté compris, la demande passe par les paramètres de sa route).
  useEffect(() => {
    if (!focused) return undefined;
    const sub = DeviceEventEmitter.addListener(OUVRIR_SEGMENT, (e) => {
      const x = e && e.tab;
      if (typeof x !== 'string' || !x) return;
      // Ancien segment « Aujourd'hui » : il vit ici (volet Aujourd'hui), Menus n'est pas ouvert.
      if (x === 'today') {
        setStack([]);
        setVoletDemande({ volet: 'aujourdhui', n: Date.now() });
        return;
      }
      // « muscu » : Muscu est déjà affiché, Menus le gère aussi ; ne pas renvoyer vers Menus (va-et-vient).
      if (x === 'muscu') return;
      try {
        navigation.navigate('menus', { segment: x, n: Date.now() });
      } catch {}
    });
    return () => sub.remove();
  }, [focused, navigation]);

  useEffect(() => {
    if (!focused || !stack.length) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Édition d'une recette : RecipeEditScreen gère lui-même le retour (confirmation seulement si le
      // brouillon a changé). Laissé passer ici, sinon le brouillon serait fermé sans confirmation.
      const dessus = stack[stack.length - 1];
      if (dessus && dessus.type === 'recipeEdit') return false;
      pop();
      return true;
    });
    return () => sub.remove();
  }, [focused, stack, pop]);

  if (m && m.loadError) {
    return (
      <View style={s.fill}>
        <ErrorBox text={t('week.error')} onRetry={m.reload} />
      </View>
    );
  }
  if (!m || !m.ready) {
    return (
      <View style={s.fill}>
        <Loading />
      </View>
    );
  }
  // Pas de présentation de Menus ici : MuscuScreen ouvre son propre démarrage (muscu/Onboarding) tant que la
  // section n'est pas commencée ; la fiche reprend le foyer de Menus quand il existe.

  const top = stack[stack.length - 1];
  return (
    <View style={s.fill}>
      <View style={s.fill}>
        <MuscuScreen
          onOpenRecipe={openRecipe}
          voletDemande={voletDemande}
          exoAOuvrir={exoAOuvrir}
          onFermerExo={fermerExo}
          couvert={!!top}
        />
      </View>
      {top ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: T.bg }]}>
          {top.type === 'recipe' ? (
            <RecipeScreen
              key={`${top.id}|${top.mealKey || ''}`}
              id={top.id}
              mealKey={top.mealKey}
              version={top.version}
              onVersionChoisie={(version) =>
                setStack((p) => [...p.slice(0, -1), { ...p[p.length - 1], version }])
              }
              onClose={pop}
              onCook={openCook}
              onEdit={openEdit}
              onOpenRecipe={(rid) => openRecipe(rid)}
              navigation={navigation}
            />
          ) : null}
          {top.type === 'cook' ? <CookMode id={top.id} persons={top.persons} pasAPas={top.pasAPas} onClose={pop} /> : null}
          {top.type === 'recipeEdit' ? <RecipeEditScreen id={top.id} onClose={pop} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export default function MuscuOnglet({ navigation, route }) {
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <AvecMenus>
        <Contenu navigation={navigation} route={route} />
      </AvecMenus>
    </SafeAreaView>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: T.bg },
  fill: { flex: 1 },
}));
