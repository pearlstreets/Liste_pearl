import React, { useEffect, useRef, useState } from 'react';
import { I18nManager, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { SOMBRE, creerStyles } from '../../ui/apparence';
import { A, MAX_FONT, useRangeeSens } from './kit';

const ZONE = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * Semaines de l'accueil Muscu, une par page (demande du user du 26/12) : on glisse les jours vers la gauche ou la
 * droite, ou on touche une flèche. Le titre dit la semaine affichée ; touché, il ramène à aujourd'hui (onRetour).
 * min, max : première et dernière semaine (0 = en cours) ; semaine : celle affichée ; rendreJours(k) : ses 7 jours.
 */
export default function BandeSemaines({
  semaine,
  min,
  max,
  onChange,
  onRetour,
  rendreJours,
  titre,
  retourLabel,
  avantLabel,
  apresLabel,
}) {
  const rangee = useRangeeSens();
  const inverse = !!rangee || !!I18nManager.isRTL;
  const [largeur, setLargeur] = useState(0);
  const defile = useRef(null);
  // Page réellement à l'écran : évite de redéfiler vers la semaine que le doigt vient d'amener.
  const posee = useRef(semaine);
  // Vrai pendant un glissement au doigt : l'arrêt d'un défilement lancé par une flèche ne change pas la semaine.
  const doigt = useRef(false);
  const n = max - min + 1;
  const xDe = (k) => (inverse ? n - 1 - (k - min) : k - min) * largeur;

  useEffect(() => {
    if (!largeur || posee.current === semaine) return;
    const loin = Math.abs(posee.current - semaine) > 1;
    posee.current = semaine;
    doigt.current = false;
    if (defile.current) defile.current.scrollTo({ x: xDe(semaine), y: 0, animated: !loin });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semaine, largeur]);

  const poser = () => {
    if (defile.current) defile.current.scrollTo({ x: xDe(semaine), y: 0, animated: false });
  };
  const arret = (e) => {
    if (!doigt.current) return;
    doigt.current = false;
    const p = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, largeur));
    const k = Math.max(min, Math.min(max, min + (inverse ? n - 1 - p : p)));
    posee.current = k;
    if (k !== semaine) onChange(k);
  };

  const fleche = (sens, icone, label) => {
    const fin = sens < 0 ? semaine <= min : semaine >= max;
    return (
      <TouchableOpacity
        onPress={() => onChange(semaine + sens)}
        disabled={fin}
        activeOpacity={0.7}
        hitSlop={ZONE}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: fin }}
        style={[s.fleche, fin && s.fin]}
      >
        <Ionicons name={icone} size={18} color={A.ink} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={s.bloc}>
      <View style={[s.tete, rangee]}>
        {fleche(-1, 'chevron-back', avantLabel)}
        <TouchableOpacity
          onPress={onRetour}
          disabled={semaine === 0}
          activeOpacity={0.7}
          hitSlop={ZONE}
          accessibilityRole={semaine === 0 ? 'text' : 'button'}
          accessibilityLabel={semaine === 0 ? titre : `${titre}, ${retourLabel}`}
          style={[s.titreZone, rangee]}
        >
          <Text style={s.titre} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            {titre}
          </Text>
          {semaine !== 0 ? <Ionicons name="arrow-undo-outline" size={15} color={A.muted} /> : null}
        </TouchableOpacity>
        {fleche(1, 'chevron-forward', apresLabel)}
      </View>
      <View onLayout={(e) => setLargeur(Math.round(e.nativeEvent.layout.width))}>
        {largeur ? (
          <ScrollView
            key={`${largeur}-${inverse}`}
            ref={defile}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            directionalLockEnabled
            showsHorizontalScrollIndicator={false}
            // iPhone en arabe : cette position n'est pas retournée par le système (scrollTo l'est) et amenait
            // une page vide ; `poser` suffit alors.
            contentOffset={
              Platform.OS === 'ios' && I18nManager.isRTL ? undefined : { x: xDe(semaine), y: 0 }
            }
            onContentSizeChange={poser}
            onScrollBeginDrag={() => {
              doigt.current = true;
            }}
            onMomentumScrollEnd={arret}
            contentContainerStyle={rangee}
          >
            {Array.from({ length: n }, (_, i) => {
              const k = min + i;
              // Seules la semaine affichée et ses proches voisines sont dessinées.
              return (
                <View key={k} style={[s.jours, rangee, { width: largeur }]}>
                  {Math.abs(k - semaine) <= 2 ? rendreJours(k) : null}
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <View style={[s.jours, rangee]}>{rendreJours(semaine)}</View>
        )}
      </View>
    </View>
  );
}

const s = creerStyles(() => ({
  bloc: { marginTop: 12 },
  tete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  fleche: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SOMBRE ? 'rgba(255,255,255,0.10)' : '#F0F2EE',
  },
  fin: { opacity: 0.35 },
  titreZone: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 6,
    paddingHorizontal: 8,
  },
  titre: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: A.ink },
  jours: { flexDirection: 'row', justifyContent: 'space-between' },
}));
