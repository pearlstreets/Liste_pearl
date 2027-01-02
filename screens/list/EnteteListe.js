import React, { useState, useMemo, useRef, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Pressable, Alert, Linking } from "react-native";
import { MARCHE, TAILLES, TYPO } from "../../components/ui/marche";
import { THEME } from "../../components/commun/theme";
import { lstyles } from "../../components/commun/lstyles";
import { Ionicons } from "../../components/ui/IoniconsSens";
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import PucesSuggestions from './PucesSuggestions';
import { creerStyles } from '../../components/ui/apparence';
import { BoutonRessort } from '../../components/ui/anim';
import { RingTimer } from '../../components/menus/muscu/kit';
import { demarrerDictee, arreterDictee, annulerDictee } from '../../lib/natif/dictee';

// En-tête de Ma Liste : carte héros sombre.
// Haut : surtitre « MA LISTE » ; Rechercher (recherche globale), Scanner, Partage (pastille des demandes reçues) et ⋯ dans des ronds.
// Bas : sélecteur de liste (nom, « cochés sur total », « N articles » et l'état de synchro)
// à gauche ; anneau « cochés/total » à droite, rempli en vert fluo au fil des coches.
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
  t, readOnly, nomListe, nbArticles, nbAchetes = 0, etatSynchro, nbAcces, nbDemandes,
  onOuvrirListes, onScanner, scanBusy, onPartage, onMenu, onAjouter, inputRef,
  modeSelection, toutCoche, nbCoches, onToutSelectionner, onSupprimerSelection, onFinSelection,
  peutAjouter = !readOnly, libellePartage, suggestionsPour, onChoisirPuce, titreHabituels, libelleAjouterNom,
  dicteePossible = false, langue, onDicteeFinie, onScanCode, onRechercher,
  serie = 0, onSerie,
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

  const totalAvancement = nbArticles || 0;
  const cochesAvancement = Math.min(nbAchetes || 0, totalAvancement);

  return (
    <View style={lstyles.header}>
      <View style={heros.carte}>
        <View style={heros.ligneHaut}>
          <Text style={heros.surtitre} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{t('tabs.myList')}</Text>
          {onRechercher && (
            <TouchableOpacity onPress={onRechercher} activeOpacity={0.8} style={heros.icone}
              accessibilityRole="button" accessibilityLabel={t('accueil.rechercher')}>
              <Ionicons name="search" size={20} color={MARCHE.accent} />
            </TouchableOpacity>
          )}
          {!readOnly && (
            <TouchableOpacity onPress={onScanner} disabled={scanBusy} activeOpacity={0.8} style={heros.icone}
              accessibilityRole="button" accessibilityLabel={t('listScreen.videScanner')} accessibilityState={{ busy: !!scanBusy }}>
              {scanBusy
                ? <ActivityIndicator size="small" color={MARCHE.accent} />
                : <Ionicons name="scan-outline" size={20} color={MARCHE.accent} />}
            </TouchableOpacity>
          )}
          {!readOnly && onPartage && (
            <TouchableOpacity onPress={onPartage} activeOpacity={0.8} style={heros.icone}
              accessibilityRole="button"
              accessibilityLabel={nbDemandes > 0 ? `${t('profile.listShares')}, ${t('counts.pendingRequests', { count: nbDemandes })}` : t('profile.listShares')}>
              <Ionicons name="share-social-outline" size={20} color={MARCHE.accent} />
              {nbDemandes > 0 && (
                <View style={lstyles.badge}>
                  <Text style={lstyles.badgeTxt} numberOfLines={1}>{nbDemandes}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
          {!readOnly && (
            <TouchableOpacity onPress={onMenu} activeOpacity={0.8} style={heros.icone}
              accessibilityRole="button" accessibilityLabel={t('listScreen.plusDOptions', "Plus d'options")}>
              <Ionicons name="ellipsis-horizontal" size={20} color={MARCHE.accent} />
            </TouchableOpacity>
          )}
        </View>

        <View style={heros.ligneBas}>
          <View style={lstyles.selecteur}>
          <Pressable onPress={onOuvrirListes} accessibilityRole="button"
            accessibilityLabel={`${t('listScreen.chooseList', 'Choisir une liste')}, ${nomListe}`}>
            <View style={lstyles.selecteurLigne}>
              <Text style={heros.nom} numberOfLines={1}>{nomListe}</Text>
              <Ionicons name="chevron-down" size={20} color="rgba(255,255,255,0.7)" style={{ marginLeft: 4, flexShrink: 0 }} />
            </View>
            {totalAvancement > 0 ? (
              <Text style={heros.avancement} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {t('listScreen.avancementCoches', { n: cochesAvancement, total: totalAvancement, defaultValue: '{{n}} sur {{total}} cochés' })}
              </Text>
            ) : null}
          </Pressable>
          <View style={lstyles.etatLigne}>
            <Pressable onPress={onOuvrirListes} accessible={false} style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
              <Text style={heros.etat} numberOfLines={1}>{morceaux.join(' · ')}</Text>
              {!readOnly && nbAcces > 0 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8, flexShrink: 0 }}
                  accessible accessibilityLabel={`${t('listScreen.grantedTitle', 'Qui a accès à ma liste')} : ${nbAcces}`}>
                  <Ionicons name="people-outline" size={14} color="rgba(255,255,255,0.7)" />
                  <Text style={[heros.etat, { marginLeft: 4, fontVariant: ['tabular-nums'] }]}>{nbAcces}</Text>
                </View>
              ) : null}
            </Pressable>
            {/* Série de jours (lib/serieJours.js) : seulement à partir de 2 jours, jamais de zéro. */}
            {!readOnly && onSerie && serie >= 2 ? (
              <TouchableOpacity onPress={onSerie} activeOpacity={0.7} style={heros.serie} hitSlop={{ top: 14, bottom: 14, left: 8, right: 14 }}
                accessibilityRole="button" accessibilityLabel={t('serieJours.titre', { count: serie })}>
                <Ionicons name="flame" size={16} color={MARCHE.accent} />
                <Text style={heros.serieTxt}>{serie}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          </View>
          {totalAvancement > 0 ? (
            <View style={{ flexShrink: 0 }} accessible
              accessibilityLabel={t('listScreen.avancementCoches', { n: cochesAvancement, total: totalAvancement, defaultValue: '{{n}} sur {{total}} cochés' })}>
              <RingTimer progress={cochesAvancement / totalAvancement} size={ROND_ANNEAU} thickness={TRAIT_ANNEAU + 1}
                color={MARCHE.accent} trackColor="rgba(255,255,255,0.22)">
                <View style={heros.anneau}>
                  <Text style={heros.anneauTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {cochesAvancement}/{totalAvancement}
                  </Text>
                </View>
              </RingTimer>
            </View>
          ) : null}
        </View>
      </View>

      {scanBusy && (
        <View style={{ flexDirection:'row', alignItems:'center', marginTop:8 }}>
          <ActivityIndicator size="small" color={THEME.brandDark} />
          <TexteEquilibre style={{ marginLeft:8, color:THEME.faint, fontSize:13 }}>{t('listScreen.scanReading')}</TexteEquilibre>
        </View>
      )}

      {peutAjouter && (
        <View style={lstyles.inputWrap}>
          <View style={pilule.champ}>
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
            style={pilule.saisie}
            editable={!ecoute}
            returnKeyType="done"
            blurOnSubmit={false}
            onSubmitEditing={() => ajouter(true)}
          />
          {dicteePossible && (
            <TouchableOpacity onPress={basculerDictee} activeOpacity={0.85}
              style={[pilule.rond, pilule.micro, ecoute && pilule.microOn]}
              accessibilityRole="button"
              accessibilityLabel={ecoute ? t('natif.dicteeArreter') : t('natif.dicter')}
              accessibilityState={{ selected: ecoute }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              <Ionicons name={ecoute ? 'mic' : 'mic-outline'} size={18} color={ecoute ? MARCHE.surAccent : THEME.ink} />
            </TouchableOpacity>
          )}
          {onScanCode && (
            <TouchableOpacity onPress={onScanCode} activeOpacity={0.85} style={[pilule.rond, pilule.gris]}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              accessibilityRole="button" accessibilityLabel={t('natif.scannerA11y')}>
              <Ionicons name="barcode-outline" size={18} color={THEME.ink} />
            </TouchableOpacity>
          )}
          <BoutonRessort onPress={() => ajouter(false)} style={[pilule.rond, pilule.ajout]}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
            accessibilityRole="button" accessibilityLabel={t('listScreen.inputPlaceholderCourt', 'Ajouter un article (ex : 2 pommes)')}>
            <Ionicons name="add" size={24} color={MARCHE.surAccent} />
          </BoutonRessort>
          </View>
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

// Carte héros sombre (style Muscu) : surtitre vert fluo, nom de la liste, avancement
// « cochés sur total » et anneau vert fluo ; icônes du haut dans des ronds translucides.
const ROND_ANNEAU = 64;
const TRAIT_ANNEAU = 3;
// Disque du centre, posé 1 px sur l'anneau : il cache le fond clair de RingTimer.
const CENTRE_ANNEAU = ROND_ANNEAU - TRAIT_ANNEAU * 2;
const heros = creerStyles(() => ({
  carte: { backgroundColor: '#3A4048', borderRadius: 20, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  ligneHaut: { flexDirection: 'row', alignItems: 'center' },
  surtitre: { flex: 1, minWidth: 0, color: MARCHE.accent, fontSize: 12, lineHeight: 15, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  icone: { width: 40, height: 40, minWidth: 40, borderRadius: 20, flexShrink: 0, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  ligneBas: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  nom: { fontSize: 26, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.5, lineHeight: 32, flexShrink: 1 },
  avancement: { marginTop: 2, fontSize: 14, fontWeight: '600', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  etat: { ...TYPO.detail, color: 'rgba(255,255,255,0.7)', flexShrink: 1 },
  serie: { flexDirection: 'row', alignItems: 'center', marginStart: 10, flexShrink: 0 },
  serieTxt: { ...TYPO.detail, fontWeight: '800', color: MARCHE.accent, marginStart: 3, fontVariant: ['tabular-nums'] },
  anneau: { width: CENTRE_ANNEAU, height: CENTRE_ANNEAU, minWidth: CENTRE_ANNEAU, borderRadius: CENTRE_ANNEAU / 2, flexShrink: 0, backgroundColor: '#4E535A', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  anneauTxt: { color: MARCHE.accent, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
}));

// Champ d'ajout en pilule : micro dans un rond blanc, code-barres dans un rond gris,
// « + » dans un rond vert fluo.
const ROND_CHAMP = 36;
const pilule = creerStyles(() => ({
  champ: { flex: 1, height: TAILLES.champ + 4, flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.card, borderRadius: (TAILLES.champ + 4) / 2, borderWidth: 1, borderColor: THEME.borderInput, paddingStart: 18, paddingEnd: 6 },
  saisie: { flex: 1, height: '100%', fontSize: 15, color: THEME.ink, paddingVertical: 0 },
  rond: { width: ROND_CHAMP, height: ROND_CHAMP, minWidth: ROND_CHAMP, borderRadius: ROND_CHAMP / 2, flexShrink: 0, alignItems: 'center', justifyContent: 'center', marginStart: 6 },
  micro: { backgroundColor: THEME.card },
  microOn: { backgroundColor: MARCHE.accent },
  gris: { backgroundColor: THEME.subtle },
  ajout: { backgroundColor: MARCHE.accent },
}));
