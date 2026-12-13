// Note privée d'une recette en une touche : « Vous avez aimé ? » 👍 / 😐 / 👎.
// Jamais bloquante : × l'écarte. « Pour qui ? » (replié) note pour une personne du foyer.
// La note part dans le moteur de goûts (components/menus/gouts/api.js) ; seule la personne la voit.
import React, { memo, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { MARCHE, RAYON, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import useT from '../useT';

// Mode cuisine : fond sombre dans les deux modes (mêmes teintes que KitchenMode).
const SOMBRE_TXT = '#F5F6F0';
const SOMBRE_SECOND = '#A9AEA4';
const SOMBRE_CONTOUR = '#42464C';

const CHOIX = [
  { note: 'aime', emoji: '👍', cle: 'gouts.note.aime', repli: 'Oui' },
  { note: 'bof', emoji: '😐', cle: 'gouts.note.bof', repli: 'Bof' },
  { note: 'pasAime', emoji: '👎', cle: 'gouts.note.pasAime', repli: 'Non' },
];

function NoteRapide({ note, personnes, onNote, onFermer, sombre, enAvant, style }) {
  const t = useT();
  const [pourQui, setPourQui] = useState(false);
  const [personne, setPersonne] = useState(null);
  const [merci, setMerci] = useState(false);
  const membres = (Array.isArray(personnes) ? personnes : []).filter(
    (p) => p && typeof p.id === 'string' && p.id
  );
  const choisir = useCallback(
    (n) => {
      setMerci(true);
      try {
        if (onNote) onNote(n, personne);
      } catch {}
    },
    [onNote, personne]
  );
  const txt = sombre ? { color: SOMBRE_TXT } : null;
  const second = sombre ? { color: SOMBRE_SECOND } : null;
  return (
    <View style={[s.boite, enAvant && !sombre && s.enAvant, sombre && s.boiteSombre, style]}>
      <View style={s.tete}>
        <Text style={[s.titre, txt]} numberOfLines={1}>
          {merci ? t('gouts.note.merci', 'Merci, c’est noté') : t('gouts.note.question', 'Vous avez aimé ?')}
        </Text>
        {onFermer ? (
          <TouchableOpacity
            onPress={onFermer}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            style={s.fermer}
          >
            <Ionicons name="close" size={18} color={sombre ? SOMBRE_SECOND : T.muted} />
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={s.rangee}>
        {CHOIX.map((c) => {
          const on = note === c.note;
          return (
            <TouchableOpacity
              key={c.note}
              activeOpacity={0.8}
              onPress={() => choisir(c.note)}
              style={[s.choix, sombre && s.choixSombre, on && s.choixOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t(c.cle, c.repli)}
            >
              <Text style={s.emoji}>{c.emoji}</Text>
              <Text
                style={[s.choixTxt, txt, on && { color: MARCHE.surAccent }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {t(c.cle, c.repli)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {membres.length > 1 ? (
        <>
          <TouchableOpacity
            onPress={() => setPourQui((o) => !o)}
            style={s.lien}
            accessibilityRole="button"
            accessibilityState={{ expanded: pourQui }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Text style={[s.lienTxt, second]} numberOfLines={1}>
              {personne
                ? t('gouts.note.pour', {
                    nom: (membres.find((p) => p.id === personne) || {}).name || '',
                    defaultValue: 'Pour {{nom}}',
                  })
                : t('gouts.note.pourQui', 'Pour qui ?')}
            </Text>
            <Ionicons
              name={pourQui ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={sombre ? SOMBRE_SECOND : T.muted}
            />
          </TouchableOpacity>
          {pourQui ? (
            <View style={s.puces}>
              {[{ id: null, name: t('gouts.note.foyer', 'Tout le foyer') }, ...membres].map((p) => {
                const on = personne === p.id;
                return (
                  <TouchableOpacity
                    key={p.id || 'foyer'}
                    onPress={() => {
                      setPersonne(p.id);
                      setMerci(false);
                    }}
                    style={[s.puce, sombre && s.choixSombre, on && s.choixOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[s.puceTxt, txt, on && { color: MARCHE.surAccent }]} numberOfLines={1}>
                      {(p.name || '').trim() || t('nutri.person', { n: membres.indexOf(p) + 1 })}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export default memo(NoteRapide);

const s = creerStyles(() => ({
  boite: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 16,
  },
  enAvant: { borderColor: MARCHE.reussiContour, backgroundColor: MARCHE.reussiFond },
  boiteSombre: { backgroundColor: 'transparent', borderColor: SOMBRE_CONTOUR },
  tete: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  titre: { flex: 1, ...TYPO.corpsGras, color: T.ink },
  fermer: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  rangee: { flexDirection: 'row', marginTop: 8, marginHorizontal: -4 },
  choix: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.second,
    marginHorizontal: 4,
    paddingHorizontal: 6,
  },
  choixSombre: { backgroundColor: 'transparent', borderColor: SOMBRE_CONTOUR },
  choixOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  emoji: { fontSize: 18, marginRight: 6 },
  choixTxt: { ...TYPO.boutonPetit, color: T.ink, flexShrink: 1 },
  lien: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 10, minHeight: 28 },
  lienTxt: { ...TYPO.detail, color: T.muted, marginRight: 4 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  puce: {
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.second,
    paddingHorizontal: 12,
    marginRight: 8,
    marginTop: 6,
  },
  puceTxt: { ...TYPO.detail, color: T.ink },
}));
