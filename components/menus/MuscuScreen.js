// Onglet Muscu : coach de musculation complet. Démarrage en un écran au premier lancement (trois questions),
// puis trois volets (Aujourd'hui : la carte du jour, la bande de progrès, la semaine, l'eau et le suivi du jour ;
// Programme ; Progrès). Nutrition s'ouvre depuis Aujourd'hui (page avec retour), la séance sur mesure (barre
// « Demander ») s'ouvre en feuille depuis Aujourd'hui. La roue des réglages en haut à droite (la seule de l'onglet, avec
// l'ajout d'une personne), la séance en cours (lecteur paysage compris).
// Moteur : lib/menus/muscu*.js. Suivi du jour (humeur, repas, poids, eau) : lib/menus/suivi.js.
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  DeviceEventEmitter,
  BackHandler,
} from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '../ui/IoniconsSens';
import { MuscuProvider, useMuscu } from './muscu/MuscuContext';
import { A, AskHost, KeyboardDoneBar, SegmentTabs, Sheet, TextLink, ask } from './muscu/kit';
import { GhostButton } from './ui';
import Raccourcis from './muscu/Raccourcis';
import Onboarding from './muscu/Onboarding';
import { ChoixActivite } from './muscu/ChampsVous';
import { activiteAffichee } from '../../lib/menus/muscuActivite';
import SettingsPanel from './muscu/SettingsPanel';
import ProgramPanel from './muscu/ProgramPanel';
import WeekPanel from './muscu/WeekPanel';
import FeuilleReinitialiser from './muscu/FeuilleReinitialiser';
import AnnulerToast from './muscu/AnnulerToast';
import ExerciseDetail from './muscu/ExerciseDetail';
import BarreDemander from './demander/BarreDemander';
import SelecteurPersonne from './personnes/SelecteurPersonne';
import usePersonnes, { PERSONNE_REINIT } from './personnes/usePersonnes';
import useSuivi from './suivi/useSuivi';
import { SuiviDuJour } from './suivi/AujourdhuiScreen';
import FetesSuivi from './suivi/FetesSuivi';
import { useMenus } from './MenusContext';
import { reinitialiserPersonne } from '../../lib/menus/storage';
import { lireSuivi } from '../../lib/menus/suivi';
import { muscuComplete } from '../../lib/menus/muscu';
import { muscuResumeAtLaunch, takeMuscuResume, onDemandeRepriseMuscu } from '../../lib/menus/muscuResume';
import { creerStyles } from '../ui/apparence';
import { T, TAILLES } from './theme';
import { RAYON, ESPACE, MARCHE, rondNav, ICONE_NAV } from '../ui/marche';
import TexteEquilibre from '../ui/TexteEquilibre';
import { useEcran } from '../../services/ecransUsage';

// Volets du segment : trois, pour comprendre l'onglet d'un coup d'œil. Nutrition reste un volet (paramètre de
// route, « Composer ») mais s'ouvre depuis Aujourd'hui, en page avec retour.
// Réponses du questionnaire qui décident du programme (rendues par « Annuler »).
const REPONSES = ['goal', 'goalChosen', 'place', 'trainDays', 'trainWeekdays', 'gymDays', 'level', 'activite'];
const TABS = ['aujourdhui', 'programme', 'progres'];
const CLE_ORDRE_VOLETS = 'pearl_list_muscu_ordre_volets';
const VOLETS = [...TABS, 'nutrition'];
// Libellés existants (aucun renommé) : « Aujourd'hui » est celui de la semaine type du Programme.
const LIBELLES = {
  aujourdhui: 'muscu.v2_today',
  programme: 'muscu.hub_tab_programme',
  nutrition: 'muscu.hub_tab_nutrition',
  progres: 'muscu.hub_tab_progres',
};

// Écrans lourds chargés à la première ouverture (séance et lecteur paysage, Progrès et ses graphiques).
let WorkoutCharge = null;
function WorkoutDiffere(props) {
  if (!WorkoutCharge) WorkoutCharge = require('./muscu/WorkoutScreen').default;
  const Ecran = WorkoutCharge;
  return <Ecran {...props} />;
}
let ProgresCharge = null;
function ProgresDiffere(props) {
  if (!ProgresCharge) ProgresCharge = require('./muscu/ProgressPanel').default;
  const Ecran = ProgresCharge;
  return <Ecran {...props} />;
}

