import React from 'react';
import { View, Text, TextInput, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import ImageCache from '../../components/ui/ImageCache';
import { TYPO } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { lstyles } from '../../components/commun/lstyles';
import { creerStyles } from '../../components/ui/apparence';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { TeteFeuille } from './FeuilleListes';
import { nomPersonne } from './logiqueListe';
import { MAX_PRECISION } from '../../lib/fusionListe';

const initiale = (m) => (Array.from(nomPersonne(m).trim())[0] || '?').toUpperCase();

// Photo d'une personne de la liste, sinon son initiale. `petite` : 24 px (ligne d'article), sinon 32 px.
export function PastillePersonne({ personne, petite = false }) {
  const style = petite ? styles.petite : lstyles.suggestAvatar;
  return personne.profileImage
    // image-taille-ok: style toujours styles.petite (24 x 24) ou lstyles.suggestAvatar (32 x 32)
    ? <ImageCache source={{ uri: personne.profileImage }} style={style} />
    : (
      <View style={[style, styles.fond]}>
        <Text style={petite ? styles.initialePetite : styles.initiale} allowFontScaling={false}>{initiale(personne)}</Text>
      </View>
    );
}

// « Qui s'en occupe ? » : Personne, Moi, puis les autres personnes de la liste. Un appui choisit.
export function ChoixPersonne({ t, personnes, moi, choisie, onChoisir }) {
  // Personne partie de la liste : comme si l'article n'était confié à personne.
  const courante = personnes.some((m) => m.id === choisie) ? choisie : null;
  const ordre = [...personnes.filter((m) => m.id === moi), ...personnes.filter((m) => m.id !== moi)];
  const ligne = (cle, id, libelle, pastille) => {
    const active = courante === id;
    return (
      <Pressable key={cle} onPress={() => onChoisir(id)} style={({ pressed }) => [styles.ligne, pressed && { opacity: 0.7 }]}
        accessibilityRole="radio" accessibilityState={{ selected: active, checked: active }} accessibilityLabel={libelle}>
        {pastille}
        <Text style={styles.nom} numberOfLines={1}>{libelle}</Text>
        {active
          ? <Ionicons name="checkmark-circle" size={22} color={THEME.terra} />
          : <Ionicons name="ellipse-outline" size={22} color={THEME.borderInput} />}
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="radiogroup">
      {ligne('personne', null, t('listeDirect.personne'), (
        <View style={[lstyles.suggestAvatar, styles.fond]}>
          <Ionicons name="person-outline" size={16} color={THEME.muted} />
        </View>
      ))}
      {ordre.map((m) => ligne(String(m.id), m.id, m.id === moi ? t('listeDirect.moi') : nomPersonne(m), <PastillePersonne personne={m} />))}
    </View>
  );
}

// Champ facultatif « Précision ». La saisie reste dans `precisionRef` : rien n'est redessiné à chaque frappe.
export function ChampPrecision({ t, precisionRef, onValider }) {
  return (
    <>
      <Text style={[lstyles.sectionTitre, { marginTop: 16 }]}>{t('listScreen.precision')}</Text>
      <TextInput
        defaultValue={precisionRef.current}
        onChangeText={(v) => { precisionRef.current = v; }}
        placeholder={t('listScreen.precisionExemple')}
        placeholderTextColor={THEME.faint}
        accessibilityLabel={t('listScreen.precision')}
        maxLength={MAX_PRECISION}
        style={[lstyles.modalInput, { backgroundColor: THEME.card, marginTop: 4 }]}
        autoCapitalize="none"
        textContentType="none"
        returnKeyType="done"
        onSubmitEditing={onValider}
      />
    </>
  );
}

// Feuille « Qui s'en occupe ? » d'un article d'une liste reçue. `precisionRef` (serveur qui connaît la
// précision) : « Modifier l'article », avec le champ et Enregistrer ; les personnes s'il y en a.
export function FeuilleConfier({ t, nom, personnes, moi, choisie, onChoisir, onFermer, precisionRef, onEnregistrer }) {
  const { height } = useWindowDimensions();
  return (
    <View style={[lstyles.modalBox, { flexShrink: 1 }]}>
      <TeteFeuille t={t} titre={t(precisionRef ? 'listScreen.editItem' : 'listeDirect.qui')} onFermer={onFermer} />
      <Text style={styles.article} numberOfLines={2}>{nom}</Text>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1, maxHeight: height * 0.6 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {precisionRef ? <ChampPrecision t={t} precisionRef={precisionRef} onValider={onEnregistrer} /> : null}
        {precisionRef && personnes.length > 0 ? <Text style={[lstyles.sectionTitre, { marginTop: 16 }]}>{t('listeDirect.qui')}</Text> : null}
        {personnes.length > 0 ? <ChoixPersonne t={t} personnes={personnes} moi={moi} choisie={choisie} onChoisir={onChoisir} /> : null}
      </ScrollView>
      {precisionRef ? (
        <View style={lstyles.modalRow}>
          <Pressable onPress={onEnregistrer} style={[lstyles.modalSave, { marginLeft: 0 }]} accessibilityRole="button">
            <Text style={lstyles.modalSaveTxt} numberOfLines={1}>{t('listScreen.save')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = creerStyles(() => ({
  petite: { width: 24, height: 24, borderRadius: 12, flexShrink: 0, backgroundColor: THEME.subtle },
  fond: { alignItems: 'center', justifyContent: 'center', backgroundColor: THEME.brandSoft },
  initialePetite: { fontSize: 12, fontWeight: '700', color: THEME.brandDark },
  initiale: { fontSize: 14, fontWeight: '700', color: THEME.brandDark },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  nom: { ...TYPO.corps, flex: 1, marginHorizontal: 12, color: THEME.ink },
  article: { ...TYPO.corps, color: THEME.muted, marginBottom: 4 },
}));
