// Courses terminées : petite carte en tête des achetés, avec le repas de ce soir (s'il y en a un) et le lien
// pour vider les achetés (« Annuler » pendant 5 s, dans Ma Liste). Liste reçue : ni l'un ni l'autre.
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { MARCHE, TAILLES, TYPO, RAYON } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { lstyles } from '../../components/commun/lstyles';
import { creerStyles } from '../../components/ui/apparence';
import { BoutonRessort } from '../../components/ui/anim';
import TexteEquilibre from '../../components/ui/TexteEquilibre';

export default function CarteCoursesFinies({ t, nb, onCeSoir, onVider }) {
  return (
    <View style={[s.carte, onVider ? null : s.carteSeule]}>
      <View style={s.ligne}>
        <View style={s.rond}>
          <Ionicons name="checkmark" size={22} color={MARCHE.surAccent} />
        </View>
        <Text style={s.titre}>
          {t('listScreen.coursesTerminees', {
            count: nb,
            defaultValue_one: 'Courses terminées, {{count}} article',
            defaultValue_other: 'Courses terminées, {{count}} articles',
          })}
        </Text>
      </View>
      {onCeSoir ? (
        <BoutonRessort onPress={onCeSoir} style={s.bouton} accessibilityRole="button">
          <Ionicons name="restaurant-outline" size={18} color={MARCHE.surAccent} />
          <TexteEquilibre style={s.boutonTxt} numberOfLines={2}>
            {t('listScreen.voirRepasCeSoir', 'Voir le repas de ce soir')}
          </TexteEquilibre>
        </BoutonRessort>
      ) : null}
      {onVider ? (
        <TouchableOpacity onPress={onVider} activeOpacity={0.7} style={s.lien} accessibilityRole="button">
          <Text style={lstyles.videLienTxt} numberOfLines={1}>{t('listScreen.viderAchetes')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  carte: {
    marginHorizontal: TAILLES.marge,
    marginTop: 20,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 6,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
  },
  carteSeule: { paddingBottom: 16 },
  ligne: { flexDirection: 'row', alignItems: 'center' },
  rond: {
    width: 40,
    height: 40,
    borderRadius: 20,
    flexShrink: 0,
    marginEnd: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.accent,
  },
  titre: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: THEME.ink, flex: 1 },
  bouton: {
    minHeight: TAILLES.bouton,
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.accent,
  },
  boutonTxt: { ...TYPO.bouton, color: MARCHE.surAccent, marginStart: 8, flexShrink: 1 },
  lien: { minHeight: TAILLES.boutonPetit, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
}));
