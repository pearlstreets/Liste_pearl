// Champ « Demander » sobre : icône, saisie courte, envoi, et quelques suggestions à toucher.
import React, { memo, useState } from 'react';
import { View, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { Chip } from '../ui';
import { useTranslation } from 'react-i18next';
import useT from '../useT';
import { MARCHE, RAYON, TAILLES } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

const MAX = 500;

// onPhoto : si fourni, une icône appareil photo ouvre l'analyse d'une photo (Pearl One).
// valeur + onChangeValeur (facultatifs) : texte tenu par l'écran, qui s'en sert aussi de recherche ; la touche
// Entrée garde alors le texte (recherche), seule la flèche l'envoie en demande.
const Barre = memo(function Barre({
  placeholder,
  suggestions,
  onSubmit,
  onPhoto,
  style,
  valeur,
  onChangeValeur,
  icone = 'sparkles-outline',
}) {
  const t = useT();
  // Clé rangée à la racine des langues (photo.frigoBouton), hors du namespace « menus ».
  const { t: tRacine } = useTranslation();
  const [texteLocal, setTexteLocal] = useState('');
  const pilote = typeof onChangeValeur === 'function';
  const texte = pilote ? String(valeur == null ? '' : valeur) : texteLocal;
  const setTexte = pilote ? onChangeValeur : setTexteLocal;
  const envoyer = (phrase) => {
    const q = String(phrase === undefined ? texte : phrase).trim();
    if (!q) return;
    // Suggestion touchée sur une barre de recherche : la recherche en cours reste.
    if (!pilote || phrase === undefined) setTexte('');
    try {
      onSubmit(q);
    } catch {
      /* l'appelant gère ses erreurs */
    }
  };
  return (
    <View style={style}>
      <View style={s.champ}>
        <Ionicons name={icone} size={18} color={T.ink} style={{ marginRight: 8 }} />
        <TextInput
          value={texte}
          onChangeText={setTexte}
          placeholder={placeholder}
          placeholderTextColor={T.faint}
          style={s.saisie}
          maxLength={MAX}
          returnKeyType={pilote ? 'search' : 'send'}
          onSubmitEditing={pilote ? undefined : () => envoyer()}
          autoCorrect={false}
          accessibilityLabel={t('demander.titre')}
        />
        {texte ? (
          <TouchableOpacity
            onPress={() => setTexte('')}
            accessibilityRole="button"
            accessibilityLabel={t('common.clear')}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            style={{ marginRight: 6 }}
          >
            <Ionicons name="close-circle" size={18} color={T.faint} />
          </TouchableOpacity>
        ) : null}
        {onPhoto ? (
          <TouchableOpacity
            onPress={onPhoto}
            accessibilityRole="button"
            accessibilityLabel={tRacine('photo.frigoBouton')}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            style={{ marginRight: 8 }}
          >
            <Ionicons name="camera-outline" size={22} color={T.ink} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={() => envoyer()}
          disabled={!texte.trim()}
          accessibilityRole="button"
          accessibilityLabel={t('demander.envoyer')}
          accessibilityState={{ disabled: !texte.trim() }}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={[s.envoi, !texte.trim() && { opacity: 0.35 }]}
        >
          <Ionicons name="arrow-up" size={16} color={MARCHE.surAccent} />
        </TouchableOpacity>
      </View>
      {suggestions && suggestions.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.sugs}
          keyboardShouldPersistTaps="handled"
        >
          {suggestions.map((x) => (
            <Chip key={x.id} small label={x.label} onPress={() => envoyer(x.phrase)} />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
});

export default Barre;

const s = creerStyles(() => ({
  champ: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.champ,
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: TAILLES.champ,
  },
  saisie: { flex: 1, fontSize: 15, color: T.ink, paddingVertical: 10 },
  envoi: {
    width: 32,
    height: 32,
    flexShrink: 0,
    borderRadius: 16,
    backgroundColor: T.noir,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sugs: { paddingTop: 12, paddingRight: 8 },
}));
