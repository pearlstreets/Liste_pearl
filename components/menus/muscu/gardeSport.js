// Dernières listes de l'accueil Sport gardées sur le téléphone (coachs, salles, lieux autour de soi) : montrées tout
// de suite à l'ouverture, puis relues. Les clés sont aussi effacées à la déconnexion (services/auth.js) ; ici, une
// lecture lancée par l'ancien compte n'écrit plus rien après son départ.
import { DeviceEventEmitter } from 'react-native';

export const CLE_COACHS = 'muscu:coachs:v1';
export const CLE_SALLES = 'muscu:salles:v1';
export const cleLieux = (genre) => `muscu:lieux:v1:${genre}`;

let compte = 0; // change à chaque déconnexion ou changement de compte
const oublis = new Set();

export const compteActuel = () => compte;

/** `fn` vide ce qu'un module garde en mémoire quand le compte change. */
export const auChangementDeCompte = (fn) => oublis.add(fn);

try {
  if (DeviceEventEmitter && typeof DeviceEventEmitter.addListener === 'function')
    ['USER_DATA_CLEARED', 'COMPTE_CHANGE'].forEach((ev) =>
      DeviceEventEmitter.addListener(ev, () => {
        compte += 1;
        oublis.forEach((fn) => fn());
      })
    );
} catch {
  // sans émetteur : rien à faire
}

const stockage = () => {
  const m = require('@react-native-async-storage/async-storage');
  return m.default || m;
};

export const recent = (at, max, maintenant = Date.now()) =>
  Number(at) > 0 && maintenant - at >= 0 && maintenant - at < max;

/** Objet gardé sous `cle`, sinon null. Ne lève jamais. */
export async function lireGarde(cle) {
  try {
    const v = JSON.parse((await stockage().getItem(cle)) || 'null');
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

/** `pour` : compteActuel() au départ de la lecture. */
export async function ecrireGarde(cle, valeur, pour) {
  if (pour !== compte) return;
  try {
    await stockage().setItem(cle, JSON.stringify(valeur));
  } catch {
    // stockage plein ou absent : la liste sera relue
  }
}

export async function effacerGarde(cle) {
  try {
    await stockage().removeItem(cle);
  } catch {
    // rien à effacer
  }
}

/** Seulement ce que les cartes montrent : ni descriptions ni options. */
export const alleger = (shops) =>
  shops.map(({ id, name, cover, address, refCode, products }) => ({
    id,
    name,
    cover,
    address,
    refCode,
    products: (products || []).map((p) => ({
      id: p.id,
      price: p.price,
      image: p.image,
      subcategorySlug: p.subcategorySlug,
    })),
  }));
