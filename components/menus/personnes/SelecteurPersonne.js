// Pastilles des personnes suivies, en haut de l'écran Aujourd'hui et de Muscu : un prénom par pastille, un
// « + » pour suivre une autre personne du foyer (ou, sans abonnement, la carte Pearl One).
import React, { memo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import useT from '../useT';
import { C } from '../suivi/kit';
import { prenomDe } from '../../../lib/menus/personnes';
import CartePearlOne from './CartePearlOne';
import AjoutPersonne from './AjoutPersonne';

/** Libellé d'une personne suivie : son prénom, « Moi » pour la personne principale sans prénom. */
export const nomPersonne = (t, x) =>
  prenomDe(x && x.membre) || (x && x.principale ? t('personnes.moi') : t('personnes.sansPrenom'));

/**
 * p : résultat de usePersonnes(). ajout : montre le « + » (faux : pastilles seules).
 * Les cartes Pearl One (lecture seule, 2e personne) s'affichent sous les pastilles.
 */
export default memo(function SelecteurPersonne({ p, ajout = true, style }) {
  const t = useT();
  const [modal, setModal] = useState(false);
  const [carte, setCarte] = useState(false);
  const montrerPlus = ajout && p.pret && (p.peutAjouter || (!p.membre && p.suivis.length === 1));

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
                setCarte(false);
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
                  color={on ? C.blanc : C.faint}
                  style={{ marginLeft: 6 }}
                />
              ) : null}
            </TouchableOpacity>
          );
        })}
        {montrerPlus ? (
          <TouchableOpacity
            onPress={() => (p.peutAjouter ? setModal(true) : setCarte((v) => !v))}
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
      ) : carte ? (
        <CartePearlOne style={s.carte} />
      ) : null}
      {modal ? <AjoutPersonne p={p} onClose={() => setModal(false)} /> : null}
    </View>
  );
});

const s = StyleSheet.create({
  wrap: { marginBottom: 14 },
  rangee: { alignItems: 'center', paddingVertical: 2 },
  pastille: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    maxWidth: 200,
    paddingHorizontal: 18,
    marginRight: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.borderInput,
    backgroundColor: C.blanc,
  },
  pastilleOn: { backgroundColor: C.noir, borderColor: C.noir },
  plus: { paddingHorizontal: 0, width: 40 },
  nom: { fontSize: 15, color: C.ink },
  nomOn: { color: C.blanc },
  carte: { marginTop: 12, marginBottom: 0 },
});
