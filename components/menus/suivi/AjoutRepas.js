// Fenêtre « Ajouter un repas » : choix dans les recettes existantes (recherche) ou saisie rapide des kcal.
import React, { useMemo, useRef, useState } from 'react';
import {
  Modal,
  Animated,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../../ui/IoniconsSens';
import { searchRecipes } from '../../../lib/menus/search';
import { searchCatalog, catalogActive } from '../../../lib/menus';
import { repasLibre } from '../../../lib/menus/suivi';
import useT from '../useT';
import { C, Bouton, Segments, SERIF, TAILLES } from './kit';
import { RAYON, ESPACE, MARCHE, rondNav, ICONE_NAV } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { useTranslation } from 'react-i18next';
import ScannerCodeBarres from '../../natif/ScannerCodeBarres';
import { cameraDisponible } from '../../../lib/natif/camera';
import { alerteApresFenetre } from '../../../lib/natif/alerteApresFenetre';
import { produitDepuisCode, pourQuantite } from '../../../lib/codeBarres';
import { peekShops } from '../../../lib/shopsCache';
import { useGlisserPourFermer, ZoneFermer } from '../../ui/GlisserPourFermer';

const LIMITE = 30;
const QUANTITES = [100, 150, 200]; // raccourcis en grammes après un scan

/** Recettes qui répondent à la recherche (catalogue complet si disponible, sinon recettes écrites à la main). */
function chercher(m, q) {
  const query = String(q || '').trim();
  if (query.length < 2) return [];
  const titleOf = (r) => (m.texts ? m.texts.recipeTitle(r.id) : r.id);
  const ingredientNameOf = (k) => (m.texts ? m.texts.ingredientName(k) : k);
  const catalog = m.recipeById;
  const diets = m.profile && m.profile.diets;
  try {
    if (catalogActive(catalog)) {
      const r = searchCatalog({
        query,
        diets,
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
      diets,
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
  // Scan d'un produit : nom et valeurs pour 100 g lus sur Open Food Facts (sinon nom du catalogue).
  const { t: tn, i18n } = useTranslation();
  const [scanOuvert, setScanOuvert] = useState(false);
  const [noteScan, setNoteScan] = useState(null);
  // Produit scanné : valeurs pour 100 g, ramenées à la quantité mangée (`grammes`).
  const [scan, setScan] = useState(null);
  const [grammes, setGrammes] = useState('');
  const champTitre = useRef(null);
  const scanPossible = cameraDisponible();

  const resultats = useMemo(() => (mode === 'recette' ? chercher(m, q) : []), [m, q, mode]);

  const fermer = () => {
    setQ('');
    setTitre('');
    setKcal('');
    setProt('');
    setNoteScan(null);
    setScan(null);
    setGrammes('');
    onClose();
  };
  // Toucher la poignée du haut ou glisser la fenêtre vers le bas la ferme (même geste partout).
  const glisser = useGlisserPourFermer(fermer);
  // Android : la fenêtre est bord à bord (sous la barre d'état et la barre de navigation à 3 boutons) ;
  // marges lues aux insets de l'application, pas à la vue native qui peut valoir 0 au premier affichage
  // dans une Modal. iOS : la feuille (pageSheet) garde la zone sûre native, juste sous son bord.
  const insets = useSafeAreaInsets();
  const android = Platform.OS === 'android';

  const surCode = async (code) => {
    const r = await produitDepuisCode(code, {
      boutiques: peekShops('product_purchase'),
      lang: (i18n && i18n.language) || m.lang,
      avecNutrition: true,
    });
    setScanOuvert(false);
    if (!r || !r.nom) {
      alerteApresFenetre(tn('natif.scannerInconnuTitre'), tn('natif.scannerInconnuMsg'), [
        { text: tn('natif.annuler'), style: 'cancel' },
        { text: tn('natif.scannerSaisir'), onPress: () => champTitre.current && champTitre.current.focus() },
      ]);
      return;
    }
    setTitre(r.nom);
    // 100 g au départ, puis calories et protéines suivent la quantité choisie.
    const produit = r.kcal100 ? { kcal100: r.kcal100, prot100: r.prot100 } : null;
    setScan(produit);
    changerGrammes(String(QUANTITES[0]), produit || { kcal100: null, prot100: r.prot100 });
    setNoteScan(r.kcal100 ? tn('natif.scanRepasPour100', { kcal: r.kcal100 }) : tn('natif.scanRepasSansKcal'));
  };

  // Quantité mangée changée : calories et protéines recalculées.
  const changerGrammes = (v, produit = scan) => {
    setGrammes(v);
    if (!produit) return;
    const kc = pourQuantite(produit.kcal100, v);
    const pr = pourQuantite(produit.prot100, v, 1);
    setKcal(kc === null ? '' : String(kc));
    setProt(pr === null ? '' : String(pr).replace('.', ','));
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
      <SafeAreaView
        style={[
          s.root,
          android && { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) },
        ]}
        edges={android ? [] : ['top', 'bottom']}
      >
        <Animated.View style={[{ flex: 1 }, glisser.style]}>
          <ZoneFermer glisser={glisser} label={t('suivi.fermer')} style={s.zoneFermer} />
          <KeyboardAvoidingView
            sansEchelle
            style={{ flex: 1 }}
            // Android aussi : la Modal bord à bord ne se redimensionne pas au clavier (sinon le décalage vaut 0).
            behavior="padding"
          >
            <View style={s.tete}>
              <Text style={s.titre} numberOfLines={1}>
                {t('suivi.ajouterRepas')}
              </Text>
              <TouchableOpacity
                onPress={fermer}
                accessibilityRole="button"
                accessibilityLabel={t('suivi.fermer')}
                style={[s.fermer, rondNav()]}
              >
                <Ionicons name="close" size={ICONE_NAV} color={MARCHE.ink} />
              </TouchableOpacity>
            </View>
            <Segments
              style={{ marginHorizontal: TAILLES.marge, marginBottom: ESPACE.m }}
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
                  contentContainerStyle={{
                    paddingHorizontal: TAILLES.marge,
                    paddingBottom: ESPACE.xxl,
                  }}
                  ListEmptyComponent={
                    <TexteEquilibre style={s.vide}>
                      {q.trim().length < 2 ? t('suivi.rechercheAide') : t('suivi.aucuneRecette')}
                    </TexteEquilibre>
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
                        <Text style={s.ligneSous} numberOfLines={1}>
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
              <ScrollView
                style={{ flexShrink: 1 }}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.m }}
              >
                {scanPossible ? (
                  <Bouton
                    blanc
                    petit
                    icone="barcode-outline"
                    label={tn('natif.scanRepas')}
                    onPress={() => setScanOuvert(true)}
                    style={{ marginBottom: ESPACE.s }}
                  />
                ) : null}
                {noteScan ? <TexteEquilibre style={s.note}>{noteScan}</TexteEquilibre> : null}
                <Text style={s.label}>{t('suivi.nomRepas')}</Text>
                <TextInput
                  ref={champTitre}
                  value={titre}
                  onChangeText={setTitre}
                  placeholder={t('suivi.repasLibre')}
                  placeholderTextColor={C.faint}
                  style={s.champ}
                />
                {scan ? (
                  <>
                    <Text style={s.label}>{tn('natif.scanRepasQuantite')}</Text>
                    <View style={s.quantite}>
                      <TextInput
                        value={grammes}
                        onChangeText={changerGrammes}
                        keyboardType="decimal-pad"
                        maxLength={5}
                        accessibilityLabel={tn('natif.scanRepasQuantite')}
                        style={[s.champ, s.champQuantite]}
                      />
                      {QUANTITES.map((g) => {
                        const on = grammes === String(g);
                        return (
                          <TouchableOpacity
                            key={g}
                            onPress={() => changerGrammes(String(g))}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            style={[s.puce, on && s.puceOn]}
                          >
                            <Text style={[s.puceTxt, on && s.puceTxtOn]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                              {tn('natif.scanRepasGrammes', { n: g })}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                ) : null}
                <View style={{ flexDirection: 'row' }}>
                  <View style={{ flex: 1, marginRight: ESPACE.m }}>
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
                  style={{ marginTop: ESPACE.m }}
                />
              </ScrollView>
            )}
          </KeyboardAvoidingView>
        </Animated.View>
      </SafeAreaView>
      {scanPossible ? (
        <ScannerCodeBarres visible={scanOuvert} onClose={() => setScanOuvert(false)} onCode={surCode} />
      ) : null}
    </Modal>
  );
}

const s = creerStyles(() => ({
  root: { flex: 1, backgroundColor: C.bg },
  tete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: 4,
    paddingBottom: ESPACE.m,
  },
  zoneFermer: { minHeight: 0, paddingTop: 8, paddingBottom: 0 },
  titre: { flex: 1, fontWeight: '700', fontSize: 24, color: C.ink },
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
    marginBottom: ESPACE.m,
    paddingHorizontal: ESPACE.l,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.borderInput,
    borderRadius: RAYON.champ,
  },
  champRecherche: { flex: 1, fontSize: 15, color: C.ink },
  vide: { color: C.muted, fontSize: 14, textAlign: 'center', marginTop: ESPACE.xxl },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RAYON.carte,
    padding: ESPACE.l,
    marginBottom: ESPACE.m,
  },
  ligneTitre: { fontSize: 16, color: C.ink, fontWeight: '600' },
  ligneSous: { fontSize: 13, color: C.muted, marginTop: 3 },
  label: { fontSize: 13, color: C.muted, marginBottom: ESPACE.s, marginTop: ESPACE.s },
  note: { fontSize: 13, color: C.muted, marginTop: ESPACE.xs },
  quantite: { flexDirection: 'row', alignItems: 'center', columnGap: ESPACE.s },
  champQuantite: { flex: 1, minWidth: 0, marginBottom: 0 },
  puce: {
    height: 40,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: C.borderInput,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  puceOn: { backgroundColor: C.ink, borderColor: C.ink },
  puceTxt: { fontSize: 14, fontWeight: '600', color: C.ink },
  puceTxtOn: { color: C.card },
  champ: {
    height: TAILLES.champ,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.borderInput,
    borderRadius: RAYON.champ,
    paddingHorizontal: ESPACE.l,
    fontSize: 16,
    color: C.ink,
    marginBottom: ESPACE.xs,
  },
}));
