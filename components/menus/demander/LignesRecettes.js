// Lignes de résultats côté recettes : Voir, Ajouter à ma semaine, Remplacer le repas. Toute modification de la
// semaine passe par une confirmation ; un repas n'est jamais changé sans accord.
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { T } from '../theme';
import { ETATS, RAYON } from '../../ui/marche';
import Bouton from './Bouton';
import RecipeVisual from '../RecipeVisual';
import { warningList } from '../Sheets';
import { useMenus, conflictList } from '../MenusContext';
import useT from '../useT';
import { jourDeDate, repasDuPlan } from '../../../lib/menus/demanderRecettes';
import { creerStyles } from '../../ui/apparence';
import TexteEquilibre from '../../ui/TexteEquilibre';
import { dureeTexte } from '../../../lib/menus/duree';

const PHOTO = 172; // hauteur de la photo en tête de carte
const MAX_NOMS = 4;

const cap = (s) => (typeof s === 'string' && s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export default function LignesRecettes({ actions, meta, fait, marquerFait, onVoir }) {
  const t = useT();
  const m = useMenus();
  const { plan, texts, lang } = m;
  const occupe = useRef(false);
  const [choix, setChoix] = useState(null); // recette à placer (choix du repas)

  const repas = useMemo(() => repasDuPlan(plan), [plan]);
  const libelleRepas = (r) => {
    const jour = t(`days.long.${r.day}`);
    const nomRepas = String(t(`slot.${r.slot}`));
    // Allemand : nom commun, la majuscule reste.
    const moment = String(lang).startsWith('de') ? nomRepas : nomRepas.toLocaleLowerCase(lang || undefined);
    return `${jour} ${moment}`;
  };
  const titreRepas = (r) => {
    if (!r) return t('week.noMeal');
    if (r.free) return t('week.free');
    if (!r.recipeId) return t('week.noMeal');
    try {
      return m.recipeById.get(r.recipeId) ? texts.recipeTitle(r.recipeId) : t('week.unavailable');
    } catch {
      return t('week.unavailable');
    }
  };
  const titreRecette = (id) => {
    try {
      return texts.recipeTitle(id);
    } catch {
      return String(id);
    }
  };

  // Noms des ingrédients à montrer : les premiers, puis « +n ».
  const nomsDe = (keys) => {
    const noms = [];
    for (const k of Array.isArray(keys) ? keys : []) {
      try {
        const n = texts.ingredientName(k);
        if (n) noms.push(n);
      } catch {
        /* ingrédient sans nom : ignoré */
      }
    }
    const reste = noms.length - MAX_NOMS;
    return `${noms.slice(0, MAX_NOMS).join(', ')}${reste > 0 ? ` +${reste}` : ''}`;
  };

  const confirmer = (recette, repasVise, cle) => {
    if (occupe.current || !recette || !repasVise) return;
    let avert = '';
    try {
      const w = m.conflictOf(recette);
      if (w)
        avert = w.found
          ? t('myRecipes.warnFound', {
              list: recette.custom ? warningList(w, t) : conflictList(w, t),
            })
          : t('myRecipes.warnUnknown');
    } catch {
      avert = '';
    }
    const msg = t('month.replaceQ', { old: titreRepas(repasVise), new: titreRecette(recette.id) });
    Alert.alert(
      `${t('month.addTitle')} (${libelleRepas(repasVise)})`,
      `${msg}${avert ? `\n\n${avert}` : ''}`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('month.replace'),
          onPress: async () => {
            if (occupe.current) return;
            occupe.current = true;
            try {
              await m.swap(repasVise.key, recette.id, { manual: true });
              marquerFait(cle);
              setChoix(null);
            } catch {
              Alert.alert(t('demander.erreur'));
            } finally {
              occupe.current = false;
            }
          },
        },
      ]
    );
  };

  if (choix) {
    return (
      <View>
        <TouchableOpacity
          onPress={() => setChoix(null)}
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={s.retour}
        >
          <Ionicons name="chevron-back" size={16} color={T.ink} />
          <Text style={s.retourTxt}>{titreRecette(choix.id)}</Text>
        </TouchableOpacity>
        <TexteEquilibre style={s.sous}>{t('demander.choisirRepas')}</TexteEquilibre>
        {repas.length === 0 ? <TexteEquilibre style={s.sous}>{t('demander.pasDeRepas')}</TexteEquilibre> : null}
        {repas.map((r) => (
          <TouchableOpacity
            key={r.key}
            onPress={() => confirmer(choix, r, `${choix.id}|${r.key}`)}
            accessibilityRole="button"
            style={s.repas}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.repasJour}>{cap(libelleRepas(r))}</Text>
              <Text style={s.repasTitre} numberOfLines={1}>
                {titreRepas(r)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={T.muted} />
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  return (
    <View>
      {actions.map((a, k) => {
        const recette = m.recipeById.get(a.recetteId);
        if (!recette) return null;
        const jour = a.jour ? jourDeDate(plan, a.jour) : -1;
        const vise = jour >= 0 ? repas.find((x) => x.day === jour && x.slot === a.moment) : null;
        const cle = vise ? `${recette.id}|${vise.key}` : `${recette.id}|libre`;
        const ok = !!fait[cle];
        const info = meta && meta[recette.id];
        const titre = titreRecette(recette.id);
        const presents = nomsDe(info && info.presents);
        const manque = nomsDe(info && info.manque);
        return (
          <View key={`${a.type}-${recette.id}-${k}`} style={s.carte}>
            {/* Photo, titre et ingrédients : toute la zone ouvre la recette, comme « Voir ». */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onVoir ? () => onVoir(recette.id) : undefined}
              disabled={!onVoir}
              accessibilityRole={onVoir ? 'button' : undefined}
            >
              <RecipeVisual recipe={recette} height={PHOTO} />
              <View style={s.corps}>
                <Text style={s.titre} numberOfLines={2}>
                  {titre}
                </Text>
                <View style={s.metas}>
                  {recette.timeMin ? (
                    <View style={s.metaBloc}>
                      <Ionicons name="time-outline" size={16} color={T.muted} />
                      <Text style={s.meta}>{dureeTexte(t, recette.timeMin)}</Text>
                    </View>
                  ) : null}
                  {recette.kcal ? (
                    <View style={s.metaBloc}>
                      <Ionicons name="flame-outline" size={16} color={T.muted} />
                      <Text style={s.meta}>{`${recette.kcal} ${t('kcal')}`}</Text>
                    </View>
                  ) : null}
                </View>
                {info ? (
                  <View style={s.ingredients}>
                    {presents || !info.manquants ? (
                      <View style={s.ligne}>
                        <Ionicons name="checkmark-circle" size={18} color={ETATS.succes.texte} />
                        <Text style={s.present} numberOfLines={2}>
                          {info.manquants ? presents : t('demander.toutPresent')}
                        </Text>
                      </View>
                    ) : null}
                    {info.manquants > 0 ? (
                      <View style={s.ligne}>
                        <Ionicons name="basket-outline" size={18} color={T.muted} />
                        <Text style={s.manque} numberOfLines={2}>
                          {manque
                            ? t('fridge.missing', { list: manque })
                            : t('demander.manquants', { n: info.manquants })}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </TouchableOpacity>
            <View style={s.actions}>
              {onVoir ? (
                <Bouton
                  blanc={a.type !== 'voir_recette' && !!vise}
                  icon="eye-outline"
                  label={t('demander.voir')}
                  onPress={() => onVoir(recette.id)}
                  style={s.bouton}
                />
              ) : null}
              {a.type === 'voir_recette' || !vise ? (
                <Bouton
                  blanc
                  icon={ok ? 'checkmark' : 'calendar-outline'}
                  label={ok ? t('demander.ajoute') : t('month.addTitle')}
                  disabled={ok}
                  onPress={() => setChoix(recette)}
                  style={s.bouton}
                />
              ) : (
                <Bouton
                  icon={ok ? 'checkmark' : 'swap-horizontal'}
                  label={
                    ok
                      ? t('demander.remplace')
                      : t(
                          a.type === 'ajouter_recette'
                            ? 'demander.ajouterRepas'
                            : 'demander.remplacerRepas',
                          {
                            repas: libelleRepas(vise),
                          }
                        )
                  }
                  disabled={ok}
                  onPress={() => confirmer(recette, vise, cle)}
                  style={s.bouton}
                />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = creerStyles(() => ({
  carte: {
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    marginBottom: 16,
    backgroundColor: T.card,
    overflow: 'hidden',
  },
  corps: { paddingHorizontal: 16, paddingTop: 12 },
  titre: { fontSize: 17, lineHeight: 22, fontWeight: '800', color: T.ink },
  metas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 8 },
  metaBloc: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 13, color: T.muted },
  ingredients: { marginTop: 12, gap: 8 },
  ligne: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  present: { flex: 1, fontSize: 14, lineHeight: 18, fontWeight: '600', color: ETATS.succes.texte },
  manque: { flex: 1, fontSize: 14, lineHeight: 18, color: T.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 16 },
  bouton: { flexGrow: 1 },
  retour: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  retourTxt: { fontSize: 14, fontWeight: '700', color: T.ink, marginLeft: 4, flex: 1 },
  sous: { fontSize: 13, color: T.muted, marginBottom: 12 },
  repas: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RAYON.carte,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
    backgroundColor: T.card,
  },
  repasJour: { fontSize: 13, fontWeight: '700', color: T.ink },
  repasTitre: { fontSize: 12.5, color: T.muted, marginTop: 1 },
}));
