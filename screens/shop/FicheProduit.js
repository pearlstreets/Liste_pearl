// Fiche d'un produit, page plein écran façon AppUser : photo, prix, boutique,
// description, options, instructions spéciales, quantité et « Ajouter ».
// La même partout : produits d'une boutique (ShopsScreen) et Rayons. Posée en
// calque absolu DANS la fenêtre qui l'ouvre (jamais une Modal de plus : conflit
// de Modals iOS). À monter avec key={produit.id} : chaque produit repart de zéro.
// Options : celles du produit si connues, sinon lues (liste, puis boutique /
// fiche) ; une seule option non épuisée est prise d'office. Produit sans prix :
// « Prix sur demande », rien d'ajoutable.
import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { MARCHE, RAYON, TAILLES, TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { useCurrency } from '../../components/commun/devise';
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { getProductOptions } from '../../services/products';
import { optionDOffice, ficheEpuisee, optionEpuisee, plafonner } from '../../lib/variantes';
import { sousCategorie } from '../../lib/sousCategorie';
import { prixSurDemande } from './logiqueAcheter';
import { ImageProduit } from './ImageProduit';

export default function FicheProduit({ produit, boutique, onFermer, onAjouter }) {
  const { t } = useTranslation();
  const { fmtPrice } = useCurrency();
  const insets = useSafeAreaInsets();
  const [qty, setQty] = React.useState(1);
  const [note, setNote] = React.useState('');
  // undefined = en lecture ; null = aucune option.
  const [options, setOptions] = React.useState(() => (produit ? produit.options : null));
  const [option, setOption] = React.useState(() =>
    produit && produit.options ? optionDOffice(produit.options.options) : null
  );
  const produitId = produit ? produit.id : null;
  const boutiqueId = boutique ? boutique.id : null;
  const lire = options === undefined;
  React.useEffect(() => {
    if (!lire) return undefined;
    let vivant = true;
    const appliquer = (o) => {
      if (!vivant) return;
      setOptions(o || null);
      setOption(optionDOffice(o && o.options));
    };
    getProductOptions(produitId, boutiqueId).then(appliquer, () => appliquer(null));
    return () => {
      vivant = false;
    };
  }, [lire, produitId, boutiqueId]);

  if (!produit) return null;
  const surDemande = prixSurDemande(produit);
  const libelleSurDemande = t('shops.prixSurDemande', 'Prix sur demande');
  const opts = options && Array.isArray(options.options) ? options.options : [];
  // Plafond = stock de l'option choisie (null = non suivi).
  const cap = option && option.stock !== null && option.stock !== undefined ? option.stock : null;
  const epuise = ficheEpuisee(opts);
  const aChoisir = opts.length > 1 && !option;
  const bloque = lire || epuise || aChoisir || surDemande;
  const auPlafond = cap !== null && qty >= cap;
  const ajouter = () => {
    if (bloque) return;
    onFermer();
    onAjouter(plafonner(qty, cap), option, note);
  };

  return (
    <KeyboardAvoidingView style={st.plein} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 20 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={st.heroWrap}>
          <ImageProduit uri={produit.image} style={st.hero} iconeTaille={54} />
        </View>
        <View style={st.corps}>
          <Text style={st.nom} numberOfLines={2}>
            {produit.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            {surDemande ? (
              <Text style={st.surDemande} numberOfLines={1}>
                {libelleSurDemande}
              </Text>
            ) : (
              <Text style={st.prix} numberOfLines={1}>
                {fmtPrice(produit.price)}
              </Text>
            )}
            {!surDemande && produit.promo ? (
              <Text style={st.prixBarre} numberOfLines={1}>
                {fmtPrice(produit.basePrice)}
              </Text>
            ) : null}
          </View>
          {boutique && boutique.name ? (
            <Text style={st.boutique} numberOfLines={1}>
              {boutique.name}
            </Text>
          ) : null}
          {boutique && boutique.address ? (
            <View style={st.lieu}>
              <Ionicons name="location-outline" size={16} color={THEME.muted} />
              <Text style={st.lieuTxt} numberOfLines={2}>
                {boutique.address}
              </Text>
            </View>
          ) : null}
          {produit.subcategory ? <Text style={st.sousCat}>{sousCategorie(produit)}</Text> : null}
          {produit.description ? (
            <TexteEquilibre style={st.desc}>{produit.description}</TexteEquilibre>
          ) : null}
          {/* Options : pastilles simples, option épuisée grisée et non sélectionnable. */}
          {opts.length > 0 ? (
            <>
              <Text style={st.section}>{options.libelle || t('stock.option', 'Option')}</Text>
              <View style={st.optWrap}>
                {opts.map((o, i) => {
                  const off = optionEpuisee(o);
                  const on = !!option && option.title === o.title;
                  return (
                    <TouchableOpacity
                      key={String(o.id ?? o.title) + ':' + i}
                      activeOpacity={0.8}
                      disabled={off}
                      onPress={() => {
                        setOption(o);
                        setQty((q) => plafonner(q, o.stock));
                      }}
                      style={[st.opt, on && st.optOn, off && st.optOff]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on, disabled: off }}
                      accessibilityLabel={
                        off ? `${o.title}, ${t('stock.soldOut', 'Épuisé')}` : o.title
                      }
                    >
                      <Text
                        style={[st.optTxt, on && st.optTxtOn, off && st.optTxtOff]}
                        numberOfLines={1}
                      >
                        {o.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}
          {surDemande ? null : (
            <>
              <Text style={st.section}>{t('shops.instructions', 'Instructions spéciales')}</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={t('shops.addComment', 'Ajouter un commentaire')}
                placeholderTextColor={THEME.faint}
                style={st.note}
                multiline
              />
            </>
          )}
        </View>
      </ScrollView>
      {/* Voile discret derrière la barre d'état : l'heure reste lisible sur la photo. */}
      <View pointerEvents="none" style={[st.voileHaut, { height: insets.top }]} />
      {/* Croix hors du défilement (seule sortie de la fiche), toujours sous l'encoche / la barre d'état. */}
      <TouchableOpacity
        onPress={onFermer}
        style={[st.croix, { top: insets.top + 8 }]}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        accessibilityRole="button"
        accessibilityLabel={t('profile.close', 'Fermer')}
      >
        <Ionicons name="close" size={22} color={THEME.ink} />
      </TouchableOpacity>
      {produit.surPlaceSeul ? null : (
        <View style={[st.pied, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
          {surDemande ? null : (
            <TouchableOpacity
              style={[st.qteBtn, qty <= 1 && { opacity: 0.4 }]}
              onPress={() => setQty((q) => Math.max(1, q - 1))}
              accessibilityRole="button"
              accessibilityLabel={t('cart.qtyMinus', 'moins')}
            >
              <Ionicons name="remove" size={20} color={THEME.ink} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[st.ajouter, surDemande && st.ajouterSeul, bloque && st.ajouterOff]}
            activeOpacity={0.9}
            disabled={bloque}
            onPress={ajouter}
            accessibilityRole="button"
            accessibilityState={{ disabled: bloque }}
            accessibilityLabel={surDemande ? libelleSurDemande : t('cart.add', 'Ajouter')}
          >
            {lire && !surDemande ? (
              <ActivityIndicator color={MARCHE.surAccent} />
            ) : (
              <Text style={st.ajouterTxt} numberOfLines={1}>
                {surDemande
                  ? libelleSurDemande
                  : epuise
                    ? t('stock.soldOut', 'Épuisé')
                    : aChoisir
                      ? t('stock.chooseOption', 'Choisissez une option')
                      : `${t('cart.add', 'Ajouter')} ${qty} · ${fmtPrice((Number(produit.price) || 0) * qty)}`}
              </Text>
            )}
          </TouchableOpacity>
          {surDemande ? null : (
            <TouchableOpacity
              style={[st.qteBtn, auPlafond && { opacity: 0.4 }]}
              onPress={() => setQty((q) => plafonner(q + 1, cap))}
              accessibilityRole="button"
              accessibilityLabel={t('cart.qtyPlus', 'plus')}
            >
              <Ionicons name="add" size={20} color={THEME.ink} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const st = creerStyles(() => ({
  plein: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: THEME.bg },
  heroWrap: { width: '100%', height: 300, backgroundColor: THEME.subtle },
  hero: { width: '100%', height: '100%' },
  voileHaut: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    backgroundColor: MARCHE.bg,
    opacity: 0.88,
  },
  croix: {
    position: 'absolute',
    left: 16,
    zIndex: 2,
    elevation: 4,
    width: TAILLES.icone,
    height: TAILLES.icone,
    flexShrink: 0,
    borderRadius: TAILLES.icone / 2,
    backgroundColor: THEME.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...THEME.shadowSm,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  corps: { paddingHorizontal: 20, paddingTop: 16 },
  nom: { fontSize: 22, fontWeight: '700', color: THEME.ink, letterSpacing: -0.4 },
  prix: {
    fontSize: 24,
    fontWeight: '800',
    color: THEME.ink,
    marginTop: 12,
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  surDemande: { fontSize: 18, fontWeight: '700', color: THEME.muted, marginTop: 12, flexShrink: 1 },
  prixBarre: {
    fontSize: 15,
    color: THEME.faint,
    marginLeft: 8,
    marginBottom: 3,
    textDecorationLine: 'line-through',
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  boutique: { fontSize: 16, fontWeight: '600', color: THEME.ink, marginTop: 12 },
  lieu: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  lieuTxt: { fontSize: 13, color: THEME.muted, fontWeight: '600', flex: 1, marginLeft: 6 },
  sousCat: { fontSize: 13, color: THEME.muted, marginTop: 4, fontWeight: '600' },
  desc: { fontSize: 14, color: THEME.muted, marginTop: 16, lineHeight: 21, fontWeight: '500' },
  section: { fontSize: 16, fontWeight: '700', color: THEME.ink, marginTop: 24, marginBottom: 12 },
  note: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: RAYON.champ,
    padding: 16,
    fontSize: 14,
    color: THEME.ink,
    textAlignVertical: 'top',
    backgroundColor: THEME.card,
  },
  pied: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    backgroundColor: THEME.card,
  },
  qteBtn: {
    width: TAILLES.bouton,
    height: TAILLES.bouton,
    flexShrink: 0,
    borderRadius: TAILLES.bouton / 2,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ajouter: {
    flex: 1,
    marginHorizontal: 12,
    borderWidth: 1,
    borderColor: MARCHE.accent,
    backgroundColor: MARCHE.accent,
    borderRadius: RAYON.bouton,
    height: TAILLES.bouton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ajouterSeul: { marginHorizontal: 0 },
  ajouterTxt: { ...TYPO.bouton, color: MARCHE.surAccent },
  ajouterOff: { opacity: 0.45 },
  optWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opt: {
    paddingHorizontal: 16,
    height: 36,
    justifyContent: 'center',
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
    maxWidth: '100%',
  },
  optOn: { borderColor: MARCHE.noir, backgroundColor: MARCHE.noir },
  optOff: { backgroundColor: THEME.subtle, borderColor: THEME.border, opacity: 0.5 },
  optTxt: { ...TYPO.boutonPetit, color: THEME.ink },
  optTxtOn: { color: MARCHE.blanc },
  optTxtOff: { color: THEME.faint },
}));
