// « Mon profil sport » du Profil : la même fiche que Sport et les Menus (sexe, âge, taille, poids, activité), lue
// et écrite au même endroit et sauvegardée sur le compte. Rien n'est ressaisi : le compte et le foyer des Menus
// préremplissent ce qui manque. Modules des Menus chargés à la demande, pas avec le Profil.
const stockage = () => require('../../lib/menus/storage');
const suiviLib = () => require('../../lib/menus/suivi');
const muscuLib = () => require('../../lib/menus/muscu');

/** Fiche affichée : { sex, age, heightCm, weightKg, activite, fiche, pesees }. Ne lève jamais. */
export async function lireProfilSport() {
  const { currentWeight, cleanMuscu } = muscuLib();
  try {
    const { loadProfile, loadMuscu, loadMuscuProgram } = stockage();
    const { principalMember, moiFromAccount } = require('../../lib/menus/needs');
    const { activiteAffichee } = require('../../lib/menus/muscuActivite');
    const compte = await Promise.resolve(
      require('../../services/menusSync').lireMoiDuCompte()
    ).catch(() => null);
    const foyer = await loadProfile({ compte });
    const [brute, program, suivi] = await Promise.all([
      loadMuscu(),
      loadMuscuProgram(),
      suiviLib()
        .lireSuivi()
        .catch(() => null),
    ]);
    const fiche = suiviLib().ficheMuscuAvecSuivi(cleanMuscu(brute), suivi);
    const moi = principalMember(foyer && (foyer.members || foyer.dormant)) || {};
    const duCompte = moiFromAccount(compte) || {};
    return {
      sex: fiche.sex || moi.sex || duCompte.sex || null,
      age: fiche.age ?? moi.age ?? duCompte.age ?? null,
      heightCm: fiche.heightCm ?? moi.heightCm ?? null,
      weightKg: currentWeight(fiche) ?? moi.weightKg ?? null,
      activite: activiteAffichee(fiche, program),
      fiche,
      pesees: Array.isArray(fiche.weights) && fiche.weights.length > 0,
    };
  } catch {
    return null;
  }
}

/**
 * Enregistre { sex, age, heightCm, weightKg, activite }. Seuls les champs changés partent ; un poids changé alors
 * que des pesées existent devient la pesée du jour, comme dans Sport. Rend true si tout est écrit.
 */
export async function ecrireProfilSport(avant, champs) {
  const change = {};
  for (const k of ['sex', 'age', 'heightCm', 'weightKg', 'activite'])
    if (champs[k] !== null && champs[k] !== undefined && champs[k] !== (avant && avant[k]))
      change[k] = champs[k];
  if (!Object.keys(change).length) return true;
  try {
    const fiche = await stockage().modifierProfilSport(change);
    if (!fiche) return false;
    if (change.weightKg !== undefined && avant && avant.pesees) {
      const { modifierSuivi, setPoids } = suiviLib();
      await modifierSuivi((x) => setPoids(x, muscuLib().todayKey(), change.weightKg));
    }
    return true;
  } catch {
    return false;
  }
}

/** Besoins du jour { kcal, protein } d'après ce qui est à l'écran, ou null s'il manque une mesure. */
export function besoinsAffiches(fiche, champs) {
  try {
    const n = muscuLib().muscuNeeds({
      ...(fiche || {}),
      ...champs,
      ...(fiche && fiche.activite === champs.activite
        ? {}
        : muscuLib().champsActivite(fiche, champs.activite)),
      weights: [],
    });
    return n ? { kcal: n.kcal, protein: n.protein } : null;
  } catch {
    return null;
  }
}
