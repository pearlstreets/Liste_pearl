// Coachs de l'accueil Muscu (demande du 21/12, « comme l'app Basic-Fit ») : les vrais coachs sportifs inscrits
// sur Pearl Streets (sous-catégorie sports_coaching des Expériences), en cartes qui défilent. Ceux de la ville ou
// du département de l'utilisateur d'abord. Une carte ouvre la page du coach sur pearlstreets.com, où l'on réserve.
// Aucun coach reçu (hors ligne, serveur muet) : la rubrique ne s'affiche pas.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, Linking } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, TAILLES, RAYON as RAYONS } from '../../ui/marche';
import { useCurrency } from '../../commun/devise';
import { creerStyles } from '../../ui/apparence';
import { MAX_FONT } from './kit';
import SectionAccueil from './SectionAccueil';
import { useKnownPlace } from '../usePearl';
import { CATEGORIE, SOUS_CATEGORIE, urlCoach, villeDe, proximite } from '../../../lib/menus/coachs';

const MAX_CARTES = 12;

let memoire = null; // coachs déjà lus pendant la session : l'accueil s'affiche tout de suite au retour
let lecture = null;

function lireCoachs() {
  if (memoire) return Promise.resolve(memoire);
  if (!lecture) {
    const { getShopsByCategory } = require('../../../services/products');
    lecture = getShopsByCategory(CATEGORIE, {
      subcategory: SOUS_CATEGORIE,
      parBoutique: 3,
      pages: 5,
    })
      .then((shops) => {
        const liste = (Array.isArray(shops) ? shops : [])
          .map((sh) => ({
            ...sh,
            // Serveur ancien (filtre ignoré) : seules les annonces de coaching comptent.
            products: (sh.products || []).filter(
              (p) => !p.subcategorySlug || p.subcategorySlug === SOUS_CATEGORIE
            ),
          }))
          .filter((sh) => sh.products.length > 0);
        if (liste.length) memoire = liste;
        return liste;
      })
      .catch(() => [])
      .finally(() => {
        lecture = null;
      });
  }
  return lecture;
}

function CoachsPearl({ t }) {
  const lieu = useKnownPlace();
  const { fmtPrice } = useCurrency() || {};
  const [coachs, setCoachs] = useState(memoire);

  useEffect(() => {
    let vivant = true;
    lireCoachs().then((l) => vivant && setCoachs(l));
    return () => {
      vivant = false;
    };
  }, []);

  const tries = useMemo(() => {
    if (!coachs || !coachs.length) return [];
    return coachs
      .map((c, i) => ({ c, i, p: proximite(c.address, lieu) }))
      .sort((x, y) => y.p - x.p || x.i - y.i)
      .slice(0, MAX_CARTES)
      .map((x) => x.c);
  }, [coachs, lieu]);

  if (!tries.length) return null;
  const prix = (n) =>
    typeof fmtPrice === 'function' ? fmtPrice(Number(n)) : `${Number(n).toFixed(2)} €`;

  return (
    <SectionAccueil titre={t('muscu.coachs_titre')} titreNoir>
      <Text style={s.sous} maxFontSizeMultiplier={MAX_FONT}>
        {t('muscu.coachs_sous')}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.rangee}
        style={s.defile}
      >
        {tries.map((c) => {
          const ville = villeDe(c.address);
          const prixMin = c.products.map((p) => Number(p.price) || 0).filter((n) => n > 0);
          const des = prixMin.length ? Math.min(...prixMin) : 0;
          const photo = c.cover || (c.products.find((p) => p.image) || {}).image || '';
          return (
            <TouchableOpacity
              key={String(c.id)}
              style={s.carte}
              activeOpacity={0.85}
              onPress={() => Linking.openURL(urlCoach(c.name, c.refCode)).catch(() => {})}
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
                  <Ionicons name="barbell-outline" size={32} color={MARCHE.muted} />
                </View>
              )}
              <View style={s.corps}>
                <Text style={s.nom} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
                  {c.name}
                </Text>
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
    </SectionAccueil>
  );
}

export default memo(CoachsPearl);

const LARGEUR = 168;
const MARGE = (TAILLES && TAILLES.marge) || 20;

const s = creerStyles(() => ({
  sous: { fontSize: 14, lineHeight: 20, color: MARCHE.muted, marginBottom: ESPACE.s },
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
