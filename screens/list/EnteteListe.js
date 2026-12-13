import React, { useState, useMemo } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Pressable } from "react-native";
import { MARCHE, TAILLES } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import PucesSuggestions from './PucesSuggestions';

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
export default function EnteteListe({
  t, readOnly, nomListe, nbArticles, etatSynchro, nbAcces, nbDemandes,
  onOuvrirListes, onScanner, scanBusy, onPartage, onMenu, onAjouter, inputRef,
  modeSelection, toutCoche, nbCoches, onToutSelectionner, onSupprimerSelection, onFinSelection,
  peutAjouter = !readOnly, libellePartage, suggestionsPour, onChoisirPuce, titreHabituels, libelleAjouterNom,
}) {
  const [text, setText] = useState("");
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
          <TouchableOpacity onPress={onScanner} disabled={scanBusy} activeOpacity={0.8} style={lstyles.iconeBtn}
            accessibilityRole="button" accessibilityLabel={t('listScreen.videScanner')} accessibilityState={{ busy: !!scanBusy }}>
            {scanBusy
              ? <ActivityIndicator size="small" color={THEME.brandDark} />
              : <Ionicons name="scan-outline" size={20} color={THEME.brandDark} />}
          </TouchableOpacity>
        )}
        {!readOnly && onPartage && (
          <TouchableOpacity onPress={onPartage} activeOpacity={0.8} style={lstyles.iconeBtn}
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
          <TouchableOpacity onPress={onMenu} activeOpacity={0.8} style={lstyles.iconeBtn}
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
          <TextInput
            ref={inputRef}
            autoCorrect={true}
            spellCheck={true}
            autoCapitalize="sentences"
            keyboardType="default"
            textContentType="none"
            secureTextEntry={false}
            value={text}
            onChangeText={setText}
            placeholder={t('listScreen.inputPlaceholderCourt', 'Ajouter un article (ex : 2 pommes)')}
            placeholderTextColor={THEME.faint}
            numberOfLines={1}
            style={lstyles.input}
            returnKeyType="done"
            blurOnSubmit={false}
            onSubmitEditing={() => ajouter(true)}
          />
          <TouchableOpacity onPress={() => ajouter(false)} activeOpacity={0.85} style={lstyles.addBtn}
            accessibilityRole="button" accessibilityLabel={t('listScreen.inputPlaceholderCourt', 'Ajouter un article (ex : 2 pommes)')}>
            <Ionicons name="add" size={26} color={MARCHE.ink} />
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
