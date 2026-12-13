// Logique pure des écrans « goûts » des menus : minuteurs détectés dans les étapes, ligne « Pourquoi »,
// fréquence du duel « A ou B ? », invitation à noter, produits à utiliser vite, listes de la feuille
// « Remplacer ». Ni React, ni stockage, ni réseau : tout est testé (__tests__/menus-gouts-ui.test.js).

const estObjet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x) => (Array.isArray(x) ? x : []);
const positif = (x) => {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/* ------------------------------- minuteurs des étapes ------------------------------- */

export const MINUTEUR_ETAPE_MIN_S = 60;
export const MINUTEUR_ETAPE_MAX_S = 180 * 60; // au-delà (marinade d'une nuit), pas de minuteur proposé

// Chiffres arabes orientaux et persans -> chiffres latins.
const chiffresLatins = (s) =>
  String(s || '').replace(/[٠-٩۰-۹]/g, (c) => String((c.charCodeAt(0) & 0xf) % 10));

// Unités de minutes et d'heures des 13 langues (fr en es de it nl pt sv ru ja zh th ar).
const MINUTES =
  'minutes?|minutos?|minuti|minuto|minuten|minuter|minuut|mins?|минут[аы]?|мин|分钟|分鐘|分|นาที|دقائق|دقيقة|دقيقتين';
const HEURES =
  'heures?|hours?|hrs?|horas?|hora|stunden?|std|ore|ora|uur|timmar|timme|tim|час(?:а|ов)?|ч|時間|小时|小時|ชั่วโมง|ساعات|ساعة|ساعتين|h';
const DUREE = new RegExp(
  `(\\d+(?:[.,]\\d+)?)(?:\\s*(?:-|–|à|a|to|bis|a|tot|till|до|〜|~|至|ถึง|إلى)\\s*\\d+(?:[.,]\\d+)?)?\\s*(${MINUTES}|${HEURES})(?![a-zа-я])`,
  'i'
);
// « 1 h 30 », « 1h30 », « 1 heure 15 »
const HEURE_MINUTES = new RegExp(`(\\d+)\\s*(?:${HEURES})\\s*(\\d{1,2})(?!\\d)`, 'i');
const PAS_UNE_DUREE = /avant la fin|derni[eè]res? minutes?|last minutes?|before the end/i;
const PAR_FACE = /de chaque c[oô]t[eé]|par face|sur chaque face|each side|per side|on both sides/i;

/** Durée (secondes) écrite dans un texte d'étape, dans n'importe laquelle des 13 langues ; 0 sinon. */
export function dureeDansTexte(texte) {
  const txt = chiffresLatins(texte);
  if (!txt || PAS_UNE_DUREE.test(txt)) return 0;
  const hm = txt.match(HEURE_MINUTES);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2]) * 60;
  const m = txt.match(DUREE);
  if (!m) return 0;
  const q = Number(m[1].replace(',', '.'));
  if (!(q > 0)) return 0;
  const enHeures = new RegExp(`^(?:${HEURES})$`, 'i').test(m[2]);
  const base = Math.round(enHeures ? q * 3600 : q * 60);
  return PAR_FACE.test(txt) ? base * 2 : base;
}

/**
 * Durée du minuteur d'une étape (secondes), 0 = pas de minuteur.
 * Ordre : minuteur de la recette (stepTimers), durée de l'étape (stepDurations), texte français, texte affiché.
 * Hors de [1 min, 3 h] : pas de minuteur (une marinade d'une nuit ne se minute pas ici).
 */
export function dureeEtape({ recette, index, texte, texteFr } = {}) {
  const r = estObjet(recette) ? recette : {};
  const i = String(index);
  const timers = estObjet(r.stepTimers) ? r.stepTimers : {};
  const durs = estObjet(r.stepDurations) ? r.stepDurations : {};
  const fr = typeof texteFr === 'string' ? texteFr : '';
  const sec =
    positif(timers[i]) ||
    positif(durs[i]) * (PAR_FACE.test(fr) ? 2 : 1) ||
    dureeDansTexte(fr) ||
    dureeDansTexte(texte);
  if (sec < MINUTEUR_ETAPE_MIN_S || sec > MINUTEUR_ETAPE_MAX_S) return 0;
  return Math.round(sec);
}

