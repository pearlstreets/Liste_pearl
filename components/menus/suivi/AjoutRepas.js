// Fenêtre « Ajouter un repas » : choix dans les recettes existantes (recherche) ou saisie rapide des kcal.
import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { searchRecipes } from '../../../lib/menus/search';
import { searchCatalog, catalogActive } from '../../../lib/menus';
import { repasLibre } from '../../../lib/menus/suivi';
import useT from '../useT';
import { C, Bouton, Segments, SERIF, TAILLES } from './kit';

const LIMITE = 30;

/** Recettes qui répondent à la recherche (catalogue complet si disponible, sinon recettes écrites à la main). */
function chercher(m, q) {
  const query = String(q || '').trim();
  if (query.length < 2) return [];
  const titleOf = (r) => (m.texts ? m.texts.recipeTitle(r.id) : r.id);
  const ingredientNameOf = (k) => (m.texts ? m.texts.ingredientName(k) : k);
  const catalog = m.recipeById;
  try {
    if (catalogActive(catalog)) {
      const r = searchCatalog({
        query,
        catalog,
        lang: (m.texts && m.texts.lang) || m.lang,
        titleOf,
        ingredientNameOf,
        limit: LIMITE,
      });
      const refs = Array.from(r.refs || []).slice(0, LIMITE);
      return refs
        .map((v) => (v < 0 ? r.legacy[-v - 1] : catalog.getRow(v)))
        .filter((x) => x && x.id);
    }
  } catch {
    /* repli plus bas */
  }
  try {
    return searchRecipes([...(m.recipes || []), ...(m.myRecipes || [])], {
      query,
      titleOf,
      ingredientNameOf,
      limit: LIMITE,
    });
  } catch {
    return [];
  }
}

export default function AjoutRepas({ visible, onClose, onAjouter, m }) {
  const t = useT();
  const [mode, setMode] = useState('recette');
  const [q, setQ] = useState('');
  const [titre, setTitre] = useState('');
  const [kcal, setKcal] = useState('');
  const [prot, setProt] = useState('');

  const resultats = useMemo(() => (mode === 'recette' ? chercher(m, q) : []), [m, q, mode]);

  const fermer = () => {
    setQ('');
    setTitre('');
    setKcal('');
    setProt('');
    onClose();
  };

  const choisir = (r) => {
    onAjouter(
      repasLibre({
        titre: m.texts ? m.texts.recipeTitle(r.id) : '',
        kcal: r.kcal,
        prot: r.protein,
        recetteId: r.id,
      })
    );
    fermer();
  };

  const k = Math.round(Number(String(kcal).replace(',', '.')) || 0);
  const valider = () => {
    if (k <= 0) return;
    onAjouter(
      repasLibre({
        titre: titre.trim() || t('suivi.repasLibre'),
        kcal: k,
        prot: Number(String(prot).replace(',', '.')) || 0,
      })
    );
    fermer();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={fermer}
      presentationStyle="pageSheet"
    >
      <SafeAreaView style={s.root} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={s.tete}>
            <Text style={s.titre}>{t('suivi.ajouterRepas')}</Text>
            <TouchableOpacity
              onPress={fermer}
              accessibilityRole="button"
              accessibilityLabel={t('suivi.fermer')}
              style={s.fermer}
            >
              <Ionicons name="close" size={24} color={C.ink} />
            </TouchableOpacity>
          </View>
          <Segments
            style={{ marginHorizontal: TAILLES.marge, marginBottom: 14 }}
            valeur={mode}
            onChange={setMode}
            options={[
              { cle: 'recette', label: t('suivi.depuisRecettes') },
              { cle: 'rapide', label: t('suivi.saisieRapide') },
            ]}
          />
          {mode === 'recette' ? (
            <View style={{ flex: 1 }}>
              <View style={s.recherche}>
                <Ionicons name="search" size={18} color={C.faint} style={{ marginRight: 8 }} />
                <TextInput
                  value={q}
                  onChangeText={setQ}
                  placeholder={t('suivi.chercherRecette')}
                  placeholderTextColor={C.faint}
                  style={s.champRecherche}
                  autoFocus
                  returnKeyType="search"
                />
              </View>
              <FlatList
                data={resultats}
                keyExtractor={(r) => String(r.id)}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: TAILLES.marge, paddingBottom: 30 }}
                ListEmptyComponent={
                  <Text style={s.vide}>
                    {q.trim().length < 2 ? t('suivi.rechercheAide') : t('suivi.aucuneRecette')}
                  </Text>
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={s.ligne}
                    onPress={() => choisir(item)}
                    accessibilityRole="button"
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.ligneTitre} numberOfLines={2}>
                        {m.texts ? m.texts.recipeTitle(item.id) : item.id}
                      </Text>
                      <Text style={s.ligneSous}>
                        {t('suivi.kcalProt', {
                          kcal: Math.round(Number(item.kcal) || 0),
                          prot: Math.round(Number(item.protein) || 0),
                        })}
                      </Text>
                    </View>
                    <Ionicons name="add" size={22} color={C.ink} />
                  </TouchableOpacity>
                )}
              />
            </View>
          ) : (
            <View style={{ paddingHorizontal: TAILLES.marge }}>
              <Text style={s.label}>{t('suivi.nomRepas')}</Text>
              <TextInput
                value={titre}
                onChangeText={setTitre}
                placeholder={t('suivi.repasLibre')}
                placeholderTextColor={C.faint}
                style={s.champ}
              />
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={s.label}>{t('suivi.kcal')}</Text>
                  <TextInput
                    value={kcal}
                    onChangeText={setKcal}
                    keyboardType="number-pad"
                    placeholder="500"
                    placeholderTextColor={C.faint}
                    style={s.champ}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{t('suivi.proteinesG')}</Text>
                  <TextInput
                    value={prot}
                    onChangeText={setProt}
                    keyboardType="decimal-pad"
                    placeholder="25"
                    placeholderTextColor={C.faint}
                    style={s.champ}
                  />
                </View>
              </View>
              <Bouton
                label={t('suivi.ajouter')}
                onPress={valider}
                disabled={k <= 0}
                style={{ marginTop: 10 }}
              />
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  tete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 14,
    paddingBottom: 14,
  },
  titre: { flex: 1, fontFamily: SERIF, fontSize: 24, color: C.ink },
  fermer: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recherche: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAILLES.champ,
    marginHorizontal: TAILLES.marge,
    marginBottom: 10,
    paddingHorizontal: 14,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.borderInput,
    borderRadius: 24,
  },
  champRecherche: { flex: 1, fontSize: 15, color: C.ink },
  vide: { color: C.faint, fontSize: 14, textAlign: 'center', marginTop: 30 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
  },
  ligneTitre: { fontSize: 15, color: C.ink, fontWeight: '500' },
  ligneSous: { fontSize: 13, color: C.faint, marginTop: 3 },
  label: { fontSize: 13, color: C.muted, marginBottom: 6, marginTop: 8 },
  champ: {
    height: TAILLES.champ,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.borderInput,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: C.ink,
    marginBottom: 6,
  },
});
