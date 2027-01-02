// Liste de courses d'un plan : agrégation, mise à l'échelle, placard, paquets.
// Tous les prix sont des ESTIMATIONS (voir pricing.js).
import {
  estObjet,
  estNombre,
  arr,
  round2,
  toBase,
  convertFam,
  FAM_UNIT,
  AISLE_ORDER,
  indexRecipes,
  hashString,
  isFreeKey,
} from './util';
import { normalizeProfile, personsFor } from './profile';
import { recipePortionScale, portionTarget } from './needs';
import { packInfo, packPrice, consumedCost } from './pricing';
import { formatQtyText } from './scaling';
import { lineTexts } from './lineText';
import { supposeChezSoi } from './placard';
import { recetteChoisie, fourneesPour, cleanFaitMaison, PROFONDEUR_MAX } from './faitMaison';

// Besoins d'une recette pour `persons` personnes :
// [{ key, amt, fam, ing, optional }] avec amt dans la famille de l'ingrédient.
export function recipeNeeds(recipe, persons, ingredients, opts = {}) {
  const out = [];
  if (!estObjet(recipe)) return out;
  const servings = recipe.servings > 0 ? recipe.servings : 4;
  const factor = (persons > 0 ? persons : servings) / servings;
  for (const it of arr(recipe.ingredients)) {
    if (!estObjet(it) || !it.key) continue;
    if (it.optional && !opts.includeOptional) continue;
    const ing = ingredients && ingredients[it.key] ? ingredients[it.key] : null;
    const b = toBase(Number(it.qty) * factor, it.unit);
    const free = isFreeKey(it.key);
    const pk = opts.packInfo ? opts.packInfo(ing) : packInfo(ing);
    if (!(b.amt > 0)) {
      // Recette personnelle, ingrédient sans quantité ("sel") : il reste une ligne de courses.
      if (recipe.custom)
        out.push({
          key: it.key,
          amt: 0,
          fam: pk ? pk.fam : 'u',
          ing,
          optional: !!it.optional,
          free,
          noQty: true,
        });
      continue;
    }
    const fam = pk ? pk.fam : b.fam;
    let amt = convertFam(b.amt, b.fam, fam, ing);
    if (amt === null) amt = b.amt; // famille non convertible : on garde la quantité brute
    out.push({ key: it.key, amt, fam, ing, optional: !!it.optional, free });
  }
  return out;
}

export function isPantryKey(key, ing, profile, includePantry) {
  if (includePantry) return false;
  const p = normalizeProfile(profile);
  return supposeChezSoi(key, ing) || p.pantry.includes(key);
}

// Jours à acheter : { depuis: premier jour (0 = lundi), garder: { repas: [recette, accompagnement, portions, portions] }
// repas passés ou déjà préparés comptés quand même, aux portions notées si elles sont connues }. Sans option : toute la semaine.
const garde = (m, { garder } = {}, recipeId, i) =>
  !!(garder && garder[m.key] && garder[m.key][i] === recipeId);
// Portions notées à l'envoi d'un repas gardé : passé ou déjà préparé, il ne suit plus les convives.
const portionsGardees = (m, jours, recipeId, i) => {
  const fige = m.day < (jours.depuis || 0) || (i === 0 && !!m.batchOf);
  const n = fige && garde(m, jours, recipeId, i) ? jours.garder[m.key][i + 2] : null;
  return estNombre(n) && n > 0 ? { portions: n } : {};
};
const horsJours = (m, jours, recipeId, i) =>
  m.day < (jours.depuis || 0) && !garde(m, jours, recipeId, i);

// Repas qui font cuisiner (pas les restes, les repas libres ni les repas déjà préparés) avec leurs convives.
export function cookingMeals(plan, profile, jours = {}) {
  const out = [];
  const nonCuisines = jours.depuis > 0 ? arr(plan && plan.nonCuisines) : [];
  for (const m of arr(plan && plan.meals)) {
    if (!estObjet(m) || !m.recipeId || m.free || (m.batchOf && !garde(m, jours, m.recipeId, 0)))
      continue;
    // Reste d'un plat d'un jour passé, jamais cuisiné (menu composé après) : ses parts sont à acheter.
    if (m.leftoverOf && !nonCuisines.includes(m.leftoverOf)) continue;
    if (horsJours(m, jours, m.recipeId, 0)) continue;
    const persons =
      !m.leftoverOf && estNombre(m.cookPersons) && m.cookPersons > 0
        ? m.cookPersons
        : estNombre(m.persons) && m.persons > 0
          ? m.persons
          : personsFor(profile, m.day, m.slot, m);
    out.push({
      meal: m,
      recipeId: m.recipeId,
      persons,
      ...portionsGardees(m, jours, m.recipeId, 0),
    });
  }
  return out;
}

