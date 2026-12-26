// Petits blocs du parcours « Composer ma semaine » : en-tête d'étape, carte, choix, chiffres du jour (héros sombre).
import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, ESPACE, RAYON, TAILLES } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { MAX_FONT, useRangeeSens } from '../muscu/kit';

const BLANC = '#FFFFFF';
const BLANC_DOUX = 'rgba(255,255,255,0.72)';
const FOND = '#3A4048'; // même fond que le héros Ce soir

/** Titre d'une étape et sa phrase courte. */
export const TitreEtape = memo(function TitreEtape({ titre, sous }) {
  return (
    <View style={s.tete}>
      <TexteEquilibre style={s.titre} accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT}>
        {titre}
      </TexteEquilibre>
      {sous ? <TexteEquilibre style={s.sous}>{sous}</TexteEquilibre> : null}
    </View>
  );
});

export const Bloc = ({ titre, children, style }) => (
  <View style={[s.bloc, style]}>
    {titre ? <Text style={s.blocTitre}>{titre}</Text> : null}
    {children}
  </View>
);

/** Besoins du jour : calories et protéines en grand sur le héros sombre, une phrase dessous. */
export const HerosBesoins = memo(function HerosBesoins({ titre, kcal, protein, libelle, sous, children }) {
  const rangee = useRangeeSens();
  return (
    <View style={s.heros}>
      <View style={[s.halo, rangee ? { left: -80 } : { right: -80 }]} pointerEvents="none" />
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${titre}. ${libelle}`}>
        <Text style={s.kicker} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
          {titre}
        </Text>
        <View style={[s.chiffres, rangee]}>
          <Text style={s.chiffre} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={MAX_FONT}>
            {kcal}
          </Text>
          <Text style={s.chiffre2} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={MAX_FONT}>
            {protein}
          </Text>
        </View>
      </View>
      {sous ? <TexteEquilibre style={s.herosSous}>{sous}</TexteEquilibre> : null}
      {children}
    </View>
  );
});

/** Choix en pleine largeur : icône, titre, phrase, rond coché. `role` : 'radio' ou 'checkbox'. */
export const Choix = memo(function Choix({ icone, titre, sous, on, onPress, role = 'radio', style }) {
  const rangee = useRangeeSens();
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={{ checked: !!on }}
      accessibilityLabel={[titre, sous && sous.replace(/\n/g, '. ')].filter(Boolean).join('. ')}
      style={[s.choix, rangee, on && s.choixOn, style]}
    >
      <View style={[s.rond, on && s.rondOn]}>
        <Ionicons name={icone} size={20} color={on ? MARCHE.surAccent : MARCHE.ink} />
      </View>
      <View style={s.choixTextes}>
        <Text style={s.choixTitre} maxFontSizeMultiplier={MAX_FONT}>{titre}</Text>
        {sous ? <Text style={s.choixSous} maxFontSizeMultiplier={MAX_FONT}>{sous}</Text> : null}
      </View>
      <View style={[s.coche, on && s.cocheOn]}>
        {on ? <Ionicons name="checkmark" size={16} color={MARCHE.surAccent} /> : null}
      </View>
    </TouchableOpacity>
  );
});

/** Ligne à ouvrir : icône, libellé, valeur sur deux lignes au plus, flèche. */
export const Ligne = memo(function Ligne({ icone, titre, valeur, detail, onPress, premiere }) {
  const rangee = useRangeeSens();
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[titre, valeur, detail].filter(Boolean).join('. ')}
      style={[s.ligne, rangee, !premiere && s.trait]}
    >
      <View style={s.rond}>
        <Ionicons name={icone} size={20} color={MARCHE.ink} />
      </View>
      <View style={s.choixTextes}>
        <Text style={s.ligneTitre} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>{titre}</Text>
        <Text style={s.ligneValeur} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT}>{valeur}</Text>
        {detail ? (
          <Text style={s.choixSous} maxFontSizeMultiplier={MAX_FONT}>{detail}</Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={MARCHE.muted} />
    </TouchableOpacity>
  );
});

const s = creerStyles(() => ({
  tete: { marginBottom: ESPACE.l },
  titre: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: MARCHE.ink },
  sous: { fontSize: 15, lineHeight: 21, color: MARCHE.muted, marginTop: ESPACE.xs },
  bloc: {
    backgroundColor: MARCHE.card,
    borderRadius: RAYON.carte,
    borderWidth: 1,
    borderColor: MARCHE.border,
    padding: ESPACE.l,
    marginTop: ESPACE.m,
  },
  blocTitre: { fontSize: 15, fontWeight: '700', color: MARCHE.ink, marginBottom: ESPACE.m },
  heros: {
    borderRadius: RAYON.carte,
    backgroundColor: FOND,
    padding: ESPACE.l,
    overflow: 'hidden',
    borderWidth: SOMBRE ? 1 : 0,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  halo: {
    position: 'absolute',
    top: -110,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: MARCHE.accent,
    opacity: 0.12,
  },
  kicker: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: MARCHE.accent },
  chiffres: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: ESPACE.l, marginTop: ESPACE.xs },
  chiffre: { fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -0.8, color: BLANC, fontVariant: ['tabular-nums'] },
  chiffre2: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: BLANC, fontVariant: ['tabular-nums'] },
  herosSous: { fontSize: 14, lineHeight: 20, color: BLANC_DOUX, marginTop: ESPACE.xs },
  choix: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: ESPACE.m,
    minHeight: 68,
    paddingVertical: ESPACE.m,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.carte,
    borderWidth: 1.5,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.card,
    marginTop: ESPACE.s,
  },
  choixOn: { borderColor: MARCHE.terra },
  choixTextes: { flex: 1, minWidth: 0 },
  choixTitre: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: MARCHE.ink },
  choixSous: { fontSize: 13, lineHeight: 18, color: MARCHE.muted, marginTop: 1, fontVariant: ['tabular-nums'] },
  rond: {
    width: 40,
    height: 40,
    borderRadius: 20,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.second,
  },
  rondOn: { backgroundColor: MARCHE.accent },
  coche: {
    width: 26,
    height: 26,
    borderRadius: 13,
    flexShrink: 0,
    borderWidth: 1.5,
    borderColor: MARCHE.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cocheOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: ESPACE.m,
    minHeight: TAILLES.icone + 24,
    paddingVertical: ESPACE.m,
  },
  trait: { borderTopWidth: 1, borderTopColor: MARCHE.border },
  ligneTitre: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: MARCHE.muted },
  ligneValeur: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: MARCHE.ink, fontVariant: ['tabular-nums'] },
}));
