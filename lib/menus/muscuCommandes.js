// Section Muscu : commandes rapides de la barre « Demander » (sans réseau, par règles) : « séance de 45 min »,
// « que des haltères aujourd'hui », « pas de jambes cette semaine », « plus de bras ». lireCommande comprend la
// phrase, appliquerCommande calcule le changement (fiche et programme) sans rien écrire : l'écran l'applique
// et garde de quoi l'annuler. Module pur : aucun React, aucun stockage, jamais d'exception.
import { arr, estObjet, norm } from './util';
import { exerciseById, exercisesFor } from './muscuExercises';
import { addToProgram, cleanProgram } from './muscuTraining';
import { cleanOverride, sundayOf } from './muscuProgramme';

// Groupes de muscles nommés dans les phrases (français, anglais).
const GROUPES = [
  [['jambe', 'jambes', 'cuisse', 'cuisses', 'leg', 'legs', 'lower body', 'bas du corps'], ['quadriceps', 'ischios', 'fessiers', 'mollets', 'adducteurs']],
  [['bras', 'arm', 'arms'], ['biceps', 'triceps', 'avant-bras']],
  [['biceps'], ['biceps']],
  [['triceps'], ['triceps']],
  [['pec', 'pecs', 'pectoraux', 'pectoral', 'poitrine', 'chest'], ['pectoraux']],
  [['dos', 'back'], ['dos']],
  [['epaule', 'epaules', 'shoulder', 'shoulders', 'delt', 'delts'], ['epaules']],
  [['abdo', 'abdos', 'abs', 'ventre', 'core', 'sangle'], ['abdos', 'obliques']],
  [['fessier', 'fessiers', 'fesses', 'glute', 'glutes', 'booty'], ['fessiers']],
  [['mollet', 'mollets', 'calf', 'calves'], ['mollets']],
  [['haut du corps', 'upper body'], ['pectoraux', 'dos', 'epaules', 'biceps', 'triceps']],
];

// Matériel nommé (« que des haltères », « only dumbbells »).
const MATERIEL = [
  [['haltere', 'halteres', 'haltère', 'dumbbell', 'dumbbells', 'db'], 'halteres'],
  [['barre', 'barbell'], 'barre'],
  [['kettlebell', 'kettlebells', 'kb'], 'kettlebell'],
  [['elastique', 'elastiques', 'band', 'bands'], 'elastique'],
  [['machine', 'machines'], 'machine'],
  [['poulie', 'poulies', 'cable', 'cables'], 'poulie'],
  [['poids du corps', 'sans materiel', 'bodyweight', 'no equipment'], 'poids-corps'],
];

const has = (txt, mot) => new RegExp(`(^|[^a-z])${mot.replace(/\s+/g, '\\s+')}($|[^a-z])`).test(txt);
const groupesDans = (txt) => {
  const out = [];
  for (const [mots, muscles] of GROUPES)
    if (mots.some((m) => has(txt, m))) muscles.forEach((x) => !out.includes(x) && out.push(x));
  return out;
};
// Mot de négation ou de renfort suivi (à un article près) d'un groupe de muscles : « pas de jambes »,
// « sans les bras », « plus d'épaules ». Un « sans barre » ailleurs dans la phrase ne compte pas.
const ARTICLES = '(?:(?:les|la|le|l|de|d|des|du|the|my)\\s+)?';
const groupesApres = (txt, declencheurs) => {
  const out = [];
  for (const [mots, muscles] of GROUPES)
    if (
      mots.some((m) =>
        new RegExp(`(^|\\s)(?:${declencheurs})\\s+${ARTICLES}${m.replace(/\s+/g, '\\s+')}($|[^a-z])`).test(txt)
      )
    )
      muscles.forEach((x) => !out.includes(x) && out.push(x));
  return out;
};
const SANS = 'pas de|pas d|sans|aucun|aucune|no|skip|without|zero';
const PLUS = 'plus de|plus d|davantage de|davantage d|davantage|encore plus de|more|extra|focus|focus sur|insister sur|priorite|prioriser';

const materielDans = (txt) => {
  const out = [];
  for (const [mots, code] of MATERIEL) if (mots.some((m) => has(txt, m)) && !out.includes(code)) out.push(code);
  return out;
};

/**
 * Commande comprise dans la phrase, ou null :
 * { type: 'duree', min } · { type: 'materiel', equip: [...] } (aujourd'hui) ·
 * { type: 'sans', muscles: [...] } (cette semaine) · { type: 'plus', muscles: [...] }.
 */
