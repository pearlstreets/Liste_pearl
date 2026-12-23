// Semaine reçue par un lien : les plats par jour, chacun à ajouter à sa semaine. Rien n'est écrit sans créneau choisi.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, TAILLES, ESPACE, TYPO } from './theme';
import { Carte, Empty, Loading, PrimaryButton, SectionTitle } from './ui';
import RecipeVisual from './RecipeVisual';
import { PlanPickSheet } from './Sheets';
import { confirmConflict, conflictText } from './SharedWeekScreen';
import { useMenus } from './MenusContext';
import useT from './useT';
import { lireSemaineRecue } from '../../services/partageSemaine';
import { creerStyles } from '../ui/apparence';
import { MARCHE, rondNav, ICONE_NAV } from '../ui/marche';
import TexteEquilibre from '../ui/TexteEquilibre';

function Plat({ meal, onAdd }) {
  const t = useT();
  const { recipeById, texts, ingredients, conflictOf } = useMenus();
  const [ajoute, setAjoute] = useState(false);
  const recette = recipeById.get(meal.recipeId);
  const titre = recette ? texts.recipeTitle(recette.id) : t('shared.unknown');
  const conflit = recette ? conflictOf(recette) : null;
  const libelle = t(ajoute ? 'shared.addedWeek' : 'shared.addWeek');
  return (
    <Carte compact style={s.plat}>
      {recette ? (
        <View style={s.photo}>
          <RecipeVisual recipe={recette} ingredients={ingredients} height={72} radius={12} />
        </View>
      ) : null}
      <View style={s.textes}>
        <Text style={s.creneau}>{t(`slot.${meal.slot}`)}</Text>
        <Text style={[s.titre, !recette && s.inconnu]} numberOfLines={3}>
          {titre}
        </Text>
        {conflit ? (
          <View style={s.alerte} accessibilityRole="alert">
            <Ionicons name="warning" size={16} color={T.danger} />
            <Text style={s.alerteTxt}>
              {t('recettesPlus.shared.unsuitable', { list: conflictText(conflit, t) })}
            </Text>
          </View>
        ) : null}
        {recette ? (
          <PrimaryButton
            icon={ajoute ? 'checkmark' : 'add'}
            label={libelle}
            accessibilityLabel={`${libelle}, ${titre}`}
            soft={ajoute}
            lignes={2}
            style={s.bouton}
            onPress={() => confirmConflict(conflit, t, () => onAdd(recette, () => setAjoute(true)))}
          />
        ) : null}
      </View>
    </Carte>
  );
}

export default function SemaineRecueScreen({ code, onClose, onComposer }) {
  const t = useT();
  const { catalogStatus } = useMenus();
  const [lecture, setLecture] = useState({ etat: 'chargement' });
  const [essai, setEssai] = useState(0);
  const [choix, setChoix] = useState(null);

  useEffect(() => {
    let vivant = true;
    setLecture({ etat: 'chargement' });
    lireSemaineRecue(code).then((r) => {
      if (vivant) setLecture(r);
    });
    return () => {
      vivant = false;
    };
  }, [code, essai]);

  const ajouter = useCallback((recipe, fait) => setChoix({ recipe, fait }), []);

  let contenu;
  if (lecture.etat === 'chargement') {
    contenu = (
      <View style={s.centre}>
        <Loading label={t('semaineRecue.chargement', 'Chargement de la semaine')} />
      </View>
    );
  } else if (lecture.etat === 'ok') {
    contenu = (
      <ScrollView contentContainerStyle={s.corps} showsVerticalScrollIndicator={false}>
        {catalogStatus === 'degraded' ? (
          <TexteEquilibre style={s.info}>
            {t('semaineRecue.catalogue', "Certains plats ne s'affichent pas pour le moment.")}
          </TexteEquilibre>
        ) : null}
        {lecture.jours.map((j) => (
          <View key={j.day}>
            <SectionTitle title={t(`days.long.${j.day}`)} />
            {j.meals.map((x) => (
              <Plat key={x.key} meal={x} onAdd={ajouter} />
            ))}
          </View>
        ))}
      </ScrollView>
    );
  } else if (lecture.etat === 'expire') {
    contenu = (
      <ScrollView contentContainerStyle={s.centre}>
        <Empty
          icon="link-outline"
          title={t('semaineRecue.expireTitre', "Ce lien n'est plus disponible")}
          text={t('semaineRecue.expireTexte', 'Un nouveau lien peut vous être envoyé à tout moment.')}
        />
      </ScrollView>
    );
  } else {
    const horsLigne = lecture.etat === 'horsLigne';
    contenu = (
      <ScrollView contentContainerStyle={s.centre}>
        <Empty
          icon={horsLigne ? 'cloud-offline-outline' : 'time-outline'}
          title={t('semaineRecue.attenteTitre', 'Semaine indisponible pour le moment')}
          text={
            horsLigne
              ? t('semaineRecue.horsLigne', 'Vérifiez votre connexion, puis réessayez.')
              : t('semaineRecue.occupe', 'Réessayez un peu plus tard.')
          }
          action={
            <PrimaryButton icon="refresh" label={t('common.retry')} onPress={() => setEssai((n) => n + 1)} />
          }
        />
      </ScrollView>
    );
  }

  return (
    <View style={s.ecran}>
      <View style={s.entete}>
        <TouchableOpacity
          onPress={onClose}
          style={rondNav()}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
        </TouchableOpacity>
        <Text
          style={s.enteteTitre}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          accessibilityRole="header"
        >
          {t('semaineRecue.titre', 'Semaine partagée')}
        </Text>
        <View style={s.vide} />
      </View>
      {contenu}
      {choix ? (
        <PlanPickSheet
          recipe={choix.recipe}
          onClose={() => setChoix(null)}
          onDone={choix.fait}
          onComposer={onComposer}
        />
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  ecran: { flex: 1, backgroundColor: T.bg },
  entete: { flexDirection: 'row', alignItems: 'center', padding: ESPACE.s, gap: ESPACE.s },
  enteteTitre: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '700', color: T.ink },
  vide: { width: TAILLES.icone },
  centre: { flexGrow: 1, justifyContent: 'center' },
  corps: { paddingHorizontal: TAILLES.marge, paddingBottom: 64 },
  info: { ...TYPO.corps, color: T.muted, textAlign: 'center', marginTop: ESPACE.m },
  plat: { flexDirection: 'row', gap: ESPACE.m },
  photo: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden' },
  textes: { flex: 1, minWidth: 0 },
  creneau: { fontSize: 13, color: T.muted },
  titre: { fontSize: 16, fontWeight: '700', color: T.ink, marginTop: 2 },
  inconnu: { color: T.muted, fontWeight: '600' },
  alerte: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: ESPACE.s },
  alerteTxt: { flex: 1, fontSize: 13, color: T.danger, fontWeight: '600', lineHeight: 18 },
  // Hauteur libre : le libellé passe sur deux lignes en texte agrandi.
  bouton: {
    alignSelf: 'flex-start',
    height: 'auto',
    minHeight: TAILLES.boutonPetit,
    maxWidth: '100%',
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.s,
    marginTop: ESPACE.m,
  },
}));
