// Recherche globale (loupe de Ma Liste) : une seule barre qui cherche à la fois dans les articles des boutiques
// en cache (ajout à Ma liste en un toucher), les boutiques, les recettes et les exercices Muscu.
// Fenêtre plein écran ; résultats groupés par section (4 au plus, puis « Voir tout ») ;
// recherches récentes gardées sur le téléphone. Contrat : RechercheGlobale({ visible, onClose, onAjouter }).
// onAjouter(nom) -> 'ok' | 'partagee' | autre : ajout fait par l'écran qui l'ouvre (liste en mémoire) ; sans lui,
// l'ajout passe par le stockage (ajouterALaListe).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  DeviceEventEmitter,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from './ui/IoniconsSens';
import { DELAI_FERMETURE } from '../lib/useFenetreLibre';
import Modal from './DeuxEcrans';
import { MARCHE, TYPO, RAYON, ESPACE, TAILLES, rondNav, ICONE_NAV } from './ui/marche';
import { creerStyles } from './ui/apparence';
import { Empty } from './menus/ui';
import { useCurrency } from './commun/devise';
import LigneResultat, { BoutonAction } from './recherche/LigneResultat';
import SectionResultats from './recherche/SectionResultats';
import RecherchesRecentes from './recherche/RecherchesRecentes';
import { peekShops, hydrateShops, loadShops, subscribeShops } from '../lib/shopsCache';
import { requestOpenShop } from '../lib/openShop';
import { autocorrectName } from '../utils/spellcheck';
import { EXERCISES } from '../lib/menus/muscuExercises';
import { getRecipes, getRecipeIndex, getTexts, preloadMenusData } from '../lib/menus/recipes';
import { searchRecipes } from '../lib/menus/search';
import { searchCatalog, buildSearchIndex, resultRecipes } from '../lib/menus/searchIndex';
import { loadProfile } from '../lib/menus/storage';
import { OUVRIR_SEGMENT } from '../lib/menus/suivi';
import {
  DELAI_ANTI_REBOND_MS,
  MAX_PAR_SECTION,
  chercherArticles,
  chercherBoutiques,
  chercherExercices,
  grouperResultats,
  ajouterRecent,
  retirerRecent,
  chargerRecents,
  enregistrerRecents,
  ajouterALaListe,
  demanderFiche,
} from '../lib/rechercheGlobale';
import { dureeTexte } from '../lib/menus/duree';

const SLUG = 'product_purchase';
// « Voir tout » : résultats montrés par tranches ; la suite arrive en bas de la liste.
const TRANCHE = 40;
const SEUIL_BAS = 600;
// iPhone : une fenêtre ouverte pendant que celle-ci se ferme n'apparaît jamais ; la fiche ou la boutique
// demandée attend donc la fin de la fermeture.
const apresFermeture = (fn) => {
  if (Platform.OS === 'ios') setTimeout(fn, DELAI_FERMETURE);
  else fn();
};
const ICONES = {
  produits: 'basket-outline',
  boutiques: 'storefront-outline',
  recettes: 'restaurant-outline',
  exercices: 'barbell-outline',
};

/** Recettes qui correspondent : catalogue complet une fois l'index prêt, sinon recettes écrites à la main. */
function chercherRecettes(requete, lang, indexPret, limite, diets) {
  try {
    const texts = getTexts(lang);
    const opts = {
      query: requete,
      diets,
      filters: {},
      titleOf: (r) => texts.recipeTitle(r.id),
      ingredientNameOf: (k) => texts.ingredientName(k),
    };
    let liste = null;
    let total = 0;
    if (indexPret) {
      try {
        const cat = getRecipeIndex();
        const r = searchCatalog({ ...opts, catalog: cat, lang: texts.lang, limit: limite });
        liste = resultRecipes(r, cat);
        total = r.total;
      } catch {
        liste = null;
      }
    }
    if (!liste) {
      const tout = searchRecipes(getRecipes(), opts);
      total = tout.length;
      liste = tout.slice(0, limite);
    }
    return {
      liste: liste.map((r) => ({ id: r.id, titre: texts.recipeTitle(r.id), minutes: r.timeMin })),
      total,
    };
  } catch {
    return { liste: [], total: 0 };
  }
}

