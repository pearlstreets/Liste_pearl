// Aliments de l'étape en cours, une ligne chacun : à couper (photo, flèche, dessin de la coupe, pastille à
// cocher) ou à ajouter (numéro d'ordre, dessin s'il est déjà coupé, sinon sa photo). Sans coupe connue
// (recette sans texte français), de simples lignes photo, quantité et nom.
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '../../ui/IoniconsSens';
import { MARCHE } from '../../ui/marche';
import { creerStyles } from '../../ui/apparence';
import useT from '../useT';
import { IngredientThumb } from '../RecipeVisual';
import { isolerUnitesLatines } from '../../../lib/texteBidi';
import { lierQuantite, lierUnites } from '../../../lib/menus/espacesInsecables';
import { remoteIngredientSource } from '../../../lib/menus/photoManifest';
import { useManifestVersion } from '../../../services/photoManifest';
import { getTexts } from '../../../lib/menus/recipes';
import { isMondeId } from '../../../lib/menus/catalog';
import { coupesDeRecette } from '../../../lib/menus/coupes';
import { cesure } from '../../../lib/menus/cesure';
import DessinCoupe, { LARGEUR_COUPE, HAUTEUR_COUPE } from './DessinCoupe';
import { C } from './ui';

/** Au-delà, « + N » ouvre la feuille des ingrédients. */
export const LIGNES_MAX = 12;
/** Hauteur d'image sous laquelle on passe sur deux colonnes (dès 3 aliments). */
const DEUX_COLONNES = 48;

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

// « 3 Carottes » -> « 3 carottes », en français seulement (l'allemand, « Greek yogurt » gardent leur majuscule)
const apresQuantite = (nom, lang) =>
  lang === 'fr' && /^\p{Lu}\p{Ll}/u.test(nom) ? nom[0].toLocaleLowerCase('fr') + nom.slice(1) : nom;

// h aspiré : « de haricots », mais « d'huile »
const SANS_ELISION = /^(haricot|harissa|houmous|hareng|halloumi|homard|haddock|hoisin|hach)/;
const deNom = (nom) => {
  const s = nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return /^[aeiouhœæ]/.test(s) && !SANS_ELISION.test(s) ? `d'${nom}` : `de ${nom}`;
};

/**
 * Quantité et nom lus d'un trait. Français : « 3 carottes », « 300 g de riz », « 2 gousses d'ail » (le nom
 * « Ail (gousses) » porte lui-même son unité) ; ailleurs, l'un après l'autre.
 */
