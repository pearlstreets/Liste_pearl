// Éléments communs des photos Pearl One : choix appareil / galerie, carte d'abonnement, messages d'erreur,
// phrase de confidentialité. Boutons noirs ou blancs, jetons existants.
import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import { T } from '../theme';
import { RAYON } from '../../ui/marche';
import Bouton from '../demander/Bouton';
import useT from '../useT';
import { ouvrirPopupFormules } from '../../../services/pearlOne';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

export const ouvrirAbonnement = () => ouvrirPopupFormules('photo');

const ouvrirReglages = () => {
  Promise.resolve()
    .then(() => Linking.openSettings())
    .catch(() => null);
};

export function Mention() {
  const t = useT();
  // Photo d'analyse : envoyée au serveur puis à OpenAI, jamais stockée (services/photoIA.js) ;
  // photos avant/après du suivi : copiées dans le stockage de l'appli, non synchronisées (suivi/photosSuivi.js).
  return (
    <TexteEquilibre style={s.mention}>
      {t(
        'photo.confidentialiteAnalyse',
        "Cette photo est envoyée à notre service d'analyse par intelligence artificielle (OpenAI), puis n'est pas conservée. Seules vos photos avant/après du suivi restent enregistrées, uniquement sur ce téléphone."
      )}
    </TexteEquilibre>
  );
}

/** Sans Pearl One : carte sobre qui mène à la page d'abonnement. */
export function CarteAbonnement({ texte, onSaisie }) {
  const t = useT();
  return (
    <View style={s.carte}>
      <TexteEquilibre style={s.carteTitre}>{t('photo.abonnementTitre')}</TexteEquilibre>
      <TexteEquilibre style={s.texte}>{texte}</TexteEquilibre>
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
  budget: 'photo.budget',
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
      <TexteEquilibre style={s.texte}>{t(CLES_ERREUR[raison] || 'photo.erreur')}</TexteEquilibre>
      <View style={s.ligne}>
        {raison === 'permission' ? (
          <Bouton icon="settings-outline" label={t('photo.reglages')} onPress={ouvrirReglages} />
        ) : raison !== 'quota' && raison !== 'budget' && raison !== 'non_connecte' ? (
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
      <TexteEquilibre style={s.texte}>{phrase}</TexteEquilibre>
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
      <Text style={s.lien} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = creerStyles(() => ({
  mention: { fontSize: 12.5, lineHeight: 18, color: T.muted, marginTop: 16 },
  carte: {
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    padding: 16,
    backgroundColor: T.card,
  },
  carteTitre: { fontSize: 16, fontWeight: '700', color: T.ink, marginBottom: 8 },
  texte: { fontSize: 14, lineHeight: 20, color: T.ink },
  ligne: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 16 },
  espace: { marginLeft: 12 },
  centre: { alignItems: 'center', paddingVertical: 28 },
  muet: { marginTop: 12, fontSize: 13, color: T.muted },
  lien: { fontSize: 13, fontWeight: '600', color: T.brand, textDecorationLine: 'underline' },
}));
