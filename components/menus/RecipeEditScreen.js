// Créer ou modifier une recette personnelle : import par lien (facultatif), puis un formulaire simple.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  BackHandler,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import ImageCache from '../ui/ImageCache';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '../ui/IoniconsSens';
import {
  emptyDraft,
  draftFromRecipe,
  draftFromImport,
  validateDraft,
  UNITS,
} from '../../lib/menus/myRecipes';
import { importRecipe } from '../../services/myRecipesApi';
import { pickPhoto, photoSources } from '../../services/recipePhotos';
import { marquerPaiement } from '../../services/otaRapide';
import { T, SERIF, TAILLES } from './theme';
import { MARCHE, RAYON } from '../ui/marche';
import { Chip, Field, PrimaryButton, GhostButton, RoundIcon, Stepper } from './ui';
import { useMenus } from './MenusContext';
import useT from './useT';
import useKeyboardLift from './useKeyboardLift';
import { creerStyles, retenirTheme } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

const IMPORT_MSG = {
  invalid_url: 'importInvalid',
  not_a_recipe: 'importNotRecipe',
  rate_limited: 'importRate',
  offline: 'importOffline',
  login: 'importLogin',
  unavailable: 'importUnavailable',
};

/**
 * Import sur un brouillon déjà rempli : un champ saisi à la main est gardé. Un champ vide, ou laissé tel que
 * l'import précédent (`dernier`) l'avait posé, prend la valeur importée.
 */
export function garderSaisie(avant, importe, dernier) {
  const vide = emptyDraft();
  const out = { ...importe };
  const rempli = {
    title: (d) => !!d.title.trim(),
    servings: (d) => d.servings !== vide.servings,
    timeMin: (d) => d.timeMin !== vide.timeMin,
    ingredients: (d) => d.ingredients.some((i) => i.name.trim()),
    steps: (d) => d.steps.some((x) => x.trim()),
  };
  const saisi = (k) => JSON.stringify(avant[k]) !== JSON.stringify(dernier[k]);
  for (const [k, plein] of Object.entries(rempli)) if (plein(avant) && saisi(k)) out[k] = avant[k];
  const photos = ['photoTemp', 'photoFile', 'photoUrl'];
  if (photos.some((k) => avant[k]) && photos.some(saisi)) for (const k of photos) out[k] = avant[k];
  return out;
}

