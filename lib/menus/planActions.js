// Mode cuisine : une étape qui enchaîne plusieurs temps (« cuire 6 minutes à 170 °C, puis 2 minutes à 180 °C »,
// « mijoter 15 minutes. Servir. ») devient plusieurs tâches du plan (lib/menus/cookPlan.js) : chaque minuteur
// tient à sa cuisson, et ce qui la suit s'affiche une fois qu'elle est finie. Pur.
import { simulate, initState, validState } from './cookEngine';
import { arr } from './util';

const COURT = 300; // cuisson courte sur le feu : on reste devant
const SUITE_SEC = 60; // geste sans durée après une cuisson : égoutter, servir…

const GARDE_MIN = 1440; // au-delà d'un jour : une conservation, jamais un minuteur
const LONG_MIN = 240; // « tremper une nuit », à côté d'une vraie cuisson : un repère, pas un minuteur
/** Minutes d'une action, les deux faces comprises ; 0 sans durée. */
export const minuteDe = (a) => (a && a.reperes && a.reperes.min * (a.reperes.fois || 1)) || 0;

/** Celles des actions d'une étape à minuter. */
function minutees(l) {
  const t = l.filter((a) => minuteDe(a) > 0 && minuteDe(a) <= GARDE_MIN);
  const courtes = t.filter((a) => minuteDe(a) < LONG_MIN);
  return new Set(courtes.length ? courtes : t);
}

/** Actions d'une étape coupées après chaque durée à minuter. */
export function morceaux(actions) {
  const out = [];
  let m = [];
  const l = arr(actions);
  const t = minutees(l);
  l.forEach((a) => {
    m.push(a);
    if (t.has(a)) {
      out.push(m);
      m = [];
    }
  });
  if (m.length) out.push(m);
  return out;
}

const seul = (a, d) => /^(?:four|repos)$/.test(a.geste) || d >= COURT;

function decouper(x, liste) {
  if (x.src == null || (x.cook && x.cook.kind !== 'cuisson')) return null;
  const l = morceaux(liste);
  if (l.length < 2) return null;
  const aMinuter = minutees(arr(liste));
  const nTemps = aMinuter.size;
  let resteCuissons = x.cook ? nTemps : 0;
  const parts = l.map((m, i) => {
    const a = m[m.length - 1];
    const min = aMinuter.has(a) ? minuteDe(a) : 0;
    const p = {
      ...x,
      part: i,
      actions: m,
      keys: [...new Set(m.flatMap((y) => arr(y.lignes).map((z) => z.key)))],
      need: [],
      after: [],
      cook: undefined,
      sync: undefined,
      est: !min,
    };
    p.d = min
      ? nTemps === 1 && !x.est && x.d > 0
        ? x.d
        : Math.max(1, Math.round(min * 60))
      : SUITE_SEC;
    if (min && x.cook) {
      resteCuissons -= 1;
      const dernier = !resteCuissons;
      // la dernière garde la clé de l'étape : c'est elle qu'attendent les suivantes
      if (dernier || seul(a, p.d))
        p.cook = {
          ...x.cook,
          k: dernier ? x.cook.k : `${x.cook.k}.${i}`,
          oven: a.geste === 'four' || (!!x.cook.oven && nTemps === 1),
        };
    }
    return p;
  });
  parts[0].need = x.need;
  parts[0].after = x.after;
  parts[0].sync = x.sync;
  return parts;
}

/**
 * Plan aux étapes découpées ; actionsDe(tâche) : ses actions. Le plan reçu est rendu tel quel si rien n'est à
 * découper, ou si le résultat ne se déroulait pas jusqu'au bout.
 */
export function decouperPlan(plan, actionsDe) {
  try {
    const T = arr(plan && plan.tasks);
    const groupes = T.map((x) => decouper(x, actionsDe(x)) || [x]);
    if (groupes.every((g) => g.length === 1)) return plan;
    const debut = [];
    let n = 0;
    groupes.forEach((g) => {
      debut.push(n);
      n += g.length;
    });
    // « après l'étape j » : cuisson partie si elle cuit seule, sinon son dernier geste
    const apres = groupes.map((g, j) => {
      let c = -1;
      g.forEach((p, i) => {
        if (p.cook) c = i;
      });
      return debut[j] + (c >= 0 ? c : g.length - 1);
    });
    // cuisson suivie d'un geste : les étapes qui l'attendaient attendent ce geste
    const suite = new Map();
    groupes.forEach((g, j) => {
      const c = apres[j] - debut[j];
      if (g.length > 1 && g[c].cook && c < g.length - 1)
        suite.set(g[c].cook.k, debut[j] + g.length - 1);
    });
    const tasks = groupes.flatMap((g, j) =>
      g.map((p, i) => {
        const x = { ...p, groupe: j };
        if (i === 0) {
          const geste = p.need.filter((k) => suite.has(k)).map((k) => suite.get(k));
          x.need = p.need.filter((k) => !suite.has(k));
          x.after = [...new Set([...p.after.map((a) => apres[a]), ...geste])];
        } else {
          const avant = g[i - 1];
          x.after = [debut[j] + i - 1];
          x.need = avant.cook ? [avant.cook.k] : [];
        }
        x.prev = i ? debut[j] + i - 1 : p.prev >= 0 ? apres[p.prev] : -1;
        return x;
      })
    );
    const neuf = { ...plan, tasks, seqSec: tasks.reduce((s, t) => s + (t.d || 0), 0) };
    return simulate(neuf, initState(neuf)).done ? neuf : plan;
  } catch {
    return plan;
  }
}

