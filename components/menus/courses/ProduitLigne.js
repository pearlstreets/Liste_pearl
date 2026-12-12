// Ligne d'ingrédient avec le produit retenu chez une boutique Pearl Streets proche :
// photo, nom, boutique, format, prix, quantité, « Changer » et « J'ai déjà » (petites quantités).
import React, { memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { Stepper } from '../ui';
import ImageCache from '../../commun/ImageCache';
import { productFormat, QTY_MAX } from '../../../lib/menus/pearl';
import { formatEur } from '../../../lib/menus';
import { creerStyles } from '../../ui/apparence';

export const PetitBouton = memo(function PetitBouton({ label, onPress, icon, plein }) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      style={[s.petit, plein && s.petitPlein]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={16}
          color={plein ? MARCHE.blanc : T.ink}
          style={{ marginRight: 8 }}
        />
      ) : null}
      <Text style={[s.petitTxt, plein && { color: MARCHE.blanc }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
});

/** Photo du produit, sinon une pastille neutre (jamais d'image vide). */
export const PhotoProduit = memo(function PhotoProduit({ uri, size = 56 }) {
  const box = { width: size, height: size, borderRadius: 12 };
  if (uri) {
    return (
      <ImageCache
        source={{ uri }}
        resizeMode="cover"
        style={[box, { backgroundColor: T.subtle }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    );
  }
  return (
    <View style={[box, s.photoVide]}>
      <Ionicons name="basket-outline" size={Math.round(size * 0.42)} color={T.faint} />
    </View>
  );
});

const ProduitLigne = memo(function ProduitLigne({
  lineKey,
  name,
  need,
  choice,
  lang,
  onQty,
  onChange,
  onHave,
  labels,
}) {
  const { offer, qty, others } = choice;
  const p = offer.product || {};
  const fmt = productFormat(p.name);
  const base = Number(p.basePrice);
  const promo = p.promo && base > offer.price;
  return (
    <View style={[s.carte, !(qty > 0) && { opacity: 0.6 }]}>
      <View style={s.haut}>
        <Text style={s.ingredient} numberOfLines={1}>
          {name}
        </Text>
        {need ? (
          <Text style={s.besoin} numberOfLines={1}>
            {need}
          </Text>
        ) : null}
      </View>
      <View style={s.produit}>
        <PhotoProduit uri={p.image} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.nom} numberOfLines={2}>
            {p.name}
          </Text>
          <Text style={s.boutique} numberOfLines={1}>
            {fmt ? `${offer.shop.name} · ${fmt.label}` : offer.shop.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 3 }}>
            <Text style={s.prix}>{formatEur(offer.price, lang)}</Text>
            {promo ? <Text style={s.barre}>{formatEur(base, lang)}</Text> : null}
          </View>
        </View>
      </View>
      <View style={s.bas}>
        <Stepper
          value={qty}
          min={0}
          max={QTY_MAX}
          label={labels.qty}
          onChange={(v) => onQty(lineKey, v)}
        />
        <View style={{ flex: 1 }} />
        {onHave ? (
          <PetitBouton icon="home-outline" label={labels.have} onPress={() => onHave(lineKey)} />
        ) : null}
        {others > 0 ? (
          <PetitBouton
            icon="swap-horizontal"
            label={labels.change}
            onPress={() => onChange(lineKey)}
          />
        ) : null}
      </View>
    </View>
  );
});

export default ProduitLigne;

const s = creerStyles(() => ({
  carte: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 16,
    marginBottom: 12,
  },
  haut: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 8 },
  ingredient: { flex: 1, fontSize: 13, fontWeight: '600', color: T.muted, marginRight: 8 },
  besoin: { fontSize: 12, color: T.faint, maxWidth: '45%', textAlign: 'right' },
  produit: { flexDirection: 'row', alignItems: 'center' },
  photoVide: { backgroundColor: T.subtle, alignItems: 'center', justifyContent: 'center' },
  nom: { fontSize: 15, fontWeight: '600', color: T.ink },
  boutique: { fontSize: 12, color: T.muted, marginTop: 2 },
  prix: { fontSize: 15, fontWeight: '700', color: T.ink },
  barre: {
    fontSize: 12,
    color: T.faint,
    textDecorationLine: 'line-through',
    marginLeft: 6,
  },
  bas: { flexDirection: 'row', alignItems: 'center', marginTop: 12, flexWrap: 'wrap' },
  petit: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: 12,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: T.borderInput,
    backgroundColor: MARCHE.second,
    marginLeft: 8,
  },
  petitPlein: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  petitTxt: { ...TYPO.boutonPetit, color: T.ink },
}));
