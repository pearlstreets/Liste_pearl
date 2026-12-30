// Carte repliée « Importer et partager » en bas du volet Progrès : import Strong / Hevy et partage du
// programme en texte (feuille de partage du téléphone : rien ne part sans votre choix).
import React, { memo, useCallback, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../../ui/IoniconsSens';
import { useMuscu } from '../MuscuContext';
import { A, Card, Row } from '../kit';
import { texteProgramme } from '../../../../lib/menus/muscuStats';
import { activiteDe } from '../../../../lib/menus/muscuTraining';
import { exerciseById } from '../../../../lib/menus/muscuExercises';
import { plageDuree } from '../../../../lib/menus/muscuDuree';
import { ESPACE } from '../../../ui/marche';
import { creerStyles } from '../../../ui/apparence';
import { partagerTexte } from './commun';

/** Titre du partage selon l'activité du programme (musculation, yoga, les deux). */
const titreProg = (program) => {
  const a = activiteDe(program);
  return a === 'yoga' ? 'muscu.ac_partYoga' : a === 'deux' ? 'muscu.ac_partDeux' : 'muscu.pg_partProgTitre';
};

/** Texte du programme prêt à partager (titre, journées, exercices « 3 x 8-12 »), '' sans programme. */
export function useTexteProgramme() {
  const { t, program, exName, dayName } = useMuscu();
  return useCallback(
    () =>
      texteProgramme(program, {
        titre: t(titreProg(program), 'Mon programme de musculation'),
        exName,
        dayName,
        reps: (x) => {
          const ex = exerciseById(x.exId);
          return ex && ex.unit === 'sec' && x.repsMax ? plageDuree(t, x.repsMin || x.repsMax, x.repsMax) : '';
        },
        ligne: (n, reps) => t('muscu.pg_partLigne', { n, reps, defaultValue: '{{n}} x {{reps}}' }),
        signature: t('share.signature'),
      }),
    [t, program, exName, dayName]
  );
}

/** onImporter : ouvre l'import Strong / Hevy (null = ligne cachée, ex. journal vide où l'import est déjà proposé). */
function Outils({ onImporter }) {
  const { t, program, lecture } = useMuscu();
  const [ouvert, setOuvert] = useState(false);
  const texteProg = useTexteProgramme();
  const partagerProg = useCallback(() => {
    partagerTexte(texteProg(), t(titreProg(program), 'Mon programme de musculation'));
  }, [texteProg, t]);
  return (
    <Card style={s.carte}>
      <TouchableOpacity
        onPress={() => setOuvert((v) => !v)}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        style={s.tete}
      >
        <Text style={s.titre}>{t('muscu.pg_outils', 'Importer et partager')}</Text>
        <Ionicons name={ouvert ? 'chevron-up' : 'chevron-down'} size={20} color={A.muted} />
      </TouchableOpacity>
      {ouvert ? (
        <View style={{ marginTop: ESPACE.s }}>
          {lecture || !onImporter ? null : (
            <Row
              icon="download-outline"
              title={t('muscu.pg_impTitre', 'Importer depuis Strong ou Hevy')}
              subtitle={t('muscu.pg_impSous', 'Fichier CSV exporté par l’app')}
              onPress={onImporter}
            />
          )}
          {program ? (
            <Row
              icon="share-outline"
              title={t('muscu.pg_partProg', 'Partager mon programme')}
              subtitle={t('muscu.pg_partSous', 'En texte, par message ou e-mail')}
              onPress={partagerProg}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

export default memo(Outils);

const s = creerStyles(() => ({
  carte: { marginTop: ESPACE.xl, paddingVertical: ESPACE.l, paddingHorizontal: ESPACE.l },
  tete: { flexDirection: 'row', alignItems: 'center' },
  titre: { flex: 1, fontSize: 16, fontWeight: '700', color: A.ink },
}));
