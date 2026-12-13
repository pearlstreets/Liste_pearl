// Réglages des menus en 5 rubriques (Mon foyer, Rappels, Proches et partage, Compte et synchro, Zone dangereuse) :
// la page d'accueil liste les rubriques, chacune s'ouvre en une touche. Tout est enregistré à chaque changement.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView, BackHandler, Platform } from 'react-native';
import { T, SERIF, TAILLES, TYPO, ESPACE } from './theme';
import { SectionTitle, GhostButton, PrimaryButton, LigneInfo, Carte, EnTete } from './ui';
import Questionnaire from './Questionnaire';
import { HouseholdSection, MealsSection, DietSection, PrefsSection } from './ProfileForms';
import RemindersSection from './RemindersSection';
import { askResetAll } from './Sheets';
import PrivacySection from './PrivacySection';
import InviteSection from './InviteSection';
import ReinitPersonnes from './personnes/ReinitPersonne';
import { useMenus } from './MenusContext';
import { loadMenusSyncStatus, onMenusSyncStatus } from '../../services/menusSync';
import useT from './useT';
import useKeyboardLift from './useKeyboardLift';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { useEnseigneFavorite, EnseigneFavoriteSheet } from './courses/EnseigneFavorite';
import { favoriteActions } from '../../lib/menus/enseigneFavorite';
import { refusDefinitifs } from '../../lib/menus/goutsModele';
import PlatsEcartes from './gouts/PlatsEcartes';
import PreferencesIngredients from './gouts/PreferencesIngredients';
import { annulerRefus } from './gouts/api';
import ToastAnnuler from './courses/ToastAnnuler';

// Pages ouvertes depuis « Mon foyer » : plats écartés, ingrédients aimés ou évités.
const PAGES = ['ecartes', 'ingredients'];
function libellePage(t, page) {
  return page === 'ecartes'
    ? t('gouts.ecartes.titre', 'Plats que je ne veux plus')
    : t('gouts.ingredients.titre', 'Ingrédients aimés ou évités');
}

/** Rubriques des réglages, dans l'ordre d'affichage (clé, icône, libellé : clé existante ou nouvelle avec défaut). */
export const RUBRIQUES = [
  { key: 'foyer', icon: 'people-outline' },
  { key: 'rappels', icon: 'notifications-outline' },
  { key: 'proches', icon: 'heart-outline' },
  { key: 'compte', icon: 'cloud-outline' },
  { key: 'danger', icon: 'warning-outline', danger: true },
];

/** Rubrique valide ou null (ancienne valeur, faute de frappe : page d'accueil des réglages). */
export function rubriqueValide(k) {
  return RUBRIQUES.some((r) => r.key === k) ? k : null;
}

function libelleRubrique(t, key) {
  if (key === 'foyer') return t('settings.household');
  if (key === 'rappels') return t('reminders.title');
  if (key === 'proches') return t('settings.rubriqueProches', 'Proches et partage');
  if (key === 'compte') return t('settings.rubriqueCompte', 'Compte et synchro');
  return t('settings.rubriqueDanger', 'Zone dangereuse');
}

function syncLine(t, st, lang) {
  if (!st || !st.connected) return t('settings.syncGuest');
  const base = st.account ? t('settings.syncAccount', { account: st.account }) : '';
  let quand = t('settings.syncPending');
  if (st.lastSyncAt) {
    let date = '';
    try {
      date = new Date(st.lastSyncAt).toLocaleString(lang);
    } catch {
      date = new Date(st.lastSyncAt).toLocaleString();
    }
    quand = t('settings.syncLast', { date });
  }
  return base ? `${base}\n${quand}` : quand;
}

