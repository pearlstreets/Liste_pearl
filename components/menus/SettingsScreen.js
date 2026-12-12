// Réglages des menus : foyer, repas voulus, régimes. Tout est enregistré à chaque changement.
import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, SERIF, TAILLES, TYPO, ESPACE } from './theme';
import { SectionTitle, GhostButton, PrimaryButton } from './ui';
import Questionnaire from './Questionnaire';
import { HouseholdSection, MealsSection, DietSection, PrefsSection } from './ProfileForms';
import RemindersSection from './RemindersSection';
import { askResetAll } from './Sheets';
import PrivacySection from './PrivacySection';
import InviteSection from './InviteSection';
import SanteSection from './SanteSection';
import ReinitPersonnes from './personnes/ReinitPersonne';
import { useMenus } from './MenusContext';
import { loadMenusSyncStatus, onMenusSyncStatus } from '../../services/menusSync';
import useT from './useT';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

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

// Bloc dépliable : en-tête touchable (44 pt), contenu monté seulement une fois ouvert.
function Bloc({ titre, ouvertParDefaut = false, children }) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut);
  return (
    <View style={s.bloc}>
      <TouchableOpacity
        onPress={() => setOuvert((o) => !o)}
        activeOpacity={0.7}
        style={s.blocTete}
        accessibilityRole="button"
        accessibilityLabel={titre}
        accessibilityState={{ expanded: ouvert }}
      >
        <TexteEquilibre style={s.blocTitre} numberOfLines={2}>{titre}</TexteEquilibre>
        <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={20} color={T.muted} />
      </TouchableOpacity>
      {ouvert ? <View style={s.blocCorps}>{children}</View> : null}
    </View>
  );
}

export default function SettingsScreen({ onClose }) {
  const t = useT();
  const { profile, updateProfile, texts, ingredients, resetAll, lang, generate } = useMenus();
  const [quest, setQuest] = useState(false);
  const change = useCallback((patch) => updateProfile(patch), [updateProfile]);
  const [sync, setSync] = useState(null);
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

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <View style={s.head}>
        <TouchableOpacity
          onPress={onClose}
          style={s.close}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={26} color={T.ink} />
        </TouchableOpacity>
        <TexteEquilibre style={s.title} accessibilityRole="header">{t('settings.title')}</TexteEquilibre>
        <View style={s.close} />
      </View>
      <ScrollView
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
        // iOS : la zone remonte au-dessus du clavier, le champ touché reste visible ; glisser ferme le clavier.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <TexteEquilibre style={s.intro}>{t('settings.intro')}</TexteEquilibre>
        {/* Réglages rangés en blocs dépliables : seul « Mes repas » est ouvert à l'arrivée. */}
        <Bloc titre={t('settings.blocMeals')} ouvertParDefaut>
          <SectionTitle title={t('settings.household')} />
          <HouseholdSection profile={profile} onChange={change} />
          <SectionTitle title={t('settings.meals')} hint={t('settings.mealsHint')} />
          <MealsSection profile={profile} onChange={change} />
          <SectionTitle title={t('settings.diet')} />
          <DietSection profile={profile} onChange={change} texts={texts} ingredients={ingredients} />
          <SectionTitle title={t('prefs.title')} hint={t('prefs.intro')} />
          <PrefsSection profile={profile} onChange={change} texts={texts} />
        </Bloc>
        <Bloc titre={t('settings.blocReminders')}>
          <RemindersSection />
          <SanteSection />
        </Bloc>
        <InviteSection />
        <SanteSection />
        <Bloc titre={t('settings.blocData')}>
          <PrivacySection connected={!!(sync && sync.connected)} />
          <ReinitPersonnes />
          <SectionTitle title={t('settings.sync')} />
          <TexteEquilibre style={s.sync}>{syncLine(t, sync, lang)}</TexteEquilibre>
          <View style={{ marginTop: ESPACE.xl }}>
            <PrimaryButton
              soft
              icon="options-outline"
              label={t('questionnaire.redo')}
              onPress={() => setQuest(true)}
            />
            <TexteEquilibre style={[s.detail, { marginTop: ESPACE.s }]}>{t('questionnaire.redoHint')}</TexteEquilibre>
          </View>
          <View style={{ marginTop: ESPACE.xl, alignItems: 'center' }}>
            <GhostButton
              danger
              icon="trash-outline"
              label={t('settings.reset')}
              onPress={confirmReset}
            />
          </View>
        </Bloc>
      </ScrollView>
    </View>
  );
}

const s = creerStyles(() => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: ESPACE.s,
    paddingVertical: ESPACE.xs,
  },
  close: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    
    fontSize: TYPO.titreSection.fontSize,
    fontWeight: '700',
    color: T.ink,
    flex: 1,
    textAlign: 'center',
  },
  body: { paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.xxl + ESPACE.xl },
  intro: { fontSize: 15, color: T.muted, lineHeight: 21, marginBottom: ESPACE.xs },
  sync: { fontSize: 15, color: T.muted, lineHeight: 21 },
  detail: { fontSize: 13, color: T.muted, lineHeight: 18 },
  bloc: { marginTop: ESPACE.l, borderTopWidth: 1, borderTopColor: T.border },
  blocTete: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: ESPACE.m,
  },
  blocTitre: { flex: 1, fontSize: 18, fontWeight: '700', color: T.ink, marginRight: ESPACE.s },
  blocCorps: { paddingBottom: ESPACE.m },
}));