/** Identifiant du minuteur d'une étape (rangé avec les minuteurs libres du mode cuisine). */
export const idMinuteurEtape = (index) => `etape${Number(index) || 0}`;

/* ------------------------------- ligne « Pourquoi » ------------------------------- */

/**
 * Raisons du moteur ([{ type, label }]) -> libellés uniques, au plus `max`, sans les types `exclure`.
 * traduire(raison) rend le libellé affiché (traduction par type, sinon le label du moteur).
 */
export function libellesRaisons(raisons, { traduire, max = 2, exclure = [] } = {}) {
  const out = [];
  const vus = new Set();
  const sauf = new Set(arr(exclure));
  for (const r of arr(raisons)) {
    if (!estObjet(r) || sauf.has(r.type)) continue;
    let txt = '';
    try {
      txt = typeof traduire === 'function' ? traduire(r) : r.label;
    } catch {
      txt = r.label;
    }
    txt = typeof txt === 'string' ? txt.trim() : '';
    if (!txt || vus.has(txt.toLowerCase())) continue;
    vus.add(txt.toLowerCase());
    out.push(txt);
    if (out.length >= max) break;
  }
  return out;
}

/** « Pourquoi : utilise vos tomates · vous avez aimé » ; '' sans raison. */
export function ligneRaisons(raisons, opts = {}) {
  const l = libellesRaisons(raisons, opts);
  if (!l.length) return '';
  const p = typeof opts.prefixe === 'string' ? opts.prefixe : 'Pourquoi :';
  return `${p} ${l.join(' · ')}`.trim();
}

/* ------------------------------- dates locales ------------------------------- */

const deux = (n) => (n < 10 ? `0${n}` : String(n));
/** Jour local 'AAAA-MM-JJ' d'une date (ms ou Date). */
export function jourISO(when = Date.now()) {
  const d = when instanceof Date ? when : new Date(Number(when) || 0);
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Date locale à minuit d'un jour 'AAAA-MM-JJ', null si invalide. */
export function dateDe(iso) {
  const m = typeof iso === 'string' ? iso.match(ISO) : null;
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return jourISO(d) === iso ? d : null;
}
/** Jour + n jours. */
export function ajouterJours(iso, n) {
  const d = dateDe(iso);
  if (!d) return null;
  return jourISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() + (Number(n) || 0)));
}
/** Nombre de jours de `de` à `a` (jours locaux). */
export function joursEntre(de, a) {
  const x = dateDe(de);
  const y = dateDe(a);
  if (!x || !y) return NaN;
  return Math.round((y.getTime() - x.getTime()) / 86400000);
}

/* ------------------------------- duel « A ou B ? » ------------------------------- */

export const DUEL_PAUSE_REFUS = 3; // refus de suite avant une pause
export const DUEL_PAUSE_JOURS = 7;

/** État du duel relu du stockage : { jour, refusSuite, pauseJusque }. */
export function nettoyerEtatDuel(v) {
  const e = estObjet(v) ? v : {};
  return {
    jour: dateDe(e.jour) ? e.jour : null,
    refusSuite: Math.max(0, Math.min(99, Math.floor(Number(e.refusSuite) || 0))),
    pauseJusque: dateDe(e.pauseJusque) ? e.pauseJusque : null,
  };
}

/** Le duel peut-il être proposé aujourd'hui ? Au plus une fois par jour, pause après des refus de suite. */
export function duelAujourdhui(etat, now = Date.now()) {
  const e = nettoyerEtatDuel(etat);
  const auj = jourISO(now);
  if (e.jour === auj) return false;
  if (e.pauseJusque && joursEntre(auj, e.pauseJusque) > 0) return false;
  return true;
}

