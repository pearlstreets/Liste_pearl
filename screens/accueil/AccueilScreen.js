// Onglet Accueil : premier onglet, celui sur lequel l'app s'ouvre. En haut, la recherche globale ;
// puis des cartes sobres, chacune seulement si elle a quelque chose à dire (screens/accueil/logique.js) :
// commande en cours, repas du jour du plan Menus, séance du jour, liste à reprendre, objectifs du jour.
// Rien à dire : accueil simple avec 3 raccourcis. Les lectures partent juste après l'affichage.
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  DeviceEventEmitter,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { T } from '../../components/menus/theme';
import { Carte, Bouton, EtatVide } from '../../components/menus/ui';
import { SqueletteCorpsAccueil } from '../../components/ui/squelettes/SqueletteDemarrage';
import { TAILLES, TYPO, ESPACE, RAYON } from '../../components/ui/marche';
import { creerStyles } from '../../components/ui/apparence';
import RechercheGlobale from '../../components/RechercheGlobale';
import { useCommandes } from '../cart/orders/useCommandes';
import { ouvrirLien } from '../../services/pushToucher';
import { KEY_ITEMS } from '../../lib/constants';
import {
  loadPlan,
  loadMyRecipes,
  loadMuscu,
  loadMuscuLog,
  loadMuscuProgram,
  loadMuscuActive,
} from '../../lib/menus/storage';
import { getRecipeIndex, getTexts, normalizeLang } from '../../lib/menus/recipes';
import { withMyTexts } from '../../lib/menus/myRecipes';
import { lireSuivi, contexteJour, totauxJour, dateDe, OUVRIR_SEGMENT } from '../../lib/menus/suivi';
import {
  commandeEnCours,
  repasAVenir,
  seanceDuJour,
  articlesRestants,
  ligneObjectifs,
  accueilVide,
} from './logique';

// Segment de l'onglet Menus : l'onglet peut se monter juste après navigate, l'évènement repart un peu plus tard.
function ouvrirSegmentMenus(navigation, tab) {
  try {
    navigation.navigate('menus');
  } catch {
    return;
  }
  DeviceEventEmitter.emit(OUVRIR_SEGMENT, { tab });
  setTimeout(() => DeviceEventEmitter.emit(OUVRIR_SEGMENT, { tab }), 500);
}

// Nom d'une journée du programme Muscu (même règle que MuscuContext.dayName).
function nomSeance(day, t) {
  if (day && day.name) return day.name;
  if (day && day.split) {
    const base = t(`menus.muscu.split_${day.split.replace(/[A-C2]$/, '')}`);
    return /[A-C2]$/.test(day.split) ? `${base} ${day.split.slice(-1).replace('2', 'B')}` : base;
  }
  return t('menus.muscu.freeSession');
}

async function lireDonnees(lang) {
  const sur = (p, defaut) => Promise.resolve(p).catch(() => defaut);
  const [plan, myRecipes, suivi, fiche, log, program, active, itemsBruts] = await Promise.all([
    sur(loadPlan(), null),
    sur(loadMyRecipes(), []),
    sur(lireSuivi(), null),
    sur(loadMuscu(), null),
    sur(loadMuscuLog(), []),
    sur(loadMuscuProgram(), null),
    sur(loadMuscuActive(), null),
    sur(AsyncStorage.getItem(KEY_ITEMS), null),
  ]);
  let items = [];
  try {
    items = itemsBruts ? JSON.parse(itemsBruts) : [];
  } catch {
    items = [];
  }
  const date = dateDe();
  let recipeById = null;
  const recetteDe = (id) => {
    try {
      if (!recipeById) recipeById = getRecipeIndex({ extra: myRecipes });
      return recipeById.get(id) || null;
    } catch {
      return null;
    }
  };
  let ctx = null;
  try {
    ctx = contexteJour(suivi, date, { muscu: fiche, log, plan, recetteDe });
  } catch {
    ctx = null;
  }
  const repas = repasAVenir(ctx ? ctx.prevus : [], new Date().getHours());
  let titres = {};
  if (repas.length) {
    try {
      const texts = withMyTexts(getTexts(normalizeLang(lang)), myRecipes);
      titres = Object.fromEntries(repas.map((r) => [r.recipeId, texts.recipeTitle(r.recipeId)]));
    } catch {
      titres = {};
    }
  }
  let objectifs = null;
  try {
    objectifs = ctx ? ligneObjectifs(ctx, totauxJour(ctx.jour)) : null;
  } catch {
    objectifs = null;
  }
  let seance = null;
  try {
    seance = seanceDuJour({ program, log, fiche, active });
  } catch {
    seance = null;
  }
  return {
    repas: repas.map((r) => ({ ...r, titre: titres[r.recipeId] || '' })),
    seance,
    restants: articlesRestants(items),
    objectifs,
  };
}