export function quantiteEtNom(qte, nom, lang) {
  const m = lang === 'fr' && /^(.+?) \((gousse|feuille|cube)s?\)$/.exec(nom);
  if (!qte) return m ? m[1] : nom;
  const n = apresQuantite(nom, lang);
  if (lang !== 'fr') return `${qte} ${n}`;
  if (/\p{L}/u.test(qte)) return `${qte} ${deNom(m ? apresQuantite(m[1], lang) : n)}`;
  if (!m) return `${qte} ${n}`;
  return `${qte} ${m[2]}${/^(0|1|½|¼|¾)(\D|$)/.test(qte) ? '' : 's'} ${deNom(apresQuantite(m[1], lang))}`;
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

function Photo({ cle, cote }) {
  const rayon = Math.round(cote * 0.26);
  if (remoteIngredientSource(cle))
    return (
      <IngredientThumb ingKey={cle} size={cote} style={{ borderRadius: rayon, flexShrink: 0 }} />
    );
  return (
    <View style={[st.vide, { width: cote, height: cote, borderRadius: rayon }]}>
      <Ionicons name="nutrition-outline" size={Math.round(cote * 0.4)} color={C.vert} />
    </View>
  );
}

/** Dessin de la coupe ramené à la hauteur demandée (sa case fait 78 x 68). */
function Coupe({ ligne, cle, cote }) {
  const k = cote / HAUTEUR_COUPE;
  return (
    <View style={[st.coupe, { width: Math.round(LARGEUR_COUPE * k), height: cote }]}>
      <View style={{ flexShrink: 0, transform: [{ scale: k }] }}>
        <DessinCoupe forme={ligne.forme} cle={cle} taille={ligne.taille} />
      </View>
    </View>
  );
}

function Coche({ fait, petit }) {
  return (
    <View style={[st.coche, petit && st.cochePetite, fait && st.cocheFaite]}>
      {fait ? <Ionicons name="checkmark" size={petit ? 15 : 19} color={MARCHE.surAccent} /> : null}
    </View>
  );
}

/**
 * lignes : [{ key, nom, qte, origine?, gout? }] (origine : clé d'avant un remplacement, celle que portent les
 * coupes) ; coupes : lignes de coupesDeRecette pour l'étape ; geste : celui de l'étape ; max : hauteur des
 * images (68 au plus) ; faits : { [clé]: true }.
 */
export default function LignesAliments({
  lignes,
  coupes,
  geste,
  max = HAUTEUR_COUPE,
  faits,
  onCocher,
  onPlus,
  a11yPlus,
  lang,
  style,
}) {
  const t = useT();
  useManifestVersion(); // photo en ligne arrivée : la case se remplit
  if (!lignes || !lignes.length) return null;
  const parCle = new Map((coupes || []).map((c) => [c.key, c]));
  // sans feuille des ingrédients à ouvrir, tout reste affiché
  const vues = onPlus ? lignes.slice(0, LIGNES_MAX) : lignes;
  const plus = lignes.length - vues.length;
  const deux = max < DEUX_COLONNES && vues.length > 2;
  const cote = deux ? max : Math.min(HAUTEUR_COUPE, Math.max(DEUX_COLONNES, max));
  const petit = cote < 60;
  const serre = !deux && cote <= DEUX_COLONNES; // dernier cran avant les deux colonnes
  const ajout = geste === 'ajouter';
  // photos et dessins sur la même largeur : les noms restent alignés
  const large = vues.some((l) => (parCle.get(l.origine || l.key) || {}).forme)
    ? Math.round((LARGEUR_COUPE * cote) / HAUTEUR_COUPE)
    : cote;
  const numeros = ajout && vues.length > 1;
  return (
    <View style={style}>
      <View style={deux && st.colonnes}>
        {vues.map((l, i) => {
          const cle = l.origine || l.key;
          const c = parCle.get(cle) || {};
          const forme = c.forme ? t(`cook.coupe.${c.forme}`) : '';
          const taille = forme ? tailleVue(c.taille, lang) : '';
          // coupe demandée ici : photo entière, flèche, dessin ; sur deux colonnes, le dessin seul
          const aCouper = !!c.nouvelle && !!forme && !ajout;
          const cochable = !!onCocher && (aCouper || geste === 'couper');
          const fait = !!(faits && faits[cle]);
          const qte = l.qte && c.premiere !== false ? lierQuantite(l.qte) : '';
          const nom = l.gout ? l.nom : quantiteEtNom(qte, l.nom, lang);
          const details = petit ? [[forme, taille].filter(Boolean).join(' · ')] : [forme, taille];
          if (qte && l.gout) details.push(qte);
          const marque = numeros ? (
            <View style={[st.numero, deux && st.surImage, deux && st.numeroPetit]}>
              <Text style={[st.numeroTxt, deux && { fontSize: 12 }]} maxFontSizeMultiplier={1.2}>
                {i + 1}
              </Text>
            </View>
          ) : null;
          const contenu = (
            <>
              {deux ? null : marque}
              <View style={[st.images, !(aCouper && !deux) && { width: large }]}>
                {(aCouper && !deux) || !forme ? <Photo cle={l.key} cote={cote} /> : null}
                {aCouper && !deux ? (
                  <Ionicons
                    name="arrow-forward"
                    size={18}
                    color={C.second}
                    style={{ marginHorizontal: petit ? 6 : 9 }}
                  />
                ) : null}
                {forme ? <Coupe ligne={c} cle={l.key} cote={cote} /> : null}
                {deux ? marque : null}
                {deux && cochable ? (
                  <View style={st.surImage}>
                    <Coche fait={fait} petit />
                  </View>
                ) : null}
              </View>
              <View style={[st.textes, deux && { marginStart: 10 }]}>
                <Text
                  style={[st.nom, petit && st.nomPetit, serre && st.nomSerre, deux && st.nomDeux]}
                >
                  {cesure(nom)}
                </Text>
                {details.filter(Boolean).map((d, j) => (
                  <Text
                    key={j}
                    style={[
                      st.detail,
                      petit && st.detailPetit,
                      serre && st.detailDeux,
                      deux && st.detailDeux,
                      j === 0 && forme && aCouper && st.forme,
                    ]}
                  >
                    {d}
                  </Text>
                ))}
              </View>
              {cochable && !deux ? <Coche fait={fait} /> : null}
            </>
          );
          const styleRang = [
            deux ? st.rangDeux : st.rang,
            !deux && { paddingVertical: serre ? 4 : petit ? 5 : 8 },
            !deux && i > 0 && st.filet,
          ];
          if (!cochable)
            return (
              <View key={`${cle}-${i}`} style={styleRang}>
                {contenu}
              </View>
            );
          return (
            <TouchableOpacity
              key={`${cle}-${i}`}
              style={styleRang}
              activeOpacity={0.7}
              onPress={() => onCocher(cle)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: fait }}
              accessibilityLabel={[nom, ...details].filter(Boolean).join(', ')}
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
  rang: { flexDirection: 'row', alignItems: 'center' },
  filet: { borderTopWidth: 1, borderTopColor: C.filet },
  colonnes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    paddingTop: 6, // pastilles posées sur le coin des images
  },
  rangDeux: { width: '48.5%', minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  images: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  vide: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    backgroundColor: C.carte,
    borderWidth: 1,
    borderColor: C.filet,
  },
  coupe: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textes: { flex: 1, minWidth: 0, marginStart: 12 },
  nom: { fontSize: 17, lineHeight: 21, fontWeight: '700', color: C.texte, textAlign: 'left' },
  nomPetit: { fontSize: 16, lineHeight: 20 },
  nomSerre: { fontSize: 15, lineHeight: 18 },
  nomDeux: { fontSize: 14.5, lineHeight: 18 },
  detail: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: C.second, textAlign: 'left' },
  detailPetit: { fontSize: 13.5, lineHeight: 17 },
  detailDeux: { fontSize: 13, lineHeight: 16 },
  forme: { color: C.vert },
  numero: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginEnd: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCHE.accent,
  },
  numeroTxt: { fontSize: 14, fontWeight: '800', color: MARCHE.surAccent },
  numeroPetit: { width: 21, height: 21, borderRadius: 10.5 },
  surImage: { position: 'absolute', top: -7, start: -7, marginEnd: 0, zIndex: 1 },
  coche: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginStart: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: C.contour,
    backgroundColor: C.carte,
  },
  cochePetite: { width: 24, height: 24, borderRadius: 12, marginStart: 0 },
  cocheFaite: { backgroundColor: MARCHE.accent, borderColor: MARCHE.accent },
  plus: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  plusTxt: { fontSize: 16, fontWeight: '700', color: C.vert, textAlign: 'left' },
}));