// Repas avec un accompagnement choisi (sideId) et leurs convives : [{ meal, sideId, persons }].
export function sideMeals(plan, profile, jours = {}) {
  const out = [];
  for (const m of arr(plan && plan.meals)) {
    if (!estObjet(m) || !m.recipeId || m.free || typeof m.sideId !== 'string' || !m.sideId)
      continue;
    if (horsJours(m, jours, m.sideId, 1)) continue;
    const persons =
      estNombre(m.persons) && m.persons > 0 ? m.persons : personsFor(profile, m.day, m.slot, m);
    out.push({ meal: m, sideId: m.sideId, persons, ...portionsGardees(m, jours, m.sideId, 1) });
  }
  return out;
}

export function planFingerprint(lines) {
  const parts = arr(lines)
    .map((l) => `${l.key}:${l.packs}:${round2(l.qty)}:${l.unit}`)
    .sort();
  return `mp${hashString(parts.join('|'))}`;
}

/**
 * buildShoppingList({ plan, recipes, ingredients, profile, includePantry, includeOptional, have })
 * -> { lines, byAisle, totalEur, consumedEur, wasteEur, skipped, missingRecipes, unpricedCount, fingerprint }
 * ligne = { key, qty, unit, packs, packQty, packUnit, packLabel, estimatedEur, consumedEur,
 *           aisle, emoji, usedIn:[recipeId], priceKnown, free?, noQty? }
 * Ligne `free` : ingrédient libre d'une recette personnelle, aucun prix estimé (estimatedEur = 0),
 * compté dans `unpricedCount` pour que le total le dise. Même chose pour un ingrédient sans quantité.
 * Une ligne au prix de repli (`priceKnown: false`) reste comptée dans le total (affichée en « ~ »).
 * `have` : { key: quantité déjà possédée (dans l'unité de la ligne) } (optionnel).
 * `fitNeeds` : plats de la semaine achetés aux portions ajustées aux besoins des personnes renseignées
 * (recipePortionScale, needs.js ; sans effet en mode simple). Les accompagnements gardent leurs portions.
 * `depuis`, `garder` : jours à acheter (cookingMeals) ; sans eux, toute la semaine.
 * `facteurs` : { recette: nombre } multiplie les portions de ces recettes (retraits, envois.js).
 * `faitMaison` : { clé d'ingrédient: recette maison } (faitMaison.js, « je le fais »). Un ingrédient fait maison
 * n'est pas acheté : sa recette maison est comptée pour la quantité voulue (fournées, rendement), et ce sont
 * ses ingrédients qui vont dans les courses (usedIn = la recette maison). Le résultat porte alors
 * `made` : [{ key, recipeId, amt, fam, batches, usedIn }] (vide sans choix). Un ingrédient de la liste
 * « Toujours » du foyer reste compté comme déjà là, fait maison ou non.
 */
