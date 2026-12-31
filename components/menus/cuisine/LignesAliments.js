// Aliments de l'action en cours, une grande carte chacun : nom, coupe et quantité à gauche, photo bord à bord à
// droite (l'aliment déjà coupé dès que sa photo est en ligne, sinon entier). À couper : on touche la carte une
// fois fait. À ajouter : numéro d'ordre. Beaucoup d'aliments : les cartes passent sur deux colonnes.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import useT from '../useT';
import ImageCache from '../../ui/ImageCache';
import { isolerUnitesLatines } from '../../../lib/texteBidi';
import { lierQuantite, lierUnites } from '../../../lib/menus/espacesInsecables';
import { remoteCoupeSource, remoteIngredientSource } from '../../../lib/menus/photoManifest';
import { useManifestVersion } from '../../../services/photoManifest';
import { getTexts } from '../../../lib/menus/recipes';
import { isMondeId } from '../../../lib/menus/catalog';
import { actionsDeRecette } from '../../../lib/menus/actions';
import { quantitesDeRecette } from '../../../lib/menus/quantites';
import { formatQty } from '../../../lib/menus/scaling';
import { longueurVue, premierePhrase } from '../../../lib/menus/phrases';
import { dureeTexte } from '../../../lib/menus/duree';
import { cesure } from '../../../lib/menus/cesure';
import { C } from './ui';

/** Au-delà, « + N » ouvre la feuille des ingrédients. */
export const LIGNES_MAX = 12;
/** Dès ce nombre d'aliments, deux colonnes. */
const DEUX_COLONNES = 7;
/** Écran trop petit une fois tout réduit : deux colonnes dès 3 aliments. */
const CRAN_COLONNES = 6;
// Hauteur d'une carte à chaque cran de réduction de l'écran, selon le nombre d'aliments
const HAUTEURS = [126, 112, 100, 88, 78, 68];
const HAUTEURS_SERREES = [94, 88, 82, 76, 72, 70]; // 5 ou 6 aliments
const HAUTEURS_DEUX = [104, 94, 84, 76, 68, 62];

/** Disposition pour n aliments : { deux, hauteur }. */
export function disposition(n, cran = 0) {
  const deux = n >= DEUX_COLONNES || (n > 2 && cran >= CRAN_COLONNES);
  const h = deux ? HAUTEURS_DEUX : n > 4 ? HAUTEURS_SERREES : HAUTEURS;
  return { deux, hauteur: h[Math.max(0, Math.min(h.length - 1, cran))] };
}

const REPERES = { min: null, minMax: null, temp: null, feu: null, couvert: false, frais: false };

/** Phrases d'une étape, sans leur point final. */
export function phrasesDe(texte, lang) {
  const out = [];
  let reste = texte;
  while (reste && out.length < 40) {
    const { titre, suite } = premierePhrase(reste, lang);
    if (titre) out.push(titre);
    reste = suite;
  }
  return out;
}

/**
 * Actions de chaque étape affichée, lues sur le texte français ; [] s'il manque ou ne correspond pas (recette
 * du monde dans une autre langue, recette personnelle). phrases : nombre de phrases françaises de l'étape.
 * parts : part de chaque aliment qui sert à cette étape (lignesAvecParts). reperes.eau : ml, pour ces personnes.
 */
export function actionsDesEtapes(recipe, steps, lang, persons) {
  if (!recipe || !steps || !steps.length) return [];
  try {
    const fr = getTexts('fr');
    const frSteps = isMondeId(recipe.id)
      ? lang === 'fr'
        ? steps
        : []
      : fr.recipeSteps(recipe.id) || [];
    if (frSteps.length !== steps.length) return [];
    const r = {
      frSteps,
      ingredients: recipe.ingredients,
      nomFr: (k) => fr.ingredientName(k),
    };
    const quantites = quantitesDeRecette(r);
    const echelle = persons > 0 && recipe.servings > 0 ? persons / recipe.servings : 1;
    return actionsDeRecette(r).map((liste, i) => {
      const phrases = phrasesDe(frSteps[i], 'fr').length;
      const { parts, eau } = quantites[i];
      const l = liste || [];
      // l'eau va à l'action dont la phrase la cite, sinon à celle d'avant
      const eaux = l.map(() => 0);
      eau.forEach((e) => {
        if (!l.length) return;
        const der = l.reduce((m, a, k) => (a.phrase <= e.phrase ? k : m), 0);
        const siennes = l.map((a, k) => k).filter((k) => l[k].phrase === l[der].phrase);
        // plusieurs actions dans la phrase : là où on la verse, pas à la cuisson qui suit
        const verse = siennes.find((k) => /^(?:ajouter|melanger|bouillir)$/.test(l[k].geste));
        eaux[verse ?? der] += e.ml * echelle;
      });
      return l.map((a, k) => ({
        ...a,
        phrases,
        parts,
        reperes: { ...REPERES, ...a.reperes, eau: eaux[k] || null },
        lignes: a.lignes || [],
      }));
    });
  } catch {
    return [];
  }
}