export function lireCommande(phrase) {
  if (typeof phrase !== 'string' || !phrase.trim()) return null;
  const txt = ` ${norm(phrase).toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim()} `;

  // « pas de jambes cette semaine », « sans les bras », « no legs this week », « skip legs »
  const sans = groupesApres(txt, SANS);
  if (sans.length) return { type: 'sans', muscles: sans };

  // « plus de bras », « davantage d'épaules », « more arms », « focus jambes »
  const plus = groupesApres(txt, PLUS);
  if (plus.length) return { type: 'plus', muscles: plus };

  // Un muscle cité sans consigne (« séance jambes de 30 min », « que des haltères pour les bras ») : c'est
  // une demande d'exercices, laissée à la réponse habituelle.
  if (groupesDans(txt).length || has(txt, 'yoga')) return null;

  // « que des haltères aujourd'hui », « seulement des haltères », « only dumbbells today »
  const equip = materielDans(txt);
  if (equip.length && /(^|\s)(que|qu|seulement|uniquement|juste|only|just)(\s|$)/.test(txt))
    return { type: 'materiel', equip };

  // « séance de 45 min », « 1 h 15 », « 30 minutes », « 45 min workout »
  let min = null;
  const h = txt.match(/(^|\s)(\d)\s*h\s*(\d{1,2})?(\s|$)/);
  if (h) min = Number(h[2]) * 60 + (h[3] ? Number(h[3]) : 0);
  const m = txt.match(/(^|\s)(\d{2,3})\s*(min|mn|minute|minutes|mins)(\s|$)/);
  if (m) min = Number(m[2]);
  if (min !== null && min >= 15 && min <= 240) return { type: 'duree', min: Math.round(min / 5) * 5 };
  return null;
}

/**
 * Changement d'une commande : { profil, program, cle, params } (profil : champs de la fiche à écrire,
 * program : programme neuf ou null si inchangé) ou null (rien à faire). ctx : { profile, program, today,
 * owned (Set du lieu habituel) }.
 */
export function appliquerCommande(cmd, ctx = {}) {
  if (!estObjet(cmd)) return null;
  const c = estObjet(ctx) ? ctx : {};
  const fiche = estObjet(c.profile) ? c.profile : {};
  const today = typeof c.today === 'string' ? c.today : '';
  const ov = cleanOverride(fiche.override);
  if (cmd.type === 'duree') {
    const min = Math.max(20, Math.min(240, Math.round(Number(cmd.min) / 5) * 5));
    if (!min || min === fiche.trainMin) return null;
    return { profil: { trainMin: min }, program: null, cle: 'duree', params: { n: min } };
  }
  if (cmd.type === 'materiel') {
    const equip = arr(cmd.equip);
    if (!equip.length || !today) return null;
    return {
      profil: { override: { ...ov, equip, equipDate: today } },
      program: null,
      cle: 'materiel',
      params: {},
      equip,
    };
  }
  if (cmd.type === 'sans') {
    const muscles = arr(cmd.muscles);
    const until = sundayOf(today);
    if (!muscles.length || !until) return null;
    const all = [...new Set([...(ov.until && ov.until >= today ? ov.muscles : []), ...muscles])];
    return {
      profil: { override: { ...ov, muscles: all, until } },
      program: null,
      cle: 'sans',
      params: {},
      muscles,
    };
  }
  if (cmd.type === 'plus') {
    const muscles = arr(cmd.muscles);
    if (!muscles.length) return null;
    const focus = [...new Set([...arr(fiche.focus), ...muscles])].slice(0, 6);
    // Muscle absent du programme : un exercice d'isolation ajouté à la séance la plus courte.
    let program = null;
    const p = cleanProgram(c.program);
    if (p) {
      let next = p;
      for (const mu of muscles) {
        const present = next.days.some((d) =>
          d.exercises.some((x) => (exerciseById(x.exId) || {}).muscle === mu)
        );
        if (present) continue;
        const pool = exercisesFor(c.owned instanceof Set ? c.owned : 'salle').filter(
          (x) => x.muscle === mu && !x.custom && !x.variantOnly
        );
        const ex = pool.find((x) => x.kind === 'iso') || pool[0];
        if (!ex) continue;
        const day = [...next.days].sort((a, b) => a.exercises.length - b.exercises.length)[0];
        if (!day || day.exercises.length >= 15) continue;
        next = addToProgram(next, day.id, ex.id, fiche.goal) || next;
      }
      if (next !== p) program = next;
    }
    const same = JSON.stringify(focus) === JSON.stringify(arr(fiche.focus));
    if (same && !program) return null;
    return { profil: same ? {} : { focus }, program, cle: 'plus', params: {}, muscles };
  }
  return null;
}
