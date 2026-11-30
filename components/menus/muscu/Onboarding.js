// Démarrage de la section Muscu en trois écrans : objectif, lieu et séances par semaine (avec le matériel
// de la maison), puis les mesures. « C'est parti » renvoie la fiche à créer à MuscuScreen (onFinish).
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  TouchableOpacity,
  Image,
  Platform,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMuscu } from './MuscuContext';
import {
  A,
  TYPE,
  Card,
  ScreenTitle,
  ProgressSegments,
  RoundChoice,
  ChipToggle,
  BlackButton,
  TextLink,
  keyboardDone,
  k,
} from './kit';
import { parseNum, numText, numInput, useDecimalSep } from './ProfileForm';
import { defaultHome } from '../../../lib/menus/muscuSetup';

const IMG_CHOICE = require('../../../assets/muscu/choice-green.png');
// Retire le contour de focus du navigateur (web) sur les champs.
const NO_OUTLINE = Platform.OS === 'web' ? { outlineStyle: 'none', outlineWidth: 0 } : null;

const GOALS = ['masse', 'seche', 'recompo', 'maintien'];
const PLACES = ['salle', 'maison', 'mixte'];
const DAYS = [2, 3, 4, 5, 6];
const GEAR = ['halteres', 'barre', 'banc', 'elastiques', 'traction', 'kettlebell'];
// Haltères à poids fixes proposés tant que la personne n'a rien renseigné.
const DEFAULT_FIXES = [5, 8, 10, 12];
const DEFAULT_KETTLEBELLS = [12];

/** Matériel déjà possédé d'après l'inventaire de la fiche (liste de clés de GEAR). */
function gearFromHome(home) {
  const h = { ...defaultHome(), ...(home || {}) };
  const out = [];
  if (h.halteres !== 'aucun') out.push('halteres');
  if (h.barre) out.push('barre');
  ['banc', 'elastiques', 'traction'].forEach((x) => {
    if (h.items.includes(x)) out.push(x);
  });
  if (h.kettlebells.length) out.push('kettlebell');
  return out;
}

/** Inventaire de la fiche mis à jour avec les puces cochées (le reste de l'inventaire est gardé). */
function homeFromGear(home, gear) {
  const h = { ...defaultHome(), ...(home || {}) };
  const keep = h.items.filter((x) => !['banc', 'elastiques', 'traction'].includes(x));
  const items = [...keep, ...['banc', 'elastiques', 'traction'].filter((x) => gear.includes(x))];
  const on = gear.includes('halteres');
  return {
    ...h,
    items,
    halteres: on ? (h.halteres !== 'aucun' ? h.halteres : 'fixes') : 'aucun',
    fixes: on && h.halteres !== 'disques' && !h.fixes.length ? DEFAULT_FIXES : h.fixes,
    barre: gear.includes('barre'),
    kettlebells: gear.includes('kettlebell')
      ? h.kettlebells.length
        ? h.kettlebells
        : DEFAULT_KETTLEBELLS
      : [],
  };
}

/**
 * Carte de choix : l'image verte est clippée dans la carte (mêmes coins) et ne capte aucun appui,
 * pour que la carte voisine reste cliquable.
 */
function OnbChoice({ title, subtitle, selected, onPress, small }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected }}
      style={[s.choice, selected ? s.choiceShadowOn : s.choiceShadow]}
    >
      <View style={s.choiceClip}>
        {selected ? (
          <Image source={IMG_CHOICE} resizeMode="cover" pointerEvents="none" style={s.choiceImg} />
        ) : null}
        <View style={[s.choiceIn, small && { height: 70 }]}>
          <View style={{ flex: 1 }}>
            <Text
              style={[s.choiceT, small && { fontSize: 20 }, selected && { color: '#fff' }]}
              numberOfLines={2}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                style={[
                  s.choiceSub,
                  small && { fontSize: 14 },
                  selected && { color: 'rgba(255,255,255,0.85)' },
                ]}
                numberOfLines={2}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
          <View style={[s.dot, selected && s.dotOn]}>
            {selected ? <Ionicons name="checkmark" size={18} color={A.greenDark} /> : null}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

