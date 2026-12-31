// Écran « Rayons » : recherche dans les produits des boutiques proches, puces
// des vrais rayons (sous-catégories de l'API), « Mes produits préférés »
// (produits habituels tirés des commandes réelles et des favoris), cœur
// favori, bouton + vers le panier et panier flottant avec son total.
// Ouvert depuis l'onglet Acheter et depuis le panier (« Ajouter des produits »).
import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE, RAYON, SERIF, TAILLES, TYPO } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { useCurrency } from '../../../components/commun/devise';
import { VignetteProduit } from '../ImageProduit';
import FicheProduit from '../FicheProduit';
import { prixSurDemande } from '../logiqueAcheter';
import { sousCategorie } from '../../../lib/sousCategorie';
import { optionEpuisee } from '../../../lib/variantes';
import BoutonPanierFlottant from '../../cart/parcours/BoutonPanierFlottant';
import { SqueletteRayons } from '../../../components/ui/squelettes/Acheter';
import { useGlisserPourFermer, ZoneFermer } from '../../../components/ui/GlisserPourFermer';
import { usePoigneePage } from '../../cart/orders/PoigneePage';
import {
  listerRayons,
  filtrerParRayon,
  chercherProduits,
  grouperParRayon,
  prixAuKgLProduit,
  formatProduit,
} from '../../../lib/rayons';
import {
  useProduitsBoutiques,
  useFavorisProduits,
  useQuantitesPanier,
  useProduitsHabituels,
  ajouterProduit,
  enregistrerDansPanier,
} from './useRayons';
import { creerStyles } from '../../../components/ui/apparence';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { useRechercheVide } from '../../../services/ecransUsage';

export const PUCE_PREFERES = 'preferes';
export const PUCE_TOUT = 'tout';
const PAR_RAYON_DECOUVERTE = 6;
const RAYONS_DECOUVERTE = 5;

const libelleRayon = (p) => sousCategorie(p);

