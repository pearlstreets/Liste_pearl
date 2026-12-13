// Cartes « Plateau sur … » : exercices sans progrès (1RM estimé et volume) depuis au moins 4 séances sur
// 2 à 3 semaines, avec une idée pour relancer (variante, semaine allégée, autre fourchette de répétitions).
// Une carte masquée l'est pour la visite en cours (elle revient si le plateau dure).
import React, { memo, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../ui/IoniconsSens';
import { useMuscu } from '../MuscuContext';
import { A } from '../kit';
import { plateaux } from '../../../../lib/menus/muscuStats';
import { ETATS, ESPACE, RAYON } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import { Titre } from './commun';

const MAX = 3;

function Plateaux({ onOuvrir, journal }) {
  const ctx = useMuscu();
  const { t, today, program, exName } = ctx;
  const log = Array.isArray(journal) ? journal : ctx.log;
  const [caches, setCaches] = useState([]);
  const liste = useMemo(
    () => plateaux(log, { today, place: program && program.place }),
    [log, today, program]
  );
  const vus = liste.filter((p) => !caches.includes(`${p.exId}:${p.depuis}`)).slice(0, MAX);
  if (!vus.length) return null;
  const idee = (p) => {
    if (p.suggestion === 'variante' && p.variante)
      return t('muscu.pg_ideeVariante', {
        exo: exName(p.variante),
        defaultValue: 'Changez de variante quelques semaines, par exemple {{exo}}.',
      });
    if (p.suggestion === 'reps')
      return t(
        'muscu.pg_ideeReps',
        'Changez de fourchette : un peu plus léger, 8 à 12 répétitions, pendant 3 à 4 semaines.'
      );
    return t(
      'muscu.pg_ideeDeload',
      'Faites une semaine allégée (environ 60 % des charges), puis reprenez : la progression repart souvent.'
    );
  };
  return (
    <>
      <Titre>{t('muscu.pg_plateaux', 'À relancer')}</Titre>
      {vus.map((p) => (
        <View key={p.exId} style={s.carte}>
          <TouchableOpacity
            onPress={() => onOuvrir && onOuvrir(p.exId)}
            activeOpacity={0.75}
            accessibilityRole="button"
            style={s.corps}
          >
            <Ionicons
              name="pause-circle-outline"
              size={20}
              color={ETATS.alerte.texte}
              style={s.icone}
            />
            <View style={{ flex: 1 }}>
              <Text style={s.titre} numberOfLines={2}>
                {t('muscu.pg_plateauSur', {
                  exo: exName(p.exId),
                  defaultValue: 'Plateau sur {{exo}}',
                })}
              </Text>
              <Text style={s.meta}>
                {t('muscu.pg_plateauDepuis', {
                  count: p.seances,
                  defaultValue: 'Pas de progrès depuis {{count}} séances',
                })}
              </Text>
              <Text style={s.idee}>{idee(p)}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setCaches((c) => [...c, `${p.exId}:${p.depuis}`])}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('muscu.pg_masquer', 'Masquer')}
            style={s.fermer}
          >
            <Ionicons name="close" size={18} color={A.faint} />
          </TouchableOpacity>
        </View>
      ))}
    </>
  );
}

export default memo(Plateaux);

const s = creerStyles(() => ({
  carte: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: ETATS.alerte.fond,
    borderRadius: RAYON.petit,
    paddingVertical: ESPACE.m,
    paddingStart: ESPACE.m,
    paddingEnd: ESPACE.s,
    marginBottom: ESPACE.s,
  },
  corps: { flex: 1, flexDirection: 'row', alignItems: 'flex-start' },
  icone: { marginEnd: ESPACE.s, marginTop: 1 },
  titre: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: A.ink },
  meta: { fontSize: 13, color: A.muted, marginTop: 2 },
  idee: { fontSize: 13, lineHeight: 18, color: A.ink, marginTop: ESPACE.xs },
  fermer: { padding: ESPACE.xs },
}));
