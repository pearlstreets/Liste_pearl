import React, { useState, useMemo, useRef, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Pressable, Alert, Linking } from "react-native";
import { MARCHE, TAILLES } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import PucesSuggestions from './PucesSuggestions';
import { creerStyles } from '../../components/ui/apparence';
import { demarrerDictee, arreterDictee, annulerDictee } from '../../lib/natif/dictee';

// En-tête de Ma Liste.
// Ligne 1 : sélecteur de liste (nom, puis « N articles » et l'état de synchro)
// à gauche ; Scanner, Partage (pastille des demandes reçues) et ⋯ à droite.
// Ligne 2 : champ « Ajouter un article ». Le texte du champ est local : la
// saisie ne re-rend pas toute la liste.
// Mode sélection (ouvert seulement par « Sélectionner » du menu ⋯) : l'en-tête
// devient « N articles sélectionnés » avec Annuler, puis Tout sélectionner et
// Supprimer (nombre). Le champ d'ajout et les icônes sont cachés : c'est un mode.
// Sous le champ : puces de suggestions (habituels, historique, catalogue), calculées
// ici à partir du texte local par `suggestionsPour(texte)`. Liste partagée modifiable
// (`peutAjouter`) : le champ et les puces restent, sans les icônes de ma liste.
// Natif 1.0.18 : micro dans le champ (dictée, `dicteePossible`) et bouton code-barres (`onScanCode`). Le texte
// dicté s'écrit dans le champ pendant l'écoute (état local : la liste ne se re-rend pas), puis est remis au
// parent (`onDicteeFinie(texte)`) qui en fait des articles ; le champ retrouve son texte d'avant.
export default function EnteteListe({
  t, readOnly, nomListe, nbArticles, etatSynchro, nbAcces, nbDemandes,
  onOuvrirListes, onScanner, scanBusy, onPartage, onMenu, onAjouter, inputRef,
  modeSelection, toutCoche, nbCoches, onToutSelectionner, onSupprimerSelection, onFinSelection,
  peutAjouter = !readOnly, libellePartage, suggestionsPour, onChoisirPuce, titreHabituels, libelleAjouterNom,
  dicteePossible = false, langue, onDicteeFinie, onScanCode,
}) {
  const [text, setText] = useState("");
  // Dictée : texte entendu (null = pas d'écoute en cours).
  const [dicte, setDicte] = useState(null);
  const ecoute = dicte !== null;
  const texteDicte = useRef('');
  const finieRef = useRef(onDicteeFinie);
  finieRef.current = onDicteeFinie;
  useEffect(() => () => annulerDictee(), []);
  const basculerDictee = async () => {
    if (ecoute) { arreterDictee(); return; }
    texteDicte.current = '';
    const r = await demarrerDictee({
      lang: langue,
      onPartiel: (p) => { texteDicte.current = p; setDicte(p); },
      onFinal: (f) => { texteDicte.current = f; },
      onFin: () => {
        const dit = texteDicte.current;
        texteDicte.current = '';
        setDicte(null);
        if (finieRef.current) finieRef.current(dit);
      },
    });
    if (r === 'ok') { setDicte(''); return; }
    if (r === 'refus') {
      Alert.alert(t('natif.dicter'), t('natif.dicteeRefus'), [
        { text: t('natif.annuler'), style: 'cancel' },
        { text: t('natif.reglages'), onPress: () => { Linking.openSettings().catch(() => {}); } },
      ]);
    } else Alert.alert(t('natif.dicter'), t('natif.dicteeIndispo'));
  };
  const puces = useMemo(() => (peutAjouter && suggestionsPour ? suggestionsPour(text) : []), [peutAjouter, suggestionsPour, text]);
  if (!readOnly && modeSelection) {
    return (
      <View style={lstyles.header}>
        <View style={[lstyles.headerRow, { minHeight: TAILLES.icone }]}>
          <Text style={lstyles.titreSelection} numberOfLines={1} accessibilityRole="header">
            {nbCoches > 0 ? t('counts.listSelected', { count: nbCoches }) : t('listScreen.selectionAide', 'Touchez les articles')}
          </Text>
          <TouchableOpacity onPress={onFinSelection} activeOpacity={0.8} style={[lstyles.finSelection, { marginLeft: 8 }]} accessibilityRole="button">
            <Text style={lstyles.finSelectionTxt} numberOfLines={1}>{t('listScreen.cancel')}</Text>
          </TouchableOpacity>
        </View>
        {nbArticles > 0 && (
          <View style={lstyles.toolRow}>
            <TouchableOpacity onPress={onToutSelectionner} activeOpacity={0.8} style={[lstyles.pill, toutCoche && lstyles.pillOn]} accessibilityRole="button">
              <Text style={[lstyles.pillTxt, toutCoche && lstyles.pillTxtOn]} numberOfLines={1}>{t(toutCoche ? 'listScreen.deselectAll' : 'listScreen.selectAll')}</Text>
            </TouchableOpacity>
            {nbCoches > 0 && (
              <TouchableOpacity onPress={onSupprimerSelection} activeOpacity={0.8} style={lstyles.delPill}
                accessibilityRole="button" accessibilityLabel={`${t('listScreen.deleteConfirm')} ${t('counts.listSelected', { count: nbCoches })}`}>
                <Ionicons name="trash-outline" size={16} color={THEME.danger} />
                <Text style={lstyles.delTxt} numberOfLines={1}>{t('listScreen.deleteConfirm')} ({nbCoches})</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  }
  const ajouter = (garderClavier) => { if (onAjouter(text, garderClavier)) setText(""); };
  const morceaux = [t('counts.items', { count: nbArticles })];
  if (readOnly) morceaux.push(libellePartage || t('listScreen.readOnlyShared', 'Liste partagée · lecture seule'));
  else if (etatSynchro) morceaux.push(etatSynchro);

  return (
    <View style={lstyles.header}>
      <View style={lstyles.headerRow}>
        <Pressable onPress={onOuvrirListes} style={lstyles.selecteur} accessibilityRole="button"
          accessibilityLabel={`${t('listScreen.chooseList', 'Choisir une liste')}, ${nomListe}`}>
          <View style={lstyles.selecteurLigne}>
            <Text style={lstyles.titreListe} numberOfLines={1}>{nomListe}</Text>
            <Ionicons name="chevron-down" size={20} color={THEME.faint} style={{ marginLeft: 4, flexShrink: 0 }} />
          </View>
          <View style={lstyles.etatLigne}>
            <Text style={lstyles.etatTxt} numberOfLines={1}>{morceaux.join(' · ')}</Text>
            {!readOnly && nbAcces > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8, flexShrink: 0 }}
                accessible accessibilityLabel={`${t('listScreen.grantedTitle', 'Qui a accès à ma liste')} : ${nbAcces}`}>
                <Ionicons name="people-outline" size={14} color={THEME.muted} />
                <Text style={[lstyles.etatTxt, { marginLeft: 4, fontVariant: ['tabular-nums'] }]}>{nbAcces}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>

        {!readOnly && (
          <TouchableOpacity onPress={onScanner} disabled={scanBusy} activeOpacity={0.8} style={[lstyles.iconeBtn, natifStyles.iconeVert]}
            accessibilityRole="button" accessibilityLabel={t('listScreen.videScanner')} accessibilityState={{ busy: !!scanBusy }}>
            {scanBusy
              ? <ActivityIndicator size="small" color={THEME.brandDark} />
              : <Ionicons name="scan-outline" size={20} color={THEME.brandDark} />}
          </TouchableOpacity>
        )}
        {!readOnly && onPartage && (
          <TouchableOpacity onPress={onPartage} activeOpacity={0.8} style={[lstyles.iconeBtn, natifStyles.iconeVert]}
            accessibilityRole="button"
            accessibilityLabel={nbDemandes > 0 ? `${t('profile.listShares')}, ${t('counts.pendingRequests', { count: nbDemandes })}` : t('profile.listShares')}>
            <Ionicons name="share-social-outline" size={20} color={THEME.brandDark} />
            {nbDemandes > 0 && (
              <View style={lstyles.badge}>
                <Text style={lstyles.badgeTxt} numberOfLines={1}>{nbDemandes}</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
        {!readOnly && (
          <TouchableOpacity onPress={onMenu} activeOpacity={0.8} style={[lstyles.iconeBtn, natifStyles.iconeVert]}
            accessibilityRole="button" accessibilityLabel={t('listScreen.plusDOptions', "Plus d'options")}>
            <Ionicons name="ellipsis-horizontal" size={20} color={THEME.brandDark} />
          </TouchableOpacity>
        )}
      </View>

      {scanBusy && (
        <View style={{ flexDirection:'row', alignItems:'center', marginTop:8 }}>
          <ActivityIndicator size="small" color={THEME.brandDark} />
          <TexteEquilibre style={{ marginLeft:8, color:THEME.faint, fontSize:13 }}>{t('listScreen.scanReading')}</TexteEquilibre>
        </View>
      )}

      {peutAjouter && (
        <View style={lstyles.inputWrap}>
          <View style={{ flex: 1, height: TAILLES.champ, justifyContent: 'center' }}>
          <TextInput
            ref={inputRef}
            autoCorrect={true}
            spellCheck={true}
            autoCapitalize="sentences"
            keyboardType="default"
            textContentType="none"
            secureTextEntry={false}
            value={ecoute ? dicte : text}
            onChangeText={setText}
            placeholder={ecoute ? t('natif.dicteeEcoute') : t('listScreen.inputPlaceholderCourt', 'Ajouter un article (ex : 2 pommes)')}
            placeholderTextColor={THEME.faint}
            numberOfLines={1}
            style={[lstyles.input, dicteePossible && { paddingEnd: 48 }]}
            editable={!ecoute}
            returnKeyType="done"
            blurOnSubmit={false}
            onSubmitEditing={() => ajouter(true)}
          />
          {dicteePossible && (
            <TouchableOpacity onPress={basculerDictee} activeOpacity={0.85}
              style={[natifStyles.micBtn, ecoute && natifStyles.micBtnOn]}
              accessibilityRole="button"
              accessibilityLabel={ecoute ? t('natif.dicteeArreter') : t('natif.dicter')}
              accessibilityState={{ selected: ecoute }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              <Ionicons name={ecoute ? 'mic' : 'mic-outline'} size={20} color={ecoute ? MARCHE.surAccent : THEME.ink} />
            </TouchableOpacity>
          )}
          </View>
          {onScanCode && (
            <TouchableOpacity onPress={onScanCode} activeOpacity={0.85} style={lstyles.addBtn}
              accessibilityRole="button" accessibilityLabel={t('natif.scannerA11y')}>
              <Ionicons name="barcode-outline" size={22} color={MARCHE.ink} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => ajouter(false)} activeOpacity={0.85} style={[lstyles.addBtn, natifStyles.ajoutVert]}
            accessibilityRole="button" accessibilityLabel={t('listScreen.inputPlaceholderCourt', 'Ajouter un article (ex : 2 pommes)')}>
            <Ionicons name="add" size={26} color={MARCHE.surAccent} />
          </TouchableOpacity>
        </View>
      )}
      {peutAjouter && (
        <PucesSuggestions
          puces={puces}
          titre={text.trim() ? null : titreHabituels}
          onChoisir={(p) => { if (onChoisirPuce) setText(onChoisirPuce(p, text)); }}
          libelleAjouter={libelleAjouterNom || ((nom) => nom)}
        />
      )}

    </View>
  );
}

// Bouton micro posé dans le champ d'ajout (dictée), à droite en lecture gauche-droite.
// Boutons du haut en vert pâle et « + » d'ajout en vert de l'app : écran moins vide.
const natifStyles = creerStyles(() => ({
  iconeVert: { backgroundColor: MARCHE.terraSoft, borderColor: MARCHE.terraSoft },
  ajoutVert: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  micBtn: { position: 'absolute', end: 6, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  micBtnOn: { backgroundColor: MARCHE.accent },
}));
