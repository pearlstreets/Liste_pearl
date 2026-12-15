// Créneaux : jours en puces horizontales (« Lundi 30 novembre »), puis les
// créneaux du jour en liste avec leur prix. Créneaux de l'API, ou ceux
// générés dans l'app quand l'API ne répond pas (choisi par l'écran).
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { heureDebut } from './logique';
import { ps } from './styles';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';

// mention : texte affiché au-dessus des créneaux (horaires indicatifs) ;
// messageVide : texte quand le jour n'a aucun créneau (sinon cart.noSlots).
export default function Creneaux({ titre, jours, jourIndex, onJour, creneaux, creneau, onCreneau, prixLabel, gratuit, chargement, mention, messageVide, t }) {
  const periodes = [
    { cle: 'matin', label: t('cart.morning'), de: 0, a: 12 },
    { cle: 'aprem', label: t('cart.afternoon'), de: 12, a: 18 },
    { cle: 'soir', label: t('cart.evening'), de: 18, a: 24 },
  ];
  return (
    <View style={ps.section}>
      <Text style={ps.sectionTitre}>{titre}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
        {(jours || []).map((j, i) => {
          const on = i === jourIndex;
          return (
            <TouchableOpacity key={i} activeOpacity={0.85} onPress={() => onJour(i)} style={[ps.jour, on && ps.jourOn]}
              accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[ps.jourTxt, on && ps.jourTxtOn]} numberOfLines={1}>{j.long}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      {chargement ? (
        <View style={{ paddingVertical: 24, alignItems: 'center' }}><ActivityIndicator color={THEME.ink} /></View>
      ) : !(creneaux || []).length ? (
        <View style={{ paddingVertical: 16, alignItems: 'center' }}>
          <Ionicons name="time-outline" size={26} color={THEME.faint} />
          <TexteEquilibre style={[ps.sectionSub, { marginTop: 6, textAlign: 'center' }]}>{messageVide || t('cart.noSlots')}</TexteEquilibre>
        </View>
      ) : (<>
        {mention ? <TexteEquilibre style={[ps.sectionSub, { marginTop: 8 }]}>{mention}</TexteEquilibre> : null}
        {periodes.map((p) => {
          const liste = creneaux.filter((c) => {
            const h = heureDebut(c);
            return h !== null && h >= p.de && h < p.a;
          });
          if (!liste.length) return null;
          return (
            <View key={p.cle}>
              <Text style={ps.periode}>{p.label}</Text>
              {liste.map((c) => {
                const on = creneau === c;
                return (
                  <TouchableOpacity key={c} activeOpacity={0.85} onPress={() => onCreneau(c)} style={[ps.creneauPastille, on && ps.creneauPastilleOn]}
                    accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={c}>
                    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? MARCHE.surAccent : THEME.borderInput} />
                    <Text style={[ps.creneauTxt, on && ps.creneauTxtOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{c}</Text>
                    <Text style={[gratuit ? ps.creneauGratuit : ps.creneauPrix, on && ps.creneauTxtOn]} numberOfLines={1}>{gratuit ? t('cart.free') : prixLabel}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })}
      </>)}
    </View>
  );
}