export default function SettingsScreen({ onClose, rubrique: rubriqueInitiale = null }) {
  const t = useT();
  // Rubrique ouverte (null = liste des rubriques). Ouvrable directement (raccourci « Mon foyer »).
  const [rubrique, setRubrique] = useState(() => rubriqueValide(rubriqueInitiale));
  const { profile, updateProfile, texts, ingredients, resetAll, lang, generate, gouts } = useMenus();
  // Page ouverte dans « Mon foyer » (null = la rubrique) et bandeau « Annuler » après « Remettre ».
  const [page, setPage] = useState(null);
  const pageOk = rubrique === 'foyer' && PAGES.includes(page) ? page : null;
  const [toast, setToast] = useState(null);
  // autre rubrique (ou retour à la liste) : la page ouverte se referme
  useEffect(() => setPage(null), [rubrique]);
  const nEcartes = useMemo(() => {
    try {
      return refusDefinitifs(gouts).length;
    } catch {
      return 0;
    }
  }, [gouts]);
  const [quest, setQuest] = useState(false);
  const change = useCallback((patch) => updateProfile(patch), [updateProfile]);
  const [sync, setSync] = useState(null);
  const [enseigneFav, chooseEnseigne] = useEnseigneFavorite();
  const [choixEnseigne, setChoixEnseigne] = useState(false);
  // Android (bord à bord, la fenêtre ne rétrécit pas) : la page remonte au-dessus du clavier (budget, prénoms).
  const racine = useRef(null);
  const leveeClavier = useKeyboardLift(racine, Platform.OS === 'android' && !quest);
  useEffect(() => {
    let vivant = true;
    const lire = () =>
      loadMenusSyncStatus()
        .then((st) => vivant && setSync(st))
        .catch(() => {});
    lire();
    const off = onMenusSyncStatus(lire);
    return () => {
      vivant = false;
      off();
    };
  }, []);

  // Retour Android dans une rubrique : revient à la liste des rubriques (l'onglet ferme ensuite les réglages).
  useEffect(() => {
    if (!rubrique || quest || !BackHandler || !BackHandler.addEventListener) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pageOk) setPage(null);
      else setRubrique(null);
      return true;
    });
    return () => sub && sub.remove && sub.remove();
  }, [rubrique, quest, pageOk]);

  const confirmReset = () =>
    askResetAll({ t, resetAll, connected: !!(sync && sync.connected), onDone: onClose });

  // « Refaire le questionnaire » : les réponses sont enregistrées au fil des pages ; la fin peut composer la semaine
  // (les repas verrouillés sont gardés).
  if (quest)
    return (
      <Questionnaire
        onClose={() => setQuest(false)}
        onFinish={async (composer) => {
          setQuest(false);
          if (composer) {
            generate();
            onClose && onClose();
          }
        }}
      />
    );

  const enseigneNom = (() => {
    const a = favoriteActions(enseigneFav);
    return a.enseigne ? a.enseigne.name : t('express.pearlName');
  })();

  const contenu = () => {
    if (pageOk === 'ecartes')
      return (
        <PlatsEcartes
          onRemis={(id, avant) =>
            setToast({
              msg: t('gouts.ecartes.remis', 'Plat remis dans vos menus'),
              annuler: () => annulerRefus(id, avant),
              at: Date.now(),
            })
          }
        />
      );
    if (pageOk === 'ingredients') return <PreferencesIngredients profil={profile} onChange={change} />;
    if (rubrique === 'foyer')
      return (
        <>
          <TexteEquilibre style={s.intro}>{t('settings.intro')}</TexteEquilibre>
          <HouseholdSection profile={profile} onChange={change} />
          <SectionTitle title={t('settings.meals')} hint={t('settings.mealsHint')} />
          <MealsSection profile={profile} onChange={change} />
          <SectionTitle title={t('settings.diet')} />
          {/* ingrédients à éviter : dans « Ingrédients aimés ou évités » (une seule section) */}
          <DietSection
            profile={profile}
            onChange={change}
            texts={texts}
            ingredients={ingredients}
            only={['diets', 'allergies', 'time']}
          />
          <SectionTitle title={t('prefs.title')} hint={t('prefs.intro')} />
          <PrefsSection profile={profile} onChange={change} texts={texts} />
          <Carte style={{ marginTop: ESPACE.m }}>
            <LigneInfo
              icon="restaurant-outline"
              label={t('gouts.ingredients.titre', 'Ingrédients aimés ou évités')}
              onPress={() => setPage('ingredients')}
            />
            <LigneInfo
              icon="eye-off-outline"
              label={t('gouts.ecartes.titre', 'Plats que je ne veux plus')}
              value={nEcartes > 0 ? String(nEcartes) : undefined}
              onPress={() => setPage('ecartes')}
              last
            />
          </Carte>
          <SectionTitle title={t('enseigneFav.settingsSection')} />
          <LigneInfo
            icon="storefront-outline"
            label={t('enseigneFav.settingsLabel')}
            value={enseigneNom}
            onPress={() => setChoixEnseigne(true)}
            last
          />
          <View style={{ marginTop: ESPACE.xl }}>
            <PrimaryButton
              soft
              icon="options-outline"
              label={t('questionnaire.redo')}
              onPress={() => setQuest(true)}
            />
            <TexteEquilibre style={[s.detail, { marginTop: ESPACE.s }]}>
              {t('questionnaire.redoHint')}
            </TexteEquilibre>
          </View>
        </>
      );
    if (rubrique === 'rappels') return <RemindersSection />;
    if (rubrique === 'proches')
      return (
        <>
          <InviteSection />
          <PrivacySection connected={!!(sync && sync.connected)} />
        </>
      );
    if (rubrique === 'compte')
      return (
        <>
          <SectionTitle title={t('settings.sync')} />
          <TexteEquilibre style={s.sync}>{syncLine(t, sync, lang)}</TexteEquilibre>
        </>
      );
    if (rubrique === 'danger')
      return (
        <>
          <ReinitPersonnes />
          <View style={{ marginTop: ESPACE.xl, alignItems: 'center' }}>
            <GhostButton danger icon="trash-outline" label={t('settings.reset')} onPress={confirmReset} />
          </View>
        </>
      );
    // Liste des rubriques : une ligne par rubrique, la valeur résume l'essentiel quand elle existe.
    return (
      <>
        <TexteEquilibre style={s.intro}>{t('settings.intro')}</TexteEquilibre>
        <Carte style={{ marginTop: ESPACE.m }}>
          {RUBRIQUES.map((r, i) => (
            <LigneInfo
              key={r.key}
              icon={r.icon}
              label={libelleRubrique(t, r.key)}
              value={r.key === 'compte' && sync && sync.connected && sync.account ? sync.account : undefined}
              danger={!!r.danger}
              onPress={() => setRubrique(r.key)}
              last={i === RUBRIQUES.length - 1}
            />
          ))}
        </Carte>
      </>
    );
  };

  return (
    <View ref={racine} style={{ flex: 1, backgroundColor: T.bg, paddingBottom: leveeClavier }}>
      <View style={s.head}>
        <EnTete
          titre={
            pageOk ? libellePage(t, pageOk) : rubrique ? libelleRubrique(t, rubrique) : t('settings.title')
          }
          onRetour={pageOk ? () => setPage(null) : rubrique ? () => setRubrique(null) : onClose}
          retourLabel={t('common.back')}
        />
      </View>
      <ScrollView
        key={pageOk || rubrique || 'liste'}
        // page des plats écartés : la zone prend toute la hauteur, message vide centré verticalement
        contentContainerStyle={[s.body, pageOk === 'ecartes' && s.bodyPlein]}
        keyboardShouldPersistTaps="handled"
        // iOS : la zone remonte au-dessus du clavier, le champ touché reste visible ; glisser ferme le clavier.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {contenu()}
      </ScrollView>
      {toast ? (
        <ToastAnnuler
          key={toast.at}
          message={toast.msg}
          actionLabel={t('recettesPlus.undo.action', 'Annuler')}
          onAnnuler={toast.annuler}
          onFin={() => setToast(null)}
        />
      ) : null}
      {choixEnseigne ? (
        <EnseigneFavoriteSheet
          value={enseigneFav}
          t={t}
          onPick={(id, mode) => {
            setChoixEnseigne(false);
            chooseEnseigne(id, mode);
          }}
          onClose={() => setChoixEnseigne(false)}
        />
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  head: { paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.xs },
  body: { paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.xxl + ESPACE.xl },
  bodyPlein: { flexGrow: 1 },
  intro: { fontSize: 15, color: T.muted, lineHeight: 21, marginBottom: ESPACE.xs },
  sync: { fontSize: 15, color: T.muted, lineHeight: 21 },
  detail: { fontSize: 13, color: T.muted, lineHeight: 18 },
}));
