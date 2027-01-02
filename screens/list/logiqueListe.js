// Ma Liste : fonctions pures (suggestions de saisie, rangement par rayon, prix estimé,
// fusion d'un conflit de synchro, opérations d'édition d'une liste partagée, mode sélection,
// suppression avec « Annuler », quantité de la ligne).
// Aucune dépendance React : testées dans __tests__/liste-avancee.test.js et list-logique.test.js.
import { normaliserTexte, grouperParRayon } from '../../lib/rayons';
import { matchProduct } from '../../lib/matchProduct';
import { fusionnerSynchro, majusculeInitiale, nomComparable, precisionPropre, avecPrecisionDe } from '../../lib/fusionListe';
import { champsCorrespondance, nomAffiche } from '../../lib/nomArticle';
import { idListeRecue } from '../../lib/provenanceAchat';
import { LIEN_PEARL_LIST } from '../../lib/menus/partage';

const estArticle = (it) => !!it && typeof it === 'object' && !Array.isArray(it);

// Nom normalisé du contrat serveur (édition partagée, fusion) : minuscules, espaces rognés.
export const nomNormalise = (s) =>
  String(s || '')
    .trim()
    .toLowerCase();

// Noms à rapprocher du catalogue : noms français venus de Menus s'ils valent encore pour ce nom.
export function nomsDeCorrespondance(it) {
  if (!estArticle(it)) return [];
  const noms = champsCorrespondance(it).matchNames || [];
  return [String(it.name || ''), ...noms].filter(Boolean);
}

// ── Suggestions pendant la frappe ───────────────────────────────────────────

/**
 * Dernier article en cours de frappe : « 2 pommes, 3 poi » -> { avant: '2 pommes', qty: 3, nom: 'poi' }.
 * `avant` = articles déjà tapés (séparés par une virgule ou un point-virgule), gardés dans le champ.
 */
export function decouperSaisie(texte) {
  const brut = String(texte || '');
  // Dernier séparateur : virgule ou point-virgule, sauf virgule entre deux chiffres (« 1,5 kg »).
  let i = -1;
  for (let k = brut.length - 1; k >= 0; k -= 1) {
    const c = brut[k];
    if (';，、；،؛'.includes(c) || (c === ',' && !(/\d/.test(brut[k - 1] || '') && /\d/.test(brut[k + 1] || '')))) {
      i = k;
      break;
    }
  }
  const avant = i >= 0 ? brut.slice(0, i).trim() : '';
  const dernier = (i >= 0 ? brut.slice(i + 1) : brut).trim();
  const m = dernier.match(/^(\d+(?:[.,]\d+)?)\s*(?:x\s+)?(.*)$/i);
  if (m && m[2]) {
    // Quantité décimale gardée (1,5 reste 1,5), arrondie au centième, jamais sous 1.
    const q = Number(m[1].replace(',', '.'));
    const qty = Number.isFinite(q) && q > 0 ? Math.max(1, Math.round(q * 100) / 100) : 1;
    return { avant, qty, nom: m[2].trim() };
  }
  return { avant, qty: 1, nom: m ? '' : dernier };
}

// Nom -> nom normalisé : les sources sont relues en entier à chaque lettre tapée.
const cacheNormalise = new Map();
function normaliserSource(name) {
  let n = cacheNormalise.get(name);
  if (n === undefined) {
    n = normaliserTexte(name);
    if (cacheNormalise.size > 10000) cacheNormalise.clear();
    cacheNormalise.set(name, n);
  }
  return n;
}

const nomDe = (x) => String((x && typeof x === 'object' ? x.name : x) || '').trim();

/**
 * Suggestions pour le texte saisi : articles habituels, puis historique des articles déjà saisis,
 * puis catalogue. Dans chaque source, les noms qui COMMENCENT par la saisie d'abord.
 * Les noms déjà dans la liste (non barrés) et les doublons sont écartés.
 * -> [{ name, source: 'habituel' | 'historique' | 'catalogue' }]
 */
export function suggestionsSaisie({
  texte,
  habituels,
  historique,
  catalogue,
  dejaDansListe,
  max = 8,
} = {}) {
  const q = normaliserTexte(decouperSaisie(texte).nom);
  if (!q) return [];
  const exclus = new Set(
    (Array.isArray(dejaDansListe) ? dejaDansListe : []).map((n) => normaliserTexte(nomDe(n)))
  );
  const vus = new Set();
  const out = [];
  const sources = [
    ['habituel', habituels],
    ['historique', historique],
    ['catalogue', catalogue],
  ];
  for (const [source, liste] of sources) {
    if (out.length >= max) break;
    const debut = [];
    const dedans = [];
    for (const x of Array.isArray(liste) ? liste : []) {
      const name = nomDe(x);
      const n = normaliserSource(name);
      if (!n || vus.has(n) || exclus.has(n)) continue;
      if (n.startsWith(q)) debut.push({ n, name });
      else if (n.includes(q)) dedans.push({ n, name });
    }
    for (const c of [...debut, ...dedans]) {
      if (out.length >= max) break;
      if (vus.has(c.n)) continue;
      vus.add(c.n);
      out.push({ name: c.name, source });
    }
  }
  return out;
}

