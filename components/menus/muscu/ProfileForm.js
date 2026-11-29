// Fiche sportive de la section Muscu : sexe, âge, taille, poids, objectif, entraînements, lieu et niveau.
import React, { memo, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { T, TAILLES } from '../theme';
import { Chip, Stepper, Field, PrimaryButton } from '../ui';
import useT from '../useT';
import {
  GOALS,
  PACES,
  JOBS,
  TRAIN_MINUTES,
  MEALS_CHOICES,
  LEVELS,
  PLACES,
  muscuComplete,
  hourLabel,
} from '../../../lib/menus/muscu';

export const parseNum = (txt, min, max) => {
  const brut = String(txt).replace(',', '.').trim();
  if (brut === '') return null;
  const v = Number(brut);
  return Number.isFinite(v) && v >= min && v <= max ? v : undefined;
};

const NumField = ({ value, onCommit, min, max, decimals, placeholder }) => {
  const [txt, setTxt] = useState(value == null ? '' : String(value));
  useEffect(() => {
    setTxt((cur) => (parseNum(cur, min, max) === value ? cur : value == null ? '' : String(value)));
  }, [value, min, max]);
  return (
    <Field
      value={txt}
      placeholder={placeholder}
      keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
      maxLength={5}
      style={s.numField}
      onChangeText={(v) => {
        setTxt(v);
        const n = parseNum(v, min, max);
        if (n !== undefined && n !== value) onCommit(n);
      }}
      onEndEditing={() => {
        if (parseNum(txt, min, max) === undefined) setTxt(value == null ? '' : String(value));
      }}
    />
  );
};

const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;

const ProfileForm = memo(function ProfileForm({ v, onPatch, onDone, doneLabel }) {
  const t = useT();
  const ok = muscuComplete(v);
  return (
    <Card>
      <Text style={s.cardTitle}>{t('muscu.formTitle')}</Text>
      <Text style={s.rowHint}>{t('muscu.formHint')}</Text>

      <Text style={s.fieldLabel}>{t('nutri.sex')}</Text>
      <View style={s.wrap}>
        {['f', 'm'].map((x) => (
          <Chip
            key={x}
            label={t(x === 'f' ? 'nutri.female' : 'nutri.male')}
            on={v.sex === x}
            onPress={() => onPatch({ sex: x })}
          />
        ))}
      </View>
      <View style={s.numRow}>
        <View style={s.numCol}>
          <Text style={s.fieldLabel}>{t('nutri.age')}</Text>
          <NumField value={v.age} min={14} max={100} onCommit={(n) => onPatch({ age: n })} />
        </View>
        <View style={s.numCol}>
          <Text style={s.fieldLabel}>{t('nutri.height')}</Text>
          <NumField
            value={v.heightCm}
            min={120}
            max={230}
            onCommit={(n) => onPatch({ heightCm: n })}
          />
        </View>
        <View style={s.numCol}>
          <Text style={s.fieldLabel}>{t('nutri.weight')}</Text>
          <NumField
            value={v.weightKg}
            min={30}
            max={300}
            decimals
            onCommit={(n) => onPatch({ weightKg: n })}
          />
        </View>
      </View>
      <Text style={s.fieldLabel}>{t('muscu.bodyFat')}</Text>
      <NumField
        value={v.bodyFat}
        min={3}
        max={60}
        decimals
        placeholder={t('muscu.bodyFatPlaceholder')}
        onCommit={(n) => onPatch({ bodyFat: n })}
      />
      <Text style={s.rowHint}>{t('muscu.bodyFatHint')}</Text>

      <Text style={s.label}>{t('muscu.goal')}</Text>
      <View style={s.wrap}>
        {GOALS.map((g) => (
          <Chip
            key={g}
            label={t(`muscu.goal_${g}`)}
            on={v.goal === g}
            onPress={() => onPatch({ goal: g })}
          />
        ))}
      </View>
      <Text style={s.rowHint}>{t(`muscu.goalHint_${v.goal}`)}</Text>
      {v.goal !== 'maintien' ? (
        <>
          <Text style={s.fieldLabel}>{t('muscu.pace')}</Text>
          <View style={s.wrap}>
            {PACES.map((p) => (
              <Chip
                key={p}
                label={t(`muscu.pace_${p}`)}
                on={v.pace === p}
                onPress={() => onPatch({ pace: p })}
              />
            ))}
          </View>
        </>
      ) : null}

      <Text style={s.label}>{t('muscu.training')}</Text>
      <View style={s.lineRow}>
        <Text style={s.lineLabel}>{t('muscu.trainDays')}</Text>
        <Stepper
          value={v.trainDays}
          min={0}
          max={7}
          onChange={(n) => onPatch({ trainDays: n })}
          label={t('muscu.trainDays')}
        />
      </View>
      {v.trainDays > 0 ? (
        <>
          <Text style={s.fieldLabel}>{t('muscu.trainMin')}</Text>
          <View style={s.wrap}>
            {TRAIN_MINUTES.map((n) => (
              <Chip
                key={n}
                small
                label={t('muscu.minutes', { n })}
                on={v.trainMin === n}
                onPress={() => onPatch({ trainMin: n })}
              />
            ))}
          </View>
          <View style={s.lineRow}>
            <Text style={s.lineLabel}>{t('muscu.trainHour')}</Text>
            <Stepper
              value={v.trainHour}
              min={5}
              max={23}
              format={(n) => hourLabel(n * 60)}
              onChange={(n) => onPatch({ trainHour: n })}
              label={t('muscu.trainHour')}
            />
          </View>
        </>
      ) : null}
      <View style={s.lineRow}>
        <Text style={s.lineLabel}>{t('muscu.wakeHour')}</Text>
        <Stepper
          value={v.wakeHour}
          min={4}
          max={12}
          format={(n) => hourLabel(n * 60)}
          onChange={(n) => onPatch({ wakeHour: n })}
          label={t('muscu.wakeHour')}
        />
      </View>
      <Text style={s.fieldLabel}>{t('muscu.place')}</Text>
      <View style={s.wrap}>
        {PLACES.map((p) => (
          <Chip
            key={p}
            icon={
              p === 'salle' ? 'barbell-outline' : p === 'maison' ? 'home-outline' : 'body-outline'
            }
            label={t(`muscu.place_${p}`)}
            on={v.place === p}
            onPress={() => onPatch({ place: p })}
          />
        ))}
      </View>
      <Text style={s.fieldLabel}>{t('muscu.level')}</Text>
      <View style={s.wrap}>
        {LEVELS.map((l) => (
          <Chip
            key={l}
            label={t(`muscu.level_${l}`)}
            on={v.level === l}
            onPress={() => onPatch({ level: l })}
          />
        ))}
      </View>
      <Text style={s.rowHint}>{t(`muscu.levelHint_${v.level}`)}</Text>
      <Text style={s.fieldLabel}>{t('muscu.job')}</Text>
      <View style={s.wrap}>
        {JOBS.map((j) => (
          <Chip
            key={j}
            label={t(`muscu.job_${j}`)}
            on={v.job === j}
            onPress={() => onPatch({ job: j })}
          />
        ))}
      </View>
      <Text style={s.fieldLabel}>{t('muscu.meals')}</Text>
      <View style={s.wrap}>
        {MEALS_CHOICES.map((n) => (
          <Chip
            key={n}
            label={String(n)}
            on={v.meals === n}
            onPress={() => onPatch({ meals: n })}
          />
        ))}
      </View>

      <PrimaryButton
        label={doneLabel || t('muscu.seePlan')}
        icon="barbell-outline"
        disabled={!ok}
        onPress={onDone}
        style={{ marginTop: 20 }}
      />
      {!ok ? <Text style={[s.rowHint, { textAlign: 'center' }]}>{t('muscu.missing')}</Text> : null}
    </Card>
  );
});

export default ProfileForm;

const s = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: TAILLES.rayonCarte,
    padding: 16,
    borderWidth: 1,
    borderColor: T.border,
  },
  cardTitle: { fontSize: 17, fontWeight: '700', color: T.ink },
  rowHint: { fontSize: 13, color: T.muted, marginTop: 4, lineHeight: 18 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  label: { fontSize: 15, fontWeight: '700', color: T.ink, marginTop: 22, marginBottom: 10 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: T.muted, marginTop: 12, marginBottom: 6 },
  numRow: { flexDirection: 'row', marginHorizontal: -4 },
  numCol: { flex: 1, paddingHorizontal: 4 },
  numField: { textAlign: 'center' },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  lineLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink, marginRight: 10 },
});
