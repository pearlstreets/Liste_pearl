// Ingrédients « J'adore / J'évite / Jamais » (moteur de goûts : gouts.ingredients) pour tout le foyer ou une
// personne. Enregistré à chaque touche, pris en compte à la prochaine composition. « Jamais » écarte les plats
// qui en contiennent ; « J'évite » les fait passer après ; « J'adore » devant. Rien n'est perdu : retirer un
// ingrédient le remet en neutre.
// Section unique : les anciens « Ingrédients à éviter » du profil (profile.excludedIngredients, hors allergies)
// y apparaissent en « Jamais » pour tout le foyer ; les changer passe par onChange (brouillon ou profil).
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { useMenus } from '../MenusContext';
import useT from '../useT';
import { T } from '../theme';
import { Chip, Field } from '../ui';
import { creerStyles } from '../../ui/apparence';
import { norm, cleanMembers, ALLERGEN_CHOICES } from '../../../lib/menus';
import { FOYER } from '../../../lib/menus/goutsModele';
import { preferenceIngredient } from './api';
import { exclusHorsAllergies, lignesFusionnees } from './logique';

export const NIVEAUX_AFFICHES = ['adore', 'evite', 'jamais'];
const LIBELLES = { adore: "J'adore", evite: "J'évite", jamais: 'Jamais' };

/** Préférences d'une personne (ou du foyer, qui = null) : [{ key, niveau }] dans l'ordre d'ajout. */
export function preferencesDe(gouts, qui) {
  const table = gouts && gouts.ingredients ? gouts.ingredients[qui || FOYER] : null;
  if (!table || typeof table !== 'object') return [];
  return Object.entries(table)
    .filter(([k, n]) => typeof k === 'string' && NIVEAUX_AFFICHES.includes(n))
    .map(([key, niveau]) => ({ key, niveau }));
}

/** Anciens « Ingrédients à éviter » du profil (hors allergies). */
export const exclusDuProfil = (profile) => exclusHorsAllergies(profile, ALLERGEN_CHOICES);
export { lignesFusionnees };

/** Ingrédients dont le nom contient la recherche (2 lettres au moins), sans ceux déjà réglés, 8 au plus. */
export function chercherIngredients(q, ingredients, nomDe, exclus) {
  const n = norm(q || '');
  if (n.length < 2) return [];
  const deja = new Set(exclus || []);
  const out = [];
  for (const key of Object.keys(ingredients || {})) {
    if (deja.has(key)) continue;
    let nom = key;
    try {
      nom = nomDe(key) || key;
    } catch {
      nom = key;
    }
    if (norm(nom).includes(n)) out.push({ key, nom });
    if (out.length >= 8) break;
  }
  return out;
}

/**
 * profil / onChange : profil où lire et modifier les anciens écartés (brouillon de la fenêtre Goûts, ou profil
 * des Réglages). onChampFocus(vue) : la fenêtre parente fait défiler le champ en haut, suggestions visibles.
 */