export default function RechercheGlobale({ visible, onClose, onAjouter }) {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { fmtPrice } = useCurrency();
  const lang = (i18n && i18n.language) || 'fr';

  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [boutiques, setBoutiques] = useState(() => peekShops(SLUG) || []);
  const [recents, setRecents] = useState([]);
  const [section, setSection] = useState(null); // « Voir tout » d'une section
  const [limite, setLimite] = useState(TRANCHE); // résultats montrés dans « Voir tout »
  const [ajoutes, setAjoutes] = useState({}); // nom de l'article -> true
  const [indexPret, setIndexPret] = useState(false);
  const [diets, setDiets] = useState([]); // régimes du profil : version des grands classiques à montrer
  const champ = useRef(null);
  const defile = useRef(null);
  const hauteurTranche = useRef(0);

  // Ouverture : saisie vide, recherches récentes relues, boutiques du cache (puis réseau si ancien).
  useEffect(() => {
    if (!visible) return undefined;
    let vivant = true;
    setQ('');
    setDq('');
    setSection(null);
    setAjoutes({});
    chargerRecents().then((l) => vivant && setRecents(l));
    loadProfile()
      .then((p) => vivant && setDiets(p.diets))
      .catch(() => {});
    const maj = (data) => {
      if (vivant && Array.isArray(data) && data.length) setBoutiques(data);
    };
    const desabonner = subscribeShops(SLUG, maj);
    hydrateShops(SLUG)
      .then(maj)
      .catch(() => {})
      .finally(() => {
        loadShops(SLUG)
          .then(maj)
          .catch(() => {});
      });
    return () => {
      vivant = false;
      desabonner();
    };
  }, [visible]);

  // Index des recettes : préparé en tâche de fond, par tranches (jamais d'écran figé).
  useEffect(() => {
    if (!visible || indexPret) return undefined;
    let annule = false;
    const tl = getTexts(lang).lang;
    preloadMenusData(tl)
      .then(() =>
        buildSearchIndex(tl, {
          yieldFn: () => new Promise((r) => setTimeout(r, 0)),
          cancelled: () => annule,
        })
      )
      .then((idx) => {
        if (!annule && idx) setIndexPret(true);
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [visible, lang, indexPret]);

  // Anti-rebond de la saisie.
  useEffect(() => {
    const id = setTimeout(() => setDq(q.trim()), DELAI_ANTI_REBOND_MS);
    return () => clearTimeout(id);
  }, [q]);

  const resultats = useMemo(() => {
    if (!dq) return { sections: [], tout: {} };
    let produits = chercherArticles(boutiques, dq);
    if (!produits.length) {
      // Correcteur existant de la liste (fautes de frappe) : seulement si rien n'est trouvé tel quel.
      try {
        const corrige = String(lang || 'fr').startsWith('fr') ? autocorrectName(dq) : dq;
        if (corrige && corrige !== dq) produits = chercherArticles(boutiques, corrige);
      } catch {}
    }
    const recettes = chercherRecettes(dq, lang, indexPret, TRANCHE, diets);
    const tout = {
      produits,
      boutiques: chercherBoutiques(boutiques, dq),
      recettes: recettes.liste,
      exercices: chercherExercices(
        EXERCISES,
        dq,
        (id) => t(`menus.muscu.ex.${id}.name`),
        (m) => t(`menus.muscu.muscle_${m}`)
      ),
    };
    return {
      sections: grouperResultats(tout, MAX_PAR_SECTION, { recettes: recettes.total }),
      tout,
      totalRecettes: recettes.total,
    };
  }, [dq, boutiques, lang, indexPret, diets, t]);

  // Recettes au-delà de la première tranche : relues seulement dans « Voir tout ».
  const recettesSuite = useMemo(
    () =>
      section === 'recettes' && dq && limite > TRANCHE
        ? chercherRecettes(dq, lang, indexPret, limite, diets).liste
        : null,
    [section, dq, limite, lang, indexPret, diets]
  );
  const listeSection = section && dq ? recettesSuite || resultats.tout[section] || [] : [];
  const totalSection = section === 'recettes' ? resultats.totalRecettes || 0 : listeSection.length;
  const surDefilement = (e) => {
    if (!section || limite >= totalSection) return;
    const { contentOffset: o, layoutMeasurement: l, contentSize: c } = e.nativeEvent;
    // Une tranche à la fois : la suivante attend que la liste affichée ait grandi.
    if (o.y + l.height < c.height - SEUIL_BAS || c.height === hauteurTranche.current) return;
    hauteurTranche.current = c.height;
    setLimite((n) => n + TRANCHE);
  };

  const memoriser = useCallback((texte) => {
    const v = String(texte || '').trim();
    if (!v) return;
    setRecents((prev) => {
      const next = ajouterRecent(prev, v);
      enregistrerRecents(next);
      return next;
    });
  }, []);

  const fermer = useCallback(() => {
    setSection(null);
    onClose && onClose();
  }, [onClose]);

  const ajouter = useCallback(
    async (p) => {
      memoriser(dq);
      const etat = onAjouter ? onAjouter(p.name) : await ajouterALaListe(p.name);
      if (etat === 'ok') {
        setAjoutes((a) => ({ ...a, [p.name]: true }));
        return;
      }
      Alert.alert(
        t('rechercheGlobale.erreurTitre'),
        etat === 'partagee'
          ? t('rechercheGlobale.erreurPartagee')
          : t('rechercheGlobale.erreurAutre')
      );
    },
    [dq, memoriser, t, onAjouter]
  );

  const ouvrirBoutique = useCallback(
    (b) => {
      memoriser(dq);
      if (!b || b.id === undefined || b.id === null) return;
      fermer();
      apresFermeture(() => {
        if (!requestOpenShop(b)) return;
        try {
          navigation.navigate('acheter', { segment: 'boutiques', n: Date.now() });
        } catch {}
      });
    },
    [dq, memoriser, fermer, navigation]
  );

  // Exercice : sa fiche dans l'onglet Muscu, directement. Recette : onglet Menus, segment Recettes, fiche
  // demandée (lib/rechercheGlobale).
  const ouvrirDansMenus = useCallback(
    (type, id) => {
      memoriser(dq);
      if (type === 'exercice') {
        fermer();
        apresFermeture(() => {
          try {
            navigation.navigate('muscu', { exo: id, n: Date.now() });
          } catch {}
        });
        return;
      }
      fermer();
      apresFermeture(() => {
        demanderFiche(type, id);
        try {
          navigation.navigate('menus');
        } catch {}
        const segment = () => {
          try {
            DeviceEventEmitter.emit(OUVRIR_SEGMENT, { tab: 'discover' });
          } catch {}
        };
        segment();
        // Onglet Menus pas encore monté : son écoute arrive au rendu suivant.
        setTimeout(segment, 400);
      });
    },
    [dq, memoriser, fermer, navigation]
  );

  const retirer = useCallback((v) => {
    setRecents((prev) => {
      const next = retirerRecent(prev, v);
      enregistrerRecents(next);
      return next;
    });
  }, []);

  const toutEffacer = useCallback(() => {
    setRecents([]);
    enregistrerRecents([]);
  }, []);

  const choisirRecent = useCallback((v) => {
    setQ(v);
    setDq(v);
    setSection(null);
  }, []);

  const effacerSaisie = useCallback(() => {
    setQ('');
    setDq('');
    setSection(null);
    if (champ.current) champ.current.focus();
  }, []);

  const rendreLigne = (cle, x, i, n) => {
    const dernier = i === n - 1;
    if (cle === 'produits') {
      const fait = !!ajoutes[x.name];
      const prix =
        x.nbBoutiques > 1
          ? t('rechercheGlobale.prixDes', { prix: fmtPrice(x.prixMin) })
          : fmtPrice(x.prixMin);
      const ou =
        x.nbBoutiques > 1
          ? t('rechercheGlobale.plusieursBoutiques', { n: x.nbBoutiques })
          : x.shopName;
      const libelle = fait
        ? t('rechercheGlobale.ajoute')
        : t('rechercheGlobale.ajouter', { nom: x.name });
      return (
        <LigneResultat
          key={`p-${x.cle}`}
          image={x.image}
          icone={ICONES.produits}
          titre={x.name}
          detail={ou ? `${prix} · ${ou}` : prix}
          onPress={() => ajouter(x)}
          accessibilityLabel={libelle}
          dernier={dernier}
          action={
            <BoutonAction fait={fait} onPress={() => ajouter(x)} accessibilityLabel={libelle} />
          }
        />
      );
    }
    if (cle === 'boutiques')
      return (
        <LigneResultat
          key={`b-${x.id}`}
          image={x.cover}
          icone={ICONES.boutiques}
          titre={x.name}
          detail={x.address}
          onPress={() => ouvrirBoutique(x)}
          dernier={dernier}
        />
      );
    if (cle === 'recettes')
      return (
        <LigneResultat
          key={`r-${x.id}`}
          icone={ICONES.recettes}
          titre={x.titre}
          detail={x.minutes > 0 ? dureeTexte((k, o) => t(`menus.${k}`, o), x.minutes) : ''}
          onPress={() => ouvrirDansMenus('recette', x.id)}
          dernier={dernier}
        />
      );
    return (
      <LigneResultat
        key={`e-${x.id}`}
        icone={ICONES.exercices}
        titre={x.libelle}
        detail={x.groupe}
        onPress={() => ouvrirDansMenus('exercice', x.id)}
        dernier={dernier}
      />
    );
  };

  let corps;
  if (section && dq) {
    const liste = listeSection.slice(0, limite);
    corps = (
      <View>
        <TouchableOpacity
          onPress={() => setSection(null)}
          style={s.retour}
          accessibilityRole="button"
          accessibilityLabel={t('rechercheGlobale.retour')}
        >
          <View style={rondNav()}>
            <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
          </View>
          <Text style={s.retourTxt} numberOfLines={1}>
            {t(`rechercheGlobale.sections.${section}`)}
          </Text>
        </TouchableOpacity>
        <View style={s.carte}>{liste.map((x, i) => rendreLigne(section, x, i, liste.length))}</View>
      </View>
    );
  } else if (!dq) {
    corps = recents.length ? (
      <RecherchesRecentes
        recents={recents}
        t={t}
        onChoisir={choisirRecent}
        onRetirer={retirer}
        onToutEffacer={toutEffacer}
      />
    ) : (
      <Empty
        icon="search-outline"
        title={t('rechercheGlobale.videTitre')}
        text={t('rechercheGlobale.videTexte')}
      />
    );
  } else if (!resultats.sections.length) {
    corps = (
      <Empty
        icon="search-outline"
        title={t('rechercheGlobale.aucunTitre')}
        text={t('rechercheGlobale.aucunTexte', { q: dq })}
      />
    );
  } else {
    corps = resultats.sections.map((g) => (
      <SectionResultats
        key={g.cle}
        titre={t(`rechercheGlobale.sections.${g.cle}`)}
        total={g.total}
        plus={g.plus}
        libelleVoirTout={t('rechercheGlobale.voirTout', { n: g.total })}
        onVoirTout={() => {
          hauteurTranche.current = 0;
          setLimite(TRANCHE);
          setSection(g.cle);
          defile.current?.scrollTo?.({ y: 0, animated: false });
        }}
      >
        {g.items.map((x, i) => rendreLigne(g.cle, x, i, g.items.length))}
      </SectionResultats>
    ));
  }

  const centre = !section && (!dq ? !recents.length : !resultats.sections.length);

  return (
    <Modal visible={!!visible} page animationType="slide" onRequestClose={fermer}>
      <KeyboardAvoidingView
        style={[s.racine, { paddingTop: insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.entete}>
          <View style={s.champ}>
            <Ionicons name="search-outline" size={20} color={MARCHE.muted} />
            <TextInput
              ref={champ}
              value={q}
              onChangeText={(v) => {
                setQ(v);
                if (section) setSection(null);
              }}
              placeholder={t('rechercheGlobale.placeholder')}
              placeholderTextColor={MARCHE.faint}
              style={s.saisie}
              autoFocus
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={() => {
                setDq(q.trim());
                memoriser(q);
              }}
              accessibilityLabel={t('rechercheGlobale.placeholder')}
            />
            {q ? (
              <TouchableOpacity
                onPress={effacerSaisie}
                style={s.effacer}
                accessibilityRole="button"
                accessibilityLabel={t('rechercheGlobale.effacerSaisie')}
              >
                <Ionicons name="close-circle" size={20} color={MARCHE.faint} />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            onPress={fermer}
            style={s.annuler}
            accessibilityRole="button"
            accessibilityLabel={t('rechercheGlobale.annuler')}
          >
            <Text style={s.annulerTxt} numberOfLines={1}>
              {t('rechercheGlobale.annuler')}
            </Text>
          </TouchableOpacity>
        </View>
        <ScrollView
          ref={defile}
          style={s.fill}
          onScroll={surDefilement}
          scrollEventThrottle={100}
          contentContainerStyle={[
            s.contenu,
            centre && s.contenuCentre,
            { paddingBottom: insets.bottom + ESPACE.xl },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {corps}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = creerStyles(() => ({
  racine: { flex: 1, backgroundColor: MARCHE.bg },
  fill: { flex: 1 },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: TAILLES.marge,
    paddingEnd: ESPACE.s,
    paddingTop: ESPACE.s,
    paddingBottom: ESPACE.s,
  },
  champ: {
    flex: 1,
    minWidth: 0,
    height: TAILLES.champ,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.champ,
    borderWidth: 1,
    borderColor: MARCHE.borderInput,
    paddingStart: ESPACE.m,
  },
  saisie: {
    flex: 1,
    minWidth: 0,
    height: TAILLES.champ,
    marginStart: ESPACE.s,
    ...TYPO.corps,
    lineHeight: undefined,
    color: MARCHE.ink,
  },
  effacer: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  annuler: { minHeight: TAILLES.icone, justifyContent: 'center', paddingHorizontal: ESPACE.m },
  annulerTxt: { ...TYPO.boutonPetit, color: MARCHE.ink },
  contenu: { paddingHorizontal: TAILLES.marge },
  contenuCentre: { flexGrow: 1, justifyContent: 'center' },
  retour: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TAILLES.icone,
    marginTop: ESPACE.l,
    marginBottom: ESPACE.s,
  },
  retourTxt: {
    ...TYPO.corpsGras,
    fontSize: 17,
    color: MARCHE.ink,
    marginStart: ESPACE.xs,
    flexShrink: 1,
  },
  carte: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    overflow: 'hidden',
  },
}));
