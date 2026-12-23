// Photo Pearl One : une photo de repas ou de frigo est envoyée au serveur (POST /users/list-photo/), qui renvoie
// les aliments ou les ingrédients reconnus. Rien n'est conservé : ni côté serveur, ni dans l'application
// (après une erreur réseau ou serveur, la copie temporaire est gardée le temps de réessayer, puis effacée).
// Ne lève jamais : chaque appel rend { ok, ... } ou { ok:false, raison }.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { apiUploadWithStatus } from './api';
import { repasLibre } from '../lib/menus/suivi';

export const ENDPOINT_PHOTO = '/users/list-photo/';
export const DELAI_PHOTO_MS = 30000;
export const TAILLE_MAX_OCTETS = 4 * 1024 * 1024;

// Accord donné une fois avant le premier envoi d'une photo au service d'analyse par IA.
export const CLE_ACCORD_PHOTO_IA = 'MENUS_PHOTO_IA_ACCORD';

/** true si l'utilisateur a déjà accepté l'envoi de ses photos à l'analyse. Ne lève jamais (false par défaut). */
export async function accordPhotoIA() {
  try {
    return (await AsyncStorage.getItem(CLE_ACCORD_PHOTO_IA)) === '1';
  } catch {
    return false;
  }
}

/** Mémorise l'accord. Ne lève jamais. */
export async function enregistrerAccordPhotoIA() {
  try {
    await AsyncStorage.setItem(CLE_ACCORD_PHOTO_IA, '1');
  } catch {
    // non mémorisé : l'accord sera redemandé la prochaine fois
  }
}

const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const r1 = (n) => Math.round(n * 10) / 10;
const nb = (v, max = 100000) => {
  const n = Number(typeof v === 'string' ? v.replace(',', '.') : v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};
const texte = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Raison de l'échec selon le statut HTTP et le code serveur. */
export function raisonPhoto(status, data) {
  const code = data && data.data && typeof data.data.code === 'string' ? data.data.code : '';
  if (status === 401) return 'non_connecte';
  if (status === 402) return 'pearl_one_requis';
  // Budget IA du mois atteint (429 aussi) : revenir demain n'y changerait rien.
  if (code === 'budget') return 'budget';
  if (status === 429) return 'quota';
  if (status === 503) return 'indisponible';
  if (code === 'pearl_one_requis' || code === 'quota' || code === 'indisponible') return code;
  if (status === 400 || code === 'image_invalide') return 'image_invalide';
  return 'erreur';
}

/* ------------------------------------------- lecture des réponses ------------------------------------------- */

/** Réponse « repas » -> { aliments, total, qualite, reponse, refus } ou null (refus : l'image n'est pas un repas, listes vides). Tolérant : champs manquants = 0 / null. */
export function convertirRepas(data) {
  if (!estObjet(data)) return null;
  const aliments = arr(data.aliments)
    .filter(estObjet)
    .slice(0, 30)
    .map((a) => {
      const c = Number(a.confiance);
      return {
        nom: texte(a.nom, 60),
        grammes: Math.round(nb(a.grammes, 5000)),
        kcal: Math.round(nb(a.kcal, 5000)),
        proteines: r1(nb(a.proteines, 1000)),
        glucides: r1(nb(a.glucides, 1000)),
        lipides: r1(nb(a.lipides, 1000)),
        confiance: Number.isFinite(c) ? Math.min(1, Math.max(0, c)) : null,
      };
    })
    .filter((a) => a.nom);
  const somme = (cle) => aliments.reduce((n, a) => n + a[cle], 0);
  const t = estObjet(data.total) ? data.total : {};
  const total = {
    kcal: Math.round(nb(t.kcal) || somme('kcal')),
    proteines: r1(nb(t.proteines) || somme('proteines')),
    glucides: r1(nb(t.glucides) || somme('glucides')),
    lipides: r1(nb(t.lipides) || somme('lipides')),
  };
  const q = estObjet(data.qualite) ? data.qualite : {};
  const note = Number(q.note);
  return {
    aliments,
    total,
    qualite: {
      note: Number.isFinite(note) && note >= 1 ? Math.min(10, Math.round(note)) : null,
      commentaire: texte(q.commentaire, 400),
    },
    reponse: texte(data.reponse, 600),
    refus: data.refus === true,
  };
}

/** Réponse « frigo » -> { ingredients:[{nom, quantite}], reponse, refus } ou null. Accepte aussi des textes simples. */
export function convertirFrigo(data) {
  if (!estObjet(data)) return null;
  const vus = new Set();
  const ingredients = [];
  for (const it of arr(data.ingredients)) {
    const nom = texte(estObjet(it) ? it.nom : it, 60);
    const cle = nom.toLowerCase();
    if (!nom || vus.has(cle)) continue;
    vus.add(cle);
    ingredients.push({ nom, quantite: estObjet(it) ? texte(it.quantite, 40) || null : null });
    if (ingredients.length >= 40) break;
  }
  return { ingredients, reponse: texte(data.reponse, 600), refus: data.refus === true };
}

/* ------------------------------------------------- envoi ------------------------------------------------- */

/**
 * Photographie ou choisit une image. source 'camera' | 'galerie'. tailleMax : limite du serveur visé, en octets.
 * -> { statut:'ok', uri, type, nom } | { statut:'annule' | 'refuse' | 'trop_lourde' | 'erreur' }
 */
export async function choisirPhoto(source, tailleMax = TAILLE_MAX_OCTETS) {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') return { statut: 'refuse' };
    } else if (Platform.OS === 'ios') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') return { statut: 'refuse' };
    }
    // Pas de recadrage ; qualité réduite pour rester sous 4 Mo (expo-image-manipulator n'est pas installé).
    const options = { mediaTypes: ['images'], allowsEditing: false, quality: 0.5, exif: false };
    const r =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const a = r && !r.canceled && r.assets && r.assets[0];
    if (!a || !a.uri) return { statut: 'annule' };
    try {
      const info = await FileSystem.getInfoAsync(a.uri);
      if (info && info.exists && Number(info.size) > tailleMax)
        return { statut: 'trop_lourde' };
    } catch {
      // taille inconnue : le serveur tranchera (400 image_invalide)
    }
    const png = /png/i.test(String(a.mimeType || '')) || /\.png(\?|$)/i.test(a.uri);
    return {
      statut: 'ok',
      uri: a.uri,
      type: png ? 'image/png' : 'image/jpeg',
      nom: png ? 'photo.png' : 'photo.jpg',
    };
  } catch {
    return { statut: 'erreur' };
  }
}

