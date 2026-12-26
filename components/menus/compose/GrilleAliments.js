// Aliments par rayon, en grille à toucher (goûts et « chez vous ») : recherche, rayons, puis une FlatList (un seul
// rayon à la fois). Chaque case ne se redessine que si SON état change.
import React, { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { ETATS, MARCHE, ESPACE, RAYON, TAILLES } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { useRangeeSens } from '../muscu/kit';
import { Chip, Field } from '../ui';
import { IngredientThumb } from '../RecipeVisual';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { ALIMENTS_FREQUENTS } from '../../../lib/menus/dejaChezVous';
import { alimentsDe, rayonsDe } from './logique';

const MES_CHOIX = 'choix';
const IMAGE = 84;

/** Allure de chaque état : couleur ET icône différentes (lisible sans distinguer les couleurs). Lue au rendu. */
export const alluresEtats = () => ({
  adore: { icone: 'heart', fond: MARCHE.accent, encre: MARCHE.surAccent, case: MARCHE.terraSoft },
  evite: { icone: 'remove', fond: ETATS.alerte.texte, encre: ETATS.alerte.fond, case: ETATS.alerte.fond },
  jamais: { icone: 'close', fond: ETATS.erreur.texte, encre: ETATS.erreur.fond, case: ETATS.erreur.fond },
  allergie: { icone: 'lock-closed', fond: MARCHE.muted, encre: MARCHE.card, case: MARCHE.subtle },
  semaine: { icone: 'checkmark', fond: MARCHE.accent, encre: MARCHE.surAccent, case: MARCHE.terraSoft },
  toujours: { icone: 'infinite', fond: MARCHE.accent, encre: MARCHE.surAccent, case: MARCHE.terraSoft },
});

const CaseAliment = memo(function CaseAliment({ cle, nom, emoji, etat, mot, role, onToucher }) {
  const a = etat ? alluresEtats()[etat] : null;
  const fige = etat === 'allergie';
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => onToucher(cle)}
      disabled={fige}
      accessibilityRole={role}
      accessibilityLabel={`${nom}, ${mot}`}
      accessibilityState={
        role === 'checkbox' ? { checked: !!etat, disabled: fige } : { selected: !!etat, disabled: fige }
      }
      style={[s.case, a && { backgroundColor: a.case, borderColor: a.fond }]}
    >
      {/* Émoji derrière : seul visible si l'aliment n'a pas de photo. */}
      <View style={[s.image, fige && s.pale]}>
        <Text style={s.emoji} allowFontScaling={false}>{emoji}</Text>
        <IngredientThumb ingKey={cle} size={IMAGE} style={s.photo} />
      </View>
      <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={1.15}>{nom}</Text>
      {a ? (
        <View style={[s.badge, { backgroundColor: a.fond }]}>
          <Ionicons name={a.icone} size={14} color={a.encre} />
        </View>
      ) : null}
    </TouchableOpacity>
  );
});

/**
 * etats : { clé: état } ; mots : { état: libellé, neutre } (accessibilité) ; onToucher(clé) ; garder(clé, fiche) :
 * aliments proposés ; role : 'button' (goûts) ou 'checkbox' (chez vous) ; tete : contenu au-dessus de la recherche ;
 * compte : phrase courte au-dessus de la grille.
 */