/** Bandeau discret quand l'appareil refuse durablement d'écrire (stockage plein) : « Réessayer ». */
function SaveBanner() {
  const { saveFailed, retrySave, t } = useMuscu();
  if (!saveFailed) return null;
  return (
    <View style={s.banner} accessibilityRole="alert">
      <TexteEquilibre style={[s.bannerTxt, { alignSelf: 'center' }]}>
        {t('muscu.planning_saveFailed')}
      </TexteEquilibre>
      <TextLink label={t('muscu.planning_retry')} onPress={retrySave} style={s.bannerBtn} />
    </View>
  );
}

/** Squelette du premier chargement (fiche, programme et journal pas encore lus). */
function Squelette() {
  return (
    <View
      style={s.body}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[s.squelette, { height: 44, marginTop: 0 }]} />
      <View style={[s.squelette, { height: 160 }]} />
      <View style={[s.squelette, { height: 96 }]} />
    </View>
  );
}

function Hub({ p, m, onOpenSuivi, voletDemande, settingsTick, couvert }) {
  const { lang, ready, t, profile, patchProfile, regenerate, program, active, log, today, onOpenRecipe, effacerPeriode, changerActivite, clearUndo } =
    useMuscu();
  // Section commencée : mesures renseignées (anciennes fiches) ou programme déjà créé (le démarrage ne
  // demande plus sexe, âge, taille ni poids).
  const started = muscuComplete(profile) || !!program;
  const [tab, setTab] = useState('aujourdhui');
  const [settings, setSettings] = useState(false);
  // Démarrage : ouvert au premier lancement (section pas commencée) et gardé jusqu'à « C'est parti ».
  const [onboarding, setOnboarding] = useState(false);
  // « Réinitialiser » : la fenêtre demande quoi effacer (jour, semaine, mois, année, tout ou programme seulement).
  const [choixReinit, setChoixReinit] = useState(false);
  const reinitialiser = useCallback(() => setChoixReinit(true), []);
  // « Mon programme seulement » : toutes les questions reposées ; rien n'est changé avant la fin.
  const [reprise, setReprise] = useState(false);
  const reposerQuestions = useCallback(() => {
    setReprise(true);
    setOnboarding(true);
  }, []);
  const quitterDemarrage = useCallback(() => {
    setReprise(false);
    setOnboarding(false);
  }, []);
  const [workout, setWorkout] = useState(false);
  // Séance sur mesure (barre « Demander ») : feuille ouverte seulement quand on la demande.
  const [surMesure, setSurMesure] = useState(false);
  // Résultats de la séance sur mesure ouverts (la feuille du champ s'efface dessous) ; remis à zéro à la fermeture.
  const [resultatsSurMesure, setResultatsSurMesure] = useState(false);
  useEffect(() => {
    if (!surMesure) setResultatsSurMesure(false);
  }, [surMesure]);
  // Résultats refermés après « Appliquer » : la séance est réglée, la feuille du champ se ferme aussi
  // (elle ne revient que si l'on referme les résultats sans rien appliquer).
  const surResultats = useCallback((ouvert, applique) => {
    setResultatsSurMesure(ouvert);
    if (!ouvert && applique) setSurMesure(false);
  }, []);
  const scroll = useRef(null);
  // Compteurs anonymes : volet affiché, puis page ouverte par-dessus.
  const commence = started && !onboarding;
  useEcran('muscu_demarrage', !!ready && !commence, 'muscu');
  useEcran(`muscu_${tab}`, !!ready && commence, 'muscu');
  useEcran('muscu_reglages', settings, 'muscu');
  useEcran('muscu_sur_mesure', surMesure, 'muscu');
  useEcran('muscu_seance', !!workout, 'muscu');
  const focused = useIsFocused();
  // Bas de page : la barre d'onglets est en dessous de la page (pas par-dessus), une simple marge suffit
  // (avant : hauteur de la barre en plus, grand blanc sous la dernière carte, 16/12).
  const bottomPad = ESPACE.xl;
  // Bandeau « Annuler » : reste posé au-dessus de la barre d'onglets.
  const tabH = useContext(BottomTabBarHeightContext);

  // Roue des réglages venue de l'extérieur (settingsTick) : ouvre les réglages Muscu. Seuls les appuis après
  // le montage comptent (pas la valeur déjà là).
  const tick0 = useRef(settingsTick);
  useEffect(() => {
    if (settingsTick !== tick0.current) setSettings(true);
  }, [settingsTick]);

  // Suivi du jour de la personne affichée (MENUS_SUIVI) : eau, poids, humeur, repas. La fiche et le journal
  // Muscu viennent du contexte (à jour en mémoire), pas d'une seconde lecture.
  const sv = useSuivi(true, p.personneId, p.lecture);
  // Santé connectée (montre, balance) lue par useSuivi : personne principale seulement.
  const santeSuivi = sv.ext ? sv.ext.sante : undefined;
  const extMuscu = useMemo(() => ({ muscu: profile, log, sante: santeSuivi }), [profile, log, santeSuivi]);
  const modifierSuivi = sv.modifier;
  const donneesReinit = useMemo(
    () => ({ suivi: sv.suivi, log, fiche: profile, active }),
    [sv.suivi, log, profile, active]
  );
  // « Tout » : programme, réglages, séances et suivi de la personne affichée, puis la section repart de zéro.
  const { personneId, recharger } = p;
  const toutReinitialiser = useCallback(async () => {
    if (!(await reinitialiserPersonne(personneId))) return false;
    await lireSuivi(personneId).catch(() => {});
    DeviceEventEmitter.emit(PERSONNE_REINIT, { id: personneId });
    recharger();
    return true;
  }, [personneId, recharger]);
  const jourSuivi = sv.suivi && sv.suivi.jours ? sv.suivi.jours[today] : null;
  const eauSuivi = jourSuivi && Number.isFinite(jourSuivi.eau) ? jourSuivi.eau : undefined;
  const suiviJour = useMemo(() => ({ eau: eauSuivi }), [eauSuivi]);
  // Fêtes du suivi (eau, belle journée, grands paliers) : une saisie ouverte les fait attendre, la carte du
  // suivi rebondit à chaque belle journée fêtée.
  const [saisieSuivi, setSaisieSuivi] = useState(false);
  const [feteJour, setFeteJour] = useState(0);
  const surJournee = useCallback(() => setFeteJour((n) => n + 1), []);
  const suiviPartage = useMemo(
    () => ({ m, suivi: sv.suivi, modifier: modifierSuivi, lecture: !!p.lecture, sante: santeSuivi }),
    [m, sv.suivi, modifierSuivi, p.lecture, santeSuivi]
  );

  useEffect(() => {
    if (ready && !started) setOnboarding(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Séance en cours au lancement de l'app (fermée, mise à jour, page rechargée) : rouverte une seule fois,
  // pour la personne principale (la séance relue au lancement est la sienne). Une autre personne affichée
  // ne consomme pas la reprise : elle reste due quand la personne principale revient.
  const repriseFaite = useRef(false);
  const etat = useRef({ active, started });
  etat.current = { active, started };
  useEffect(() => {
    if (!ready || repriseFaite.current || p.personneId) return undefined;
    repriseFaite.current = true;
    let vivant = true;
    Promise.resolve(muscuResumeAtLaunch())
      .then(() => {
        if (!vivant) return;
        const { active: a, started: st } = etat.current;
        // Consommée dès le chargement, même sans séance (déjà enregistrée) : jamais rouverte plus tard.
        if (takeMuscuResume() && a && st) setWorkout(true);
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, [ready, p.personneId]);

  // Fin du repos touchée, app déjà ouverte (onglet monté, séance fermée ou réduite) : la séance en cours se
  // rouvre tout de suite, à l'exercice en cours. Personne principale seulement (la séance notifiée est la sienne).
  useEffect(
    () =>
      onDemandeRepriseMuscu(() => {
        if (p.personneId) return false;
        // Chargement pas fini : la lecture au chargement (plus haut) rouvrira la séance.
        if (!repriseFaite.current) return 'attente';
        const { active: a, started: st } = etat.current;
        if (!a || !st) return false;
        // Questionnaire ouvert par « Réinitialiser » : refermé sans rien changer, la séance passe devant.
        quitterDemarrage();
        setWorkout(true);
        return 'ouverte';
      }),
    [p.personneId, quitterDemarrage]
  );

  const openTab = useCallback((x) => {
    setTab(x);
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false });
  }, []);

  // Volet demandé par l'onglet (paramètre de route, ancien segment « Aujourd'hui » de Menus).
  const voletN = voletDemande ? voletDemande.n : undefined;
  const voletV = voletDemande ? voletDemande.volet : undefined;
  useEffect(() => {
    if (!VOLETS.includes(voletV)) return;
    setSettings(false);
    openTab(voletV);
  }, [voletV, voletN, openTab]);

  // Retour Android : la page ouverte dans l'onglet (réglages, nutrition, démarrage relancé) se ferme d'abord.
  const pageOuverte = settings || tab === 'nutrition' || (onboarding && started);
  useEffect(() => {
    if (!focused || !pageOuverte || workout) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (settings) setSettings(false);
      else if (onboarding) quitterDemarrage();
      else openTab('aujourdhui');
      return true;
    });
    return () => sub.remove();
  }, [focused, pageOuverte, workout, settings, onboarding, openTab, quitterDemarrage]);

  const scrollTop = useCallback(() => {
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: true });
  }, []);

  // Fiche envoyée : enregistrée, puis le programme est créé d'après la fiche à jour (rendue par patchProfile).
  // Programme déjà là (exercices changés, ajoutés, réordonnés) : on demande avant de le remplacer, sauf après
  // « Réinitialiser », déjà un choix (l'ancien reste dans « Annuler » et « Programmes précédents »).
  const finishOnboarding = useCallback(
    (patch, rendreLieu) => {
      // Réponses d'avant, pour que « Annuler » rende l'ancien programme avec ses jours, son lieu, son objectif.
      const avant = {};
      REPONSES.forEach((k) => {
        avant[k] = profile[k];
      });
      const fiche = patchProfile(patch) || patch || {};
      if (program && !reprise) {
        ask(t('muscu.hub_updateTitle'), t('muscu.av_hub_updateText'), [
          { text: t('muscu.hub_keep'), style: 'cancel' },
          { text: t('muscu.hub_update'), onPress: () => regenerate(fiche) },
        ]);
      } else regenerate(fiche, program ? avant : null, rendreLieu);
      quitterDemarrage();
      setTab('aujourdhui');
    },
    [patchProfile, profile, program, regenerate, t, reprise, quitterDemarrage]
  );

  const renderSuivi = useCallback(
    (date) =>
      m ? (
        <SuiviDuJour
          m={m}
          date={date}
          suivi={sv.suivi}
          ext={extMuscu}
          modifier={modifierSuivi}
          onOpenRecipe={onOpenRecipe}
          onOpenTableau={() => openTab('progres')}
          avisSerie={focused && !p.personneId && !p.lecture}
          feteJour={feteJour}
          onFenetre={setSaisieSuivi}
        />
      ) : null,
    [m, sv.suivi, extMuscu, modifierSuivi, onOpenRecipe, openTab, focused, p.personneId, p.lecture, feteJour]
  );

  const avecRoue = ready && started && !onboarding;
  // Pastilles des personnes : seulement quand plusieurs sont suivies (l'ajout est dans les réglages).
  const personnes =
    p.suivis && p.suivis.length > 1 ? <SelecteurPersonne p={p} ajout={false} /> : null;
  // En-tête : titre, roue des réglages et personnes suivies (cachés par le lecteur de séance, qui couvre tout).
  const entete = (
    <View style={s.entete}>
      <View style={s.titreRang}>
        <Text style={s.titre} numberOfLines={1} accessibilityRole="header">
          {t('muscu.hub_title')}
        </Text>
        {avecRoue ? (
          <TouchableOpacity
            onPress={() => setSettings((v) => !v)}
            style={s.gear}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('settings.title')}
            accessibilityState={{ selected: settings }}
          >
            <Ionicons name="settings-outline" size={22} color={T.ink} />
          </TouchableOpacity>
        ) : null}
      </View>
      {personnes}
    </View>
  );

  if (!ready) {
    return (
      <View style={s.fill}>
        {entete}
        <Squelette />
      </View>
    );
  }

  // Suivi en lecture seule (sans abonnement) et section jamais commencée : rien à saisir, message centré.
  if (p.lecture && !started) {
    return (
      <View style={s.fill}>
        {entete}
        <View style={s.vide}>
          <Ionicons name="barbell-outline" size={32} color={A.faint} />
          <TexteEquilibre style={s.videTxt}>{t('muscu.td_noProgram')}</TexteEquilibre>
        </View>
      </View>
    );
  }

  if (onboarding || !started) {
    return (
      <View style={s.fill}>
        {entete}
        {/* Démarrage relancé depuis Aujourd'hui (pas encore de programme) : on peut revenir sans rien changer. */}
        {started && !reprise ? (
          <TouchableOpacity
            onPress={quitterDemarrage}
            style={s.retour}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('muscu.av_hub_back')}
          >
            <View style={rondNav()}>
              <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
            </View>
            <Text style={s.retourTxt}>{t('muscu.av_hub_back')}</Text>
          </TouchableOpacity>
        ) : null}
        <Onboarding
          onFinish={finishOnboarding}
          bottomPad={bottomPad}
          reprise={reprise}
          onRetour={quitterDemarrage}
          focused={focused}
        />
      </View>
    );
  }

  if (settings) {
    // Réglages : page à part (retour « ‹ Muscu » et titre « Réglages » en haut), sans répéter l'en-tête de
    // l'onglet ; les pastilles des personnes passent sous le titre (les réglages sont ceux de la personne choisie).
    return (
      <View style={s.fill}>
        <SettingsPanel
          onBack={() => setSettings(false)}
          bottomPad={bottomPad}
          p={p}
          personnes={personnes}
        />
        <AnnulerToast surOnglets={!!tabH} />
      </View>
    );
  }

  const openWorkout = () => setWorkout(true);

  // Accès secondaires de l'accueil, sous la semaine : séance sur mesure (feuille) et nutrition du jour.
  const entrees = (
    <Raccourcis
      compact
      items={[
        {
          cle: 'surmesure',
          icone: 'sparkles-outline',
          titre: t('muscu.surMesure_surtitre', 'Séance sur mesure'),
          sous: t('muscu.hero_customSub', 'Dites ce que vous voulez, on prépare la séance'),
          onPress: () => setSurMesure(true),
        },
        {
          cle: 'nutrition',
          icone: 'nutrition-outline',
          titre: t('muscu.hero_nutritionTitle', 'Nutrition du jour'),
          sous: t('muscu.hero_nutritionSub', 'Calories, protéines et repas'),
          onPress: () => openTab('nutrition'),
        },
      ]}
    />
  );

  return (
    <View style={s.fill}>
      {entete}
      <ScrollView
        ref={scroll}
        style={s.fill}
        contentContainerStyle={[s.scroll, { paddingBottom: bottomPad }]}
        stickyHeaderIndices={[0]}
        keyboardShouldPersistTaps="handled"
        // Faire défiler la page ferme le bandeau « Annuler ».
        onScrollBeginDrag={clearUndo}
        // iOS : la zone se décale au-dessus du clavier et remonte le champ touché (Android : adjustResize).
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {/* Bandeau collant : fond opaque, au-dessus du contenu qui défile. Nutrition : retour à Aujourd'hui. */}
        <View style={s.segWrap}>
          {tab === 'nutrition' ? (
            <TouchableOpacity
              onPress={() => openTab('aujourdhui')}
              style={s.retourNutri}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('muscu.v2_today')}
            >
              <View style={rondNav()}>
                <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
              </View>
              <Text style={s.retourTxt}>{t('muscu.v2_today')}</Text>
              <Text style={s.pageTitre} numberOfLines={1} accessibilityRole="header">
                {t(LIBELLES.nutrition)}
              </Text>
            </TouchableOpacity>
          ) : (
            <SegmentTabs
              value={tab}
              onChange={openTab}
              style={s.seg}
              cle={CLE_ORDRE_VOLETS}
              onglets={TABS}
              libelle={(x) => t(LIBELLES[x])}
            />
          )}
        </View>
        <View style={s.body}>
          <SaveBanner />
          {/* Muscu, yoga ou les deux : toujours visible, le programme suit (« Annuler » le rend). */}
          {(tab === 'aujourdhui' || tab === 'programme') && program && !p.lecture ? (
            <ChoixActivite
              value={activiteAffichee(profile, program)}
              onChange={changerActivite}
              t={t}
              style={s.activite}
            />
          ) : null}
          {tab === 'aujourdhui' ? (
            <WeekPanel
              vue="aujourdhui"
              personnes={p}
              onOpenWorkout={openWorkout}
              onScrollTop={scrollTop}
              suiviJour={suiviJour}
              renderSuivi={renderSuivi}
              entrees={entrees}
              onCreateProgram={() => setOnboarding(true)}
              onOpenProgres={() => openTab('progres')}
              focused={focused}
              fenetreOuverte={surMesure || couvert || saisieSuivi}
              lienSuivi={
                onOpenSuivi ? (
                  <TextLink
                    label={t('suivi.voirToutSuivi')}
                    onPress={onOpenSuivi}
                    style={s.toutSuivi}
                  />
                ) : null
              }
            />
          ) : null}
          {tab === 'aujourdhui' && program && !p.lecture ? (
            <View style={s.reinit}>
              <GhostButton label={t('muscu.pr_enCoursReset')} icon="refresh" onPress={reinitialiser} />
            </View>
          ) : null}
          {tab === 'programme' ? <ProgramPanel onReinitialiser={reinitialiser} /> : null}
          {/* Nutrition montée seulement quand son volet est affiché. */}
          {tab === 'nutrition' ? (
            <WeekPanel
              vue="nutrition"
              personnes={p}
              onOpenWorkout={openWorkout}
              onScrollTop={scrollTop}
              suiviJour={suiviJour}
            />
          ) : null}
          {tab === 'progres' ? (
            <ProgresDiffere
              suivi={suiviPartage}
              onOuvrirAujourdhui={() => openTab('aujourdhui')}
              onReprendre={openWorkout}
            />
          ) : null}
        </View>
      </ScrollView>
      {/* Séance sur mesure : le champ et ses suggestions dans une feuille (glisser vers le bas la ferme). */}
      <Sheet
        visible={surMesure && !workout}
        onClose={() => setSurMesure(false)}
        cache={resultatsSurMesure}
        sombre
        surtitre={t('muscu.surMesure_surtitre', 'Séance sur mesure')}
        title={t('muscu.surMesure_question', 'Que voulez-vous travailler ?')}
      >
        {/* Résultats ouverts : cette feuille s'efface (un seul voile) ; elle revient quand on les ferme sans
            rien appliquer, sinon elle se ferme avec eux. */}
        <BarreDemander domaine="muscu" sombre style={s.demander} onOuvert={surResultats} />
      </Sheet>
      {!p.lecture ? (
        <FeuilleReinitialiser
          visible={choixReinit}
          onClose={() => setChoixReinit(false)}
          t={t}
          lang={lang}
          today={today}
          donnees={donneesReinit}
          santeLue={!!santeSuivi && Object.keys(santeSuivi).length > 0}
          autrePersonne={!!p.personneId}
          onPeriode={effacerPeriode}
          onTout={toutReinitialiser}
          onProgramme={reposerQuestions}
        />
      ) : null}
      {/* Reste monté après la fin (active vide) : le bilan de la séance s'affiche jusqu'à onClose.
      // Le lecteur paysage est monté par WorkoutScreen lui-même. */}
      {/* « Programme recréé · Annuler » (et autres changements réversibles du programme). */}
      {!workout && !surMesure ? <AnnulerToast surOnglets={!!tabH} /> : null}
      {!p.lecture ? (
        <FetesSuivi
          suivi={sv.suivi}
          ext={extMuscu}
          plan={m ? m.plan : null}
          today={today}
          personneId={p.personneId}
          pret={sv.pret}
          focused={focused}
          libre={!workout && !surMesure && !saisieSuivi && !couvert}
          onJournee={surJournee}
        />
      ) : null}
      {workout ? (
        <View style={StyleSheet.absoluteFill}>
          <WorkoutDiffere onClose={() => setWorkout(false)} />
        </View>
      ) : null}
    </View>
  );
}