// masquerBarreLocale : la barre « Voir le panier » est montée par Acheter (pas de
// seconde barre ici).
export default function RayonsScreen({
  onFermer,
  onVoirPanier,
  masquerBarreLocale = false,
  puceInitiale = PUCE_TOUT,
  rechercheInitiale = '',
  retourRef = null,
}) {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  const insets = useSafeAreaInsets();
  const { produits, chargement, incomplet, erreur, recharger } = useProduitsBoutiques(true, { partiel: true });
  const { favoris, estFavori, basculer } = useFavorisProduits(true);
  const qtes = useQuantitesPanier();
  const { habituels, pret } = useProduitsHabituels(produits, favoris, true);
  const [recherche, setRecherche] = React.useState(rechercheInitiale || '');
  const [puce, setPuce] = React.useState(puceInitiale);
  const [enCours, setEnCours] = React.useState(null); // cle du produit dont on lit les options
  const [choix, setChoix] = React.useState(null); // { produit, options }
  // Fiche du produit touché (photo, options, ajout), la même que dans une boutique.
  const [fiche, setFiche] = React.useState(null);
  // Feuille du choix d'option : toucher le haut ou la glisser vers le bas la ferme (même geste partout).
  const glisserChoix = useGlisserPourFermer(() => setChoix(null));
  // Retour Android : la fenêtre (Modal) qui porte cette page le reçoit. Fiche ou choix d'option
  // ouvert : seul celui-ci se ferme (rend true), la page Rayons reste ouverte.
  React.useEffect(() => {
    if (!retourRef) return undefined;
    retourRef.current = () => {
      if (fiche) { setFiche(null); return true; }
      if (choix) { setChoix(null); return true; }
      return false;
    };
    return () => { retourRef.current = null; };
  }, [retourRef, fiche, choix]);
  // Page Rayons : poignée en haut, la toucher ou glisser la page vers le bas la ferme (comme la croix).
  const haut = usePoigneePage(onFermer, 8, true);

  const rayons = React.useMemo(() => listerRayons(produits), [produits]);

  // Lignes de la liste : titres, message, produits.
  const lignes = React.useMemo(() => {
    const out = [];
    const produitsDe = (liste) =>
      liste.forEach((p) => out.push({ type: 'produit', cle: 'p' + p.cle, p }));
    if (recherche.trim()) {
      const base =
        puce !== PUCE_TOUT && puce !== PUCE_PREFERES ? filtrerParRayon(produits, puce) : produits;
      const res = chercherProduits(base, recherche, libelleRayon);
      // Liste encore incomplète : jamais « aucun résultat ».
      if (!res.length && !incomplet) out.push({ type: 'vide', cle: 'vide', texte: t('rayons.aucunResultat') });
      produitsDe(res);
      return out;
    }
    if (puce === PUCE_PREFERES) {
      if (habituels.length) {
        grouperParRayon(habituels).forEach((g) => {
          out.push({
            type: 'titre',
            cle: 't' + g.cle,
            texte: g.nom
              ? libelleRayon({ subcategory: g.nom, subcategorySlug: g.slug })
              : t('rayons.autres'),
          });
          produitsDe(g.produits);
        });
        return out;
      }
      if (!pret || incomplet) return out;
      out.push({ type: 'message', cle: 'msg', texte: t('rayons.futursHabituels') });
      out.push({ type: 'surtitre', cle: 'st', texte: t('rayons.produitsDuRayon') });
      rayons.slice(0, RAYONS_DECOUVERTE).forEach((r) => {
        out.push({
          type: 'titre',
          cle: 't' + r.cle,
          texte: libelleRayon({ subcategory: r.nom, subcategorySlug: r.slug }),
          rayon: r.cle,
        });
        produitsDe(filtrerParRayon(produits, r.cle).slice(0, PAR_RAYON_DECOUVERTE));
      });
      return out;
    }
    produitsDe(puce === PUCE_TOUT ? produits : filtrerParRayon(produits, puce));
    return out;
  }, [recherche, puce, produits, habituels, pret, incomplet, rayons, t]);
  useRechercheVide(!chargement && !erreur && lignes.some((l) => l.type === 'vide' && l.cle === 'vide'), recherche);

  const ajouter = async (p, option) => {
    if (enCours) return;
    setEnCours(p.cle);
    try {
      const r = await ajouterProduit(p, option);
      if (r && r.options) setChoix({ produit: p, options: r.options });
      else setChoix(null);
    } catch (_) {
      // Rien n'est ajouté, le bouton redevient disponible.
    } finally {
      setEnCours(null);
    }
  };

  const Puce = ({ valeur, libelle, icone }) => {
    const on = puce === valeur;
    return (
      <TouchableOpacity
        onPress={() => setPuce(valeur)}
        activeOpacity={0.85}
        style={[st.puce, on && st.puceOn]}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={libelle}
      >
        {icone ? (
          <Ionicons
            name={on ? icone : `${icone}-outline`}
            size={16}
            color={on ? MARCHE.surAccent : THEME.ink}
            style={{ marginRight: 8 }}
          />
        ) : null}
        <Text style={[st.puceTxt, on && st.puceTxtOn]} numberOfLines={1}>
          {libelle}
        </Text>
      </TouchableOpacity>
    );
  };

  const rendreProduit = (p) => {
    const auKg = prixAuKgLProduit(p);
    const format = formatProduit(p);
    const fav = estFavori(p);
    const qte = qtes[`${p.shopId}:${p.id}`] || 0;
    const nom = p.name;
    const surDemande = prixSurDemande(p);
    return (
      <View style={st.ligne}>
        {/* Photo et texte ouvrent la fiche ; cœur et « + » sont des FRÈRES (jamais un
            touchable dans un autre : onPress externe avalé sur iOS). */}
        <TouchableOpacity
          activeOpacity={0.7}
          style={st.ouvrir}
          onPress={() => setFiche(p)}
          accessibilityRole="button"
          accessibilityLabel={nom}
        >
        <VignetteProduit uri={p.image} name={nom} size={72} />
        <View style={st.corps}>
          <Text style={st.nom} numberOfLines={2}>
            {nom}
          </Text>
          {p.shopName ? (
            <Text style={st.marque} numberOfLines={1}>
              {p.shopName}
            </Text>
          ) : null}
          {format ? (
            <Text style={st.format} numberOfLines={1}>
              {format}
            </Text>
          ) : null}
          {/* Sans prix : « Prix sur demande » (jamais 0,00 €), la fiche s'ouvre au toucher. */}
          {surDemande ? (
            <Text style={st.surDemande} numberOfLines={1}>{t('shops.prixSurDemande', 'Prix sur demande')}</Text>
          ) : (
          <View style={st.prixLigne}>
            <Text style={st.prix} numberOfLines={1}>{fmtPrice(Number(p.price) || 0)}</Text>
            {p.promo && Number(p.basePrice) > Number(p.price) ? (
              <Text style={st.prixBarre} numberOfLines={1}>{fmtPrice(Number(p.basePrice))}</Text>
            ) : null}
          </View>
          )}
          {auKg && !surDemande ? (
            <Text style={st.unite}>
              {t('commande.prixParUnite', { prix: fmtPrice(auKg.valeur), unite: auKg.unite })}
            </Text>
          ) : null}
        </View>
        </TouchableOpacity>
        <View style={st.actions}>
          <TouchableOpacity
            onPress={() => basculer(p)}
            activeOpacity={0.8}
            style={st.coeur}
            accessibilityRole="button"
            accessibilityState={{ selected: fav }}
            accessibilityLabel={
              fav
                ? t('rayons.retirerFavori', { produit: nom })
                : t('rayons.ajouterFavori', { produit: nom })
            }
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons
              name={fav ? 'heart' : 'heart-outline'}
              size={19}
              color={fav ? THEME.terra : THEME.muted}
            />
          </TouchableOpacity>
          {/* Produit sans prix : aucun « + », jamais ajouté au panier. */}
          {surDemande ? null : (
          <TouchableOpacity
            onPress={() => ajouter(p)}
            activeOpacity={0.85}
            disabled={!!enCours}
            style={[st.plus, qte > 0 && st.plusQte]}
            accessibilityRole="button"
            accessibilityLabel={t('commande.ajouterProduit', { produit: nom })}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            {enCours === p.cle ? (
              <ActivityIndicator size="small" color={MARCHE.surAccent} />
            ) : qte > 0 ? (
              <Text style={st.plusTxt}>{qte}</Text>
            ) : (
              <Ionicons name="add" size={22} color={MARCHE.surAccent} />
            )}
          </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const rendreLigne = ({ item }) => {
    if (item.type === 'produit') return rendreProduit(item.p);
    if (item.type === 'titre') {
      return (
        <View style={st.titreLigne}>
          <Text style={st.titre} numberOfLines={1}>
            {item.texte}
          </Text>
          {item.rayon ? (
            <TouchableOpacity
              onPress={() => setPuce(item.rayon)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
            >
              <Text style={st.lien} numberOfLines={1}>{t('rayons.voirPlus')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      );
    }
    if (item.type === 'surtitre') return <Text style={st.surtitre}>{item.texte}</Text>;
    if (item.type === 'message') {
      return (
        <View style={st.message}>
          <Ionicons name="sparkles-outline" size={20} color={THEME.ink} />
          <TexteEquilibre style={st.messageTxt}>{item.texte}</TexteEquilibre>
        </View>
      );
    }
    return <TexteEquilibre style={st.vide}>{item.texte}</TexteEquilibre>;
  };

  const opts =
    choix && choix.options && Array.isArray(choix.options.options) ? choix.options.options : [];

  return (
    <Animated.View style={[{ flex: 1 }, haut.glisser.style]}>
    {/* Page ouverte en fenêtre (Modal) : la zone sûre vient du fournisseur de l'app
        (SafeAreaView dans une Modal peut lire 0, croix alors sous l'encoche). */}
    <View style={[st.ecran, { paddingTop: insets.top }]}>
      <ZoneFermer glisser={haut.glisser} label={t('profile.close', 'Fermer')} style={haut.zoneStyle} />
      <View style={[st.entete, { paddingTop: haut.paddingTopEntete }]}>
        <TouchableOpacity
          onPress={onFermer}
          style={st.rond}
          accessibilityRole="button"
          accessibilityLabel={t('profile.close', 'Fermer')}
        >
          <Ionicons name="close" size={20} color={THEME.ink} />
        </TouchableOpacity>
        <Text style={st.titreEcran} numberOfLines={1}>{t('rayons.titre')}</Text>
        <View style={{ width: TAILLES.icone }} />
      </View>
      <View style={st.recherche}>
        <Ionicons name="search-outline" size={18} color={THEME.faint} />
        <TextInput
          value={recherche}
          onChangeText={setRecherche}
          placeholder={t('rayons.rechercheExemple')}
          placeholderTextColor={THEME.faint}
          style={st.champ}
          returnKeyType="search"
          accessibilityLabel={t('rayons.rechercher')}
        />
        {recherche ? (
          <TouchableOpacity
            onPress={() => setRecherche('')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('rayons.effacer')}
          >
            <Ionicons name="close-circle" size={18} color={THEME.faint} />
          </TouchableOpacity>
        ) : null}
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={st.puces}
          keyboardShouldPersistTaps="handled"
        >
          <Puce valeur={PUCE_PREFERES} libelle={t('rayons.mesPreferes')} icone="heart" />
          <Puce valeur={PUCE_TOUT} libelle={t('rayons.tout')} />
          {rayons.map((r) => (
            <Puce
              key={r.cle}
              valeur={r.cle}
              libelle={libelleRayon({ subcategory: r.nom, subcategorySlug: r.slug })}
            />
          ))}
        </ScrollView>
      </View>
      {chargement ? (
        <SqueletteRayons />
      ) : erreur ? (
        <View style={st.centre}>
          <TexteEquilibre style={st.vide}>{t('rayons.erreur')}</TexteEquilibre>
          <TouchableOpacity
            onPress={recharger}
            style={[st.btnBlanc, { marginTop: 12 }]}
            accessibilityRole="button"
          >
            <Text style={st.btnBlancTxt} numberOfLines={1}>{t('rayons.reessayer')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={lignes}
          keyExtractor={(l) => l.cle}
          renderItem={rendreLigne}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            paddingHorizontal: TAILLES.marge,
            paddingBottom: 100 + insets.bottom,
          }}
          ListEmptyComponent={
            !incomplet && (pret || puce !== PUCE_PREFERES) ? (
              <TexteEquilibre style={st.vide}>{t('rayons.aucunProduit')}</TexteEquilibre>
            ) : (
              <View style={{ marginHorizontal: -TAILLES.marge }}>
                <SqueletteRayons nombre={5} />
              </View>
            )
          }
          initialNumToRender={12}
          windowSize={7}
        />
      )}
      {!choix && !fiche && !masquerBarreLocale ? <BoutonPanierFlottant onPress={onVoirPanier} /> : null}

      {choix ? (
        <View style={st.fond}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setChoix(null)}
            accessibilityLabel={t('profile.close', 'Fermer')}
          />
          <Animated.View style={[st.feuille, { paddingBottom: Math.max(insets.bottom, 12) }, glisserChoix.style]}>
            <ZoneFermer glisser={glisserChoix} label={t('profile.close', 'Fermer')} style={st.zoneFermer} />
            <Text style={st.feuilleTitre} numberOfLines={2}>
              {choix.produit.name}
            </Text>
            {choix.options.libelle ? <Text style={st.marque}>{choix.options.libelle}</Text> : null}
            <ScrollView style={{ maxHeight: 320, marginTop: 8 }}>
              {opts.map((o, i) => {
                const epuisee = optionEpuisee(o);
                return (
                  <TouchableOpacity
                    key={String(o.id != null ? o.id : i)}
                    disabled={epuisee || !!enCours}
                    activeOpacity={0.85}
                    onPress={() => ajouter(choix.produit, o)}
                    style={[st.option, epuisee && { opacity: 0.45 }]}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: epuisee }}
                  >
                    <Text style={st.optionTxt} numberOfLines={1}>
                      {o.title}
                    </Text>
                    {epuisee ? (
                      <Text style={st.marque}>{t('rayons.epuise')}</Text>
                    ) : (
                      <Ionicons name="add" size={20} color={THEME.ink} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      ) : null}
      {fiche ? (
        <FicheProduit
          key={fiche.cle}
          produit={fiche}
          boutique={{ id: fiche.shopId, name: fiche.shopName, category: fiche.category }}
          onFermer={() => setFiche(null)}
          onAjouter={(qty, option, note) => {
            enregistrerDansPanier(
              { id: fiche.shopId, name: fiche.shopName, category: fiche.category },
              fiche,
              { qty, option, note }
            ).catch(() => {});
          }}
        />
      ) : null}
    </View>
    </Animated.View>
  );
}

const st = creerStyles(() => ({
  ecran: { flex: 1, backgroundColor: THEME.bg },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 8,
    paddingBottom: 8,
  },
  rond: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    flexShrink: 0,
    borderRadius: TAILLES.icone / 2,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titreEcran: { flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 22, color: THEME.ink },
  recherche: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.champ,
    marginHorizontal: TAILLES.marge,
    marginTop: 12,
    paddingHorizontal: 16,
    borderRadius: RAYON.champ,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.borderInput,
  },
  champ: { flex: 1, marginLeft: 8, fontSize: 15.5, color: THEME.ink, paddingVertical: 0 },
  puces: { paddingHorizontal: TAILLES.marge, paddingVertical: 12 },
  puce: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: 16,
    borderRadius: RAYON.puce,
    marginRight: 8,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  puceOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  puceTxt: { ...TYPO.boutonPetit, color: THEME.ink, maxWidth: 180 },
  puceTxtOn: { color: MARCHE.surAccent },
  ligne: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.border,
  },
  ouvrir: { flex: 1, flexDirection: 'row', alignItems: 'flex-start' },
  corps: { flex: 1, marginLeft: 12 },
  nom: { fontSize: 16, fontWeight: '600', color: THEME.ink, lineHeight: 20 },
  marque: { fontSize: 12.5, color: THEME.muted, marginTop: 2 },
  format: { fontSize: 12.5, color: THEME.faint, marginTop: 1 },
  prixLigne: { flexDirection: 'row', alignItems: 'baseline', marginTop: 6 },
  surDemande: { fontSize: 14, fontWeight: '600', color: THEME.muted, marginTop: 4 },
  prix: { fontSize: 15.5, fontWeight: '800', color: THEME.ink, flexShrink: 0, fontVariant: ['tabular-nums'] },
  prixBarre: {
    fontSize: 12.5,
    color: THEME.faint,
    textDecorationLine: 'line-through',
    marginLeft: 6,
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  unite: { fontSize: 11.5, color: THEME.faint, marginTop: 2 },
  actions: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: 8,
    alignSelf: 'stretch',
  },
  coeur: {
    width: 34,
    height: 34,
    flexShrink: 0,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: {
    width: 38,
    height: 38,
    flexShrink: 0,
    borderRadius: 19,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  plusQte: { borderWidth: 2, borderColor: MARCHE.terra },
  plusTxt: { color: MARCHE.surAccent, fontWeight: '800', fontSize: 15 },
  titreLigne: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 2,
  },
  titre: { flex: 1, fontWeight: '800', fontStyle: 'italic', fontSize: 20, lineHeight: 28, color: THEME.ink },
  surtitre: {
    fontSize: 12.5,
    fontWeight: '700',
    color: THEME.muted,
    marginTop: 16,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  lien: { fontSize: 15, fontWeight: '600', color: MARCHE.terra, marginLeft: 8, flexShrink: 0 },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.subtle,
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    marginTop: 4,
  },
  messageTxt: { flex: 1, marginLeft: 12, fontSize: 14, color: THEME.ink, lineHeight: 20 },
  vide: { textAlign: 'center', color: THEME.muted, fontSize: 14, marginTop: 32 },
  centre: { alignItems: 'center', paddingHorizontal: TAILLES.marge },
  btnBlanc: {
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    backgroundColor: MARCHE.second,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnBlancTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  fond: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: MARCHE.voile,
    justifyContent: 'flex-end',
  },
  feuille: {
    backgroundColor: THEME.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: TAILLES.marge,
    paddingTop: 16,
  },
  // Poignée « toucher / glisser pour fermer » sur toute la largeur, en haut de la feuille.
  zoneFermer: { marginTop: -16, marginBottom: -8, marginHorizontal: -TAILLES.marge },
  feuilleTitre: { fontWeight: '700', fontSize: 19, color: THEME.ink },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.border,
  },
  optionTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: THEME.ink, marginRight: 12 },
}));
