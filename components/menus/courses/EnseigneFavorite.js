// Enseigne favorite : feuille de choix (mode, commerçants Pearl Streets, enseignes du mode) partagée par
// Courses et Réglages, pastille de l'enseigne et hook qui suit la valeur enregistrée.
// Logique : lib/menus/enseigneFavorite.js.
import React, { memo, useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, useWindowDimensions } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { Sheet } from '../Sheets';
import { GhostButton } from '../ui';
import { MODES, enseignesFor } from '../../../lib/menus/enseignes';
import {
  PEARL_ID,
  loadFavorite,
  saveFavorite,
  onFavoriteChange,
  normalizeFavorite,
} from '../../../lib/menus/enseigneFavorite';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Favorite enregistrée (null tant que rien n'est lu ou choisi) et fonction pour la changer. */
export function useEnseigneFavorite() {
  const [fav, setFav] = useState(null);
  useEffect(() => {
    let vivant = true;
    loadFavorite()
      .then((v) => vivant && setFav(v))
      .catch(() => {});
    const off = onFavoriteChange((v) => vivant && setFav(v));
    return () => {
      vivant = false;
      off();
    };
  }, []);
  const choose = useCallback(async (id, mode) => {
    try {
      const v = await saveFavorite({ id, mode });
      if (v) setFav(v);
      return v;
    } catch {
      return null;
    }
  }, []);
  return [fav, choose];
}

/** Initiale et couleur de l'enseigne (Pearl : couleur de la marque). */
export function pastilleDe(enseigne) {
  if (enseigne) return { color: enseigne.color, initial: enseigne.name.replace(/^E\./, '').charAt(0) };
  return { color: T.brand, initial: 'P' };
}

export const PastilleEnseigne = memo(function PastilleEnseigne({ color, initial, size = 28 }) {
  return (
    <View
      style={[
        s.logo,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
      ]}
    >
      <Text style={[s.logoTxt, { fontSize: Math.round(size * 0.42) }]}>{initial}</Text>
    </View>
  );
});

/** Feuille « Enseigne favorite » : toucher une ligne l'enregistre et ferme la feuille. */
export const EnseigneFavoriteSheet = memo(function EnseigneFavoriteSheet({ value, onPick, onClose, t }) {
  const { height } = useWindowDimensions();
  const v = normalizeFavorite(value);
  const [mode, setMode] = useState(v ? v.mode : 'livraison');
  const currentId = v && v.id ? v.id : PEARL_ID;
  const sameMode = v && v.mode === mode;
  const list = enseignesFor(mode);
  const Ligne = ({ id, color, initial, name, text }) => {
    const on = sameMode && currentId === id;
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onPick(id, mode)}
        style={[s.ligne, on && s.ligneOn]}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${name}, ${text}`}
      >
        <PastilleEnseigne color={color} initial={initial} size={40} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.nom} numberOfLines={1}>
            {name}
          </Text>
          <Text style={s.meta} numberOfLines={2}>
            {text}
          </Text>
        </View>
        <View style={[s.radio, on && s.radioOn]}>
          {on ? <Ionicons name="checkmark" size={13} color={MARCHE.blanc} /> : null}
        </View>
      </TouchableOpacity>
    );
  };
  return (
    <Sheet onClose={onClose} label={t('common.close')}>
      <TexteEquilibre style={s.titre}>{t('enseigneFav.sheetTitle')}</TexteEquilibre>
      <TexteEquilibre style={s.sous}>{t('enseigneFav.sheetSub')}</TexteEquilibre>
      <View style={s.seg}>
        {MODES.map((x) => (
          <TouchableOpacity
            key={x}
            onPress={() => setMode(x)}
            style={[s.segBtn, mode === x && s.segOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === x }}
          >
            <Text style={[s.segTxt, mode === x && { color: MARCHE.surAccent }]} numberOfLines={1}>
              {t(`express.mode_${x}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView style={{ maxHeight: height * 0.5 }} showsVerticalScrollIndicator={false}>
        {Ligne({
          id: PEARL_ID,
          color: T.brand,
          initial: 'P',
          name: t('express.pearlName'),
          text: t(mode === 'livraison' ? 'express.pearlText' : `express.pearlText_${mode}`),
        })}
        {list.map((e) => (
          <React.Fragment key={e.id}>
            {Ligne({
              id: e.id,
              color: e.color,
              initial: e.name.replace(/^E\./, '').charAt(0),
              name: e.name,
              text: t(mode === 'magasin' ? 'express.storeShop' : 'express.storeSite'),
            })}
          </React.Fragment>
        ))}
      </ScrollView>
      <GhostButton label={t('common.close')} onPress={onClose} />
    </Sheet>
  );
});

const s = creerStyles(() => ({
  titre: { fontSize: 20, fontWeight: '700', color: T.ink },
  sous: { fontSize: 14, color: T.muted, marginTop: 4, marginBottom: 12, lineHeight: 20 },
  seg: {
    flexDirection: 'row',
    height: 44,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.segment,
    padding: 4,
    marginBottom: 12,
  },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.segmentInterieur,
  },
  segOn: { backgroundColor: MARCHE.noir },
  segTxt: { ...TYPO.boutonPetit, color: T.muted },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: T.border,
    marginBottom: 12,
    backgroundColor: T.card,
  },
  ligneOn: { borderColor: MARCHE.terra, borderWidth: 2, padding: 15 },
  nom: { fontSize: 15, fontWeight: '600', color: T.ink },
  meta: { fontSize: 12, color: T.muted, marginTop: 2 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: T.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  radioOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  logo: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.border,
  },
  logoTxt: { color: '#fff', fontWeight: '800' },
}));