/**
 * Clés des aliments d'une action. Seule dans son étape, elle montre aussi ceux que seul le plan de cuisson a
 * reconnus, sauf à couper : une carte y porte toujours sa coupe.
 */
export function clesDeLAction(action, cles, seule = true) {
  const lues = ((action && action.lignes) || []).map((l) => l.key);
  if (action && (!seule || action.geste === 'couper')) return [...new Set(lues)];
  return [...new Set([...lues, ...(cles || [])])];
}

const phraseDeLAction = (action, texte, lang) => {
  const l = phrasesDe(texte, lang);
  return (action && action.phrases === l.length && l[action.phrase]) || l[0] || '';
};

const TITRE_LONG = 48;
const SUITE_PHRASE = /\s*(?:,(?!\d)|[;:(])|\s+(?:puis|en (?=\S+ant )|jusqu['’]à|pour|sans)\s/;
/** « Remplir la volaille avec la farce sans trop tasser, puis… » -> « Remplir la volaille avec la farce… » ; la suite est dans la consigne. */
export function debutDe(phrase, lang) {
  if (lang !== 'fr' || phrase.length <= TITRE_LONG) return phrase;
  if (/halal|casher|certifi|allerg|sans gluten/i.test(phrase)) return phrase; // à lire en entier
  // seulement si la phrase s'ouvre sur son verbe : « Dans un bol, … » coupé ne dirait plus rien
  if (!/^(?:(?:Bien|Laisser|Faire) )?\S+(?:er|ir|re)\s/.test(phrase)) return phrase;
  const i = phrase.search(SUITE_PHRASE);
  if (i < 12) return phrase;
  return `${phrase.slice(0, i).replace(/ (?:et|ou)$/, '')}…`;
}

/** Titre court : le geste, sinon la phrase de l'action (même découpage qu'en français), sinon la première. */
export function titreAction(action, texte, lang, t) {
  if (action && action.geste && action.geste !== 'autre') return t(`cook.geste.${action.geste}`);
  return debutDe(phraseDeLAction(action, texte, lang), lang);
}

/** Le titre dit-il déjà toute la consigne ? */
export const titreComplet = (action, texte, lang) =>
  !(action && action.geste && action.geste !== 'autre') &&
  phrasesDe(texte, lang).length < 2 &&
  debutDe(phraseDeLAction(action, texte, lang), lang) === phraseDeLAction(action, texte, lang);

/** Ce qui suit, en court : « Mélangez · Oignon » ; phrase trop longue : ses aliments (noms). */
export function suiteCourte(action, texte, noms, lang, t) {
  const titre = titreAction(action, texte, lang, t);
  if (action && action.geste && action.geste !== 'autre')
    return [titre, noms[0]].filter(Boolean).join(' · ');
  return longueurVue(titre) > 40 && noms.length ? noms.slice(0, 2).join(', ') : titre;
}

/** Repères d'une action, en pastilles : [{ cle, icone, texte }]. */
export function pastilles(reperes, t, lang) {
  const r = reperes || REPERES;
  const out = [];
  if (r.min > 0) {
    const long = Math.max(r.min, r.minMax || 0) >= 120;
    const plage = r.minMax > r.min;
    let texte;
    if (long)
      texte = [r.min, plage && r.minMax]
        .filter(Boolean)
        .map((n) => dureeTexte(t, n))
        .join(' - ');
    else if (r.min < 1 && !plage) texte = t('cook.repere.secondes', { n: Math.round(r.min * 60) });
    else texte = t('cook.k.min', { min: plage ? `${r.min}-${r.minMax}` : r.min });
    // « 2 minutes par face »
    if (r.fois > 1) texte = `${r.fois} × ${texte}`;
    out.push({ cle: 'min', icone: 'time-outline', texte });
  }
  if (r.eau) {
    const { amount, unit } = formatQty(r.eau, 'ml', { lang });
    out.unshift({
      cle: 'eau',
      icone: 'water-outline',
      texte: t('cook.repere.eau', { qte: `${amount} ${t(`units.${unit}`)}` }),
    });
  }
  if (r.temp) out.push({ cle: 'temp', icone: 'thermometer-outline', texte: `${r.temp} °C` });
  if (r.feu) out.push({ cle: 'feu', icone: 'flame-outline', texte: t(`cook.repere.${r.feu}`) });
  if (r.couvert)
    out.push({ cle: 'couvert', icone: 'radio-button-on-outline', texte: t('cook.repere.couvert') });
  if (r.frais) out.push({ cle: 'frais', icone: 'snow-outline', texte: t('cook.repere.frais') });
  return out.map((x) => ({ ...x, texte: lierUnites(isolerUnitesLatines(x.texte, lang)) }));
}

/** Nom et quantité séparés ; « Ail (gousses) », 2 -> Ail, 2 gousses (français, le nom y porte son unité). */
export function nomEtQuantite(qte, nom, lang) {
  const m = lang === 'fr' && /^(.+?) \((gousse|feuille|cube)s?\)$/.exec(nom);
  if (!m) return { nom, qte: qte || '' };
  if (!qte || /\p{L}/u.test(qte)) return { nom: m[1], qte: qte || '' };
  return { nom: m[1], qte: `${qte} ${m[2]}${/^(0|1|½|¼|¾)(\D|$)/.test(qte) ? '' : 's'}` };
}

// La taille vient du texte français : « 2 à 3 cm », « 0,5 cm » s'écrivent « 2-3 cm », « 0.5 cm » ailleurs
const UNITES = { ru: ['см', 'мм'], ar: ['سم', 'مم'], th: ['ซม.', 'มม.'] };
export function tailleVue(taille, lang) {
  if (!taille) return '';
  let s = taille;
  if (lang && lang !== 'fr') {
    s = s.replace(/\s*(?:à|ou)\s*/g, '-');
    if (['en', 'zh', 'ja', 'th', 'ar'].includes(lang)) s = s.replace(/(\d),(\d)/g, '$1.$2');
    if (UNITES[lang]) s = s.replace('cm', UNITES[lang][0]).replace('mm', UNITES[lang][1]);
  }
  return lierUnites(isolerUnitesLatines(s, lang));
}

/** Photo bord à bord : l'aliment coupé s'il est en ligne, sinon entier et rapproché. */
function Photo({ cle, forme, style, children }) {
  const mv = useManifestVersion(); // photo en ligne arrivée : la case se remplit
  const sources = useMemo(
    () => [forme && remoteCoupeSource(cle, forme), remoteIngredientSource(cle)].filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cle, forme, mv]
  );
  const [rate, setRate] = useState(0);
  useEffect(() => setRate(0), [sources]);
  const source = sources[rate];
  const entier = !(forme && remoteCoupeSource(cle, forme)) || rate > 0;
  return (
    <View
      style={[st.photo, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source ? (
        <ImageCache
          source={source}
          onError={() => setRate((n) => n + 1)}
          resizeMode="cover"
          style={[st.image, entier && st.rapproche]}
        />
      ) : (
        <Ionicons name="nutrition-outline" size={28} color={C.vert} />
      )}
      {children}
    </View>
  );
}

/**
 * lignes : [{ key, nom, qte, origine?, gout? }] (origine : clé d'avant un remplacement, celle que portent les
 * coupes) ; coupes : lignes de l'action ; geste : le sien ; cran : réduction de
 * l'écran (0 : en grand) ; faits : { [clé]: true }.
 */
export default function LignesAliments({
  lignes,
  coupes,
  geste,
  cran = 0,
  faits,
  onCocher,
  onPlus,
  a11yPlus,
  lang,
  style,
}) {
  const t = useT();
  if (!lignes || !lignes.length) return null;
  const parCle = new Map((coupes || []).map((c) => [c.key, c]));
  // sans feuille des ingrédients à ouvrir, tout reste affiché
  const vues = onPlus ? lignes.slice(0, LIGNES_MAX) : lignes;
  const plus = lignes.length - vues.length;
  const { deux, hauteur } = disposition(vues.length, cran);
  const petit = deux || hauteur < 84;
  const numeros = geste === 'ajouter' && vues.length > 1;
  return (
    <View style={style}>
      <View style={[st.cartes, deux && st.colonnes]}>
        {vues.map((l, i) => {
          const cle = l.origine || l.key;
          const c = parCle.get(cle) || {};
          // déjà coupé : la photo suffit
          const forme = c.forme && geste === 'couper' ? t(`cook.coupe.${c.forme}`) : '';
          const taille = forme ? tailleVue(c.taille, lang) : '';
          const cochable = !!onCocher && geste === 'couper';
          const fait = !!(faits && faits[cle]);
          const vu = nomEtQuantite(l.qte, l.nom, lang);
          const qte = vu.qte ? lierQuantite(vu.qte) : '';
          const coupe = [forme, taille].filter(Boolean).join(' · ');
          const contenu = (
            <>
              <View style={[st.textes, petit && st.textesPetit, deux && st.textesDeux]}>
                <Text
                  style={[st.nom, petit && st.nomPetit, deux && st.nomDeux]}
                  numberOfLines={2}
                  maxFontSizeMultiplier={1.3}
                >
                  {cesure(vu.nom)}
                </Text>
                {coupe ? (
                  <Text
                    style={[st.coupe, petit && st.coupePetite, deux && st.coupeDeux]}
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.3}
                  >
                    {coupe}
                  </Text>
                ) : null}
                {qte ? (
                  <Text
                    style={[st.qte, petit && st.qtePetite, deux && st.qteDeux]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                  >
                    {qte}
                  </Text>
                ) : null}
              </View>
              <Photo cle={l.key} forme={c.forme} style={{ width: deux ? '40%' : '46%' }}>
                {numeros ? (
                  <View style={[st.numero, petit && st.numeroPetit]}>
                    <Text style={st.numeroTxt} maxFontSizeMultiplier={1.2}>
                      {i + 1}
                    </Text>
                  </View>
                ) : null}
              </Photo>
              {fait ? (
                <View style={st.voile} pointerEvents="none">
                  <View style={[st.coche, petit && st.cochePetite]}>
                    <Ionicons name="checkmark" size={petit ? 17 : 21} color={MARCHE.surAccent} />
                  </View>
                </View>
              ) : null}
            </>
          );
          const styleCarte = [st.carte, deux && st.carteDeux, { minHeight: hauteur }];
          if (!cochable)
            return (
              <View key={`${cle}-${i}`} style={styleCarte}>
                {contenu}
              </View>
            );
          return (
            <TouchableOpacity
              key={`${cle}-${i}`}
              style={styleCarte}
              activeOpacity={0.7}
              onPress={() => onCocher(cle)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: fait }}
              accessibilityLabel={[vu.nom, coupe, qte].filter(Boolean).join(', ')}
              accessibilityHint={t('cook.coupe.cocher')}
            >
              {contenu}
            </TouchableOpacity>
          );
        })}
      </View>
      {plus > 0 ? (
        <TouchableOpacity
          style={st.plus}
          onPress={onPlus}
          accessibilityRole="button"
          accessibilityLabel={a11yPlus}
        >
          <Text style={st.plusTxt}>{`+ ${plus}`}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const st = creerStyles(() => ({
  cartes: { rowGap: 10 },
  colonnes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  carte: {
    flexDirection: 'row',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.filet,
    backgroundColor: C.carte,
    overflow: 'hidden',
  },
  carteDeux: { width: '48.8%', borderRadius: 18 },
  textes: { flex: 1, minWidth: 0, justifyContent: 'center', paddingStart: 18, paddingEnd: 8 },
  textesPetit: { paddingStart: 16 },
  textesDeux: { paddingStart: 11, paddingEnd: 5, paddingVertical: 5 },
  nom: {
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: C.texte,
    textAlign: 'left',
  },
  nomPetit: { fontSize: 18, lineHeight: 21 },
  nomDeux: { fontSize: 14.5, lineHeight: 17, letterSpacing: 0 },
  coupe: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: C.texte,
    textAlign: 'left',
    marginTop: 2,
  },
  coupePetite: { fontSize: 15, lineHeight: 18, marginTop: 0 },
  coupeDeux: { fontSize: 13.5, lineHeight: 16, marginTop: 1 },
  qteDeux: { fontSize: 12.5, lineHeight: 15, marginTop: 1 },
  qte: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '600',
    color: C.second,
    textAlign: 'left',
    marginTop: 6,
  },
  qtePetite: { fontSize: 14, lineHeight: 17, marginTop: 1 },
  photo: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  rapproche: { transform: [{ scale: 1.25 }] },
  voile: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingEnd: 14,
    backgroundColor: C.voileCarte,
  },
  coche: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.accent,
  },
  cochePetite: { width: 28, height: 28, borderRadius: 14 },
  numero: {
    position: 'absolute',
    top: 8,
    end: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.accent,
  },
  numeroPetit: { top: 5, end: 5, width: 22, height: 22, borderRadius: 11 },
  numeroTxt: { fontSize: 13, fontWeight: '800', color: MARCHE.surAccent },
  plus: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  plusTxt: { fontSize: 16, fontWeight: '700', color: C.vert, textAlign: 'left' },
}));
