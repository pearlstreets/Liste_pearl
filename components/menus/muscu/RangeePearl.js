// Cartes de boutiques Pearl Streets de l'accueil Muscu (coachs, salles et studios) : photo, nom, ville, « dès »,
// Réserver. Une carte ouvre la page de la boutique sur pearlstreets.com, où l'on réserve.
import React, { memo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, Linking } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, TAILLES, RAYON as RAYONS } from '../../ui/marche';
import { useCurrency } from '../../commun/devise';
import { creerStyles } from '../../ui/apparence';
import { MAX_FONT } from './kit';
import { urlCoach, villeDe } from '../../../lib/menus/coachs';

/** `genre(boutique)` : ligne facultative sous le nom (Yoga, Pilates). */
function RangeePearl({ t, boutiques, icone = 'barbell-outline', genre }) {
  const { fmtPrice } = useCurrency() || {};
  const prix = (n) =>
    typeof fmtPrice === 'function' ? fmtPrice(Number(n)) : `${Number(n).toFixed(2)} €`;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.rangee}
      style={s.defile}
    >
      {boutiques.map((c) => {
        const ville = villeDe(c.address);
        const prixMin = c.products.map((p) => Number(p.price) || 0).filter((n) => n > 0);
        const des = prixMin.length ? Math.min(...prixMin) : 0;
        const photo = c.cover || (c.products.find((p) => p.image) || {}).image || '';
        return (
          <TouchableOpacity
            key={String(c.id)}
            style={s.carte}
            activeOpacity={0.85}
            onPress={() =>
              Linking.openURL(urlCoach(c.name, c.refCode, c.categorie)).catch(() => {})
            }
            accessibilityRole="link"
            accessibilityLabel={[
              c.name,
              ville,
              des ? t('muscu.coachs_des', { prix: prix(des) }) : '',
            ]
              .filter(Boolean)
              .join(', ')}
            accessibilityHint={t('muscu.coachs_reserver')}
          >
            {photo ? (
              <Image source={{ uri: photo }} style={s.photo} resizeMode="cover" />
            ) : (
              <View style={[s.photo, s.photoVide]}>
                <Ionicons name={icone} size={32} color={MARCHE.muted} />
              </View>
            )}
            <View style={s.corps}>
              <Text style={s.nom} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {c.name}
              </Text>
              {genre && genre(c) ? (
                <Text style={s.meta} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {genre(c)}
                </Text>
              ) : null}
              {ville ? (
                <Text style={s.meta} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {ville}
                </Text>
              ) : null}
              {des ? (
                <Text style={s.prix} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {t('muscu.coachs_des', { prix: prix(des) })}
                </Text>
              ) : null}
              <Text style={s.lien} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                {t('muscu.coachs_reserver')}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export default memo(RangeePearl);

const LARGEUR = 168;
const MARGE = (TAILLES && TAILLES.marge) || 20;

const s = creerStyles(() => ({
  defile: { marginHorizontal: -MARGE },
  rangee: { paddingHorizontal: MARGE, gap: ESPACE.m },
  carte: {
    width: LARGEUR,
    backgroundColor: MARCHE.card,
    borderRadius: RAYONS.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    overflow: 'hidden',
  },
  photo: { width: LARGEUR, height: 120, backgroundColor: MARCHE.border },
  photoVide: { alignItems: 'center', justifyContent: 'center' },
  corps: { padding: ESPACE.m },
  nom: { fontSize: 15, fontWeight: '700', color: MARCHE.ink },
  meta: { fontSize: 13, color: MARCHE.muted, marginTop: 2 },
  prix: { fontSize: 13, fontWeight: '600', color: MARCHE.ink, marginTop: 4 },
  lien: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCHE.ink,
    marginTop: ESPACE.s,
    textDecorationLine: 'underline',
  },
}));
