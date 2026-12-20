// Retrait en magasin : carte des boutiques du panier (iOS, Plans d'Apple,
// react-native-maps déjà présent pour le suivi du livreur) et leur liste.
// Android : la clé Google Maps du build n'est pas renseignée, liste seule.
// Chaque boutique prépare ses propres articles : le lieu de retrait d'un
// article est sa boutique, toucher une boutique la centre sur la carte.
import React from 'react';
import { View, Text, Platform } from 'react-native';
import { TAILLES } from '../../../components/ui/marche';
import ListeRetrait from './ListeRetrait';
import { ps } from './styles';

function region(points) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(0.01, (maxLat - minLat) * 1.6),
    longitudeDelta: Math.max(0.01, (maxLng - minLng) * 1.6),
  };
}

export default function CarteRetrait({ boutiques, t }) {
  const carte = React.useRef(null);
  const [choisie, setChoisie] = React.useState(null);
  const points = (boutiques || []).filter((b) => b.lat != null && b.lng != null);
  const avecCarte = Platform.OS === 'ios' && points.length > 0;
  const choisir = (b) => {
    setChoisie(b.cle);
    if (carte.current && b.lat != null && b.lng != null) {
      carte.current.animateToRegion({ latitude: b.lat, longitude: b.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 350);
    }
  };
  // react-native-maps chargé seulement quand la carte s'affiche (jamais sur Android).
  const Cartes = avecCarte ? require('react-native-maps') : null;
  const MapView = Cartes && Cartes.default;
  const Marker = Cartes && Cartes.Marker;
  const PROVIDER_DEFAULT = Cartes && Cartes.PROVIDER_DEFAULT;
  return (
    <View style={ps.section}>
      <Text style={ps.sectionTitre}>{t('commande.lieuxRetrait')}</Text>
      {avecCarte ? (
        <View style={{ height: 170, borderRadius: TAILLES.rayonCarte, overflow: 'hidden', marginTop: 12 }}>
          <MapView ref={carte} style={{ flex: 1 }} provider={PROVIDER_DEFAULT} initialRegion={region(points)}
            scrollEnabled zoomEnabled pitchEnabled={false} rotateEnabled={false}>
            {points.map((b) => (
              <Marker key={b.cle} coordinate={{ latitude: b.lat, longitude: b.lng }} title={b.nom} description={b.adresse}
                onPress={() => setChoisie(b.cle)} />
            ))}
          </MapView>
        </View>
      ) : null}
      <ListeRetrait boutiques={boutiques} choisie={choisie} onChoisir={choisir} t={t} />
    </View>
  );
}
