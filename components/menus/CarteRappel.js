// Petite carte « Un rappel ? » posée dans l'écran de fin (bilan de séance, fin de cuisine), une seule fois par
// appareil. La demande du téléphone ne part qu'après « Oui » ; le rappel reste modifiable dans les Réglages.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MARCHE, RAYON, TAILLES, TYPO, ESPACE } from '../ui/marche';
import { creerStyles } from '../ui/apparence';
import TexteEquilibre from '../ui/TexteEquilibre';
import { Cascade } from '../ui/anim';
import { succes } from '../../lib/natif/haptique';
import { REGLAGE_RAPPEL } from '../../lib/menus/rappelPropose';
import { rappelAProposer, noterRappelPropose } from '../../services/rappelPropose';
import { requestMenuReminderPermission } from '../../services/menuReminders';
import { useMenus } from './MenusContext';
import { useRangeeSens } from './muscu/kit';
import { CREME, SECOND, CARTE, CONTOUR } from './cuisine/ui';
import useT from './useT';

/** type : 'seance' ou 'repas'. actif : faux tant qu'une fête est possible. sombre : écran de cuisine. */
export default function CarteRappel({ type, actif, sombre, style }) {
  const t = useT();
  const { updateReminders } = useMenus();
  const rangee = useRangeeSens();
  const [etat, setEtat] = useState('cachee'); // cachee, question, activee
  const repondu = useRef(false);

  useEffect(() => {
    if (!actif) return undefined;
    let vivant = true;
    rappelAProposer(type).then((ok) => {
      if (!vivant || !ok) return;
      noterRappelPropose();
      setEtat('question');
    });
    return () => {
      vivant = false;
    };
  }, [actif, type]);

  const oui = async () => {
    if (repondu.current) return;
    repondu.current = true;
    try {
      const p = await requestMenuReminderPermission();
      if (!p.granted) {
        setEtat('cachee');
        return;
      }
      await updateReminders(REGLAGE_RAPPEL[type], { on: true });
      succes();
      setEtat('activee');
    } catch {
      setEtat('cachee');
    }
  };
  const non = () => {
    if (repondu.current) return;
    repondu.current = true;
    setEtat('cachee');
  };

  if (etat === 'cachee') return null;
  const encre = { color: sombre ? CREME : MARCHE.ink };
  const discret = { color: sombre ? SECOND : MARCHE.muted };
  const bouton = (label, onPress) => (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={[s.bouton, { borderColor: sombre ? CONTOUR : MARCHE.borderInput }]}
    >
      <Text style={[s.boutonTxt, encre]}>{label}</Text>
    </TouchableOpacity>
  );
  return (
    <Cascade
      style={[
        s.carte,
        {
          backgroundColor: sombre ? CARTE : MARCHE.card,
          borderColor: sombre ? CARTE : MARCHE.border,
        },
        style,
      ]}
    >
      {etat === 'activee' ? (
        <View accessibilityLiveRegion="polite">
          <TexteEquilibre style={[s.titre, encre]}>
            {t('reminders.proposeOk', 'Rappel activé')}
          </TexteEquilibre>
          <TexteEquilibre style={[s.detail, discret]}>
            {t('reminders.proposeOkAide', 'Modifiable à tout moment dans les Réglages')}
          </TexteEquilibre>
        </View>
      ) : (
        <>
          <TexteEquilibre style={[s.titre, encre]}>
            {type === 'seance'
              ? t('reminders.proposeSeance', 'Un rappel les jours de séance ?')
              : t('reminders.proposeRepas', 'Un rappel pour préparer le repas ?')}
          </TexteEquilibre>
          <TexteEquilibre style={[s.detail, discret]}>
            {type === 'seance'
              ? t('reminders.proposeSeanceAide', 'Avant votre heure habituelle')
              : t('reminders.proposeRepasAide', "La veille à 19 h, si un plat se prépare à l'avance")}
          </TexteEquilibre>
          <View style={[s.boutons, rangee]}>
            {bouton(t('reminders.proposeNon', 'Non merci'), non)}
            {bouton(t('reminders.proposeOui', 'Oui'), oui)}
          </View>
        </>
      )}
    </Cascade>
  );
}

const s = creerStyles(() => ({
  carte: {
    marginTop: ESPACE.m,
    padding: ESPACE.l,
    borderRadius: RAYON.carte,
    borderWidth: 1,
  },
  titre: { fontSize: 16, lineHeight: 22, fontWeight: '700', textAlign: 'center' },
  detail: { ...TYPO.detail, textAlign: 'center', marginTop: ESPACE.xs },
  boutons: { flexDirection: 'row', columnGap: ESPACE.s, marginTop: ESPACE.m },
  // Les deux réponses ont exactement le même bouton.
  bouton: {
    flex: 1,
    minHeight: TAILLES.boutonPetit,
    paddingVertical: ESPACE.s,
    paddingHorizontal: ESPACE.s,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton,
    borderWidth: 1,
  },
  boutonTxt: { ...TYPO.boutonPetit, textAlign: 'center' },
}));
