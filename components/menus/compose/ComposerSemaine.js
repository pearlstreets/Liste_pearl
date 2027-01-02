// Parcours plein écran « Composer ma semaine ». Première fois : étapes guidées (barre de progression, Passer) puis
// récapitulatif ; ensuite, directement le récapitulatif, où chaque ligne ouvre son étape puis y revient. Chaque
// choix est enregistré au toucher : fermer (retour, autre onglet) ne perd rien.
// onComposer() : lance la composition demandée par Ma semaine (mêmes options qu'avant) et rend la semaine, ou null en
// cas d'échec ; la fenêtre joue alors Composition jusqu'à « Voir mes menus ». onPartager() : partage de la semaine.
// gardes : « Tout recomposer », les repas gardés ne bougent pas.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, TAILLES, ICONE_NAV, rondNav } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { leger } from '../../../lib/natif/haptique';
import { nombreDeRepas } from '../../../lib/menus/accueil';
import { clesChezVous } from '../../../lib/menus/dejaChezVous';
import { besoinsDuJour, cleanMember } from '../../../lib/menus/needs';
import { formatEur } from '../../../lib/menus/pricing';
import useMouvementReduit from '../muscu/useMouvementReduit';
import { MAX_FONT, ProgressSegments, useRangeeSens } from '../muscu/kit';
import useKeyboardLift from '../useKeyboardLift';
import { useClavierOuvert } from '../../../utils/suivreClavier';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { PrimaryButton } from '../ui';
import { BudgetCard, HouseholdCounts, HouseholdModeChips, MembersSection, keptMembers } from '../ProfileForms';
import Entree from '../semaine/Entree';
import EtapeVous, { useMoi } from './EtapeVous';
import EtapeRepas from './EtapeRepas';
import EtapeGouts from './EtapeGouts';
import EtapeChez from './EtapeChez';
import Recapitulatif from './Recapitulatif';
import Composition from './Composition';
import { TitreEtape } from './Blocs';
import {
  ETAPES,
  PAGE_FOYER,
  RECAP,
  alimentsAllergie,
  dejaRegle,
  alimentsAssiette,
  niveauxFoyer,
  pageApres,
  pageAvant,
} from './logique';

// Parcours déjà vu sur cet appareil : confort d'ouverture seulement, rien dans le compte.
export const CLE_VU = 'menus.composer.vu';

// Les autres personnes du foyer : mêmes blocs que les réglages (sans le budget, qui a son étape).
function PageFoyer({ profile, updateProfile }) {
  const t = useT();
  const simple = profile.mode === 'simple';
  const membres = keptMembers(profile);
  return (
    <View>
      <TitreEtape titre={t('composer.foyer')} />
      <HouseholdModeChips profile={profile} onChange={updateProfile} />
      <View style={{ marginTop: ESPACE.l }}>
        {simple || !membres.length ? <HouseholdCounts profile={profile} onChange={updateProfile} /> : null}
        {simple ? null : <MembersSection profile={profile} members={membres} onChange={updateProfile} />}
      </View>
    </View>
  );
}

