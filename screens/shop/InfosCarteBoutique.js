import React from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { THEME } from '../../components/commun/theme';
import { creerStyles } from '../../components/ui/apparence';
import { etatOuverture, formatDistance, horsZone } from '../../lib/shopsCache';

// Ligne d'infos d'une carte boutique : « Ouvert · ferme à 19:00 », « 1,2 km », « Hors zone de livraison ».
// Chaque élément n'apparaît que si son champ est connu (ancien serveur : rien du tout).
export default function InfosCarteBoutique({ boutique, km = null, langue = 'fr' }) {
  const { t } = useTranslation();
  const etat = etatOuverture(boutique);
  const dist = formatDistance(km, langue);
  const hors = horsZone(boutique, km);
  if (!etat && !dist && !hors) return null;

  let libOuverture = null;
  if (etat) {
    if (etat.ouvert && etat.minuit) libOuverture = t('shops.openUntilMidnight', "Ouvert jusqu'à minuit");
    else if (etat.ouvert) libOuverture = etat.heure ? t('shops.openUntil', { time: etat.heure, defaultValue: 'Ouvert · ferme à {{time}}' }) : t('shops.openNow', 'Ouvert');
    else libOuverture = etat.heure ? t('shops.closedUntil', { time: etat.heure, defaultValue: 'Fermé · ouvre à {{time}}' }) : t('shops.closed', 'Fermé');
  }
  const libDistance = dist ? (dist.unite === 'm' ? t('shops.distanceM', { value: dist.valeur, defaultValue: '{{value}} m' }) : t('shops.distanceKm', { value: dist.valeur, defaultValue: '{{value}} km' })) : null;

  return (
    <View style={styles.ligne}>
      {libOuverture ? (
        <View style={[styles.puce, etat.ouvert ? styles.puceOuverte : null]}>
          <Text style={[styles.puceTxt, !etat.ouvert && styles.puceTxtFerme]} numberOfLines={1}>{libOuverture}</Text>
        </View>
      ) : null}
      {libDistance ? <Text style={styles.meta} numberOfLines={1}>{libDistance}</Text> : null}
      {hors ? <Text style={styles.hors} numberOfLines={1}>{t('shops.outOfZone', 'Hors zone de livraison')}</Text> : null}
    </View>
  );
}

const styles = creerStyles(() => ({
  ligne: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 6, gap: 8 },
  puce: { flexShrink: 1, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: THEME.border, backgroundColor: THEME.subtle },
  puceOuverte: { borderColor: THEME.borderInput, backgroundColor: THEME.card },
  puceTxt: { fontSize: 12, fontWeight: '600', color: THEME.ink },
  puceTxtFerme: { color: THEME.muted },
  meta: { fontSize: 12, fontWeight: '600', color: THEME.muted, fontVariant: ['tabular-nums'] },
  hors: { fontSize: 12, fontWeight: '500', color: THEME.faint },
}));
