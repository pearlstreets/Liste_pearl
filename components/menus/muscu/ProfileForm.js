// Fiche sportive de la section Muscu. Première fois : parcours guidé en 5 étapes (vous, objectif, matériel,
// semaine et horaires, récapitulatif). Modification : les mêmes rubriques en cartes repliables.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '../../ui/IoniconsSens';
import { Card, T, MARCHE, keyboardDone } from './kit';
import { Chip, Stepper, Field, PrimaryButton, GhostButton } from '../ui';
import useT from '../useT';
import {
  GOALS,
  PACES,
  JOBS,
  TRAIN_MINUTES,
  MEALS_CHOICES,
  LEVELS,
  muscuComplete,
  hourLabel,
  trainingWeekdays,
  lateTraining,
  trainingDuringWork,
  currentWeight,
} from '../../../lib/menus/muscu';
import {
  HOME_ITEMS,
  PLATE_SIZES,
  DUMBBELL_TYPES,
  defaultHome,
  loads,
  trainingHourChoices,
  sleepDuration,
  maxConsecutive,
  ownedAt,
} from '../../../lib/menus/muscuSetup';
import {
  LIEUX,
  COUT_LIEU,
  WANT_ITEMS,
  lieuAffiche,
  choisirLieu,
  materielPossede,
  tempsParSemaine,
  heuresMinutes,
  delaiProgres,
} from '../../../lib/menus/sport';
import CorpsCliquable, { MAX_FOCUS_CORPS } from './CorpsCliquable';
import { useSportPrefs } from './MaterielManquant';
import { useMuscu } from './MuscuContext';
import { ETATS, RAYON, TAILLES, TYPO, ESPACE } from '../../ui/marche';
import { selonMode, creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';

export const parseNum = (txt, min, max) => {
  const brut = String(txt).replace(',', '.').trim();
  if (brut === '') return null;
  const v = Number(brut);
  return Number.isFinite(v) && v >= min && v <= max ? v : undefined;
};

/** Nombre affiché dans un champ, avec le séparateur décimal de la langue (« 78,5 » en français). */
export const numText = (value, sep = '.') => (value == null ? '' : String(value).replace('.', sep));
/** Saisie d'un champ numérique : chiffres seulement, plus un séparateur décimal si permis (le web accepte tout). */
export const numInput = (x, decimals) => {
  const t = String(x ?? '');
  if (!decimals) return t.replace(/[^0-9]/g, '');
  const c = t.replace(/[^0-9.,]/g, '');
  const i = c.search(/[.,]/);
  return i < 0 ? c : c.slice(0, i + 1) + c.slice(i + 1).replace(/[.,]/g, '');
};
/** Séparateur décimal de la langue courante. */
export const useDecimalSep = () => {
  const { i18n } = useTranslation();
  const lang = i18n?.language || 'fr';
  return useMemo(() => {
    try {
      return (1.5).toLocaleString(lang).includes(',') ? ',' : '.';
    } catch {
      return '.';
    }
  }, [lang]);
};

const STEPS = ['you', 'goal', 'gear', 'week'];
const STEP_ICON = {
  you: 'person-outline',
  goal: 'flag-outline',
  gear: 'barbell-outline',
  week: 'calendar-outline',
  recap: 'checkmark-done-outline',
};
const ITEM_ICON = {
  tapis: 'fitness-outline',
  traction: 'barbell-outline',
  banc: 'bed-outline',
  elastiques: 'git-commit-outline',
  sac: 'hand-left-outline',
  corde: 'pulse-outline',
};
const PLACE_ICON = {
  salle: 'barbell-outline',
  maison: 'home-outline',
  exterieur: 'sunny-outline',
  mixte: 'swap-horizontal',
};
const FALLBACK_DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MAX_FOCUS = MAX_FOCUS_CORPS;
const h2 = (n) => hourLabel(n * 60);

/** Une étape est-elle remplie ? Seule la première a des champs obligatoires. */
const stepOk = (key, v) =>
  key !== 'you' || (!!v.sex && v.age != null && v.heightCm != null && v.weightKg != null);

export const useFmt = () => {
  const { i18n } = useTranslation();
  const lang = i18n?.language || 'fr';
  return useMemo(() => {
    const kg = (n) => {
      try {
        return Number(n).toLocaleString(lang, { maximumFractionDigits: 2 });
      } catch {
        return String(n);
      }
    };
    let days = FALLBACK_DAYS;
    try {
      days = Array.from({ length: 7 }, (_, i) =>
        new Date(2026, 0, 5 + i).toLocaleDateString(lang, { weekday: 'narrow' })
      );
    } catch {
      days = FALLBACK_DAYS;
    }
    return { kg, days };
  }, [lang]);
};

// ---------- Petites briques ----------

// required : champ obligatoire de la fiche (âge, taille, poids). Un champ vidé pour être retapé ne l'efface
// pas : la dernière valeur reste enregistrée et revient si le champ est laissé vide ou faux.
// Exporté pour l'étape « Vous » du démarrage (Onboarding).
export const NumField = ({ value, onCommit, min, max, decimals, placeholder, unit, required }) => {
  const sep = useDecimalSep();
  const [txt, setTxt] = useState(numText(value, sep));
  useEffect(() => {
    setTxt((cur) => (parseNum(cur, min, max) === value ? cur : numText(value, sep)));
  }, [value, min, max, sep]);
  const revert = () => {
    const n = parseNum(txt, min, max);
    if (n === undefined || (n === null && required)) setTxt(numText(value, sep));
  };
  return (
    <View style={s.numWrap}>
      <Field
        {...keyboardDone}
        value={txt}
        placeholder={placeholder}
        keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
        maxLength={5}
        style={s.numField}
        onChangeText={(raw) => {
          const x = numInput(raw, decimals);
          setTxt(x);
          const n = parseNum(x, min, max);
          if (n === null && required) return;
          if (n !== undefined && n !== value) onCommit(n);
        }}
        onEndEditing={revert}
        onBlur={revert}
      />
      {unit ? <Text style={s.numUnit}>{unit}</Text> : null}
    </View>
  );
};

const Label = ({ children, first }) => (
  <Text style={[s.label, first && { marginTop: 4 }]}>{children}</Text>
);
const Hint = ({ children, warn, style }) => (
  <View style={[s.hintRow, style]}>
    {warn ? (
      <Ionicons name="alert-circle" size={16} color={ETATS.alerte.texte} style={{ marginRight: 6 }} />
    ) : null}
    <TexteEquilibre style={[s.hint, warn && s.hintWarn]}>{children}</TexteEquilibre>
  </View>
);
const Wrap = ({ children }) => <View style={s.wrap}>{children}</View>;

const LineRow = ({ label, children }) => (
  <View style={s.lineRow}>
    <Text style={s.lineLabel}>{label}</Text>
    {children}
  </View>
);

const Segmented = ({ options, value, onChange }) => (
  <View style={s.seg}>
    {options.map((o) => {
      const on = o.key === value;
      return (
        <TouchableOpacity
          key={o.key}
          activeOpacity={0.85}
          onPress={() => onChange(o.key)}
          accessibilityRole="button"
          accessibilityState={{ selected: on }}
          style={[s.segBtn, on && s.segOn]}
        >
          {o.icon ? (
            <Ionicons
              name={o.icon}
              size={18}
              color={on ? T.brandDark : T.muted}
              style={{ marginBottom: 2 }}
            />
          ) : null}
          <Text
            style={[s.segTxt, on && s.segTxtOn]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {o.label}
          </Text>
          {o.tag ? (
            <Text style={[s.segTag, on && s.segTxtOn]} numberOfLines={1}>
              {o.tag}
            </Text>
          ) : null}
        </TouchableOpacity>
      );
    })}
  </View>
);

/** Liste de poids en kg : pastilles retirables et champ d'ajout. */
const KgList = ({ list, onChange, fmt, placeholder, addLabel }) => {
  const t = useT();
  const [txt, setTxt] = useState('');
  const n = parseNum(txt, 0.5, 100);
  const add = () => {
    if (n == null) return;
    onChange([...list.filter((x) => x !== n), n].sort((a, b) => a - b));
    setTxt('');
  };
  return (
    <View>
      {list.length ? (
        <View style={[s.wrap, { marginBottom: 4 }]}>
          {list.map((kg) => (
            <View key={kg} style={s.kgChip}>
              <Text style={s.kgTxt}>{fmt(kg)} kg</Text>
              <TouchableOpacity
                onPress={() => onChange(list.filter((x) => x !== kg))}
                hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={t('muscu.confort_removeKg', { kg: fmt(kg) })}
              >
                <Ionicons name="close-circle" size={18} color={T.brandDark} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}
      <View style={s.addRow}>
        <Field
          {...keyboardDone}
          value={txt}
          onChangeText={(x) => setTxt(numInput(x, true))}
          placeholder={placeholder}
          keyboardType="decimal-pad"
          maxLength={5}
          returnKeyType="done"
          onSubmitEditing={add}
          style={s.addField}
        />
        <TouchableOpacity
          onPress={add}
          disabled={n == null}
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          style={[s.addBtn, n == null && { opacity: 0.4 }]}
        >
          <Ionicons name="add" size={22} color={MARCHE.surAccent} />
        </TouchableOpacity>
      </View>
      {n === undefined ? (
        <Hint warn>{t('muscu.pf2_kgRange', { min: fmt(0.5), max: fmt(100) })}</Hint>
      ) : null}
    </View>
  );
};

const StepHead = ({ icon, title, sub }) => (
  <View style={s.head}>
    <View style={s.headIcon}>
      <Ionicons name={icon} size={20} color={T.brandDark} />
    </View>
    <View style={{ flex: 1 }}>
      <TexteEquilibre style={s.headTitle}>{title}</TexteEquilibre>
      {sub ? <TexteEquilibre style={s.headSub}>{sub}</TexteEquilibre> : null}
    </View>
  </View>
);

// ---------- Rubriques ----------

const YouFields = ({ v, onPatch, t }) => {
  // Pesées communes avec « Aujourd'hui » : le poids changé ici devient la pesée du jour, écrite dans le suivi.
  const mu = useMuscu();
  return (
    <>
      <Label first>{t('nutri.sex')}</Label>
      <Segmented
        value={v.sex}
        onChange={(x) => onPatch({ sex: x })}
        options={[
          { key: 'f', label: t('nutri.female'), icon: 'female' },
          { key: 'm', label: t('nutri.male'), icon: 'male' },
        ]}
      />
      <View style={s.numRow}>
        <View style={s.numCol}>
          <Label>{t('nutri.age')}</Label>
          <NumField
            value={v.age}
            min={14}
            max={100}
            required
            placeholder={t('muscu.pf_agePlaceholder', 'ex. 30')}
            onCommit={(n) => onPatch({ age: n })}
          />
        </View>
        <View style={s.numCol}>
          <Label>{t('nutri.height')}</Label>
          <NumField
            value={v.heightCm}
            min={120}
            max={230}
            required
            placeholder={t('muscu.pf_heightPlaceholder', 'ex. 175 cm')}
            onCommit={(n) => onPatch({ heightCm: n })}
          />
        </View>
        <View style={s.numCol}>
          <Label>{t('nutri.weight')}</Label>
          {/* Poids actuel : la dernière pesée s'il y en a une ; le changer ici l'enregistre comme pesée du
          jour, pour que toute l'app (IMC, calories, objectif) suive la valeur saisie. */}
          <NumField
            value={currentWeight(v)}
            min={30}
            max={300}
            decimals
            required
            placeholder={t('muscu.pf_weightPlaceholder', 'ex. 70 kg')}
            onCommit={(n) =>
              (v.weights || []).length && mu && mu.addWeighIn
                ? mu.addWeighIn(n)
                : onPatch({ weightKg: n })
            }
          />
        </View>
      </View>
      <Label>{t('muscu.bodyFat')}</Label>
      <NumField
        value={v.bodyFat}
        min={3}
        max={60}
        decimals
        unit="%"
        placeholder={t('muscu.bodyFatPlaceholder')}
        onCommit={(n) => onPatch({ bodyFat: n })}
      />
      <Hint>{t('muscu.bodyFatHint')}</Hint>
    </>
  );
};

// part : 'goal' (objectif, rythme, niveau), 'focus' (muscles prioritaires) ; absent = tout.
const GoalFields = ({ v, onPatch, t, part }) => {
  const showGoal = !part || part === 'goal';
  const showFocus = !part || part === 'focus';
  const focus = v.focus || [];
  return (
    <>
      {showGoal ? (
        <>
          <Label first>{t('muscu.goal')}</Label>
          <Wrap>
            {GOALS.map((g) => (
              <Chip
                key={g}
                label={t(`muscu.av_hub_goal_${g}`)}
                on={v.goal === g}
                onPress={() => onPatch({ goal: g, goalChosen: true })}
              />
            ))}
          </Wrap>
          <Hint>{t(`muscu.goalHint_${v.goal}`)}</Hint>
          {v.goal !== 'maintien' ? (
            <>
              <Label>{t('muscu.pace')}</Label>
              <Segmented
                value={v.pace}
                onChange={(p) => onPatch({ pace: p })}
                options={PACES.map((p) => ({ key: p, label: t(`muscu.pace_${p}`) }))}
              />
            </>
          ) : null}
        </>
      ) : null}
      {showFocus ? (
        <>
          <Label first={!showGoal}>{t('muscu.pf2_focus')}</Label>
          {/* Corps cliquable (face et dos) : même champ focus, 4 muscles au plus. */}
          <CorpsCliquable
            value={focus}
            onChange={(f) => onPatch({ focus: f })}
            t={t}
            max={MAX_FOCUS}
          />
        </>
      ) : null}

      {showGoal ? (
        <>
          <Label>{t('muscu.level')}</Label>
          <Segmented
            value={v.level}
            onChange={(l) => onPatch({ level: l })}
            options={LEVELS.map((l) => ({ key: l, label: t(`muscu.level_${l}`) }))}
          />
          <Hint>{t(`muscu.levelHint_${v.level}`)}</Hint>
        </>
      ) : null}
    </>
  );
};

const LoadLine = ({ icon, text }) => (
  <View style={s.loadLine}>
    <Ionicons name={icon} size={17} color={MARCHE.vert} style={{ marginRight: 8, marginTop: 1 }} />
    <Text style={s.loadTxt}>{text}</Text>
  </View>
);

const HomeInventory = ({ v, onPatch, t, fmt }) => {
  const home = { ...defaultHome(), ...(v.home || {}) };
  const set = (patch) => onPatch({ home: { ...home, ...patch } });
  const items = home.items || [];
  const plates = home.disques || [];
  const plateN = (kg) => (plates.find((d) => d.kg === kg) || {}).n || 0;
  const setPlate = (kg, n) =>
    set({
      disques: PLATE_SIZES.map((x) => ({ kg: x, n: x === kg ? n : plateN(x) })).filter(
        (d) => d.n > 0
      ),
    });
  const preview = (kind, key) => {
    const list = loads(kind, home);
    if (!list.length) return null;
    const min = list[0].kg;
    const max = list[list.length - 1].kg;
    const head = t(`muscu.pf2_preview_${key}`, {
      count: list.length,
      min: fmt(min),
      max: fmt(max),
    });
    // Les charges elles-mêmes (12 au plus, sinon la fourchette suffit).
    return list.length > 1 && list.length <= 12
      ? `${head}\n${list.map((x) => fmt(x.kg)).join(', ')} kg`
      : head;
  };
  const usesPlates = home.halteres === 'disques' || home.barre;
  const lines = [
    home.halteres !== 'aucun' && { icon: 'barbell-outline', text: preview('halteres', 'db') },
    home.barre && { icon: 'remove-outline', text: preview('barre', 'bar') },
    home.kettlebells?.length && { icon: 'ellipse-outline', text: preview('kettlebell', 'kb') },
  ].filter(Boolean);

  return (
    <View style={s.homeBox}>
      <Text style={s.subTitle}>{t('muscu.pf2_home')}</Text>
      <Wrap>
        {HOME_ITEMS.map((it) => (
          <Chip
            key={it}
            icon={ITEM_ICON[it]}
            label={t(`muscu.pf2_item_${it}`)}
            on={items.includes(it)}
            onPress={() =>
              set({ items: items.includes(it) ? items.filter((x) => x !== it) : [...items, it] })
            }
          />
        ))}
      </Wrap>

      <Label>{t('muscu.pf2_dumbbells')}</Label>
      <Segmented
        value={home.halteres}
        onChange={(x) => set({ halteres: x })}
        options={DUMBBELL_TYPES.map((d) => ({ key: d, label: t(`muscu.pf2_db_${d}`) }))}
      />
      {home.halteres === 'fixes' ? (
        <>
          <Hint style={{ marginBottom: ESPACE.m }}>{t('muscu.pf2_fixesHint')}</Hint>
          <KgList
            list={home.fixes || []}
            onChange={(fixes) => set({ fixes })}
            fmt={fmt}
            placeholder={t('muscu.pf2_addKg')}
            addLabel={t('muscu.pf2_add')}
          />
        </>
      ) : null}
      {home.halteres === 'disques' ? (
        <LineRow label={t('muscu.pf2_handle')}>
          <Stepper
            value={home.poigneeKg}
            min={0}
            max={5}
            step={0.5}
            format={(n) => `${fmt(n)} kg`}
            onChange={(n) => set({ poigneeKg: n })}
            label={t('muscu.pf2_handle')}
          />
        </LineRow>
      ) : null}

      <Label>{t('muscu.pf2_bar')}</Label>
      <Wrap>
        <Chip
          icon={home.barre ? 'checkmark' : 'add'}
          label={t('muscu.pf2_barOwned')}
          on={!!home.barre}
          onPress={() => set({ barre: !home.barre })}
        />
      </Wrap>
      {home.barre ? (
        <LineRow label={t('muscu.pf2_barKg')}>
          <Stepper
            value={home.barreKg}
            min={5}
            max={20}
            format={(n) => `${fmt(n)} kg`}
            onChange={(n) => set({ barreKg: n })}
            label={t('muscu.pf2_barKg')}
          />
        </LineRow>
      ) : null}

      {usesPlates ? (
        <>
          <Label>{t('muscu.pf2_plates')}</Label>
          <Hint style={{ marginTop: 0, marginBottom: ESPACE.m }}>{t('muscu.pf2_platesHint')}</Hint>
          <View style={s.plateGrid}>
            {PLATE_SIZES.map((kg) => {
              const n = plateN(kg);
              return (
                <View key={kg} style={s.plateCell}>
                  <View style={[s.plate, n > 0 && s.plateOn]}>
                    <Text style={[s.plateKg, n > 0 && { color: T.brandDark }]}>{fmt(kg)} kg</Text>
                    <Stepper
                      value={n}
                      min={0}
                      max={40}
                      onChange={(x) => setPlate(kg, x)}
                      label={`${fmt(kg)} kg`}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      <Label>{t('muscu.pf2_kettlebells')}</Label>
      <KgList
        list={home.kettlebells || []}
        onChange={(kettlebells) => set({ kettlebells })}
        fmt={fmt}
        placeholder={t('muscu.pf2_addKg')}
        addLabel={t('muscu.pf2_add')}
      />

      {lines.length ? (
        <View style={s.previewBox}>
          <Text style={s.previewTitle}>{t('muscu.pf2_preview')}</Text>
          {lines.map((l, i) => (
            <LoadLine key={i} icon={l.icon} text={l.text || t('muscu.pf2_previewNone')} />
          ))}
        </View>
      ) : null}
    </View>
  );
};

/** Repère sous le choix du lieu et des séances : temps par semaine et délai prudent des premiers résultats. */
export const RepereSemaine = ({ v, t, style }) => {
  const tps = useMemo(
    () =>
      tempsParSemaine({
        days: v.trainDays,
        place: v.place,
        level: v.level,
        goal: v.goal,
        focus: v.focus,
        trainMin: v.trainMin,
        gymDays: v.gymDays,
        activite: v.activite,
        // Même matériel que le programme généré (MuscuContext) : salle complète, maison selon l'inventaire.
        owned: { salle: ownedAt('salle'), maison: ownedAt('maison', v.home) },
      }),
    [v.trainDays, v.place, v.level, v.goal, v.focus, v.trainMin, v.gymDays, v.activite, v.home]
  );
  const d = delaiProgres({ level: v.level, goal: v.goal });
  if (!tps.seances) return null;
  const { h, min } = heuresMinutes(tps.total);
  const duree = h
    ? min
      ? t('muscu.sp_temps_hmin', { h, min })
      : t('muscu.sp_temps_h', { h })
    : t('muscu.minutes', { n: min });
  return (
    <View style={[s.repere, style]}>
      <TexteEquilibre style={s.repereT}>{t('muscu.sp_temps_total', { duree })}</TexteEquilibre>
      <TexteEquilibre style={s.repereS}>
        {t('muscu.sp_temps_detail', { s: tps.seances, n: tps.parSeance })}
      </TexteEquilibre>
      {/* Délai des premiers résultats : musculation seulement. */}
      {v.activite === 'yoga' ? null : (
        <TexteEquilibre style={[s.repereS, { marginTop: 8 }]}>
          {d.visible
            ? t('muscu.sp_delai', { a: d.force[0], b: d.force[1], c: d.visible[0], d: d.visible[1] })
            : t('muscu.sp_delai_maintien', { a: d.force[0], b: d.force[1] })}
        </TexteEquilibre>
      )}
    </View>
  );
};

const GearFields = ({ v, onPatch, t, fmt }) => {
  const [sport, patchSport] = useSportPrefs();
  const lieu = lieuAffiche(v.place, sport);
  const choisir = (l) => {
    const c = choisirLieu(l);
    patchSport({ lieu: c.lieu });
    onPatch({ place: c.place });
  };
  const possede = materielPossede(v.home);
  const souhaite = sport.souhaite || [];
  const basculerSouhait = (x) =>
    patchSport({
      souhaite: souhaite.includes(x) ? souhaite.filter((y) => y !== x) : [...souhaite, x],
    });
  return (
    <>
      <Label first>{t('muscu.place')}</Label>
      <Segmented
        value={lieu}
        onChange={choisir}
        options={LIEUX.map((p) => ({
          key: p,
          icon: PLACE_ICON[p],
          label: t(
            p === 'salle'
              ? 'muscu.place_salle'
              : p === 'exterieur'
                ? 'muscu.sp_lieu_exterieur'
                : `muscu.pf2_place_${p}`
          ),
          tag: t(`muscu.sp_cout_${COUT_LIEU[p]}`),
        }))}
      />
      {lieu === 'exterieur' ? <Hint>{t('muscu.sp_lieu_exterieurHint')}</Hint> : null}
      <RepereSemaine v={v} t={t} />
      {v.place === 'mixte' ? (
        <LineRow label={t('muscu.pf2_gymDays')}>
          <Stepper
            value={Math.min(v.gymDays || 1, Math.max(1, v.trainDays || 1))}
            min={1}
            max={Math.max(1, v.trainDays || 1)}
            onChange={(n) => onPatch({ gymDays: n })}
            label={t('muscu.pf2_gymDays')}
          />
        </LineRow>
      ) : null}
      {v.place === 'maison' || v.place === 'mixte' ? (
        <HomeInventory v={v} onPatch={onPatch} t={t} fmt={fmt} />
      ) : null}
      <Label>{t('muscu.sp_souhaite')}</Label>
      <Wrap>
        {WANT_ITEMS.filter((x) => !possede.has(x) || souhaite.includes(x)).map((x) => (
          <Chip
            key={x}
            label={t(`muscu.sp_item_${x}`)}
            on={souhaite.includes(x)}
            onPress={() => basculerSouhait(x)}
          />
        ))}
      </Wrap>
      <Hint>{t('muscu.sp_souhaiteHint')}</Hint>
    </>
  );
};

// part : 'week' (jours, durée, heure de séance), 'day' (sommeil, travail, métier, repas) ; absent = tout.
const WeekFields = ({ v, onPatch, t, days, part }) => {
  const showWeek = !part || part === 'week';
  const showDay = !part || part === 'day';
  const week = trainingWeekdays(v);
  const toggle = (i) =>
    onPatch({
      trainWeekdays: week.includes(i)
        ? week.filter((x) => x !== i)
        : [...week, i].sort((a, b) => a - b),
    });
  const streak = maxConsecutive(week);
  const sleep = sleepDuration(v.sleepHour, v.wakeHour);
  // Heure de séance et coucher vérifiés ensemble (affiché sous les deux réglages).
  const late = week.length ? lateTraining(v) : null;
  const lateHint = late ? (
    <Hint warn>
      {t('muscu.pf2_trainLate', { end: hourLabel(late.end), s: hourLabel(late.sleep) })}
    </Hint>
  ) : null;
  // Séance pendant les heures de travail (affiché sous l'heure de séance et sous les horaires de travail).
  const atWork = week.length ? trainingDuringWork(v) : null;
  const workHint = atWork ? (
    <Hint warn>
      {t('muscu.pf2_trainWork', {
        start: hourLabel(atWork.start),
        end: hourLabel(atWork.end),
        ws: hourLabel(atWork.workStart),
        we: hourLabel(atWork.workEnd),
      })}
    </Hint>
  ) : null;
  const hasWork = v.workStart != null && v.workEnd != null;
  // Meilleurs moments + horaire actuel (toujours visible et coché) ; « au pic de votre forme » seulement
  // quand la journée (réveil, coucher, travail) a été renseignée.
  const { known: rythmeConnu, best: meilleurs, choices: best } = trainingHourChoices(v);
  return (
    <>
      {showWeek ? (
        <>
          <Label first>{t('muscu.pf2_days')}</Label>
          <View style={s.days}>
            {days.map((d, i) => {
              const on = week.includes(i);
              return (
                <TouchableOpacity
                  key={i}
                  activeOpacity={0.85}
                  onPress={() => toggle(i)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[s.day, on && s.dayOn]}
                >
                  <Text style={[s.dayTxt, on && s.dayTxtOn]}>{d}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Hint>{t('muscu.pf2_daysCount', { count: week.length })}</Hint>
          {streak >= 4 ? <Hint warn>{t('muscu.pf2_restWarn', { n: streak })}</Hint> : null}

          {week.length ? (
            <>
              <Label>{t('muscu.pf2_duration')}</Label>
              <Wrap>
                {TRAIN_MINUTES.map((n) => (
                  <Chip
                    key={n}
                    label={t('muscu.minutes', { n })}
                    on={v.trainMin === n}
                    onPress={() => onPatch({ trainMin: n })}
                  />
                ))}
              </Wrap>
            </>
          ) : null}
        </>
      ) : null}

      {showDay ? (
        <>
          <Label first={!showWeek}>{t('muscu.pf2_sleepBlock')}</Label>
          <LineRow label={t('muscu.wakeHour')}>
            <Stepper
              value={v.wakeHour}
              min={4}
              max={12}
              format={h2}
              onChange={(n) => onPatch({ wakeHour: n, rhythmSet: true })}
              label={t('muscu.wakeHour')}
            />
          </LineRow>
          <LineRow label={t('muscu.pf2_sleepHour')}>
            <Stepper
              value={v.sleepHour}
              min={0}
              max={23}
              format={h2}
              onChange={(n) => onPatch({ sleepHour: n, rhythmSet: true })}
              label={t('muscu.pf2_sleepHour')}
            />
          </LineRow>
          <View style={[s.sleepPill, sleep < 7 && s.sleepPillWarn]}>
            <Ionicons name="moon-outline" size={16} color={sleep < 7 ? ETATS.alerte.texte : T.brandDark} />
            <Text style={[s.sleepTxt, sleep < 7 && { color: ETATS.alerte.texte }]}>
              {t('muscu.pf2_sleep', { n: sleep })}
            </Text>
          </View>
          {sleep < 7 ? <Hint warn>{t('muscu.pf2_sleepShort')}</Hint> : null}
          {lateHint}

          <Wrap>
            <View style={{ marginTop: ESPACE.m }}>
              <Chip
                icon={hasWork ? 'checkmark' : 'briefcase-outline'}
                label={t('muscu.pf2_work')}
                on={hasWork}
                onPress={() =>
                  onPatch(
                    hasWork
                      ? { workStart: null, workEnd: null, rhythmSet: true }
                      : { workStart: 9, workEnd: 18, rhythmSet: true }
                  )
                }
              />
            </View>
          </Wrap>
          {hasWork ? (
            <>
              <LineRow label={t('muscu.pf2_workStart')}>
                <Stepper
                  value={v.workStart}
                  min={0}
                  max={23}
                  format={h2}
                  onChange={(n) => onPatch({ workStart: n, rhythmSet: true })}
                  label={t('muscu.pf2_workStart')}
                />
              </LineRow>
              <LineRow label={t('muscu.pf2_workEnd')}>
                <Stepper
                  value={v.workEnd}
                  min={0}
                  max={23}
                  format={h2}
                  onChange={(n) => onPatch({ workEnd: n, rhythmSet: true })}
                  label={t('muscu.pf2_workEnd')}
                />
              </LineRow>
              {workHint}
            </>
          ) : null}
        </>
      ) : null}

      {showWeek && week.length ? (
        <>
          <Label>
            {rythmeConnu
              ? t('muscu.pf2_best')
              : t('muscu.pf2_bestNeutral', 'Horaires proposés pour vos séances')}
          </Label>
          {meilleurs.length ? (
            <>
              {best.map((b) => {
                const on = v.trainHour === b.hour;
                return (
                  <TouchableOpacity
                    key={b.hour}
                    activeOpacity={0.85}
                    onPress={() => onPatch({ trainHour: b.hour })}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[s.best, on && s.bestOn]}
                  >
                    <Ionicons
                      name={on ? 'checkmark-circle' : 'time-outline'}
                      size={18}
                      color={on ? MARCHE.surAccent : T.brandDark}
                      style={{ marginRight: ESPACE.s }}
                    />
                    <Text style={[s.bestTxt, on && { color: MARCHE.surAccent }]}>
                      {b.why === 'neutre'
                        ? h2(b.hour)
                        : b.why === 'actuel'
                          ? t('muscu.pf2_why_actuel', {
                              h: h2(b.hour),
                              defaultValue: '{{h}}, votre horaire actuel',
                            })
                          : t(`muscu.pf2_why_${b.why}`, { h: h2(b.hour) })}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <Hint style={{ marginTop: 2 }}>{t('muscu.pf2_bestHint')}</Hint>
            </>
          ) : (
            <Hint>{t('muscu.pf2_bestNone')}</Hint>
          )}
          <LineRow label={t('muscu.trainHour')}>
            <Stepper
              value={v.trainHour}
              min={5}
              max={23}
              format={h2}
              onChange={(n) => onPatch({ trainHour: n })}
              label={t('muscu.trainHour')}
            />
          </LineRow>
          {lateHint}
          {workHint}
        </>
      ) : null}

      {showDay ? (
        <>
          <Label>{t('muscu.job')}</Label>
          <Segmented
            value={v.job}
            onChange={(j) => onPatch({ job: j })}
            options={JOBS.map((j) => ({ key: j, label: t(`muscu.job_${j}`) }))}
          />
          <Label>{t('muscu.meals')}</Label>
          <Segmented
            value={v.meals}
            onChange={(n) => onPatch({ meals: n })}
            options={MEALS_CHOICES.map((n) => ({ key: n, label: String(n) }))}
          />
        </>
      ) : null}
    </>
  );
};

/** Résumé d'une ligne de chaque rubrique. */
export function summary(key, v, t, fmt, sport = null) {
  const join = (a) => a.filter(Boolean).join(' · ');
  if (key === 'you')
    return (
      join([
        v.sex ? t(v.sex === 'f' ? 'nutri.female' : 'nutri.male') : null,
        v.age != null ? t('muscu.pf2_ageN', { n: v.age }) : null,
        v.heightCm != null ? t('muscu.pf2_cmN', { n: v.heightCm }) : null,
        currentWeight(v) != null ? t('muscu.pf2_kgN', { n: fmt(currentWeight(v)) }) : null,
        v.bodyFat != null ? t('muscu.pf2_fatN', { n: fmt(v.bodyFat) }) : null,
      ]) || t('muscu.pf2_toFill')
    );
  if (key === 'goal') {
    const focus = v.focus || [];
    return join([
      t(`muscu.av_hub_goal_${v.goal}`),
      v.goal !== 'maintien' ? t(`muscu.pace_${v.pace}`) : null,
      focus.length ? focus.map((m) => t(`muscu.muscle_${m}`)).join(', ') : t('muscu.pf2_focusAll'),
      t(`muscu.level_${v.level}`),
    ]);
  }
  if (key === 'gear') {
    const home = v.home || {};
    const n = (home.items || []).length + (home.halteres && home.halteres !== 'aucun' ? 1 : 0);
    const nb = n + (home.barre ? 1 : 0) + ((home.kettlebells || []).length ? 1 : 0);
    return join([
      v.place === 'salle'
        ? t('muscu.place_salle')
        : lieuAffiche(v.place, sport) === 'exterieur'
          ? t('muscu.sp_lieu_exterieur')
          : t(`muscu.pf2_place_${v.place}`),
      v.place === 'mixte' ? t('muscu.pf2_gymN', { n: v.gymDays }) : null,
      v.place !== 'salle' ? t('muscu.pf2_itemsN', { count: nb }) : null,
    ]);
  }
  const week = trainingWeekdays(v);
  return join([
    t('muscu.pf2_daysCount', { count: week.length }),
    week.length ? t('muscu.minutes', { n: v.trainMin }) : null,
    week.length ? t('muscu.pf2_atHour', { h: h2(v.trainHour) }) : null,
    t('muscu.pf2_wakeSleep', { w: h2(v.wakeHour), s: h2(v.sleepHour) }),
    t('muscu.pf2_mealsN', { n: v.meals }),
  ]);
}

export const Fields = ({ step, ...p }) =>
  step === 'you' ? (
    <YouFields {...p} />
  ) : step === 'goal' ? (
    <GoalFields {...p} />
  ) : step === 'gear' ? (
    <GearFields {...p} />
  ) : (
    <WeekFields {...p} />
  );

// ---------- Parcours guidé ----------

function Wizard({ v, onPatch, onDone, doneLabel, t, fmt, days, onStep }) {
  const [i, setStep] = useState(0);
  // Nouvelle étape : l'écran remonte en haut (onStep, donné par MuscuScreen).
  const setI = (n) => {
    setStep(n);
    if (onStep) onStep(n);
  };
  const all = [...STEPS, 'recap'];
  const key = all[i];
  const ok = stepOk(key, v);
  const total = all.length;
  return (
    <View>
      <View style={s.progress}>
        <View style={s.progressBars}>
          {all.map((k, n) => (
            <View key={k} style={[s.progressBar, n <= i && s.progressOn]} />
          ))}
        </View>
        <Text style={s.progressTxt}>{t('muscu.pf2_step', { n: i + 1, total })}</Text>
      </View>
      <Card style={s.card}>
        <StepHead
          icon={STEP_ICON[key]}
          title={t(`muscu.pf2_s_${key}`)}
          sub={t(`muscu.pf2_sub_${key}`)}
        />
        {key === 'recap' ? (
          <View>
            {STEPS.map((k, n) => (
              <View key={k} style={[s.recapRow, n > 0 && s.recapSep]}>
                <View style={s.recapIcon}>
                  <Ionicons name={STEP_ICON[k]} size={17} color={T.brandDark} />
                </View>
                <View style={{ flex: 1, marginRight: ESPACE.m }}>
                  <Text style={s.recapTitle}>{t(`muscu.pf2_s_${k}`)}</Text>
                  <Text style={s.recapSub}>{summary(k, v, t, fmt)}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setI(n)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('muscu.pf2_edit')}, ${t(`muscu.pf2_s_${k}`)}`}
                >
                  <Text style={s.link}>{t('muscu.pf2_edit')}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : (
          <Fields step={key} v={v} onPatch={onPatch} t={t} fmt={fmt} days={days} />
        )}
      </Card>

      {key === 'recap' ? (
        <>
          <PrimaryButton
            label={doneLabel || t('muscu.seePlan')}
            icon="barbell-outline"
            disabled={!muscuComplete(v)}
            onPress={onDone}
            style={{ marginTop: ESPACE.l }}
          />
          <View style={{ marginTop: ESPACE.m }}>
            <GhostButton
              label={t('muscu.pf2_back')}
              icon="arrow-back"
              onPress={() => setI(i - 1)}
            />
          </View>
        </>
      ) : (
        <View style={s.navRow}>
          {i > 0 ? (
            <TouchableOpacity
              onPress={() => setI(i - 1)}
              style={s.backBtn}
              accessibilityRole="button"
              accessibilityLabel={t('muscu.pf2_back')}
            >
              <Ionicons name="chevron-back" size={22} color={T.ink} />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label={t('muscu.pf2_next')}
              icon="arrow-forward"
              disabled={!ok}
              onPress={() => setI(i + 1)}
            />
          </View>
        </View>
      )}
      {!ok ? <TexteEquilibre style={s.missing}>{t('muscu.pf2_required')}</TexteEquilibre> : null}
    </View>
  );
}

// ---------- Modification : cartes repliables ----------

function Accordion({ v, onPatch, onDone, doneLabel, t, fmt, days }) {
  const [open, setOpen] = useState(null);
  const ok = muscuComplete(v);
  return (
    <View>
      {STEPS.map((k) => {
        const on = open === k;
        return (
          <Card key={k} style={[s.card, s.accCard]}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setOpen(on ? null : k)}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              style={s.accHead}
            >
              <View style={s.headIcon}>
                <Ionicons name={STEP_ICON[k]} size={20} color={T.brandDark} />
              </View>
              <View style={{ flex: 1, marginRight: ESPACE.m }}>
                <Text style={s.headTitle}>{t(`muscu.pf2_s_${k}`)}</Text>
                {!on ? (
                  <Text style={s.recapSub} numberOfLines={1}>
                    {summary(k, v, t, fmt)}
                  </Text>
                ) : null}
              </View>
              <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={20} color={T.muted} />
            </TouchableOpacity>
            {on ? (
              <View style={s.accBody}>
                <Fields step={k} v={v} onPatch={onPatch} t={t} fmt={fmt} days={days} />
              </View>
            ) : null}
          </Card>
        );
      })}
      <PrimaryButton
        label={doneLabel || t('muscu.seePlan')}
        icon="barbell-outline"
        disabled={!ok}
        onPress={onDone}
        style={{ marginTop: 8 }}
      />
      {!ok ? <TexteEquilibre style={s.missing}>{t('muscu.missing')}</TexteEquilibre> : null}
    </View>
  );
}

const ProfileForm = memo(function ProfileForm({ v, onPatch, onDone, doneLabel, wizard, onStep }) {
  const t = useT();
  const { kg: fmt, days } = useFmt();
  const p = { v, onPatch, onDone, doneLabel, t, fmt, days };
  return wizard ? <Wizard {...p} onStep={onStep} /> : <Accordion {...p} />;
});

export default ProfileForm;

const s = creerStyles(() => ({
  card: { borderRadius: RAYON.carte, padding: ESPACE.l },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: ESPACE.l },
  headIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headTitle: { fontSize: 18, fontWeight: '800', color: T.ink },
  headSub: { fontSize: 13, color: T.muted, marginTop: 2, lineHeight: 18 },
  label: { fontSize: 14, fontWeight: '700', color: T.ink, marginTop: ESPACE.xl, marginBottom: ESPACE.m },
  subTitle: { fontSize: 16, fontWeight: '800', color: T.ink, marginBottom: 12 },
  hintRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 6 },
  hint: { flex: 1, fontSize: 13, color: T.muted, lineHeight: 18 },
  hintWarn: { color: ETATS.alerte.texte },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  numRow: { flexDirection: 'row', marginHorizontal: -6 },
  numCol: { flex: 1, paddingHorizontal: 6 },
  numWrap: { justifyContent: 'center' },
  numField: { textAlign: 'center', fontSize: 17, fontWeight: '600' },
  numUnit: { position: 'absolute', right: 16, fontSize: 15, color: T.muted },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: ESPACE.m,
  },
  lineLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink, marginRight: ESPACE.m },
  seg: { flexDirection: 'row', backgroundColor: T.subtle, borderRadius: RAYON.segment, padding: ESPACE.xs },
  segBtn: {
    flex: 1,
    minHeight: TAILLES.boutonPetit,
    borderRadius: RAYON.segmentInterieur,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  segOn: {
    backgroundColor: MARCHE.card,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segTxt: { ...TYPO.boutonPetit, color: T.muted, textAlign: 'center', lineHeight: 18 },
  segTxtOn: { color: T.ink, fontWeight: '700' },
  segTag: { fontSize: 12, fontWeight: '500', color: T.muted, marginTop: 2, textAlign: 'center' },
  repere: {
    backgroundColor: MARCHE.card,
    borderWidth: 1,
    borderColor: MARCHE.border,
    borderRadius: RAYON.carte,
    paddingHorizontal: ESPACE.l,
    paddingVertical: ESPACE.l,
    marginTop: ESPACE.m,
  },
  repereT: { fontSize: 16, fontWeight: '600', color: MARCHE.ink },
  repereS: { fontSize: 13, lineHeight: 18, color: MARCHE.muted, marginTop: 3 },
  mChip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: ESPACE.m,
    borderRadius: RAYON.puce,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    marginRight: 8,
    marginBottom: 8,
  },
  mDot: { width: 8, height: 8, borderRadius: 4, marginRight: ESPACE.s },
  mTxt: { ...TYPO.boutonPetit, color: T.ink },
  kgChip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingLeft: ESPACE.m,
    paddingRight: ESPACE.s,
    borderRadius: RAYON.puce,
    backgroundColor: T.brandSoft,
    marginRight: 8,
    marginBottom: 8,
  },
  kgTxt: { ...TYPO.boutonPetit, color: T.brandDark, marginRight: 6 },
  addRow: { flexDirection: 'row', alignItems: 'center' },
  addField: { flex: 1, marginRight: ESPACE.m },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: MARCHE.noir,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeBox: { marginTop: ESPACE.xl, paddingTop: 20, borderTopWidth: 1, borderTopColor: T.border },
  plateGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  plateCell: { width: '50%', padding: 6 },
  plate: {
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.border,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: MARCHE.card,
  },
  plateOn: { borderColor: MARCHE.vert, backgroundColor: T.brandSoft },
  plateKg: { fontSize: 15, fontWeight: '800', color: T.ink, marginBottom: 8 },
  previewBox: { marginTop: ESPACE.xl, borderRadius: RAYON.petit, backgroundColor: T.brandSoft, padding: ESPACE.l },
  previewTitle: { fontSize: 14, fontWeight: '800', color: T.brandDark, marginBottom: 8 },
  loadLine: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 },
  loadTxt: { flex: 1, fontSize: 14, color: T.ink, lineHeight: 20 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  dayTxt: { ...TYPO.boutonPetit, color: T.muted, textTransform: 'uppercase' },
  dayTxtOn: { color: MARCHE.surAccent },
  sleepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: ESPACE.m,
    paddingHorizontal: ESPACE.m,
    paddingVertical: ESPACE.s,
    borderRadius: RAYON.puce,
    backgroundColor: T.brandSoft,
  },
  sleepPillWarn: { backgroundColor: selonMode('#FFF4E0', '#3A2A10') },
  sleepTxt: { marginLeft: ESPACE.s, ...TYPO.boutonPetit, color: T.brandDark },
  best: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TAILLES.bouton,
    paddingHorizontal: ESPACE.l,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: MARCHE.card,
    marginBottom: ESPACE.m,
  },
  bestOn: { backgroundColor: MARCHE.noir, borderColor: MARCHE.noir },
  bestTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: T.ink },
  progress: { marginBottom: ESPACE.m },
  progressBars: { flexDirection: 'row', marginHorizontal: -3 },
  progressBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    marginHorizontal: 3,
    backgroundColor: T.border,
  },
  progressOn: { backgroundColor: MARCHE.accent },
  progressTxt: { fontSize: 13, fontWeight: '700', color: T.muted, marginTop: 8 },
  navRow: { flexDirection: 'row', alignItems: 'center', marginTop: ESPACE.l },
  backBtn: {
    width: 52,
    height: 52,
    borderRadius: RAYON.bouton,
    borderWidth: 1,
    borderColor: T.borderInput,
    backgroundColor: MARCHE.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ESPACE.m,
  },
  missing: { fontSize: 13, color: T.muted, textAlign: 'center', marginTop: ESPACE.s },
  recapRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: ESPACE.m },
  recapSep: { borderTopWidth: 1, borderTopColor: T.border },
  recapIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: T.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  recapTitle: { fontSize: 15, fontWeight: '700', color: T.ink },
  recapSub: { fontSize: 13, color: T.muted, marginTop: 2, lineHeight: 18 },
  link: { fontSize: 14, fontWeight: '700', color: T.brandDark },
  accCard: { marginBottom: 12, paddingVertical: 16 },
  accHead: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  accBody: { marginTop: 8 },
}));
