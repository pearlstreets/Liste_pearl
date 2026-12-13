// Message affiché une seule fois quand l'abonnement Pearl One s'arrête et qu'une personne suivie passe en
// lecture seule : ce qui reste visible, comment la réactiver. Les personnes déjà signalées sont gardées sur
// l'appareil (MENUS_LECTURE_SIGNALEE) ; une personne redevenue modifiable sera signalée de nouveau.
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useT from '../useT';
import { Carte, Titre, Bouton, C } from './kit';
import { ESPACE } from '../../ui/marche';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { creerStyles } from '../../ui/apparence';
import { ouvrirAbonnement } from '../personnes/usePersonnes';
import { lecturesASignaler } from '../../../lib/menus/personnes';

export const LECTURE_SIGNALEE_KEY = 'MENUS_LECTURE_SIGNALEE';

// Mémoire commune aux écrans (Aujourd'hui, Muscu) : fermé sur l'un, fermé sur l'autre.
let vusMemoire = null;
const ecoutes = new Set();
function lireVus() {
  if (vusMemoire) return Promise.resolve(vusMemoire);
  return AsyncStorage.getItem(LECTURE_SIGNALEE_KEY)
    .then((raw) => {
      const v = raw ? JSON.parse(raw) : [];
      vusMemoire = Array.isArray(v) ? v : [];
      return vusMemoire;
    })
    .catch(() => {
      vusMemoire = vusMemoire || [];
      return vusMemoire;
    });
}
function ecrireVus(v) {
  vusMemoire = v;
  for (const fn of [...ecoutes]) fn(v);
  AsyncStorage.setItem(LECTURE_SIGNALEE_KEY, JSON.stringify(v)).catch(() => {});
}

/** p : résultat de usePersonnes(). Rien n'est affiché tant que l'abonnement n'est pas connu. */
export default function AvisLecture({ p }) {
  const t = useT();
  const [vus, setVus] = useState(vusMemoire);
  useEffect(() => {
    let vivant = true;
    lireVus().then((v) => {
      if (vivant) setVus(v);
    });
    ecoutes.add(setVus);
    return () => {
      vivant = false;
      ecoutes.delete(setVus);
    };
  }, []);
  const res = useMemo(() => (vus ? lecturesASignaler(p && p.etat, vus) : null), [p, vus]);
  // Personne redevenue modifiable : oubliée (signalée de nouveau si l'abonnement s'arrête encore).
  useEffect(() => {
    if (res && vus && res.vus.length !== vus.length && p && p.pret) ecrireVus(res.vus);
  }, [res, vus, p]);

  if (!p || !p.pret || !res || !res.aSignaler.length) return null;
  const prenoms = res.aSignaler.map((x) => x.prenom || t('personnes.sansPrenom')).join(', ');
  const fermer = () => ecrireVus([...res.vus, ...res.aSignaler.map((x) => x.id)]);
  return (
    <Carte>
      <Titre>{t('personnes.finAboTitre')}</Titre>
      <TexteEquilibre style={s.texte}>
        {t('personnes.finAboTexte', {
          prenoms,
          interpolation: { escapeValue: false },
        })}
      </TexteEquilibre>
      <TexteEquilibre style={s.texte}>{t('personnes.finAboReactiver')}</TexteEquilibre>
      <View style={s.boutons}>
        <Bouton
          petit
          label={t('personnes.finAboBouton')}
          onPress={() => {
            fermer();
            ouvrirAbonnement();
          }}
          style={{ marginRight: ESPACE.m, marginTop: ESPACE.m }}
        />
        <Bouton
          petit
          blanc
          label={t('personnes.finAboCompris')}
          onPress={fermer}
          style={{ marginTop: ESPACE.m }}
        />
      </View>
    </Carte>
  );
}

/** Réservé aux tests. */
export const _reinitialiserAvisLecture = () => {
  vusMemoire = null;
  ecoutes.clear();
};

const s = creerStyles(() => ({
  texte: { fontSize: 14, lineHeight: 20, color: C.muted, marginTop: ESPACE.s },
  boutons: { flexDirection: 'row', flexWrap: 'wrap' },
}));