/** Boîte blanche avec un nombre à saisir (âge, taille, poids). */
function NumBox({ label, unit, value, min, max, decimals, onCommit }) {
  const { t } = useMuscu();
  const sep = useDecimalSep();
  const [txt, setTxt] = useState(numText(value, sep));
  const input = useRef(null);
  const [focused, setFocused] = useState(false);
  const bad = parseNum(txt, min, max) === undefined;
  // Limites montrées hors du champ, ou dès que la saisie a autant de chiffres que le maximum.
  const showRange = bad && (!focused || txt.replace(/[.,].*$/, '').length >= String(max).length);
  // Valeur hors limites : on revient à la dernière valeur valide (fin de saisie, ou sortie du champ sur le
  // web où onEndEditing n'est pas appelé) ; sans valeur valide, la saisie reste avec les limites affichées.
  const revert = () => {
    if (bad && value != null) setTxt(numText(value, sep));
  };
  return (
    <Pressable
      style={s.cell}
      onPress={() => input.current && input.current.focus()}
      accessibilityLabel={label}
    >
      <Card style={s.box}>
        <Text style={k.sbLab} numberOfLines={1}>
          {label}
        </Text>
        <View style={s.valRow}>
          <TextInput
            ref={input}
            {...keyboardDone}
            value={txt}
            keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
            maxLength={5}
            style={[s.valInput, NO_OUTLINE, { width: Math.max(2, txt.length) * 19 + 4 }]}
            onChangeText={(raw) => {
              const x = numInput(raw, decimals);
              setTxt(x);
              const n = parseNum(x, min, max);
              if (n !== undefined) onCommit(n);
            }}
            onFocus={() => setFocused(true)}
            onEndEditing={revert}
            onBlur={() => {
              setFocused(false);
              revert();
            }}
          />
          <Text style={s.unit}>{unit}</Text>
        </View>
        {showRange ? <Text style={s.range}>{t('muscu.av_range', { min, max, unit })}</Text> : null}
      </Card>
    </Pressable>
  );
}

