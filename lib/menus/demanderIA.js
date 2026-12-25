// Barre « Demander » avec Pearl One : contexte compact envoyé au serveur et conversion de sa réponse en actions.
// Pur (aucun réseau). Tout identifiant renvoyé par le serveur est validé contre le catalogue local ; ce qui
// n'existe pas est ignoré. Jamais d'action qui touche la semaine ou le programme sans validation de l'écran.
import { exerciseById } from './muscuExercises';
import { secMax } from './muscuDuree';
import { exercicesPour, materielDe } from './demander';
import { jourDeDate, repasDuPlan, dateDuJour } from './demanderRecettes';

const arr = (v) => (Array.isArray(v) ? v : []);
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export const LIMITES = {
  question: 500,
  semaine: 28,
  frigo: 40,
  candidats: 80,
  exercices: 80,
  actions: 12,
  reponse: 700,
};
const MOMENTS = ['matin', 'midi', 'soir'];
const nombre = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

/** Texte de la question : sans caractères de contrôle, au plus 500 caractères. */
export function questionPropre(q) {
  return (
    String(q === null || q === undefined ? '' : q)
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .trim()
      .slice(0, LIMITES.question)
  );
}

/** Profil compact { objectif, sexe, age, poidsKg, tailleCm } depuis une fiche Muscu (goal, sex, age, weightKg, heightCm). */
export function profilCompact(src) {
  const p = estObjet(src) ? src : {};
  return {
    objectif: typeof p.goal === 'string' ? p.goal.slice(0, 20) : null,
    sexe: p.sex === 'f' || p.sex === 'm' ? p.sex : null,
    age: nombre(p.age),
    poidsKg: nombre(p.weightKg),
    tailleCm: nombre(p.heightCm),
  };
}

/** Contexte « recettes » : semaine (<= 28 repas), frigo (<= 40), candidats déjà filtrés (<= 80). */
export function contexteRecettes({ profil, plan, texts, fridge, candidats } = {}) {
  const titre = (id) => {
    try {
      return String((texts && texts.recipeTitle && texts.recipeTitle(id)) || id).slice(0, 80);
    } catch {
      return String(id).slice(0, 80);
    }
  };
  const semaine = [];
  for (const m of repasDuPlan(plan)) {
    const jour = dateDuJour(plan, m.day);
    if (!jour || !m.recipeId || m.free) continue;
    semaine.push({ jour, moment: m.slot, recetteId: String(m.recipeId), titre: titre(m.recipeId) });
    if (semaine.length >= LIMITES.semaine) break;
  }
  return {
    profil: profil || profilCompact(null),
    semaine,
    frigo: arr(fridge).slice(0, LIMITES.frigo).map(String),
    candidats: arr(candidats).slice(0, LIMITES.candidats),
    exercices: [],
    programme: [],
  };
}

/** Exercices compacts : [{id, nom, muscles, materiel}] (<= 80), faisables avec le matériel et ciblés par l'intention. */
export function exercicesCompacts(intention, { owned, nomDe } = {}) {
  const i = estObjet(intention) ? intention : {};
  let liste = exercicesPour(i, {
    owned: owned instanceof Set ? owned : materielDe(i),
    limite: LIMITES.exercices,
  });
  if (liste.length < 10) {
    // phrase très ciblée : on complète par le reste de la bibliothèque faisable, pour laisser du choix à l'IA
    const plus = exercicesPour(
      {},
      { owned: owned instanceof Set ? owned : materielDe(i), limite: LIMITES.exercices }
    );
    const vus = new Set(liste.map((x) => x.id));
    liste = [...liste, ...plus.filter((x) => !vus.has(x.id))].slice(0, LIMITES.exercices);
  }
  return liste.map((ex) => {
    let nom = ex.id;
    try {
      nom = (nomDe && nomDe(ex.id)) || ex.id;
    } catch {
      nom = ex.id;
    }
    return {
      id: ex.id,
      nom: String(nom).slice(0, 60),
      muscles: [ex.muscle, ...arr(ex.also)],
      materiel: [ex.equip, ...arr(ex.needs)],
    };
  });
}

/** Contexte « muscu » : exercices compacts et programme { jour, exercices:[id] }. */
export function contexteMuscu({ profil, exercices, programme } = {}) {
  return {
    profil: profil || profilCompact(null),
    semaine: [],
    frigo: [],
    candidats: [],
    exercices: arr(exercices).slice(0, LIMITES.exercices),
    programme: arr(programme && programme.days)
      .slice(0, 7)
      .map((d) => ({
        jour: String(d.id),
        exercices: arr(d.exercises)
          .map((x) => x && x.exId)
          .filter(Boolean)
          .slice(0, 15),
      })),
  };
}

