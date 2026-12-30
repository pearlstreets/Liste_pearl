// Champs courts partagés par le démarrage de Sport (Onboarding) et le Profil (« Mon profil sport ») : ce que l'on
// veut faire (muscu, yoga ou les deux), femme ou homme, puis âge, taille et poids avec − et + (rester appuyé pour
// avancer vite), sans clavier.
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import RepeatButton from '../../ui/RepeatButton';
import { A } from './kit';
import { ACTIVITES, SEXES } from '../../../lib/menus/muscu';
import { MARCHE, RAYON, ESPACE } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';

/** Bornes des mesures, les mêmes que la fiche (ProfileForm). */
export const BORNES = { age: [14, 100], heightCm: [120, 230], weightKg: [30, 300] };

/** Valeurs affichées tant que la personne n'a rien réglé (elles sont enregistrées si elle compose ainsi). */
export const DEPART = { age: 30, heightCm: 175, weightKg: 70 };

/** Mesure affichée : celle de la personne, sinon la valeur de départ. */
export const mesureAffichee = (vous, cle) => (vous && vous[cle] != null ? vous[cle] : DEPART[cle]);

/** Mesure après un appui sur − (sens -1) ou + (sens 1) : un de plus ou de moins, jamais hors bornes.
 *  Les décimales de la fiche restent (62,5 puis 63,5) : + suivi de − rend toujours la valeur de départ. */
export function mesureSuivante(vous, cle, sens) {
  const n = mesureAffichee(vous, cle);
  const [min, max] = BORNES[cle];
  return Math.min(max, Math.max(min, Math.round((n + sens) * 10) / 10));
}

/** Tout ce qui est à l'écran, valeurs de départ comprises. */
export function vousAffiche(vous) {
  const v = { ...(vous || {}) };
  Object.keys(DEPART).forEach((k) => {
    v[k] = mesureAffichee(v, k);
  });
  return v;
}

const MESURES = [
  ['age', 'muscu.compo_age', 'muscu.compo_unitAns'],
  ['heightCm', 'muscu.compo_taille', 'muscu.compo_unitCm'],
  ['weightKg', 'muscu.compo_poids', 'muscu.compo_unitKg'],
];
const ICONES = { muscu: 'barbell-outline', yoga: 'body-outline', deux: 'swap-horizontal-outline' };

/** Muscu, Yoga ou Les deux : trois boutons côte à côte, celui choisi en vert. `t` : celui des Menus. */
export const ChoixActivite = React.memo(function ChoixActivite({ value, onChange, t, style }) {
  return (
    <View
      style={[s.activites, style]}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('muscu.ac_titre')}
    >
      {ACTIVITES.map((x) => {
        const on = value === x;
        return (
          <Pressable
            key={x}
            onPress={() => onChange(x)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[s.activite, on && s.activiteOn]}
          >
            <Ionicons name={ICONES[x]} size={18} color={on ? MARCHE.surAccent : A.ink} />
            <Text
              style={[s.activiteT, on && { color: MARCHE.surAccent }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              maxFontSizeMultiplier={1.2}
            >
              {t(`muscu.ac_${x}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

/** Femme ou homme : une seule barre à deux choix. */
export function ChoixSexe({ value, onChange, t }) {
  return (
    <View style={s.sexes} accessibilityRole="radiogroup" accessibilityLabel={t('nutri.sex')}>
      {SEXES.map((x) => {
        const on = value === x;
        return (
          <Pressable
            key={x}
            onPress={() => onChange(x)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[s.sexe, on && s.sexeOn]}
          >
            <Text style={[s.sexeT, on && { color: MARCHE.surAccent }]} numberOfLines={1}>
              {t(x === 'f' ? 'nutri.female' : 'nutri.male')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Âge, taille et poids : une ligne chacun, − valeur +. onRegler(cle, sens). vides : « – » tant que rien n'est connu. */
export function Mesures({ vous, onRegler, t, petit = false, vides = false }) {
  return (
    <View style={s.mesures}>
      {MESURES.map(([cle, label, unite], i) => {
        const nom = t(label);
        const inconnue = vides && !(vous && vous[cle] != null);
        const valeur = inconnue ? '–' : String(mesureAffichee(vous, cle));
        const lu = { text: inconnue ? valeur : `${valeur} ${t(unite)}` };
        return (
          <View key={cle} style={[s.mesure, petit && s.mesurePetit, i > 0 && s.mesureTrait]}>
            <Text style={s.mesureNom} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {nom}
            </Text>
            <RepeatButton
              onPress={() => onRegler(cle, -1)}
              onLongAction={() => onRegler(cle, -1)}
              accessibilityLabel={`${nom}, ${t('muscu.sx.less', 'Moins')}`}
              accessibilityValue={lu}
              hitSlop={HIT}
              style={s.pas}
            >
              <Ionicons name="remove" size={20} color={A.ink} />
            </RepeatButton>
            <Text
              style={s.valeur}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              maxFontSizeMultiplier={1.2}
              accessibilityLiveRegion="polite"
            >
              {valeur}
              {inconnue ? null : <Text style={s.unite}> {t(unite)}</Text>}
            </Text>
            <RepeatButton
              onPress={() => onRegler(cle, 1)}
              onLongAction={() => onRegler(cle, 1)}
              accessibilityLabel={`${nom}, ${t('muscu.sx.more', 'Plus')}`}
              accessibilityValue={lu}
              hitSlop={HIT}
              style={s.pas}
            >
              <Ionicons name="add" size={20} color={A.ink} />
            </RepeatButton>
          </View>
        );
      })}
    </View>
  );
}

// Zone de toucher des boutons − et + : 44 points sans déborder sur la ligne voisine.
const HIT = { top: 6, bottom: 6, left: 6, right: 6 };

const s = creerStyles(() => ({
  // Activité : fond blanc et filet fin, vert quand c'est choisi.
  activites: { flexDirection: 'row', marginHorizontal: -4 },
  activite: {
    flex: 1,
    minHeight: 46,
    marginHorizontal: 4,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.bouton,
    backgroundColor: MARCHE.card,
  },
  activiteOn: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  activiteT: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: A.ink, marginLeft: 6 },
  // Sexe : une seule barre à deux choix.
  sexes: {
    flexDirection: 'row',
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.bouton,
    padding: 4,
    marginTop: ESPACE.m,
  },
  sexe: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAYON.bouton - 3,
  },
  sexeOn: { backgroundColor: MARCHE.accent },
  sexeT: { fontSize: 16, fontWeight: '600', color: A.ink },
  // Âge, taille, poids : une carte, une ligne chacun, − valeur +.
  mesures: {
    marginTop: ESPACE.m,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.carte,
    backgroundColor: MARCHE.card,
    paddingHorizontal: ESPACE.m,
  },
  mesure: { flexDirection: 'row', alignItems: 'center', minHeight: 58 },
  mesurePetit: { minHeight: 46 },
  mesureTrait: { borderTopWidth: 1, borderTopColor: MARCHE.border },
  mesureNom: { flex: 1, fontSize: 16, fontWeight: '600', color: A.ink, marginRight: ESPACE.s },
  pas: {
    width: 40,
    height: 40,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: MARCHE.border,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valeur: {
    width: 92,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: A.ink,
    fontVariant: ['tabular-nums'],
  },
  unite: { fontSize: 14, fontWeight: '500', color: selonMode('#5C6058', MARCHE.muted) },
}));
