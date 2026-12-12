// Liste des boutiques de retrait (adresse et délai de préparation). Partagée
// par la carte (iOS) et la version sans carte (Android, web).
import React from 'react';
import { View, Text, TouchableOpacity, Linking, Platform } from 'react-native';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { ps } from './styles';

// Itinéraire vers la boutique dans l'app de cartes du téléphone.
export function ouvrirItineraire(b) {
  const q = b.lat != null && b.lng != null ? `${b.lat},${b.lng}` : b.adresse;
  if (!q) return;
  const url = Platform.OS === 'ios'
    ? `http://maps.apple.com/?daddr=${encodeURIComponent(q)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
  Linking.openURL(url).catch(() => {});
}

export default function ListeRetrait({ boutiques, choisie, onChoisir, t }) {
  return (
    <View style={{ marginTop: 8 }}>
      {(boutiques || []).map((b) => {
        const on = choisie === b.cle;
        return (
          <TouchableOpacity key={b.cle} activeOpacity={0.85} onPress={() => onChoisir && onChoisir(b)}
            style={[ps.creneau, on && ps.creneauOn, { alignItems: 'flex-start' }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Ionicons name="storefront" size={18} color={on ? MARCHE.terra : THEME.muted} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={ps.boutiqueNom} numberOfLines={1}>{b.nom}</Text>
              {b.adresse ? <Text style={ps.sectionSub} numberOfLines={2}>{b.adresse}</Text> : null}
              <Text style={ps.sectionSub}>
                {b.preparationRetrait ? t('commande.pretEnMinutes', { n: b.preparationRetrait }) : t('cart.readyIn1Hour')}
              </Text>
            </View>
            {b.adresse || b.lat != null ? (
              <TouchableOpacity onPress={() => ouvrirItineraire(b)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="link" accessibilityLabel={t('commande.itineraire')}>
                <Text style={ps.lien}>{t('commande.itineraire')}</Text>
              </TouchableOpacity>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
