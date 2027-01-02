import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { TAILLES, MARCHE, RAYON, TYPO } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { profStyles } from '../../profile/profStyles';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { formatEuros } from '../../../lib/rates';
import { langueApp } from './useLectureReferences';

export const estPositif = (v) => Math.round(Number(v) * 100) > 0;

/** Montant du serveur, dans la devise où la commande a été payée. */
export function montantCommande(valeur, devise) {
  const n = Number(valeur);
  if (valeur == null || valeur === '' || !Number.isFinite(n)) return '';
  const code = String(devise || 'EUR').toUpperCase();
  if (code === 'EUR') return formatEuros(n, langueApp());
  try {
    return new Intl.NumberFormat(langueApp(), { style: 'currency', currency: code }).format(n);
  } catch (_) {
    return `${n.toFixed(2)} ${code}`;
  }
}

/** Carte du détail de commande, même présentation que la carte « drive ». */
export function CarteAction({ titre, message, reference, children }) {
  return (
    <View style={[profStyles.modalCard, { marginBottom: 12 }]}>
      <TexteEquilibre style={{ fontWeight: '700', fontSize: 15, color: THEME.ink }}>{titre}</TexteEquilibre>
      {reference ? <Text style={{ fontSize: 13, color: THEME.muted, marginTop: 4 }}>{reference}</Text> : null}
      {message ? <TexteEquilibre style={{ fontSize: 14, color: THEME.muted, marginTop: 6 }}>{message}</TexteEquilibre> : null}
      {children}
    </View>
  );
}

/** Ligne à choisir : vignette facultative, titre, détail, rond coché. */
export function LigneAction({ titre, detail, note, vignette, choisie, inactive, onPress, children }) {
  return (
    <View style={{ marginTop: 8, borderRadius: RAYON.champ, borderWidth: 1, borderColor: choisie ? THEME.ink : THEME.border, backgroundColor: THEME.card, padding: 12 }}>
      <TouchableOpacity activeOpacity={0.8} disabled={!!inactive} onPress={onPress} accessibilityRole="radio"
        accessibilityLabel={titre} accessibilityState={{ checked: !!choisie, disabled: !!inactive }}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: TAILLES.boutonPetit, opacity: inactive ? 0.5 : 1 }}>
        {vignette ? <View style={{ marginRight: 12 }}>{vignette}</View> : null}
        <View style={{ flex: 1 }}>
          <Text style={{ ...TYPO.corpsGras, color: THEME.ink }}>{titre}</Text>
          {detail ? <Text style={{ fontSize: 14, color: THEME.muted, marginTop: 2 }}>{detail}</Text> : null}
          {note ? <Text style={{ fontSize: 13, color: THEME.muted, marginTop: 2 }}>{note}</Text> : null}
        </View>
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: choisie ? THEME.ink : MARCHE.caseVide, alignItems: 'center', justifyContent: 'center', marginLeft: 12 }}>
          {choisie ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: THEME.ink }} /> : null}
        </View>
      </TouchableOpacity>
      {children}
    </View>
  );
}

/** Bouton plein, comme « Je suis arrivé ». */
export function BoutonAction({ libelle, occupe, inactif, onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.85} disabled={!!(occupe || inactif)} onPress={onPress}
      style={{ marginTop: 12, height: TAILLES.bouton, borderRadius: RAYON.bouton, backgroundColor: MARCHE.noir, alignItems: 'center', justifyContent: 'center', opacity: occupe || inactif ? 0.6 : 1 }}
      accessibilityRole="button" accessibilityLabel={libelle} accessibilityState={{ disabled: !!(occupe || inactif), busy: !!occupe }}>
      {occupe ? <ActivityIndicator color={MARCHE.blanc} /> : (
        <Text style={{ color: MARCHE.blanc, ...TYPO.bouton }} numberOfLines={1}>{libelle}</Text>
      )}
    </TouchableOpacity>
  );
}
