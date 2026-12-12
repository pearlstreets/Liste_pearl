// Pastilles des personnes suivies, en haut de l'écran Aujourd'hui et de Muscu : un prénom par pastille, un
// « + » pour suivre une autre personne du foyer (limite atteinte : le pop-up des formules Pearl One).
import React, { memo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import useT from '../useT';
import { C } from '../suivi/kit';
import { RAYON, TAILLES, TYPO } from '../../ui/marche';
import { prenomDe } from '../../../lib/menus/personnes';
import CartePearlOne from './CartePearlOne';
import AjoutPersonne from './AjoutPersonne';
import { ouvrirAbonnement } from './usePersonnes';
import { creerStyles } from '../../ui/apparence';

/** Libellé d'une personne suivie : son prénom, « Moi » pour la personne principale sans prénom. */
export const nomPersonne = (t, x) =>
  prenomDe(x && x.membre) || (x && x.principale ? t('personnes.moi') : t('personnes.sansPrenom'));

/**
 * p : résultat de usePersonnes(). ajout : montre le « + » (faux : pastilles seules).
 * La carte Pearl One (suivi en lecture seule) s'affiche sous les pastilles.
 */
export default memo(function SelecteurPersonne({ p, ajout = true, style }) {
  const t = useT();
  const [modal, setModal] = useState(false);
  const montrerPlus = ajout && p.pret && (p.peutAjouter || p.limiteAtteinte);

  return (
    <View style={[s.wrap, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.rangee}
        keyboardShouldPersistTaps="handled"
        accessibilityLabel={t('personnes.suivie')}
      >
        {p.suivis.map((x) => {
          const on = (x.id || null) === p.personneId;
          const nom = nomPersonne(t, x);
          return (
            <TouchableOpacity
              key={x.id || 'moi'}
              onPress={() => {
                p.choisir(x.id);
              }}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={nom}
              style={[s.pastille, on && s.pastilleOn]}
            >
              <Text style={[s.nom, on && s.nomOn]} numberOfLines={1}>
                {nom}
              </Text>
              {x.lecture ? (
                <Ionicons
                  name="lock-closed-outline"
                  size={13}
                  color={on ? C.surAccent : C.faint}
                  style={{ marginLeft: 8 }}
                />
              ) : null}
            </TouchableOpacity>
          );
        })}
        {montrerPlus ? (
          <TouchableOpacity
            onPress={() => (p.peutAjouter ? setModal(true) : ouvrirAbonnement())}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={t('personnes.ajouter')}
            style={[s.pastille, s.plus]}
          >
            <Ionicons name="add" size={20} color={C.ink} />
          </TouchableOpacity>
        ) : null}
      </ScrollView>
      {p.lecture ? (
        <CartePearlOne
          titre={t('personnes.lectureTitre', { prenom: p.prenom })}
          texte={t('personnes.lectureTexte', { prenom: p.prenom })}
          style={s.carte}
        />
      ) : null}
      {modal ? <AjoutPersonne p={p} onClose={() => setModal(false)} /> : null}
    </View>
  );
});

const s = creerStyles(() => ({
  wrap: { marginBottom: 12 },
  rangee: { alignItems: 'center' },
  pastille: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    // Pastille et rond « + » : même hauteur fixe que les boutons en ligne.
    height: TAILLES.boutonPetit,
    maxWidth: 200,
    paddingHorizontal: 16,
    marginRight: 8,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.second,
  },
  pastilleOn: { backgroundColor: C.accent, borderColor: C.accent },
  plus: {
    paddingHorizontal: 0,
    width: TAILLES.boutonPetit,
    flexShrink: 0,
    borderRadius: TAILLES.boutonPetit / 2,
  },
  nom: { ...TYPO.boutonPetit, color: C.ink },
  nomOn: { color: C.surAccent, fontWeight: '600' },
  carte: { marginTop: 12, marginBottom: 0 },
}));