export function buildShoppingList({
  plan,
  recipes,
  ingredients,
  profile,
  includePantry = false,
  includeOptional = false,
  have,
  fitNeeds = false,
  faitMaison,
  depuis = 0,
  garder,
  facteurs,
} = {}) {
  const idx = indexRecipes(recipes);
  const choixMaison = cleanFaitMaison(faitMaison);
  const avecMaison = Object.keys(choixMaison).length > 0;
  const prof = avecMaison ? normalizeProfile(profile) : null;
  const target = fitNeeds ? portionTarget(profile) : null;
  const ings = estObjet(ingredients) ? ingredients : {};
  const needs = new Map();
  const skipped = [];
  const skippedKeys = new Set();
  const missingRecipes = [];
  const toBuy = [];
  const jours = { depuis, garder };
  const fois = (id) => (facteurs && facteurs[id] > 0 ? facteurs[id] : 1);
  for (const cm of cookingMeals(plan, profile, jours)) {
    const r = idx.get(cm.recipeId);
    if (!r) {
      if (!missingRecipes.includes(cm.recipeId)) missingRecipes.push(cm.recipeId);
      continue;
    }
    const scale = target ? recipePortionScale(profile, r, target) : 1;
    toBuy.push({ r, persons: (cm.portions || cm.persons * scale) * fois(cm.recipeId), recipeId: cm.recipeId });
  }
  // Accompagnement choisi (sideId) : acheté aux portions des convives du repas, restes compris.
  // Recette disparue : ignorée sans bruit (le repas lui-même reste).
  for (const sm of sideMeals(plan, profile, jours)) {
    const r = idx.get(sm.sideId);
    if (r)
      toBuy.push({
        r,
        persons: (sm.portions || sm.persons) * fois(sm.sideId),
        recipeId: sm.sideId,
      });
  }
  const stock = estObjet(have) ? have : {};
  // Stock restant par clé de base, partagé entre les ingrédients faits maison et les lignes : jamais deux fois
  // la même quantité déduite.
  const reste = {};
  const resteDe = (base) => {
    if (!(base in reste)) {
      const v = Number(stock[base]);
      reste[base] = estNombre(v) && v > 0 ? v : 0;
    }
    return reste[base];
  };
  // Ingrédients faits maison du niveau en cours : clé -> { key, recipeId, amt, fam, ing, usedIn, chaine, noQty }.
  let aFaire = new Map();
  const made = [];
  const maisonDe = (n) => {
    if (!avecMaison) return null;
    if (!includePantry && prof.pantry.includes(n.key)) return null;
    const id = recetteChoisie(choixMaison, n.key, idx);
    return id && idx.get(id) ? id : null;
  };
  const ajouterBesoin = (n, recipeId, chaine) => {
    // chaine : [clé, recette, clé, recette...] des recettes maison qui mènent ici (2 entrées par niveau).
    const maison =
      chaine.length / 2 < PROFONDEUR_MAX && !chaine.includes(n.key) ? maisonDe(n) : null;
    // Jamais la recette en cours elle-même (l'amorce du yaourt maison planifié s'achète, comme sur sa fiche).
    if (maison && maison !== recipeId && !chaine.includes(maison)) {
      const cur = aFaire.get(n.key) || {
        key: n.key,
        recipeId: maison,
        amt: 0,
        fam: n.fam,
        ing: n.ing,
        usedIn: [],
        chaine,
        noQty: false,
      };
      if (n.noQty) cur.noQty = true;
      cur.amt += n.fam === cur.fam ? n.amt : (convertFam(n.amt, n.fam, cur.fam, n.ing) ?? n.amt);
      if (!cur.usedIn.includes(recipeId)) cur.usedIn.push(recipeId);
      aFaire.set(n.key, cur);
      return;
    }
    if (isPantryKey(n.key, n.ing, profile, includePantry)) {
      if (!skippedKeys.has(n.key)) {
        skippedKeys.add(n.key);
        skipped.push({ key: n.key, reason: 'pantry' });
      }
      return;
    }
    // Deux familles d'unités sans conversion connue (200 g et 2 pièces) : deux lignes distinctes.
    const first = needs.get(n.key);
    const split = n.free && first && !first.noQty && !n.noQty && first.fam !== n.fam;
    const mapKey = split ? `${n.key}|${n.fam}` : n.key;
    const cur = needs.get(mapKey) || {
      key: mapKey,
      ing: n.ing,
      fam: n.fam,
      amt: 0,
      usedIn: [],
      free: !!n.free,
      noQty: !!n.noQty,
    };
    if (cur.noQty && !n.noQty) {
      cur.noQty = false;
      cur.fam = n.fam;
    }
    cur.amt += n.fam === cur.fam ? n.amt : (convertFam(n.amt, n.fam, cur.fam, n.ing) ?? n.amt);
    if (!cur.usedIn.includes(recipeId)) cur.usedIn.push(recipeId);
    needs.set(mapKey, cur);
  };
  for (const cm of toBuy) {
    for (const n of recipeNeeds(cm.r, cm.persons, ings, { includeOptional }))
      ajouterBesoin(n, cm.recipeId, []);
  }
  // Recettes maison, niveau par niveau (une recette maison peut en demander une autre, sans boucle) :
  // fournées pour la quantité voulue (moins ce qui est déjà là), puis leurs ingrédients à la place.
  // Un ingrédient qu'une autre recette maison du même niveau demande encore attend le niveau suivant : ses
  // besoins sont additionnés avant l'arrondi des fournées (levain du pain au levain et levain du plan).
  const atteintMemo = new Map();
  const atteint = (recipeId) => {
    let out = atteintMemo.get(recipeId);
    if (out) return out;
    out = new Set();
    atteintMemo.set(recipeId, out);
    const vus = new Set([recipeId]);
    const pile = [recipeId];
    while (pile.length) {
      const r = idx.get(pile.pop());
      if (!r) continue;
      const servings = r.servings > 0 ? r.servings : 4;
      for (const n of recipeNeeds(r, servings, ings, { includeOptional })) {
        out.add(n.key);
        const sub = maisonDe(n);
        if (sub && !vus.has(sub)) {
          vus.add(sub);
          pile.push(sub);
        }
      }
    }
    return out;
  };
  while (aFaire.size) {
    const niveau = aFaire;
    aFaire = new Map();
    const tous = [...niveau.values()];
    const prets = [];
    for (const f of tous) {
      const attend = tous.some(
        (g) => g !== f && atteint(g.recipeId).has(f.key) && !atteint(f.recipeId).has(g.key)
      );
      if (attend) aFaire.set(f.key, f);
      else prets.push(f);
    }
    for (const f of prets) {
      let amt = f.amt;
      const own = Math.min(resteDe(f.key), Math.max(0, amt));
      if (own > 0) {
        amt -= own;
        reste[f.key] -= own;
      }
      if (!(amt > 1e-9) && !f.noQty) {
        skipped.push({ key: f.key, reason: 'have' });
        continue;
      }
      const home = idx.get(f.recipeId);
      const batches = f.noQty && !(amt > 1e-9) ? 1 : fourneesPour(home, amt, f.fam, f.ing);
      const prev = made.find((x) => x.key === f.key && x.recipeId === f.recipeId);
      if (prev) {
        prev.amt += amt;
        prev.batches += batches;
        for (const u of f.usedIn) if (!prev.usedIn.includes(u)) prev.usedIn.push(u);
      } else {
        made.push({
          key: f.key,
          recipeId: f.recipeId,
          amt,
          fam: f.fam,
          batches,
          usedIn: [...f.usedIn],
        });
      }
      const servings = home.servings > 0 ? home.servings : 4;
      const chaine = [...f.chaine, f.key, f.recipeId];
      for (const n of recipeNeeds(home, servings * batches, ings, { includeOptional }))
        ajouterBesoin(n, f.recipeId, chaine);
    }
  }
  const lines = [];
  // Une ligne scindée (`key|fam`) sans entrée exacte puise dans le stock de l'ingrédient (reste, plus haut).
  for (const cur of needs.values()) {
    let amt = cur.amt;
    const sep = cur.key.lastIndexOf('|');
    const base = sep > 0 && !(cur.key in stock) ? cur.key.slice(0, sep) : cur.key;
    const own = Math.min(resteDe(base), Math.max(0, amt));
    if (own > 0) {
      amt -= own;
      reste[base] -= own;
    }
    if (!(amt > 1e-9) && !cur.noQty) {
      skipped.push({ key: cur.key, reason: 'have' });
      continue;
    }
    if (cur.free || cur.noQty) {
      const unit = FAM_UNIT[cur.fam];
      const qty = cur.noQty ? 0 : Math.ceil(amt - 1e-9);
      lines.push({
        key: cur.key,
        qty,
        unit,
        packs: unit === 'u' && qty > 0 ? qty : 1,
        packQty: null,
        packUnit: null,
        packLabel: '',
        estimatedEur: 0,
        consumedEur: 0,
        aisle: (cur.ing && cur.ing.aisle) || 'epicerie',
        emoji: (cur.ing && cur.ing.emoji) || '',
        usedIn: cur.usedIn,
        priceKnown: false,
        free: true,
        noQty: !!cur.noQty,
      });
      continue;
    }
    const ing = cur.ing;
    const pk = packInfo(ing);
    let packs = 1;
    let est;
    let priceKnown;
    if (pk) {
      packs = Math.max(1, Math.ceil(amt / pk.amt - 1e-9));
      const pp = packPrice(ing);
      est = packs * pp.eur;
      priceKnown = pp.priceKnown;
    } else {
      const c = consumedCost(ing, amt, cur.fam);
      est = c.eur;
      priceKnown = c.priceKnown;
    }
    const cons = consumedCost(ing, amt, cur.fam);
    const unit = FAM_UNIT[cur.fam];
    const qty = unit === 'u' ? Math.ceil(amt - 1e-9) : Math.ceil(amt);
    lines.push({
      key: cur.key,
      qty,
      unit,
      packs,
      packQty: pk ? pk.qty : null,
      packUnit: pk ? pk.unit : null,
      packLabel: pk ? pk.label : '',
      estimatedEur: round2(est),
      consumedEur: round2(Math.min(cons.eur, est)),
      aisle: (ing && ing.aisle) || 'epicerie',
      emoji: (ing && ing.emoji) || '',
      usedIn: cur.usedIn,
      priceKnown,
    });
  }
  const rank = (a) => {
    const i = AISLE_ORDER.indexOf(a);
    return i < 0 ? 99 : i;
  };
  lines.sort(
    (a, b) => rank(a.aisle) - rank(b.aisle) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
  );
  const byAisle = [];
  for (const l of lines) {
    let g = byAisle[byAisle.length - 1];
    if (!g || g.aisle !== l.aisle) {
      g = { aisle: l.aisle, lines: [], totalEur: 0 };
      byAisle.push(g);
    }
    g.lines.push(l);
    g.totalEur = round2(g.totalEur + l.estimatedEur);
  }
  const totalEur = round2(lines.reduce((s, l) => s + l.estimatedEur, 0));
  const consumedEur = round2(lines.reduce((s, l) => s + l.consumedEur, 0));
  return {
    lines,
    byAisle,
    totalEur,
    consumedEur,
    wasteEur: round2(Math.max(0, totalEur - consumedEur)),
    skipped,
    missingRecipes,
    unpricedCount: lines.filter((l) => l.free).length,
    fingerprint: planFingerprint(lines),
    made: made.map((x) => ({ ...x, amt: round2(x.amt), batches: round2(x.batches) })),
  };
}

