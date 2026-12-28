// Menus par fête : la liste des fêtes (la plus proche d'abord), puis pour une fête un repas complet proposé
// (apéritif, entrée, plat, dessert) et toutes ses recettes rangées par moment du repas.
import React, { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, SectionList, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { eligibleRecipes } from '../../lib/menus';
import {
  FETE_ICONE,
  ROLES_REPAS,
  fetesTriees,
  joursAvant,
  presDeChezSoi,
  recettesDeFete,
  repasDeFete,
} from '../../lib/menus/fetes';
import { dureeTexte } from '../../lib/menus/duree';
import { T, TAILLES, RAYON } from './theme';
import { MARCHE, rondNav, ICONE_NAV } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { useGlisserPourFermer, ZoneFermer } from '../ui/GlisserPourFermer';
import { Empty, GhostButton, Pastille } from './ui';
import RecipeVisual from './RecipeVisual';
import { useMenus } from './MenusContext';
import useT from './useT';

const BIENTOT = 30; // jours : la fête porte la pastille « Bientôt »
// Repas tiré par fête, gardé le temps de l'ouverture de l'app : revenir d'une recette retrouve le même.
const TIRAGES = {};

const AddToWeekSheet = (props) => {
  const Feuille = require('./MonthScreen').AddToWeekSheet;
  return <Feuille {...props} />;
};

function Entete({ titre, onClose, retour, t, glisser }) {
  const label = t(retour ? 'common.back' : 'common.close');
  return (
    <>
      <ZoneFermer glisser={glisser} label={label} style={s.zoneFermer} />
      <View style={s.top}>
        <TouchableOpacity
          onPress={onClose}
          style={[s.x, rondNav()]}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <Ionicons name={retour ? 'chevron-back' : 'close'} size={ICONE_NAV} color={MARCHE.ink} />
        </TouchableOpacity>
        <Text style={s.topTitle} numberOfLines={1} accessibilityRole="header">
          {titre}
        </Text>
        <View style={s.x} />
      </View>
    </>
  );
}

const LigneFete = memo(function LigneFete({ id, nom, bientot, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(id)}
      style={s.fete}
      accessibilityRole="button"
      accessibilityLabel={bientot ? `${nom}, ${bientot}` : nom}
    >
      <View style={s.rond}>
        <Ionicons name={FETE_ICONE[id] || 'sparkles'} size={20} color={T.brandDark} />
      </View>
      <Text style={s.feteNom} numberOfLines={2}>
        {nom}
      </Text>
      {bientot ? <Pastille label={bientot} ton="accent" style={s.pastille} /> : null}
      <Ionicons name="chevron-forward" size={20} color={T.faint} style={s.chevron} />
    </TouchableOpacity>
  );
});

const LigneRecette = memo(function LigneRecette({
  recipe,
  titre,
  kicker,
  meta,
  onPress,
  onAjouter,
  ajouterLabel,
}) {
  return (
    <View style={s.ligne}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => onPress(recipe.id)}
        style={s.ligneBtn}
        accessibilityRole="button"
        accessibilityLabel={kicker ? `${kicker}, ${titre}` : titre}
      >
        <View style={s.photo}>
          <RecipeVisual recipe={recipe} height={64} radius={14} />
        </View>
        <View style={s.corps}>
          {kicker ? (
            <Text style={s.kicker} numberOfLines={1}>
              {kicker}
            </Text>
          ) : null}
          <Text style={s.titre} numberOfLines={2}>
            {titre}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => onAjouter(recipe)}
        style={s.ajouter}
        accessibilityRole="button"
        accessibilityLabel={ajouterLabel}
      >
        <Ionicons name="calendar-outline" size={24} color={T.faint} />
      </TouchableOpacity>
    </View>
  );
});