function PreferencesIngredients({ profil, onChange, onChampFocus }) {
  const t = useT();
  const { gouts, profile, ingredients, texts } = useMenus();
  const exclus = useMemo(() => (onChange ? exclusDuProfil(profil || profile) : []), [onChange, profil, profile]);
  const champ = useRef(null);
  // « Enregistré » quelques secondes après chaque touche : tout est pris en compte tout de suite
  const [enregistre, setEnregistre] = useState(0);
  useEffect(() => {
    if (!enregistre) return undefined;
    const h = setTimeout(() => setEnregistre(0), 2500);
    return () => clearTimeout(h);
  }, [enregistre]);
  const membres = useMemo(() => {
    try {
      return cleanMembers(profile && profile.members);
    } catch {
      return [];
    }
  }, [profile]);
  const [qui, setQui] = useState(null); // null = tout le foyer
  const quiOk = qui && membres.some((m) => m.id === qui) ? qui : null;
  const [q, setQ] = useState('');
  const [enCours, setEnCours] = useState(null); // ingrédient choisi, niveau pas encore touché
  const nomDe = (k) => (texts && texts.ingredientName ? texts.ingredientName(k) : k);
  const prefs = useMemo(() => preferencesDe(gouts, quiOk), [gouts, quiOk]);
  const lignes = useMemo(
    () => lignesFusionnees(prefs, exclus, enCours, !quiOk),
    [prefs, exclus, enCours, quiOk]
  );
  const trouves = useMemo(
    () => chercherIngredients(q, ingredients, nomDe, lignes.map((l) => l.key)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, ingredients, texts, lignes.length]
  );
  const retirerExclu = (key) => {
    const ex = (profil || profile || {}).excludedIngredients;
    if (onChange && Array.isArray(ex)) onChange({ excludedIngredients: ex.filter((k) => k !== key) });
  };
  // Ligne écartée du profil : retirer = l'écarté du profil ET le niveau du moteur s'il en avait un, sinon la
  // ligne réapparaîtrait avec ce niveau.
  const retirerLigne = (l) => {
    if (l.exclu) {
      retirerExclu(l.key);
      if (l.moteur) preferenceIngredient(quiOk, l.key, 'neutre').catch(() => {});
    } else if (l.niveau) poser(l.key, 'neutre');
    else setEnCours(null);
  };
  const poser = (key, niveau, exclu) => {
    if (enCours === key) setEnCours(null);
    if (exclu) {
      // déjà en « Jamais » : rien à changer, on confirme quand même
      if (niveau === 'jamais') return setEnregistre(Date.now());
      retirerExclu(key);
    }
    preferenceIngredient(quiOk, key, niveau).catch(() => {});
    if (!exclu) setEnregistre(Date.now());
  };
  return (
    <View>
      <Text style={s.intro}>
        {t(
          'gouts.ingredients.intro',
          'Comptés à la prochaine composition : « Jamais » écarte les plats qui en contiennent.'
        )}
      </Text>
      {membres.length ? (
        <View style={s.wrap}>
          <Chip label={t('gouts.ingredients.foyer', 'Tout le foyer')} on={!quiOk} onPress={() => setQui(null)} small />
          {membres.map((m, i) => (
            <Chip
              key={m.id}
              label={(m.name && m.name.trim()) || t('nutri.person', { n: i + 1 })}
              on={quiOk === m.id}
              onPress={() => setQui(m.id)}
              small
            />
          ))}
        </View>
      ) : null}
      <View ref={champ} collapsable={false}>
      <Field
        value={q}
        onFocus={onChampFocus ? () => onChampFocus(champ.current) : undefined}
        onChangeText={setQ}
        placeholder={t('gouts.ingredients.chercher', 'Ajouter un ingrédient')}
        autoCorrect={false}
        returnKeyType="done"
      />
      </View>
      {trouves.length ? (
        <View style={[s.wrap, { marginTop: 10 }]}>
          {trouves.map((f) => (
            <Chip
              key={f.key}
              icon="add"
              label={f.nom}
              on={false}
              onPress={() => {
                setEnCours(f.key);
                setQ('');
              }}
            />
          ))}
        </View>
      ) : null}
      {enregistre ? (
        <View style={s.ok} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle" size={16} color={T.ink} />
          <Text style={s.okTxt} numberOfLines={2}>
            {t('fix3.ingredients.enregistre', 'Enregistré, compté à la prochaine composition')}
          </Text>
        </View>
      ) : null}
      {lignes.length === 0 ? (
        <Text style={s.rien}>{t('gouts.ingredients.rien', 'Aucun ingrédient réglé pour l’instant.')}</Text>
      ) : null}
      {lignes.map((l) => (
        <View key={l.key} style={s.ligne}>
          <View style={s.ligneHaut}>
            <Text style={s.nom} numberOfLines={1}>
              {nomDe(l.key)}
            </Text>
            <TouchableOpacity
              onPress={() => retirerLigne(l)}
              accessibilityRole="button"
              accessibilityLabel={`${t('gouts.ingredients.retirer', 'Retirer')} ${nomDe(l.key)}`}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={s.retirer}
            >
              <Ionicons name="close" size={18} color={T.muted} />
            </TouchableOpacity>
          </View>
          <View style={s.wrap}>
            {NIVEAUX_AFFICHES.map((n) => (
              <Chip
                key={n}
                small
                label={t(`gouts.ingredients.${n}`, LIBELLES[n])}
                on={l.niveau === n}
                onPress={() => poser(l.key, n, l.exclu)}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export default memo(PreferencesIngredients);

const s = creerStyles(() => ({
  intro: { fontSize: 15, color: T.muted, lineHeight: 21, marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  ok: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 4 },
  okTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink },
  rien: { fontSize: 14, color: T.muted, marginTop: 12 },
  ligne: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: T.border },
  ligneHaut: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, minHeight: 32 },
  nom: { flex: 1, fontSize: 16, fontWeight: '600', color: T.ink },
  retirer: { width: 44, height: 32, alignItems: 'flex-end', justifyContent: 'center' },
}));
