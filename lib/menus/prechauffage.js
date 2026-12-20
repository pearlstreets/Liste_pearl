// Préchauffage des données du moteur Menus, hors de tout montage : même langue que le provider,
// donc même promesse mémoïsée (preloadMenusData). Jamais bloquant : un échec est ignoré, le
// provider relance la préparation à l'ouverture.
import i18n from '../../i18n';
import { preloadMenusData } from './recipes';

export function prechaufferMenus() {
  try {
    const p = preloadMenusData(i18n && i18n.language);
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {}
}
