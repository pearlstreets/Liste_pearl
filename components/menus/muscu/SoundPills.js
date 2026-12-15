// Pastilles Musique et Voix de la séance Muscu, toujours visibles (écran portrait et lecteur plein écran) :
// icône et état barré quand c'est coupé. Sans module audio (binaire 1.0.14, web), elles sont grisées et un appui
// explique qu'il faut mettre l'app à jour, avec un bouton vers la fiche du store quand il y en a une.
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, Linking } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { A } from './kit';
import { RAYON, TYPO, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

// Fiche Pearl List dans les stores : identifiant App Store (eas.json, ascAppId) et paquet Android (app.json).
export const STORE = {
  ios: 'https://apps.apple.com/app/id6762128624',
  android: 'https://play.google.com/store/apps/details?id=com.pearlstreets.list',
};

const SLOP = { top: 6, bottom: 6, left: 4, right: 4 };
const PILLS = [
  ['music', 'musical-notes', 'muscu.snd_music'],
  ['voice', 'mic', 'muscu.snd_voice'],
];

/** Message « mettez l'app à jour », avec le bouton du store sur iOS et Android. */
export function askSoundUpdate(ask, t) {
  const url = STORE[Platform.OS];
  const buttons = [{ text: t('muscu.snd_update_later'), style: 'cancel' }];
  if (url)
    buttons.push({
      text: t('muscu.snd_update_store'),
      onPress: () => Promise.resolve(Linking.openURL(url)).catch(() => {}),
    });
  ask(t('muscu.snd_update_title'), t('muscu.snd_update_text'), buttons);
}

/**
 * Props : sound (module audio présent), prefs ({ music, voice, toggle } de useSoundPrefs), ask, t ; light :
 * fond blanc translucide pour l'écran portrait ; style.
 */
export default function SoundPills({ sound, prefs, ask, t, style, light }) {
  return (
    <View style={[s.row, style]}>
      {PILLS.map(([k, icon, lab]) => {
        const on = sound && prefs[k];
        return (
          <TouchableOpacity
            key={k}
            onPress={() => (sound ? prefs.toggle(k) : askSoundUpdate(ask, t))}
            activeOpacity={0.8}
            hitSlop={SLOP}
            accessibilityRole="switch"
            accessibilityLabel={t(lab)}
            accessibilityState={{ checked: !!on, disabled: !sound }}
            style={[s.btn, light && s.btnLight, !on && s.off, !sound && s.none]}
          >
            <Ionicons name={on ? icon : 'volume-mute'} size={15} color={on ? A.ink : A.muted} />
            <Text style={[s.txt, !on && { color: A.muted }]}>{t(lab)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const s = creerStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', marginRight: 8 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    backgroundColor: A.card,
    marginLeft: ESPACE.s,
  },
  btnLight: { borderWidth: StyleSheet.hairlineWidth, borderColor: A.line },
  off: { opacity: 0.6 },
  none: { opacity: 0.55 },
  txt: { marginLeft: ESPACE.s, ...TYPO.boutonPetit, color: A.ink },
}));