export default function RecipeEditScreen({ id, onClose, urlInitiale }) {
  const t = useT();
  const m = useMenus();
  // iOS : la page commence sous la barre d'état (insets.top), décalage à donner au calcul du clavier.
  const insets = useSafeAreaInsets();
  // Android : recouvrement mesuré (0 si la fenêtre se redimensionne déjà), jamais de décalage doublé.
  const racine = useRef(null);
  const leveeClavier = useKeyboardLift(racine, Platform.OS === 'android');
  const existing = id ? m.recipeById.get(id) : null;
  const tr = (k, o) => t(`myRecipes.${k}`, o);
  const [draft, setDraft] = useState(() =>
    existing && existing.custom ? draftFromRecipe(existing, m.texts) : emptyDraft()
  );
  const initial = useRef(JSON.stringify(draft));
  const dernierImport = useRef(emptyDraft());
  // Saisie ouverte : le mode clair/sombre automatique attend (il redessinerait l'arbre)...
  useEffect(() => retenirTheme(), []);
  // ... et une mise à jour ne relance pas l'app sur un brouillon modifié (même drapeau que les paiements).
  useEffect(() => {
    marquerPaiement('saisie-recette', JSON.stringify(draft) !== initial.current);
    return () => marquerPaiement('saisie-recette', false);
  }, [draft]);
  // Lien reçu par le partage du téléphone (page web partagée vers Pearl List) : pré-rempli, import lancé.
  const [url, setUrl] = useState(() => (typeof urlInitiale === 'string' ? urlInitiale : ''));
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState(null);
  const [errors, setErrors] = useState([]);
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);

  const patch = (p) => setDraft((d) => ({ ...d, ...p }));
  const setIngredient = (i, p) =>
    setDraft((d) => ({
      ...d,
      ingredients: d.ingredients.map((x, j) => (j === i ? { ...x, ...p } : x)),
    }));
  const setStep = (i, v) =>
    setDraft((d) => ({ ...d, steps: d.steps.map((x, j) => (j === i ? v : x)) }));

  const photoUri = useMemo(() => {
    if (draft.photoTemp) return draft.photoTemp;
    return photoSources({ custom: true, photoFile: draft.photoFile, photoUrl: draft.photoUrl })[0];
  }, [draft.photoTemp, draft.photoFile, draft.photoUrl]);

  const doImport = async (lien) => {
    const adresse = typeof lien === 'string' ? lien : url;
    if (importing || !adresse.trim()) return;
    setImporting(true);
    setImportMsg(null);
    const r = await importRecipe(adresse);
    setImporting(false);
    if (r.status === 'ok') {
      const precedent = dernierImport.current;
      // champ absent de cet import : la valeur du précédent reste « non tapée »
      dernierImport.current = draftFromImport(r.data, precedent);
      setDraft((d) => garderSaisie(d, draftFromImport(r.data, d), precedent));
      setErrors([]);
      setImportMsg({ ok: true, text: tr('importDone') });
    } else setImportMsg({ ok: false, text: tr(IMPORT_MSG[r.status] || 'importUnavailable') });
  };

  useEffect(() => {
    if (typeof urlInitiale === 'string' && urlInitiale.trim()) doImport(urlInitiale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlInitiale]);

  const choosePhoto = async () => {
    const r = await pickPhoto();
    if (r.status === 'ok') patch({ photoTemp: r.uri });
    else if (r.status === 'denied') Alert.alert(tr('photo'), tr('photoDenied'));
  };

  const close = () => {
    if (JSON.stringify(draft) === initial.current) {
      onClose();
      return;
    }
    Alert.alert(tr('discardTitle'), tr('discardText'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: tr('discard'), style: 'destructive', onPress: onClose },
    ]);
  };

  // Retour Android : exactement le bouton fermer (confirmation seulement si le brouillon a changé).
  // Réf. vers la dernière close() : le brouillon courant est toujours lu, l'écouteur n'est posé qu'une fois.
  const closeRef = useRef(close);
  closeRef.current = close;
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [focused]);

  const save = async () => {
    if (saving) return;
    const v = validateDraft(draft);
    setErrors(v.errors);
    setSaveError(null);
    if (!v.ok) return;
    setSaving(true);
    const r = await m.saveMyRecipe(draft);
    setSaving(false);
    if (!r.ok) {
      setSaveError(tr(r.reason === 'full' ? 'errFull' : 'errStorage'));
      return;
    }
    if (r.photoLost) Alert.alert(tr('photo'), tr('photoFailed'));
    onClose();
  };

  const unitLabel = (u) => {
    if (u === 'u') return tr('piece');
    return u === 'cl' || u === 'dl' ? u : t(`units.${u}`);
  };

  return (
    <View ref={racine} style={{ flex: 1, backgroundColor: T.bg, paddingBottom: leveeClavier }}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: T.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <View style={s.head}>
          <RoundIcon name="chevron-back" onPress={close} label={t('common.back')} />
          <Text style={s.title} numberOfLines={1}>
            {tr(id ? 'editTitle' : 'newTitle')}
          </Text>
        </View>
        <ScrollView
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          // Étapes sur plusieurs lignes (pas de touche OK) : glisser vers le bas ferme le clavier.
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {id ? null : (
            <View style={s.box}>
              <Text style={[s.label, { marginTop: 0 }]}>{tr('importLabel')}</Text>
              <Field
                value={url}
                onChangeText={setUrl}
                placeholder={tr('importPlaceholder')}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="go"
                onSubmitEditing={doImport}
                style={s.field}
              />
              <PrimaryButton
                soft
                icon="download-outline"
                label={tr('importBtn')}
                loading={importing}
                disabled={!url.trim()}
                onPress={doImport}
                style={[s.btn, { marginTop: 12 }]}
              />
              {importMsg ? (
                <TexteEquilibre style={[s.msg, !importMsg.ok && { color: T.danger }]}>
                  {importMsg.text}
                </TexteEquilibre>
              ) : null}
            </View>
          )}

          <Text style={s.label}>{tr('title')}</Text>
          <Field
            value={draft.title}
            onChangeText={(v) => patch({ title: v })}
            placeholder={tr('titlePlaceholder')}
            maxLength={120}
            style={s.field}
          />
          {errors.includes('title') ? (
            <TexteEquilibre style={s.err}>{tr('errTitle')}</TexteEquilibre>
          ) : null}

          <View style={s.line}>
            <Text style={s.inlineLabel}>{tr('servings')}</Text>
            <Stepper
              value={draft.servings}
              min={1}
              max={24}
              onChange={(v) => patch({ servings: v })}
              label={tr('servings')}
            />
          </View>
          <View style={s.line}>
            <Text style={s.inlineLabel}>{tr('time')}</Text>
            <Stepper
              value={draft.timeMin}
              min={5}
              max={480}
              step={5}
              onChange={(v) => patch({ timeMin: v })}
              label={tr('time')}
            />
          </View>

          <Text style={s.label}>{tr('ingredients')}</Text>
          {draft.ingredients.map((ing, i) => (
            <View key={i} style={s.ingBox}>
              <View style={s.rowCenter}>
                <Field
                  value={ing.name}
                  onChangeText={(v) => setIngredient(i, { name: v })}
                  placeholder={tr('ingName')}
                  maxLength={80}
                  style={[s.field, { flex: 1 }]}
                />
                <TouchableOpacity
                  onPress={() =>
                    patch({ ingredients: draft.ingredients.filter((_, j) => j !== i) })
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={s.remove}
                  accessibilityRole="button"
                  accessibilityLabel={tr('remove')}
                >
                  <Ionicons name="close-circle-outline" size={24} color={T.faint} />
                </TouchableOpacity>
              </View>
              <View style={[s.rowCenter, { marginTop: 8 }]}>
                <Field
                  value={ing.qty}
                  onChangeText={(v) => setIngredient(i, { qty: v })}
                  placeholder={tr('ingQty')}
                  keyboardType="decimal-pad"
                  style={[s.field, s.qty]}
                />
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  style={{ flex: 1, marginLeft: 8 }}
                >
                  {UNITS.map((u) => (
                    <View key={u} style={{ marginRight: 8 }}>
                      <Chip
                        small
                        label={unitLabel(u)}
                        on={ing.unit === u}
                        onPress={() => setIngredient(i, { unit: u })}
                      />
                    </View>
                  ))}
                </ScrollView>
              </View>
            </View>
          ))}
          {errors.includes('ingredients') ? (
            <TexteEquilibre style={s.err}>{tr('errIngredients')}</TexteEquilibre>
          ) : null}
          <GhostButton
            icon="add"
            label={tr('addIngredient')}
            onPress={() =>
              patch({ ingredients: [...draft.ingredients, { name: '', qty: '', unit: 'g' }] })
            }
          />

          <Text style={s.label}>{tr('steps')}</Text>
          {draft.steps.map((st, i) => (
            <View key={i} style={[s.rowCenter, { marginBottom: 8 }]}>
              <Field
                value={st}
                onChangeText={(v) => setStep(i, v)}
                placeholder={tr('stepPlaceholder')}
                multiline
                style={{ flex: 1, minHeight: 64, textAlignVertical: 'top' }}
              />
              <TouchableOpacity
                onPress={() => patch({ steps: draft.steps.filter((_, j) => j !== i) })}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={s.remove}
                accessibilityRole="button"
                accessibilityLabel={tr('remove')}
              >
                <Ionicons name="close-circle-outline" size={24} color={T.faint} />
              </TouchableOpacity>
            </View>
          ))}
          <GhostButton
            icon="add"
            label={tr('addStep')}
            onPress={() => patch({ steps: [...draft.steps, ''] })}
          />

          <Text style={s.label}>{tr('photo')}</Text>
          {photoUri ? (
            <ImageCache source={{ uri: photoUri }} style={s.photo} resizeMode="cover" />
          ) : null}
          <GhostButton
            icon="image-outline"
            label={tr(photoUri ? 'changePhoto' : 'addPhoto')}
            onPress={choosePhoto}
          />
          {photoUri ? (
            <GhostButton
              danger
              icon="trash-outline"
              label={tr('removePhoto')}
              onPress={() => patch({ photoTemp: null, photoFile: null, photoUrl: null })}
            />
          ) : null}
        </ScrollView>
        <View style={s.bar}>
          {saveError ? <TexteEquilibre style={s.err}>{saveError}</TexteEquilibre> : null}
          <PrimaryButton
            icon="checkmark"
            label={tr('save')}
            loading={saving}
            onPress={save}
            style={[s.btn, s.btnNoir]}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = creerStyles(() => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingVertical: 12,
  },
  title: {
    flex: 1,
    marginLeft: 12,

    fontSize: 21,
    fontWeight: '700',
    color: T.ink,
  },
  body: { paddingHorizontal: TAILLES.marge, paddingBottom: 32 },
  // Champs d'une ligne : même hauteur partout, texte centré verticalement.
  field: { height: TAILLES.champ, paddingVertical: 0 },
  btn: { height: TAILLES.bouton, minHeight: TAILLES.bouton, borderRadius: RAYON.bouton },
  btnNoir: { backgroundColor: MARCHE.accent },
  box: { backgroundColor: T.subtle, borderRadius: RAYON.carte, padding: 16 },
  label: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 20, marginBottom: 8 },
  inlineLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink },
  line: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  msg: { fontSize: 14, lineHeight: 20, color: T.brandDark, marginTop: 12, fontWeight: '600' },
  err: { fontSize: 14, color: T.danger, marginTop: 8, marginBottom: 8, fontWeight: '600' },
  ingBox: { marginBottom: 12 },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  remove: { marginLeft: 8 },
  qty: { width: 96 },
  photo: {
    width: '100%',
    height: 180,
    borderRadius: 16,
    backgroundColor: T.subtle,
    marginBottom: 8,
  },
  bar: {
    paddingHorizontal: TAILLES.marge,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: T.border,
    backgroundColor: T.bg,
  },
}));
