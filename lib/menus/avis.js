// Notes et avis des recettes : logique pure (aucun React, aucun réseau).
// Rien n'est inventé : sans vrai avis, aucune note n'est affichée.

export const TEXTE_AVIS_MAX = 1000;
export const NOTES_IDS_MAX = 200;
const ID_RECETTE = /^[A-Za-z0-9_-]{1,80}$/;

/** Recette du catalogue (les recettes personnelles « my-… » n'ont pas d'avis). */
export function recetteNotable(id) {
  return typeof id === 'string' && ID_RECETTE.test(id) && !id.startsWith('my-');
}

const entier = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
const noteValide = (v) => Number.isInteger(v) && v >= 1 && v <= 5;

/** Moyenne arrondie au dixième, ou null sans avis. */
export function moyenneDe(repartition) {
  let total = 0;
  let somme = 0;
  for (let n = 1; n <= 5; n++) {
    const c = entier(repartition && repartition[String(n)]);
    total += c;
    somme += c * n;
  }
  return total ? Math.round((somme / total) * 10) / 10 : null;
}

/** Part de chaque note (5 en premier), entre 0 et 1, pour les barres de répartition. */
export function partsRepartition(repartition, nombre) {
  const total = entier(nombre);
  return [5, 4, 3, 2, 1].map((n) => {
    const c = entier(repartition && repartition[String(n)]);
    return { note: n, nombre: c, part: total ? Math.min(1, c / total) : 0 };
  });
}

/** Cinq étoiles : 'star' pleine, 'star-half' demie, 'star-outline' vide (arrondi au demi). */
export function etoiles(moyenne) {
  const v = Math.round((Number(moyenne) || 0) * 2) / 2;
  return [1, 2, 3, 4, 5].map((i) =>
    v >= i ? 'star' : v >= i - 0.5 ? 'star-half' : 'star-outline'
  );
}

const VIRGULE_NON = ['en', 'ja', 'zh', 'th'];

/** « 4,7 » (ou « 4.7 » selon la langue), un seul chiffre après la virgule, « 5 » sans décimale. */
export function noteTexte(moyenne, lang) {
  const v = Math.round((Number(moyenne) || 0) * 10) / 10;
  const s = Number.isInteger(v) ? String(v) : v.toFixed(1);
  return VIRGULE_NON.includes(String(lang || 'fr').slice(0, 2)) ? s : s.replace('.', ',');
}

/** Date courte de l'avis dans la langue, ou '' si illisible. */
export function dateAvis(iso, lang) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString(lang || 'fr', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Texte d'avis envoyé : espaces resserrés, borné, sans moitié d'emoji. */
export function texteAEnvoyer(t) {
  const s = String(t || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s
    .slice(0, TEXTE_AVIS_MAX)
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, (c) => (c.length === 2 ? c : ''));
}

function avisPropre(a) {
  if (!a || !Number.isInteger(a.id) || !noteValide(a.note)) return null;
  return {
    id: a.id,
    prenom: typeof a.prenom === 'string' && a.prenom.trim() ? a.prenom.trim() : null,
    note: a.note,
    texte: typeof a.texte === 'string' ? a.texte : '',
    date: typeof a.created_at === 'string' ? a.created_at : null,
    utile: entier(a.utile_count),
    jeTrouveUtile: a.je_trouve_utile === true,
    estLeMien: a.est_le_mien === true,
  };
}

/** Réponse du serveur vérifiée, ou null si elle n'a pas la forme attendue. */
export function resumePropre(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.avis)) return null;
  const repartition = {};
  for (let n = 1; n <= 5; n++) repartition[n] = entier(data.repartition && data.repartition[n]);
  const nombre = entier(data.nombre);
  return {
    nombre,
    moyenne: nombre ? moyenneDe(repartition) : null,
    repartition,
    avis: data.avis.map(avisPropre).filter(Boolean),
    pageSuivante: Number.isInteger(data.page_suivante) ? data.page_suivante : null,
    monAvis: avisPropre(data.mon_avis),
  };
}

/** Ajoute une page d'avis sans doublon. */
export function fusionnerPages(liste, suite) {
  const vus = new Set(liste.map((a) => a.id));
  return [...liste, ...suite.filter((a) => !vus.has(a.id))];
}

/** Applique le résultat d'une bascule « Utile » à la liste. */
export function appliquerUtile(liste, id, jeTrouveUtile, utile) {
  return liste.map((a) => (a.id === id ? { ...a, jeTrouveUtile, utile: entier(utile) } : a));
}

// Motifs de signalement d'un avis, tels que le serveur les attend.
export const MOTIFS_SIGNALEMENT = ['spam', 'injurieux', 'hors_sujet', 'autre'];
export const SIGNALES_MAX = 200;

/** Identifiants d'avis signalés gardés sur l'appareil ; valeur illisible : aucun. */
export function signalesPropres(brut) {
  try {
    const v = typeof brut === 'string' ? JSON.parse(brut) : brut;
    return Array.isArray(v) ? v.filter(Number.isInteger).slice(-SIGNALES_MAX) : [];
  } catch {
    return [];
  }
}

/** Liste sans ces avis. */
export const sansAvis = (liste, ids) => liste.filter((a) => !ids.includes(a.id));

/** Avis remis à sa place (envoi échoué), sans doublon. */
export function remettreAvis(liste, avis, rang) {
  if (liste.some((a) => a.id === avis.id)) return liste;
  const i = Math.max(0, Math.min(liste.length, rang));
  return [...liste.slice(0, i), avis, ...liste.slice(i)];
}

/** Notes de plusieurs recettes (`{ notes: { id: { moyenne, nombre } } }`), formes invalides écartées. */
export function notesPropres(data) {
  const out = {};
  const notes = data && data.notes;
  if (!notes || typeof notes !== 'object') return out;
  for (const [id, v] of Object.entries(notes)) {
    if (!recetteNotable(id) || !v) continue;
    const nombre = entier(v.nombre);
    const moyenne = Number(v.moyenne);
    if (nombre > 0 && moyenne >= 1 && moyenne <= 5) {
      out[id] = { moyenne: Math.round(moyenne * 10) / 10, nombre };
    }
  }
  return out;
}