/**
 * Puces affichées quand le champ est vide : les habituels absents de la liste, complétés par
 * l'historique s'il en manque pour atteindre `min`. -> [{ name, source }] (au plus `max`).
 */
export function pucesHabituels({ habituels, historique, dejaDansListe, min = 6, max = 8 } = {}) {
  const exclus = new Set(
    (Array.isArray(dejaDansListe) ? dejaDansListe : []).map((n) => normaliserTexte(nomDe(n)))
  );
  const vus = new Set();
  const out = [];
  const prendre = (liste, source, plafond) => {
    for (const x of Array.isArray(liste) ? liste : []) {
      if (out.length >= plafond) return;
      const name = nomDe(x);
      const n = normaliserTexte(name);
      if (!n || vus.has(n) || exclus.has(n)) continue;
      vus.add(n);
      out.push({ name, source });
    }
  };
  prendre(habituels, 'habituel', max);
  if (out.length < min) prendre(historique, 'historique', Math.min(max, Math.max(min, out.length)));
  return out;
}

/** Historique des noms saisis : les nouveaux en tête, sans doublon (casse et accents ignorés). */
export function ajouterAHistorique(historique, noms, max = 200) {
  const out = [];
  const vus = new Set();
  const pousser = (x) => {
    const name = nomDe(x);
    const n = normaliserTexte(name);
    if (!n || vus.has(n)) return;
    vus.add(n);
    out.push(name);
  };
  (Array.isArray(noms) ? noms : [noms]).forEach(pousser);
  (Array.isArray(historique) ? historique : []).forEach(pousser);
  return out.slice(0, max);
}

// ── Rangement par rayon ─────────────────────────────────────────────────────

// Rayon des essentiels (clés listScreen.essentiels.<clé>, rayons menus.aisles.<rayon>) : les
// articles courants trouvent leur rayon même quand aucun produit du catalogue ne leur correspond.
export const RAYON_ESSENTIELS = {
  lait: 'cremerie', oeufs: 'cremerie', beurre: 'cremerie', pain: 'boulangerie',
  pates: 'epicerie', riz: 'epicerie', fruits: 'fruits-legumes', legumes: 'fruits-legumes',
};

// « Œufs » = « Oeufs » = « oeufs » (œ et æ ne se décomposent pas en NFD).
const cleSecours = (s) => normaliserTexte(String(s || '').replace(/œ/gi, 'oe').replace(/æ/gi, 'ae'));

/**
 * Rayon de secours d'un article d'après des noms connus dans la langue de l'app.
 * `entrees` = [{ noms: ['Lait'], cle: 'cremerie', nom: 'Crèmerie' }]. Le nom de l'article vaut
 * l'un des noms, ou commence par lui suivi d'un espace (« Lait demi-écrémé »).
 * -> fonction (article) => { subcategory, subcategorySlug } | null
 */
export function creerRayonSecours(entrees) {
  const table = [];
  (Array.isArray(entrees) ? entrees : []).forEach((e) => {
    if (!e || !e.cle) return;
    (Array.isArray(e.noms) ? e.noms : []).forEach((n) => {
      const k = cleSecours(n);
      if (k) table.push({ k, r: { subcategory: String(e.nom || ''), subcategorySlug: String(e.cle) } });
    });
  });
  // Noms les plus longs d'abord : « pain de mie » avant « pain ».
  table.sort((a, b) => b.k.length - a.k.length);
  return (it) => {
    const noms = nomsDeCorrespondance(it).map(cleSecours).filter(Boolean);
    for (const n of noms) {
      const t = table.find((x) => n === x.k || n.startsWith(x.k + ' '));
      if (t) return t.r;
    }
    return null;
  };
}

/**
 * Articles rangés par rayon (sous-catégorie du produit du catalogue qui leur correspond), via
 * grouperParRayon. Sans produit reconnu : `secours(article)` (facultatif, creerRayonSecours),
 * sinon groupe { cle: '_', nom: '' } placé en dernier.
 * -> [{ cle, nom, items }]
 */
