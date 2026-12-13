// Feuilles du bas des courses : changer de produit, basiques que l'on a peut-être déjà, économie réalisée,
// réglages des courses (liste cible, basiques du placard, tri) et détail des notes d'estimation.
import React, { memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T, SERIF, TAILLES } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { Sheet } from '../Sheets';
import { GhostButton, Chip } from '../ui';
import { IngredientThumb } from '../RecipeVisual';
import { PhotoProduit, PetitBouton } from './ProduitLigne';
import { offerId, productFormat } from '../../../lib/menus/pearl';
import { formatEur } from '../../../lib/menus';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Bouton plein noir (règle : boutons pleins noirs ou blancs). */
export const BoutonNoir = memo(function BoutonNoir({ label, onPress, icon, disabled, style }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[s.noir, disabled && { opacity: 0.55 }, style]}
    >
      {icon ? (
        <Ionicons name={icon} size={18} color={MARCHE.blanc} style={{ marginRight: 8 }} />
      ) : null}
      <Text style={s.noirTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {label}
      </Text>
    </TouchableOpacity>
  );
});

/** Autres offres pour un ingrédient : toucher une offre la choisit. */
export const OffresSheet = memo(function OffresSheet({
  name,
  sorted,
  currentId,
  lang,
  t,
  onPick,
  onClose,
}) {
  const { height } = useWindowDimensions();
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.titre}>{t('courses.offersTitle')}</TexteEquilibre>
      <TexteEquilibre style={s.sous}>{t('courses.offersSub', { name })}</TexteEquilibre>
      <ScrollView style={{ maxHeight: height * 0.55 }} showsVerticalScrollIndicator={false}>
        {(sorted || []).map((o) => {
          const id = offerId(o);
          const on = id === currentId;
          const p = o.product || {};
          const fmt = productFormat(p.name);
          return (
            <TouchableOpacity
              key={id}
              activeOpacity={0.8}
              onPress={() => onPick(id)}
              style={[s.offre, on && s.offreOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${p.name}, ${o.shop.name}, ${formatEur(o.price, lang)}`}
            >
              <PhotoProduit uri={p.image} size={48} />
              <View style={{ flex: 1, marginHorizontal: 12 }}>
                <Text style={s.nom} numberOfLines={2}>
                  {p.name}
                </Text>
                <Text style={s.meta} numberOfLines={1}>
                  {fmt ? `${o.shop.name} · ${fmt.label}` : o.shop.name}
                </Text>
              </View>
              <Text style={s.prix}>{formatEur(o.price, lang)}</Text>
              <View style={[s.radio, on && s.radioOn]}>
                {on ? <Ionicons name="checkmark" size={13} color={MARCHE.blanc} /> : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <GhostButton label={t('common.close')} onPress={onClose} />
    </Sheet>
  );
});

/**
 * « Vous avez peut-être déjà… » : basiques des courses, « Retirer » par ligne (touché à nouveau :
 * « Remettre »), « Tout retirer », « Confirmer ».
 */
export const BasiquesSheet = memo(function BasiquesSheet({
  lines,
  nameOf,
  retires,
  onToggle,
  onAll,
  onConfirm,
  onClose,
  t,
}) {
  const { height } = useWindowDimensions();
  const tous = lines.length > 0 && lines.every((l) => retires.has(l.key));
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.titre}>{t('courses.basicsTitle')}</TexteEquilibre>
      <TexteEquilibre style={s.sous}>{t('courses.basicsSub')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: height * 0.45 }} showsVerticalScrollIndicator={false}>
        {lines.map((l) => {
          const off = retires.has(l.key);
          return (
            <View key={l.key} style={s.basique}>
              <IngredientThumb
                ingKey={String(l.key).split('|')[0]}
                size={34}
                style={{ marginRight: 12 }}
              />
              <Text style={[s.nom, { flex: 1 }, off && s.barre]} numberOfLines={1}>
                {nameOf(l.key)}
              </Text>
              <PetitBouton
                label={off ? t('courses.undo') : t('courses.remove')}
                icon={off ? 'arrow-undo' : 'close'}
                onPress={() => onToggle(l.key)}
              />
            </View>
          );
        })}
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onAll}
          disabled={tous}
          accessibilityRole="button"
          style={[s.blanc, tous && { opacity: 0.55 }]}
        >
          <Text style={s.blancTxt} numberOfLines={1}>{t('courses.removeAll')}</Text>
        </TouchableOpacity>
        <View style={{ height: 12 }} />
        <BoutonNoir icon="checkmark" label={t('courses.confirm')} onPress={onConfirm} />
      </View>
    </Sheet>
  );
});

/**
 * Réglages des courses : liste Pearl qui reçoit les courses, basiques du placard affichés ou non, tri des
 * produits (vue Par recette). Chaque choix s'applique tout de suite, la feuille reste ouverte.
 */
export const ReglagesCoursesSheet = memo(function ReglagesCoursesSheet({
  t,
  lists,
  listId,
  onPickList,
  pantryOn,
  onTogglePantry,
  tri,
  triOptions,
  onTri,
  onClose,
}) {
  const { height } = useWindowDimensions();
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.titre}>{t('courses.reglages', 'Réglages')}</TexteEquilibre>
      <ScrollView style={{ maxHeight: height * 0.6 }} showsVerticalScrollIndicator={false}>
        <Text style={s.rubrique}>{t('shop.targetList')}</Text>
        <View style={s.puces}>
          {(Array.isArray(lists) ? lists : []).map((l) => (
            <Chip
              key={l.id}
              icon="list"
              label={l.name || t('shop.defaultList')}
              on={l.id === listId}
              onPress={() => onPickList(l.id)}
            />
          ))}
        </View>
        <View style={[s.puces, { marginTop: 4 }]}>
          <Chip
            small
            icon={pantryOn ? 'checkmark' : 'add'}
            label={t('shop.showBasics')}
            on={pantryOn}
            onPress={onTogglePantry}
          />
        </View>
        {Array.isArray(triOptions) && triOptions.length ? (
          <>
            <Text style={s.rubrique}>{t('courses.sortTitle')}</Text>
            <View style={s.puces}>
              {triOptions.map((o) => (
                <Chip key={o.value} label={o.label} on={o.value === tri} onPress={() => onTri(o.value)} />
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      <View style={{ marginTop: 12 }}>
        <BoutonNoir icon="checkmark" label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** Détail des notes des courses (estimation, articles sans prix, recettes retirées, mode d'emploi). */
export const NotesCoursesSheet = memo(function NotesCoursesSheet({ notes, t, onClose }) {
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      {(Array.isArray(notes) ? notes : []).filter(Boolean).map((n, i) => (
        <View key={String(i)} style={s.noteLigne}>
          <Ionicons name="information-circle-outline" size={18} color={T.muted} style={{ marginRight: 8, marginTop: 1 }} />
          <TexteEquilibre style={s.noteTxt}>{n}</TexteEquilibre>
        </View>
      ))}
      <View style={{ marginTop: 12 }}>
        <BoutonNoir label={t('common.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
});

/** « Vous économisez X € » après la préparation, seulement quand un prix barré existe. */
export const EconomieSheet = memo(function EconomieSheet({ amount, lang, t, onClose }) {
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <View style={s.pastille}>
          <Ionicons name="pricetag" size={30} color={MARCHE.blanc} />
        </View>
        <TexteEquilibre style={[s.titre, { textAlign: 'center', marginTop: 12 }]}>
          {t('courses.savedTitle', { amount: formatEur(amount, lang) })}
        </TexteEquilibre>
        <TexteEquilibre style={[s.sous, { textAlign: 'center' }]}>{t('courses.savedText')}</TexteEquilibre>
      </View>
      <BoutonNoir label={t('courses.savedCta')} onPress={onClose} style={{ marginTop: 8 }} />
    </Sheet>
  );
});

const s = creerStyles(() => ({
  titre: { fontSize: 20, fontWeight: '700', color: T.ink },
  rubrique: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 16, marginBottom: 12 },
  puces: { flexDirection: 'row', flexWrap: 'wrap' },
  noteLigne: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 8 },
  noteTxt: { flex: 1, fontSize: 14, color: T.ink, lineHeight: 20 },
  sous: { fontSize: 14, color: T.muted, marginTop: 4, marginBottom: 12, lineHeight: 20 },
  offre: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    marginBottom: 12,
    backgroundColor: T.card,
  },
  offreOn: { borderColor: MARCHE.terra, borderWidth: 2, padding: 15 },
  nom: { fontSize: 15, fontWeight: '600', color: T.ink },
  meta: { fontSize: 12, color: T.muted, marginTop: 2 },
  prix: { fontSize: 15, fontWeight: '700', color: T.ink, marginRight: 12 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: T.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  basique: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  barre: { color: T.faint, textDecorationLine: 'line-through' },
  noir: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.noir,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  noirTxt: { color: MARCHE.blanc, ...TYPO.bouton, flexShrink: 1 },
  blanc: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.second,
    borderWidth: 1,
    borderColor: T.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blancTxt: { color: T.ink, ...TYPO.bouton },
  pastille: {
    width: 72,
    height: 72,
    flexShrink: 0,
    borderRadius: 36,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
