import React from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { THEME } from '../../components/commun/theme';
import { MARCHE } from '../../components/ui/marche';
import { creerStyles } from '../../components/ui/apparence';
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

// Horaire d'une carte boutique, sous le nom. Ouvert : pastille sombre, rond vert et texte vert fluo
// (style « Muscu ») ; fermé : petit rond rouge puis le texte, sans cadre.
export function LigneOuverture({ boutique }) {
  const { t } = useTranslation();
  const etat = etatOuverture(boutique);
  const lib = libelleOuverture(t, etat);
  if (!lib) return null;
  if (etat.ouvert) {
    return (
      <View style={styles.pastilleOuvert}>
        <View style={[styles.rond, { backgroundColor: VERT_OUVERT }]} />
        <Text style={styles.pastilleOuvertTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{lib}</Text>
      </View>
    );
  }
  const couleur = ROUGE_FERME;
  return (
    <View style={styles.ouverture}>
      <View style={[styles.rond, { backgroundColor: couleur }]} />
      <Text style={[styles.ouvertureTxt, { color: couleur }]} numberOfLines={1}>{lib}</Text>
    </View>
  );
}

// Ligne d'infos d'une carte boutique : « 1,2 km », « Hors zone de livraison » (l'horaire est sous le nom,
// LigneOuverture). Chaque élément n'apparaît que si son champ est connu (ancien serveur : rien du tout).
export default function InfosCarteBoutique({ boutique, km = null, langue = 'fr' }) {
  const { t } = useTranslation();
  const dist = formatDistance(km, langue);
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
  ouverture: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  rond: { width: 7, height: 7, borderRadius: 3.5, marginRight: 6, flexShrink: 0 },
  ouvertureTxt: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  pastilleOuvert: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', marginTop: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: '#14211A' },
  pastilleOuvertTxt: { fontSize: 12, fontWeight: '700', color: MARCHE.accent, flexShrink: 1 },
  meta: { fontSize: 12, fontWeight: '600', color: THEME.muted, fontVariant: ['tabular-nums'] },
  hors: { fontSize: 12, fontWeight: '500', color: THEME.faint },
}));