const newId = () => String(Date.now()) + Math.random().toString(36).slice(2);

// Conditionnement gardé sur un article envoyé dans Ma Liste (sa quantité compte des paquets) :
// { menusPack: { key, qty, unit, label }, menusPackFor: nom }. Rien pour une ligne libre ou sans paquet.
function packOfLine(l, name) {
  // Ligne libre pesée ou mesurée (« 250 g de farine de châtaigne ») : la quantité voulue est gardée en détail.
  if (l.free && !l.noQty && (l.unit === 'g' || l.unit === 'ml') && Number(l.qty) > 0)
    return {
      menusPack: { key: l.key, qty: Number(l.qty), unit: l.unit, label: '', free: true },
      menusPackFor: name,
    };
  if (l.free || l.noQty || !(Number(l.packQty) > 0) || !l.packUnit) return {};
  return {
    menusPack: {
      key: l.key,
      qty: Number(l.packQty),
      unit: String(l.packUnit),
      label: String(l.packLabel || ''),
    },
    menusPackFor: name,
  };
}

/**
 * Texte du conditionnement d'un article de Ma Liste venu de Menus, pour sa quantité actuelle (en paquets) :
 * « 1 tête », « 1 boîte de 6 », « 1 kg », « 500 g ». { name, detail } : `name` sans la précision
 * entre parenthèses quand le paquet la contredit (« Ail (gousse) » vendu à la tête devient « Ail »).
 * Article sans conditionnement, renommé ou passé à une autre unité : { name: item.name, detail: '' }.
 * `t` : traduction relative à menus.* ; opts : { lang, labels } comme formatQtyText.
 */
