// Case « Mangé » discrète d'une carte de repas (jour même et jours passés) : écrit dans MENUS_SUIVI avec la
// même fonction que l'écran Aujourd'hui (basculerRepasPlan).
import React, { memo, useEffect, useState } from 'react';
import { Animated, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import useT from '../useT';
import {
  basculerRepasPlan,
  dateDe,
  dateDuRepas,
  ecouterSuivi,
  lireSuivi,
  repasMange,
  suiviEnMemoire,
} from '../../../lib/menus/suivi';
import { MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import { usePop } from '../../ui/anim';

const C = MARCHE || {};
let lecture = null;

// MenusContext chargé à l'appel seulement : la carte reste importable seule (tests des prix).
function usePlan() {
  const { useMenus } = require('../MenusContext');
  const m = useMenus();
  return { plan: m && m.plan ? m.plan : null, profile: m ? m.profile : null };
}

function useSuiviPartage() {
  const [v, setV] = useState(() => suiviEnMemoire());
  useEffect(() => {
    const off = ecouterSuivi(setV);
    if (!suiviEnMemoire()) {
      if (!lecture) lecture = lireSuivi().finally(() => (lecture = null));
    } else setV(suiviEnMemoire());
    return off;
  }, []);
  return v;
}

function CaseMangeVisible({ date, meal, recipe, title, side, profile }) {
  const t = useT();
  const suivi = useSuiviPartage();
  const on = !!suivi && repasMange(suivi, date, `menu:${meal.key}`, recipe.id);
  // petit pop de l'icône quand le repas passe à « mangé » (rien si les animations sont réduites)
  const pop = usePop(on);
  return (
    <TouchableOpacity
      onPress={() => {
        // repas coché : petite vibration et son « repas mangé » (modules chargés à l'appel, la carte reste
        // importable seule) ; décoché : rien
        if (!on) {
          try {
            require('../../../lib/natif/haptique').leger();
          } catch {}
          try {
            require('../../../lib/natif/sons').jouerSon('repas_mange');
          } catch {}
        }
        basculerRepasPlan(date, meal, recipe, title, side, null, profile);
      }}
      style={[s.case, on && s.caseOn]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={t('suivi.mange')}
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
    >
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Ionicons
          name={on ? 'checkmark-circle' : 'ellipse-outline'}
          size={16}
          color={on ? C.terra : C.faint}
        />
      </Animated.View>
      <Text style={[s.txt, on && { color: C.ink }]} numberOfLines={1}>{t('suivi.mange')}</Text>
    </TouchableOpacity>
  );
}

function CaseMange({ meal, recipe, title, side }) {
  const { plan, profile } = usePlan();
  // Repas du plan de la semaine seulement (pas une proposition du menu express ni une autre semaine).
  const duPlan = !!meal && !!plan && Array.isArray(plan.meals) && plan.meals.includes(meal);
  const date = duPlan ? dateDuRepas(plan.weekStart, meal.day) : null;
  if (!date || !recipe || meal.free || date > dateDe()) return null;
  return (
    <CaseMangeVisible date={date} meal={meal} recipe={recipe} title={title} side={side} profile={profile} />
  );
}

export default memo(CaseMange);

const s = creerStyles(() => ({
  case: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 2,
    marginTop: 8,
  },
  caseOn: {},
  txt: { fontSize: 13, color: C.muted, marginLeft: 5 },
}));
