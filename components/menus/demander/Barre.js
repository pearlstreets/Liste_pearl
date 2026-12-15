// Champ « Demander » sobre : icône, saisie courte, envoi, et quelques suggestions à toucher.
import React, { memo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { Chip } from '../ui';
import { useTranslation } from 'react-i18next';
import useT from '../useT';
import { MARCHE, RAYON, TAILLES } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';

const MAX = 500;

// Version sombre (feuille « Séance sur mesure » de Muscu) : couleurs fixes, la carte reste sombre dans les deux thèmes.
const LIME = '#D7F25C';
const SUR_LIME = '#14160A';
// Icône de chaque idée de la grille (sombre), par identifiant de suggestion.
const ICONES_IDEES = {
  muscu1: 'body-outline',
  muscu2: 'stopwatch-outline',
  muscu45: 'timer-outline',
  muscu3: 'bandage-outline',
  muscu4: 'home-outline',
};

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
  sombre = false,
  titreIdees,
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
  if (sombre) {
    const vide = !texte.trim();
    return (
      <View style={style}>
        {/* Étoile à gauche, texte sur plusieurs lignes au milieu, rond d'envoi à droite : rien ne se chevauche. */}
        <View style={s.champSombre}>
          <Ionicons name={icone} size={20} color={LIME} style={s.etoileSombre} />
          <TextInput
            value={texte}
            onChangeText={setTexte}
            placeholder={placeholder}
            placeholderTextColor="rgba(255,255,255,0.55)"
            style={s.saisieSombre}
            maxLength={MAX}
            multiline
            submitBehavior="blurAndSubmit"
            returnKeyType="send"
            onSubmitEditing={() => envoyer()}
            autoCorrect={false}
            selectionColor={LIME}
            accessibilityLabel={t('demander.titre')}
          />
          <TouchableOpacity
            onPress={() => envoyer()}
            disabled={vide}
            accessibilityRole="button"
            accessibilityLabel={t('demander.envoyer')}
            accessibilityState={{ disabled: vide }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            style={[s.envoiSombre, vide && { opacity: 0.45 }]}
          >
            <Ionicons name="arrow-up" size={20} color={SUR_LIME} />
          </TouchableOpacity>
        </View>
        {suggestions && suggestions.length ? (
          <>
            {titreIdees ? <Text style={s.titreIdees}>{titreIdees}</Text> : null}
            <View style={s.grille}>
              {suggestions.map((x, i) => (
                <TouchableOpacity
                  key={x.id}
                  onPress={() => envoyer(x.phrase)}
                  accessibilityRole="button"
                  accessibilityLabel={x.label}
                  activeOpacity={0.8}
                  style={s.idee}
                >
                  <View style={[s.ideeRond, i === 0 && { backgroundColor: LIME }]}>
                    <Ionicons
                      name={ICONES_IDEES[x.id] || 'barbell-outline'}
                      size={18}
                      color={i === 0 ? SUR_LIME : LIME}
                    />
                  </View>
                  <Text style={s.ideeTxt}>{x.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : null}
      </View>
    );
  }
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
  champSombre: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(215,242,92,0.5)',
    borderRadius: 20,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 8,
    minHeight: 76,
  },
  etoileSombre: { alignSelf: 'flex-start', marginTop: 8, marginRight: 10, flexShrink: 0 },
  saisieSombre: {
    flex: 1,
    alignSelf: 'stretch',
    fontSize: 15,
    lineHeight: 21,
    color: '#FFFFFF',
    paddingTop: 6,
    paddingBottom: 6,
    marginRight: 10,
    textAlignVertical: 'top',
    maxHeight: 130,
  },
  envoiSombre: {
    width: 44,
    height: 44,
    minWidth: 44,
    flexShrink: 0,
    borderRadius: 22,
    backgroundColor: LIME,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titreIdees: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600', marginTop: 18, marginBottom: 10 },
  grille: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  idee: {
    width: '48.5%',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 18,
    padding: 12,
    minHeight: 96,
  },
  ideeRond: {
    width: 36,
    height: 36,
    minWidth: 36,
    flexShrink: 0,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  ideeTxt: { color: '#FFFFFF', fontSize: 14, lineHeight: 19, fontWeight: '600' },
}));