export default function GrilleAliments({ etats, mots, onToucher, garder, role = 'button', tete, compte }) {
  const t = useT();
  const rangee = useRangeeSens();
  const { ingredients, texts, lang } = useMenus();
  const { width, fontScale } = useWindowDimensions();
  const colonnes = width >= 600 ? 5 : width < 340 || fontScale > 1.4 ? 2 : 3;
  const rayons = useMemo(() => rayonsDe(ingredients, garder), [ingredients, garder]);
  const [choisi, setChoisi] = useState(null);
  const [q, setQ] = useState('');
  // « Mes choix » : liste figée à l'ouverture, un aliment remis en neutre ne disparaît pas sous le doigt.
  const [miens, setMiens] = useState([]);
  const cles = Object.keys(etats).filter((k) => etats[k] && etats[k] !== 'allergie' && ingredients && ingredients[k]);
  const rayon = choisi || rayons[0] || null;
  const nomDe = useCallback((k) => (texts && texts.ingredientName ? texts.ingredientName(k) : k), [texts]);
  const liste = useMemo(() => {
    const base = { nomDe, frequents: ALIMENTS_FREQUENTS, langue: lang };
    if (!q.trim() && rayon === MES_CHOIX)
      return miens
        .filter((k) => ingredients[k])
        .map((cle) => ({ cle, nom: nomDe(cle), emoji: ingredients[cle].emoji || '' }));
    return alimentsDe(ingredients, { ...base, rayon, q, garder });
  }, [ingredients, rayon, q, garder, nomDe, lang, miens]);
  // Dernière ligne complétée par des places vides : les cases gardent toutes la même largeur.
  const donnees = useMemo(() => {
    const trous = (colonnes - (liste.length % colonnes)) % colonnes;
    return [...liste, ...Array.from({ length: trous }, (_, i) => ({ cle: `trou-${i}`, trou: true }))];
  }, [liste, colonnes]);

  const choisir = (r) => {
    if (r === MES_CHOIX) setMiens(cles);
    setQ('');
    setChoisi(r);
  };
  const rendre = ({ item }) =>
    item.trou ? (
      <View style={s.trou} />
    ) : (
      <CaseAliment
        cle={item.cle}
        nom={item.nom}
        emoji={item.emoji}
        etat={etats[item.cle] || null}
        mot={mots[etats[item.cle]] || mots.neutre}
        role={role}
        onToucher={onToucher}
      />
    );
  return (
    <FlatList
      key={`c${colonnes}`}
      data={donnees}
      extraData={etats}
      numColumns={colonnes}
      keyExtractor={(x) => x.cle}
      renderItem={rendre}
      columnWrapperStyle={[s.rang, rangee]}
      contentContainerStyle={s.contenu}
      initialNumToRender={18}
      maxToRenderPerBatch={18}
      windowSize={7}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View>
          {tete}
          <Field
            value={q}
            onChangeText={setQ}
            placeholder={t('composer.chercher')}
            accessibilityLabel={t('composer.chercher')}
            returnKeyType="search"
            autoCorrect={false}
            style={s.recherche}
          />
          {q.trim() ? null : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={s.rayons}
              contentContainerStyle={[s.rayonsIn, rangee]}
            >
              {cles.length || rayon === MES_CHOIX ? (
                <Chip label={t('composer.mesChoix')} on={rayon === MES_CHOIX} onPress={() => choisir(MES_CHOIX)} />
              ) : null}
              {rayons.map((r) => (
                <Chip key={r} label={t(`aisles.${r}`)} on={rayon === r} onPress={() => choisir(r)} />
              ))}
            </ScrollView>
          )}
          <Text style={s.compte} accessibilityLiveRegion="polite" numberOfLines={2}>{compte}</Text>
        </View>
      }
      ListEmptyComponent={<TexteEquilibre style={s.vide}>{t('chezVous.aucun')}</TexteEquilibre>}
    />
  );
}

const s = creerStyles(() => ({
  contenu: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.s, paddingBottom: ESPACE.xl },
  recherche: { marginTop: ESPACE.l },
  rayons: { marginTop: ESPACE.m, marginHorizontal: -TAILLES.marge },
  rayonsIn: { flexDirection: 'row', paddingHorizontal: TAILLES.marge, flexGrow: 1 },
  compte: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: MARCHE.ink,
    marginTop: ESPACE.s,
    marginBottom: ESPACE.m,
    fontVariant: ['tabular-nums'],
  },
  rang: { flexDirection: 'row', columnGap: ESPACE.s, marginBottom: ESPACE.s },
  case: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingBottom: ESPACE.s,
    borderRadius: RAYON.carte,
    borderWidth: 1.5,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.card,
  },
  trou: { flex: 1 },
  image: {
    width: '100%',
    height: IMAGE,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderTopLeftRadius: RAYON.carte - 2,
    borderTopRightRadius: RAYON.carte - 2,
  },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', borderRadius: 0 },
  emoji: { fontSize: 40, lineHeight: 50 },
  pale: { opacity: 0.45 },
  nom: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: MARCHE.ink, textAlign: 'center', marginTop: 6, paddingHorizontal: 6 },
  badge: {
    position: 'absolute',
    top: 6,
    end: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vide: { fontSize: 15, lineHeight: 21, color: MARCHE.muted, textAlign: 'center', marginTop: ESPACE.xl },
}));
