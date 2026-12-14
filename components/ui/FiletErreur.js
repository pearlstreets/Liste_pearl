// Filet en cas d'erreur d'affichage : au lieu d'un écran blanc, un écran sobre avec « Réessayer »,
// qui remonte le sous-arbre. Aucune donnée stockée n'est effacée. La dernière erreur (affichage ou
// erreur JavaScript globale) est gardée sous PL_DERNIERE_ERREUR pour le diagnostic.
import React from 'react';
import { View, Text, TouchableOpacity, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18nApi from '../../i18n';
import { THEME } from '../commun/theme';
import { MARCHE, TAILLES, RAYON, TYPO } from './marche';
import TexteEquilibre from './TexteEquilibre';
import { SUPPORT_EMAIL } from '../../services/config';

export const CLE_DERNIERE_ERREUR = 'PL_DERNIERE_ERREUR';
const PILE_MAX = 2000;

function versionOta() {
  try {
    const u = require('expo-updates');
    return (u && u.updateId) || null;
  } catch {
    return null;
  }
}

/** Garde la dernière erreur (message, pile tronquée, version OTA). Ne lève jamais. */
export function enregistrerErreur(err, origine) {
  try {
    const message = String((err && err.message) || err || '').slice(0, 500);
    const pile = String((err && err.stack) || '').slice(0, PILE_MAX);
    AsyncStorage.setItem(
      CLE_DERNIERE_ERREUR,
      JSON.stringify({ message, pile, origine: origine || '', ota: versionOta(), at: Date.now() })
    ).catch(() => {});
  } catch {}
}

let journalInstalle = false;
/** Erreurs JavaScript globales : enregistrées, puis confiées au gestionnaire précédent. */
export function installerJournalErreurs() {
  if (journalInstalle) return;
  try {
    const EU = global.ErrorUtils;
    if (!EU || typeof EU.setGlobalHandler !== 'function') return;
    const precedent = typeof EU.getGlobalHandler === 'function' ? EU.getGlobalHandler() : null;
    EU.setGlobalHandler((err, fatale) => {
      enregistrerErreur(err, fatale ? 'fatale' : 'globale');
      if (typeof precedent === 'function') precedent(err, fatale);
    });
    journalInstalle = true;
  } catch {}
}

const t = (cle, defaut) => {
  try {
    return i18nApi.t(cle, { defaultValue: defaut });
  } catch {
    return defaut;
  }
};

/** Lien e-mail vers le support, avec la dernière erreur gardée (message, origine, version OTA). */
export function lienRapportErreur(derniere) {
  let d = null;
  try {
    d = typeof derniere === 'string' ? JSON.parse(derniere) : derniere;
  } catch {
    d = null;
  }
  const lignes = [t('common.rapportErreurCorps', 'Décrivez ce que vous faisiez juste avant le problème :'), '', '', '---'];
  if (d && typeof d === 'object') {
    lignes.push(`Erreur : ${String(d.message || '').slice(0, 300)}`);
    if (d.origine) lignes.push(`Origine : ${d.origine}`);
    if (d.ota) lignes.push(`OTA : ${d.ota}`);
    if (d.at) lignes.push(`Date : ${new Date(d.at).toISOString()}`);
  }
  const sujet = t('common.rapportErreurSujet', 'Problème dans Pearl List');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(lignes.join('\n'))}`;
}

/** Ouvre l'e-mail au support avec la dernière erreur. Ne lève jamais. */
export async function contacterSupport() {
  let derniere = null;
  try {
    derniere = await AsyncStorage.getItem(CLE_DERNIERE_ERREUR);
  } catch {}
  try {
    await Linking.openURL(lienRapportErreur(derniere));
  } catch {}
}

/** Écran sobre « Un problème est survenu » + « Réessayer » (aussi utilisé par le filet racine, index.js). */
export function EcranErreur({ onReessayer }) {
  return (
    <View style={{ flex: 1, backgroundColor: THEME.bg, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <TexteEquilibre style={{ fontSize: 17, fontWeight: '600', color: THEME.ink, textAlign: 'center', marginBottom: 24 }}>
        {t('common.erreurTitre', 'Un problème est survenu')}
      </TexteEquilibre>
      <TouchableOpacity
        onPress={onReessayer}
        activeOpacity={0.85}
        accessibilityRole="button"
        style={{ backgroundColor: MARCHE.accent, paddingHorizontal: 24, height: TAILLES.bouton, justifyContent: 'center', borderRadius: RAYON.bouton }}
      >
        <Text numberOfLines={1} style={{ ...TYPO.bouton, color: MARCHE.surAccent }}>{t('common.reessayer', 'Réessayer')}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={contacterSupport}
        accessibilityRole="button"
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={{ marginTop: 16, paddingVertical: 8 }}
      >
        <Text style={{ fontSize: 15, color: THEME.ink, textDecorationLine: 'underline', textAlign: 'center' }}>
          {t('common.contacterSupport', 'Contacter le support')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default class FiletErreur extends React.Component {
  constructor(props) {
    super(props);
    this.state = { erreur: false, essai: 0 };
    this.reessayer = this.reessayer.bind(this);
  }

  static getDerivedStateFromError() {
    return { erreur: true };
  }

  componentDidCatch(err) {
    enregistrerErreur(err, 'affichage');
  }

  reessayer() {
    this.setState((s) => ({ erreur: false, essai: s.essai + 1 }));
  }

  render() {
    if (this.state.erreur) {
      return <EcranErreur onReessayer={this.reessayer} />;
    }
    return <React.Fragment key={this.state.essai}>{this.props.children}</React.Fragment>;
  }
}
