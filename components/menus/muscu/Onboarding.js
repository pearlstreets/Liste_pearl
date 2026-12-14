// Démarrage de la section Muscu en un seul écran : objectif, lieu et séances par semaine, déjà pré-choisis
// (ceux de la fiche, sinon Prendre du muscle, En salle, 4 séances) pour qu'un seul appui sur « C'est parti »
// suffise. Le reste garde les valeurs de la fiche (muscles : tout le corps ; matériel de la maison : celui de
// la fiche). Sexe, âge, taille et poids ne sont plus demandés ici : ils se renseignent dans les réglages
// (Profil), la nutrition invite à le faire. « C'est parti » renvoie la fiche à créer à MuscuScreen (onFinish).
import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, ScreenTitle, RoundChoice, BlackButton } from './kit';
import { LIEUX, COUT_LIEU, lieuAffiche, choisirLieu } from '../../../lib/menus/sport';
import { useSportPrefs } from './MaterielManquant';
import { MARCHE, RAYON, TAILLES, ESPACE } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';

const GOALS = ['masse', 'seche', 'recompo', 'maintien'];
// 1 à 7 séances : 7 ronds de 42 pt tiennent sur une ligne à 375 pt (335 pt utiles, environ 7 pt entre deux).
const DAYS = [1, 2, 3, 4, 5, 6, 7];

/**
 * Hauteur dont le bas de l'écran de démarrage est caché par le clavier (0 sans recouvrement).
 * viewBottom et keyboardTop sont en points dans la fenêtre.
 */
export function keyboardLift(viewBottom, keyboardTop) {
  if (!Number.isFinite(viewBottom) || !Number.isFinite(keyboardTop)) return 0;
  return Math.max(0, Math.round(viewBottom - keyboardTop));
}

/**
 * Défilement à faire pour voir en entier le champ [top, bottom] (positions dans le contenu) dans une zone
 * visible de viewH points défilée de offset : null s'il est déjà visible. Un champ plus haut que la zone
 * est montré par son haut.
 */
export function scrollToShow(top, bottom, offset, viewH, margin = 12) {
  if (![top, bottom, offset, viewH].every(Number.isFinite) || viewH <= 0) return null;
  if (top - margin < offset) return Math.max(0, top - margin);
  if (bottom + margin > offset + viewH)
    return Math.max(0, Math.min(top - margin, bottom + margin - viewH));
  return null;
}

/**
 * Carte de choix compacte (deux par ligne) : titre, sous-titre et, pour le lieu, son coût. Fond vert quand
 * elle est choisie.
 */