/**
 * Séance enregistrée sur le plan non découpé (version d'avant), reportée sur le plan découpé : rien de fait
 * n'est redemandé, les minuteurs lancés continuent. null si elle ne lui correspond pas.
 */
export function etatDecoupe(avant, plan, S) {
  const vieux = validState(avant, S);
  if (!vieux || avant === plan) return vieux;
  const neuf = initState(plan);
  const T = plan.tasks;
  const cuissonDe = (k) => T.findIndex((x) => x.cook && x.cook.k === k);
  T.forEach((x, i) => {
    const o = vieux.st[x.groupe];
    if (o.s !== 'done') return;
    const k = avant.tasks[x.groupe].cook && avant.tasks[x.groupe].cook.k;
    const c = k && vieux.cooks.find((y) => y.k === k);
    // cuisson encore en route : le geste d'après reste à faire
    if (!c || c.ok || i <= cuissonDe(k)) neuf.st[i] = { ...o };
  });
  vieux.st.forEach((o, j) => {
    if (o.s !== 'run') return;
    const g = T.map((x, i) => i).filter((i) => T[i].groupe === j);
    const m = g.find((i) => !T[i].est) ?? g[0];
    g.filter((i) => i < m).forEach((i) => {
      neuf.st[i] = { s: 'done', r: 0, pz: false };
    });
    neuf.st[m] = { ...o };
  });
  neuf.cooks = vieux.cooks.map((c) => ({ ...c, task: Math.max(0, cuissonDe(c.k)) }));
  neuf.pz = vieux.pz;
  neuf.t = vieux.t;
  return neuf;
}

/** Actions d'une étape sans « préchauffez le four » quand la tâche `four` l'a déjà demandé. */
function sansPrechauffage(l, four) {
  const dite =
    (four.label && four.label.opts && four.label.opts.temp) ||
    Number((/(\d{2,3}) ?°/.exec(four.text || '') || [])[1]) ||
    null;
  const deja = arr(l).find(
    (a) =>
      a.geste === 'prechauffer' && (!a.reperes.temp || !dite || a.reperes.temp === Number(dite))
  );
  if (!deja || l.length < 2) return l;
  const temp = deja.reperes.temp || dite;
  let mise = false;
  return l
    .filter((a) => a !== deja)
    .map((a) => {
      if (mise || a.geste !== 'four' || a.reperes.temp || !temp) return a;
      mise = true;
      return { ...a, reperes: { ...a.reperes, temp: Number(temp) } };
    });
}

/**
 * Actions d'une tâche : celles de son étape (src), ou les siennes une fois découpée ; [null] sans action lue.
 * Féculent de la dernière étape cuit par une tâche ajoutée au plan : sa cuisson n'est pas redemandée ; four
 * déjà allumé par le plan : pareil, et sa température passe à l'action au four.
 */
export function actionsDeTache(plan, actions, nEtapes) {
  const four = arr(plan && plan.tasks).find((x) => x.cook && x.cook.kind === 'four');
  const vues = four
    ? arr(actions).map((l, i) => (i === four.src ? l : sansPrechauffage(l, four)))
    : arr(actions);
  const feculent = arr(plan && plan.tasks).find((x) => x.label && x.label.key === 'cook.k.starch');
  return (x) => {
    if (x.actions) return x.actions;
    const l = (x.src != null && vues[x.src]) || [];
    const reste =
      feculent && x.src === nEtapes - 1
        ? l.filter(
            (a) =>
              !/^(cuire|bouillir)$/.test(a.geste) ||
              !a.lignes.length ||
              a.lignes.some((y) => y.key !== feculent.label.opts.key)
          )
        : l;
    return reste.length ? reste : l.length ? l : [null];
  };
}
