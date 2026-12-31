// Aliments de l'étape en cours, une grande carte chacun : nom, coupe et quantité à gauche, photo bord à bord à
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
import { coupesDeRecette } from '../../../lib/menus/coupes';
import { cesure } from '../../../lib/menus/cesure';
import { C } from './ui';

/** Au-delà, « + N » ouvre la feuille des ingrédients. */
export const LIGNES_MAX = 12;
/** Dès ce nombre d'aliments, deux colonnes. */
const DEUX_COLONNES = 7;
// Hauteur d'une carte à chaque cran de réduction de l'écran, selon le nombre d'aliments
const HAUTEURS = [126, 112, 100, 88, 78, 68];
const HAUTEURS_SERREES = [94, 88, 82, 76, 72, 70]; // 5 ou 6 aliments
const HAUTEURS_DEUX = [104, 94, 84, 76, 68, 62];

/** Disposition pour n aliments : { deux, hauteur }. */
export function disposition(n, cran = 0) {
  const deux = n >= DEUX_COLONNES;
  const h = deux ? HAUTEURS_DEUX : n > 4 ? HAUTEURS_SERREES : HAUTEURS;
  return { deux, hauteur: h[Math.max(0, Math.min(h.length - 1, cran))] };
}

// Premiers verbes admis pour que le geste résume l'étape : « Battre les œufs, puis verser » n'est pas « Ajoutez ».
const DEBUTS = {
  ajouter:
    /^(r?ajouter|(re)?verser|incorporer|mouiller|arroser|delayer|remettre|joindre|deglacer|parsemer|saupoudrer)$/,
  cuire:
    /^((re)?cuire|frire|rotir|saisir|(re)?dorer|rissoler|(re)?chauffer|porter|mijoter|bouillir|poeler|griller|toaster|torrefier|revenir|blanchir|pocher|sauter|braiser|fondre|faire|laisser)$/,
  four: /^(enfourner|cuire|rotir|gratiner|dorer|faire|remettre)$/,
  repos: /^(laisser|mettre|placer|reserver|refrigerer|mariner|tremper|refroidir|congeler|faire)$/,
  servir: /^(servir|dresser|deguster)$/,
};

/** L'étape française commence-t-elle par ce geste (« Hors du feu, ajouter… » compris) ? Coupe : toujours. */
export function commenceParLeGeste(etape, geste) {
  if (!DEBUTS[geste]) return true;
  const s = sansAccents(etape).trimStart();
  const verbe = (x) => (/^[a-z]+(?:er|ir|re)\b/.exec(x) || [''])[0];
  const v = verbe(s) || verbe(s.slice(s.indexOf(',') + 1).trim());
  return DEBUTS[geste].test(v);
}

const sansAccents = (x) =>
  String(x || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
// Aliment sorti puis remis, ou gardé en partie : il est bien à ajouter de nouveau.
const REPRISE = /\b(remettre|rajouter|reserve\w*|reste|restant\w*|moitie|autre)\b/;

/**
 * Étape d'ajout : seulement ce qu'on ajoute. « Ajouter le miel jusqu'à ce que les fruits soient caramélisés »
 * montre le miel, pas les fruits déjà dans la poêle. Rien de neuf : toutes les lignes restent.
 */
export function lignesAMontrer(lignes, coupe, geste) {
  if (geste !== 'ajouter' || !lignes || !coupe || !coupe.dedans) return lignes;
  const neuves = lignes.filter((l) => !coupe.dedans.has(l.origine || l.key));
  return neuves.length ? neuves : lignes;
}

/**
 * Coupes de chaque étape affichée, lues sur le texte français ; [] s'il manque ou ne correspond pas
 * (recette du monde dans une autre langue) : les lignes restent alors simples.
 */
export function coupesDesEtapes(recipe, steps, lang) {
  if (!recipe || !steps || !steps.length) return [];
  try {
    const fr = getTexts('fr');
    const frSteps = isMondeId(recipe.id)
      ? lang === 'fr'
        ? steps
        : []
      : fr.recipeSteps(recipe.id) || [];
    if (frSteps.length !== steps.length) return [];
    const dedans = new Set();
    return coupesDeRecette({
      frSteps,
      ingredients: recipe.ingredients,
      nomFr: (k) => fr.ingredientName(k),
    }).map((c, i) => {
      const plat = new Set(dedans);
      // mis à cuire ou mélangé à cette étape : dans le plat pour les suivantes (une coupe reste sur la planche)
      if (c.geste !== 'couper') (c.lignes || []).forEach((l) => dedans.add(l.key));
      return {
        ...c,
        sur: commenceParLeGeste(frSteps[i], c.geste),
        dedans: REPRISE.test(sansAccents(frSteps[i])) ? new Set() : plat,
      };
    });
  } catch {
    return [];
  }
}

/** Clés d'une étape : dans l'ordre du texte, puis celles que seul le plan de cuisson a reconnues. */
export function clesDeLEtape(coupe, cles) {
  const lues = ((coupe && coupe.lignes) || []).map((l) => l.key);
  return [...new Set([...lues, ...(cles || [])])];
}

/** Le geste est-il assez sûr pour servir de titre ? Couper sans coupe reconnue, ajouter sans aliment : non. */
export function gesteSur(coupe) {
  const g = coupe && coupe.geste;
  if (!g || g === 'autre' || coupe.sur === false) return null;
  const l = coupe.lignes || [];
  if (g === 'couper' && !l.some((x) => x.nouvelle)) return null;
  if (g === 'ajouter' && !l.length) return null;
  return g;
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
 * coupes) ; coupes : lignes de coupesDeRecette pour l'étape ; geste : celui de l'étape ; cran : réduction de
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
  const ajout = geste === 'ajouter';
  const numeros = ajout && vues.length > 1;
  return (
    <View style={style}>
      <View style={[st.cartes, deux && st.colonnes]}>
        {vues.map((l, i) => {
          const cle = l.origine || l.key;
          const c = parCle.get(cle) || {};
          const forme = c.forme ? t(`cook.coupe.${c.forme}`) : '';
          const taille = forme ? tailleVue(c.taille, lang) : '';
          const aCouper = !!c.nouvelle && !!forme && !ajout;
          const cochable = !!onCocher && (aCouper || geste === 'couper');
          const fait = !!(faits && faits[cle]);
          const vu = nomEtQuantite(l.qte && c.premiere !== false ? l.qte : '', l.nom, lang);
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
                    numberOfLines={deux ? 1 : 2}
                    maxFontSizeMultiplier={1.3}
                  >
                    {coupe}
                  </Text>
                ) : null}
                {qte ? (
                  <Text
                    style={[st.qte, petit && st.qtePetite, deux && st.coupeDeux]}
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
  coupe: { fontSize: 17, lineHeight: 21, color: C.texte, textAlign: 'left', marginTop: 2 },
  coupePetite: { fontSize: 15, lineHeight: 18, marginTop: 0 },
  coupeDeux: { fontSize: 12.5, lineHeight: 15, marginTop: 1 },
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
