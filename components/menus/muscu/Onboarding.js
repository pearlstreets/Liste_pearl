// Démarrage de la section Muscu en un seul écran, plus un second facultatif.
// 1. Objectif, lieu et séances par semaine, déjà pré-choisis (ceux de la fiche, sinon Prendre du muscle, En
//    salle, 4 séances) : « Voir mon programme » compose tout de suite, un lien ouvre l'écran facultatif.
// 2. Facultatif, « Vous » : sexe, âge, taille, poids et niveau, pré-remplis depuis la fiche (mêmes bornes que
//    ProfileForm).
//    « Composer mon programme » s'active quand les quatre mesures sont valides, « Passer » garde la fiche.
// 3. CompositionProgramme : animation plein écran du programme qui se compose, puis onFinish(patch) une
//    seule fois. Muscles prioritaires et matériel de la maison restent ceux de la fiche.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, Keyboard, Platform, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import { A, ScreenTitle, RoundChoice, BlackButton, TextLink, ProgressSegments, a11yLabel } from './kit';
import { NumField } from './ProfileForm';
import CompositionProgramme from './CompositionProgramme';
import { SEXES, LEVELS, currentWeight } from '../../../lib/menus/muscu';
import { LIEUX, COUT_LIEU, lieuAffiche, choisirLieu } from '../../../lib/menus/sport';
import { useSportPrefs } from './MaterielManquant';
import { MARCHE, RAYON, TAILLES, ESPACE, rondNav, ICONE_NAV } from '../../ui/marche';
import { creerStyles, selonMode } from '../../ui/apparence';

const GOALS = ['masse', 'seche', 'recompo', 'maintien'];
// 1 à 7 séances : 7 ronds de 42 pt tiennent sur une ligne à 375 pt (335 pt utiles, environ 7 pt entre deux).
const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Étapes du démarrage : objectif et lieu, vous, composition animée. */
export const ETAPES = ['base', 'vous', 'compo'];
/** Étape précédente (jamais avant la première). */
export const etapePrecedente = (i) => Math.max(0, (Number(i) || 0) - 1);

/** Bornes des mesures, les mêmes que la fiche (ProfileForm). */
export const BORNES = { age: [14, 100], heightCm: [120, 230], weightKg: [30, 300] };
const dansBornes = (n, [min, max]) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;

/** Les quatre mesures (sexe, âge, taille, poids) sont-elles valides ? Même règle que la fiche (stepOk 'you'). */
export function mesuresValides(v) {
  if (!v || !SEXES.includes(v.sex)) return false;
  return (
    dansBornes(v.age, BORNES.age) &&
    dansBornes(v.heightCm, BORNES.heightCm) &&
    dansBornes(v.weightKg, BORNES.weightKg)
  );
}

/**
 * Fiche à créer : celle de la première étape, plus le niveau et chaque mesure valide de l'étape « Vous »
 * (une mesure absente ou hors bornes n'écrase pas la fiche).
 */
export function patchComplet(base, vous) {
  const patch = { ...(base || {}) };
  const v = vous || {};
  if (LEVELS.includes(v.level)) patch.level = v.level;
  if (SEXES.includes(v.sex)) patch.sex = v.sex;
  Object.keys(BORNES).forEach((k) => {
    if (dansBornes(v[k], BORNES[k])) patch[k] = v[k];
  });
  return patch;
}

/** Valeurs de départ de l'étape « Vous » d'après la fiche (poids : la dernière pesée s'il y en a une). */
export function vousDepuisFiche(profile) {
  const p = profile || {};
  let poids = null;
  try {
    poids = currentWeight(p);
  } catch {
    poids = p.weightKg;
  }
  const garde = (n, b) => (dansBornes(n, b) ? n : null);
  return {
    sex: SEXES.includes(p.sex) ? p.sex : null,
    age: garde(p.age, BORNES.age),
    heightCm: garde(p.heightCm, BORNES.heightCm),
    weightKg: garde(poids, BORNES.weightKg),
    level: LEVELS.includes(p.level) ? p.level : 'debutant',
  };
}

