// « Mode de livraison » : grands choix ronds, Livraison à domicile, Retrait en
// magasin (même `orderMode` qu'avant) et, si toutes les boutiques le proposent,
// Drive (retrait sans descendre de voiture), puis pour chaque boutique
// son minimum de commande et ses frais quand ils sont connus.
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { ps } from './styles';
import { restrictionsModes } from './logique';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

function Choix({ actif, inactif, icone, titre, sous, onPress, etroit }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={inactif ? undefined : onPress} disabled={!!inactif} style={[ps.mode, inactif && { opacity: 0.45 }]}
      accessibilityRole="radio" accessibilityState={{ selected: actif, disabled: !!inactif }} accessibilityLabel={titre}>
      {/* Pastille : icône et titre ; active en vert fluo (etroit : trois pastilles sur la ligne, libellé seul). */}
      <View style={[ps.modePastille, actif && ps.modePastilleOn]}>
        {etroit ? null : <Ionicons name={icone} size={18} color={actif ? MARCHE.surAccent : THEME.ink} />}
        <Text style={[ps.modeTxt, actif && ps.modeTxtOn, etroit && { marginLeft: 0 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{titre}</Text>
      </View>
      {sous ? <TexteEquilibre style={ps.modeSub}>{sous}</TexteEquilibre> : null}
    </TouchableOpacity>
  );
}

// Raison d'un mode refusé : « Boutique X : livraison uniquement ».
const raison = (r, t) => (r || []).map((b) => t(
  b.seul === 'livraison' ? 'commande.livraisonUniquement' : b.seul === 'retrait' ? 'commande.retraitUniquement' : 'commande.surPlaceUniquement',
  { boutique: b.nom },
)).join('\n');

// boutiques = [{ cle, nom, minimum, preparationRetrait, livraisonPossible, retraitPossible }]
// Un mode qu'au moins une boutique ne propose pas est grisé, avec la raison
// (information inconnue : les deux modes restent possibles).
export default function ModeLivraison({ mode, onMode, boutiques, driveDispo, drive, fraisLivraison, delaiMinutes, fmtPrice, t }) {
  const sousLivraison = [
    fraisLivraison != null ? fmtPrice(fraisLivraison) : '',
    delaiMinutes ? t('commande.environMinutes', { n: delaiMinutes }) : '',
  ].filter(Boolean).join(' · ');
  const refus = restrictionsModes(boutiques);
  const livraisonRefusee = refus.delivery.length > 0;
  const retraitRefuse = refus.collect.length > 0;
  return (
    <View style={ps.section}>
      <Text style={ps.sectionTitre}>{t('commande.modeLivraison')}</Text>
      <View style={[ps.modes, { marginTop: 16 }]}>
        <Choix etroit={!!driveDispo} actif={mode === 'delivery'} inactif={livraisonRefusee} icone="home-outline" titre={t('commande.livraisonDomicile')}
          sous={livraisonRefusee ? raison(refus.delivery, t) : sousLivraison} onPress={() => onMode('delivery')} />
        <Choix etroit={!!driveDispo} actif={mode === 'collect' && !(driveDispo && drive)} inactif={retraitRefuse} icone="storefront-outline" titre={t('commande.retraitMagasin')}
          sous={retraitRefuse ? raison(refus.collect, t) : t('cart.free')} onPress={() => onMode('collect')} />
        {driveDispo ? (
          <Choix etroit actif={mode === 'collect' && !!drive} inactif={retraitRefuse} icone="car-outline" titre={t('drive.titre')}
            sous={retraitRefuse ? raison(refus.collect, t) : t('drive.sousTitre')} onPress={() => onMode('drive')} />
        ) : null}
      </View>
      {(boutiques || []).length ? (
        <View style={{ marginTop: 16 }}>
          {boutiques.map((b) => {
            const infos = [
              b.minimum ? t('commande.minimumCourt', { montant: fmtPrice(b.minimum) }) : '',
              mode === 'collect' && b.preparationRetrait ? t('commande.pretEnMinutes', { n: b.preparationRetrait }) : '',
            ].filter(Boolean).join(' · ');
            return (
              <View key={b.cle} style={ps.boutiqueLigne}>
                <Ionicons name="storefront" size={14} color={THEME.muted} style={{ marginRight: 8 }} />
                <Text style={ps.boutiqueNom} numberOfLines={1}>{b.nom}</Text>
                <Text style={ps.boutiqueInfo} numberOfLines={1}>{infos || t('commande.sansMinimum')}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
