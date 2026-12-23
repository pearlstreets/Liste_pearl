// Bas du panier : mode de réception (Livraison, Retrait, Drive), articles, frais de réception, puis
// « Finaliser la commande · total ». Un mode que la boutique ne propose pas est grisé ; le toucher dit pourquoi.
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE, RAYON, TAILLES } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { creerStyles } from '../../../components/ui/apparence';
import { raisonRefus } from './comparaison';

function Montant({ label, valeur, discret }) {
  return (
    <View style={s.rangee}>
      <Text style={s.label} numberOfLines={1}>{label}</Text>
      <Text style={[s.valeur, discret && s.valeurDiscrete]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{valeur}</Text>
    </View>
  );
}

export default function BasPanier({ mode, onMode, boutiques, driveDispo, nbArticles, sousTotal, frais, libelleFrais, pourboire, remise, total, onFinaliser, onHauteur, fmtPrice }) {
  const { t } = useTranslation();
  const [refuse, setRefuse] = React.useState(null); // mode grisé touché : sa raison reste affichée
  const choix = [['delivery', 'bicycle', t('cart.delivery')], ['collect', 'storefront', t('cart.collect')], ['drive', 'car', t('drive.titre')]];
  const raison = refuse ? raisonRefus(refuse, boutiques, driveDispo, t) : '';
  const complet = mode !== 'delivery' || frais != null; // frais inconnus : aucun total sur le bouton
  return (
    <View style={s.carte} onLayout={(e) => onHauteur(Math.round(e.nativeEvent.layout.height))}>
      <View style={s.segments} accessibilityRole="radiogroup" accessibilityLabel={t('commande.modeLivraison')}>
        {choix.map(([cle, icone, texte]) => {
          const actif = cle === mode;
          const motif = raisonRefus(cle, boutiques, driveDispo, t);
          return (
            <TouchableOpacity key={cle} activeOpacity={0.8} style={[s.segment, actif && s.segmentOn, !!motif && s.segmentOff]}
              onPress={() => { if (motif) { setRefuse(cle); return; } setRefuse(null); onMode(cle); }}
              accessibilityRole="radio" accessibilityState={{ selected: actif, disabled: !!motif }} accessibilityLabel={motif ? `${texte}, ${motif}` : texte}>
              <Ionicons name={icone} size={16} color={actif ? MARCHE.surAccent : THEME.ink} />
              <Text style={[s.segmentTxt, actif && s.segmentTxtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{texte}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {raison ? <Text style={s.raison} numberOfLines={2} accessibilityLiveRegion="polite">{raison}</Text> : null}
      <View style={s.montants}>
        <Montant label={t('counts.items', { count: nbArticles })} valeur={fmtPrice(sousTotal)} />
        {mode === 'delivery'
          ? <Montant label={t('cart.delivery')} valeur={frais != null ? (frais > 0 ? fmtPrice(frais) : t('cart.free')) : libelleFrais} discret={frais == null} />
          : <Montant label={mode === 'drive' ? t('drive.titre') : t('cart.collect')} valeur={t('cart.free')} />}
        {mode === 'delivery' && pourboire > 0 ? <Montant label={t('cart.tip')} valeur={fmtPrice(pourboire)} /> : null}
        {remise > 0 ? <Montant label={t('commande.codePromo')} valeur={`- ${fmtPrice(remise)}`} /> : null}
      </View>
      <TouchableOpacity activeOpacity={0.9} onPress={onFinaliser} style={s.cta} accessibilityRole="button"
        accessibilityLabel={complet ? `${t('commande.finaliser')} · ${fmtPrice(total)}` : t('commande.finaliser')}>
        <Text style={[s.ctaTxt, !complet && s.ctaTxtSeul]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t('commande.finaliser')}</Text>
        {complet ? (
          <View style={s.ctaTotal}>
            <Text style={s.ctaTotalTxt} numberOfLines={1}>{fmtPrice(total)}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    </View>
  );
}

const s = creerStyles(() => ({
  carte: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: THEME.card, padding: 12, borderRadius: RAYON.carte, borderWidth: 1, borderColor: THEME.border, ...THEME.shadow },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, minWidth: 0, height: 40, borderRadius: RAYON.segment, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: THEME.subtle },
  segmentOn: { backgroundColor: MARCHE.accent },
  segmentOff: { opacity: 0.45 },
  segmentTxt: { fontSize: 14, fontWeight: '700', color: THEME.ink, flexShrink: 1 },
  segmentTxtOn: { color: MARCHE.surAccent },
  raison: { fontSize: 13, lineHeight: 18, color: THEME.muted, marginTop: 8, paddingHorizontal: 4 },
  montants: { marginTop: 8, paddingHorizontal: 4 },
  rangee: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 },
  label: { fontSize: 14, color: THEME.muted, flexShrink: 0, maxWidth: '55%', marginRight: 12 },
  valeur: { fontSize: 14, fontWeight: '700', color: THEME.ink, flexShrink: 1, textAlign: 'right' },
  valeurDiscrete: { fontWeight: '500', color: THEME.muted },
  cta: { marginTop: 8, height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.accent, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 8 },
  ctaTxt: { flex: 1, fontSize: 16, fontWeight: '700', color: MARCHE.surAccent, marginRight: 8 },
  ctaTxtSeul: { textAlign: 'center', marginLeft: -8, marginRight: 0 },
  ctaTotal: { flexShrink: 0, height: 36, borderRadius: RAYON.segmentInterieur, paddingHorizontal: 12, backgroundColor: '#14211A', alignItems: 'center', justifyContent: 'center' },
  ctaTotalTxt: { fontSize: 15, fontWeight: '800', color: MARCHE.accent },
}));