export function listItemPack(item, t, opts = {}) {
  const name = String((item && item.name) || '');
  const none = { name, detail: '' };
  try {
    const p = item && item.menusPack;
    if (!estObjet(p) || item.menusPackFor !== item.name || (item.unit || 'u') !== 'u') return none;
    const packs = Math.max(1, Math.round(Number(item.qty) || 1));
    const size = Number(p.qty);
    if (!(size > 0)) return none;
    if (p.unit !== 'u') {
      const detail = formatQtyText(packs * size, p.unit, opts);
      return { name, detail: detail || '' };
    }
    const lt = lineTexts(
      {
        key: p.key,
        qty: packs * size,
        unit: 'u',
        packs,
        packQty: size,
        packUnit: 'u',
        packLabel: p.label,
      },
      t,
      opts
    );
    const detail = String(lt.packText || '');
    // Le conditionnement est dit : la précision du nom (gousse, cube, tranche, feuille) n'a plus lieu d'être.
    const short = detail ? name.replace(/\s*[(（][^()（）]*[)）]\s*$/, '').trim() : name;
    return { name: short || name, detail };
  } catch {
    return none;
  }
}

/**
 * Nom gardé dans Ma Liste pour une ligne comptée en paquets à la pièce dont le conditionnement est dit
 * (« Ail (gousse) » vendu à la tête) : sans la précision entre parenthèses, sinon « Ail (gousse) 1 u »
 * laisserait croire à une gousse. Même règle que listItemPack. Autre ligne : nom inchangé.
 */
