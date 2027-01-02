// Éléments partagés du volet Progrès : couleurs d'état (zones de volume, récupération), titre de section,
// « il y a … » et partage de texte (feuille de partage du téléphone, rien n'est envoyé tout seul).
import React from 'react';
import { Text } from 'react-native';
import { A } from '../kit';
import { ETATS, ESPACE } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import { avecLienApp } from '../../../../lib/menus/partage';
import { partager } from '../../../../services/partageApp';

/** Orange lisible en clair comme en sombre (barres et zones « à surveiller »). */
const AMBRE = '#E8A21A';

/** Couleur d'une zone de volume ('sous' | 'optimal' | 'audessus'). Lue à l'appel (mode sombre suivi). */
export const couleurZone = (z) =>
  z === 'optimal' ? A.green : z === 'audessus' ? ETATS.erreur.texte : AMBRE;

/** Couleur d'un état de récupération ('fatigue' | 'moyen' | 'pret'). */
export const couleurEtat = (c) =>
  c === 'fatigue' ? ETATS.erreur.texte : c === 'moyen' ? AMBRE : A.green;

/** Titre de section du volet (même style que les sections existantes). */
export function Titre({ children, style }) {
  return (
    <Text style={[s.titre, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** « il y a 5 h », « il y a 2 jours » (ms passées), ou '' si inconnu. */
export function ilYa(t, ms, now = Date.now()) {
  if (!(ms > 0)) return '';
  const ecart = now - ms;
  if (ecart < 3600000) return t('muscu.pg_ilyaMoinsH', "il y a moins d'une heure");
  const h = Math.max(1, Math.round(ecart / 3600000));
  if (h < 24) return t('muscu.pg_ilyaH', { count: h, defaultValue: 'il y a {{count}} h' });
  const j = Math.round(h / 24);
  return t('muscu.pg_ilyaJ', { count: j, defaultValue: 'il y a {{count}} jours' });
}

/** Ouvre la feuille de partage avec un texte (et le lien de l'app). Rend true si partagé, false si annulé ou impossible. */
export async function partagerTexte(message, title) {
  if (!message) return false;
  return partager({ message: avecLienApp(message), title }, 'partage_sport');
}

const s = creerStyles(() => ({
  titre: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: A.muted,
    marginTop: ESPACE.xl,
    marginBottom: ESPACE.s,
  },
}));