function OnbChoice({ title, subtitle, tag, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [s.choice, selected ? s.choiceShadowOn : s.choiceShadow, pressed && s.choiceAppui]}
    >
      <View style={[s.choiceClip, selected ? s.choiceClipOn : s.choiceClipOff]}>
        <View style={[s.choiceIn, selected ? s.choiceInOn : s.choiceInOff]}>
          <View style={s.choiceTop}>
            <Text
              style={[s.choiceT, selected && { color: MARCHE.surAccent }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {title}
            </Text>
            <View style={[s.dot, selected && s.dotOn]}>
              {selected ? <Ionicons name="checkmark" size={14} color="#DAF25C" /> : null}
            </View>
          </View>
          {subtitle ? (
            <Text
              style={[s.choiceSub, selected && { color: MARCHE.surAccent, opacity: 0.7 }]}
              numberOfLines={2}
            >
              {tag ? `${subtitle} · ${tag}` : subtitle}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function Onboarding({ onFinish }) {
  const { profile, t } = useMuscu();
  const [goal, setGoal] = useState(profile.goal || 'masse');
  const [sport, patchSport] = useSportPrefs();
  // Lieu touché ; sinon celui de la fiche (l'extérieur se lit dans les préférences sport).
  const [lieuChoisi, setLieu] = useState(null);
  const lieu = lieuChoisi || lieuAffiche(profile.place || 'salle', sport);
  const place = choisirLieu(lieu).place;
  const [days, setDays] = useState(DAYS.includes(profile.trainDays) ? profile.trainDays : 4);

  // Muscles prioritaires, matériel de la maison et mesures : ceux de la fiche, inchangés.
  const finish = () => {
    const patch = { goal, goalChosen: true, place, trainDays: days, trainWeekdays: null };
    if (place === 'mixte') patch.gymDays = Math.max(1, Math.min(profile.gymDays || 2, days));
    patchSport({ lieu: choisirLieu(lieu).lieu });
    onFinish(patch);
  };

  return (
    <View style={s.fill}>
      <ScrollView
        style={s.fill}
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        <ScreenTitle small style={s.title} title={t('muscu.av_hub_goalTitle')} />
        <View style={s.grid}>
          {GOALS.map((g) => (
            <OnbChoice
              key={g}
              title={t(`muscu.av_hub_goal_${g}`)}
              subtitle={t(`muscu.av_hub_goalSub_${g}`)}
              selected={goal === g}
              onPress={() => setGoal(g)}
            />
          ))}
        </View>

        <Text style={[s.lbl, { marginTop: ESPACE.m }]}>{t('muscu.av_hub_whereTitle')}</Text>
        <View style={s.grid}>
          {LIEUX.map((p) => (
            <OnbChoice
              key={p}
              title={t(
                p === 'exterieur' ? 'muscu.sp_lieu_exterieurCourt' : `muscu.av_hub_place_${p}`
              )}
              subtitle={t(
                p === 'exterieur' ? 'muscu.sp_lieu_exterieurSub' : `muscu.av_hub_placeSub_${p}`
              )}
              tag={t(`muscu.sp_cout_${COUT_LIEU[p]}`)}
              selected={lieu === p}
              onPress={() => setLieu(p)}
            />
          ))}
        </View>

        <Text style={[s.lbl, { marginTop: ESPACE.m }]}>{t('muscu.av_hub_perWeek')}</Text>
        <View style={s.nums}>
          {DAYS.map((n) => (
            <RoundChoice
              key={n}
              size={42}
              label={String(n)}
              selected={days === n}
              onPress={() => setDays(n)}
            />
          ))}
        </View>
      </ScrollView>

      <View style={s.foot}>
        <BlackButton label={t('muscu.av_hub_start')} onPress={finish} />
      </View>
    </View>
  );
}

// Espace sous le bouton du bas (la barre d'onglets est en dessous, hors de l'écran Muscu).
const FOOT_PAD = 12;

const s = creerStyles(() => ({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.m },
  title: { marginTop: ESPACE.m },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: ESPACE.m,
  },
  choice: {
    width: '48.5%',
    borderRadius: RAYON.carte,
    backgroundColor: MARCHE.card,
    marginBottom: ESPACE.s,
  },
  // Ombre nette et régulière autour de la carte non choisie (14/12).
  choiceShadow: {
    shadowColor: '#141610',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  choiceShadowOn: {
    shadowColor: A.greenDark,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 9 },
    elevation: 4,
  },
  // flex 1 : la couleur du choix remplit toute la carte quand sa voisine de rangée est plus haute.
  // Cartes de choix (14/12) : la bordure est prise sur la marge intérieure, la carte garde sa taille.
  choiceClip: { flex: 1, borderRadius: RAYON.carte, overflow: 'hidden' },
  // Non choisie : fond blanc (carte), fin contour 1 px.
  choiceClipOff: { backgroundColor: MARCHE.card, borderWidth: 1, borderColor: selonMode('#E9EAE5', MARCHE.border) },
  // Choisie : fond vert citron gardé + bordure 2 px noire.
  choiceClipOn: { backgroundColor: MARCHE.accent, borderWidth: 2, borderColor: '#141610' },
  choiceAppui: { transform: [{ scale: 0.98 }] },
  choiceIn: { minHeight: 78 },
  choiceInOff: { minHeight: 78 - 2, paddingHorizontal: ESPACE.m - 1, paddingVertical: ESPACE.m - 1 },
  choiceInOn: { minHeight: 78 - 4, paddingHorizontal: ESPACE.m - 2, paddingVertical: ESPACE.m - 2 },
  choiceTop: { flexDirection: 'row', alignItems: 'center' },
  choiceT: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: selonMode('#141610', MARCHE.ink),
  },
  choiceSub: { fontSize: 13, lineHeight: 17, fontWeight: '500', color: selonMode('#5C6058', MARCHE.muted), marginTop: 3 },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: selonMode('#B8BBB0', MARCHE.caseVide),
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  // Choisi (14/12) : rond plein noir, coche vert citron (lisible sur le fond vert citron, clair et sombre).
  dotOn: { backgroundColor: '#141610', borderColor: '#141610' },
  lbl: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2, color: A.ink },
  nums: { flexDirection: 'row', justifyContent: 'space-between', marginTop: ESPACE.m },
  foot: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.m, paddingBottom: FOOT_PAD },
}));