function nameForPack(l, name) {
  try {
    if (l.free || l.noQty || l.packUnit !== 'u' || !(Number(l.packQty) > 0)) return name;
    const packs = Math.max(1, Math.round(Number(l.packs) || 1));
    const lt = lineTexts(
      {
        key: l.key,
        qty: packs * Number(l.packQty),
        unit: 'u',
        packs,
        packQty: Number(l.packQty),
        packUnit: 'u',
        packLabel: l.packLabel,
      },
      (k) => k,
      {}
    );
    if (!lt.packText) return name;
    return name.replace(/\s*[(（][^()（）]*[)）]\s*$/, '').trim() || name;
  } catch {
    return name;
  }
}

/**
 * toListItems(lignes, nomLocalise, itemsExistants, opts)
 * Fusionne les lignes de courses dans les articles d'une liste, avec la règle
 * d'addFromInput (App.js) : même nom (insensible à la casse) ET même unité -> on additionne.
 * Quantité ajoutée = nombre de paquets (ou pièces). Format : { id, name, qty, unit:'u', crossed:false, selected:true }.
 * opts : { fingerprint, appliedFingerprints:[], idGen, force, suivi }
 * suivi : { week, deja: { clé: quantité déjà partie } } pour un envoi du menu : la part venue des menus est notée
 * sur l'article, menusEnvoi { w: semaine, q: unités ajoutées par les menus, c: total parti, t: quantité de l'article,
 * g?: grammes, nom }. Pas de champ en plus sur un article : le serveur refuse au-delà de 50 valeurs.
 * -> { items, added, merged, fingerprint, alreadyApplied }
 */
