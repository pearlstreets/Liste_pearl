import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * t('menus.' + clé) : les phrases de l'onglet sont dans le namespace "menus".
 * Repli sur la clé racine (ex. photo.*, rangées hors de "menus") : jamais de clé brute affichée.
 */
export default function useT() {
  const { t } = useTranslation();
  return useCallback((k, o) => t([`menus.${k}`, k], o), [t]);
}
