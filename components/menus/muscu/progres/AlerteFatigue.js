// Alerte de fatigue avant une séance : muscles de la séance encore mal récupérés (principaux sous 80 %,
// aidants sous 50 %). Rien n'est affiché quand tout est prêt. Réutilisable (séance, programme) :
//   <AlerteFatigue plan={journéeOuSéance} />            plan = { exercises: [{ exId }] }
//   props facultatives : compact (une ligne, avec le pourcentage du muscle le moins récupéré), onPress (rend l'alerte touchable), style, journal et recovery
//   (journal et état de récupération déjà calculés ; par défaut ceux du contexte Muscu).
// La logique pure est fatigueAvantSeance(plan, log, { nowMs, recovery }) dans lib/menus/muscuStats.js.
import React, { memo, useMemo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../ui/IoniconsSens';
import { useMuscu } from '../MuscuContext';
import { A } from '../kit';
import { fatigueAvantSeance } from '../../../../lib/menus/muscuStats';
import { ETATS, ESPACE, RAYON } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';

export { fatigueAvantSeance };

function AlerteFatigue({ plan, compact, onPress, style, journal, recovery: recIn }) {
  const ctx = useMuscu() || {};
  const { t, muscleName } = ctx;
  const log = Array.isArray(journal) ? journal : ctx.log;
  const recovery = recIn && typeof recIn === 'object' ? recIn : ctx.recovery;
  const r = useMemo(
    () => fatigueAvantSeance(plan, log, { recovery: recovery || undefined }),
    [plan, log, recovery]
  );
  if (!t || r.niveau === 'ok' || !r.muscles.length) return null;
  const fort = r.niveau === 'fatigue';
  const noms = r.muscles
    .slice(0, 3)
    .map((m) => muscleName(m.muscle))
    .join(', ');
  const pire = r.muscles[0];
  const titre = t(fort ? 'muscu.pg_fatigueFort' : 'muscu.pg_fatigueMoyen', {
    muscles: noms,
    count: Math.min(3, r.muscles.length),
    defaultValue: fort ? '{{muscles}} encore fatigués' : '{{muscles}} pas tout à fait récupérés',
  });
  const detail = t('muscu.pg_fatigueDetail', {
    pct: Math.round(pire.pct * 100),
    h: pire.hoursLeft,
    defaultValue:
      'Récupéré à {{pct}} %, encore environ {{h}} h. Allégez les charges ou gardez ces muscles pour plus tard.',
  });
  // Une ligne : le muscle le moins récupéré avec son pourcentage (« Quadriceps encore fatigués (60 %) »).
  // (Pourcentage au format de la langue, libellé existant de la carte de récupération.)
  const ligne = compact
    ? `${titre} (${t('muscu.av_st_pct', { n: Math.round(pire.pct * 100), defaultValue: '{{n}} %' })})`
    : titre;
  const couleur = fort ? ETATS.erreur : ETATS.alerte;
  const corps = (
    <View
      style={[s.boite, { backgroundColor: couleur.fond }, style]}
      accessible
      accessibilityRole={onPress ? 'button' : 'alert'}
      accessibilityLabel={compact ? ligne : `${titre}. ${detail}`}
    >
      <Ionicons name="battery-half-outline" size={18} color={couleur.texte} style={s.icone} />
      <View style={{ flex: 1 }}>
        <Text style={[s.titre, { color: couleur.texte }]} numberOfLines={compact ? 1 : 2}>
          {ligne}
        </Text>
        {compact ? null : <Text style={s.detail}>{detail}</Text>}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={18} color={couleur.texte} /> : null}
    </View>
  );
  if (!onPress) return corps;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8}>
      {corps}
    </TouchableOpacity>
  );
}

export default memo(AlerteFatigue);

const s = creerStyles(() => ({
  boite: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: RAYON.petit,
    paddingVertical: ESPACE.m,
    paddingHorizontal: ESPACE.m,
  },
  icone: { marginEnd: ESPACE.s, marginTop: 1 },
  titre: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  detail: { fontSize: 13, lineHeight: 18, color: A.ink, marginTop: 2 },
}));
