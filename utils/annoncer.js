// Message lu à voix haute par VoiceOver et TalkBack (rien sans lecteur d'écran).
import { AccessibilityInfo } from 'react-native';

export function annoncer(texte) {
  if (!texte) return;
  try { AccessibilityInfo.announceForAccessibility(String(texte)); } catch (_) {}
}
