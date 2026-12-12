// Éléments communs des photos Pearl One : choix appareil / galerie, carte d'abonnement, messages d'erreur,
// phrase de confidentialité. Boutons noirs ou blancs, jetons existants.
import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Linking, StyleSheet } from 'react-native';
import { T } from '../theme';
import Bouton from '../demander/Bouton';
import useT from '../useT';
import { URL_ABONNEMENT } from '../../../services/pearlOne';

export const ouvrirAbonnement = () => {
  Promise.resolve()
    .then(() => Linking.openURL(URL_ABONNEMENT))
    .catch(() => null);
};

const ouvrirReglages = () => {
  Promise.resolve()
    .then(() => Linking.openSettings())
    .catch(() => null);
};

export function Mention() {
  const t = useT();
  return <Text style={s.mention}>{t('photo.confidentialite')}</Text>;
}

/** Sans Pearl One : carte sobre qui mène à la page d'abonnement. */
export function CarteAbonnement({ texte, onSaisie }) {
  const t = useT();
  return (
    <View style={s.carte}>
      <Text style={s.carteTitre}>{t('photo.abonnementTitre')}</Text>
      <Text style={s.texte}>{texte}</Text>
      <View style={s.ligne}>
        <Bouton
          icon="sparkles-outline"
          label={t('photo.abonnementBouton')}
          onPress={ouvrirAbonnement}
        />
        {onSaisie ? (
          <Bouton blanc label={t('photo.saisieManuelle')} onPress={onSaisie} style={s.espace} />
        ) : null}
      </View>
    </View>
  );
}

/** Appareil photo ou galerie. */
export function ChoixPhoto({ onChoix }) {
  const t = useT();
  return (
    <View style={s.ligne}>
      <Bouton icon="camera-outline" label={t('photo.appareil')} onPress={() => onChoix('camera')} />
      <Bouton
        blanc
        icon="images-outline"
        label={t('photo.galerie')}
        onPress={() => onChoix('galerie')}
        style={s.espace}
      />
    </View>
  );
}

export function Analyse() {
  const t = useT();
  return (
    <View style={s.centre} accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={T.ink} />
      <Text style={s.muet}>{t('photo.analyse')}</Text>
    </View>
  );
}

const CLES_ERREUR = {
  quota: 'photo.quota',
  indisponible: 'photo.indisponible',
  image_invalide: 'photo.imageInvalide',
  trop_lourde: 'photo.tropLourde',
  permission: 'photo.permission',
  non_connecte: 'photo.nonConnecte',
  reseau: 'photo.reseau',
};

/** Message clair selon la raison ; la saisie manuelle reste proposée quand l'écran la permet. */
export function MessageErreur({ raison, onReessayer, onSaisie }) {
  const t = useT();
  return (
    <View style={s.carte} accessibilityLiveRegion="polite">
      <Text style={s.texte}>{t(CLES_ERREUR[raison] || 'photo.erreur')}</Text>
      <View style={s.ligne}>
        {raison === 'permission' ? (
          <Bouton icon="settings-outline" label={t('photo.reglages')} onPress={ouvrirReglages} />
        ) : raison !== 'quota' && raison !== 'non_connecte' ? (
          <Bouton label={t('photo.reessayer')} onPress={onReessayer} />
        ) : null}
        {onSaisie ? (
          <Bouton blanc label={t('photo.saisieManuelle')} onPress={onSaisie} style={s.espace} />
        ) : null}
      </View>
    </View>
  );
}

/** Photo refusée par le serveur (ni repas ni frigo) : sa phrase, ou une phrase par défaut, et « Reprendre une photo ». */
export function MessageRefus({ mode, reponse, onReprendre, onSaisie }) {
  const t = useT();
  const phrase = reponse || t(mode === 'frigo' ? 'photo.refusFrigo' : 'photo.refusRepas');
  return (
    <View style={s.carte} accessibilityLiveRegion="polite">
      <Text style={s.texte}>{phrase}</Text>
      <View style={s.ligne}>
        <Bouton icon="camera-outline" label={t('photo.reprendre')} onPress={onReprendre} />
        {onSaisie ? (
          <Bouton blanc label={t('photo.saisieManuelle')} onPress={onSaisie} style={s.espace} />
        ) : null}
      </View>
    </View>
  );
}

export function LienTexte({ label, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <Text style={s.lien}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  mention: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 14 },
  carte: {
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 16,
    padding: 16,
    backgroundColor: T.card,
  },
  carteTitre: { fontSize: 16, fontWeight: '700', color: T.ink, marginBottom: 6 },
  texte: { fontSize: 14, lineHeight: 20, color: T.ink },
  ligne: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 14 },
  espace: { marginLeft: 10 },
  centre: { alignItems: 'center', paddingVertical: 28 },
  muet: { marginTop: 10, fontSize: 13, color: T.muted },
  lien: { fontSize: 13, color: T.muted, textDecorationLine: 'underline' },
});