export function toListItems(lignes, nomLocalise, itemsExistants, opts = {}) {
  const o = estObjet(opts) ? opts : {};
  const existing = Array.isArray(itemsExistants) ? itemsExistants.filter(estObjet) : [];
  const lines = arr(lignes).filter((l) => estObjet(l) && l.key);
  const fingerprint = o.fingerprint || planFingerprint(lines);
  if (!o.force && arr(o.appliedFingerprints).includes(fingerprint)) {
    return { items: existing, added: 0, merged: 0, fingerprint, alreadyApplied: true };
  }
  const idGen = typeof o.idGen === 'function' ? o.idGen : newId;
  const base = [...existing];
  let added = 0;
  let merged = 0;
  const partMenus = (l, avant, { name, qty, prevQty = 0 }) => {
    if (!o.suivi) return {};
    const w = o.suivi.week;
    const pese = !!l.free && !l.noQty && (l.unit === 'g' || l.unit === 'ml') && Number(l.qty) > 0;
    const ajout = pese ? Number(l.qty) : Math.max(1, Math.round(Number(l.packs) || 1));
    const p = avant && !avant.crossed && estObjet(avant.menusEnvoi) ? avant.menusEnvoi : null;
    // Article changé à la main depuis le dernier envoi : seule la nouvelle quantité est à nous.
    const suite = p && p.w === w && p.nom === name && Number(avant.qty) >= p.t ? p : null;
    const c = ((o.suivi.deja && Number(o.suivi.deja[l.key])) || 0) + ajout;
    const g = pese ? { g: ((suite && suite.g) || 0) + ajout } : {};
    // Article acheté puis redemandé : s'il n'est pas venu en entier des menus, il reste à la personne (jamais retiré).
    const a = avant && avant.crossed ? avant : null;
    const v = a && estObjet(a.menusEnvoi) ? a.menusEnvoi : null;
    const aLaMain = !!a && !(v && v.nom === name && Number(v.q) >= (Number(a.qty) || 1));
    const unites = aLaMain ? 0 : Math.max(0, qty - prevQty);
    const q = Math.min(qty, ((suite && suite.q) || 0) + unites);
    return { menusEnvoi: { w, q, c, t: qty, nom: name, ...g } };
  };
  for (const l of lines) {
    let name = '';
    try {
      name = typeof nomLocalise === 'function' ? nomLocalise(l) : '';
    } catch {
      name = '';
    }
    name = String(name || l.key).trim();
    if (!name) continue;
    const fullName = name;
    name = nameForPack(l, name);
    const qty = Math.max(1, Math.round(estNombre(l.packs) && l.packs > 0 ? l.packs : l.qty || 1));
    // Même ingrédient venu de Menus (clé stable, quelle que soit la langue), sinon même nom.
    let idx = base.findIndex((b) => b && b.menusKey === l.key && (b.unit || 'u') === 'u');
    if (idx < 0)
      idx = base.findIndex(
        (b) =>
          [name.toLowerCase(), fullName.toLowerCase()].includes(
            String(b && b.name).toLowerCase()
          ) && (b.unit || 'u') === 'u'
      );
    let match = null;
    try {
      const mo = typeof o.matchOf === 'function' ? o.matchOf(l) : null;
      if (Array.isArray(mo) && mo.length) match = mo.filter((x) => typeof x === 'string' && x);
    } catch {
      match = null;
    }
    const matchFields = match && match.length ? { matchNames: match, matchFor: name } : {};
    const packFields = packOfLine(l, name);
    if (idx >= 0) {
      // Un article rajouté depuis Menus est de nouveau à acheter : coché pour la recherche de produits, plus barré.
      // Le conditionnement n'est repris que sur un article déjà venu de Menus pour ce même ingrédient : la quantité
      // d'un article saisi à la main ne compte pas forcément des paquets.
      const samePack =
        estObjet(base[idx].menusPack) &&
        base[idx].menusPack.key === l.key &&
        base[idx].menusPackFor === base[idx].name;
      // Un article barré est déjà acheté : seule la nouvelle quantité reste à acheter.
      const prevQty = base[idx].crossed ? 0 : base[idx].qty || 1;
      let nextQty = prevQty + qty;
      // Le conditionnement suit le nom que garde l'article (un article plus ancien peut s'appeler « Ail (gousse) »).
      let nextPack = samePack ? packOfLine(l, base[idx].name) : {};
      if (
        samePack &&
        base[idx].menusPack.free &&
        packFields.menusPack &&
        packFields.menusPack.free
      ) {
        // Quantité libre : les grammes ou millilitres s'additionnent dans le détail, l'article reste à 1.
        const before = prevQty > 0 ? (Number(base[idx].menusPack.qty) || 0) * prevQty : 0;
        nextPack = {
          ...nextPack,
          menusPack: { ...packFields.menusPack, qty: before + packFields.menusPack.qty },
        };
        nextQty = 1;
      }
      // Déjà acheté : nouvel achat, plus confié à la personne de la fois d'avant.
      const { assigne, ...reste } = base[idx];
      base[idx] = {
        ...reste,
        ...(assigne != null && !base[idx].crossed ? { assigne } : {}),
        qty: nextQty,
        crossed: false,
        selected: true,
        // Date du nouvel achat : une commande d'avant ne le recoche pas.
        ...(base[idx].crossed ? { crossedAt: Date.now() } : {}),
        menusKey: l.key,
        ...(base[idx].matchNames || !matchFields.matchNames
          ? {}
          : { ...matchFields, matchFor: base[idx].name }),
        ...nextPack,
        ...partMenus(l, base[idx], { name: base[idx].name, qty: nextQty, prevQty }),
      };
      merged++;
    } else {
      base.push({
        id: idGen(),
        name,
        qty: packFields.menusPack && packFields.menusPack.free ? 1 : qty,
        unit: 'u',
        crossed: false,
        selected: true,
        menusKey: l.key,
        ...matchFields,
        ...packFields,
        ...partMenus(l, null, {
          name,
          qty: packFields.menusPack && packFields.menusPack.free ? 1 : qty,
        }),
      });
      added++;
    }
  }
  return { items: base, added, merged, fingerprint, alreadyApplied: false };
}