/** État après le duel du jour : 'choisi' (une recette touchée) ou 'ignore' (fermé). */
export function apresDuel(etat, action, now = Date.now()) {
  const e = nettoyerEtatDuel(etat);
  const auj = jourISO(now);
  if (action === 'choisi') return { jour: auj, refusSuite: 0, pauseJusque: null };
  const refusSuite = e.refusSuite + 1;
  return {
    jour: auj,
    refusSuite: refusSuite >= DUEL_PAUSE_REFUS ? 0 : refusSuite,
    pauseJusque: refusSuite >= DUEL_PAUSE_REFUS ? ajouterJours(auj, DUEL_PAUSE_JOURS) : e.pauseJusque,
  };
}

/** Identifiant d'un côté du duel (objet recette ou identifiant), null si invalide. */
export const idDuel = (x) =>
  typeof x === 'string' && x ? x : estObjet(x) && typeof x.id === 'string' && x.id ? x.id : null;

/* ------------------------------- note privée ------------------------------- */

export const NOTE_DELAI_JOURS = 7; // invitation à noter : jusqu'à 7 jours après avoir cuisiné
// Note donnée (ou écartée) à la fin du mode cuisine, juste AVANT que « Terminé » marque le plat cuisiné :
// elle compte pour cette fois-là (pas de seconde invitation sur la fiche).
export const NOTE_MARGE_MS = 3 * 3600000;

/** Vues de l'invitation relues du stockage : { [id]: { at, note? } }. */
export function nettoyerVuesNote(v) {
  const out = {};
  if (!estObjet(v)) return out;
  const ids = Object.keys(v).slice(-500);
  for (const id of ids) {
    const x = v[id];
    if (!estObjet(x) || !(Number(x.at) > 0)) continue;
    out[id] = { at: Number(x.at) };
    if (['aime', 'bof', 'pasAime'].includes(x.note)) out[id].note = x.note;
  }
  return out;
}

/**
 * Proposer « Vous avez aimé ? » pour cette recette : cuisinée il y a moins de 7 jours, et pas déjà
 * notée ou écartée depuis la dernière fois.
 */
export function doitDemanderNote(id, cuit, vues, now = Date.now()) {
  if (!id || !estObjet(cuit)) return false;
  const last = Number(cuit.last) || 0;
  if (!(last > 0) || now - last > NOTE_DELAI_JOURS * 86400000 || last > now + 60000) return false;
  const v = estObjet(vues) ? vues[id] : null;
  return !(v && Number(v.at) >= last - NOTE_MARGE_MS);
}

/** Note privée connue d'une recette dans l'état du moteur (plusieurs formes acceptées), sinon null. */
export function noteDepuisGouts(gouts, id) {
  if (!estObjet(gouts) || !id) return null;
  const ok = (x) => (['aime', 'bof', 'pasAime'].includes(x) ? x : null);
  const lire = (src) => {
    if (!estObjet(src)) return null;
    const x = src[id];
    if (typeof x === 'string') return ok(x);
    // moteur : { n, u, p: { <personne>: { n, u } } } ; seule la note du foyer est lue ici
    if (estObjet(x)) return ok(x.n) || ok(x.note) || ok(x.foyer) || null;
    return null;
  };
  return lire(gouts.notes) || lire(gouts.recettes) || null;
}

/* ------------------------------- anti-gaspi ------------------------------- */

export const ANTIGASPI_JOURS = 2; // aujourd'hui, demain, après-demain
const cleBase = (k) => String(k === null || k === undefined ? '' : k).split('|')[0];

/** Dates « à consommer avant » relues du stockage : { [clé]: 'AAAA-MM-JJ' }, vieilles dates retirées. */
export function nettoyerPeremptions(v, now = Date.now()) {
  const out = {};
  if (!estObjet(v)) return out;
  const auj = jourISO(now);
  for (const k of Object.keys(v).slice(0, 300)) {
    const d = v[k];
    if (!k || !dateDe(d)) continue;
    const ecart = joursEntre(auj, d);
    if (ecart < -3 || ecart > 366) continue;
    out[k] = d;
  }
  return out;
}

