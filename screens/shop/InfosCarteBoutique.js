import React from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { THEME } from '../../components/commun/theme';
import { creerStyles } from '../../components/ui/apparence';
import { Squelette, BlocSquelette } from '../../components/ui/Squelette';
import { etatOuverture, formatDistance, horsZone } from '../../lib/shopsCache';

// Couleurs de l'horaire (demande du 14/12) : vert si ouvert, rouge si fermé.
const VERT_OUVERT = '#1E9E5A';
const ROUGE_FERME = '#D64545';

/** Libellé d'ouverture (« Ouvert · ferme à 19:00 », « Ouvert jusqu'à minuit »…) ou null si inconnu. */
function libelleOuverture(t, etat) {
  if (!etat) return null;
  if (etat.ouvert && etat.minuit) return t('shops.openUntilMidnight', "Ouvert jusqu'à minuit");
  if (etat.ouvert) return etat.heure ? t('shops.openUntil', { time: etat.heure, defaultValue: 'Ouvert · ferme à {{time}}' }) : t('shops.openNow', 'Ouvert');
  return etat.heure ? t('shops.closedUntil', { time: etat.heure, defaultValue: 'Fermé · ouvre à {{time}}' }) : t('shops.closed', 'Fermé');
}

// Horaire d'une carte boutique, sous le nom : petit rond de couleur puis le texte, sans cadre.
// enAttente : horaires pas encore reçus, un trait gris de même hauteur tient la place.
export function LigneOuverture({ boutique, enAttente = false }) {
  const { t } = useTranslation();
  const etat = etatOuverture(boutique);
  const lib = libelleOuverture(t, etat);
  if (!lib) return enAttente ? <Squelette style={styles.attente}><BlocSquelette style={styles.attenteTrait} /></Squelette> : null;
  const couleur = etat.ouvert ? VERT_OUVERT : ROUGE_FERME;
  return (
    <View style={styles.ouverture}>
      <View style={[styles.rond, { backgroundColor: couleur }]} />
      <Text style={[styles.ouvertureTxt, { color: couleur }]} numberOfLines={1}>{lib}</Text>
    </View>
  );
}

// Ligne d'infos d'une carte boutique : « 1,2 km », « Hors zone de livraison » (l'horaire est sous le nom,
// LigneOuverture). Chaque élément n'apparaît que si son champ est connu (ancien serveur : rien du tout).
// Texte de distance seul (« 830 m », « 1,7 km »), '' si inconnue : posé au bout de la ligne d'adresse.
export function libelleDistance(t, km, langue = 'fr') {
  const dist = formatDistance(km, langue);
  if (!dist) return '';
  return dist.unite === 'm' ? t('shops.distanceM', { value: dist.valeur, defaultValue: '{{value}} m' }) : t('shops.distanceKm', { value: dist.valeur, defaultValue: '{{value}} km' });
}

// sansDistance : la distance est déjà au bout de la ligne d'adresse (Boutiques), seule « Hors zone » reste ici.
export default function InfosCarteBoutique({ boutique, km = null, langue = 'fr', sansDistance = false }) {
  const { t } = useTranslation();
  const dist = sansDistance ? null : formatDistance(km, langue);
  const hors = horsZone(boutique, km);
  if (!dist && !hors) return null;

  const libDistance = dist ? (dist.unite === 'm' ? t('shops.distanceM', { value: dist.valeur, defaultValue: '{{value}} m' }) : t('shops.distanceKm', { value: dist.valeur, defaultValue: '{{value}} km' })) : null;

  return (
    <View style={styles.ligne}>
      {libDistance ? <Text style={styles.meta} numberOfLines={1}>{libDistance}</Text> : null}
      {hors ? <Text style={styles.hors} numberOfLines={1}>{t('shops.outOfZone', 'Hors zone de livraison')}</Text> : null}
    </View>
  );
}

const styles = creerStyles(() => ({
  ligne: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 6, gap: 8 },
  // Même taille que l'adresse (13), en semi-gras.
  ouverture: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  attente: { height: 17, justifyContent: 'center', marginTop: 3 },
  attenteTrait: { height: 13, width: '62%' },
  rond: { width: 7, height: 7, borderRadius: 3.5, marginRight: 6, flexShrink: 0 },
  ouvertureTxt: { fontSize: 14, fontWeight: '500', flexShrink: 1 },
  meta: { fontSize: 12, fontWeight: '600', color: THEME.muted, fontVariant: ['tabular-nums'] },
  hors: { fontSize: 12, fontWeight: '500', color: THEME.faint },
}));
