// « Plats que je ne veux plus » : recettes refusées définitivement (« Ne plus proposer »), la plus récente
// d'abord, chacune avec « Remettre ». Lu dans les goûts du contexte (mis à jour tout de suite à chaque geste).
// `onRemis(id, avant)` : l'écran parent propose « Annuler » (avant = refus d'avant, à remettre tel quel).
import React, { memo, useMemo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useMenus } from '../MenusContext';
import useT from '../useT';
import { T } from '../theme';
import { MARCHE, RAYON } from '../../ui/marche';
import { Empty } from '../ui';
import { creerStyles } from '../../ui/apparence';
import { refusDefinitifs } from '../../../lib/menus/goutsModele';
import { effacerRefus } from './api';

/** Titre affiché d'une recette écartée (recette disparue : libellé de repli, jamais d'exception). */
export function titreEcarte(id, { recipeById, texts } = {}) {
  try {
    const r = recipeById && typeof recipeById.get === 'function' ? recipeById.get(id) : null;
    if (r && r.custom && r.title) return String(r.title);
    if (r && texts && typeof texts.recipeTitle === 'function') {
      const t = texts.recipeTitle(id);
      if (t) return String(t);
    }
  } catch {
    /* recette illisible */
  }
  return null;
}

function PlatsEcartes({ onRemis }) {
  const t = useT();
  const { gouts, recipeById, texts } = useMenus();
  const liste = useMemo(() => {
    try {
      return refusDefinitifs(gouts);
    } catch {
      return [];
    }
  }, [gouts]);
  if (!liste.length)
    return (
      <View style={s.vide}>
        <Empty
          icon="checkmark-circle-outline"
          title={t('gouts.ecartes.videTitre', 'Aucun plat écarté')}
          text={t(
            'gouts.ecartes.videTexte',
            'Les plats pour lesquels vous touchez « Ne plus proposer » apparaissent ici.'
          )}
        />
      </View>
    );
  const remettre = (id) => {
    const avant = gouts && gouts.refus ? gouts.refus[id] || null : null;
    effacerRefus(id)
      .then(() => {
        if (onRemis) onRemis(id, avant);
      })
      .catch(() => {});
  };
  return (
    <View>
      <Text style={s.intro}>
        {t('gouts.ecartes.intro', 'Ces plats ne vous sont plus proposés. « Remettre » les rend possibles à nouveau.')}
      </Text>
      {liste.map((x, i) => {
        const titre = titreEcarte(x.id, { recipeById, texts }) || t('gouts.ecartes.inconnu', 'Recette indisponible');
        return (
          <View key={x.id} style={[s.ligne, i < liste.length - 1 && s.sep]}>
            <Text style={s.titre} numberOfLines={2}>
              {titre}
            </Text>
            <TouchableOpacity
              onPress={() => remettre(x.id)}
              style={s.btn}
              accessibilityRole="button"
              accessibilityLabel={`${t('gouts.ecartes.remettre', 'Remettre')} ${titre}`}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={s.btnTxt}>{t('gouts.ecartes.remettre', 'Remettre')}</Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
}

export default memo(PlatsEcartes);

const s = creerStyles(() => ({
  // message vide centré verticalement dans la page des réglages
  vide: { flex: 1, minHeight: 360, justifyContent: 'center' },
  intro: { fontSize: 15, color: T.muted, lineHeight: 21, marginBottom: 8 },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  sep: { borderBottomWidth: 1, borderBottomColor: T.border },
  titre: { flex: 1, fontSize: 16, color: T.ink, marginRight: 12 },
  btn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnTxt: { fontSize: 14, fontWeight: '700', color: MARCHE.surAccent },
}));
