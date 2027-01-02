// Liste partagée : « Je pars faire les courses », puis « J'ai fini les courses ». Un appui prévient les autres ;
// le résultat s'écrit sous le bouton. Monté seulement si une autre personne a accès à la liste (ListScreen).
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../components/ui/IoniconsSens';
import { MARCHE, TAILLES, TYPO, RAYON } from '../../components/ui/marche';
import { THEME } from '../../components/commun/theme';
import { creerStyles } from '../../components/ui/apparence';
import TexteEquilibre from '../../components/ui/TexteEquilibre';
import { succes } from '../../lib/natif/haptique';
import { departEnCours, signalerCourses, DUREE_PRESENCE_MS } from '../../services/presenceCourses';

const MESSAGE_MS = 6000;

/** liste : MA_LISTE ou l'id du propriétaire (donner la même valeur en `key` : chaque liste a son état). */
export default function PresenceCourses({ t, liste }) {
  const [depart, setDepart] = useState(undefined); // undefined = pas encore lu, null = pas parti
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState(null); // clé de foyerCourses
  const verrou = useRef(false);
  const vivant = useRef(true);

  useEffect(() => {
    vivant.current = true;
    const relire = () =>
      departEnCours(liste).then((at) => {
        if (vivant.current && !verrou.current) setDepart(at);
      });
    relire();
    const sub = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') relire();
    });
    return () => {
      vivant.current = false;
      sub.remove();
    };
  }, [liste]);

  // Deux heures passées, écran resté ouvert : le bouton de départ revient.
  useEffect(() => {
    if (!depart) return undefined;
    const tm = setTimeout(() => setDepart(null), Math.max(0, depart + DUREE_PRESENCE_MS - Date.now()));
    return () => clearTimeout(tm);
  }, [depart]);

  useEffect(() => {
    if (!message) return undefined;
    const tm = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(tm);
  }, [message]);

  if (depart === undefined) return null;

  const appuyer = async () => {
    if (verrou.current) return;
    verrou.current = true;
    setOccupe(true);
    setMessage(null);
    const r = await signalerCourses(liste, depart ? 'fini' : 'depart');
    verrou.current = false;
    if (!vivant.current) return;
    setOccupe(false);
    if (r.ok) {
      setDepart(r.at);
      succes();
      setMessage(r.prevenus > 0 ? 'prevenus' : 'note');
    } else setMessage(r.raison);
  };

  return (
    <View style={s.zone}>
      <TouchableOpacity
        onPress={appuyer}
        disabled={occupe}
        activeOpacity={0.7}
        style={s.bouton}
        accessibilityRole="button"
        accessibilityState={{ busy: occupe, disabled: occupe }}
      >
        {occupe ? (
          <ActivityIndicator size="small" color={THEME.ink} />
        ) : (
          <Ionicons name={depart ? 'checkmark' : 'cart-outline'} size={18} color={THEME.ink} />
        )}
        <Text style={s.txt} numberOfLines={2}>
          {t(depart ? 'foyerCourses.finir' : 'foyerCourses.partir')}
        </Text>
      </TouchableOpacity>
      {message ? (
        <View accessibilityLiveRegion="polite">
          <TexteEquilibre style={s.message}>{t(`foyerCourses.${message}`)}</TexteEquilibre>
        </View>
      ) : null}
    </View>
  );
}

const s = creerStyles(() => ({
  zone: { paddingHorizontal: TAILLES.marge, paddingTop: 12 },
  bouton: {
    minHeight: TAILLES.boutonPetit,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: THEME.borderInput,
    backgroundColor: THEME.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  txt: { ...TYPO.boutonPetit, color: THEME.ink, marginStart: 8, flexShrink: 1, textAlign: 'center' },
  message: { ...TYPO.detail, color: MARCHE.muted, textAlign: 'center', marginTop: 8 },
}));