export default function MuscuScreen({
  onOpenRecipe,
  onOpenSuivi,
  voletDemande,
  settingsTick,
  exoAOuvrir = null,
  onFermerExo,
  // Écran ouvert par-dessus Muscu (recette) : les fêtes du suivi attendent le retour.
  couvert = false,
}) {
  const p = usePersonnes();
  // Données de Menus (plan, recettes) pour le suivi du jour : un seul fournisseur, monté par l'onglet.
  const m = useMenus();
  // Réinitialisation d'une personne (réglages) : la section repart de zéro, sans rien de l'ancienne en mémoire.
  const [epoque, setEpoque] = useState(0);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(PERSONNE_REINIT, () => setEpoque((n) => n + 1));
    return () => sub.remove();
  }, []);
  // Chaque personne a sa fiche, son programme, son journal et sa séance en cours : le fournisseur est remonté
  // quand la personne change.
  return (
    <MuscuProvider
      key={`${p.personneId || 'moi'}-${epoque}`}
      onOpenRecipe={onOpenRecipe}
      personneId={p.personneId}
      membre={p.active ? p.active.membre : null}
      lecture={p.lecture}
    >
      <KeyboardDoneBar />
      <Hub
        p={p}
        m={m}
        onOpenSuivi={onOpenSuivi}
        voletDemande={voletDemande}
        settingsTick={settingsTick}
        couvert={couvert || !!exoAOuvrir}
      />
      {/* Exercice demandé par la recherche globale : sa fiche s'ouvre par-dessus Muscu. */}
      <ExerciseDetail exId={exoAOuvrir} visible={!!exoAOuvrir} onClose={() => onFermerExo && onFermerExo()} />
      <AskHost />
    </MuscuProvider>
  );
}

