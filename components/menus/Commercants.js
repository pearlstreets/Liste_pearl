// Étape « Vos commerçants près de chez vous » du questionnaire : code postal (adresse enregistrée ou saisie),
// boutiques alimentaires Pearl Streets proches avec leur logo et leurs modes réels (retrait, livraison).
// Lecture seule : un appui ouvre la fiche existante de la boutique. Aucune connexion à un compte tiers.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import ImageCache from '../ui/ImageCache';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '../ui/IoniconsSens';
import { T, TAILLES as TAILLES_THEME, RAYON, TYPO } from './theme';
import { Field } from './ui';
import useT from './useT';
import { usePearlShops, useKnownPlace, openShopFromMenus } from './usePearl';
import { nearbyShops } from '../../lib/menus/pearl';
import { modesBoutique, codePostalPropre } from '../../lib/menus/accueil';
import { getShopDetails } from '../../services/shops';
import { MARCHE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';

const TAILLES = TAILLES_THEME || {};
const MAX = 6;
const MODES = {
  both: 'accueil.modeBoth',
  pickup: 'accueil.modePickup',
  delivery: 'accueil.modeDelivery',
};

export default function Commercants() {
  const t = useT();
  const navigation = useNavigation();
  const known = useKnownPlace(true);
  const shops = usePearlShops('product_purchase', true);
  const [saisi, setSaisi] = useState('');
  const [edit, setEdit] = useState(false);
  const [brouillon, setBrouillon] = useState('');
  const place = useMemo(() => (saisi ? { postalCode: saisi } : known), [saisi, known]);
  const label = saisi || (known && (known.postalCode || known.city)) || '';
  const liste = useMemo(() => (place ? nearbyShops(shops, place, MAX) : []), [shops, place]);

  // Logo et modes réels de chaque boutique listée (fiche /details, lue une fois par boutique).
  const [infos, setInfos] = useState({});
  const ids = liste.map((x) => String(x.id)).join(',');
  useEffect(() => {
    let alive = true;
    liste.forEach((sh) => {
      const id = String(sh.id);
      if (infos[id]) return;
      getShopDetails(sh.id).then(
        (res) => alive && setInfos((cur) => ({ ...cur, [id]: modesBoutique(res) })),
        () => {}
      );
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  const valider = () => {
    const c = codePostalPropre(brouillon);
    if (c) setSaisi(c);
    setEdit(false);
  };

  return (
    <View>
      {edit ? (
        <View style={s.editRow}>
          <Field
            value={brouillon}
            onChangeText={setBrouillon}
            placeholder={t('accueil.postalPlaceholder')}
            keyboardType="number-pad"
            autoFocus
            maxLength={10}
            onSubmitEditing={valider}
            style={{ flex: 1 }}
          />
          <TouchableOpacity
            onPress={valider}
            style={s.ok}
            accessibilityRole="button"
            activeOpacity={0.85}
          >
            <Text style={s.okTxt} numberOfLines={1}>{t('accueil.postalOk')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={() => {
            setBrouillon(saisi || (known && known.postalCode) || '');
            setEdit(true);
          }}
          style={s.chip}
          accessibilityRole="button"
          accessibilityLabel={t('accueil.postalChange')}
        >
          <Ionicons name="location-outline" size={16} color={T.ink} />
          <Text style={s.chipTxt} numberOfLines={1}>{label || t('accueil.postalAsk')}</Text>
          <Ionicons name="create-outline" size={16} color={T.muted} />
        </TouchableOpacity>
      )}

      {!place ? null : shops === null ? (
        <ActivityIndicator color={T.brand} style={{ marginTop: 20 }} />
      ) : liste.length === 0 ? (
        <TexteEquilibre style={s.none}>{t('accueil.shopsNone')}</TexteEquilibre>
      ) : (
        <View style={s.list}>
          {liste.map((sh, i) => {
            const info = infos[String(sh.id)] || {};
            const logo = info.logo || sh.cover || '';
            return (
              <TouchableOpacity
                key={String(sh.id)}
                onPress={() => openShopFromMenus(navigation, sh)}
                style={[s.row, i > 0 && s.rowSep]}
                accessibilityRole="button"
                activeOpacity={0.8}
              >
                {logo ? (
                  <ImageCache source={{ uri: logo }} style={s.logo} resizeMode="cover" />
                ) : (
                  <View style={[s.logo, s.logoVide]}>
                    <Ionicons name="storefront-outline" size={20} color={T.brandDark} />
                  </View>
                )}
                <View style={{ flex: 1, marginHorizontal: 12 }}>
                  <Text style={s.name} numberOfLines={1}>
                    {sh.name}
                  </Text>
                  {info.mode ? <Text style={s.mode}>{t(MODES[info.mode])}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={T.muted} />
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const s = creerStyles(() => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.borderInput,
    borderRadius: RAYON.puce,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipTxt: { ...TYPO.boutonPetit, color: T.ink, flexShrink: 1 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ok: {
    backgroundColor: T.noir,
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  okTxt: { color: MARCHE.surAccent, ...TYPO.boutonPetit },
  none: { fontSize: 15, color: T.muted, marginTop: 16, lineHeight: 21 },
  list: {
    marginTop: 16,
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: TAILLES.rayonCarte,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  rowSep: { borderTopWidth: 1, borderTopColor: T.border },
  logo: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.subtle },
  logoVide: { alignItems: 'center', justifyContent: 'center', backgroundColor: T.brandSoft },
  name: { fontSize: 15, fontWeight: '600', color: T.ink },
  mode: { fontSize: 13, color: T.muted, marginTop: 2 },
}));
