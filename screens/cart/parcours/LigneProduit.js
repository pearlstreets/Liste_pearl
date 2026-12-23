// Ligne d'un article du panier : case, photo, nom et prix sur la même ligne, détail
// (marque, format, prix au kilo ou au litre quand il se calcule), puis quantité et
// « Changer » (remplacer par un autre produit de la même boutique). `motif` :
// article à commander ailleurs ou indisponible, montré sans case active ni quantité.
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import RepeatButton from '../../../components/ui/RepeatButton';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { VignetteProduit } from '../../shop/ImageProduit';
import { libelleDetail } from '../../../lib/libelleDetail';
import { cartStyles } from '../cartStyles';
import { prixAuKgL } from './logique';
import { ps } from './styles';

function LigneProduit({ item, coche, onCocher, onQuantite, onRetirer, onChanger, fmtPrice, t, separateur, motif }) {
  const nom = t('productNames.' + (item.name || item.title), { defaultValue: item.name || item.title });
  // La boutique est déjà en titre de la carte : seule une vraie marque s'affiche ici.
  const vraieMarque = item.brand || item.marque || '';
  const marque = vraieMarque !== item.shop ? vraieMarque : '';
  const format = [
    item.variant && item.variant.title ? String(item.variant.title) : '',
    item.detail ? libelleDetail(item.detail, t) : '',
  ].filter(Boolean).join(' · ');
  const auKg = item.unitPrice
    ? null
    : prixAuKgL(item.price, item.variant && item.variant.title, item.detail, item.name || item.title);
  const prixUnite = item.unitPrice
    ? String(item.unitPrice)
    : auKg
      ? t('commande.prixParUnite', { prix: fmtPrice(auKg.valeur), unite: auKg.unite })
      : '';
  const qty = Number(item.qty || 1);
  // Une seule ligne grise sous le nom : marque, format, prix à l'unité, prix au kilo.
  const detail = [
    marque,
    format,
    qty > 1 ? t('commande.prixLUnite', { prix: fmtPrice(Number(item.price || 0)) }) : '',
    prixUnite,
  ].filter(Boolean).join(' · ');
  // Corbeille : à la place du moins quand il reste un seul article, ou seule quand l'article est bloqué.
  const corbeille = (
    <TouchableOpacity onPress={onRetirer} activeOpacity={0.7} style={ps.stepBtn} hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
      accessibilityRole="button" accessibilityLabel={`${t('cart.delete', 'Supprimer')}, ${nom}`}>
      <Ionicons name="trash-outline" size={17} color={THEME.ink} />
    </TouchableOpacity>
  );
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onCocher} disabled={!!motif} style={[ps.ligne, separateur && cartStyles.productDivider]}>
      <TouchableOpacity onPress={onCocher} disabled={!!motif} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={ps.ligneCase}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!coche, disabled: !!motif }} accessibilityLabel={motif ? `${nom}, ${motif}` : nom}>
        <View style={[cartStyles.check, !!coche && cartStyles.checkOn, !!motif && ps.caseInactive]}>
          {coche ? <Ionicons name="checkmark-sharp" size={17} color={MARCHE.blanc} /> : null}
        </View>
      </TouchableOpacity>
      <View style={ps.lignePhoto}>
        <VignetteProduit uri={item.image} name={item.name || item.title} size={76} />
      </View>
      <View style={ps.ligneCorps}>
        <View style={ps.ligneHaut}>
          <Text style={ps.ligneNom} numberOfLines={2}>{nom}</Text>
          <Text style={ps.lignePrix} numberOfLines={1}>{fmtPrice(Number(item.price || 0) * qty)}</Text>
        </View>
        {detail ? <Text style={ps.ligneFormat} numberOfLines={2}>{detail}</Text> : null}
        {motif ? (
          <View style={ps.ligneBas}>
            <Text style={ps.ligneMotif}>{motif}</Text>
            <View style={ps.stepper}>{corbeille}</View>
          </View>
        ) : (
        <View style={ps.ligneBas}>
          <View style={ps.stepper}>
            {qty > 1 ? (
              <RepeatButton onPress={() => onQuantite(-1)} onLongAction={() => onQuantite(-1)} style={ps.stepBtn}
                accessibilityLabel={t('cart.qtyMinus', 'moins')}>
                <Ionicons name="remove" size={18} color={THEME.ink} />
              </RepeatButton>
            ) : corbeille}
            <Text style={ps.stepQty} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{qty}</Text>
            <RepeatButton onPress={() => onQuantite(1)} onLongAction={() => onQuantite(1)} style={ps.stepBtn}
              accessibilityLabel={t('cart.qtyPlus', 'plus')}>
              <Ionicons name="add" size={18} color={THEME.ink} />
            </RepeatButton>
          </View>
          {onChanger ? (
            <TouchableOpacity onPress={onChanger} activeOpacity={0.7} style={ps.changer} accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel={t('commande.changerProduit', { produit: nom })}>
              <Ionicons name="swap-horizontal" size={16} color={THEME.ink} />
              <Text style={ps.changerTxt} numberOfLines={1}>{t('commande.changer')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// Rangée mémoïsée : les callbacks (onCocher, onQuantite…) sont recréés à chaque
// rendu du panier mais passent par une ref côté écran, donc seuls les
// données affichées comptent pour décider de re-rendre.
function memeLigne(a, b) {
  return a.item === b.item && a.coche === b.coche && a.fmtPrice === b.fmtPrice
    && a.t === b.t && a.separateur === b.separateur && a.motif === b.motif;
}
export default React.memo(LigneProduit, memeLigne);
