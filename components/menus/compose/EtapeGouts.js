// Étape « Vos goûts » : un toucher = J'adore, puis J'évite, Jamais, neutre. Mêmes données que « Ingrédients » des
// réglages (gouts.ingredients, tout le foyer) ; les allergies sont montrées verrouillées, jamais converties.
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { MAX_FONT, useRangeeSens } from '../muscu/kit';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { preferenceIngredient } from '../gouts/api';
import { selection } from '../../../lib/natif/haptique';
import GrilleAliments, { alluresEtats } from './GrilleAliments';
import { TitreEtape } from './Blocs';
import { alimentsAllergie, compteGouts, niveauxFoyer, toucherGout } from './logique';

const LEGENDE = ['adore', 'evite', 'jamais'];

export default function EtapeGouts() {
  const t = useT();
  const rangee = useRangeeSens();
  const { gouts, profile, updateProfile, ingredients } = useMenus();
  // Réponse immédiate au doigt ; l'écriture suit, une par une et dans l'ordre des touchers.
  const [touches, setTouches] = useState({});
  const base = useMemo(() => niveauxFoyer(gouts, profile), [gouts, profile]);
  const niveaux = useMemo(() => ({ ...base, ...touches }), [base, touches]);
  const verrous = useMemo(() => alimentsAllergie(profile, ingredients), [profile, ingredients]);
  const vif = useRef(null);
  vif.current = { niveaux, verrous, exclus: profile.excludedIngredients };
  const file = useRef(Promise.resolve());

  const toucher = useCallback(
    (cle) => {
      const v = vif.current;
      const r = toucherGout(cle, v.niveaux[cle], v.verrous, v.exclus);
      if (!r) return;
      selection();
      vif.current = {
        ...v,
        niveaux: { ...v.niveaux, [cle]: r.niveau },
        exclus: r.exclus || v.exclus,
      };
      setTouches((x) => ({ ...x, [cle]: r.niveau }));
      if (r.exclus) Promise.resolve(updateProfile({ excludedIngredients: r.exclus })).catch(() => {});
      file.current = file.current.then(() => preferenceIngredient(null, cle, r.niveau)).catch(() => {});
    },
    [updateProfile]
  );

  const etats = useMemo(() => {
    const out = {};
    for (const [k, n] of Object.entries(niveaux)) if (n !== 'neutre') out[k] = n;
    for (const k of verrous) out[k] = 'allergie';
    return out;
  }, [niveaux, verrous]);
  const mots = {
    adore: t('gouts.ingredients.adore'),
    evite: t('gouts.ingredients.evite'),
    jamais: t('gouts.ingredients.jamais'),
    allergie: t('composer.allergie'),
    neutre: t('composer.neutre'),
  };
  const allures = alluresEtats();
  const legende = verrous.size ? [...LEGENDE, 'allergie'] : LEGENDE;
  return (
    <GrilleAliments
      etats={etats}
      mots={mots}
      onToucher={toucher}
      compte={t('composer.goutsCompte', compteGouts(niveaux, verrous))}
      tete={
        <View>
          <TitreEtape titre={t('composer.goutsTitre')} sous={t('composer.goutsSous')} />
          <View style={[s.legende, rangee]}>
            {legende.map((n, i) => (
              <View key={n} style={[s.item, rangee]}>
                <View style={[s.pastille, { backgroundColor: allures[n].fond }]}>
                  <Ionicons name={allures[n].icone} size={14} color={allures[n].encre} />
                </View>
                <Text style={s.mot} maxFontSizeMultiplier={MAX_FONT}>
                  {n === 'allergie' ? mots[n] : `${i + 1}. ${mots[n]}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      }
    />
  );
}

const s = creerStyles(() => ({
  legende: { flexDirection: 'row', flexWrap: 'wrap', columnGap: ESPACE.l, rowGap: ESPACE.s },
  item: { flexDirection: 'row', alignItems: 'center', columnGap: 6, maxWidth: '100%' },
  pastille: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  mot: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: '600', color: MARCHE.ink },
}));