// Commande en cours : monté seulement quand l'onglet Accueil est affiché. useCommandes relève
// les livraisons toutes les 30 s tant qu'il est monté : démonté hors de l'onglet, aucun relevé
// ne tourne en tâche de fond ni en double avec celui du Panier. Ne rend rien, remonte la commande.
function SuiviCommande({ t, onCommande }) {
  const mesCommandes = useCommandes(t);
  const { orders, loadOrders, getOrderStatus, commandesChargees } = mesCommandes;

  React.useEffect(() => {
    const tache = setTimeout(() => loadOrders(), 0);
    return () => clearTimeout(tache);
  }, [loadOrders]);

  const commande = React.useMemo(
    () => commandeEnCours(orders, getOrderStatus),
    // getOrderStatus change à chaque rendu : la commande suit les commandes et leurs statuts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, mesCommandes.marketplaceStatuses, mesCommandes.deliveryStatuses]
  );

  // Avant la première lecture, la dernière commande connue reste affichée (pas de clignement).
  React.useEffect(() => {
    if (commandesChargees) onCommande(commande);
  }, [commande, commandesChargees, onCommande]);

  return null;
}

export default function AccueilScreen() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const focus = useIsFocused();
  const [recherche, setRecherche] = React.useState(false);
  const [donnees, setDonnees] = React.useState(null);
  const [commande, setCommande] = React.useState(null);
  const [actualisation, setActualisation] = React.useState(false);
  const monte = React.useRef(true);
  React.useEffect(
    () => () => {
      monte.current = false;
    },
    []
  );
  const lang = i18n.language;

  // Tirer pour actualiser : relit les mêmes données qu'au passage sur l'onglet. Une erreur garde l'affichage.
  const actualiser = React.useCallback(() => {
    setActualisation(true);
    lireDonnees(lang)
      .then((d) => {
        if (monte.current) setDonnees(d);
      })
      .catch(() => {})
      .finally(() => {
        if (monte.current) setActualisation(false);
      });
  }, [lang]);

  // Relu à chaque passage sur l'onglet, une fois l'écran affiché.
  useFocusEffect(
    React.useCallback(() => {
      let vivant = true;
      const vide = { repas: [], seance: null, restants: 0, objectifs: null };
      // Jamais de squelette sans fin : au-delà de 4 s, l'écran montre ses raccourcis.
      const delai = setTimeout(() => {
        if (vivant) setDonnees((d) => d || vide);
      }, 4000);
      // Pas d'InteractionManager : une animation en boucle peut le retenir indéfiniment.
      const tache = setTimeout(() => {
        lireDonnees(lang)
          .then((d) => {
            if (vivant) setDonnees(d);
          })
          .catch(() => {
            if (vivant) setDonnees((d) => d || vide);
          });
      }, 0);
      return () => {
        vivant = false;
        clearTimeout(tache);
        clearTimeout(delai);
      };
    }, [lang])
  );

  const allerListe = () => {
    try {
      navigation.navigate('myList');
    } catch {}
  };
  const composerSemaine = () => ouvrirSegmentMenus(navigation, 'week');
  const ouvrirSeance = () => ouvrirLien({ type: 'seance' });
  // Objectifs du jour : le suivi du jour (Muscu, volet Aujourd'hui).
  const ouvrirAujourdhui = () => {
    try {
      navigation.navigate('muscu', { volet: 'aujourdhui', n: Date.now() });
    } catch {}
  };

  const heure = new Date().getHours();
  const titre = heure < 18 ? t('accueil.bonjour') : t('accueil.bonsoir');
  const pret = donnees !== null;
  const vide =
    pret &&
    accueilVide({
      commande,
      repas: donnees.repas,
      seance: donnees.seance,
      restants: donnees.restants,
      objectifs: donnees.objectifs,
    });

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      {focus ? <SuiviCommande t={t} onCommande={setCommande} /> : null}
      <ScrollView
        contentContainerStyle={s.contenu}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={actualisation}
            onRefresh={actualiser}
            tintColor={T.ink}
            colors={[T.ink]}
          />
        }
      >
        <Text style={s.titre} accessibilityRole="header" numberOfLines={1}>
          {titre}
        </Text>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setRecherche(true)}
          style={s.recherche}
          accessibilityRole="button"
          accessibilityLabel={t('accueil.rechercher')}
        >
          <Ionicons name="search" size={18} color={T.muted} />
          <Text style={s.rechercheTxt} numberOfLines={1}>
            {t('accueil.rechercher')}
          </Text>
        </TouchableOpacity>

        {/* Même squelette que celui du démarrage (cartes grises, même pulsation) : rien ne bouge. */}
        {!pret ? <SqueletteCorpsAccueil /> : null}

        {commande ? (
          <Carte>
            <Text style={s.surtitre}>{t('accueil.commandeEnCours')}</Text>
            <Text style={s.ligneTitre} numberOfLines={1}>
              {t('profile.orderNumber')} #{String(commande.order.id).slice(-4)}
            </Text>
            <View style={s.ligneStatut}>
              <Ionicons name={commande.status.icon || 'time-outline'} size={16} color={T.muted} />
              <Text style={s.detail} numberOfLines={1}>
                {commande.status.label}
                {Array.isArray(commande.order.shops) && commande.order.shops.length
                  ? ` · ${commande.order.shops.join(', ')}`
                  : ''}
              </Text>
            </View>
            <Bouton
              variant="secondaire"
              label={t('accueil.suivre')}
              icon="navigate-outline"
              onPress={() =>
                ouvrirLien({ type: 'commande', id: String(commande.order.id) }, { compte: false })
              }
              style={s.bouton}
            />
          </Carte>
        ) : null}

        {pret && donnees.repas.length ? (
          <Carte onPress={composerSemaine} accessibilityLabel={t('accueil.voirMenu')}>
            {donnees.repas.map((r, i) => (
              <View key={r.key} style={[s.repas, i > 0 && s.repasSuite]}>
                <Text style={s.surtitre}>
                  {r.slot === 'midi' ? t('accueil.ceMidi') : t('accueil.ceSoir')}
                </Text>
                <Text style={s.ligneTitre} numberOfLines={2}>
                  {r.titre}
                </Text>
              </View>
            ))}
            <View style={s.lien}>
              <Text style={s.lienTxt}>{t('accueil.voirMenu')}</Text>
              <Ionicons name="chevron-forward" size={16} color={T.ink} />
            </View>
          </Carte>
        ) : null}

        {pret && donnees.seance ? (
          <Carte>
            <Text style={s.surtitre}>
              {donnees.seance.etat === 'enCours'
                ? t('accueil.seanceEnCours')
                : t('accueil.seanceDuJour')}
            </Text>
            {donnees.seance.day ? (
              <Text style={s.ligneTitre} numberOfLines={1}>
                {nomSeance(donnees.seance.day, t)}
              </Text>
            ) : null}
            <Bouton
              variant="secondaire"
              label={
                donnees.seance.etat === 'enCours' ? t('accueil.reprendre') : t('accueil.commencer')
              }
              icon="barbell-outline"
              onPress={ouvrirSeance}
              style={s.bouton}
            />
          </Carte>
        ) : null}

        {pret && donnees.restants > 0 ? (
          <Carte onPress={allerListe} accessibilityLabel={t('accueil.reprendreListe')}>
            <View style={s.rangee}>
              <View style={s.flex}>
                <Text style={s.ligneTitre} numberOfLines={1}>
                  {t('accueil.reprendreListe')}
                </Text>
                <Text style={s.detail} numberOfLines={1}>
                  {/* Articles pas encore barrés : « 5 articles à acheter » (la liste peut en compter plus). */}
                  {t('accueil.articlesAAcheter', { count: donnees.restants, defaultValue_one: '{{count}} article à acheter', defaultValue_other: '{{count}} articles à acheter' })}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={T.ink} />
            </View>
          </Carte>
        ) : null}

        {pret && donnees.objectifs ? (
          <Carte compact onPress={ouvrirAujourdhui} accessibilityLabel={t('accueil.objectifs')}>
            <View style={s.rangee}>
              <Text style={s.surtitreLigne} numberOfLines={1}>
                {t('accueil.objectifs')}
              </Text>
              <Text style={s.detailFort} numberOfLines={1}>
                {t('accueil.objectifsLigne', {
                  kcal: donnees.objectifs.kcal,
                  kcalCible: donnees.objectifs.kcalCible,
                  eau: donnees.objectifs.eau,
                  eauCible: donnees.objectifs.eauCible,
                })}
              </Text>
            </View>
          </Carte>
        ) : null}

        {vide ? (
          <View style={s.vide}>
            <EtatVide
              icon="sparkles-outline"
              title={t('accueil.videTitre')}
              text={t('accueil.videTexte')}
            />
            <View style={s.raccourcis}>
              <Bouton
                label={t('accueil.faireListe')}
                icon="list-outline"
                onPress={allerListe}
                style={s.raccourci}
              />
              <Bouton
                variant="secondaire"
                label={t('accueil.composerSemaine')}
                icon="restaurant-outline"
                onPress={composerSemaine}
                style={s.raccourci}
              />
              <Bouton
                variant="secondaire"
                label={t('accueil.commencerSeance')}
                icon="barbell-outline"
                onPress={ouvrirSeance}
                style={s.raccourci}
              />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <RechercheGlobale visible={recherche} onClose={() => setRecherche(false)} />
    </SafeAreaView>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: T.bg },
  // La barre d'onglets compte déjà la zone sûre du bas : seulement l'espace du contenu ici.
  contenu: {
    flexGrow: 1,
    paddingHorizontal: TAILLES.marge,
    paddingTop: ESPACE.m,
    paddingBottom: ESPACE.xl,
  },
  titre: { ...TYPO.titreEcran, color: T.ink, marginBottom: ESPACE.l },
  recherche: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.champ,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.champ,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    marginBottom: ESPACE.xl,
  },
  rechercheTxt: { ...TYPO.corps, color: T.muted, marginStart: ESPACE.s, flex: 1 },
  surtitre: { ...TYPO.detail, color: T.muted, marginBottom: ESPACE.xs },
  surtitreLigne: { ...TYPO.detail, color: T.muted, marginEnd: ESPACE.s },
  ligneTitre: { ...TYPO.corpsGras, fontSize: 17, color: T.ink },
  ligneStatut: { flexDirection: 'row', alignItems: 'center', marginTop: ESPACE.xs },
  detail: { ...TYPO.detail, color: T.muted, marginStart: ESPACE.xs, flexShrink: 1 },
  detailFort: {
    ...TYPO.boutonPetit,
    color: T.ink,
    flexShrink: 1,
    textAlign: 'right',
    marginStart: 'auto',
  },
  bouton: { marginTop: ESPACE.m },
  repas: {},
  repasSuite: {
    marginTop: ESPACE.m,
    paddingTop: ESPACE.m,
    borderTopWidth: 1,
    borderTopColor: T.border,
  },
  lien: { flexDirection: 'row', alignItems: 'center', marginTop: ESPACE.m, minHeight: 24 },
  lienTxt: { ...TYPO.boutonPetit, color: T.ink, marginEnd: ESPACE.xs },
  rangee: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  flex: { flex: 1 },
  // Message d'accueil centré verticalement dans la place restante.
  vide: { flex: 1, justifyContent: 'center', paddingBottom: ESPACE.xxl },
  raccourcis: { marginTop: ESPACE.l },
  raccourci: { marginBottom: ESPACE.s },
}));