export default function ComposerSemaine({ onComposer, onFermer, onSport, onPartager, gardes }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const rangee = useRangeeSens();
  const { profile, gouts, updateProfile, fridge, ingredients, lang } = useMenus();
  const reduit = useMouvementReduit();
  const racine = useRef(null);
  const levee = useKeyboardLift(racine, Platform.OS === 'android');
  const clavier = useClavierOuvert();
  const moiEtat = useMoi(profile, updateProfile);
  const [guide, setGuide] = useState(false);
  const [page, setPage] = useState(() => (dejaRegle(profile, gouts) ? RECAP : null));
  // Ce que « Continuer » enregistre en plus des choix déjà écrits (posé par l'étape affichée).
  const valider = useRef(null);
  // Créneaux éteints par un repas retiré (remis s'il revient) et grille retouchée à la main.
  const eteints = useRef(new Set());
  const grilleTouchee = useRef(false);
  const envoi = useRef(false); // un seul lancement, même en touchant deux fois
  // Composition lancée : { plan (null pendant le calcul), etapes, aliments }.
  const [compo, setCompo] = useState(null);
  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);
  const composer = () => {
    if (envoi.current) return;
    envoi.current = true;
    leger();
    const { profilVu, misDeCote, garder } = moiEtat;
    // Fiches mises de côté : pas utilisées pour composer, même repère que le récapitulatif.
    const moi = misDeCote ? cleanMember({ id: 'moi', name: '', child: false }) : moiEtat.moi;
    setCompo({
      plan: null,
      etapes: [
        [t('composer.besoins'), `${besoinsDuJour(profilVu, moi, null).kcal} ${t('kcal')}`],
        [t('composer.compoGouts'), null],
        [t('composer.budgetTitre'), profile.budget != null ? formatEur(profile.budget, lang) : t('week.noBudget')],
      ],
      aliments: alimentsAssiette({
        niveaux: niveauxFoyer(gouts, profile),
        verrous: alimentsAllergie(profile, ingredients),
        chez: clesChezVous(fridge, profile.pantry),
        ingredients,
      }),
    });
    // L'animation est affichée avant le calcul ; profil connu de Sport enregistré d'abord, la semaine est composée avec.
    setTimeout(() => {
      garder()
        .then(onComposer)
        .catch(() => null)
        .then((plan) => {
          if (!monte.current) return;
          // Échec : Ma semaine affiche son message et « Réessayer ».
          if (plan && Array.isArray(plan.meals)) setCompo((c) => ({ ...c, plan }));
          else onFermer();
        });
    }, 80);
  };

  // Rien de réglé : étapes guidées, sauf si le parcours a déjà été vu ici.
  const aDecider = page === null;
  useEffect(() => {
    if (!aDecider) return undefined;
    let vivant = true;
    AsyncStorage.getItem(CLE_VU)
      .catch(() => null)
      .then((vu) => {
        if (!vivant) return;
        setGuide(!vu);
        setPage(vu ? RECAP : ETAPES[0]);
      });
    return () => {
      vivant = false;
    };
  }, [aDecider]);
  useEffect(() => {
    if (page === RECAP) AsyncStorage.setItem(CLE_VU, '1').catch(() => {});
  }, [page]);

  const aller = useCallback((p) => {
    Keyboard.dismiss();
    valider.current = null;
    setPage(p);
  }, []);
  const retour = () => {
    const p = page === null ? null : pageAvant(page, guide);
    if (p) aller(p);
    else onFermer();
  };
  const suivant = (enregistrer) => {
    leger();
    if (enregistrer && valider.current) valider.current();
    aller(pageApres(page, guide));
  };
  const ouvrir = (p) => {
    setGuide(false);
    aller(p);
  };

  const recap = page === RECAP;
  const rang = page === PAGE_FOYER ? 0 : ETAPES.indexOf(page);
  const ferme = pageAvant(page, guide) === null;
  const enGrille = page === 'gouts' || page === 'chez';
  const communs = { profile, updateProfile, moiEtat, valider };
  const contenu = {
    vous: () => <EtapeVous {...communs} onFoyer={() => aller(PAGE_FOYER)} />,
    [PAGE_FOYER]: () => <PageFoyer profile={profile} updateProfile={updateProfile} />,
    repas: () => <EtapeRepas {...communs} memoire={{ eteints, grilleTouchee }} />,
    budget: () => (
      <View>
        <TitreEtape titre={t('composer.budgetTitre')} sous={t('composer.budgetSous')} />
        <BudgetCard profile={profile} onChange={updateProfile} />
      </View>
    ),
    [RECAP]: () => (
      <Recapitulatif moiEtat={moiEtat} gardes={gardes} onOuvrir={ouvrir} onSport={onSport} />
    ),
  }[page];

  if (compo)
    return (
      <Modal animationType={reduit ? 'none' : 'slide'} onRequestClose={onFermer} statusBarTranslucent>
        <Composition {...compo} reduit={reduit !== false} onVoir={onFermer} onPartager={onPartager} />
      </Modal>
    );
  return (
    <Modal animationType={reduit ? 'none' : 'slide'} onRequestClose={retour} statusBarTranslucent>
      <View ref={racine} collapsable={false} style={[s.ecran, { paddingTop: insets.top, paddingBottom: levee }]}>
        <View style={[s.barre, rangee]}>
          <TouchableOpacity
            onPress={retour}
            style={rondNav()}
            accessibilityRole="button"
            accessibilityLabel={t(ferme ? 'common.close' : 'common.back')}
          >
            <Ionicons name={ferme ? 'close' : 'chevron-back'} size={ICONE_NAV} color={MARCHE.ink} />
          </TouchableOpacity>
          {guide && rang >= 0 && !recap ? (
            <>
              <View
                style={s.progres}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={t('composer.etape', { n: rang + 1, total: ETAPES.length })}
              >
                <ProgressSegments total={ETAPES.length} current={rang + 1} height={6} style={rangee} />
              </View>
              {page === PAGE_FOYER ? (
                <View style={s.passer} />
              ) : (
                <TouchableOpacity
                  onPress={() => suivant(false)}
                  style={s.passer}
                  accessibilityRole="button"
                  accessibilityLabel={t('composer.passer')}
                >
                  <Text style={s.passerTxt} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                    {t('composer.passer')}
                  </Text>
                </TouchableOpacity>
              )}
            </>
          ) : null}
        </View>
        {/* Étapes en grille : leur propre liste défile ; les autres, un défilement neuf par page. */}
        {page === null ? (
          <View style={s.corps} />
        ) : enGrille ? (
          <View style={s.corps}>{page === 'gouts' ? <EtapeGouts /> : <EtapeChez />}</View>
        ) : (
          <ScrollView
            key={page}
            style={s.corps}
            contentContainerStyle={s.contenu}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            showsVerticalScrollIndicator={false}
          >
            <Entree jouer={reduit === false}>{contenu()}</Entree>
          </ScrollView>
        )}
        {/* Android : le clavier ouvert prend la place du bouton. */}
        {page === null || (clavier && Platform.OS === 'android') ? null : (
          <View style={[s.pied, { paddingBottom: Math.max(insets.bottom, ESPACE.m) + ESPACE.s }]}>
            {recap ? (
              <PrimaryButton
                icon="sparkles"
                label={t('week.compose')}
                disabled={nombreDeRepas(profile, null) <= 0}
                onPress={composer}
              />
            ) : (
              <PrimaryButton
                label={t(guide && page !== PAGE_FOYER ? 'composer.continuer' : 'composer.valider')}
                onPress={() => suivant(true)}
              />
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = creerStyles(() => ({
  ecran: { flex: 1, backgroundColor: MARCHE.bg },
  barre: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: ESPACE.m,
    minHeight: TAILLES.icone + ESPACE.l,
    paddingHorizontal: TAILLES.marge,
  },
  progres: { flex: 1, justifyContent: 'center', minHeight: TAILLES.icone },
  passer: { minWidth: TAILLES.icone, minHeight: TAILLES.icone, justifyContent: 'center', alignItems: 'flex-end' },
  passerTxt: { fontSize: 15, fontWeight: '700', color: MARCHE.muted },
  corps: { flex: 1 },
  contenu: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.s, paddingBottom: ESPACE.xl },
  pied: {
    paddingHorizontal: TAILLES.marge,
    paddingTop: ESPACE.m,
    backgroundColor: MARCHE.bg,
    borderTopWidth: 1,
    borderTopColor: MARCHE.border,
  },
}));