export default function Onboarding({ onFinish, bottomPad = 60 }) {
  const { profile, t } = useMuscu();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState(profile.goal || 'masse');
  const [place, setPlace] = useState(profile.place || 'salle');
  const [days, setDays] = useState(DAYS.includes(profile.trainDays) ? profile.trainDays : 4);
  const [gear, setGear] = useState(() => gearFromHome(profile.home));
  const [sex, setSex] = useState(profile.sex || null);
  const [age, setAge] = useState(profile.age ?? null);
  const [height, setHeight] = useState(profile.heightCm ?? null);
  const [weight, setWeight] = useState(profile.weightKg ?? null);
  const scroll = useRef(null);

  const go = (n) => {
    setStep(n);
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false });
  };
  const toggleGear = (x) =>
    setGear((cur) => (cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]));

  const ready = !!sex && age != null && height != null && weight != null;
  const finish = () => {
    if (!ready) return;
    const patch = {
      goal,
      place,
      trainDays: days,
      trainWeekdays: null,
      sex,
      age,
      heightCm: height,
      weightKg: weight,
    };
    if (place !== 'salle') patch.home = homeFromGear(profile.home, gear);
    if (place === 'mixte') patch.gymDays = Math.max(1, Math.min(profile.gymDays || 2, days));
    onFinish(patch);
  };

  return (
    <ScrollView
      ref={scroll}
      style={s.fill}
      contentContainerStyle={[s.scroll, { paddingBottom: bottomPad }]}
      keyboardShouldPersistTaps="handled"
      // iOS : la zone se décale au-dessus du clavier et remonte le champ touché.
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      showsVerticalScrollIndicator={false}
    >
      <View style={s.top}>
        <ProgressSegments total={3} current={step + 1} style={{ flex: 1, marginRight: 16 }} />
        <Text style={s.count}>{t('muscu.av_hub_step', { n: step + 1, total: 3 })}</Text>
      </View>

      {step === 0 ? (
        <>
          <ScreenTitle
            style={s.title}
            title={t('muscu.av_hub_goalTitle')}
            subtitle={t('muscu.av_hub_goalSub')}
          />
          <View style={s.list}>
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
        </>
      ) : null}

      {step === 1 ? (
        <>
          <ScreenTitle style={s.title} title={t('muscu.av_hub_whereTitle')} />
          <View style={s.list}>
            {PLACES.map((p) => (
              <OnbChoice
                key={p}
                small
                title={t(`muscu.av_hub_place_${p}`)}
                subtitle={t(`muscu.av_hub_placeSub_${p}`)}
                selected={place === p}
                onPress={() => setPlace(p)}
              />
            ))}
          </View>
          <Text style={[s.lbl, { marginTop: 8 }]}>{t('muscu.av_hub_perWeek')}</Text>
          <View style={s.nums}>
            {DAYS.map((n) => (
              <RoundChoice
                key={n}
                label={String(n)}
                selected={days === n}
                onPress={() => setDays(n)}
              />
            ))}
          </View>
          {place !== 'salle' ? (
            <>
              <Text style={[s.lbl, { marginTop: 16 }]}>{t('muscu.av_hub_gearTitle')}</Text>
              <View style={s.chips}>
                {GEAR.map((x) => (
                  <ChipToggle
                    key={x}
                    label={t(`muscu.av_hub_gear_${x}`)}
                    on={gear.includes(x)}
                    onPress={() => toggleGear(x)}
                  />
                ))}
              </View>
            </>
          ) : null}
        </>
      ) : null}

      {step === 2 ? (
        <>
          <ScreenTitle
            style={s.title}
            title={`${t('muscu.av_hub_youTitleA')}\n${t('muscu.av_hub_youTitleB')}`}
            subtitle={t('muscu.av_hub_youSub')}
          />
          <View style={s.panel}>
            <View style={s.panelRing} />
            <View style={s.silHead} />
            <View style={s.silBody} />
          </View>
          <View style={s.grid}>
            <Pressable
              style={s.cell}
              onPress={() => setSex(sex === 'f' ? 'm' : 'f')}
              accessibilityRole="button"
              accessibilityLabel={t('muscu.av_hub_sex')}
            >
              <Card style={s.box}>
                <Text style={k.sbLab}>{t('muscu.av_hub_sex')}</Text>
                <Text
                  style={[s.sexVal, !sex && { color: A.faint }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {sex
                    ? t(sex === 'f' ? 'muscu.av_hub_female' : 'muscu.av_hub_male')
                    : t('muscu.av_hub_choose')}
                </Text>
              </Card>
            </Pressable>
            <NumBox
              label={t('muscu.av_hub_age')}
              unit={t('muscu.av_hub_ageUnit')}
              value={age}
              min={14}
              max={100}
              onCommit={setAge}
            />
            <NumBox
              label={t('muscu.av_hub_height')}
              unit="cm"
              value={height}
              min={120}
              max={230}
              onCommit={setHeight}
            />
            <NumBox
              label={t('muscu.av_hub_weight')}
              unit="kg"
              value={weight}
              min={30}
              max={300}
              decimals
              onCommit={setWeight}
            />
          </View>
        </>
      ) : null}

      <View style={s.foot}>
        {step < 2 ? (
          <BlackButton label={t('muscu.av_hub_continue')} onPress={() => go(step + 1)} />
        ) : (
          <BlackButton label={t('muscu.av_hub_start')} onPress={finish} disabled={!ready} />
        )}
        {step > 0 ? (
          <TextLink
            label={t('muscu.av_hub_back')}
            onPress={() => go(step - 1)}
            style={{ marginTop: 6 }}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  // Le bas du contenu laisse la place à la barre de l'application.
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 60 },
  top: { flexDirection: 'row', alignItems: 'center', height: 44, marginTop: 6 },
  count: { fontSize: 15, fontWeight: '500', color: A.muted },
  title: { marginTop: 18 },
  list: { marginTop: 18 },
  choice: { borderRadius: 26, backgroundColor: '#fff', marginBottom: 10 },
  choiceShadow: {
    shadowColor: A.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 1,
  },
  choiceShadowOn: {
    shadowColor: A.greenDark,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 9 },
    elevation: 4,
  },
  choiceClip: { borderRadius: 26, overflow: 'hidden' },
  choiceImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  choiceIn: {
    height: 90,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 24,
    paddingRight: 22,
  },
  choiceT: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6, color: A.ink },
  choiceSub: { fontSize: 15, fontWeight: '500', color: A.muted, marginTop: 3 },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: A.ring,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  dotOn: { backgroundColor: '#fff', borderColor: '#fff' },
  lbl: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2, color: A.ink, marginBottom: 12 },
  nums: { flexDirection: 'row', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  panel: {
    height: 150,
    marginTop: 20,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#D9E8D1',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  panelRing: {
    position: 'absolute',
    top: 10,
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1.5,
    borderColor: 'rgba(31,77,43,0.12)',
  },
  silHead: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: A.greenMid,
  },
  silBody: {
    width: 150,
    height: 84,
    borderTopLeftRadius: 70,
    borderTopRightRadius: 70,
    backgroundColor: A.greenMid,
    marginTop: 12,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, marginHorizontal: -6 },
  cell: { width: '50%', padding: 6 },
  box: { minHeight: 118, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 18 },
  valRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 8 },
  valInput: { ...TYPE.number, fontSize: 32, padding: 0, height: 38 },
  unit: { fontSize: 16, fontWeight: '600', color: A.muted, marginLeft: 4, paddingBottom: 6 },
  range: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: '#C77700', marginTop: 4 },
  sexVal: { ...TYPE.number, fontSize: 28, marginTop: 14 },
  foot: { marginTop: 'auto', paddingTop: 20 },
});