// Exemples dans les champs vides (des nombres, pas de texte).
const EXEMPLE = { age: '30', heightCm: '175', weightKg: '70' };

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
function OnbChoice({ title, subtitle, tag, selected, onPress, wide }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [s.choice, wide && s.choiceWide, s.choiceShadow, pressed && s.choiceAppui]}
    >
      <View style={[s.choiceClip, selected ? s.choiceClipOn : s.choiceClipOff]}>
        <View style={[s.choiceIn, s.choiceInBord, wide && s.choiceInWide]}>
          <View style={s.choiceTop}>
            <Text
              style={[s.choiceT, selected && { color: MARCHE.surAccent }]}
              numberOfLines={2}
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
  const mu = useMuscu();
  const { profile, t } = mu;
  const [etape, setEtape] = useState(0);
  const [goal, setGoal] = useState(profile.goal || 'masse');
  const [sport, patchSport] = useSportPrefs();
  // Lieu touché ; sinon celui de la fiche (l'extérieur se lit dans les préférences sport).
  const [lieuChoisi, setLieu] = useState(null);
  const lieu = lieuChoisi || lieuAffiche(profile.place || 'salle', sport);
  const place = choisirLieu(lieu).place;
  const [days, setDays] = useState(DAYS.includes(profile.trainDays) ? profile.trainDays : 4);
  const [vous, setVous] = useState(() => vousDepuisFiche(profile));
  const patchVous = (x) => setVous((v) => ({ ...v, ...x }));
  // Patch figé au lancement de la composition (l'animation le rend tel quel à la fin).
  const [patchFinal, setPatchFinal] = useState(null);
  const fini = useRef(false);

  // Clavier (étape « Vous ») : le bas de l'écran remonte au-dessus du clavier et la rangée des mesures défile
  // pour rester visible.
  const racine = useRef(null);
  const defil = useRef(null);
  const [lift, setLift] = useState(0);
  const liftRef = useRef(0);
  const offset = useRef(0);
  const hauteurPleine = useRef(0);
  const rangee = useRef(null);
  const minuteur = useRef(null);
  liftRef.current = lift;

  useEffect(() => {
    if (ETAPES[etape] !== 'vous') return undefined;
    const ios = Platform.OS === 'ios';
    const montre = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      const haut = e && e.endCoordinates ? e.endCoordinates.screenY : NaN;
      const node = racine.current;
      if (!node || typeof node.measureInWindow !== 'function') return;
      node.measureInWindow((x, y, w, h) => {
        const l = keyboardLift(y + h, haut);
        setLift(l);
        const r = rangee.current;
        if (!r) return;
        const vers = scrollToShow(r.top, r.bottom, offset.current, hauteurPleine.current - l);
        if (vers == null) return;
        clearTimeout(minuteur.current);
        minuteur.current = setTimeout(() => {
          if (defil.current) defil.current.scrollTo({ y: vers, animated: true });
        }, 60);
      });
    });
    const cache = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setLift(0));
    return () => {
      montre.remove();
      cache.remove();
      clearTimeout(minuteur.current);
      setLift(0);
    };
  }, [etape]);

  const base = () => {
    const patch = { goal, goalChosen: true, place, trainDays: days, trainWeekdays: null };
    if (place === 'mixte') patch.gymDays = Math.max(1, Math.min(profile.gymDays || 2, days));
    return patch;
  };

  const composer = () => {
    Keyboard.dismiss();
    setPatchFinal(patchComplet(base(), vous));
    setEtape(2);
  };

  // Fin de l'animation : une seule fois. Poids changé alors que des pesées existent : il devient la pesée du
  // jour, comme dans la fiche, pour que toute l'app suive la valeur saisie.
  const terminer = () => {
    if (fini.current || !patchFinal) return;
    fini.current = true;
    patchSport({ lieu: choisirLieu(lieu).lieu });
    const pesees = Array.isArray(profile.weights) ? profile.weights : [];
    const avant = vousDepuisFiche(profile).weightKg;
    if (
      pesees.length &&
      patchFinal.weightKg != null &&
      patchFinal.weightKg !== avant &&
      typeof mu.addWeighIn === 'function'
    ) {
      mu.addWeighIn(patchFinal.weightKg);
    }
    onFinish(patchFinal);
  };

  if (ETAPES[etape] === 'compo' && patchFinal) {
    return (
      <CompositionProgramme
        patch={patchFinal}
        profile={profile}
        lieuLabel={t(lieu === 'exterieur' ? 'muscu.sp_lieu_exterieurCourt' : `muscu.av_hub_place_${lieu}`)}
        t={t}
        onFinish={terminer}
      />
    );
  }

  const valide = mesuresValides(vous);

  return (
    <View ref={racine} style={[s.fill, lift ? { paddingBottom: lift } : null]}>
      {/* Un seul écran suffit : ni barre d'étapes ni retour sur le premier. */}
      {etape > 0 ? (
        <View style={s.haut}>
          <TouchableOpacity
            onPress={() => setEtape(etapePrecedente(etape))}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={a11yLabel(t('muscu.av_hub_back'))}
            style={s.retour}
          >
            <View style={rondNav()}>
              <Ionicons name="chevron-back" size={ICONE_NAV} color={MARCHE.ink} />
            </View>
          </TouchableOpacity>
          <View
            style={s.barre}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('muscu.compo_etape', { n: etape + 1, total: 2 })}
          >
            <ProgressSegments total={2} current={etape + 1} />
          </View>
        </View>
      ) : null}

      {etape === 0 ? (
        <>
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

            {/* Mention santé courte, non bloquante, avant le premier programme. */}
            <Text style={s.avert}>{t('muscu.avertissementSante')}</Text>
          </ScrollView>

          <View style={s.foot}>
            <BlackButton
              label={t('muscu.compo_voir', 'Voir mon programme')}
              icon="sparkles"
              onPress={composer}
            />
            <TextLink
              label={t('muscu.compo_ajouter', 'Ajouter âge et poids (facultatif)')}
              onPress={() => setEtape(1)}
              style={s.passer}
            />
          </View>
        </>
      ) : (
        <>
          <ScrollView
            ref={defil}
            style={s.fill}
            contentContainerStyle={s.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={32}
            onScroll={(e) => {
              offset.current = e.nativeEvent.contentOffset.y;
            }}
            onLayout={(e) => {
              hauteurPleine.current = e.nativeEvent.layout.height + liftRef.current;
            }}
          >
            <ScreenTitle
              small
              style={s.title}
              title={t('muscu.compo_vousTitre')}
              subtitle={t('muscu.compo_vousSous')}
            />

            <Text style={[s.lbl, { marginTop: ESPACE.l }]}>{t('nutri.sex')}</Text>
            <View style={s.grid}>
              {SEXES.map((x) => (
                <OnbChoice
                  key={x}
                  title={t(x === 'f' ? 'nutri.female' : 'nutri.male')}
                  selected={vous.sex === x}
                  onPress={() => patchVous({ sex: x })}
                />
              ))}
            </View>

            <View
              style={s.mesures}
              onLayout={(e) => {
                const { y, height } = e.nativeEvent.layout;
                rangee.current = { top: y, bottom: y + height };
              }}
            >
              {[
                ['age', 'muscu.compo_age', 'muscu.compo_unitAns', false],
                ['heightCm', 'muscu.compo_taille', 'muscu.compo_unitCm', false],
                ['weightKg', 'muscu.compo_poids', 'muscu.compo_unitKg', true],
              ].map(([cle, label, unite, decimales]) => (
                <View key={cle} style={s.mesure}>
                  {/* Unité à droite du libellé : le champ reste net, le nombre centré. */}
                  <View style={s.lblLigne}>
                    <Text style={s.lblPetit} numberOfLines={1}>
                      {t(label)}
                    </Text>
                    <Text style={s.unite} numberOfLines={1}>
                      {t(unite)}
                    </Text>
                  </View>
                  <NumField
                    value={vous[cle]}
                    min={BORNES[cle][0]}
                    max={BORNES[cle][1]}
                    decimals={decimales}
                    required
                    placeholder={EXEMPLE[cle]}
                    onCommit={(n) => patchVous({ [cle]: n })}
                  />
                </View>
              ))}
            </View>

            <Text style={[s.lbl, { marginTop: ESPACE.l }]}>{t('muscu.level')}</Text>
            <View style={s.grid}>
              {LEVELS.map((l) => (
                <OnbChoice
                  key={l}
                  wide
                  title={t(`muscu.level_${l}`)}
                  subtitle={t(`muscu.levelHint_${l}`)}
                  selected={vous.level === l}
                  onPress={() => patchVous({ level: l })}
                />
              ))}
            </View>
          </ScrollView>

          <View style={s.foot}>
            <BlackButton
              label={t('muscu.compo_composer')}
              icon="sparkles"
              disabled={!valide}
              onPress={composer}
            />
            <TextLink label={t('muscu.compo_passer')} onPress={composer} style={s.passer} />
          </View>
        </>
      )}
    </View>
  );
}