const entier = (v, min, max, def) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/**
 * Actions du serveur -> actions locales validées.
 * ctx : { plan, existeRecette(id), programme }. Une action recette dont le repas visé n'existe pas devient « voir »
 * (la recette existe), jamais une modification à l'aveugle.
 */
export function convertirActions(domaine, brutes, ctx = {}) {
  const c = estObjet(ctx) ? ctx : {};
  const out = [];
  const vus = new Set();
  const ajoute = (a) => {
    const cle = JSON.stringify(a);
    if (vus.has(cle) || out.length >= LIMITES.actions) return;
    vus.add(cle);
    out.push(a);
  };
  const recette = (id) => {
    try {
      return (
        typeof id === 'string' &&
        id.length > 0 &&
        id.length < 120 &&
        !!c.existeRecette &&
        !!c.existeRecette(id)
      );
    } catch {
      return false;
    }
  };
  const repasExiste = (iso, moment) => {
    const d = jourDeDate(c.plan, iso);
    return (
      d >= 0 &&
      MOMENTS.includes(moment) &&
      repasDuPlan(c.plan).some((x) => x.day === d && x.slot === moment)
    );
  };
  const jours = new Set(arr(c.programme && c.programme.days).map((d) => d && d.id));
  const dansProgramme = new Set();
  for (const d of arr(c.programme && c.programme.days))
    for (const x of arr(d && d.exercises)) if (x) dansProgramme.add(x.exId);

  for (const a of arr(brutes)) {
    if (!estObjet(a) || typeof a.type !== 'string') continue;
    if (domaine === 'recettes') {
      if (a.type === 'voir_recette' && recette(a.recetteId))
        ajoute({ type: 'voir_recette', recetteId: a.recetteId });
      else if (
        (a.type === 'ajouter_recette' || a.type === 'remplacer_repas') &&
        recette(a.recetteId)
      ) {
        if (repasExiste(a.jour, a.moment) && (a.type === 'remplacer_repas' || a.moment))
          ajoute({ type: a.type, recetteId: a.recetteId, jour: a.jour, moment: a.moment });
        else ajoute({ type: 'voir_recette', recetteId: a.recetteId });
      }
    } else if (domaine === 'muscu') {
      if (a.type === 'voir_exercice' && exerciseById(a.exerciceId))
        ajoute({ type: 'voir_exercice', exerciceId: a.exerciceId });
      else if (a.type === 'ajouter_exercice' && exerciseById(a.exerciceId))
        ajoute({
          type: 'ajouter_exercice',
          exerciceId: a.exerciceId,
          jour: jours.has(a.jour) ? a.jour : null,
        });
      else if (a.type === 'remplacer_exercice' && exerciseById(a.nouveauId)) {
        if (exerciseById(a.ancienId) && a.ancienId !== a.nouveauId && dansProgramme.has(a.ancienId))
          ajoute({ type: 'remplacer_exercice', ancienId: a.ancienId, nouveauId: a.nouveauId });
        else ajoute({ type: 'voir_exercice', exerciceId: a.nouveauId });
      } else if (a.type === 'seance') {
        const exercices = arr(a.exercices)
          .filter((x) => estObjet(x) && exerciseById(x.exerciceId))
          .map((x) => {
            const ex = exerciseById(x.exerciceId);
            return {
              exerciceId: x.exerciceId,
              series: entier(x.series, 1, 8, 3),
              reps: ex.unit === 'sec' ? entier(x.reps, 10, ex.reglage ? secMax(ex) : 180, ex.reglage ? ex.reglage[1] : 30) : entier(x.reps, 1, 100, 10),
            };
          })
          .filter((x, k, l) => l.findIndex((y) => y.exerciceId === x.exerciceId) === k)
          .slice(0, 10);
        if (exercices.length) ajoute({ type: 'seance', exercices });
      }
    }
  }
  return out;
}

/** Réponse du serveur { reponse, actions, quota_restant } -> { reponse, actions, quota } ou null si inutilisable. */
export function convertirReponse(domaine, data, ctx = {}) {
  if (!estObjet(data)) return null;
  const reponse =
    typeof data.reponse === 'string'
      ? // eslint-disable-next-line no-control-regex
        data.reponse
          .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
          .trim()
          .slice(0, LIMITES.reponse)
      : '';
  const actions = convertirActions(domaine, data.actions, ctx);
  if (!reponse && !actions.length) return null;
  const quota = nombre(data.quota_restant);
  return { reponse, actions, quota };
}