export function rangerParRayon(items, produits, cache, secours) {
  const liste = (Array.isArray(items) ? items : []).filter(estArticle);
  const catalogue = Array.isArray(produits) ? produits : [];
  // `cache` (facultatif, Map) : rayon déjà trouvé par nom, gardé d'un appel à l'autre tant que
  // le catalogue ne change pas (l'appelant le vide quand il change).
  const memo = cache instanceof Map ? cache : new Map();
  const rayonDe = (it) => {
    const noms = nomsDeCorrespondance(it);
    const cle = noms.map(normaliserTexte).join('|');
    if (memo.has(cle)) return memo.get(cle);
    const p = catalogue.length && noms.length ? matchProduct(noms, catalogue) : undefined;
    // Produit reconnu mais sans sous-catégorie : le secours peut encore donner un rayon.
    const rp = p && (p.subcategorySlug || p.subcategory)
      ? { subcategory: p.subcategory || '', subcategorySlug: p.subcategorySlug || '' }
      : null;
    const s = !rp && typeof secours === 'function' ? secours(it) : null;
    const r = rp || s || { subcategory: '', subcategorySlug: '' };
    memo.set(cle, r);
    return r;
  };
  const enveloppes = liste.map((it) => ({ ...rayonDe(it), article: it }));
  const groupes = grouperParRayon(enveloppes).map((g) => ({
    cle: g.cle,
    nom: g.cle === '_' ? '' : g.nom,
    items: g.produits.map((e) => e.article),
  }));
  const autres = groupes.filter((g) => g.cle === '_');
  return [...groupes.filter((g) => g.cle !== '_'), ...autres];
}

/**
 * Articles encore à acheter, par rayon. L'ordre des rayons est calculé avec les articles cochés : il ne
 * bouge pas pendant les courses. Un rayon tout coché n'est pas rendu.
 */
export function rayonsAAcheter(items, produits, cache, secours) {
  return rangerParRayon(items, produits, cache, secours)
    .map((g) => ({ ...g, items: g.items.filter((it) => !it.crossed) }))
    .filter((g) => g.items.length > 0);
}

// ── Prix estimé ─────────────────────────────────────────────────────────────

// Quantité comptée au prix d'un produit : le nombre de pièces, sinon un produit.
const facteurQte = (it) => (!it.unit || it.unit === 'u' ? Math.max(1, Number(it.qty) || 1) : 1);

// Catalogue (tableau `produits`) -> produits par boutique et produit déjà trouvé pour chaque nom :
// cocher un article ou changer une quantité ne refait qu'une somme.
const cacheCatalogue = new WeakMap();
function catalogueParBoutique(produits) {
  const liste = Array.isArray(produits) ? produits : [];
  let c = cacheCatalogue.get(liste);
  if (c) return c;
  const parBoutique = new Map();
  liste.forEach((p) => {
    if (!p || p.shopId == null || !(Number(p.price) > 0)) return;
    const k = String(p.shopId);
    if (!parBoutique.has(k)) parBoutique.set(k, []);
    parBoutique.get(k).push(p);
  });
  c = { parBoutique, trouves: new Map() };
  cacheCatalogue.set(liste, c);
  return c;
}
// Produit retenu dans chaque boutique pour ces noms : Map shopId -> produit (absent : aucun).
function produitsTrouves({ parBoutique, trouves }, noms) {
  const cle = JSON.stringify(noms);
  let r = trouves.get(cle);
  if (!r) {
    r = new Map();
    parBoutique.forEach((liste, shopId) => {
      const p = matchProduct(noms, liste);
      if (p) r.set(shopId, p);
    });
    if (trouves.size > 500) trouves.clear();
    trouves.set(cle, r);
  }
  return r;
}

/**
 * Prix estimé des articles non barrés : boutique qui couvre le plus d'articles, à égalité la moins
 * chère. `produits` = produits à plat (lib/rayons aplatirProduits : shopId, price).
 * -> { total, couverts, nbArticles, shopId } ou null si aucun article n'est reconnu.
 */
export function estimerPrixListe(items, produits) {
  const articles = (Array.isArray(items) ? items : []).filter(
    (it) => estArticle(it) && !it.crossed && nomsDeCorrespondance(it).length
  );
  if (!articles.length) return null;
  const catalogue = catalogueParBoutique(produits);
  const reconnus = articles.map((it) => ({ it, trouves: produitsTrouves(catalogue, nomsDeCorrespondance(it)) }));
  let best = null;
  catalogue.parBoutique.forEach((liste, shopId) => {
    let couverts = 0;
    let total = 0;
    for (const { it, trouves } of reconnus) {
      const p = trouves.get(shopId);
      if (!p) continue;
      couverts += 1;
      total += Number(p.price) * facteurQte(it);
    }
    if (!couverts) return;
    if (!best || couverts > best.couverts || (couverts === best.couverts && total < best.total)) {
      best = { total, couverts, shopId };
    }
  });
  if (!best) return null;
  return { ...best, total: Math.round(best.total * 100) / 100, nbArticles: articles.length };
}