const s = creerStyles(() => ({
  fill: { flex: 1, backgroundColor: A.bg },
  // Même marge haute que l'en-tête des Menus (8) ; segment puis 12 jusqu'au contenu (8 + 4).
  entete: { paddingHorizontal: TAILLES.marge, paddingTop: 8 },
  titreRang: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TAILLES.icone,
    marginBottom: 4,
  },
  titre: {
    flex: 1,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: A.ink,
  },
  // Roue des réglages : même aspect que celle de l'écran Menus.
  gear: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squelette: { borderRadius: RAYON.carte, backgroundColor: A.rest, marginTop: ESPACE.m },
  vide: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: ESPACE.xl },
  videTxt: { fontSize: 15, color: A.muted, textAlign: 'center', marginTop: ESPACE.m },
  scroll: { flexGrow: 1 },
  segWrap: {
    backgroundColor: A.bg,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 8,
    paddingBottom: 8,
    zIndex: 10,
  },
  seg: { padding: 2 },
  body: { paddingHorizontal: TAILLES.marge, paddingTop: 4 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: A.rest,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  bannerTxt: { flex: 1, fontSize: 13, color: A.ink, lineHeight: 18 },
  bannerBtn: { marginLeft: 12 },
  activite: { marginBottom: ESPACE.m },
  reinit: { marginTop: ESPACE.l },
  toutSuivi: { alignSelf: 'center', marginTop: ESPACE.m },
  demander: { paddingBottom: ESPACE.m },
  retour: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: TAILLES.marge,
  },
  retourNutri: { flexDirection: 'row', alignItems: 'center', minHeight: TAILLES.boutonPetit },
  retourTxt: { fontSize: 15, fontWeight: '500', color: A.muted, marginLeft: 4 },
  pageTitre: {
    flex: 1,
    textAlign: 'right',
    fontSize: 17,
    fontWeight: '700',
    color: A.ink,
    marginLeft: ESPACE.m,
  },
}));