// Espace sous le bouton du bas (la barre d'onglets est en dessous, hors de l'écran Muscu).
const FOOT_PAD = 12;

const s = creerStyles(() => ({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: TAILLES.marge, paddingBottom: ESPACE.m },
  title: { marginTop: ESPACE.s },
  // Haut : retour (étape 2) et petite barre de progression.
  haut: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TAILLES.marge,
    paddingTop: ESPACE.s,
    minHeight: 44,
  },
  retour: { marginRight: ESPACE.m },
  barre: { flex: 1 },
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
  // Ombre courte, nette et discrète, la même pour toutes les cartes, cochées ou non (14/12).
  choiceShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  // flex 1 : la couleur du choix remplit toute la carte quand sa voisine de rangée est plus haute.
  // Cartes de choix (14/12) : la bordure est prise sur la marge intérieure, la carte garde sa taille.
  choiceClip: { flex: 1, borderRadius: RAYON.carte, overflow: 'hidden' },
  // Non choisie : fond blanc (carte), fin contour 1 px.
  choiceClipOff: { backgroundColor: MARCHE.card, borderWidth: 1, borderColor: selonMode('#ECECE8', MARCHE.border) },
  // Choisie : fond vert citron (contour de la même couleur, même taille).
  choiceClipOn: { backgroundColor: MARCHE.accent, borderWidth: 1, borderColor: MARCHE.accent },
  choiceAppui: { transform: [{ scale: 0.98 }] },
  // Carte sur toute la largeur (niveau : titre et explication sur deux lignes).
  choiceWide: { width: '100%' },
  choiceInWide: { minHeight: 64 - 2 },
  choiceIn: { minHeight: 78 },
  choiceInBord: { minHeight: 78 - 2, paddingHorizontal: ESPACE.m - 1, paddingVertical: ESPACE.m - 1 },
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
  lblLigne: { flexDirection: 'row', alignItems: 'baseline', marginBottom: ESPACE.xs },
  lblPetit: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: A.ink },
  unite: { marginLeft: ESPACE.xs, fontSize: 13, fontWeight: '500', color: selonMode('#5C6058', MARCHE.muted) },
  // Âge, taille, poids : trois champs côte à côte (environ 100 pt chacun sur un iPhone SE).
  mesures: { flexDirection: 'row', marginTop: ESPACE.l, marginHorizontal: -ESPACE.xs },
  mesure: { flex: 1, paddingHorizontal: ESPACE.xs },
  passer: { marginTop: ESPACE.xs },
  nums: { flexDirection: 'row', justifyContent: 'space-between', marginTop: ESPACE.m },
  avert: {
    fontSize: 12,
    lineHeight: 16,
    color: selonMode('#5C6058', MARCHE.muted),
    marginTop: ESPACE.m,
  },
  foot: { paddingHorizontal: TAILLES.marge, paddingTop: ESPACE.m, paddingBottom: FOOT_PAD },
}));
