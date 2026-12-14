// Petits éléments des écrans de suivi (Aujourd'hui, tableau, avant / après) : style épuré, fond clair,
// cartes blanches, titres à empattements, boutons noirs pleins ou blancs à contour (jamais verts pleins).
import React, { memo, useCallback, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE, TAILLES as TAILLES_UI, SERIF, RAYON, TYPO, ESPACE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { delaiRepetition } from '../../../lib/menus/suivi';

const TAILLES = TAILLES_UI || {};
export const C = MARCHE || {};
export { SERIF, TAILLES };

export const Carte = ({ children, style }) => <View style={[k.carte, style]}>{children}</View>;

export const Titre = ({ children, style }) => (
  <TexteEquilibre style={[k.titre, style]} accessibilityRole="header">
    {children}
  </TexteEquilibre>
);

export const Etiquette = ({ children, style }) => (
  <Text style={[k.etiquette, style]}>{children}</Text>
);

/** Bouton aux coins arrondis : noir plein par défaut, blanc à contour avec `blanc`. */
export const Bouton = memo(function Bouton({
  label,
  onPress,
  blanc,
  icone,
  petit,
  disabled,
  style,
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        k.bouton,
        petit && k.boutonPetit,
        blanc && k.boutonBlanc,
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {icone ? (
        <Ionicons
          name={icone}
          size={petit ? 16 : 18}
          color={blanc ? C.ink : C.blanc}
          style={{ marginRight: ESPACE.s }}
        />
      ) : null}
      <Text
        style={[k.boutonTxt, blanc && { color: C.ink }, petit && TYPO.boutonPetit]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
});

/** Bouton rond d'icône à contour (plus, moins). */
// `onRepeat` : appui long = répétition de plus en plus rapide (delaiRepetition), arrêtée au relâchement.
export const Rond = memo(function Rond({ icone, onPress, onRepeat, label, disabled }) {
  const minuteur = useRef(null);
  const rappel = useRef(onRepeat);
  rappel.current = onRepeat;
  const arreter = useCallback(() => {
    clearTimeout(minuteur.current);
    minuteur.current = null;
  }, []);
  useEffect(() => arreter, [arreter]);
  const repeter = useCallback(() => {
    if (!rappel.current) return;
    let n = 0;
    const pas = () => {
      if (rappel.current) rappel.current();
      n += 1;
      minuteur.current = setTimeout(pas, delaiRepetition(n));
    };
    pas();
  }, []);
  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onRepeat ? repeter : undefined}
      onPressOut={onRepeat ? arreter : undefined}
      delayLongPress={300}
      disabled={disabled}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      style={[k.rond, disabled && { opacity: 0.35 }]}
    >
      <Ionicons name={icone} size={20} color={C.ink} />
    </TouchableOpacity>
  );
});

/** Case à cocher ronde discrète. */
export const Coche = memo(function Coche({ on, onPress, label, taille = 26 }) {
  const contenu = (
    <View
      style={[
        k.coche,
        { width: taille, height: taille, borderRadius: taille / 2 },
        on && { backgroundColor: C.accent, borderColor: C.accent },
      ]}
    >
      {on ? <Ionicons name="checkmark" size={taille * 0.62} color={C.blanc} /> : null}
    </View>
  );
  if (!onPress) return contenu;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!on }}
      accessibilityLabel={label}
      hitSlop={{ top: 9, bottom: 9, left: 9, right: 9 }}
    >
      {contenu}
    </TouchableOpacity>
  );
});

/** Barre fine de progression (valeur / objectif). */
export const BarreFine = memo(function BarreFine({ valeur, max, hauteur = 4, couleur }) {
  const p = max > 0 ? Math.max(0, Math.min(1, (Number(valeur) || 0) / max)) : 0;
  return (
    <View style={[k.barre, { height: hauteur, borderRadius: hauteur / 2 }]}>
      <View
        style={{
          width: `${Math.round(p * 100)}%`,
          height: hauteur,
          borderRadius: hauteur / 2,
          backgroundColor: couleur || C.ink,
        }}
      />
    </View>
  );
});

