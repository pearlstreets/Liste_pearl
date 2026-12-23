// Carte « Eau » du jour (dessin choisi par le user le 23/12) : litres bus sur l'objectif, une barre, puis deux gros
// boutons, un verre (25 cl) ou une bouteille (1 L). Tout reste compté en verres de 25 cl, comme dans le suivi.
import React, { memo, useRef, useState } from 'react';
import { Animated, View, Text, TouchableOpacity } from 'react-native';
import { MARCHE, RAYON, ESPACE } from '../../ui/marche';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { A, Bar, Card, MAX_FONT, TextLink, useRangeeSens } from './kit';
import { verresEau, WATER_GLASS_L } from '../../../lib/menus/muscu';
import useMouvementReduit, { rebondir } from './useMouvementReduit';

const VERRE = 1;
const BOUTEILLE = 1 / WATER_GLASS_L; // 1 L = 4 verres
const VERRES_MAX = 40; // même plafond que le suivi (addEau)
const NUM = { fontVariant: ['tabular-nums'] };
const MARQUE = '@@N@@';

function BoutonEau({ titre, taille, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${titre}, ${taille}`}
      style={s.bouton}
    >
      <Text
        style={s.boutonTitre}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        maxFontSizeMultiplier={MAX_FONT}
      >
        {titre}
      </Text>
      <Text style={s.boutonTaille} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
        {taille}
      </Text>
    </TouchableOpacity>
  );
}

/** Props : verres (bus aujourd'hui), objectif (litres), changer(delta en verres), fmt, t, style. */
const CarteEau = memo(function CarteEau({ verres, objectif, changer, fmt, t, style }) {
  const rangee = useRangeeSens();
  const reduit = useMouvementReduit();
  const echelle = useRef(new Animated.Value(1)).current;
  // Ajouts faits depuis l'ouverture : « Annuler le dernier » retire exactement le dernier (verre ou bouteille).
  // Sans ajout connu (appli rouverte), le lien retire un verre.
  const [ajouts, setAjouts] = useState([]);
  const vise = verresEau(objectif);
  const atteint = vise > 0 && verres >= vise;
  const dernier = ajouts.length ? ajouts[ajouts.length - 1] : 0;

  const ajouter = (n) => {
    const delta = Math.min(n, VERRES_MAX - verres);
    if (delta <= 0) return;
    changer(delta);
    setAjouts((l) => [...l, delta]);
    if (reduit === false) rebondir(echelle, 1.06);
  };
  const retirer = () => {
    if (verres <= 0) return;
    changer(-Math.min(dernier || VERRE, verres));
    setAjouts((l) => l.slice(0, -1));
  };

  const parts = t('muscu.planning_waterOf', { n: MARQUE, goal: fmt(objectif) }).split(MARQUE);
  return (
    <Card style={style}>
      <View style={[s.tete, rangee]}>
        <Text style={s.titre} maxFontSizeMultiplier={MAX_FONT}>
          {t('muscu.planning_water')}
        </Text>
        <Animated.View style={{ transform: [{ scale: echelle }] }}>
          <Text style={[s.valeur, NUM]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            {parts[0] ? <Text style={s.reste}>{parts[0]}</Text> : null}
            {fmt(verres * WATER_GLASS_L, 2)}
            {parts[1] ? <Text style={s.reste}>{parts[1]}</Text> : null}
          </Text>
        </Animated.View>
      </View>
      <View style={s.barre}>
        <Bar
          value={verres}
          max={vise}
          height={14}
          color={atteint ? MARCHE.accent : SOMBRE ? '#3E8FB5' : '#7DC4E8'}
        />
      </View>
      <View style={[s.boutons, rangee]}>
        <BoutonEau
          titre={t('muscu.eau_verre')}
          taille={t('muscu.eau_verreTaille')}
          onPress={() => ajouter(VERRE)}
        />
        <BoutonEau
          titre={t('muscu.eau_bouteille')}
          taille={t('muscu.eau_bouteilleTaille')}
          onPress={() => ajouter(BOUTEILLE)}
        />
      </View>
      {verres > 0 ? (
        <TextLink
          label={dernier ? t('muscu.eau_annuler') : t('muscu.planning_waterLess')}
          onPress={retirer}
          style={s.lien}
        />
      ) : null}
    </Card>
  );
});

export default CarteEau;

const s = creerStyles(() => ({
  tete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titre: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: A.ink },
  valeur: { fontSize: 20, lineHeight: 28, fontWeight: '800', color: A.ink },
  reste: { fontSize: 15, fontWeight: '600', color: A.muted },
  barre: { marginTop: ESPACE.m },
  boutons: { flexDirection: 'row', gap: ESPACE.s, marginTop: ESPACE.m },
  bouton: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    paddingHorizontal: ESPACE.s,
    paddingVertical: ESPACE.s,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boutonTitre: { fontSize: 16, fontWeight: '800', color: MARCHE.surAccent },
  boutonTaille: { fontSize: 13, fontWeight: '600', color: MARCHE.surAccent, marginTop: 1 },
  lien: { marginTop: ESPACE.s },
}));
