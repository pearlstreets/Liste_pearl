// Ligne d'un article du panier : case, photo, nom, marque ou boutique,
// format, prix au kilo ou au litre quand il se calcule, quantité, bouton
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
  const marque = item.brand || item.marque || item.shop || '';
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
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onCocher} disabled={!!motif} style={[ps.ligne, separateur && cartStyles.productDivider]}>
      <TouchableOpacity onPress={onCocher} disabled={!!motif} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginTop: 16 }}
        accessibilityRole="checkbox" accessibilityState={{ checked: !!coche, disabled: !!motif }} accessibilityLabel={motif ? `${nom}, ${motif}` : nom}>
        <View style={[cartStyles.check, !!coche && cartStyles.checkOn, !!motif && ps.caseInactive]}>
          {coche ? <Ionicons name="checkmark-sharp" size={17} color={MARCHE.blanc} /> : null}
        </View>
      </TouchableOpacity>
      <View style={[ps.vignetteRonde, { marginLeft: 12 }]}>
        <VignetteProduit uri={item.image} name={item.name || item.title} size={60} />
      </View>
      <View style={ps.ligneCorps}>
        <Text style={ps.ligneNom} numberOfLines={2}>{nom}</Text>
        {marque ? <Text style={ps.ligneMarque} numberOfLines={1}>{marque}</Text> : null}
        {format ? <Text style={ps.ligneFormat} numberOfLines={1}>{format}</Text> : null}
        {motif ? <Text style={ps.ligneMotif}>{motif}</Text> : (
        <View style={ps.ligneBas}>
          <View style={ps.stepper}>
            <RepeatButton onPress={() => onQuantite(-1)} onLongAction={() => onQuantite(-1)} style={ps.stepBtn}
              accessibilityLabel={t('cart.qtyMinus', 'moins')}>
              <Ionicons name="remove" size={16} color={THEME.ink} />
            </RepeatButton>
            <Text style={ps.stepQty} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{qty}</Text>
            <RepeatButton onPress={() => onQuantite(1)} onLongAction={() => onQuantite(1)} style={[ps.stepBtn, ps.stepBtnPlus]}
              accessibilityLabel={t('cart.qtyPlus', 'plus')}>
              <Ionicons name="add" size={16} color={MARCHE.accent} />
            </RepeatButton>
          </View>
          {onChanger ? (
            <TouchableOpacity onPress={onChanger} activeOpacity={0.85} style={ps.changer} accessibilityRole="button"
              accessibilityLabel={t('commande.changerProduit', { produit: nom })}>
              <Text style={ps.changerTxt} numberOfLines={1}>{t('commande.changer')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        )}
      </View>
      <View style={ps.ligneCote}>
        <Text style={ps.lignePrix} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{fmtPrice(Number(item.price || 0) * qty)}</Text>
        {qty > 1 ? <Text style={ps.ligneUnite}>{t('commande.prixLUnite', { prix: fmtPrice(Number(item.price || 0)) })}</Text> : null}
        {prixUnite ? <Text style={ps.ligneUnite}>{prixUnite}</Text> : null}
        <TouchableOpacity onPress={onRetirer} activeOpacity={0.8} style={ps.corbeille} accessibilityRole="button"
          accessibilityLabel={t('cart.delete', 'Supprimer')}>
          <Ionicons name="trash-outline" size={15} color={THEME.danger} />
        </TouchableOpacity>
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