/** Sélecteur segmenté sobre. options : [{ cle, label }]. */
export function Segments({ options, valeur, onChange, style }) {
  return (
    <View style={[k.seg, style]}>
      {options.map((o) => {
        const on = o.cle === valeur;
        return (
          <TouchableOpacity
            key={o.cle}
            onPress={() => onChange(o.cle)}
            style={[k.segBtn, on && k.segOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text
              style={[k.segTxt, on && { color: C.blanc }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/**
 * Visage simple dessiné (humeur 1 à 5) : cercle fin, deux yeux, bouche de la moue au sourire.
 * Aucun emoji coloré.
 */
export const Visage = memo(function Visage({ n, on, taille = 40 }) {
  const coul = on ? C.blanc : C.ink;
  const bouche = taille * 0.42;
  const courbe = n === 3 ? 0 : n === 2 || n === 4 ? taille * 0.1 : taille * 0.18;
  const sourire = n > 3;
  return (
    <View
      style={[
        k.visage,
        { width: taille, height: taille, borderRadius: taille / 2 },
        on && { backgroundColor: C.noir, borderColor: C.noir },
      ]}
    >
      <View style={{ flexDirection: 'row', marginTop: taille * 0.28 }}>
        <View style={[k.oeil, { backgroundColor: coul, marginRight: taille * 0.18 }]} />
        <View style={[k.oeil, { backgroundColor: coul }]} />
      </View>
      {n === 3 ? (
        <View
          style={{
            width: bouche * 0.8,
            height: 1.5,
            backgroundColor: coul,
            marginTop: taille * 0.16,
          }}
        />
      ) : (
        <View
          style={{
            width: bouche,
            height: Math.max(2, courbe),
            marginTop: sourire ? taille * 0.1 : taille * 0.16,
            borderColor: coul,
            borderLeftWidth: 1.5,
            borderRightWidth: 1.5,
            borderBottomWidth: sourire ? 1.5 : 0,
            borderTopWidth: sourire ? 0 : 1.5,
            borderBottomLeftRadius: sourire ? bouche / 2 : 0,
            borderBottomRightRadius: sourire ? bouche / 2 : 0,
            borderTopLeftRadius: sourire ? 0 : bouche / 2,
            borderTopRightRadius: sourire ? 0 : bouche / 2,
          }}
        />
      )}
    </View>
  );
});

export const k = creerStyles(() => ({
  carte: {
    backgroundColor: C.card,
    borderRadius: TAILLES.rayonCarte,
    borderWidth: 1,
    borderColor: C.border,
    padding: ESPACE.l,
    marginBottom: ESPACE.m,
  },
  titre: {
    fontWeight: '800',
    fontStyle: 'italic',
    fontSize: 20,
    lineHeight: 28,
    color: C.ink,
    marginBottom: 12,
  },
  etiquette: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: ESPACE.s,
  },
  bouton: {
    height: TAILLES.bouton,
    borderRadius: RAYON.bouton,
    backgroundColor: C.noir,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    paddingHorizontal: 20,
  },
  boutonPetit: {
    height: TAILLES.boutonPetit,
    borderRadius: RAYON.bouton,
    paddingHorizontal: ESPACE.l,
  },
  boutonBlanc: { backgroundColor: C.second, borderWidth: 1, borderColor: C.border },
  boutonTxt: { color: C.blanc, ...TYPO.bouton },
  rond: {
    width: TAILLES.icone,
    height: TAILLES.icone,
    borderRadius: TAILLES.icone / 2,
    flexShrink: 0,
    borderWidth: 1,
    borderColor: C.borderInput,
    backgroundColor: C.second,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coche: {
    flexShrink: 0,
    borderWidth: 2,
    borderColor: C.caseVide,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  barre: { backgroundColor: C.subtle, overflow: 'hidden', flex: 1 },
  seg: {
    flexDirection: 'row',
    height: TAILLES.boutonPetit,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RAYON.segment,
    padding: ESPACE.xs,
  },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.segmentInterieur,
  },
  segOn: { backgroundColor: C.noir },
  segTxt: { ...TYPO.boutonPetit, color: C.muted },
  visage: {
    borderWidth: 1.5,
    borderColor: C.borderInput,
    alignItems: 'center',
    flexShrink: 0,
    backgroundColor: C.card,
  },
  oeil: { width: 3.5, height: 3.5, borderRadius: 2 },
}));