function Fete({ fete, onOpenRecipe }) {
  const t = useT();
  const { recettesCuisinees, ingredients, profile, texts, lang } = useMenus();
  const [tirage, setTirage] = useState(TIRAGES[fete] || 0);
  const [ajout, setAjout] = useState(null);
  // Régimes et allergies du foyer respectés ; le temps maximal de la semaine ne compte pas un jour de fête.
  const sections = useMemo(() => {
    const toutes = recettesDeFete(fete, (id) => recettesCuisinees.get(id));
    const liste = toutes.flatMap((x) => x.recettes);
    const ok = new Set(
      eligibleRecipes({
        recipes: liste,
        ingredients,
        profile: { ...(profile || {}), maxTimeMin: 0 },
      }).all.map((r) => r.id)
    );
    return toutes
      .map((x) => ({
        ...x,
        recettes: presDeChezSoi(
          x.recettes.filter((r) => ok.has(r.id)),
          lang
        ),
      }))
      .filter((x) => x.recettes.length);
  }, [fete, recettesCuisinees, ingredients, profile, lang]);
  const repas = useMemo(() => repasDeFete(sections, tirage), [sections, tirage]);
  const changeable = sections.some((x) => ROLES_REPAS.includes(x.role) && x.recettes.length > 1);
  const changer = useCallback(() => {
    TIRAGES[fete] = tirage + 1;
    setTirage(tirage + 1);
  }, [fete, tirage]);
  const ligne = (r, kicker) => (
    <LigneRecette
      recipe={r}
      titre={texts.recipeTitle(r.id)}
      kicker={kicker}
      meta={dureeTexte(t, r.timeMin)}
      onPress={onOpenRecipe}
      onAjouter={setAjout}
      ajouterLabel={t('month.addTitle')}
    />
  );
  return (
    <>
      <SectionList
        sections={sections.map((x) => ({ key: x.role, data: x.recettes }))}
        keyExtractor={(r) => r.id}
        stickySectionHeadersEnabled={false}
        initialNumToRender={8}
        contentContainerStyle={s.scroll}
        ListHeaderComponent={
          repas.length > 1 ? (
            <View style={s.repas}>
              <Text style={s.repasTitre} accessibilityRole="header">
                {t('fetes.repas')}
              </Text>
              {repas.map((x) => (
                <View key={x.role}>{ligne(x.recette, t(`fetes.role.${x.role}`))}</View>
              ))}
              {changeable ? (
                <GhostButton icon="refresh" label={t('fetes.autre')} onPress={changer} />
              ) : null}
            </View>
          ) : null
        }
        ListEmptyComponent={
          <Empty
            icon="restaurant-outline"
            title={t('fetes.videTitre')}
            text={t('fetes.videTexte')}
          />
        }
        renderSectionHeader={({ section }) => (
          <Text style={s.section} accessibilityRole="header">
            {t(`fetes.roles.${section.key}`)}
          </Text>
        )}
        renderItem={({ item }) => ligne(item)}
      />
      {ajout ? <AddToWeekSheet recipe={ajout} onClose={() => setAjout(null)} /> : null}
    </>
  );
}

export default function FetesScreen({ fete, onOpenFete, onOpenRecipe, onClose }) {
  const t = useT();
  const glisser = useGlisserPourFermer(onClose);
  const liste = useMemo(() => (fete ? [] : fetesTriees()), [fete]);
  return (
    <View style={s.root}>
      <Entete
        titre={fete ? t(`fetes.nom.${fete}`) : t('fetes.titre')}
        onClose={onClose}
        retour={!!fete}
        t={t}
        glisser={glisser}
      />
      {fete ? (
        <Fete key={fete} fete={fete} onOpenRecipe={onOpenRecipe} />
      ) : (
        <FlatList
          data={liste}
          keyExtractor={(x) => x}
          contentContainerStyle={s.scroll}
          ListHeaderComponent={<TexteEquilibre style={s.intro}>{t('fetes.intro')}</TexteEquilibre>}
          renderItem={({ item }) => (
            <LigneFete
              id={item}
              nom={t(`fetes.nom.${item}`)}
              bientot={joursAvant(item) <= BIENTOT ? t('fetes.bientot') : null}
              onPress={onOpenFete}
            />
          )}
        />
      )}
    </View>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: T.bg },
  zoneFermer: { minHeight: 20, paddingTop: 6, paddingBottom: 2 },
  pastille: { alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '700', color: T.ink },
  x: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { paddingHorizontal: TAILLES.marge, paddingBottom: 32, flexGrow: 1 },
  intro: {
    fontSize: 15,
    lineHeight: 22,
    color: T.muted,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 16,
  },
  fete: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  rond: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feteNom: {
    flex: 1,
    marginHorizontal: 12,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '700',
    color: T.ink,
  },
  chevron: { marginLeft: 8 },
  repas: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 8,
  },
  repasTitre: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: T.ink, marginBottom: 4 },
  section: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: T.ink,
    marginTop: 24,
    marginBottom: 4,
  },
  ligne: { flexDirection: 'row', alignItems: 'center' },
  ligneBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    minHeight: 80,
  },
  photo: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', flexShrink: 0 },
  corps: { flex: 1, marginHorizontal: 12 },
  kicker: { fontSize: 12, fontWeight: '700', color: T.brandDark, marginBottom: 2 },
  titre: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: T.ink },
  meta: { fontSize: 13, color: T.muted, marginTop: 2, fontWeight: '600' },
  ajouter: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
}));
