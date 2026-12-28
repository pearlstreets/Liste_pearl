// Étape « Chez vous » : ce qu'on a déjà (frigo « Cette semaine » et basiques « Toujours », mêmes stockages que
// « Ce que j'ai déjà »), et comment compléter : acheter ce qu'il faut, ou surtout avec ce qu'on a.
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import useT from '../useT';
import { useMenus } from '../MenusContext';
import { cleanPrefs } from '../../../lib/menus/profile';
import { ETAT_SEMAINE, etatAliment, gardeManger, poserEtat } from '../../../lib/menus/dejaChezVous';
import { supposeChezSoi } from '../../../lib/menus/placard';
import { selection } from '../../../lib/natif/haptique';
import GrilleAliments from './GrilleAliments';
import { Choix, TitreEtape } from './Blocs';

// Sel, poivre, huile... : supposés déjà là, jamais proposés (même règle que « Ce que j'ai déjà »).
const garder = (cle, ing) => !supposeChezSoi(cle, ing);

export default function EtapeChez() {
  const t = useT();
  const { fridge, fridgeDetails, setFridge, profile, updateProfile } = useMenus();
  const [etat, setEtat] = useState(() => poserEtat(fridge, profile.pantry, null, null));
  const vif = useRef(etat);
  // État, quantités et dates d'avant : un aliment décoché puis recoché ici les retrouve.
  const depart = useRef(null);
  if (!depart.current)
    depart.current = new Map(
      gardeManger(fridge, profile.pantry).map((x) => [
        x.cle,
        { etat: x.etat, detail: (fridgeDetails || {})[x.cle] },
      ])
    );

  const toucher = useCallback(
    (cle) => {
      const avant = vif.current;
      const d = depart.current.get(cle);
      const pose = etatAliment(avant.frigo, avant.basiques, cle)
        ? null
        : (d && d.etat) || ETAT_SEMAINE;
      const next = poserEtat(avant.frigo, avant.basiques, cle, pose);
      vif.current = next;
      selection();
      setEtat(next);
      if (pose === ETAT_SEMAINE || avant.frigo.includes(cle)) {
        const liste = next.frigo.map((k) =>
          k === cle && d && d.detail ? { ...d.detail, key: k } : k
        );
        Promise.resolve(setFridge(liste, pose ? { rajoutes: [cle] } : undefined)).catch(() => {});
      }
      if (next.basiques.includes(cle) || avant.basiques.includes(cle))
        Promise.resolve(updateProfile({ pantry: next.basiques })).catch(() => {});
    },
    [setFridge, updateProfile]
  );

  const etats = useMemo(
    () => Object.fromEntries(gardeManger(etat.frigo, etat.basiques).map((x) => [x.cle, x.etat])),
    [etat]
  );
  const prefs = cleanPrefs(profile.prefs);
  const courses = (v) => {
    selection();
    if (prefs.courses !== v)
      Promise.resolve(updateProfile({ prefs: { ...prefs, courses: v } })).catch(() => {});
  };
  return (
    <GrilleAliments
      etats={etats}
      mots={{
        semaine: t('composer.coche'),
        toujours: t('composer.coche'),
        neutre: t('composer.nonCoche'),
      }}
      onToucher={toucher}
      garder={garder}
      role="checkbox"
      compte={t('chezVous.chezVous', { count: Object.keys(etats).length })}
      tete={
        <View>
          <TitreEtape titre={t('composer.chezTitre')} sous={t('composer.chezSous')} />
          <View accessibilityRole="radiogroup">
            <Choix
              icone="cart-outline"
              titre={t('composer.acheter')}
              sous={t('composer.acheterSous')}
              on={!prefs.courses}
              onPress={() => courses(null)}
            />
            <Choix
              icone="basket-outline"
              titre={t('composer.peu')}
              sous={t('composer.peuSous')}
              on={prefs.courses === 'peu'}
              onPress={() => courses('peu')}
            />
          </View>
        </View>
      }
    />
  );
}