// ── Synchro : conflit (409) ─────────────────────────────────────────────────

const quandBarre = (it) => Number(it.crossedAt) || 0;

/**
 * Fusion après un refus 409 : union par nom normalisé. Pour un article présent des deux côtés,
 * la version locale est gardée, sauf l'état barré : le plus récent (crossedAt) gagne.
 * `avant` : la liste du serveur dont part `local`. Connue, la fusion se fait article par article et
 * champ par champ (ce que l'autre a supprimé, coché ou confié entre-temps est gardé).
 */
export function fusionConflit(local, serveur, avant) {
  if (Array.isArray(avant)) return fusionnerSynchro(local, serveur, avant);
  const L = (Array.isArray(local) ? local : []).filter(estArticle);
  const S = (Array.isArray(serveur) ? serveur : []).filter(estArticle);
  const parNom = new Map();
  S.forEach((s) => {
    const k = nomNormalise(s.name);
    if (k && !parNom.has(k)) parNom.set(k, s);
  });
  const pris = new Set();
  const out = L.map((l) => {
    const k = nomNormalise(l.name);
    const s = parNom.get(k);
    if (!s || pris.has(k)) return l;
    pris.add(k);
    if (quandBarre(s) > quandBarre(l)) {
      const r = { ...avecPrecisionDe(l, s), crossed: !!s.crossed, crossedAt: s.crossedAt };
      if (r.crossed) r.selected = false;
      return r;
    }
    return avecPrecisionDe(l, s);
  });
  const dansLocal = new Set(L.map((l) => nomNormalise(l.name)));
  S.forEach((s) => {
    const k = nomNormalise(s.name);
    if (!k || dansLocal.has(k)) return;
    dansLocal.add(k);
    out.push(s);
  });
  return out;
}

