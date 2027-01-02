// Mémoire de l'appareil pour les rappels proposés (règles : lib/menus/rappelPropose.js).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMenuReminderPermission } from './menuReminders';
import { notifierMenusRemoteChange } from './menusRemoteRegistre';
import { estPremierRappel, rappelProposable, tropTot } from '../lib/menus/rappelPropose';
import { cleanReminders, seanceReminderInfo } from '../lib/menus/reminders';
// Chargé à la demande : le stockage des menus est lourd.
const stockageMenus = () => require('../lib/menus/storage');

// Séance ou cuisine déjà proposée (une seule fois pour les deux).
export const CLE_RAPPEL_PROPOSE = 'rappel_propose_vu';
// { vus: { semaine, courses : date }, dernier : date de la dernière proposition, tous types confondus }.
export const CLE_PROPOSITIONS = 'rappel_propositions';
// Même valeur que CLE_AVIS de services/avisStore.js : { lancements }, compté à chaque démarrage de l'app.
const CLE_LANCEMENTS = 'MENUS_AVIS_STORE';

// Même si l'écriture échoue : jamais deux fois pendant ce lancement.
const vusIci = new Set();
let dernierIci = NaN;

const objet = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
async function lireObjet(cle) {
  const brut = await AsyncStorage.getItem(cle); // panne de lecture : remonte, rien n'est proposé
  try {
    return objet(JSON.parse(brut || '{}'));
  } catch {
    return {};
  }
}
const groupe = (type) => (estPremierRappel(type) ? 'premier' : type);

/** Proposer ce rappel ('seance', 'repas', 'semaine', 'courses') ? Ne demande rien au téléphone, ne lève jamais. */
export async function rappelAProposer(type, now = Date.now()) {
  try {
    if (vusIci.has(groupe(type)) || tropTot(dernierIci, now)) return false;
    const [ancien, etat, lance] = await Promise.all([
      AsyncStorage.getItem(CLE_RAPPEL_PROPOSE),
      lireObjet(CLE_PROPOSITIONS),
      lireObjet(CLE_LANCEMENTS),
    ]);
    if (estPremierRappel(type) ? ancien : objet(etat.vus)[type]) return false;
    if (!(lance.lancements >= 2) || tropTot(etat.dernier, now)) return false;
    // Proposition d'une version plus ancienne, sans date : elle compte comme récente, une semaine d'attente.
    if (ancien && etat.dernier === undefined) {
      await AsyncStorage.setItem(CLE_PROPOSITIONS, JSON.stringify({ ...etat, dernier: now }));
      return false;
    }
    const [reminders, permission, fiche] = await Promise.all([
      stockageMenus().loadReminders(),
      getMenuReminderPermission(),
      type === 'seance' ? stockageMenus().loadMuscu() : null,
    ]);
    return rappelProposable({
      type,
      vu: vusIci.has(groupe(type)) || tropTot(dernierIci, now),
      reminders,
      permission,
      joursSeance: !!seanceReminderInfo(fiche),
    });
  } catch {
    return false;
  }
}

/** Carte affichée : plus jamais proposée sur cet appareil, quelle que soit la réponse. Ne lève jamais. */
export async function noterRappelPropose(type = 'repas', now = Date.now()) {
  vusIci.add(groupe(type));
  dernierIci = now;
  if (estPremierRappel(type)) await AsyncStorage.setItem(CLE_RAPPEL_PROPOSE, '1').catch(() => {});
  try {
    const etat = await lireObjet(CLE_PROPOSITIONS);
    const vus = estPremierRappel(type) ? objet(etat.vus) : { ...objet(etat.vus), [type]: now };
    await AsyncStorage.setItem(CLE_PROPOSITIONS, JSON.stringify({ vus, dernier: now }));
  } catch {
    /* stockage en panne : la mémoire de ce lancement suffit */
  }
}

/** « Oui » hors des Menus (Ma Liste) : réglage écrit, puis relu par les Menus s'ils sont déjà ouverts. */
export async function activerRappel(cle, patch) {
  const cur = cleanReminders(await stockageMenus().loadReminders());
  const ecrit = cleanReminders(
    await stockageMenus().saveReminders({ ...cur, [cle]: { ...cur[cle], ...patch } })
  );
  if (patch.on === true && !ecrit[cle].on) throw new Error('rappel non enregistré');
  notifierMenusRemoteChange({ keys: ['reminders'], filled: [] });
}
