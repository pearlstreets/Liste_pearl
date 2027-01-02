// Série de jours et bilan de la semaine (Ma Liste). Module pur : aucun import, aucune lecture, jamais
// d'exception, quel que soit l'état des données.
// Un jour compte avec une vraie action : article coché (courses), repas fait maison (cuisine) ou séance
// terminée (sport). Aujourd'hui pas encore fait ne casse rien avant minuit ; un jour sans action est toléré
// par semaine glissante (il ne s'ajoute pas au nombre). Dates « AAAA-MM-JJ » dans le fuseau du téléphone,
// calculs sur ces dates seules : ni heure, ni changement d'heure.

/** Jours gardés dans le journal des courses. */
export const JOURNAL_JOURS = 90;
/** Nombre de jours à partir duquel la série se montre. */
export const SERIE_MIN = 2;
const PARCOURS_MAX = 800;
const ARTICLES_MAX = 9999;
const MS_JOUR = 86400000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const objet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const liste = (v) => (Array.isArray(v) ? v : []);
const p2 = (n) => String(n).padStart(2, '0');

/** Date locale « AAAA-MM-JJ » (d'une Date ou de millisecondes), null si invalide. */
export function dateLocale(d = new Date()) {
  const x = d instanceof Date ? d : new Date(d);
  return Number.isNaN(x.getTime()) ? null : `${String(x.getFullYear()).padStart(4, '0')}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
}

const enTexte = (ms) => new Date(ms).toISOString().slice(0, 10);
const enMs = (date) => Date.parse(`${date}T00:00:00Z`);
export const estDate = (s) => {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const ms = enMs(s);
  return !Number.isNaN(ms) && enTexte(ms) === s;
};
/** Date décalée de n jours. */
export const decaler = (date, n) => enTexte(enMs(date) + n * MS_JOUR);
/** Lundi de la semaine d'une date. */
export const lundiDe = (date) => decaler(date, -((new Date(enMs(date)).getUTCDay() + 6) % 7));

/* ------------------------------ journal des courses ------------------------------ */

/** Journal { v, jours: { date: articles cochés } } : valeurs illisibles et jours de plus de 90 jours retirés. */
export function nettoyerJournal(brut, today = dateLocale()) {
  const jours = {};
  const lus = objet(brut) && objet(brut.jours) ? brut.jours : {};
  const debut = decaler(today, -(JOURNAL_JOURS - 1));
  for (const date of Object.keys(lus)) {
    const n = Math.floor(Number(lus[date]));
    if (estDate(date) && date >= debut && n > 0) jours[date] = Math.min(n, ARTICLES_MAX);
  }
  return { v: 1, jours };
}

/** Journal après `changements` : [{ date, n }], n négatif pour un article décoché. */
export function appliquerCoches(journal, changements, today = dateLocale()) {
  const { jours } = nettoyerJournal(journal, today);
  for (const c of liste(changements)) {
    if (!c || !estDate(c.date) || !Number.isFinite(c.n)) continue;
    jours[c.date] = (jours[c.date] || 0) + c.n;
  }
  return nettoyerJournal({ jours }, today);
}

/* ------------------------------------- jours ------------------------------------- */

// Même règle que faitsDuJour de lib/menus/menusElan.js.
const repasCuisines = (jour) =>
  objet(jour)
    ? liste(jour.repas).filter((r) => objet(r) && r.mange !== false && (r.source === 'menu' || !!r.recetteId)).length
    : 0;

/** { date: { courses, cuisine, sport } } : nombres réels de chaque jour, jours à venir ignorés. */
export function joursActifs({ journal, suivi, seances } = {}, today = dateLocale()) {
  const jours = {};
  const ajouter = (date, quoi, n) => {
    if (!(n > 0) || !estDate(date) || date > today) return;
    if (!jours[date]) jours[date] = { courses: 0, cuisine: 0, sport: 0 };
    jours[date][quoi] += n;
  };
  const coches = nettoyerJournal(journal, today).jours;
  for (const date of Object.keys(coches)) ajouter(date, 'courses', coches[date]);
  for (const s of liste(seances)) {
    if (objet(s) && Number(s.endedAt) > Number(s.startedAt)) ajouter(s.date, 'sport', 1);
  }
  const suivis = objet(suivi) && objet(suivi.jours) ? suivi.jours : {};
  for (const date of Object.keys(suivis)) {
    const j = suivis[date];
    ajouter(date, 'cuisine', repasCuisines(j));
    // Séance notée à la main dans le suivi : comptée si le journal du sport n'en a aucune ce jour-là.
    if (objet(j) && objet(j.seance) && j.seance.faite === true && !(jours[date] && jours[date].sport)) ajouter(date, 'sport', 1);
  }
  return jours;
}

/** Nombre de jours actifs d'affilée, un jour sans action toléré par semaine glissante. */
export function calculerSerie(jours, today = dateLocale()) {
  if (!objet(jours) || !estDate(today)) return 0;
  let n = 0;
  let dernierRepos = -7;
  for (let i = jours[today] ? 0 : 1; i < PARCOURS_MAX; i++) {
    if (jours[decaler(today, -i)]) n += 1;
    else if (i - dernierRepos < 7) break;
    else dernierRepos = i;
  }
  return n;
}

/** Les 7 derniers jours, du plus ancien à aujourd'hui : [{ date, aujourdhui, courses, cuisine, sport }]. */
export function septDerniersJours(jours, today = dateLocale()) {
  return [6, 5, 4, 3, 2, 1, 0].map((i) => {
    const date = decaler(today, -i);
    const j = (objet(jours) && jours[date]) || {};
    return { date, aujourdhui: i === 0, courses: j.courses || 0, cuisine: j.cuisine || 0, sport: j.sport || 0 };
  });
}

/** Totaux de la semaine : { passee, courses, cuisine, sport }. Lundi et mardi : la semaine passée, terminée. */
export function bilanSemaine(jours, today = dateLocale()) {
  const lundi = lundiDe(today);
  const passee = today <= decaler(lundi, 1);
  const debut = passee ? decaler(lundi, -7) : lundi;
  const total = { passee, courses: 0, cuisine: 0, sport: 0 };
  for (let i = 0; i < 7; i++) {
    const j = objet(jours) && jours[decaler(debut, i)];
    if (!j) continue;
    total.courses += j.courses;
    total.cuisine += j.cuisine;
    total.sport += j.sport;
  }
  return total;
}

/** Tout ce que Ma Liste affiche, à partir des données lues. */
export function resumer(donnees, today = dateLocale()) {
  const jours = joursActifs(donnees, today);
  return { date: today, serie: calculerSerie(jours, today), jours: septDerniersJours(jours, today), bilan: bilanSemaine(jours, today) };
}