/** Supprime la copie temporaire de la photo (cache de l'appareil photo), sans erreur. */
export async function oublierPhoto(uri) {
  if (typeof uri !== 'string' || !/^file:/i.test(uri)) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // déjà effacée
  }
}

/**
 * Envoie la photo. mode 'repas' | 'frigo'.
 * -> { ok:true, mode, donnees } | { ok:false, raison }
 * raison : non_connecte | pearl_one_requis | quota | indisponible | image_invalide | reseau | erreur
 */
export async function analyserPhoto({ uri, type, nom, mode, langue } = {}) {
  if (!uri) return { ok: false, raison: 'erreur' };
  const m = mode === 'frigo' ? 'frigo' : 'repas';
  try {
    const form = new FormData();
    form.append('image', { uri, name: nom || 'photo.jpg', type: type || 'image/jpeg' });
    form.append('mode', m);
    form.append(
      'langue',
      String(langue || 'fr')
        .slice(0, 2)
        .toLowerCase()
    );
    const res = await apiUploadWithStatus(ENDPOINT_PHOTO, form, { timeoutMs: DELAI_PHOTO_MS });
    if (!res || !res.ok)
      return { ok: false, raison: res ? raisonPhoto(res.status, res.data) : 'reseau' };
    const brut = res.data && res.data.data;
    const donnees = m === 'repas' ? convertirRepas(brut) : convertirFrigo(brut);
    if (!donnees) return { ok: false, raison: 'erreur' };
    return { ok: true, mode: m, donnees };
  } catch {
    return { ok: false, raison: 'reseau' };
  }
}

/* --------------------------------------- repas modifiable avant ajout --------------------------------------- */

/** Lignes modifiables à partir des aliments reconnus. `base` garde les valeurs d'origine pour proportionner. */
export function lignesRepas(aliments) {
  return arr(aliments).map((a, i) => ({
    id: `${i}`,
    nom: a.nom,
    grammes: a.grammes,
    kcal: a.kcal,
    confiance: a.confiance,
    base: {
      grammes: a.grammes,
      kcal: a.kcal,
      proteines: a.proteines,
      glucides: a.glucides,
      lipides: a.lipides,
    },
  }));
}

/** Nouveau poids : les kcal suivent en proportion du poids d'origine (si connu). */
export function changerGrammes(ligne, valeur) {
  const g = Math.round(nb(valeur, 5000));
  const b = ligne.base || {};
  const kcal = b.grammes > 0 && b.kcal > 0 ? Math.round((b.kcal * g) / b.grammes) : ligne.kcal;
  return { ...ligne, grammes: g, kcal };
}

export function changerKcal(ligne, valeur) {
  return { ...ligne, kcal: Math.round(nb(valeur, 5000)) };
}

/** Totaux des lignes ; les protéines, glucides et lipides suivent les kcal de chaque ligne. */
export function totalRepas(lignes) {
  const t = { kcal: 0, proteines: 0, glucides: 0, lipides: 0 };
  for (const l of arr(lignes)) {
    const b = l.base || {};
    const f = b.kcal > 0 ? l.kcal / b.kcal : 0;
    t.kcal += l.kcal;
    t.proteines += (b.proteines || 0) * f;
    t.glucides += (b.glucides || 0) * f;
    t.lipides += (b.lipides || 0) * f;
  }
  return {
    kcal: Math.round(t.kcal),
    proteines: r1(t.proteines),
    glucides: r1(t.glucides),
    lipides: r1(t.lipides),
  };
}

/** Repas libre du suivi (format de lib/menus/suivi.js) depuis les lignes éditées. null si 0 kcal. */
export function repasDepuisLignes(lignes, titre, now = Date.now()) {
  const t = totalRepas(lignes);
  if (t.kcal <= 0) return null;
  const r = repasLibre({ titre, kcal: t.kcal, prot: t.proteines, now });
  if (t.glucides + t.lipides > 0) return { ...r, gluc: t.glucides, lip: t.lipides };
  return r;
}