/** Date 'AAAA-MM-JJ' d'une péremption du frigo (texte 'AAAA-MM-JJ…' ou millisecondes), null sinon. */
export function jourPeremption(x) {
  if (typeof x === 'string' && dateDe(x.slice(0, 10))) return x.slice(0, 10);
  if (typeof x === 'number' && Number.isFinite(x) && x > 0) return jourISO(x);
  return null;
}

/**
 * Dates « à consommer avant » réunies : celles du frigo (détails { <clé>: { expires } }, la source commune
 * avec le générateur) gagnent ; les anciennes dates de l'anti-gaspi complètent (aucune perdue).
 */
export function peremptionsReunies(details, anciennes, now = Date.now()) {
  const out = { ...nettoyerPeremptions(anciennes, now) };
  if (estObjet(details))
    for (const [k, d] of Object.entries(details)) {
      const j = estObjet(d) ? jourPeremption(d.expires) : null;
      if (k && j) out[k] = j;
    }
  return nettoyerPeremptions(out, now);
}

/**
 * Produits du frigo à utiliser vite : date dans [aujourd'hui, aujourd'hui + jours].
 * -> [{ key, date, dans }] trié par date (puis clé).
 */
export function aUtiliserVite(peremptions, frigo, now = Date.now(), jours = ANTIGASPI_JOURS) {
  const p = nettoyerPeremptions(peremptions, now);
  const chez = new Set(arr(frigo).map(cleBase).filter(Boolean));
  const auj = jourISO(now);
  const out = [];
  for (const key of Object.keys(p)) {
    if (!chez.has(cleBase(key))) continue;
    const dans = joursEntre(auj, p[key]);
    if (dans < 0 || dans > jours) continue;
    out.push({ key, date: p[key], dans });
  }
  return out.sort((a, b) => a.dans - b.dans || (a.key < b.key ? -1 : 1));
}

/**
 * Rappels de la veille (heure locale `heure`) : un par date, pour les produits du frigo qui
 * expirent ce jour-là ; seulement ceux encore à venir. -> [{ date, at, keys }]
 */
export function rappelsAntiGaspi(peremptions, frigo, now = Date.now(), heure = 18) {
  const p = nettoyerPeremptions(peremptions, now);
  const chez = new Set(arr(frigo).map(cleBase).filter(Boolean));
  const parDate = {};
  for (const key of Object.keys(p)) {
    if (!chez.has(cleBase(key))) continue;
    (parDate[p[key]] = parDate[p[key]] || []).push(key);
  }
  const out = [];
  for (const date of Object.keys(parDate).sort()) {
    const veille = dateDe(ajouterJours(date, -1));
    if (!veille) continue;
    const at = new Date(veille.getFullYear(), veille.getMonth(), veille.getDate(), heure, 0, 0).getTime();
    if (at <= now + 60000) continue;
    out.push({ date, at, keys: parDate[date].sort() });
  }
  return out.slice(0, 20);
}

/* ------------------------------- feuille « Remplacer » ------------------------------- */

/**
 * Sections « Mes favoris » et « Déjà cuisinés appréciés » de la feuille Remplacer.
 * - favoris : identifiants des favoris (ordre d'ajout, plus récents d'abord) ;
 * - cuits : { [id]: { count, last } } ;
 * - noteDe(id) : note privée connue ('aime' | 'bof' | 'pasAime' | null) ;
 * - exclus : identifiants à ne pas proposer (plat actuel, refus définitifs, déjà dans les idées) ;
 * - existe(id) : la recette est disponible.
 * Les appréciés : cuisinés, jamais notés « pas aimé » ni « bof », « aimé » d'abord, puis les plus refaits.
 */
