// Carte « Nouveau record » en plein écran (choix du 31/12), faite pour une story : exercice, chiffre géant, écart avec
// l'ancien record, image de l'exercice, trois chiffres de la séance. « Partager » ouvre la feuille du système. Posée
// par-dessus la séance, qui attend derrière tant qu'elle est ouverte.
import React from 'react';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import { A, BlackButton, IconBtn, MARCHE } from './kit';
import { ESPACE, TAILLES } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { ImageGeste } from './AnimLoop';
import { STORE } from './SoundPills';
import { progressShareText } from '../../../lib/menus/partage';
import { partager as ouvrirPartage } from '../../../services/partageApp';
import TexteEquilibre from '../../ui/TexteEquilibre';

/** Chiffre géant et phrase d'un record { kg, reps, sec, avant } (avant : ancien meilleur, 0 si inconnu). */
export function texteRecord(t, fmt, r) {
  const unite = t(r.sec ? 'muscu.sx.rec_secondes' : 'muscu.sx.rec_repetitions');
  if (r.kg > 0) return { gros: fmt(r.kg, 2), sous: `kg × ${r.reps}` };
  const plus = r.avant > 0 && r.reps > r.avant ? t('muscu.sx.rec_de_plus', { n: r.reps - r.avant }) : '';
  return { gros: String(r.reps), sous: plus ? `${unite}, ${plus}` : unite };
}

export default function CarteRecord({ t, fmt, nom, record, anim, bout, large, chiffres, insets, onClose }) {
  const { gros, sous } = texteRecord(t, fmt, record);
  const petit = useWindowDimensions().height < 700;
  const partager = () => {
    ouvrirPartage({
      message: progressShareText({
        message: `${t('muscu.seance_new_record')} · ${nom}, ${gros} ${sous}`,
        link: STORE[Platform.OS] || STORE.ios,
        signature: t('share.signature'),
      }),
    }, 'partage_sport');
  };
  return (
    <View style={[s.ecran, { paddingTop: insets.top + 8, paddingBottom: Math.max(16, insets.bottom + 8) }]} accessibilityViewIsModal>
      <IconBtn nav name="close" onPress={onClose} label={t('common.close')} />
      <View style={s.milieu}>
        <Text style={s.titre} maxFontSizeMultiplier={1.2}>{t('muscu.seance_new_record')}</Text>
        <TexteEquilibre style={s.nom} lignesMax={2}>{nom}</TexteEquilibre>
        <Text style={[s.gros, petit && s.grosPetit]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{gros}</Text>
        <Text style={s.sous} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{sous}</Text>
        {anim ? <ImageGeste anim={anim} phase={bout} large={large} style={s.image} /> : null}
        <View style={s.chiffres}>
          {chiffres.map((c) => (
            <View key={c.label} style={s.chiffre}>
              <Text style={s.valeur} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{c.valeur}</Text>
              <Text style={s.label} numberOfLines={2} maxFontSizeMultiplier={1.1}>{c.label}</Text>
            </View>
          ))}
        </View>
      </View>
      <TexteEquilibre style={s.capture}>{t('muscu.sx.rec_capture')}</TexteEquilibre>
      <BlackButton label={t('muscu.sx.partager')} icon="share-outline" onPress={partager} />
    </View>
  );
}

const s = creerStyles(() => ({
  ecran: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20, elevation: 20, backgroundColor: '#FFFFFF', paddingHorizontal: TAILLES.marge },
  milieu: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  titre: { fontSize: 17, fontWeight: '800', color: '#4F6B00' },
  nom: { marginTop: 4, fontSize: 32, lineHeight: 37, fontWeight: '800', letterSpacing: -0.9, color: '#14160A', textAlign: 'center' },
  gros: { fontSize: 170, lineHeight: 176, fontWeight: '900', letterSpacing: -8, color: '#14160A', fontVariant: ['tabular-nums'] },
  grosPetit: { fontSize: 120, lineHeight: 132, letterSpacing: -5 },
  sous: { marginTop: ESPACE.s, textAlign: 'center', fontSize: 20, lineHeight: 26, fontWeight: '800', color: '#14160A' },
  image: { alignSelf: 'stretch', flexShrink: 1, height: 230, minHeight: 90, marginTop: ESPACE.s },
  chiffres: { flexDirection: 'row', alignSelf: 'stretch', marginTop: ESPACE.m },
  chiffre: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  valeur: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: '#14160A' },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: '#5C626A', textAlign: 'center' },
  capture: { fontSize: 14, lineHeight: 19, color: '#5C626A', textAlign: 'center', marginBottom: ESPACE.m },
}));
