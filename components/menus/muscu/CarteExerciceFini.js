// Carte « Exercice terminé » de l'écran de séance portrait : montrée pendant le repos qui suit la dernière
// série d'un exercice (« Rowing inversé 5 × 6 »), avec « Partager » (feuille de partage du système via
// ShareLink, même texte que les autres partages Muscu : phrase, lien de l'app dans les stores, signature).
import React, { memo } from 'react';
import { Platform, Text, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import ShareLink from '../ShareLink';
import { A, Card, MARCHE } from './kit';
import { ESPACE, TYPO } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { progressShareText } from '../../../lib/menus/partage';
import { texteDuree } from '../../../lib/menus/muscuDuree';
import { STORE } from './SoundPills';

/** « 5 × 6 », « 3 × 45 s » : séries faites × répétitions (ou secondes) de la dernière. */
export function detailExerciceFini(t, x, ex) {
  const faites = (x && Array.isArray(x.sets) ? x.sets : []).filter((st) => st && st.done);
  if (!faites.length) return '';
  const reps = faites[faites.length - 1].reps;
  const r = ex && ex.unit === 'sec' ? texteDuree(t, reps) : String(reps);
  return `${faites.length} × ${r}`;
}

/** Texte partagé : phrase, lien de l'app (store de l'appareil), signature. */
export function messageExerciceFini(t, nom, detail) {
  return progressShareText({
    message: t('muscu.sx.fini_msg', { exercise: nom, detail }),
    link: STORE[Platform.OS] || STORE.ios,
    signature: t('share.signature'),
  });
}

export default memo(function CarteExerciceFini({ nom, detail, t }) {
  if (!nom || !detail) return null;
  return (
    <Card style={s.carte}>
      <View style={s.haut}>
        <View style={s.rond}>
          <Ionicons name="trophy" size={18} color={MARCHE.surAccent} />
        </View>
        <Text style={s.titre} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {t('muscu.sx.fini_titre')}
        </Text>
      </View>
      <Text style={s.nom} numberOfLines={2} maxFontSizeMultiplier={1.2}>
        {`${nom} ${detail}`}
      </Text>
      <ShareLink
        label={t('muscu.sx.partager')}
        message={messageExerciceFini(t, nom, detail)}
        etape="partage_sport"
        style={s.partager}
      />
    </Card>
  );
});

const s = creerStyles(() => ({
  carte: { marginBottom: ESPACE.m },
  haut: { flexDirection: 'row', alignItems: 'center' },
  rond: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: MARCHE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ESPACE.s,
  },
  titre: { ...TYPO.boutonPetit, color: A.greenText },
  nom: { marginTop: ESPACE.s, fontSize: 22, lineHeight: 27, fontWeight: '800', color: A.ink },
  partager: { alignSelf: 'flex-start', minHeight: 44, marginTop: ESPACE.xs },
}));