export function listesRemplacement({ favoris, cuits, noteDe, exclus, existe, max = 12 } = {}) {
  const sauf = new Set(arr(exclus));
  const ok = (id) => typeof id === 'string' && id && !sauf.has(id) && (typeof existe !== 'function' || existe(id));
  const note = (id) => {
    try {
      return typeof noteDe === 'function' ? noteDe(id) : null;
    } catch {
      return null;
    }
  };
  const fav = [];
  for (const id of arr(favoris).slice().reverse()) {
    if (fav.length >= max) break;
    if (ok(id) && note(id) !== 'pasAime' && !fav.includes(id)) fav.push(id);
  }
  const dejaFav = new Set(fav);
  const c = estObjet(cuits) ? cuits : {};
  const apprecies = Object.keys(c)
    .filter((id) => ok(id) && !dejaFav.has(id) && estObjet(c[id]))
    .map((id) => ({ id, n: note(id), count: Number(c[id].count) || 0, last: Number(c[id].last) || 0 }))
    .filter((x) => x.n !== 'pasAime' && x.n !== 'bof')
    .sort(
      (a, b) =>
        (b.n === 'aime') - (a.n === 'aime') || b.count - a.count || b.last - a.last || (a.id < b.id ? -1 : 1)
    )
    .slice(0, max)
    .map((x) => x.id);
  return { favoris: fav, apprecies };
}

/* ------------------------------- carte « Par portion » de la fiche ------------------------------- */

/**
 * Cases de la carte « Par portion » : [{ cle: 'kcal' | 'proteines' | 'prix', valeur }], seulement les
 * valeurs connues et positives (kcal et protéines arrondies, prix au centime).
 */
export function resumePortion({ kcal, proteines, prix } = {}) {
  const out = [];
  const k = Math.round(positif(kcal));
  const p = Math.round(positif(proteines));
  const e = Math.round(positif(prix) * 100) / 100;
  if (k > 0) out.push({ cle: 'kcal', valeur: k });
  if (p > 0) out.push({ cle: 'proteines', valeur: p });
  if (e > 0) out.push({ cle: 'prix', valeur: e });
  return out;
}

/** Durées des minuteurs des étapes (secondes, 0 = pas de minuteur), une par étape affichée. */
export function dureesEtapes(recette, etapes, etapesFr) {
  const fr = arr(etapesFr);
  return arr(etapes).map((texte, index) => {
    try {
      return dureeEtape({ recette, index, texte, texteFr: fr[index] });
    } catch {
      return 0;
    }
  });
}

/* ------------------------- ingrédients aimés ou évités ------------------------- */

/** Ingrédients écartés du profil (profile.excludedIngredients) hors `allergies` : anciens « à éviter ». */
export function exclusHorsAllergies(profile, allergies) {
  const ex = estObjet(profile) ? arr(profile.excludedIngredients) : [];
  const sauf = new Set(arr(allergies));
  return ex.filter((k, i) => typeof k === 'string' && k && !sauf.has(k) && ex.indexOf(k) === i);
}

/**
 * Lignes de la section unique : préférences du moteur ([{ key, niveau }]), puis (tout le foyer seulement) les
 * écartés du profil en « Jamais » (exclu: true, ils l'emportent sur un niveau plus doux ; moteur: niveau du moteur
 * s'il en avait un, pour retirer les deux sources d'un coup), puis l'ingrédient en
 * cours de choix (niveau null). Jamais de doublon.
 */
export function lignesFusionnees(prefs, exclus, enCours, foyer) {
  const out = arr(prefs)
    .filter((p) => estObjet(p) && typeof p.key === 'string')
    .map((p) => ({ ...p }));
  if (foyer)
    for (const key of arr(exclus)) {
      const p = out.find((x) => x.key === key);
      if (p) {
        p.moteur = p.niveau; // niveau propre au moteur, à remettre à neutre si on retire la ligne
        p.niveau = 'jamais';
        p.exclu = true;
      } else out.push({ key, niveau: 'jamais', exclu: true });
    }
  if (enCours && !out.some((x) => x.key === enCours)) out.push({ key: enCours, niveau: null });
  return out;
}