/** Version d'une réponse /users/my-list/ (entier) ; undefined sur un ancien serveur. */
export function lireVersion(rep) {
  const v = rep && rep.data ? rep.data.version : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/** Vrai si l'envoi de ma liste a été refusé pour cause de version périmée (409 du contrat). */
export function estConflitVersion(rep) {
  return (
    !!rep &&
    rep.status === false &&
    !!rep.data &&
    Array.isArray(rep.data.items) &&
    lireVersion(rep) !== undefined
  );
}

// ── Liste partagée co-éditable ──────────────────────────────────────────────

export const MAX_OPS = 50;

/** L'article confié à la personne `qui` (identifiant de compte), ou à personne (null). */
export function confier(item, qui) {
  const { assigne: _avant, ...reste } = item;
  return qui == null ? reste : { ...reste, assigne: qui };
}

/** L'article avec cette précision (« demi-écrémé »), ou sans (texte vide). Le nom n'est jamais touché. */
export function preciser(item, texte) {
  const { precision: _avant, ...reste } = item;
  const precision = precisionPropre(texte);
  return precision ? { ...reste, precision } : reste;
}

/** Précision d'une liste reçue : seulement si le serveur la connaît (`precisions`), sinon il refuserait tout l'envoi. */
export const partagePrecisable = (l) => partageModifiable(l) && l.precisions === true;

/** Opérations de la feuille d'un article d'une liste reçue : seulement ce qui a changé. */
export function opsArticleRecu(item, liste, { precision, qui }) {
  const cible = { name: item.name, unit: item.unit || 'u' };
  const ops = [];
  if (precision !== undefined && partagePrecisable(liste) && precisionPropre(precision) !== precisionPropre(item.precision))
    ops.push({ op: 'precision', ...cible, precision: precisionPropre(precision) });
  if (qui !== undefined && (item.assigne ?? null) !== qui) ops.push({ op: 'assign', ...cible, to: qui });
  return ops;
}

/** Personnes à qui un article peut être confié ; vide si le serveur ne le permet pas ou s'il n'y a que moi. */
export function personnesListe(members) {
  const l = (Array.isArray(members) ? members : []).filter((m) => m && typeof m === 'object' && m.id != null);
  return l.length > 1 ? l : [];
}

/** Nom affiché d'une personne de la liste. */
export const nomPersonne = (m) => (m && (m.display_name || m.name || m.username)) || '';

/**
 * « Annuler » dans « Modifier l'article » : seuls les champs changés dans la feuille (`touches`) reprennent
 * leur valeur d'ouverture ; ce qu'une autre personne a changé entre-temps est gardé.
 */
export function annulerEdition(items, avant, touches) {
  if (!avant || !touches || !touches.size) return items;
  return items.map((it) => {
    if (!it || it.id !== avant.id) return it;
    const r = { ...it };
    if (touches.has('qty')) r.qty = avant.qty;
    if (touches.has('unit')) r.unit = avant.unit;
    return touches.has('assigne') ? confier(r, avant.assigne ?? null) : r;
  });
}

/**
 * Ce qui a changé au serveur d'après la lecture des versions (/users/list-share/versions/).
 * `connu` : { mine (null = pas encore lue), listes: [{ share_id, version }] }.
 * Renvoie null si la réponse est illisible.
 */
export function changementsDirect(rep, connu) {
  const d = rep && rep.status !== false ? rep.data : null;
  if (!d || typeof d.lists !== 'object' || !d.lists || !Number.isFinite(d.mine)) return null;
  const vues = new Map(
    (connu.listes || []).filter((l) => l && l.share_id != null).map((l) => [String(l.share_id), Number(l.version) || 0])
  );
  const ids = Object.keys(d.lists);
  return {
    maListe: connu.mine != null && d.mine !== connu.mine,
    recues: ids.length !== vues.size || ids.some((id) => vues.get(id) !== d.lists[id]),
    donnees: Number(d.granted) || 0,
    partage: ids.length > 0 || Number(d.granted) > 0,
    intervalle: Number.isFinite(d.interval_ms) ? d.interval_ms : 0,
    signature: `${d.mine}|${ids.sort().map((id) => `${id}:${d.lists[id]}`).join(',')}`,
  };
}

/**
 * Applique des opérations d'édition (contrat /users/list-share/edit/) à des articles, pour
 * l'affichage immédiat avant la réponse du serveur. Renvoie une NOUVELLE liste.
 */
export function appliquerOps(items, ops, maintenant = Date.now()) {
  let out = (Array.isArray(items) ? items : []).filter(estArticle).slice();
  const trouver = (name) => out.findIndex((it) => nomNormalise(it.name) === nomNormalise(name));
  for (const o of Array.isArray(ops) ? ops : []) {
    if (!o || typeof o !== 'object') continue;
    if (o.op === 'add' && o.item && nomNormalise(o.item.name)) {
      const qty = Math.max(1, Number(o.item.qty) || 1);
      const nom = nomNormalise(o.item.name);
      const unit = o.item.unit || 'u';
      // Déjà dans la liste : quantité et unité remplacées (jamais ajoutées), remis à acheter, comme le serveur.
      if (trouver(o.item.name) >= 0)
        out = out.map((it) => {
          if (nomNormalise(it.name) !== nom) return it;
          const maj = { ...(o.item.precision ? preciser(it, o.item.precision) : it), qty, unit, crossed: false };
          // Acheté puis remis : nouvel achat, plus confié à la personne de la fois d'avant.
          return it.crossed ? confier({ ...maj, selected: true, crossedAt: maintenant }, null) : maj;
        });
      else
        out.push(preciser({
          id: 'p_' + maintenant.toString(36) + Math.random().toString(36).slice(2, 6),
          name: String(o.item.name).trim(),
          qty,
          unit,
          crossed: false,
          selected: true,
        }, o.item.precision));
    } else if (o.op === 'toggle') {
      const i = trouver(o.name);
      if (i >= 0)
        out[i] = {
          ...out[i],
          crossed: !!o.crossed,
          crossedAt: maintenant,
          ...(o.crossed ? { selected: false } : {}),
        };
    } else if (o.op === 'remove') {
      const i = trouver(o.name);
      if (i >= 0) out = out.filter((_, k) => k !== i);
    } else if (o.op === 'qty') {
      const i = trouver(o.name);
      if (i >= 0) out[i] = { ...out[i], qty: Math.max(1, Number(o.qty) || 1) };
    } else if (o.op === 'assign' || o.op === 'precision') {
      // Même nom dans deux unités : `unit` les départage ; sans elle, changés ensemble, comme le serveur.
      const nom = nomNormalise(o.name);
      const memes = out.filter((it) => nomNormalise(it.name) === nom);
      const vises = o.unit != null && memes.length > 1 ? memes.filter((it) => (it.unit || 'u') === (o.unit || 'u')) : memes;
      out = out.map((it) => (!vises.includes(it) ? it : o.op === 'assign' ? confier(it, o.to) : preciser(it, o.precision)));
    }
  }
  return out;
}

/**
 * Opérations pour ajouter des articles { name, qty, unit } à une liste reçue. Toujours « add » : le serveur
 * remplace la quantité et remet l'article à acheter, alors que « qty » est ignorée si l'article a été retiré
 * et le laisse coché s'il a été acheté entre-temps. Article déjà à acheter dans la même unité : quantité
 * totale envoyée (rejouable sans doubler) ; sinon la quantité ajoutée.
 */
export function opsAjout(items, ajouts) {
  let etat = Array.isArray(items) ? items : [];
  return (Array.isArray(ajouts) ? ajouts : []).map((a) => {
    const nom = nomNormalise(a.name);
    const qty = a.qty || 1;
    const unit = a.unit || 'u';
    const la = etat.find(
      (it) => estArticle(it) && nomNormalise(it.name) === nom && !it.crossed && (it.unit || 'u') === unit
    );
    const op = {
      op: 'add',
      item: {
        name: la ? la.name : majusculeInitiale(a.name),
        qty: la ? (Number(la.qty) || 1) + qty : qty,
        unit,
      },
    };
    etat = appliquerOps(etat, [op]); // le même article deux fois dans un ajout : quantités cumulées
    return op;
  });
}

/** Listes reçues gardées sur l'appareil, avec les opérations encore en file (lots de lib/fileEnvois.js). */
export function reappliquerFile(listes, lots) {
  return (Array.isArray(listes) ? listes : []).map((l) =>
    (Array.isArray(lots) ? lots : [])
      .filter((x) => l.owner && l.owner.id != null && String(x.ownerId) === String(l.owner.id))
      .reduce((acc, x) => ({ ...acc, items: appliquerOps(acc.items, x.ops) }), l)
  );
}

/** Vrai si la liste partagée peut être modifiée par moi (champ can_edit du serveur ; absent = non). */
export const partageModifiable = (l) => !!l && l.can_edit === true;

/**
 * Listes reçues telles qu'affichées : la « Ma liste » de chaque personne, suivie de ses listes nommées
 * (named_lists). Une liste nommée a son propre identifiant et n'est jamais modifiable : les modifications
 * d'un invité vont toutes dans la « Ma liste » de son propriétaire.
 */
export function listesRecues(partages) {
  return (Array.isArray(partages) ? partages : []).filter(estArticle).flatMap((l) => [
    l,
    ...(Array.isArray(l.named_lists) ? l.named_lists : [])
      .filter((n) => estArticle(n) && n.id != null)
      .map((n) => ({
        share_id: `${l.share_id}:${n.id}`,
        nommee: true,
        can_edit: false,
        nom: String(n.name || '').trim(),
        owner: l.owner,
        items: (Array.isArray(n.items) ? n.items : []).filter(estArticle),
      })),
  ]);
}

/** D'où vient une liste reçue envoyée à la comparaison. Sans propriétaire pour une liste nommée : rien ne s'y coche. */
export const origineListeRecue = (l) => ({
  listId: idListeRecue(l.share_id),
  ...(!l.nommee && l.owner && l.owner.id != null ? { ownerId: l.owner.id } : {}),
});

/** Articles écrits pour l'onglet Acheter. `origine` : { listId, ownerId? }, la liste où ils seront cochés une fois payés. */
export function articlesAComparer(articles, origine) {
  return (Array.isArray(articles) ? articles : []).filter(estArticle).map((it) => ({
    name: String(it.name || it.title || '').trim(),
    qty: Number(it.qty || it.quantity || 1) || 1,
    unit: it.unit || 'u',
    // Article venu de Menus : noms français équivalents pour la correspondance
    // (valables tant que le nom n'a pas été modifié).
    ...champsCorrespondance({ ...it, name: String(it.name || it.title || '').trim() }),
    ...origine,
  })).filter((it) => it.name);
}

// ── Mode sélection, suppression avec « Annuler », quantité affichée ─────────


const enSelection = (selection, it) => !!selection && it.id != null && (
  typeof selection.has === 'function' ? selection.has(it.id) : Array.isArray(selection) && selection.includes(it.id)
);

/**
 * Articles choisis en mode sélection (non barrés). `selection` : Set ou tableau
 * d'ids, gardé en mémoire seulement (le drapeau `selected` stocké n'y entre pas).
 */
export function articlesSelectionnes(items, selection) {
  return (Array.isArray(items) ? items : []).filter((it) => estArticle(it) && !it.crossed && enSelection(selection, it));
}

/**
 * Articles envoyés vers « Comparer ma liste » : jamais les barrés. En mode
 * sélection, seuls les articles choisis partent ; sinon tous les non barrés.
 */
export function articlesAEnvoyer(items, selection) {
  const actifs = (Array.isArray(items) ? items : []).filter((it) => estArticle(it) && !it.crossed);
  if (selection == null) return actifs;
  return actifs.filter((it) => enSelection(selection, it));
}

/** Sélection après un appui sur un article : ajouté ou retiré (nouveau Set). */
export function basculerDansSelection(selection, id) {
  const next = new Set(selection || []);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
}

/**
 * Retire les articles pour lesquels `doitRetirer` est vrai. Rend la liste gardée
 * et les articles retirés avec leur position d'origine (pour « Annuler »).
 */
export function retirerArticles(items, doitRetirer) {
  const liste = Array.isArray(items) ? items : [];
  const gardes = [];
  const retires = [];
  liste.forEach((it, index) => {
    if (estArticle(it) && doitRetirer(it)) retires.push({ item: it, index });
    else gardes.push(it);
  });
  return { items: gardes, retires };
}

/**
 * Remet des articles retirés à leur place d'origine dans la liste actuelle
 * (bornée à sa longueur). Un article déjà présent (même id) n'est pas doublé.
 * Même tableau rendu si rien n'est à remettre.
 */
export function restaurerArticles(courant, retires) {
  const liste = Array.isArray(courant) ? courant.slice() : [];
  const ids = new Set(liste.filter(estArticle).map((it) => it.id));
  const aRemettre = (Array.isArray(retires) ? retires : [])
    .filter((r) => r && estArticle(r.item) && !(r.item.id != null && ids.has(r.item.id)))
    .sort((a, b) => a.index - b.index);
  if (aRemettre.length === 0) return Array.isArray(courant) ? courant : liste;
  aRemettre.forEach((r) => {
    const pos = Math.max(0, Math.min(Number.isFinite(r.index) ? r.index : liste.length, liste.length));
    liste.splice(pos, 0, r.item);
  });
  return liste;
}

/** Quantité affichée en texte sur la ligne : « 2 », « 500 g ». */
export function libelleQuantite(item) {
  if (!estArticle(item)) return '1';
  const q = Number(item.qty);
  const qte = Number.isFinite(q) && q > 0 ? q : 1;
  return item.unit && item.unit !== 'u' ? `${qte} ${item.unit}` : String(qte);
}

/**
 * Quantité écrite DEVANT le nom sur la ligne (« 2 Avocats », « 500 g Poulet »),
 * seulement quand elle apporte une info : vide pour une seule pièce.
 */
export function quantiteVisible(item) {
  if (!estArticle(item)) return '';
  const q = Number(item.qty);
  const qte = Number.isFinite(q) && q > 0 ? q : 1;
  if (item.unit && item.unit !== 'u') return `${qte} ${item.unit}`;
  return qte > 1 ? String(qte) : '';
}

// Page de Pearl List sur le site (liens App Store et Google Play) : une seule constante, lib/menus/partage.js.
export { LIEN_PEARL_LIST };

/** Liste à envoyer par message : titre, un article à acheter par ligne (dans `langue`), puis le lien. '' si rien à acheter. */
export function texteListe(items, { titre = '', lien = LIEN_PEARL_LIST, langue } = {}) {
  const lignes = (Array.isArray(items) ? items : [])
    .filter((it) => estArticle(it) && !it.crossed && String(it.name || '').trim())
    .map((it) => ['•', quantiteVisible(it), nomAffiche(it, langue).trim(), precisionPropre(it.precision) && `(${precisionPropre(it.precision)})`]
      .filter(Boolean).join(' '));
  if (!lignes.length) return '';
  return [String(titre || '').trim(), lignes.join('\n'), lien ? `Pearl List : ${lien}` : '']
    .filter(Boolean)
    .join('\n\n');
}

// ── Quantité modifiable sur la ligne (mini −/+) ─────────────────────────────

// Unités au poids ou au volume « fines » : pas de 1, 10 ou 100 selon la valeur.
const UNITES_FINES = new Set(['g', 'mg', 'ml', 'cl']);
// Unités « grosses » : demi-unité (1 kg -> 1,5 kg).
const UNITES_DEMI = new Set(['kg', 'l']);
export const QTE_MIN = 1;

const qteDe = (item) => {
  const q = Number(item && item.qty);
  return Number.isFinite(q) && q > 0 ? q : 1;
};
const arrondi = (n) => Math.round(n * 100) / 100;

/**
 * Quantité après un appui sur « + » (sens = 1) ou « − » (sens = -1) de la ligne.
 * Pièces : ±1. g / mg / mL / cL : ±1 sous 10, ±10 sous 100, ±100 au-delà (500 g -> 600 g).
 * kg / L : ±0,5. Jamais sous QTE_MIN : « − » au minimum rend la même quantité.
 */
export function quantiteApres(item, sens) {
  const q = qteDe(item);
  const u = String((item && item.unit) || 'u').toLowerCase();
  let pas = 1;
  if (UNITES_DEMI.has(u)) pas = 0.5;
  else if (UNITES_FINES.has(u)) {
    // En descendant, le pas est celui de la valeur juste en dessous (100 g -> 90 g).
    const ref = sens < 0 ? q - 1e-9 : q;
    pas = ref >= 100 ? 100 : ref >= 10 ? 10 : 1;
  }
  const next = arrondi(q + (sens < 0 ? -pas : pas));
  if (sens < 0) return q <= QTE_MIN ? q : Math.max(QTE_MIN, next);
  return next;
}

/** Vrai si « − » ne peut plus rien retirer (quantité au minimum). */
export const auMinimum = (item) => qteDe(item) <= QTE_MIN;

// ── Article à montrer après un ajout ────────────────────────────────────────

/** Index (dans les données de la liste) du dernier article de ce nom normalisé, -1 sinon. */
export function indexArticle(donnees, nom) {
  const liste = Array.isArray(donnees) ? donnees : [];
  if (!nom) return -1;
  for (let i = liste.length - 1; i >= 0; i--) {
    const it = liste[i];
    if (estArticle(it) && !it.__rayon && nomNormalise(it.name) === nom) return i;
  }
  return -1;
}

/**
 * Renomme l'article `id` comme la saisie rapide : majuscule initiale, et si un AUTRE article
 * porte déjà ce nom (même unité, même état barré), les deux sont fusionnés en une ligne
 * (quantités additionnées, l'article renommé garde sa place et sa précision, sinon prend celle de l'autre). Nom vide : liste inchangée.
 * -> nouvelle liste
 */
export function renommerArticle(items, id, nom) {
  const liste = Array.isArray(items) ? items : [];
  const propre = String(nom == null ? '' : nom).trim();
  if (!propre) return liste;
  const i = liste.findIndex((it) => estArticle(it) && it.id === id);
  if (i < 0) return liste;
  const renomme = { ...liste[i], name: majusculeInitiale(propre) };
  const cle = nomComparable(renomme.name);
  const unite = renomme.unit || 'u';
  const j = liste.findIndex((it, k) => k !== i && estArticle(it) && nomComparable(it.name) === cle
    && (it.unit || 'u') === unite && !!it.crossed === !!renomme.crossed);
  if (j < 0) return liste.map((it, k) => (k === i ? renomme : it));
  const qte = (Number(renomme.qty) || 1) + (Number(liste[j].qty) || 1);
  return liste
    .map((it, k) => (k === i ? { ...avecPrecisionDe(renomme, liste[j]), qty: qte } : it))
    .filter((_, k) => k !== j);
}

/**
 * Section « Achetés » : au-delà de `max` articles, seuls les `max` barrés le plus récemment
 * (crossedAt) sont montrés, dans l'ordre de la liste. `toutVoir` : tous.
 * -> { visibles, caches } (caches = nombre d'articles non montrés)
 */
export function achetesVisibles(achetes, max, toutVoir) {
  const liste = (Array.isArray(achetes) ? achetes : []).filter(estArticle);
  if (toutVoir || liste.length <= max) return { visibles: liste, caches: 0 };
  const recents = new Set(
    liste
      .map((it, k) => ({ k, quand: Number(it.crossedAt) || 0 }))
      .sort((a, b) => b.quand - a.quand || b.k - a.k)
      .slice(0, max)
      .map((x) => x.k)
  );
  return { visibles: liste.filter((_, k) => recents.has(k)), caches: liste.length - recents.size };
}

// ── Articles tout juste ajoutés (ressort et fond citron de la ligne) ──────────

/** Clé de rapprochement d'un ajout avec sa ligne : même règle que fusionnerArticles (nom et unité). */
export const cleAjout = (it) => (estArticle(it) && it.name ? `${nomComparable(it.name)}|${it.unit || 'u'}` : '');

/** Au-delà, une ligne qui revient à l'écran (défilement) ne s'anime plus. */
export const AJOUT_RECENT_MS = 1500;

/** Lot d'ajouts faits par la personne : { quand, cles, jouees }, null si rien à éclairer. */
export function lotAjouts(ajouts, quand = Date.now()) {
  const cles = new Set((Array.isArray(ajouts) ? ajouts : []).map(cleAjout).filter(Boolean));
  return cles.size > 0 ? { quand, cles, jouees: new Set() } : null;
}

/** Vrai si cette ligne vient d'être ajoutée (ou augmentée) et ne s'est pas encore animée. */
export function ligneAAnimer(lot, cle, maintenant = Date.now()) {
  if (!lot || !cle || !lot.cles.has(cle) || lot.jouees.has(cle)) return false;
  return maintenant - lot.quand < AJOUT_RECENT_MS;
}