/* ------------------------- courses par recette ------------------------- */

/**
 * Recettes à cuisiner du plan, dans l'ordre du plan, sans doublon :
 * [{ recipeId, persons }] (couverts additionnés quand la recette revient plusieurs fois).
 * Accompagnements compris, après les plats.
 */
export function planRecipes(plan, profile, jours) {
  const out = [];
  const at = new Map();
  const add = (id, persons) => {
    if (typeof id !== 'string' || !id) return;
    const n = estNombre(persons) && persons > 0 ? persons : 0;
    if (at.has(id)) {
      out[at.get(id)].persons += n;
      return;
    }
    at.set(id, out.length);
    out.push({ recipeId: id, persons: n });
  };
  for (const cm of cookingMeals(plan, profile, jours)) add(cm.recipeId, cm.persons);
  for (const sm of sideMeals(plan, profile, jours)) add(sm.sideId, sm.persons);
  return out;
}

/**
 * Regroupe les lignes de courses par recette : [{ recipeId, persons, lines }].
 * Une ligne utilisée par plusieurs recettes n'apparaît qu'une fois, sous la première recette du plan
 * qui l'utilise (sa quantité reste le total). Ligne sans recette connue : groupe final recipeId null.
 * Recette sans ligne : absente. `recipes` : planRecipes(...) ou liste d'identifiants.
 */
export function groupByRecipe(lines, recipes) {
  const order = arr(recipes)
    .map((r) => (typeof r === 'string' ? { recipeId: r, persons: 0 } : r))
    .filter((r) => estObjet(r) && typeof r.recipeId === 'string');
  const rank = new Map(order.map((r, i) => [r.recipeId, i]));
  const groups = order.map((r) => ({ recipeId: r.recipeId, persons: r.persons || 0, lines: [] }));
  const other = { recipeId: null, persons: 0, lines: [] };
  for (const l of arr(lines)) {
    if (!estObjet(l) || !l.key) continue;
    let best = -1;
    for (const id of arr(l.usedIn)) {
      const i = rank.get(id);
      if (i !== undefined && (best < 0 || i < best)) best = i;
    }
    (best >= 0 ? groups[best] : other).lines.push(l);
  }
  const out = groups.filter((g) => g.lines.length > 0);
  if (other.lines.length) out.push(other);
  return out;
}

// Basiques que l'on a souvent déjà (repli sur la clé quand la fiche ne dit rien : lignes libres).
const BASIC_KEY =
  /(^|-)(sel|poivre|huile|vinaigre|moutarde|epices?|bouquet-garni|herbes?|thym|laurier|origan|cumin|paprika|curry|cannelle|muscade|curcuma|piment|ketchup|mayonnaise|sauce-soja|bouillon|levure|sucre|maizena|bicarbonate)(-|$)/;

/** Vrai si la ligne est un basique du placard (épices, huile, sel, vinaigre, moutarde, condiments...). */
export function isBasicLine(line, ing) {
  if (!estObjet(line) || !line.key) return false;
  if (estObjet(ing) && ing.pantry === true) return supposeChezSoi(line.key, ing);
  if (estObjet(ing) && ing.pantry === false) return false;
  return BASIC_KEY.test(String(line.key).split('|')[0]);
}

/** Seuil des « petites quantités » (cuillères, pincées) en g ou ml. */
export const SMALL_QTY_MAX = 30;

/**
 * Vrai si la ligne est une petite quantité que l'on a souvent déjà : basique du placard, ou moins de
 * SMALL_QTY_MAX g / ml. Ligne sans quantité : seulement si basique.
 */
export function isSmallQty(line, ing) {
  if (!estObjet(line) || !line.key) return false;
  if (isBasicLine(line, ing)) return true;
  if (line.noQty) return false;
  const q = Number(line.qty);
  return (line.unit === 'g' || line.unit === 'ml') && q > 0 && q <= SMALL_QTY_MAX;
}
